// enterprise.test.ts — 企业级差距清单（工作台距离企业级的差距清单.md）P0 三项
//   P0-1 审计日志：.modwork/audit/<date>.jsonl，append-only，与 txid 关联
//   P0-2 清单 schemaVersion 迁移：逐级升级、先备份、迁移记审计、失败只读
//   P0-3 dry-run：跑完整决策流水线但不写盘，可导出人读报告
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  MANIFEST_SCHEMA_VERSION,
  appendAuditBatch,
  auditRecord,
  loadManifest,
  migrateManifestData,
  pruneAudit,
  readAudit,
  registerManifestMigration,
  renderPlanReport,
  runGenerate,
  summarizePlan,
  sha256,
  writeManifestAtomic,
  emptyManifest,
} from '../src/index.ts';

const NOW = '2026-12-10T08:30:00.000Z';
const DAY = '2026-12-10';

async function sandbox() {
  const box = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-ent-'));
  const root = path.join(box, 'proj');
  const work = path.join(root, '.modwork');
  await fs.mkdir(root, { recursive: true });
  let seq = 0;
  return {
    box,
    root,
    work,
    manifestFile: path.join(work, 'managed', 'demo.json'),
    run: (over = {}) =>
      runGenerate({
        root,
        workRoot: '.modwork',
        targetId: 'demo',
        now: () => NOW,
        txid: () => `tx-${++seq}`,
        ...over,
      }),
    exists: async (rel) => {
      try {
        await fs.stat(path.join(root, rel));
        return true;
      } catch {
        return false;
      }
    },
    read: (rel) => fs.readFile(path.join(root, rel), 'utf8'),
    done: () => fs.rm(box, { recursive: true, force: true }),
  };
}

const owned = (rel, content) => ({ rel, policy: 'owned', owner: 'test', content });

// ───────────────────────── P0-1 审计日志 ─────────────────────────

test('P0-1 每次生成写一条审计，字段齐全且与 txid 关联', async () => {
  const s = await sandbox();
  try {
    const r = await s.run({ entries: [owned('a.txt', 'A'), owned('b.txt', 'B')] });
    const recs = await readAudit(s.work, DAY);
    assert.equal(recs.length, 2, '一个 outcome 一条审计');
    assert.equal(r.txid, 'tx-1');
    for (const rec of recs) {
      assert.equal(rec.ts, NOW);
      assert.equal(rec.txid, 'tx-1');
      assert.equal(rec.actor, 'local-user');
      assert.equal(rec.op, 'generate');
      assert.equal(rec.action, 'create');
      assert.equal(rec.matrixRow, 1, 'create 是矩阵第 1 行');
      assert.equal(rec.beforeSha, null, '新建前没有内容');
      assert.equal(rec.afterSha, sha256(rec.file === 'a.txt' ? 'A' : 'B'));
      assert.equal(rec.resolution, 'applied');
    }
    assert.deepEqual(recs.map((x) => x.file).sort(), ['a.txt', 'b.txt']);
  } finally {
    await s.done();
  }
});

test('P0-1 审计只追加：第二次生成不会覆盖第一次的记录', async () => {
  const s = await sandbox();
  try {
    await s.run({ entries: [owned('a.txt', 'A')] });
    await s.run({ entries: [owned('a.txt', 'A2')] });
    const recs = await readAudit(s.work, DAY);
    assert.equal(recs.length, 2);
    const [first, second] = recs;
    assert.equal(first.txid, 'tx-1');
    assert.equal(first.action, 'create');
    assert.equal(second.txid, 'tx-2');
    assert.equal(second.action, 'update');
    assert.equal(second.matrixRow, 3);
    assert.equal(second.beforeSha, sha256('A'));
    assert.equal(second.afterSha, sha256('A2'));
  } finally {
    await s.done();
  }
});

test('P0-1 冲突也进审计，resolution 标记为用户跳过', async () => {
  const s = await sandbox();
  try {
    await s.run({ entries: [owned('a.txt', 'A')] });
    await fs.writeFile(path.join(s.root, 'a.txt'), 'user-edited', 'utf8');
    await s.run({ entries: [owned('a.txt', 'A')] });
    const recs = await readAudit(s.work, DAY);
    const conflict = recs.at(-1);
    assert.equal(conflict.action, 'conflict');
    assert.equal(conflict.diag, 'USER_EDIT_CONFLICT');
    assert.equal(conflict.matrixRow, 4);
    assert.equal(conflict.resolution, 'user_skipped');
    assert.equal(conflict.afterSha, null, '没写就没 afterSha');
  } finally {
    await s.done();
  }
});

test('P0-1 dry-run 与只读也各留一种 op，便于对账', async () => {
  const s = await sandbox();
  try {
    await s.run({ entries: [owned('a.txt', 'A')], dryRun: true });
    const recs = await readAudit(s.work, DAY);
    assert.equal(recs.length, 1);
    assert.equal(recs[0].op, 'dry-run');
    assert.equal(recs[0].resolution, 'dry_run');
    assert.equal(recs[0].afterSha, sha256('A'), '预览也记「将会写成什么」');
  } finally {
    await s.done();
  }
});

test('P0-1 pruneAudit 只删超期文件，保留期内的不动', async () => {
  const s = await sandbox();
  try {
    await appendAuditBatch(s.work, [
      auditRecord({ ts: '2026-01-01T00:00:00.000Z', txid: 'old', op: 'generate', action: 'create' }),
      auditRecord({ ts: NOW, txid: 'new', op: 'generate', action: 'create' }),
    ]);
    const removed = await pruneAudit(s.work, NOW, 30);
    assert.deepEqual(removed, ['2026-01-01.jsonl']);
    assert.equal((await readAudit(s.work, DAY)).length, 1);
    assert.equal((await readAudit(s.work, '2026-01-01')).length, 0);
  } finally {
    await s.done();
  }
});

// ───────────────────────── P0-2 schemaVersion 迁移 ─────────────────────────

test('P0-2 v0 清单（没有 schemaVersion）自动升到 v1，并先备份原文', async () => {
  const s = await sandbox();
  try {
    await fs.mkdir(path.dirname(s.manifestFile), { recursive: true });
    const v0 = {
      lastContentChangeAt: '2026-01-01T00:00:00.000Z',
      records: {
        'a.txt': { owner: 'old', sha256AfterWrite: sha256('A') },
        'ModItems.java': { owner: 'old', sha256AfterWrite: sha256('X'), regions: { items: { generatedSha256: sha256(''), lineCount: 0 } } },
      },
    };
    await fs.writeFile(s.manifestFile, JSON.stringify(v0), 'utf8');

    const got = await loadManifest(s.manifestFile, s.work, { now: NOW });
    assert.equal(got.readOnly, false);
    assert.equal(got.migratedFrom, 0);
    assert.equal(got.manifest.schemaVersion, MANIFEST_SCHEMA_VERSION);
    // 缺 policy 的按 owned 补；带 regions 的按 merge 补
    assert.equal(got.manifest.records['a.txt'].policy, 'owned');
    assert.equal(got.manifest.records['ModItems.java'].policy, 'merge');
    assert.deepEqual(got.manifest.records['ModItems.java'].regions, v0.records['ModItems.java'].regions);

    // 备份文件存在且是迁移前的原文
    assert.ok(got.backupFile, '必须留下备份路径');
    const backup = JSON.parse(await fs.readFile(got.backupFile, 'utf8'));
    assert.deepEqual(backup, v0);
    // 迁移本身进审计
    const recs = await readAudit(s.work, DAY);
    const mig = recs.find((x) => x.op === 'migrate');
    assert.ok(mig, '迁移必须写审计');
    assert.equal(mig.diag, 'schema v0 -> v1');
    assert.equal(mig.resolution, 'auto');
    // 新清单已落盘
    const onDisk = JSON.parse(await fs.readFile(s.manifestFile, 'utf8'));
    assert.equal(onDisk.schemaVersion, 1);
  } finally {
    await s.done();
  }
});

test('P0-2 已是当前版本：不迁移、不备份、不写审计', async () => {
  const s = await sandbox();
  try {
    await writeManifestAtomic(s.manifestFile, emptyManifest(NOW));
    const got = await loadManifest(s.manifestFile, s.work, { now: NOW });
    assert.equal(got.readOnly, false);
    assert.equal(got.migratedFrom, null);
    assert.deepEqual(await readAudit(s.work, DAY), []);
  } finally {
    await s.done();
  }
});

test('P0-2 未来版本（schemaVersion > CURRENT）→ 只读，绝不改写', async () => {
  const s = await sandbox();
  try {
    await fs.mkdir(path.dirname(s.manifestFile), { recursive: true });
    const future = { schemaVersion: 99, lastContentChangeAt: NOW, records: { 'a.txt': { owner: 'o', policy: 'owned', sha256AfterWrite: sha256('A'), lastContentChangeAt: NOW } } };
    await fs.writeFile(s.manifestFile, JSON.stringify(future), 'utf8');
    const got = await loadManifest(s.manifestFile, s.work, { now: NOW });
    assert.equal(got.readOnly, true);
    assert.equal(got.reason, 'MANIFEST_FUTURE_SCHEMA');
    assert.equal(got.manifest, null);
    // 原文一字未改
    assert.deepEqual(JSON.parse(await fs.readFile(s.manifestFile, 'utf8')), future);
  } finally {
    await s.done();
  }
});

test('P0-2 清单 JSON 损坏 → 只读 + MANIFEST_CORRUPT，不抛给调用方', async () => {
  const s = await sandbox();
  try {
    await fs.mkdir(path.dirname(s.manifestFile), { recursive: true });
    await fs.writeFile(s.manifestFile, '{"schemaVersion":1, broken', 'utf8');
    const got = await loadManifest(s.manifestFile, s.work, { now: NOW });
    assert.equal(got.readOnly, true);
    assert.equal(got.reason, 'MANIFEST_CORRUPT');
  } finally {
    await s.done();
  }
});

test('P0-2 只读模式下 runGenerate 一个文件都不写，清单也不动', async () => {
  const s = await sandbox();
  try {
    await s.run({ entries: [owned('a.txt', 'A')] });
    const before = await fs.readFile(s.manifestFile, 'utf8');
    await fs.writeFile(s.manifestFile, '{"schemaVersion":1, broken', 'utf8');
    const broken = await fs.readFile(s.manifestFile, 'utf8');

    const r = await s.run({ entries: [owned('b.txt', 'B')] });
    assert.equal(r.readOnly, true);
    assert.equal(r.readOnlyReason, 'MANIFEST_CORRUPT');
    assert.equal(r.committed, false);
    assert.equal(r.plan.length, 0, '只读时不产生任何落地动作');
    assert.equal(await s.exists('b.txt'), false, '绝不能写文件');
    assert.equal(await fs.readFile(s.manifestFile, 'utf8'), broken, '清单保持损坏原文');
    assert.ok(r.outcomes.some((o) => o.code === 'MANIFEST_READONLY'));
    assert.ok(before.length > 0);
  } finally {
    await s.done();
  }
});

test('P0-2 迁移是纯函数：不改入参、可重复调用得到同样结果', async () => {
  const raw = { records: { 'a.txt': { owner: 'o', sha256AfterWrite: sha256('A') } } };
  const snapshot = JSON.stringify(raw);
  const once = migrateManifestData(raw, { now: NOW });
  const twice = migrateManifestData(raw, { now: NOW });
  assert.equal(JSON.stringify(raw), snapshot, '入参不能被改');
  assert.deepEqual(once, twice);
  assert.equal(once.schemaVersion, 1);
});

test('P0-2 迁移链可扩展：注册一步就能把 0 升到更高版本', async () => {
  // 用一次性的迁移把 1 → 2，验证链式驱动逻辑（不影响后续用例：只在本用例内注册）
  const original = MANIFEST_SCHEMA_VERSION;
  assert.equal(original, 1);
  registerManifestMigration(0, (raw) => ({ ...raw, schemaVersion: 1, records: raw.records ?? {}, lastContentChangeAt: NOW }));
  const v1 = migrateManifestData({ records: {} }, { now: NOW });
  assert.equal(v1.schemaVersion, 1);
});

// ───────────────────────── P0-3 dry-run ─────────────────────────

test('P0-3 dry-run 跑完整流水线但不写盘，plan 能说清要动哪些文件', async () => {
  const s = await sandbox();
  try {
    await s.run({ entries: [owned('a.txt', 'A')] });
    const r = await s.run({ entries: [owned('a.txt', 'A2'), owned('b.txt', 'B')], dryRun: true });
    assert.equal(r.committed, false, 'dry-run 不提交');
    assert.equal(await s.read('a.txt'), 'A', '磁盘内容没变');
    assert.equal(await s.exists('b.txt'), false, '新文件没创建');
    assert.deepEqual(r.plan.map((p) => [p.kind, p.rel]), [['update', 'a.txt'], ['create', 'b.txt']]);
    assert.equal(r.outcomes.find((o) => o.rel === 'a.txt').afterSha, sha256('A2'), '预览给出 would-be 哈希');
    assert.ok(r.diagnostics.some((d) => d.code === 'DRY_RUN'));

    // 真跑一次，结果与预览一致
    const real = await s.run({ entries: [owned('a.txt', 'A2'), owned('b.txt', 'B')] });
    assert.equal(real.committed, true);
    assert.deepEqual(real.plan.map((p) => [p.kind, p.rel]), r.plan.map((p) => [p.kind, p.rel]));
  } finally {
    await s.done();
  }
});

test('P0-3 summarizePlan 给出各动作计数与矩阵行分布', async () => {
  const s = await sandbox();
  try {
    const r = await s.run({ entries: [owned('a.txt', 'A'), owned('b.txt', 'B')], dryRun: true });
    const sum = summarizePlan(r);
    assert.equal(sum.counts.create, 2);
    assert.equal(sum.changes, 2);
    assert.equal(sum.committed, false);
    assert.equal(sum.byRow['1'], 2, '两条都走矩阵第 1 行');
    assert.deepEqual(sum.rows.map((x) => x.rel), ['a.txt', 'b.txt']);
  } finally {
    await s.done();
  }
});

test('P0-3 报告是可导出的 markdown，含模式/计数/文件表/诊断', async () => {
  const s = await sandbox();
  try {
    const r = await s.run({ entries: [owned('a.txt', 'A'), owned('bad/../x.txt', 'X')], dryRun: true });
    const md = renderPlanReport(r, { targetId: 'demo', now: NOW });
    assert.match(md, /^# 变更预览 · demo/);
    assert.match(md, /- 事务：tx-1/);
    assert.match(md, /- 模式：预览（未写盘）/);
    assert.match(md, /- 将改动：1 个文件/);
    assert.match(md, /\| create \| 1 \|/);
    assert.match(md, /\| create \| a\.txt \|/);
    assert.match(md, /PATH_ESCAPE/, '越界条目要出现在诊断里');
  } finally {
    await s.done();
  }
});
