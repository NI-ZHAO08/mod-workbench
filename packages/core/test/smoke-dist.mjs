// 验证构建产物 apps/desktop/dist/core.cjs 与恢复源码行为一致。
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const c = require('../../../apps/desktop/dist/core.cjs');

console.log('exports=' + Object.keys(c).length);
const requiredExports = ['toPackVersion', 'sha256', 'profileFor', 'mergeFile', 'defaultSpec', 'defaultPolicy'];
for (const name of requiredExports) {
  assert.ok(Object.hasOwn(c, name), `缺少构建产物公开导出：${name}`);
}
assert.deepEqual(c.toPackVersion('84'), { major: 84, minor: 0 });
assert.equal(c.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
assert.equal(c.profileFor('1.21.11').id ?? c.profileFor('1.21.11'), 'r-ranged');
assert.equal(c.profileFor('1.20.1').id ?? c.profileFor('1.20.1'), 'r-legacy');

const sample = ['a', '// @gen:start x', 'body', '// @gen:end x', ''].join('\n');
assert.equal(c.mergeFile(sample, { x: 'B' }), 'a\n// @gen:start x\nB\n// @gen:end x\n');
console.log('mergeFile ok');
console.log('defaultSpec =', JSON.stringify(c.defaultSpec()));
console.log('POLICY keys =', Object.keys(c.defaultPolicy()).join(','));
console.log('SMOKE-DIST OK');
