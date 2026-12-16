// 构建桌面壳产物：core 打成 CJS，renderer 打成 IIFE，静态资源原样拷贝。
// 用法: node apps/desktop/build.mjs [--watch]
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(here, 'dist');
const rendererOut = path.join(outDir, 'renderer');
const watch = process.argv.includes('--watch');

const copy = (from, to) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
};

const copyStatics = () => {
  // 界面只跑在桌面壳里（浏览器直开路径已废弃），所以 index.html 直接引用 app.js，
  // 打包产物与源码同一份，不再改写 script 标签。
  const html = fs.readFileSync(path.join(root, 'apps/web/index.html'), 'utf8');
  fs.mkdirSync(rendererOut, { recursive: true });
  fs.writeFileSync(path.join(rendererOut, 'index.html'), html, 'utf8');
  copy(path.join(root, 'apps/web/styles.css'), path.join(rendererOut, 'styles.css'));
  copy(path.join(here, 'electron/main.cjs'), path.join(outDir, 'main.cjs'));
  copy(path.join(here, 'electron/preload.cjs'), path.join(outDir, 'preload.cjs'));
  copy(path.join(here, 'electron/desktop-policy.cjs'), path.join(outDir, 'desktop-policy.cjs'));
};

const common = {
  bundle: true,
  logLevel: 'info',
  metafile: true,
  sourcemap: false,
  legalComments: 'none',
};

const targets = [
  {
    ...common,
    entryPoints: [path.join(root, 'packages/core/src/index.ts')],
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    outfile: path.join(outDir, 'core.cjs'),
  },
  {
    ...common,
    entryPoints: [path.join(root, 'apps/web/js/app.js')],
    platform: 'browser',
    format: 'iife',
    target: 'es2020',
    outfile: path.join(rendererOut, 'app.js'),
  },
];

fs.mkdirSync(rendererOut, { recursive: true });
copyStatics();

if (watch) {
  const { context } = await import('esbuild');
  for (const t of targets) {
    const ctx = await context(t);
    await ctx.watch();
    console.log('watching ' + path.relative(root, t.outfile));
  }
  fs.watch(path.join(root, 'apps/web/index.html'), copyStatics);
} else {
  for (const t of targets) {
    const res = await build(t);
    const out = Object.keys(res.metafile.outputs).find((k) => k.endsWith('.cjs') || k.endsWith('app.js'));
    const bytes = out ? res.metafile.outputs[out].bytes : '?';
    console.log('built ' + path.relative(root, t.outfile) + ' (' + bytes + ' B)');
  }
}
