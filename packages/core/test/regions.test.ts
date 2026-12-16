// regions.ts —— 区域标记扫描、合并、剥离
// 方案 v2.1 第 5 节：标记独占一行、名字符合 ^[a-z][a-z0-9_.-]{0,63}$、
// 禁嵌套/交叉/重复、混合换行直接拒绝。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GenError,
  scanRegions,
  regionBody,
  listRegions,
  mergeFile,
  stripRegions,
  renderBlock,
  sha256,
} from '../src/index.ts';

const MARK = (kind, id, indent = '') => `${indent}// @gen:${kind} ${id}`;

function codeOf(fn) {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof GenError, `期望 GenError，实际 ${err && err.constructor && err.constructor.name}`);
    return err.code;
  }
  return 'NO_THROW';
}

test('正常扫描：单区域、区域体、区域名列表', () => {
  const src = [MARK('start', 'items'), 'ITEMS', MARK('end', 'items'), 'tail'].join('\n');
  const scan = scanRegions(src);
  assert.equal(scan.eol, '\n');
  assert.deepEqual(listRegions(src), ['items']);
  const r = scan.regions.get('items')[0];
  assert.deepEqual(r, { startLine: 0, endLine: 2, indent: '' });
  assert.equal(regionBody(scan, r), 'ITEMS');
});

test('缩进标记：regionBody 不含缩进，indent 被记录', () => {
  const src = [`class A {`, `${MARK('start', 'items', '  ')}`, '  ITEMS', `${MARK('end', 'items', '  ')}`, `}`, ''].join('\n');
  const scan = scanRegions(src);
  const r = scan.regions.get('items')[0];
  assert.equal(r.indent, '  ');
  assert.equal(regionBody(scan, r), '  ITEMS');
});

test('同名区域出现两次 → 列表长度 2（由调用方判 REGION_DUPLICATED）', () => {
  const src = [MARK('start', 'a'), 'x', MARK('end', 'a'), MARK('start', 'a'), 'y', MARK('end', 'a')].join('\n');
  assert.equal(scanRegions(src).regions.get('a').length, 2);
});

test('嵌套 → REGION_NESTED', () => {
  const src = [MARK('start', 'outer'), MARK('start', 'inner'), MARK('end', 'inner'), MARK('end', 'outer')].join('\n');
  assert.equal(codeOf(() => scanRegions(src)), 'REGION_NESTED');
});

test('交叉结束 → REGION_CROSSED', () => {
  const src = [MARK('start', 'a'), MARK('start', 'b'), MARK('end', 'a'), MARK('end', 'b')].join('\n');
  // 嵌套先命中，改用不嵌套但错序的写法
  const crossed = [MARK('start', 'a'), 'x', MARK('end', 'b')].join('\n');
  assert.equal(codeOf(() => scanRegions(src)), 'REGION_NESTED');
  assert.equal(codeOf(() => scanRegions(crossed)), 'REGION_CROSSED');
});

test('孤立 end → REGION_UNMATCHED_END；未闭合 start → REGION_UNMATCHED_START', () => {
  assert.equal(codeOf(() => scanRegions([MARK('end', 'a')].join('\n'))), 'REGION_UNMATCHED_END');
  assert.equal(codeOf(() => scanRegions([MARK('start', 'a'), 'x'].join('\n'))), 'REGION_UNMATCHED_START');
});

test('非法区域名 → REGION_BAD_NAME（大写、下划线开头、超长）', () => {
  assert.equal(codeOf(() => scanRegions([MARK('start', 'Items'), MARK('end', 'Items')].join('\n'))), 'REGION_BAD_NAME');
  assert.equal(codeOf(() => scanRegions([MARK('start', '_a'), MARK('end', '_a')].join('\n'))), 'REGION_BAD_NAME');
  const long = 'a' + 'b'.repeat(64);
  assert.equal(codeOf(() => scanRegions([MARK('start', long), MARK('end', long)].join('\n'))), 'REGION_BAD_NAME');
});

test('像标记但格式不对（缺名字）→ REGION_BAD_NAME，不当作普通注释', () => {
  assert.equal(codeOf(() => scanRegions(['// @gen:start', 'x'].join('\n'))), 'REGION_BAD_NAME');
  assert.equal(codeOf(() => scanRegions(['// @gen:', 'x'].join('\n'))), 'REGION_BAD_NAME');
});

test('混合换行 → MIXED_EOL', () => {
  assert.equal(codeOf(() => scanRegions('a\r\nb\nc')), 'MIXED_EOL');
});

test('纯 CRLF 文件：eol 识别正确、合并后仍是 CRLF', () => {
  const src = [MARK('start', 'items'), 'OLD', MARK('end', 'items')].join('\r\n');
  const scan = scanRegions(src);
  assert.equal(scan.eol, '\r\n');
  const out = mergeFile(src, { items: 'NEW' });
  assert.ok(out.includes('\r\n'));
  assert.equal(out.includes('\n\n'), false);
  assert.equal(regionBody(scanRegions(out), scanRegions(out).regions.get('items')[0]), 'NEW');
});

test('mergeFile：替换区域体、保留区域外内容与缩进', () => {
  const src = [
    'package x;',
    '',
    MARK('start', 'items', '\t'),
    '\tOLD_1',
    '\tOLD_2',
    MARK('end', 'items', '\t'),
    '',
    'public class A {}',
    '',
  ].join('\n');
  const out = mergeFile(src, { items: 'NEW_1\n\nNEW_2' });
  assert.match(out, /package x;/);
  assert.match(out, /public class A \{\}/);
  assert.match(out, /\tNEW_1/);
  assert.ok(out.includes('\tNEW_2'));
  // 空行不缩进
  assert.ok(out.includes('\n\n\tNEW_2'));
  assert.ok(!out.includes('OLD_1'));
});

test('mergeFile：空串清空区域体但保留标记', () => {
  const src = [MARK('start', 'items'), '\tOLD', MARK('end', 'items')].join('\n');
  const out = mergeFile(src, { items: '' });
  assert.equal(out, [MARK('start', 'items'), MARK('end', 'items')].join('\n'));
});

test('mergeFile：多区域同时替换，倒序处理不串行号', () => {
  const src = [
    MARK('start', 'a'),
    'A0',
    MARK('end', 'a'),
    'mid',
    MARK('start', 'b'),
    'B0',
    MARK('end', 'b'),
  ].join('\n');
  const out = mergeFile(src, { a: 'A1', b: 'B1' });
  assert.equal(
    out,
    [MARK('start', 'a'), 'A1', MARK('end', 'a'), 'mid', MARK('start', 'b'), 'B1', MARK('end', 'b')].join('\n'),
  );
});

test('mergeFile：区域缺失 / 重复 → 对应错误', () => {
  const src = [MARK('start', 'a'), 'x', MARK('end', 'a')].join('\n');
  assert.equal(codeOf(() => mergeFile(src, { missing: 'y' })), 'REGION_MISSING');
  const dup = [MARK('start', 'a'), MARK('end', 'a'), MARK('start', 'a'), MARK('end', 'a')].join('\n');
  assert.equal(codeOf(() => mergeFile(dup, { a: 'z' })), 'REGION_DUPLICATED');
});

test('stripRegions：清空区域体、保留 start/end 标记行', () => {
  const src = ['head', MARK('start', 'a'), 'A', MARK('end', 'a'), 'tail'].join('\n');
  assert.equal(stripRegions(src), ['head', MARK('start', 'a'), MARK('end', 'a'), 'tail'].join('\n'));
});

test('stripRegions：用于 outsideChanged 判定 —— 区域外改动才影响', () => {
  const a = ['head', MARK('start', 'x'), 'A', MARK('end', 'x')].join('\n');
  const b = ['head', MARK('start', 'x'), 'B', MARK('end', 'x')].join('\n');
  const c = ['HEAD2', MARK('start', 'x'), 'A', MARK('end', 'x')].join('\n');
  assert.equal(stripRegions(a), stripRegions(b));
  assert.notEqual(stripRegions(a), stripRegions(c));
});

test('renderBlock：生成带缩进的块文本，emitter 传入的 body 不带基础缩进', () => {
  const block = renderBlock('items', '\t', ['ITEM_1', '', 'ITEM_2']);
  assert.equal(block, ['\t// @gen:start items', '\tITEM_1', '', '\tITEM_2', '\t// @gen:end items'].join('\n'));
  assert.match(block, /^[\t ]+\/\/ @gen:start items$/m);
});

test('渲染 → 扫描往返：renderBlock 产物能被 scanRegions 认回', () => {
  const block = renderBlock('registry_items', '    ', ['A', 'B']);
  const scan = scanRegions(block);
  assert.deepEqual([...scan.regions.keys()], ['registry_items']);
  assert.equal(regionBody(scan, scan.regions.get('registry_items')[0]), '    A\n    B');
});

test('区域名允许点与中划线：a.b-c_d', () => {
  const src = [MARK('start', 'a.b-c_d'), MARK('end', 'a.b-c_d')].join('\n');
  assert.deepEqual(listRegions(src), ['a.b-c_d']);
});

test('sha256 与 regionBody 组合可做 expectedRegionSha 门禁', () => {
  const src = [MARK('start', 'items'), 'ITEMS', MARK('end', 'items')].join('\n');
  const scan = scanRegions(src);
  const expected = sha256(regionBody(scan, scan.regions.get('items')[0]));
  assert.equal(expected.length, 64);
  assert.equal(expected, sha256('ITEMS'));
});
