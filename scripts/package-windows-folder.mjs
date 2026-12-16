// Build first: npm.cmd run build. This command packages existing dist, without rebuilding it.
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const appFiles = [
  'main.cjs', 'preload.cjs', 'core.cjs', 'desktop-policy.cjs',
  'renderer/index.html', 'renderer/app.js', 'renderer/styles.css',
];
const shellFiles = [
  'electron.exe','LICENSE','LICENSES.chromium.html','chrome_100_percent.pak',
  'chrome_200_percent.pak','d3dcompiler_47.dll','dxcompiler.dll','electron_wer.dll',
  'ffmpeg.dll','icudtl.dat','resources.pak',
  'snapshot_blob.bin','v8_context_snapshot.bin','vk_swiftshader_icd.json',
  'vk_swiftshader.dll','vulkan-1.dll',
];
const appPath = 'apps/desktop/dist';
const exeName = '模组工作台.exe';
const dirName = '模组工作台';

function parse(args) {
  if (args.length === 1 && args[0] === '--plan') return {plan: true};
  if (args.length === 2 && args[0] === '--verify' && path.isAbsolute(args[1])) return {verify:path.resolve(args[1])};
  if (args.length !== 2 || args[0] !== '--output' || !path.isAbsolute(args[1])) {
    throw Error('用法: node scripts/package-windows-folder.mjs --plan 、--output <一个不存在的绝对目录> 或 --verify <含程序的绝对目录>');
  }
  return {plan:false, output:path.resolve(args[1])};
}
async function realFile(p) {
  const stat = await fs.lstat(p);
  if (!stat.isFile() || stat.isSymbolicLink() || !stat.size) throw Error('无效的发行输入: ' + p);
}
async function hash(p) {
  const hash = createHash('sha256');
  for await (const block of createReadStream(p)) hash.update(block);
  return hash.digest('hex');
}
async function verify(app) {
  for (const rel of ['locales','resources']) {
    const dir = await fs.lstat(path.join(app,rel));
    if (!dir.isDirectory() || dir.isSymbolicLink()) throw Error('发行子目录无效: '+rel);
  }
  const spec = (await fs.readFile(path.join(app,'SHA256SUMS.txt'),'utf8')).trim().split(/\r?\n/);
  const required = new Set([
    ...shellFiles.map(f => f === 'electron.exe' ? exeName : f),
    'locales/en-US.pak', 'locales/zh-CN.pak', 'resources/app.asar',
  ]);
  const allowed = new Set(required);
  const seen = new Set();
  for (const line of spec) {
    const fields = /^([a-f0-9]{64})  (.+)$/.exec(line);
    if (!fields) throw Error('SHA256SUMS 格式无效');
    const [, expected, name] = fields;
    if ((!allowed.has(name) && !/^locales\/[A-Za-z0-9-]+\.pak$/.test(name)) || seen.has(name)) {
      throw Error('SHA256SUMS 存在无效或重复路径: '+name);
    }
    seen.add(name);
    required.delete(name);
    const p = path.join(app,name);
    await realFile(p);
    if (await hash(p) !== expected) throw Error('SHA-256 不符: '+name);
  }
  if (required.size) throw Error('SHA256SUMS 缺少: '+[...required].join(', '));
  console.log('SHA-256 核验通过: '+seen.size+' 个发行文件');
}
async function stage(out, electron, meta, locales) {
  const work = path.join(out, '.staging');
  const src = path.join(work, 'asar-input');
  const app = path.join(work, dirName);
  await fs.mkdir(path.join(app, 'resources'), {recursive:true});
  await fs.mkdir(path.join(app, 'locales'));
  await fs.mkdir(path.join(src, appPath, 'renderer'), {recursive:true});
  for (const rel of appFiles) await fs.copyFile(path.join(root, appPath, rel), path.join(src, appPath, rel));
  await fs.writeFile(path.join(src, 'package.json'), JSON.stringify(meta, null, 2) + '\n');
  const asar = require('@electron/asar');
  const asarPath = path.join(app, 'resources', 'app.asar');
  await asar.createPackage(src, asarPath);
  const actual = asar.listPackage(asarPath).map(p => p.replace(/^[/\\]/,'').replaceAll('\\','/')).filter(p=>!['apps','apps/desktop',appPath,appPath+'/renderer'].includes(p)).sort();
  const expected = ['package.json', ...appFiles.map(p=>appPath+'/'+p)].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error('app.asar 内容与发行白名单不匹配');
  for (const name of shellFiles) {
    const target = name === 'electron.exe' ? exeName : name;
    await fs.copyFile(path.join(electron, name), path.join(app, target));
  }
  for (const name of locales) await fs.copyFile(path.join(electron,'locales',name), path.join(app,'locales',name));
  const files = [...shellFiles.map(f => f === 'electron.exe' ? exeName : f), ...locales.map(f=>'locales/'+f), 'resources/app.asar'].sort();
  const checksums = await Promise.all(files.map(async f => (await hash(path.join(app,f)))+'  '+f));
  await fs.writeFile(path.join(app,'SHA256SUMS.txt'),checksums.join('\n')+'\n');
  await fs.writeFile(path.join(app,'开始使用.txt'), [
    'Minecraft Java 模组工作台 Windows x64 独立目录版',
    '解压整个目录后运行 '+exeName+'，不要只移动 EXE。',
    '此包不含既有工程、模型、Java/Gradle 或游戏缓存。首次构建、试玩可能需要下载依赖。',
    '首次启动会在程序目录创建 data；可选工具链和模型由程序从 runtime 目录或已配置路径查找。',
    '请保存现有工程的备份；不要将本目录覆盖到旧版。用「打开 / 新建工程」选择要编辑的工程。',
    'SHA256SUMS.txt 给出发行文件的校验值；它不是代码签名。',
  ].join('\r\n')+'\r\n');
  // out was just created exclusively; nothing inside can be an older release.
  await fs.rename(app,path.join(out,dirName));
  for (const rel of [...appFiles,'package.json']) {
    await fs.unlink(rel === 'package.json' ? path.join(src,rel) : path.join(src,appPath,rel));
  }
  for (const dir of [appPath+'/renderer',appPath,'apps/desktop','apps','']) await fs.rmdir(path.join(src,dir));
  await fs.rmdir(work);
  console.log('启动文件: '+path.join(out,dirName,exeName));
  console.log('app.asar SHA-256: '+await hash(path.join(out,dirName,'resources','app.asar')));
}
try {
  const args=parse(process.argv.slice(2));
  if (args.verify) await verify(args.verify);
  else {
  const [nodeMajor,nodeMinor] = process.versions.node.split('.').map(Number);
  if (nodeMajor < 22 || (nodeMajor === 22 && nodeMinor < 12)) throw Error('打包需要 Node.js >=22.12');
  if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('请在 Windows x64 Node.js 上运行此脚本');
  const electron=path.dirname(require('electron'));
  if (path.basename(electron).toLowerCase() !== 'dist' || path.basename(path.dirname(electron)).toLowerCase() !== 'electron') {
    throw Error('必须使用当前项目安装的 Electron 二进制，请检查 ELECTRON_OVERRIDE_DIST_PATH');
  }
  const meta=JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8'));
  if (meta.main !== appPath+'/main.cjs') throw Error('package.json 的 main 与发行布局不匹配');
  const installed=JSON.parse(await fs.readFile(require.resolve('electron/package.json'),'utf8')).version;
  const lock=JSON.parse(await fs.readFile(path.join(root,'package-lock.json'),'utf8'));
  const binaryVersion=(await fs.readFile(path.join(electron,'version'),'utf8')).trim().replace(/^v/,'');
  if (lock.packages?.['node_modules/electron']?.version !== installed || binaryVersion !== installed) {
    throw Error('Electron 安装版本与锁文件不一致，请先用 npm.cmd ci');
  }
  const locales=(await fs.readdir(path.join(electron,'locales'))).filter(f=>/^[a-zA-Z0-9-]+\.pak$/.test(f)).sort();
  if (!locales.includes('en-US.pak') || !locales.includes('zh-CN.pak')) throw Error('Electron 中文或英文语言包缺失');
  await Promise.all([
    ...appFiles.map(f=>realFile(path.join(root,appPath,f))),
    ...shellFiles.map(f=>realFile(path.join(electron,f))),
    ...locales.map(f=>realFile(path.join(electron,'locales',f))),
  ]);
  const packageMeta = Object.fromEntries(['name','version','main','description','author','license','type','private'].map(k=>[k,meta[k]]));
  if (args.plan) console.log(JSON.stringify({app:meta.version,electron:installed,payload:appFiles,localeCount:locales.length,includesData:false,includesRuntime:false},null,2));
  else {
    // Real path prevents a junction in a parent component from disguising the true destination.
    const parent = await fs.realpath(path.dirname(args.output));
    const out = path.join(parent,path.basename(args.output));
    await fs.mkdir(out); // Never recursive; fails if the release directory exists.
    await stage(out,electron,packageMeta,locales);
  }
  }
} catch (error) {
  console.error('目录版打包失败: '+error.message);
  process.exitCode=1;
}
