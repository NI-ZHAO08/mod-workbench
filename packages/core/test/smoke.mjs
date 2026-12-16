// 恢复后冒烟：确认常用公开接口与纯函数行为和发行版一致。
import * as core from '../src/index.ts';
import assert from 'node:assert/strict';

const keys = Object.keys(core).sort();
console.log('exports=' + keys.length);
const requiredExports = [
  'toPackVersion', 'parseMc', 'sha256', 'SPEC_FILENAME', 'SPEC_SCHEMA_VERSION',
  'RESOURCE_ROOT', 'PROFILES', 'VERIFIED_PACK_VERSIONS', 'profileFor',
  'defaultPolicy', 'defaultSpec', 'scanRegions', 'regionBody', 'mergeFile', 'stripRegions',
];
for (const name of requiredExports) {
  assert.ok(Object.hasOwn(core, name), `缺少公开导出：${name}`);
}

// 版本解析
assert.deepEqual(core.toPackVersion('84'), core.toPackVersion('84'));
console.log('toPackVersion("84") =', JSON.stringify(core.toPackVersion('84')));
console.log('toPackVersion("101.1") =', JSON.stringify(core.toPackVersion('101.1')));
for (const bad of [-1, 1.5, Number.NaN, '', '1.x', ' 84', [], [1, 2, 3], {}, null]) {
  assert.throws(() => core.toPackVersion(bad), /.*/, 'should throw: ' + JSON.stringify(bad));
}
console.log('toPackVersion("1.5") =', JSON.stringify(core.toPackVersion('1.5')),
  '| [101,1] =', JSON.stringify(core.toPackVersion([101, 1])),
  '| {major:75,minor:0} =', JSON.stringify(core.toPackVersion({ major: 75, minor: 0 })));

// MC 版本解析
const mc = core.parseMc('1.21.11');
console.log('parseMc("1.21.11") =', JSON.stringify(mc));

// 哈希
console.log('sha256("abc") =', core.sha256('abc'));
assert.equal(core.sha256('abc').length, 64);

// 常量
console.log('SPEC_FILENAME =', core.SPEC_FILENAME, '| SCHEMA =', core.SPEC_SCHEMA_VERSION);
console.log('RESOURCE_ROOT =', core.RESOURCE_ROOT);
console.log('PROFILES =', Array.isArray(core.PROFILES) ? core.PROFILES.map((p) => p.id).join(',') : typeof core.PROFILES);
console.log('VERIFIED_PACK_VERSIONS =', JSON.stringify(core.VERIFIED_PACK_VERSIONS));

// 资源档位选择
for (const v of ['1.20.1', '1.21.1', '1.21.4', '1.21.9', '1.21.11']) {
  const p = core.profileFor(v);
  console.log('profileFor(' + v + ') =', p && (p.id || p));
}

// 默认策略与 spec
console.log('defaultPolicy keys =', Object.keys(core.defaultPolicy()).join(','));
const spec = core.defaultSpec();
console.log('defaultSpec keys =', Object.keys(spec).join(','));

// 区域扫描/渲染
const sample = [
  'plugins { id("fabric-loom") }',
  '// @gen:start deps',
  'implementation("x:y:1")',
  '// @gen:end deps',
  ''
].join('\n');
const scan = core.scanRegions(sample);
const ids = [...scan.regions.keys()];
console.log('scanRegions ids =', JSON.stringify(ids), '| eol =', JSON.stringify(scan.eol));
assert.deepEqual(ids, ['deps']);
const body0 = core.regionBody(scan, scan.regions.get('deps')[0]);
console.log('regionBody =', JSON.stringify(body0));
const merged = core.mergeFile(sample, { deps: 'implementation("a:b:2")' });
console.log('mergeFile =', JSON.stringify(merged));
assert.ok(merged.includes('implementation("a:b:2")'));
const stripped = core.stripRegions(sample);
console.log('stripRegions =', JSON.stringify(stripped));
assert.ok(!stripped.includes('implementation("x:y:1")'), 'stripRegions 应清空区域体');
assert.ok(stripped.includes('@gen:start deps'), 'stripRegions 保留标记行（对齐方案第 12 行：只清空区域体）');

console.log('SMOKE OK');
