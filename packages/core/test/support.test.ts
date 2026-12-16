// support.ts —— 目标矩阵与支持等级
// 方案 v2.1 第 9 节：TemplatePack 声明 supportedRange + testedTargets 七元组
// （mc + loader + loaderVersion + pluginVersion + gradle + java + mappings）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  satisfiesRange,
  supportLevel,
  comboKey,
  defaultPolicy,
} from '../src/index.ts';

const combo = (over = {}) => ({
  mc: '1.21.11',
  loader: 'fabric',
  loaderVersion: '0.20.1',
  plugin: 'loom',
  pluginVersion: '1.19.7',
  gradle: '9.9.3',
  java: 25,
  mappings: 'official',
  ...over,
});

test('satisfiesRange：单条件与空条件', () => {
  assert.equal(satisfiesRange('1.21.11', '>=1.21'), true);
  assert.equal(satisfiesRange('1.21', '>=1.21.11'), false);
  assert.equal(satisfiesRange('1.20.1', '<1.21'), true);
  assert.equal(satisfiesRange('1.21', '<1.21'), false);
  assert.equal(satisfiesRange('1.21.1', '=1.21.1'), true);
  assert.equal(satisfiesRange('1.21.1', '1.21.1'), true);
  assert.equal(satisfiesRange('1.21.1', '1.21.2'), false);
  assert.equal(satisfiesRange('1.21.1', ''), false);
});

test('satisfiesRange：多条件空格分隔、全部满足', () => {
  assert.equal(satisfiesRange('1.21.11', '>=1.21.9 <1.22'), true);
  assert.equal(satisfiesRange('1.21.4', '>=1.21.9 <1.22'), false);
  assert.equal(satisfiesRange('1.22', '>=1.21.9 <1.22'), false);
  assert.equal(satisfiesRange('1.21.2', '>=1.21.1 <=1.21.4'), true);
});

test('satisfiesRange：版本段数不同按 0 补齐比较', () => {
  assert.equal(satisfiesRange('1.21', '>=1.21.0'), true);
  assert.equal(satisfiesRange('1.21.0', '=1.21'), true);
  assert.equal(satisfiesRange('1.21', '>1.21.0'), false);
  assert.equal(satisfiesRange('1.21.11', '>=1.21.9'), true);
});

test('satisfiesRange：畸形区间返回 false 而不抛', () => {
  assert.equal(satisfiesRange('1.21', '!!'), false);
  assert.equal(satisfiesRange('1.21', '>= '), false);
});

test('comboKey：八字段全等才算同一组合（任一字段不同即不同键）', () => {
  assert.equal(comboKey(combo()), comboKey(combo()));
  for (const k of ['mc', 'loader', 'loaderVersion', 'plugin', 'pluginVersion', 'gradle', 'java', 'mappings']) {
    const other = combo();
    other[k] = k === 'java' ? 21 : 'other';
    assert.notEqual(comboKey(combo()), comboKey(other), `${k} 不同应判为不同组合`);
  }
  // java 参与键：25 与 21 不同
  assert.notEqual(comboKey(combo({ java: 25 })), comboKey(combo({ java: 21 })));
});

test('comboKey：稳定且可区分的复合键', () => {
  assert.equal(comboKey(combo()), comboKey(combo()));
  assert.equal(comboKey(combo()), '1.21.11|fabric|0.20.1|loom|1.19.7|9.9.3|25|official');
  assert.notEqual(comboKey(combo()), comboKey(combo({ java: 21 })));
});

test('supportLevel：testedTargets 命中 passed → supported', () => {
  const pack = { supportedRange: '>=1.21 <1.22', testedTargets: [{ ...combo(), status: 'passed' }] };
  assert.equal(supportLevel(pack, combo()), 'supported');
});

test('supportLevel：命中但 status 非 passed → broken', () => {
  const pack = { supportedRange: '>=1.21 <1.22', testedTargets: [{ ...combo(), status: 'broken' }] };
  assert.equal(supportLevel(pack, combo()), 'broken');
});

test('supportLevel：未命中但在区间内 → experimental', () => {
  const pack = { supportedRange: '>=1.21 <1.22', testedTargets: [{ ...combo(), status: 'passed' }] };
  assert.equal(supportLevel(pack, combo({ mc: '1.21.4' })), 'experimental');
  assert.equal(supportLevel(pack, combo({ java: 21 })), 'experimental');
});

test('supportLevel：区间外 → unsupported', () => {
  const pack = { supportedRange: '>=1.21 <1.22', testedTargets: [] };
  assert.equal(supportLevel(pack, combo({ mc: '1.20.1' })), 'unsupported');
  assert.equal(supportLevel(pack, combo({ mc: '1.22' })), 'unsupported');
});

test('supportLevel：broken 优先于区间判断（同组合实测失败就不放开）', () => {
  const pack = { supportedRange: '>=1.0', testedTargets: [{ ...combo(), status: 'broken' }] };
  assert.equal(supportLevel(pack, combo()), 'broken');
});

test('defaultPolicy：registry/scaffold → merge，asset → seed，其余 owned', () => {
  assert.equal(defaultPolicy('.java', 'registry'), 'merge');
  assert.equal(defaultPolicy('.kts', 'scaffold'), 'merge');
  assert.equal(defaultPolicy('.png', 'asset'), 'seed');
  assert.equal(defaultPolicy('.json', 'data'), 'owned');
  assert.equal(defaultPolicy('.java', undefined), 'owned');
});
