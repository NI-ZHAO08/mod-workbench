
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { desktopLayout, sameWorkbenchPage, trustedWorkbenchFrame, rendererWebPreferences } = require('../electron/desktop-policy.cjs');

const root = path.resolve('临时 模组工作台');
const executable = path.join(root, '安装', '模组工作台.exe');
const dist = path.join(root, '源码', 'apps', 'desktop', 'dist');
const renderer = path.join(dist, 'renderer', 'index.html');

test('目录版、单文件外层和开发版各自选择正确的工作台根', () => {
  assert.deepEqual(desktopLayout({ isPackaged: true, executable, dist }), {
    workbench: path.dirname(executable), data: path.join(path.dirname(executable), 'data'),
    runtime: path.join(path.dirname(executable), 'runtime'),
  });
  const outer = path.join(root, '单文件外层');
  assert.equal(desktopLayout({ isPackaged: true, executable, dist, env: { PORTABLE_EXECUTABLE_DIR: outer } }).data, path.join(outer, 'data'));
  assert.equal(desktopLayout({ isPackaged: false, executable, dist, env: { PORTABLE_EXECUTABLE_DIR: outer } }).workbench, path.join(root, '源码'));
});

test('测试数据根和运行时根可隔离，并拒绝相对目录配置', () => {
  const data = path.join(root, '新数据'), runtime = path.join(root, '运行时');
  const result = desktopLayout({ isPackaged: true, executable, dist, env: { MODWORK_DATA_ROOT: data, MODWORK_RUNTIME_ROOT: runtime } });
  assert.equal(result.data, data);
  assert.equal(result.runtime, runtime);
  assert.throws(() => desktopLayout({ isPackaged: true, executable, dist, env: { MODWORK_DATA_ROOT: 'data' } }), /绝对路径/);
});

test('渲染桥只识别工作台页面顶层框架，并保持隔离', () => {
  const url = pathToFileURL(renderer).href;
  assert.equal(sameWorkbenchPage(url + '#tab', renderer), true);
  assert.equal(sameWorkbenchPage(pathToFileURL(path.join(root, '其他文件.html')).href, renderer), false);
  assert.equal(trustedWorkbenchFrame({ url, parent: null }, renderer), true);
  assert.equal(trustedWorkbenchFrame({ url, parent: {} }, renderer), false);
  assert.deepEqual(rendererWebPreferences('preload'), {
    preload: 'preload', contextIsolation: true, nodeIntegration: false, sandbox: true,
  });
});
