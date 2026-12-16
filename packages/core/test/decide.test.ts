// decide.ts 决策矩阵 —— 方案 v2.1 第 3 节「内容寻址 + 政策分派」
// 每条断言对应矩阵的一行。任何一行被改动，这里先红。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide as decideWithRow, regionsToClear, sha256 } from '../src/index.ts';

const WRITTEN = sha256('generated-v1');

// 企业级差距清单 P0-1 要求审计日志记 matrixRow，所以 decide 的返回值多了一个字段。
// 下面这些断言只关心「动作 + 诊断码」，这里统一剥掉 matrixRow；
// matrixRow 自身与矩阵 14 行的对应关系由文件末尾的「矩阵行号」用例单独锁住。
function decide(input) {
  const { matrixRow, ...rest } = decideWithRow(input);
  return rest;
}

function rowOf(input) {
  return decideWithRow(input).matrixRow;
}

function record(policy, extra = {}) {
  return {
    owner: 'modwork',
    policy,
    sha256AfterWrite: WRITTEN,
    lastContentChangeAt: '2026-12-10T00:00:00.000Z',
    ...extra,
  };
}

test('路径逃逸优先于一切判定', () => {
  assert.deepEqual(
    decide({ planned: true, policy: 'owned', onDisk: false, record: undefined, pathEscaped: true }),
    { op: 'skip', code: 'PATH_ESCAPE' },
  );
  assert.deepEqual(
    decide({ planned: false, policy: 'owned', onDisk: true, record: record('owned'), pathEscaped: true }),
    { op: 'skip', code: 'PATH_ESCAPE' },
  );
});

test('计划内 + 盘上无文件 → create', () => {
  assert.deepEqual(decide({ planned: true, policy: 'owned', onDisk: false, record: undefined }), {
    op: 'create',
  });
  assert.deepEqual(decide({ planned: true, policy: 'seed', onDisk: false, record: undefined }), {
    op: 'create',
  });
});

test('计划内 + 盘上有 + 无清单：只有 merge 且区域完好才接管合并', () => {
  assert.deepEqual(
    decide({ planned: true, policy: 'merge', onDisk: true, record: undefined, regionState: 'ok' }),
    { op: 'merge' },
  );
  assert.deepEqual(
    decide({ planned: true, policy: 'merge', onDisk: true, record: undefined, regionState: 'broken' }),
    { op: 'skip', code: 'UNMANAGED_COLLISION' },
  );
  assert.deepEqual(
    decide({ planned: true, policy: 'merge', onDisk: true, record: undefined, regionState: 'edited' }),
    { op: 'skip', code: 'UNMANAGED_COLLISION' },
  );
  assert.deepEqual(decide({ planned: true, policy: 'owned', onDisk: true, record: undefined }), {
    op: 'skip',
    code: 'UNMANAGED_COLLISION',
  });
  assert.deepEqual(decide({ planned: true, policy: 'seed', onDisk: true, record: undefined }), {
    op: 'skip',
    code: 'UNMANAGED_COLLISION',
  });
});

test('计划内 + 已接管 seed → 永不覆盖（SEED_KEPT）', () => {
  assert.deepEqual(decide({ planned: true, policy: 'seed', onDisk: true, record: record('seed') }), {
    op: 'skip',
    code: 'SEED_KEPT',
  });
  // 即使盘上内容已被用户改过，seed 也不动
  assert.deepEqual(
    decide({
      planned: true,
      policy: 'seed',
      onDisk: true,
      record: record('seed'),
      diskSha256: 'user-edited',
    }),
    { op: 'skip', code: 'SEED_KEPT' },
  );
});

test('计划内 + owned：内容未变才 update，改过就报冲突', () => {
  assert.deepEqual(
    decide({
      planned: true,
      policy: 'owned',
      onDisk: true,
      record: record('owned'),
      diskSha256: WRITTEN,
    }),
    { op: 'update' },
  );
  assert.deepEqual(
    decide({
      planned: true,
      policy: 'owned',
      onDisk: true,
      record: record('owned'),
      diskSha256: 'user-edited',
    }),
    { op: 'conflict', code: 'USER_EDIT_CONFLICT' },
  );
  // 没给 diskSha256 时不视为「内容未变」
  assert.deepEqual(
    decide({ planned: true, policy: 'owned', onDisk: true, record: record('owned') }),
    { op: 'conflict', code: 'USER_EDIT_CONFLICT' },
  );
});

test('计划内 + merge：区域状态三态', () => {
  assert.deepEqual(
    decide({ planned: true, policy: 'merge', onDisk: true, record: record('merge'), regionState: 'ok' }),
    { op: 'merge' },
  );
  assert.deepEqual(
    decide({ planned: true, policy: 'merge', onDisk: true, record: record('merge'), regionState: 'edited' }),
    { op: 'conflict', code: 'REGION_EDIT_CONFLICT' },
  );
  assert.deepEqual(
    decide({ planned: true, policy: 'merge', onDisk: true, record: record('merge'), regionState: 'broken' }),
    { op: 'conflict', code: 'REGION_STRUCTURE_BROKEN' },
  );
  // regionState 缺省按 broken 处理（保守）
  assert.deepEqual(decide({ planned: true, policy: 'merge', onDisk: true, record: record('merge') }), {
    op: 'conflict',
    code: 'REGION_STRUCTURE_BROKEN',
  });
});

test('计划外 + 盘上无 → NOTHING（不写清单）', () => {
  assert.deepEqual(decide({ planned: false, policy: 'owned', onDisk: false, record: undefined }), {
    op: 'skip',
    code: 'NOTHING',
  });
});

test('计划外 + 盘上有 + 无清单 → UNMANAGED_FILE（用户自己的文件，不碰）', () => {
  assert.deepEqual(decide({ planned: false, policy: 'owned', onDisk: true, record: undefined }), {
    op: 'skip',
    code: 'UNMANAGED_FILE',
  });
});

test('计划外 + seed 孤儿 → SEED_ORPHAN_KEPT', () => {
  assert.deepEqual(decide({ planned: false, policy: 'seed', onDisk: true, record: record('seed') }), {
    op: 'skip',
    code: 'SEED_ORPHAN_KEPT',
  });
});

test('计划外 + merge → keep（区域清空由 regionsToClear 承担）', () => {
  assert.deepEqual(decide({ planned: false, policy: 'merge', onDisk: true, record: record('merge') }), {
    op: 'keep',
  });
});

test('计划外 + owned：未改动才 trash，改过则保留并提示', () => {
  assert.deepEqual(
    decide({
      planned: false,
      policy: 'owned',
      onDisk: true,
      record: record('owned'),
      diskSha256: WRITTEN,
    }),
    { op: 'trash' },
  );
  assert.deepEqual(
    decide({
      planned: false,
      policy: 'owned',
      onDisk: true,
      record: record('owned'),
      diskSha256: 'user-edited',
    }),
    { op: 'skip', code: 'ORPHAN_USER_EDITED' },
  );
});

test('regionsToClear 只对 merge 政策返回区域名', () => {
  assert.deepEqual(regionsToClear(null), []);
  assert.deepEqual(regionsToClear(undefined), []);
  assert.deepEqual(regionsToClear(record('owned', { regions: { items: 'sha' } })), []);
  assert.deepEqual(regionsToClear(record('merge', { regions: { items: 'sha', recipes: 'sha' } })), [
    'items',
    'recipes',
  ]);
  assert.deepEqual(regionsToClear(record('merge')), []);
});

test('矩阵覆盖：所有分支的 op 都在白名单内', () => {
  const OPS = new Set(['create', 'update', 'merge', 'keep', 'trash', 'skip', 'conflict']);
  const CODES = new Set(['PATH_ESCAPE', 'UNMANAGED_COLLISION', 'SEED_KEPT', 'USER_EDIT_CONFLICT',
    'REGION_EDIT_CONFLICT', 'REGION_STRUCTURE_BROKEN', 'NOTHING', 'UNMANAGED_FILE',
    'SEED_ORPHAN_KEPT', 'ORPHAN_USER_EDITED']);
  const cases = [];
  for (const planned of [true, false]) {
    for (const onDisk of [true, false]) {
      for (const policy of ['owned', 'seed', 'merge']) {
        for (const withRecord of [true, false]) {
          for (const state of ['ok', 'edited', 'broken', undefined]) {
            for (const disk of [WRITTEN, 'user-edited', undefined]) {
              cases.push({
                planned, onDisk, policy, regionState: state,
                record: withRecord ? record(policy) : undefined,
                diskSha256: disk,
              });
            }
          }
        }
      }
    }
  }
  for (const c of cases) {
    const r = decide(c);
    assert.ok(OPS.has(r.op), `未知 op ${r.op}`);
    if (r.code) assert.ok(CODES.has(r.code), `未知 code ${r.code}`);
  }
  assert.ok(cases.length >= 288, `矩阵样本过少：${cases.length}`);
});

// 企业级差距清单 P0-1：审计日志要能回答「这条决策走了矩阵哪一行」，
// 所以 decide 的每个返回都带 matrixRow。下面把 14 行逐行钉死。
test('matrixRow 与方案 §1.2 的 14 行一一对应', () => {
  const cases = [
    // 1 有/任意/无 → create
    [1, { planned: true, policy: 'owned', onDisk: false, record: undefined }],
    [1, { planned: true, policy: 'seed', onDisk: false, record: undefined }],
    // 2 有/任意/有/无清单 → skip UNMANAGED_COLLISION
    [2, { planned: true, policy: 'owned', onDisk: true, record: undefined }],
    // 3 有/owned/有/有/哈希一致 → update
    [3, { planned: true, policy: 'owned', onDisk: true, record: record('owned'), diskSha256: WRITTEN }],
    // 4 有/owned/有/有/哈希不一致 → conflict USER_EDIT_CONFLICT
    [4, { planned: true, policy: 'owned', onDisk: true, record: record('owned'), diskSha256: 'user-edited' }],
    // 5 有/seed/有 → skip SEED_KEPT
    [5, { planned: true, policy: 'seed', onDisk: true, record: record('seed') }],
    // 6 有/merge/区域一致 → merge
    [6, { planned: true, policy: 'merge', onDisk: true, record: record('merge'), regionState: 'ok' }],
    // 7 有/merge/区域内被改 → conflict REGION_EDIT_CONFLICT
    [7, { planned: true, policy: 'merge', onDisk: true, record: record('merge'), regionState: 'edited' }],
    // 8 有/merge/标记结构坏 → conflict REGION_STRUCTURE_BROKEN
    [8, { planned: true, policy: 'merge', onDisk: true, record: record('merge'), regionState: 'broken' }],
    // 9 无/owned/一致 → trash
    [9, { planned: false, policy: 'owned', onDisk: true, record: record('owned'), diskSha256: WRITTEN }],
    // 10 无/owned/不一致 → skip ORPHAN_USER_EDITED
    [10, { planned: false, policy: 'owned', onDisk: true, record: record('owned'), diskSha256: 'user-edited' }],
    // 11 无/seed → skip SEED_ORPHAN_KEPT
    [11, { planned: false, policy: 'seed', onDisk: true, record: record('seed') }],
    // 12 无/merge → keep
    [12, { planned: false, policy: 'merge', onDisk: true, record: record('merge') }],
    // 13 任意/有/无清单/非计划 → skip UNMANAGED_FILE
    [13, { planned: false, policy: 'owned', onDisk: true, record: undefined }],
    // 14 路径越界
    [14, { planned: true, policy: 'owned', onDisk: false, record: undefined, pathEscaped: true }],
  ];
  for (const [want, input] of cases) {
    assert.equal(rowOf(input), want, `期望矩阵第 ${want} 行，实际 ${rowOf(input)}`);
  }
  // 矩阵未覆盖的内部短路（磁盘上压根没这个文件）用 0 表示，不能冒充任何一行
  assert.equal(rowOf({ planned: false, policy: 'owned', onDisk: false, record: record('owned') }), 0);
});

