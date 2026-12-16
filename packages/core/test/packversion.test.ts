// packversion.ts —— pack.mcmeta 版本换算
// CHANGELOG 实测：1.21.11 → resource_major 75 / resource_minor 0 / data_major 94 / data_minor 1；
// 产出 min_format/max_format [75,0]。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GenError,
  toPackVersion,
  formatPackVersion,
  comparePackVersion,
  buildPackMeta,
  parsePackVersionBlock,
  packVersionsFromVersionJson,
  packVersionsFor,
  emitPackMeta,
  VERIFIED_PACK_VERSIONS,
  RESOURCE_ROOT,
} from '../src/index.ts';

const bad = (v) => {
  try {
    toPackVersion(v);
  } catch (err) {
    assert.ok(err instanceof GenError, '应为 GenError');
    return err.code;
  }
  return 'NO_THROW';
};

test('toPackVersion：数字 → {n,0}', () => {
  assert.deepEqual(toPackVersion(1), { major: 1, minor: 0 });
  assert.deepEqual(toPackVersion(0), { major: 0, minor: 0 });
  assert.deepEqual(toPackVersion(84), { major: 84, minor: 0 });
  assert.deepEqual(toPackVersion(2 ** 31), { major: 2 ** 31, minor: 0 });
});

test('toPackVersion：字符串 "a" / "a.b" 都接受', () => {
  assert.deepEqual(toPackVersion('84'), { major: 84, minor: 0 });
  assert.deepEqual(toPackVersion('101.1'), { major: 101, minor: 1 });
  assert.deepEqual(toPackVersion('1.5'), { major: 1, minor: 5 });
  assert.deepEqual(toPackVersion('0.0'), { major: 0, minor: 0 });
});

test('toPackVersion：数组 1 或 2 个元素', () => {
  assert.deepEqual(toPackVersion([75]), { major: 75, minor: 0 });
  assert.deepEqual(toPackVersion([75, 0]), { major: 75, minor: 0 });
  assert.deepEqual(toPackVersion([94, 1]), { major: 94, minor: 1 });
});

test('toPackVersion：对象 {major} / {major,minor}', () => {
  assert.deepEqual(toPackVersion({ major: 75 }), { major: 75, minor: 0 });
  assert.deepEqual(toPackVersion({ major: 75, minor: 0 }), { major: 75, minor: 0 });
  assert.deepEqual(toPackVersion({ major: 94, minor: 1 }), { major: 94, minor: 1 });
  assert.deepEqual(toPackVersion({ major: 0, minor: 0 }), { major: 0, minor: 0 });
});

test('toPackVersion：非法形态一律 PACK_VERSION_INVALID', () => {
  for (const v of [-1, 1.5, NaN, Infinity, '', '84.', '.5', '1.x', ' 84', '1.2.3', [], [1, 2, 3], [1, -1], [1, 1.5], {}, { major: -1 }, { major: 1.2 }, { major: 1, minor: -1 }, { major: '1' }, null, undefined, true, Symbol('x')]) {
    assert.equal(bad(v), 'PACK_VERSION_INVALID', `应拒绝 ${String(v)}`);
  }
});

test('formatPackVersion / comparePackVersion', () => {
  assert.equal(formatPackVersion({ major: 75, minor: 0 }), '75.0');
  assert.equal(formatPackVersion({ major: 101, minor: 1 }), '101.1');
  assert.ok(comparePackVersion({ major: 1, minor: 0 }, { major: 2, minor: 0 }) < 0);
  assert.ok(comparePackVersion({ major: 2, minor: 1 }, { major: 2, minor: 0 }) > 0);
  assert.equal(comparePackVersion({ major: 3, minor: 4 }, { major: 3, minor: 4 }), 0);
});

test('buildPackMeta：legacy 用 pack_format，ranged 用 min/max_format', () => {
  assert.deepEqual(buildPackMeta('legacy', { major: 34, minor: 0 }, 'desc'), {
    pack: { description: 'desc', pack_format: 34 },
  });
  assert.deepEqual(buildPackMeta('ranged', { major: 75, minor: 0 }, 'desc'), {
    pack: { description: 'desc', min_format: [75, 0], max_format: [75, 0] },
  });
});

test('parsePackVersionBlock：四字段形态（1.21.11 实测值）', () => {
  const parsed = parsePackVersionBlock({
    resource_major: 75,
    resource_minor: 0,
    data_major: 94,
    data_minor: 1,
  });
  assert.deepEqual(parsed, {
    resource: { major: 75, minor: 0 },
    data: { major: 94, minor: 1 },
  });
});

test('parsePackVersionBlock：resource/data 子对象形态', () => {
  assert.deepEqual(parsePackVersionBlock({ resource: [75, 0], data: [94, 1] }), {
    resource: { major: 75, minor: 0 },
    data: { major: 94, minor: 1 },
  });
  assert.deepEqual(parsePackVersionBlock({ resource: 34, data: 41 }), {
    resource: { major: 34, minor: 0 },
    data: { major: 41, minor: 0 },
  });
});

test('parsePackVersionBlock：缺失/畸形返回 null', () => {
  assert.equal(parsePackVersionBlock(null), null);
  assert.equal(parsePackVersionBlock(undefined), null);
  assert.equal(parsePackVersionBlock([]), null);
  assert.equal(parsePackVersionBlock({}), null);
  assert.equal(parsePackVersionBlock({ foo: 1 }), null);
  assert.equal(parsePackVersionBlock({ resource: 'x' }), null);
  assert.equal(parsePackVersionBlock({ resource_major: 'x' }), null);
  // 缺 minor 时按 0 补
  assert.deepEqual(parsePackVersionBlock({ resource_major: 75, data_major: 94 }), {
    resource: { major: 75, minor: 0 },
    data: { major: 94, minor: 0 },
  });
});

test('packVersionsFromVersionJson：从 version.json 文本解析', () => {
  const text = JSON.stringify({ id: '1.21.11', pack_version: { resource_major: 75, resource_minor: 0, data_major: 94, data_minor: 1 } });
  assert.deepEqual(packVersionsFromVersionJson(text), {
    resource: { major: 75, minor: 0 },
    data: { major: 94, minor: 1 },
  });
  assert.equal(packVersionsFromVersionJson('not json'), null);
  assert.equal(packVersionsFromVersionJson('{}'), null);
});

test('VERIFIED_PACK_VERSIONS 表与 packVersionsFor', () => {
  assert.deepEqual(VERIFIED_PACK_VERSIONS['1.21.11'], {
    resource: { major: 75, minor: 0 },
    data: { major: 94, minor: 1 },
  });
  assert.deepEqual(packVersionsFor('1.21.11'), VERIFIED_PACK_VERSIONS['1.21.11']);
  assert.equal(packVersionsFor('1.20.1'), null);
  assert.equal(packVersionsFor('26.3'), null);
});

test('emitPackMeta：1.21.11 走 ranged，产出 min/max_format [75,0]', () => {
  const meta = emitPackMeta('1.21.11', 'desc');
  assert.ok(meta);
  assert.equal(meta.rel, `${RESOURCE_ROOT}/pack.mcmeta`);
  assert.equal(meta.style, 'ranged');
  const json = JSON.parse(meta.content);
  assert.deepEqual(json.pack.min_format, [75, 0]);
  assert.deepEqual(json.pack.max_format, [75, 0]);
  assert.equal(json.pack.pack_format, undefined);
  assert.equal(json.pack.description, 'desc');
  assert.ok(meta.content.endsWith('\n'), 'pack.mcmeta 末尾要有换行');
});

test('emitPackMeta：未知版本返回 null（不猜版本号）', () => {
  assert.equal(emitPackMeta('1.20.1', 'desc'), null);
  assert.equal(emitPackMeta('26.3', 'desc'), null);
});

test('emitPackMeta：显式传 versions 时可覆盖（探测到的值优先）', () => {
  const meta = emitPackMeta('1.21.11', 'x', { resource: { major: 76, minor: 0 }, data: { major: 95, minor: 0 } });
  assert.deepEqual(JSON.parse(meta.content).pack.min_format, [76, 0]);
});
