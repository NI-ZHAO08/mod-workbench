// scripts/package-portable.mjs —— 便携版打包
//
// 便携版 = 单个 exe，双击直接跑，不写注册表、不建快捷方式，适合发给别人试用。
// electron-builder 的 portable 目标默认会把图标落成 Electron 默认图标，所以这里做三件事：
//  ① 若 build/icon.ico 存在就先校验尺寸（≥256×256，否则 electron-builder 会静默回退默认图标）；
//  ② 交给 electron-builder 只打 portable 目标（不重复构建 NSIS）；
//  ③ 把产物路径、体积打印出来，方便直接发。
import { spawn } from 'node:child_process';
import { existsSync, statSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ICON = path.join(ROOT, 'build', 'icon.ico');
const PKG = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

/** 读 ICO 头：ICONDIR.imageCount 与各条目的宽高字节（0 表示 256）。 */
function inspectIco(file) {
  const buf = readFileSync(file);
  if (buf.length < 6 || buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) {
    return { ok: false, why: '不是合法 ICO（ICONDIR 头不对）' };
  }
  const count = buf.readUInt16LE(4);
  let max = 0;
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    if (off + 16 > buf.length) break;
    const w = buf.readUInt8(off) || 256;
    const h = buf.readUInt8(off + 1) || 256;
    max = Math.max(max, Math.min(w, h));
  }
  return max >= 256
    ? { ok: true, count, max }
    : { ok: false, why: `最大边长 ${max} < 256，electron-builder 会回退默认图标` };
}

if (existsSync(ICON)) {
  const info = inspectIco(ICON);
  if (info.ok) {
    console.log(`图标 build/icon.ico 可用（${info.count} 个尺寸，最大 ${info.max}）`);
  } else {
    console.warn(`⚠ build/icon.ico ${info.why} —— 便携版会用 Electron 默认图标`);
  }
} else {
  console.warn('⚠ 未找到 build/icon.ico —— 便携版会用 Electron 默认图标（待办：补 256×256 图标）');
}

const args = [
  'electron-builder',
  '--win',
  'portable',
  '--x64',
  `--config.productName=${PKG.name === 'mod-workbench' ? '模组工作台' : PKG.name}`,
];

console.log(`> npx ${args.join(' ')}`);
const child = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', args, {
  cwd: ROOT,
  stdio: 'inherit',
  env: {
    ...process.env,
    ELECTRON_BUILDER_BINARIES_MIRROR:
      process.env.ELECTRON_BUILDER_BINARIES_MIRROR || 'https://cdn.npmmirror.com/binaries/electron-builder-binaries/',
  },
});

child.on('exit', (code) => {
  if (code !== 0) {
    console.error(`便携版打包失败，退出码 ${code}`);
    process.exit(code ?? 1);
  }
  const out = path.join(ROOT, 'release');
  const name = `模组工作台-${PKG.version}-portable.exe`;
  const file = path.join(out, name);
  if (existsSync(file)) {
    const mb = (statSync(file).size / 1024 / 1024).toFixed(1);
    console.log(`✓ 便携版 → ${file}（${mb} MB）`);
  } else {
    console.log(`打包完成，产物在 ${out}（未找到精确文件名 ${name}，请按 release/ 里的实际产物为准）`);
  }
});
