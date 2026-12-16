// metrics.test.ts —— 结构化指标（packages/core/src/metrics.ts，企业级差距清单 P2-2）
//   ① 事实只来自 audit/*.jsonl 与 managed/*.json，指标不另记一套事件
//   ② 坏行、坏清单、缺目录都要能算，不能让「统计」把主流程搞挂
//   ③ 比率在零记录时必须是 0（不除零、不出 NaN）
//   ④ 快照是滚动覆盖的单文件，写两次不会留垃圾
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  appendAuditBatch,
  auditRecord,
  collectMetrics,
  metricsDayList,
  metricsRates,
  renderMetricsReport,
  writeMetricsSnapshot
} from '../src/core.ts';

const DAY = '2026-12-10';
const DAY_ISO = `${DAY}T10:00:00.000Z`;

async function rig() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'mw-metrics-'));
  return { root, work: path.join(root, '.modwork') };
}

function rec(over = {}) {
  return auditRecord({
    ts: over.ts ?? DAY_ISO,
    txid: over.txid ?? 'tx-a',
    op: over.op ?? 'generate',
    file: over.file ?? 'a.json',
    matrixRow: over.matrixRow ?? 1,
    action: over.action ?? 'create',
    diag: over.diag ?? null,
    resolution: over.resolution ?? 'applied'
  });
}

async function writeManifestFile(work, targetId, records) {
  const dir = path.join(work, 'managed');
  await fs.mkdir(dir, { recursive: true });
  const doc = { schemaVersion: 1, lastContentChangeAt: DAY_ISO, records };
  await fs.writeFile(path.join(dir, `${targetId}.json`), JSON.stringify(doc, null, 2));
}

// ── 纯函数 ────────────────────────────────────────────

test('metricsDayList：窗口按天升序、非法值退回默认 7 天、上限 365', () => {
  assert.deepEqual(metricsDayList(3, `${DAY}T23:00:00.000Z`), ['2026-12-08', '2026-12-09', '2026-12-10']);
  assert.equal(metricsDayList(0, DAY_ISO).length, 7);
  assert.equal(metricsDayList('abc', DAY_ISO).length, 7);
  assert.equal(metricsDayList(999, DAY_ISO).length, 365);
  assert.deepEqual(metricsDayList(1, DAY_ISO), [DAY]);
});

test('metricsRates：零记录时全是 0，不出 NaN', () => {
  const r = metricsRates({ files: 0, create: 0, update: 0, skip: 0, unchanged: 0, conflict: 0, readOnly: 0 });
  assert.deepEqual(r, { write: 0, skip: 0, unchanged: 0, conflict: 0, readOnly: 0 });
});

test('metricsRates：写入率 = create+update，四舍五入到万分位', () => {
  const r = metricsRates({ files: 300, create: 1, update: 2, skip: 0, unchanged: 297, conflict: 0, readOnly: 0 });
  assert.equal(r.write, 0.01);
  assert.equal(r.unchanged, 0.99);
});

// ── collectMetrics ────────────────────────────────────

test('空工程：没有 audit/ managed/ 也能算出全零快照', async () => {
  const r = await rig();
  const m = await collectMetrics(r.work, { days: 1, until: DAY_ISO });
  assert.equal(m.schema, 1);
  assert.equal(m.totals.files, 0);
  assert.equal(m.totals.runs, 0);
  assert.equal(m.window.badLines, 0);
  assert.deepEqual(m.window.sources, []);
  assert.deepEqual(m.targets, []);
  assert.equal(m.backups.count, 0);
  assert.equal(m.templates.total, 0);
  assert.ok(m.generatedAt);
});

test('计数：actions 全量统计，runs 按 txid 聚合，块内 ops 去重', async () => {
  const r = await rig();
  await appendAuditBatch(r.work, [
    rec({ txid: 'tx-1', action: 'create', op: 'generate', matrixRow: 1 }),
    rec({ txid: 'tx-1', action: 'create', op: 'dry-run', matrixRow: 1, resolution: 'dry_run' }),
    rec({ txid: 'tx-1', action: 'update', matrixRow: 3 }),
    rec({ txid: 'tx-2', action: 'unchanged', file: 'b.json', matrixRow: 5, diag: 'SEED_KEPT' }),
    rec({ txid: 'tx-2', action: 'skip', file: 'c.json', matrixRow: 5, diag: 'SEED_KEPT' })
  ]);
  const m = await collectMetrics(r.work, { days: 1, until: DAY_ISO });

  assert.equal(m.totals.files, 5);
  assert.equal(m.totals.runs, 2);
  assert.equal(m.byAction.create, 2);
  assert.equal(m.byAction.update, 1);
  assert.equal(m.byAction.unchanged, 1);
  assert.equal(m.byAction.skip, 1);
  assert.equal(m.byAction.conflict, 0);

  const tx1 = m.perRun.find((x) => x.txid === 'tx-1');
  assert.deepEqual(tx1.ops.sort(), ['dry-run', 'generate']);
  assert.equal(tx1.files, 3);
});

test('只读行单独计数：resolution=readonly 计入 readOnly 与 rates.readOnly', async () => {
  const r = await rig();
  await appendAuditBatch(r.work, [
    rec({ action: 'skip', diag: 'MANIFEST_READONLY', resolution: 'readonly' }),
    rec({ action: 'skip', diag: 'MANIFEST_READONLY', resolution: 'readonly', file: 'b.json' }),
    rec({ action: 'create', resolution: 'applied', file: 'c.json' }),
    rec({ action: 'create', resolution: 'applied', file: 'd.json' })
  ]);
  const m = await collectMetrics(r.work, { days: 1, until: DAY_ISO });
  assert.equal(m.totals.readOnly, 2);
  assert.equal(m.rates.readOnly, 0.5);
  assert.equal(m.byDiag[0].code, 'MANIFEST_READONLY');
  assert.equal(m.byDiag[0].count, 2);
});

test('排序：diag 与矩阵行按次数降序，perRun 按 lastAt 倒序', async () => {
  const r = await rig();
  await appendAuditBatch(r.work, [
    rec({ txid: 'old', ts: `${DAY}T01:00:00.000Z`, matrixRow: 1, diag: 'A' }),
    rec({ txid: 'old', ts: `${DAY}T01:00:00.000Z`, matrixRow: 1, diag: 'B', file: 'b.json' }),
    rec({ txid: 'new', ts: `${DAY}T09:00:00.000Z`, matrixRow: 9, diag: 'A', file: 'c.json' }),
    rec({ txid: 'new', ts: `${DAY}T09:00:00.000Z`, matrixRow: 1, diag: 'A', file: 'd.json' })
  ]);
  const m = await collectMetrics(r.work, { days: 1, until: DAY_ISO });
  assert.equal(m.byDiag[0].code, 'A');
  assert.equal(m.byDiag[0].count, 3);
  assert.deepEqual(m.byMatrixRow[0], { row: 1, count: 3 });
  assert.equal(m.perRun[0].txid, 'new');
  assert.equal(m.perRun[1].txid, 'old');
});

test('坏行：JSON 坏掉的行只计入 badLines，不影响其它统计', async () => {
  const r = await rig();
  await appendAuditBatch(r.work, [rec({ action: 'create' })]);
  await fs.appendFile(path.join(r.work, 'audit', `${DAY}.jsonl`), '{"ts":"oops\n', 'utf8');
  const m = await collectMetrics(r.work, { days: 1, until: DAY_ISO });
  assert.equal(m.window.badLines, 1);
  assert.equal(m.totals.files, 1);
  assert.equal(m.byAction.create, 1);
});

test('清单侧：读 managed/*.json 得策略分布与区域数，坏清单标 broken 而不是抛', async () => {
  const r = await rig();
  await writeManifestFile(r.work, 'fabric-1.21.11', {
    'a.json': { owner: 'modwork', policy: 'owned', sha256AfterWrite: 'a'.repeat(64), lastContentChangeAt: DAY_ISO },
    'b.json': { owner: 'modwork', policy: 'merge', sha256AfterWrite: 'b'.repeat(64), lastContentChangeAt: DAY_ISO, regions: { items: {}, blocks: {} } },
    'c.json': { owner: 'modwork', policy: 'seed', sha256AfterWrite: 'c'.repeat(64), lastContentChangeAt: DAY_ISO },
    'd.json': { policy: 'merge', regions: { lang: {} } }
  });
  await fs.mkdir(path.join(r.work, 'managed'), { recursive: true });
  await fs.writeFile(path.join(r.work, 'managed', 'future.json'), JSON.stringify({ schemaVersion: 99, records: {} }));

  const m = await collectMetrics(r.work, { days: 1, until: DAY_ISO });
  const ok = m.targets.find((t) => t.targetId === 'fabric-1.21.11');
  assert.equal(ok.files, 4);
  assert.equal(ok.byPolicy.owned, 1);
  assert.equal(ok.byPolicy.merge, 2);
  assert.equal(ok.byPolicy.seed, 1);
  assert.equal(ok.regions, 3);
  const broken = m.targets.find((t) => t.targetId === 'future');
  assert.equal(broken.broken, true);
});

test('备份侧：backup/<id>/meta.json 可读就计数，坏目录跳过', async () => {
  const r = await rig();
  const dir = path.join(r.work, 'backup', 'tx-1');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, 'meta.json'),
    JSON.stringify({ schemaVersion: 1, id: 'tx-1', at: DAY_ISO, targetId: 'fabric-1.21.11', summary: 's', counts: {}, fileCount: 0, bytesTotal: 489, files: [] })
  );
  await fs.mkdir(path.join(r.work, 'backup', 'half'), { recursive: true });
  const m = await collectMetrics(r.work, { days: 1, until: DAY_ISO });
  assert.equal(m.backups.count, 1);
  assert.equal(m.backups.bytes, 489);
});

// ── 快照与报告 ────────────────────────────────────────

test('writeMetricsSnapshot：写 <work>/metrics/last.json，重复写覆盖且不留 tmp', async () => {
  const r = await rig();
  const m1 = await collectMetrics(r.work, { days: 1, until: DAY_ISO });
  const file = await writeMetricsSnapshot(r.work, m1);
  assert.equal(file, path.join(r.work, 'metrics', 'last.json'));
  const first = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.equal(first.schema, 1);

  await appendAuditBatch(r.work, [rec({ action: 'create' })]);
  const m2 = await collectMetrics(r.work, { days: 1, until: DAY_ISO });
  await writeMetricsSnapshot(r.work, m2);
  const second = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.equal(second.totals.files, 1);
  const leftovers = (await fs.readdir(path.join(r.work, 'metrics'))).filter((n) => n.endsWith('.tmp'));
  assert.deepEqual(leftovers, []);
});

test('renderMetricsReport：窗口、比率、清单、模板与备份都在文本里', async () => {
  const r = await rig();
  await appendAuditBatch(r.work, [rec({ action: 'create' }), rec({ action: 'skip', diag: 'SEED_KEPT', file: 'b.json' })]);
  await writeManifestFile(r.work, 'fabric-1.21.11', {
    'a.json': { policy: 'owned', sha256AfterWrite: 'a'.repeat(64) }
  });
  const m = await collectMetrics(r.work, { days: 1, until: DAY_ISO });
  const text = renderMetricsReport(m);
  assert.match(text, /窗口 2026-12-10 → 2026-12-10/);
  assert.match(text, /动作 create 1 · update 0/);
  assert.match(text, /比率 写入 50\.0% · 跳过 50\.0%/);
  assert.match(text, /SEED_KEPT 1/);
  assert.match(text, /清单 fabric-1\.21\.11：1 文件（owned 1）/);
  assert.match(text, /模板 0（已签名 0/);
});
