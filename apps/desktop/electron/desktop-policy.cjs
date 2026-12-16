'use strict';

const path = require('node:path');
const { pathToFileURL } = require('node:url');

function fullPath(value, label) {
  if (typeof value !== 'string' || !path.isAbsolute(value) ||
      (process.platform === 'win32' && !path.parse(value).root.match(/^(?:[a-z]:[\\/]|\\\\)/i))) {
    throw new Error(label + ' 必须是完整的绝对路径');
  }
  return path.resolve(value);
}

function desktopLayout({ isPackaged, executable, dist, env = {} }) {
  const workbench = isPackaged
    ? (env.PORTABLE_EXECUTABLE_DIR
      ? fullPath(env.PORTABLE_EXECUTABLE_DIR, 'PORTABLE_EXECUTABLE_DIR')
      : path.dirname(executable))
    : path.resolve(dist, '../../..');
  return {
    workbench,
    data: env.MODWORK_DATA_ROOT ? fullPath(env.MODWORK_DATA_ROOT, 'MODWORK_DATA_ROOT') : path.join(workbench, 'data'),
    runtime: env.MODWORK_RUNTIME_ROOT ? fullPath(env.MODWORK_RUNTIME_ROOT, 'MODWORK_RUNTIME_ROOT') : path.join(workbench, 'runtime'),
  };
}

function sameWorkbenchPage(value, renderer) {
  try {
    const candidate = new URL(value);
    if (candidate.protocol !== 'file:' || candidate.search || candidate.username || candidate.password) return false;
    candidate.hash = '';
    return candidate.href === pathToFileURL(renderer).href;
  } catch {
    return false;
  }
}

function trustedWorkbenchFrame(frame, renderer) {
  return Boolean(frame && !frame.parent && sameWorkbenchPage(frame.url, renderer));
}

function rendererWebPreferences(preload) {
  return {
    preload,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  };
}

function guardWorkbenchWindow(win, renderer) {
  const wc = win.webContents;
  wc.on('will-navigate', (event, url) => {
    if (!sameWorkbenchPage(url, renderer)) event.preventDefault();
  });
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.session.setPermissionRequestHandler((_wc, _permission, respond) => respond(false));
  wc.session.setPermissionCheckHandler(() => false);
}

module.exports = { desktopLayout, sameWorkbenchPage, trustedWorkbenchFrame, rendererWebPreferences, guardWorkbenchWindow };
