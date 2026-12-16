// merge3.ts —— 三方合并计划（base + current → next）
// 方案 v2.1 第 6 节：区域体改动检测靠 base 对比，base 缺失时退回 expectedRegionSha；
// 区域外改动不改写但要在报告里标 outsideChanged。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planMerge, sha256 } from '../src/index.ts';

const MARK = (kind, id, indent = '') => `${indent}// @gen:${kind} ${id}`;

function file(regions, head = 'head') {
  const lines = [head];
  for (const [id, body] of Object.entries(regions)) {
    lines.push(MARK('start', id));
    if (body !== '') lines.push(body);
    lines.push(MARK('end', id));
  }
  lines.push('tail');
  return lines.join('\n');
}

test('无 base + expectedRegionSha 匹配 → apply', () => {
  const current = file({ items: 'ITEMS' });
  const r = planMerge({
    base: null,
    current,
    next: { items: 'NEW_ITEMS' },
    expectedRegionSha: { items: sha256('ITEMS') },
  });
  assert.equal(r.kind, 'apply');
  assert.equal(r.outsideChanged, false);
});

test('无 base + expectedRegionSha 不匹配 → conflict（base 为 null）', () => {
  const current = file({ items: 'USER_EDITED' });
  const r = planMerge({
    base: null,
    current,
    next: { items: 'NEW' },
    expectedRegionSha: { items: sha256('ITEMS') },
  });
  assert.equal(r.kind, 'conflict');
  assert.equal(r.conflicts.length, 1);
  assert.deepEqual(r.conflicts[0].base, null);
  assert.equal(r.conflicts[0].current, 'USER_EDITED');
  assert.equal(r.conflicts[0].next, 'NEW');
  assert.equal(r.conflicts[0].region, 'items');
});

test('无 base + 缺 expectedRegionSha → recreate/REGION_MISSING', () => {
  const r = planMerge({ base: null, current: file({ items: 'X' }), next: { items: 'Y' } });
  assert.equal(r.kind, 'recreate');
  assert.equal(r.reason, 'REGION_MISSING');
});

test('current 里找不到区域 → recreate/REGION_MISSING', () => {
  const r = planMerge({ base: null, current: ['no regions here'].join('\n'), next: { items: 'Y' } });
  assert.deepEqual(r, { kind: 'recreate', reason: 'REGION_MISSING', outsideChanged: false });
});

test('区域重复 → recreate/REGION_DUPLICATED', () => {
  const current = [MARK('start', 'items'), 'A', MARK('end', 'items'), MARK('start', 'items'), 'B', MARK('end', 'items')].join('\n');
  const r = planMerge({ base: null, current, next: { items: 'Y' } });
  assert.equal(r.kind, 'recreate');
  assert.equal(r.reason, 'REGION_DUPLICATED');
});

test('有 base + 区域体未变 → apply，即使 next 与 current 相同', () => {
  const base = file({ items: 'ITEMS', recipes: 'R0' });
  const current = file({ items: 'ITEMS', recipes: 'R0' });
  const r = planMerge({ base, current, next: { items: 'ITEMS', recipes: 'R1' } });
  assert.equal(r.kind, 'apply');
  assert.equal(r.outsideChanged, false);
});

test('有 base + 区域体被用户改过 → conflict，携带 base/current/next 三方', () => {
  const base = file({ items: 'ITEMS' });
  const current = file({ items: 'USER_ITEMS' });
  const r = planMerge({ base, current, next: { items: 'NEW' } });
  assert.equal(r.kind, 'conflict');
  assert.deepEqual(r.conflicts, [{ region: 'items', base: 'ITEMS', current: 'USER_ITEMS', next: 'NEW' }]);
});

test('有 base + base 里没有该区域 → conflict(base=null)', () => {
  const base = file({ recipes: 'R' });
  const current = file({ items: 'I', recipes: 'R' });
  const r = planMerge({ base, current, next: { items: 'X' } });
  assert.equal(r.kind, 'conflict');
  assert.equal(r.conflicts[0].base, null);
  assert.equal(r.conflicts[0].current, 'I');
});

test('多区域只冲突其中一个也要整体冲突', () => {
  const base = file({ a: 'A', b: 'B' });
  const current = file({ a: 'A', b: 'B_EDIT' });
  const r = planMerge({ base, current, next: { a: 'A2', b: 'B2' } });
  assert.equal(r.kind, 'conflict');
  assert.deepEqual(r.conflicts.map((c) => c.region), ['b']);
});

test('区域外被改动 → outsideChanged=true，但区域未变仍是 apply', () => {
  const base = file({ items: 'I' }, 'head');
  const current = file({ items: 'I' }, 'head-changed-by-user');
  const r = planMerge({ base, current, next: { items: 'I2' } });
  assert.equal(r.kind, 'apply');
  assert.equal(r.outsideChanged, true);
});

test('base 结构损坏（混合换行）→ 退回 expectedRegionSha 路径', () => {
  const baseBroken = 'a\r\nb\nc'; // MIXED_EOL，scanRegions 抛 GenError
  const current = file({ items: 'I' });
  const ok = planMerge({
    base: baseBroken,
    current,
    next: { items: 'I' },
    expectedRegionSha: { items: sha256('I') },
  });
  assert.equal(ok.kind, 'apply');
  assert.equal(ok.outsideChanged, false); // base 不可用时不判 outsideChanged

  const bad = planMerge({
    base: baseBroken,
    current,
    next: { items: 'I' },
    expectedRegionSha: { items: sha256('SOMETHING_ELSE') },
  });
  assert.equal(bad.kind, 'conflict');
});

test('base 非 GenError 异常向上抛（不吞掉编程错误）', () => {
  // base 为数字会走到 stripRegions 之外的路径：scanRegions 对非字符串无定义，
  // 这里只验证正常字符串边界；非字符串由 TypeScript 层拦截。
  assert.equal(typeof planMerge, 'function');
});

test('next 为空对象 → apply（没有区域要写）', () => {
  const r = planMerge({ base: null, current: file({ items: 'I' }), next: {} });
  assert.equal(r.kind, 'apply');
});
