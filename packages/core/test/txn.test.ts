// txn.ts — 事务状态机与崩溃恢复
// 方案 v2.1 第 1.6 节恢复表逐行：prepared / applying(全done|全pending|部分|未知) / committed / rolling_back / 未知名
// 以及第 1.4 节第 5 条：txn/ 与 trash/ 在提交或回滚后必须一并清理，不留空目录。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  applyTxn,
  beginTxn,
  commitTxn,
  loadState,
  recoverTxn,
  rollbackTxn,
  saveState,
  scanPending,
  sha256,
} from '../src/index.ts';

async function sandbox() {
  const box = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-txn-'));
  const root = path.join(box, 'proj');
  const work = path.join(root, '.modwork');
  await fs.mkdir(work, { recursive: true });
  return {
    root,
    work,
    done: () => fs.rm(box, { recursive: true, force: true }),
  };
}

async function exists(p) {
  try {
    await fs.stat(p);
    return true;
  } catch {
    return false;
  }
}

const read = (p) => fs.readFile(p, 'utf8');

test('beginTxn：写入 prepared 状态，ops 记录 beforeSha/afterSha', async () => {
  const s = await sandbox();
  try {
    const doc = await beginTxn(s.work, s.root, 't1', [{ kind: 'create', rel: 'a.txt', content: 'A' }]);
    assert.equal(doc.state, 'prepared');
    assert.equal(doc.ops.length, 1);
    assert.equal(doc.ops[0].beforeSha, null);
    assert.equal(doc.ops[0].afterSha, sha256('A'));
    assert.equal(doc.ops[0].done, false);

    const reloaded = await loadState(s.work, 't1');
    assert.equal(reloaded.state, 'prepared');
    assert.equal(reloaded.ops[0].rel, 'a.txt');
    // 新内容已经落进 txn/new/，但业务文件还没动
    assert.equal(await exists(path.join(s.root, 'a.txt')), false);
  } finally {
    await s.done();
  }
});

test('beginTxn：trash 目标不存在 / update 目标不存在 / 缺 content 都立刻抛错', async () => {
  const s = await sandbox();
  try {
    await assert.rejects(
      () => beginTxn(s.work, s.root, 't1', [{ kind: 'trash', rel: 'missing.txt' }]),
      /trash target missing/,
    );
    await assert.rejects(
      () => beginTxn(s.work, s.root, 't2', [{ kind: 'update', rel: 'missing.txt', content: 'X' }]),
      /update target missing/,
    );
    await assert.rejects(
      () => beginTxn(s.work, s.root, 't3', [{ kind: 'create', rel: 'x.txt' }]),
      /content required/,
    );
  } finally {
    await s.done();
  }
});

test('apply+commit：三种操作落地，且 txn/ 与 trash/ 一并清理（§1.4.5）', async () => {
  const s = await sandbox();
  try {
    await fs.writeFile(path.join(s.root, 'keep.txt'), 'KEEP');
    await fs.writeFile(path.join(s.root, 'edit.txt'), 'OLD');
    const planned = [
      { kind: 'create', rel: 'new.txt', content: 'NEW' },
      { kind: 'update', rel: 'edit.txt', content: 'EDIT' },
      { kind: 'trash', rel: 'keep.txt' },
    ];
    const doc = await beginTxn(s.work, s.root, 't1', planned);
    await applyTxn(s.work, s.root, doc);
    assert.equal(await read(path.join(s.root, 'new.txt')), 'NEW');
    assert.equal(await read(path.join(s.root, 'edit.txt')), 'EDIT');
    assert.equal(await exists(path.join(s.root, 'keep.txt')), false);
    // 提交前 trash/ 里应留着被删除的原件
    assert.equal(await exists(path.join(s.work, 'trash', 't1', '2')), true);

    await commitTxn(s.work, doc);
    assert.equal(doc.state, 'committed');
    assert.equal(await exists(path.join(s.work, 'txn', 't1')), false, 'txn 目录必须删掉');
    assert.equal(await exists(path.join(s.work, 'trash', 't1')), false, 'trash 目录必须删掉');
    assert.deepEqual(await scanPending(s.work), []);
  } finally {
    await s.done();
  }
});

test('rollback：create 删除、update 还原、trash 移回，并清理两个目录', async () => {
  const s = await sandbox();
  try {
    await fs.writeFile(path.join(s.root, 'keep.txt'), 'KEEP');
    await fs.writeFile(path.join(s.root, 'edit.txt'), 'OLD');
    const doc = await beginTxn(s.work, s.root, 't2', [
      { kind: 'create', rel: 'new.txt', content: 'NEW' },
      { kind: 'update', rel: 'edit.txt', content: 'EDIT' },
      { kind: 'trash', rel: 'keep.txt' },
    ]);
    await applyTxn(s.work, s.root, doc);
    await rollbackTxn(s.work, s.root, doc);

    assert.equal(doc.state, 'rolled_back');
    assert.equal(await exists(path.join(s.root, 'new.txt')), false, '新建的文件要删回');
    assert.equal(await read(path.join(s.root, 'edit.txt')), 'OLD', '改过的文件要还原');
    assert.equal(await read(path.join(s.root, 'keep.txt')), 'KEEP', '删掉的文件要移回');
    assert.equal(await exists(path.join(s.work, 'txn', 't2')), false);
    assert.equal(await exists(path.join(s.work, 'trash', 't2')), false);
  } finally {
    await s.done();
  }
});

test('recoverTxn(prepared)：直接丢弃，业务文件保持原样', async () => {
  const s = await sandbox();
  try {
    await beginTxn(s.work, s.root, 't3', [{ kind: 'create', rel: 'x.txt', content: 'X' }]);
    const r = await recoverTxn(s.work, s.root, 't3');
    assert.equal(r.action, 'discarded');
    assert.equal(await exists(path.join(s.root, 'x.txt')), false);
    assert.equal(await exists(path.join(s.work, 'txn', 't3')), false);
  } finally {
    await s.done();
  }
});

test('recoverTxn(applying 全 done)：补提交，视为已完成', async () => {
  const s = await sandbox();
  try {
    const doc = await beginTxn(s.work, s.root, 't4', [{ kind: 'create', rel: 'y.txt', content: 'Y' }]);
    await applyTxn(s.work, s.root, doc);
    const r = await recoverTxn(s.work, s.root, 't4');
    assert.equal(r.action, 'completed');
    assert.equal(await read(path.join(s.root, 'y.txt')), 'Y');
    assert.equal(await exists(path.join(s.work, 'txn', 't4')), false);
  } finally {
    await s.done();
  }
});

test('recoverTxn(applying 全 pending)：整体回滚', async () => {
  const s = await sandbox();
  try {
    const doc = await beginTxn(s.work, s.root, 't5', [{ kind: 'create', rel: 'z.txt', content: 'Z' }]);
    doc.state = 'applying';
    await saveState(s.work, doc);
    const r = await recoverTxn(s.work, s.root, 't5');
    assert.equal(r.action, 'rolled_back');
    assert.equal(await exists(path.join(s.root, 'z.txt')), false);
    assert.equal(await exists(path.join(s.work, 'txn', 't5')), false);
  } finally {
    await s.done();
  }
});

test('recoverTxn(applying 部分完成)：把剩下的续做完再提交', async () => {
  const s = await sandbox();
  try {
    await fs.writeFile(path.join(s.root, 'p.txt'), 'P');
    const doc = await beginTxn(s.work, s.root, 't6', [
      { kind: 'create', rel: 'q.txt', content: 'Q' },
      { kind: 'update', rel: 'p.txt', content: 'P2' },
    ]);
    // 模拟崩在第二个 op 之前
    doc.state = 'applying';
    await fs.writeFile(path.join(s.root, 'q.txt'), 'Q');
    doc.ops[0].done = true;
    await saveState(s.work, doc);

    const r = await recoverTxn(s.work, s.root, 't6');
    assert.equal(r.action, 'completed');
    assert.equal(await read(path.join(s.root, 'q.txt')), 'Q');
    assert.equal(await read(path.join(s.root, 'p.txt')), 'P2', '未完成的 op 要被补上');
    assert.equal(await exists(path.join(s.work, 'txn', 't6')), false);
  } finally {
    await s.done();
  }
});

test('recoverTxn(applying 出现未知哈希)：进只读、列出 unknown、保留现场', async () => {
  const s = await sandbox();
  try {
    const doc = await beginTxn(s.work, s.root, 't7', [{ kind: 'create', rel: 'r.txt', content: 'R' }]);
    doc.state = 'applying';
    await saveState(s.work, doc);
    await fs.writeFile(path.join(s.root, 'r.txt'), '第三方改过的内容');

    const r = await recoverTxn(s.work, s.root, 't7');
    assert.equal(r.action, 'readonly');
    assert.deepEqual(r.unknown, ['r.txt']);
    assert.equal(await exists(path.join(s.work, 'txn', 't7')), true, '现场必须保留供人工判断');
    assert.equal(await read(path.join(s.root, 'r.txt')), '第三方改过的内容');
  } finally {
    await s.done();
  }
});

test('recoverTxn(committed)：丢弃残留目录', async () => {
  const s = await sandbox();
  try {
    const doc = await beginTxn(s.work, s.root, 't8', [{ kind: 'create', rel: 'c.txt', content: 'C' }]);
    await applyTxn(s.work, s.root, doc);
    // 手工把状态写回 committed 并重建一个假的 txn 目录，模拟「commit 写完 state 但没删目录就崩了」
    await fs.mkdir(path.join(s.work, 'txn', 't8'), { recursive: true });
    await saveState(s.work, { ...doc, state: 'committed' });
    const r = await recoverTxn(s.work, s.root, 't8');
    assert.equal(r.action, 'discarded');
    assert.equal(await exists(path.join(s.work, 'txn', 't8')), false);
    assert.equal(await read(path.join(s.root, 'c.txt')), 'C', '已提交的内容不许回滚');
  } finally {
    await s.done();
  }
});

test('recoverTxn(rolling_back)：继续逆序回滚到干净状态', async () => {
  const s = await sandbox();
  try {
    const doc = await beginTxn(s.work, s.root, 't9', [{ kind: 'create', rel: 's.txt', content: 'S' }]);
    await applyTxn(s.work, s.root, doc);
    doc.state = 'rolling_back';
    await saveState(s.work, doc);

    const r = await recoverTxn(s.work, s.root, 't9');
    assert.equal(r.action, 'rolled_back');
    assert.equal(await exists(path.join(s.root, 's.txt')), false);
    assert.equal(await exists(path.join(s.work, 'txn', 't9')), false);
  } finally {
    await s.done();
  }
});

test('recoverTxn(未知状态)：抛 TXN_UNKNOWN_STATE，不猜', async () => {
  const s = await sandbox();
  try {
    const doc = await beginTxn(s.work, s.root, 't10', [{ kind: 'create', rel: 'u.txt', content: 'U' }]);
    doc.state = 'weird';
    await saveState(s.work, doc);
    await assert.rejects(() => recoverTxn(s.work, s.root, 't10'), /TXN_UNKNOWN_STATE/);
  } finally {
    await s.done();
  }
});
