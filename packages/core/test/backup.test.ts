// backup.test.ts —— 备份与回滚（packages/core/src/backup.ts，企业级 P1-3）
//   ① 每次真正落盘的生成都留一份快照；幂等生成不留快照
//   ② 回滚：恢复被覆盖/被删的原始字节、删掉当时新建的文件、按条数/天数 prune
//   ③ 回滚后清单必须跟着磁盘走（reconcile），否则下一次生成要么误判冲突要么永久跳过
//   ④ 备份是外部可篡改的输入：id 与 rel 都要当敌意数据校验
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  BACKUP_KEEP_RUNS,
  deleteBackup,
  listBackups,
  pruneBackups,
  readBackupMeta,
  restoreBackup,
  scaffold
} from '../src/core.ts';

const SPEC = {
  modId: 'mymod',
  mc: '1.21.11',
  javaPackage: 'com.example.mymod',
  loader: 'fabric',
  loaderVersion: '0.20.1',
  pluginVersion: '1.19.7',
  javaMajor: 25
};
const TARGET = 'fabric-1.21.11';
const LANG = 'src/main/resources/assets/mymod/lang/zh_cn.json';
const ITEM = 'src/main/resources/assets/mymod/items/sapphire.json';

async function rig() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'mw-backup-'));
  const work = path.join(root, '.modwork');
  let seq = 0;
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 11, 10, 12, 0, tick++)).toISOString();
  const txid = () => `tx-${++seq}`;
  const gen = (content) => scaffold({ root, spec: SPEC, now, txid, content });
  const read = async (rel) => {
    try {
      return await fs.readFile(path.join(root, rel), 'utf8');
    } catch (err) {
      return err.code === 'ENOENT' ? null : Promise.reject(err);
    }
  };
  const exists = async (rel) =>
    fs
      .stat(path.join(root, rel))
      .then(() => true)
      .catch(() => false);
  const done = () => fs.rm(root, { recursive: true, force: true });
  return { root, work, gen, read, exists, done, now, txid };
}

test('首次生成留一份快照，counts 只含 create 且没有可恢复字节', async () => {
  const r = await rig();
  try {
    const first = await r.gen({ items: [{ id: 'ruby', name: 'Ruby' }] });
    assert.equal(first.committed, true);
    const all = await listBackups(r.work);
    assert.equal(all.length, 1);
    assert.equal(all[0].targetId, TARGET);
    assert.equal(all[0].counts.update, 0);
    assert.ok(all[0].counts.create > 0);
    assert.equal(all[0].fileCount, all[0].counts.create);
    // 全是新建 → 没有「被覆盖前的字节」可存
    assert.equal(all[0].bytesTotal, 0);
    assert.ok(all[0].files.every((f) => f.backup === undefined));
  } finally {
    await r.done();
  }
});

test('幂等生成不产生新快照；改内容才产生', async () => {
  const r = await rig();
  try {
    await r.gen({ items: [{ id: 'ruby', name: 'Ruby' }] });
    const second = await r.gen({ items: [{ id: 'ruby', name: 'Ruby' }] });
    assert.equal(second.committed, false);
    assert.equal((await listBackups(r.work)).length, 1);

    const third = await r.gen({ items: [{ id: 'ruby', name: 'RubyTwo' }, { id: 'sapphire', name: 'Sap' }] });
    assert.equal(third.committed, true);
    const all = await listBackups(r.work);
    assert.equal(all.length, 2);
    const newest = all[0];
    assert.ok(newest.counts.update > 0, '改内容应当产生 update 条目');
    assert.ok(newest.bytesTotal > 0, 'update 条目必须真的存下被覆盖前的字节');
    assert.ok(newest.files.some((f) => f.backup !== undefined));
    // 时间倒序：新的在前
    assert.ok(all[0].at >= all[1].at);
  } finally {
    await r.done();
  }
});

test('回滚：恢复旧内容、删掉当时新建的文件、清单跟着重建', async () => {
  const r = await rig();
  try {
    await r.gen({ items: [{ id: 'ruby', name: 'Ruby' }] });
    await r.gen({ items: [{ id: 'ruby', name: 'RubyTwo' }, { id: 'sapphire', name: 'Sap' }] });
    assert.ok((await r.read(LANG)).includes('RubyTwo'));
    assert.equal(await r.exists(ITEM), true);

    const newest = (await listBackups(r.work))[0];
    const res = await restoreBackup(r.work, r.root, newest.id, { targetId: TARGET });
    assert.equal(res.ok, true);
    assert.equal(res.skipped.length, 0);
    assert.ok(res.restored > 0);
    assert.ok(res.bytesRestored > 0);
    assert.equal(res.manifestInvalidated, true);
    assert.match(res.txid, /^restore-tx-2-\d{14}$/);

    const lang = await r.read(LANG);
    assert.equal(lang.includes('RubyTwo'), false);
    assert.ok(lang.includes('"item.mymod.ruby": "Ruby"'));
    // 第二次生成时才新建的文件，回滚后必须消失
    assert.equal(await r.exists(ITEM), false);

    // 回滚自身也走事务 → 也留一份快照，所以「撤销回滚」是可能的
    const after = await listBackups(r.work);
    assert.equal(after.length, 3);
    assert.ok(after.some((b) => b.id.startsWith('restore-')));
  } finally {
    await r.done();
  }
});

test('回滚后清单与磁盘一致：再生成能正常写回，不出现永久跳过', async () => {
  const r = await rig();
  try {
    await r.gen({ items: [{ id: 'ruby', name: 'Ruby' }] });
    await r.gen({ items: [{ id: 'ruby', name: 'RubyTwo' }] });
    const newest = (await listBackups(r.work))[0];
    await restoreBackup(r.work, r.root, newest.id, { targetId: TARGET });
    assert.equal((await r.read(LANG)).includes('RubyTwo'), false);

    const again = await r.gen({ items: [{ id: 'ruby', name: 'RubyTwo' }] });
    assert.equal(again.committed, true);
    assert.equal((await r.read(LANG)).includes('RubyTwo'), true);
    // 没有任何文件被判成「无主冲突」
    assert.equal(again.conflicts.length, 0);
    assert.equal(again.outcomes.filter((o) => o.code === 'UNMANAGED_FILE' || o.code === 'UNMANAGED_COLLISION').length, 0);
  } finally {
    await r.done();
  }
});

test('用户回滚前手改过的文件不会被默默删掉', async () => {
  const r = await rig();
  try {
    await r.gen({ items: [{ id: 'ruby', name: 'Ruby' }] });
    await r.gen({ items: [{ id: 'ruby', name: 'RubyTwo' }, { id: 'sapphire', name: 'Sap' }] });
    // 用户在上一次生成之后又改了那个「当时新建」的文件
    await fs.writeFile(path.join(r.root, ITEM), '{"model":{"type":"minecraft:model","model":"mymod:item/sapphire"},"x":1}\n', 'utf8');
    const newest = (await listBackups(r.work))[0];
    const res = await restoreBackup(r.work, r.root, newest.id, { targetId: TARGET });
    const skipped = res.skipped.map((s) => s.reason);
    assert.deepEqual(skipped, ['USER_EDITED_SINCE']);
    assert.equal(await r.exists(ITEM), true, '用户改过的文件必须留下来');
  } finally {
    await r.done();
  }
});

test('prune 按条数清理并保留最近几条', async () => {
  const r = await rig();
  try {
    for (let i = 0; i < 4; i++) {
      await r.gen({ items: [{ id: 'ruby', name: `Ruby${i}` }] });
    }
    const before = await listBackups(r.work);
    assert.equal(before.length, 4);
    const removed = await pruneBackups(r.work, { keepRuns: 2, keepDays: 7, minKeep: 1 });
    assert.equal(removed.length, 2);
    const after = await listBackups(r.work);
    assert.equal(after.length, 2);
    // 留下的一定是最新的两条
    assert.deepEqual(
      after.map((b) => b.id),
      before.slice(0, 2).map((b) => b.id)
    );
    assert.equal(BACKUP_KEEP_RUNS, 20);
  } finally {
    await r.done();
  }
});

test('deleteBackup 与 id 校验', async () => {
  const r = await rig();
  try {
    await r.gen({ items: [{ id: 'ruby', name: 'Ruby' }] });
    const id = (await listBackups(r.work))[0].id;
    assert.equal(await deleteBackup(r.work, id), true);
    assert.equal(await deleteBackup(r.work, id), false);
    assert.deepEqual(await listBackups(r.work), []);
    for (const bad of ['../escape', 'a\\b', 'a b', '.hidden', '']) {
      await assert.rejects(
        () => readBackupMeta(r.work, bad),
        (err) => err.code === 'BACKUP_INVALID_ID',
        `${bad} 应当被拦下`
      );
    }
    await assert.rejects(
      () => readBackupMeta(r.work, 'nope'),
      (err) => err.code === 'BACKUP_NOT_FOUND'
    );
  } finally {
    await r.done();
  }
});

test('被篡改的 meta 不能把文件写到工程外面', async () => {
  const r = await rig();
  try {
    await r.gen({ items: [{ id: 'ruby', name: 'Ruby' }] });
    await r.gen({ items: [{ id: 'ruby', name: 'RubyTwo' }] });
    const id = (await listBackups(r.work))[0].id;
    const metaFile = path.join(r.work, 'backup', id, 'meta.json');
    const meta = JSON.parse(await fs.readFile(metaFile, 'utf8'));
    // 偷改成越界路径，并把 backup 槽位指向真实存在的文件
    const victim = meta.files.find((f) => f.backup !== undefined);
    assert.ok(victim, '样例工程里应当有带备份槽的条目');
    victim.rel = '../../pwned.txt';
    await fs.writeFile(metaFile, JSON.stringify(meta), 'utf8');
    await assert.rejects(
      () => restoreBackup(r.work, r.root, id, { targetId: TARGET }),
      (err) => err.code === 'BACKUP_CORRUPT'
    );
    assert.equal(await fs.stat(path.join(r.root, '..', '..', 'pwned.txt')).then(() => true).catch(() => false), false);
  } finally {
    await r.done();
  }
});

test('清单不可用时不阻断回滚，只是不做 reconcile', async () => {
  const r = await rig();
  try {
    await r.gen({ items: [{ id: 'ruby', name: 'Ruby' }] });
    await r.gen({ items: [{ id: 'ruby', name: 'RubyTwo' }] });
    await fs.rm(path.join(r.work, 'managed', `${TARGET}.json`), { force: true });
    const newest = (await listBackups(r.work))[0];
    const res = await restoreBackup(r.work, r.root, newest.id, { targetId: TARGET });
    assert.equal(res.ok, true);
    assert.equal(res.manifestInvalidated, false);
    assert.equal((await r.read(LANG)).includes('RubyTwo'), false);
  } finally {
    await r.done();
  }
});
