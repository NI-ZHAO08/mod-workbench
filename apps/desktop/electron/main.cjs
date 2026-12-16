const { app, BrowserWindow, ipcMain, shell, Menu, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const fsp = require('node:fs/promises');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { desktopLayout, trustedWorkbenchFrame, rendererWebPreferences, guardWorkbenchWindow } = require('./desktop-policy.cjs');

const DIST = __dirname;
const RENDERER = path.join(DIST, 'renderer', 'index.html');
const rendererPreferences = () => rendererWebPreferences(path.join(DIST, 'preload.cjs'));
const handle = (channel, callback) => ipcMain.handle(channel, (event, ...args) => {
  if (!trustedWorkbenchFrame(event.senderFrame, RENDERER)) throw new Error('仅工作台窗口可以执行此操作');
  return callback(event, ...args);
});

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 720,
    backgroundColor: '#0c0e10',
    show: false,
    autoHideMenuBar: true,
    title: '模组工作台',
    webPreferences: rendererPreferences(),
  });

  guardWorkbenchWindow(win, RENDERER);
  win.once('ready-to-show', () => win?.show());
  win.on('closed', () => { win = null; });
  win.loadFile(RENDERER).catch((error) => {
    dialog.showErrorBox('工作台无法启动', String(error.message ?? error));
    app.quit();
  });
}

function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'forceReload', label: '强制重新加载' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全屏' },
      ],
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '打开数据目录',
          click: () => shell.openPath(app.getPath('userData')),
        },
        { label: '选择已有的本机 AI 运行时…', click: () => configureAiRuntime(false) },
        { label: '恢复默认的本机 AI 运行时', click: () => configureAiRuntime(true) },
      ],
    },
  ]));
}

/* ── IPC ─────────────────────────────────────────────
   渲染进程只拿到这几个白名单方法，没有 fs 也没有 child_process。
   以后所有能力都从 core 走这条路暴露，不往 renderer 里塞 Node。 */

handle('app:info', () => ({
  version: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  node: process.versions.node,
  platform: process.platform,
  userData: app.getPath('userData'),
}));

handle('core:selftest', () => {
  const core = require('./core.cjs');
  const sha = core.sha256('x');
  const cases = [
    core.decide({ planned: true, policy: 'owned', onDisk: false, record: undefined }),
    core.decide({ planned: true, policy: 'owned', onDisk: true, record: undefined }),
    core.decide({ planned: true, policy: 'owned', onDisk: true, record: { owner: 'x', policy: 'owned', sha256AfterWrite: sha, lastContentChangeAt: '' }, diskSha256: 'other' }),
    core.decide({ planned: false, policy: 'seed', onDisk: true, record: { owner: 'x', policy: 'seed', sha256AfterWrite: sha, lastContentChangeAt: '' } }),
    core.decide({ planned: false, policy: 'merge', onDisk: true, record: { owner: 'x', policy: 'merge', sha256AfterWrite: sha, lastContentChangeAt: '' } }),
  ];
  return {
    ok: true,
    coreVersion: app.getVersion(),
    packVersion: core.toPackVersion('101.1'),
    matrix: cases.map((c) => c.op + (c.code ? `:${c.code}` : '')),
  };
});

/* ── 后端能力 ─────────────────────────────────────────
   渲染进程只拿到 preload 里列出的几个方法，没有 fs、没有 child_process。
   所有能力都从 core 走这条路暴露。 */

const CORE = () => require('./core.cjs');

/** 目标版本要求的大版本。以后从模板清单读，现在先写死当前主推目标。 */
const REQUIRED_JAVA = 25;
const REQUIRED_BUILD_JDK = REQUIRED_JAVA;

/** 便携版把运行环境放在 exe 旁；开发模式则放在源码工作台根目录。 */
const layout = desktopLayout({ isPackaged: app.isPackaged, executable: process.execPath, dist: DIST, env: process.env });
const WORKBENCH_DATA_DIR = () => layout.data;

// Keep persistent app data, Chromium session files, logs, and crash dumps beside the portable app.
for (const [name, relative] of [
  ['userData', ''],
  ['sessionData', 'session'],
  ['logs', 'logs'],
  ['crashDumps', 'crash-dumps'],
]) {
  const localPath = path.join(WORKBENCH_DATA_DIR(), relative);
  fs.mkdirSync(localPath, { recursive: true });
  app.setPath(name, localPath);
}

const JDK_RUNTIME_DIR = () => layout.runtime;
const GRADLE_DISTRIBUTION_DIR = () => path.join(JDK_RUNTIME_DIR(), 'gradle');
const GRADLE_USER_HOME_DIR = () => path.join(JDK_RUNTIME_DIR(), 'gradle-user-home');
let localModel;
const aiSettingsPath = () => path.join(WORKBENCH_DATA_DIR(), 'local-ai.json');
function localAiRuntime() {
  try {
    const value = JSON.parse(fs.readFileSync(aiSettingsPath(), 'utf8')).runtime;
    if (typeof value === 'string' && path.isAbsolute(value)) return value;
  } catch (e) {
    if (e.code !== 'ENOENT') console.warn('本机 AI 设置不可读，改用默认目录。');
  }
  return JDK_RUNTIME_DIR();
}
const getLocalModel = () => localModel ??= CORE().createLocalModel(localAiRuntime());

async function configureAiRuntime(reset) {
  let candidate = JDK_RUNTIME_DIR();
  try {
    if (!reset) {
      const result = await dialog.showOpenDialog(win, {
        title: '选择可信的原工作台 runtime 文件夹（里面有 ai 文件夹）',
        properties: ['openDirectory'],
        buttonLabel: '使用已有模型',
      });
      if (result.canceled || result.filePaths.length !== 1) return;
      candidate = result.filePaths[0];
      if (!await CORE().createLocalModel(candidate).available()) {
        throw new Error('这个目录下没有找到支持的 Qwen3.5-9B 文件和 llama-server，原设置未改。');
      }
    }
    const file = aiSettingsPath();
    const temp = file + '.' + crypto.randomUUID() + '.tmp';
    try {
      await fsp.writeFile(temp, JSON.stringify({ runtime: reset ? null : candidate }), { encoding: 'utf8', flag: 'wx' });
      await fsp.rename(temp, file);
    } finally {
      await fsp.rm(temp, { force: true }).catch(() => {});
    }
    localModel?.stop();
    localModel = null;
    await dialog.showMessageBox(win, { type: 'info', message: reset ? '已恢复默认本机 AI 目录' : '已选择本机 AI 运行时', detail: '重新打开开发助手即可使用。不会复制模型或更改原目录。' });
  } catch (error) {
    dialog.showErrorBox('未能更改本机 AI 目录', String(error.message ?? error));
  }
}

let finishingQuit = false;
app.on('before-quit', (event) => {
  localModel?.stop();
  if (!activeBuild || finishingQuit) return;
  activeBuild.cancelled = true;
  if (!activeBuild.handle) return;
  event.preventDefault();
  finishingQuit = true;
  Promise.resolve(activeBuild.handle.stop()).catch(() => {}).finally(() => app.quit());
});
app.on('window-all-closed',()=>localModel?.stop());
handle('assistant:available',()=>getLocalModel().available());
handle('assistant:cancel',()=>localModel?.stop());
handle('assistant:plan',async (_e,prompt,draft)=>{
  if(activeBuild || !currentProject.path) throw Error('请先打开工程并等待构建结束。');
  const core=CORE();
  const {spec,diagnostics}=core.normalizeSpec(draft);
  const error=diagnostics.find(d=>d.level==='error');
  if(error) throw Error(error.message);
  if(spec.meta.modId!==currentProject.spec.meta.modId) throw Error('请先保存模组标识更改。');
  const ids=await vanillaIds(spec.target.mc);
  return core.modelPlan(getLocalModel(),spec,prompt,ids);
});

async function probeJava() {
  const core = CORE();
  const managedDir = JDK_RUNTIME_DIR();
  const { found: jdks, invalid } = await core.diagnoseJdks({ extraParents: [managedDir] });
  const managedHome = path.join(managedDir, `jdk-${REQUIRED_JAVA}`);
  const managed = jdks.find((jdk) => path.resolve(jdk.home).toLowerCase() === path.resolve(managedHome).toLowerCase()) ?? null;
  const picked = managed ?? core.pickJdk(jdks, REQUIRED_JAVA);
  return {
    required: REQUIRED_JAVA,
    jdks,
    invalid,
    picked,
    managed: managed !== null,
    managedDir,
    ok: picked !== null,
  };
}

handle('env:probe', probeJava);
handle('assistant:api', (_e, query) => {
  const mc = currentProject.spec?.target.mc;
  if (!mc || typeof query !== 'string' || query.length > 240) throw Error('请打开工程并输入类名');
  return CORE().queryApi(JDK_RUNTIME_DIR(), mc, query);
});
handle('assistant:skills', (_e, model, prompt, draft) => {
  if (!currentProject.path) throw Error('请先打开工程');
  const core = CORE();
  const {spec} = core.normalizeSpec(draft);
  return core.localSkills(model, prompt, core.projectContext(spec));
});

handle('project:current', () => ({
  ok: currentProject.path !== null,
  path: currentProject.path,
  spec: currentProject.spec,
  error: currentProject.error,
}));

handle('project:open', async (_e, example) => {
  if (activeBuild || currentProject.saving || currentProject.generating) return { ok: false, error: '请等当前工程操作完成。' };
  if (example === 'skybond') {
    const dir = path.join(WORKBENCH_DATA_DIR(), 'projects', 'skybond');
    const existing = await CORE().readSpec(dir);
    if (!existing) return { ok: false, error: '没有找到云脊龙契工程。可选择「龙型生物」，在当前工程中创建自己的龙。' };
    return adoptProject(dir,existing);
  }
  const { dialog } = require('electron');
  const r = await dialog.showOpenDialog({
    title: '选择或新建工程目录',
    properties: ['openDirectory', 'createDirectory'],
    buttonLabel: '打开',
  });
  if (r.canceled || r.filePaths.length === 0) return { ok: false, canceled: true };
  return openProject(r.filePaths[0]);
});

handle('project:save', async (_e, spec) => {
  if (activeBuild || currentProject.generating) return { ok: false, error: '请等当前工程操作完成。' };
  if (!currentProject.path) return { ok: false, error: '还没有打开工程' };
  const core = CORE();
  const normalized = core.normalizeSpec(spec);
  const problem = normalized.diagnostics.find(d => d.level === 'error');
  if (problem) return { ok: false, error: problem.message, diagnostics: normalized.diagnostics };
  const project = currentProject;
  if (project.saving) return {ok:false,error:'正在保存，请稍后重试'};
  project.saving = true;
  try {
    project.revision = await core.writeSpec(project.path, normalized.spec, project.revision);
    project.spec = normalized.spec;
  } catch (e) { return {ok:false,error:e.message}; }
  finally { project.saving = false; }
  return { ok: true, spec: normalized.spec, diagnostics: normalized.diagnostics };
});

handle('generate:demo', async () => {
  if (activeBuild || currentProject.saving || currentProject.generating) return { ok: false, error: '请等当前工程操作完成。' };
  const project = currentProject;
  project.generating = true;
  try { return await generateCurrentProject(project); }
  finally { project.generating = false; }
});

async function generateCurrentProject(project) {
  const core = CORE();
  const fsp = require('node:fs/promises');
  if (!project.path) return { ok: false, error: '还没有打开工程' };

  const { path: root, spec, revision } = project;
  const diagnostics = await checkGameplay(spec);
  if ((await core.readSpec(root))?.revision !== revision || currentProject.spec !== spec) {
    diagnostics.push({level:'error',code:'SPEC_CHANGED',message:'工程文件已变化，请重新打开后再生成。'});
  }
  if (diagnostics.some(d => d.level === 'error')) {
    return { root, committed: false, outcomes: [], conflicts: [], diagnostics };
  }
  await fsp.mkdir(root, { recursive: true });

  const r = await core.scaffold({
    root,
    spec: core.toScaffoldSpec(spec),
    content: core.toContentSpec(spec),
    now: () => new Date().toISOString(),
    txid: () => `gen-${Date.now().toString(36)}`,
  });

  return {
    root,
    committed: r.committed,
    outcomes: r.outcomes,
    diagnostics: r.diagnostics,
    conflicts: r.conflicts,
  };
}

// Read only item IDs from the locally installed client. Some versions have no item definitions.
let itemIndex = null;
async function vanillaIds(mc) {
  if (!MINECRAFT_VERSION_RE.test(mc)) return null;
  const { jar } = minecraftVersionPaths(mc);
  const fs = require('node:fs/promises');
  try {
    const stat = await fs.stat(jar);
    const key = jar + ':' + stat.size + ':' + stat.mtimeMs;
    if (key === itemIndex?.key) return itemIndex.ids;
    const ids = new Set();
    for (const entry of CORE().listZip(await fs.readFile(jar))) {
      const match = /^assets\/minecraft\/items\/([^/]+)\.json$/.exec(entry.name);
      if (match) ids.add('minecraft:' + match[1]);
    }
    if (!ids.has('minecraft:stone') || !ids.has('minecraft:stick')) return null;
    itemIndex = { key, ids };
    return ids;
  } catch { return null; }
}
async function checkGameplay(spec) {
  const diagnostics = CORE().inspectGameplay(spec, await vanillaIds(spec.target.mc));
  if (spec.target.loader !== 'fabric') diagnostics.push({ level: 'error', code: 'TARGET_TEMPLATE',
    message: '当前 Java 模板适用于 Fabric，请切换构建目标。' });
  return diagnostics;
}
handle('project:materials', async (_e, mc) => {
  const ids = await vanillaIds(mc);
  if (!ids) return [];
  const fs = require('node:fs/promises');
  const assets = path.join(GRADLE_USER_HOME_DIR(), 'caches', 'fabric-loom', 'assets');
  let names = {};
  try {
    const version = JSON.parse(await fs.readFile(minecraftVersionPaths(mc).json, 'utf8'));
    const index = version.assetIndex?.id;
    if (/^\d+$/.test(index)) {
      const manifest = JSON.parse(await fs.readFile(path.join(assets, 'indexes', mc + '-' + index + '.json'), 'utf8'));
      const hash = manifest.objects?.['minecraft/lang/zh_cn.json']?.hash;
      if (/^[a-f0-9]{40}$/.test(hash)) {
        names = JSON.parse(await fs.readFile(path.join(assets, 'objects', hash.slice(0, 2), hash), 'utf8'));
      }
    }
  } catch { /* The language file is optional before the first client launch. */ }
  return [...ids].sort().map(id => {
    const name = id.slice('minecraft:'.length);
    return [id, names['item.minecraft.' + name] ?? names['block.minecraft.' + name] ?? ''];
  });
});
handle('project:lint', async (_e, draft) => {
  const core = CORE();
  if (!currentProject.path) return { ok: false, diagnostics: [], reason: '还没有打开工程' };
  const { spec, diagnostics } = core.normalizeSpec(draft ?? currentProject.spec);
  diagnostics.push(...await checkGameplay(spec));
  if (!draft) diagnostics.push(...await core.lintProject(currentProject.path, {
    mc: spec.target.mc, modId: spec.meta.modId
  }));
  return { ok: true, diagnostics };
});

// 保留资产：清单里 policy=seed、但 id 已不在当前 spec 里、文件仍在磁盘上的条目。
// 右侧面板必须显示这份真实清单——写死三个示例文件会让用户以为删掉的东西还在。
handle('project:kept-assets', async () => {
  if (!currentProject.path) return { ok: true, items: [] };
  try {
    const core = CORE();
    const work = path.join(currentProject.path, '.modwork');
    const targetId = core.targetIdFor(core.toScaffoldSpec(currentProject.spec));
    const ids = [
      ...(currentProject.spec.items ?? []).map((x) => x.id),
      ...(currentProject.spec.blocks ?? []).map((x) => x.id),
      ...(currentProject.spec.mobs ?? []).flatMap((x) => [x.id, `${x.id}_spawn_egg`]),
    ];
    const items = await core.scanKeptAssets(work, currentProject.path, targetId, ids);
    return { ok: true, items };
  } catch (e) {
    return { ok: false, items: [], error: String((e && e.message) || e) };
  }
});

/* ── 备份与回滚 ─────────────────────────────────────
   每次真正落盘的生成都会在工作区 .modwork/backup/<txid>/ 留一份快照；
   回滚本身也走同一个事务机，所以「撤销回滚」也是可能的。
   保留策略（20 次 / 7 天 / 至少 3 份）由 core 决定，主进程只做转手。 */

const backupWork = () => (currentProject.path ? path.join(currentProject.path, '.modwork') : null);

handle('backup:list', async () => {
  if (!currentProject.path) return { ok: false, items: [], reason: '还没有打开工程' };
  const core = CORE();
  const items = await core.listBackups(backupWork());
  return { ok: true, items, work: backupWork() };
});

handle('backup:restore', async (_e, id) => {
  if (!currentProject.path) return { ok: false, error: '还没有打开工程' };
  const core = CORE();
  try {
    const spec = core.toScaffoldSpec(currentProject.spec);
    const res = await core.restoreBackup(backupWork(), currentProject.path, String(id), {
      targetId: core.targetIdFor(spec),
    });
    return { ok: true, ...res, items: await core.listBackups(backupWork()) };
  } catch (err) {
    return { ok: false, error: String(err && err.message), code: String((err && err.code) || '') };
  }
});

handle('backup:delete', async (_e, id) => {
  if (!currentProject.path) return { ok: false, error: '还没有打开工程' };
  const core = CORE();
  try {
    const removed = await core.deleteBackup(backupWork(), String(id));
    return { ok: true, removed };
  } catch (err) {
    return { ok: false, error: String(err && err.message), code: String((err && err.code) || '') };
  }
});

handle('backup:prune', async () => {
  if (!currentProject.path) return { ok: false, error: '还没有打开工程' };
  const core = CORE();
  try {
    const removed = await core.pruneBackups(backupWork(), { keepRuns: core.BACKUP_KEEP_RUNS, keepDays: core.BACKUP_KEEP_DAYS });
    return { ok: true, removed, items: await core.listBackups(backupWork()) };
  } catch (err) {
    return { ok: false, error: String(err && err.message), code: String((err && err.code) || '') };
  }
});

/* ── 模板仓库（模板包 + 签名校验）────────────────────
   模板包来自外部，按敌意输入处理：安装时逐文件校哈希、验 ed25519 签名，
   锁文件落在 .modwork/template.lock.json，摘要不符就是 TEMPLATE_TAMPERED。
   可信公钥放 <userData>/template-keys.json（[{id,pem}] 或 {keys:[…]}）；
   没配公钥时只允许「未签名」安装，且这种模板进不了可信生成路径。 */

const TEMPLATE_KEYS_FILE = () => path.join(app.getPath('userData'), 'template-keys.json');

async function readTrustedTemplateKeys() {
  const fsp = require('node:fs/promises');
  try {
    const raw = JSON.parse(await fsp.readFile(TEMPLATE_KEYS_FILE(), 'utf8'));
    const list = Array.isArray(raw) ? raw : Array.isArray(raw && raw.keys) ? raw.keys : [];
    return list.filter((k) => k && typeof k.pem === 'string').map((k) => ({ id: String(k.id || 'key'), pem: k.pem }));
  } catch {
    return [];
  }
}

handle('template:list', async () => {
  if (!currentProject.path) return { ok: false, items: [], reason: '还没有打开工程' };
  const core = CORE();
  const keys = await readTrustedTemplateKeys();
  try {
    const summary = await core.templateLockSummary(backupWork());
    return { ok: true, ...summary, trustedKeys: keys.length };
  } catch (err) {
    return { ok: false, error: String(err && err.message), code: String((err && err.code) || '') };
  }
});

handle('template:install', async (_e, arg) => {
  if (!currentProject.path) return { ok: false, error: '还没有打开工程' };
  const core = CORE();
  let dir = arg && typeof arg.dir === 'string' && arg.dir ? arg.dir : null;
  const allowUnsigned = Boolean(arg && arg.allowUnsigned);
  if (!dir) {
    const picked = await dialog.showOpenDialog({
      title: '选择模板包目录（里面要有 pack.json）',
      properties: ['openDirectory'],
    });
    if (picked.canceled || picked.filePaths.length === 0) return { ok: false, canceled: true };
    dir = picked.filePaths[0];
  }
  const keys = await readTrustedTemplateKeys();
  try {
    const entry = await core.installTemplate(backupWork(), dir, { publicKeys: keys, source: dir, allowUnsigned });
    const summary = await core.templateLockSummary(backupWork());
    return { ok: true, entry, ...summary };
  } catch (err) {
    const code = String((err && err.code) || '');
    return {
      ok: false,
      error: String(err && err.message),
      code,
      needsUnsigned: code === 'TEMPLATE_UNSIGNED' || code === 'TEMPLATE_UNTRUSTED_KEY',
    };
  }
});

handle('template:uninstall', async (_e, arg) => {
  if (!currentProject.path) return { ok: false, error: '还没有打开工程' };
  const core = CORE();
  try {
    const removed = await core.uninstallTemplate(
      backupWork(),
      String((arg && arg.id) || ''),
      arg && arg.version ? String(arg.version) : undefined
    );
    const summary = await core.templateLockSummary(backupWork());
    return { ok: true, removed, ...summary };
  } catch (err) {
    return { ok: false, error: String(err && err.message), code: String((err && err.code) || '') };
  }
});

handle('metrics:summary', async (_e, arg) => {
  if (!currentProject.path) return { ok: false, metrics: null, report: '', reason: '还没有打开工程' };
  const core = CORE();
  try {
    const metrics = await core.collectMetrics(backupWork(), {
      days: arg && arg.days ? Number(arg.days) : undefined,
      until: arg && arg.until ? String(arg.until) : undefined,
    });
    return { ok: true, metrics, report: core.renderMetricsReport(metrics) };
  } catch (err) {
    return { ok: false, error: String(err && err.message), code: String((err && err.code) || '') };
  }
});

handle('metrics:snapshot', async (_e, arg) => {
  if (!currentProject.path) return { ok: false, error: '还没有打开工程' };
  const core = CORE();
  try {
    const metrics = await core.collectMetrics(backupWork(), {
      days: arg && arg.days ? Number(arg.days) : undefined,
    });
    const file = await core.writeMetricsSnapshot(backupWork(), metrics);
    return { ok: true, file, report: core.renderMetricsReport(metrics) };
  } catch (err) {
    return { ok: false, error: String(err && err.message), code: String((err && err.code) || '') };
  }
});

/* ── 构建执行 ─────────────────────────────────────────
   构建是长任务：先保证 JDK / Gradle 到位（首次要下载），再起 Gradle，
   全程把日志按行推给渲染进程。同时只允许一个构建在跑。 */

// 可用 MODWORK_CACHE 覆盖缓存位置（CI / 复用已预热的缓存）
const CACHE = () => process.env.MODWORK_CACHE || path.join(WORKBENCH_DATA_DIR(), 'cache');

/**
 * 当前工程。所有操作（生成 / 体检 / 构建）都作用在它上面。
 * 之前这些全写死在 DEMO_SPEC，界面上填什么完全不影响产出 —— 现在以 spec 文件为准。
 */
let currentProject = { path: null, spec: null };

const projectDir = () => currentProject.path;

/** 只在新目录初始化内容。已有工程保持原有规格。 */
function seededSpec(dirName) {
  const core = CORE();
  const spec = core.defaultSpec(dirName);
  spec.meta.modName = '星辉灯';
  spec.meta.description = '用紫水晶碎片、萤石粉和沙子制作微光砂，烧炼后制成能拆回晶体的星辉灯。';
  core.addStarlightKit(spec);
  return spec;
}

/** 打开（或首次创建）一个工程目录，规格存在目录里的 mymod.spec.json。 */
async function bootstrapProject() {
  const dir = path.join(app.getPath('userData'), 'sample-project');
  const fsp = require('node:fs/promises');
  try {
    await fsp.mkdir(dir, {recursive:true});
    const opened=await openProject(dir);
    if(!opened.ok) currentProject.error=opened.error;
  } catch(e) { currentProject.error=e.message; }
}

function adoptProject(dir, existing) {
  const issue = existing.diagnostics.find(d=>d.level==='error');
  if (issue) return {ok:false,error:issue.message,diagnostics:existing.diagnostics};
  currentProject = {path:dir, spec:existing.spec, revision:existing.revision};
  return {ok:true,path:dir,spec:existing.spec,diagnostics:existing.diagnostics};
}
async function openProject(dir) {
  const core = CORE();
  const existing = await core.readSpec(dir);
  if (existing) {
    return adoptProject(dir,existing);
  }
  if ((await fsp.readdir(dir)).length !== 0) {
    return { ok: false, error: '这个目录没有工作台规格文件。请打开已有工程，或选择一个空文件夹来新建。' };
  }
  const spec = seededSpec(path.basename(dir));
  const revision = await core.writeSpec(dir, spec, null);
  currentProject = { path: dir, spec, revision };
  return { ok: true, path: dir, spec, diagnostics: [], created: true };
}

const GRADLE_VERSION = '9.9.3';

let activeBuild = null;
const activeJdkInstalls = new Map();
const activeMinecraftDownloads = new Map();

function sendToRenderer(channel, payload) {
  const w = BrowserWindow.getAllWindows()[0];
  if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
}

const emitLine = (text, kind = '') => sendToRenderer('build:line', { text, kind });

const MINECRAFT_VERSION_MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const MINECRAFT_VERSION_RE = /^\d+(?:\.\d+){1,3}(?:-[A-Za-z0-9.-]+)?$/;
const MINECRAFT_CACHE_DIR = () => path.join(JDK_RUNTIME_DIR(), 'minecraft', 'versions');
let minecraftManifestCache = null;
let minecraftManifestFetchedAt = 0;

function minecraftVersionPaths(version) {
  const dir = path.join(MINECRAFT_CACHE_DIR(), version);
  return {
    dir,
    jar: path.join(dir, `${version}.jar`),
    json: path.join(dir, `${version}.json`),
  };
}

function validMinecraftUrl(value, allowedHosts) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && allowedHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
  } catch {
    return false;
  }
}

async function fetchMinecraftJson(url, allowedHosts) {
  if (!validMinecraftUrl(url, allowedHosts)) throw new Error('Mojang 返回了无效的下载地址');
  const response = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(30_000),
    headers: { 'User-Agent': `ModWorkbench/${app.getVersion()}` },
  });
  if (!response.ok) throw new Error(`下载版本信息失败：HTTP ${response.status}`);
  if (!validMinecraftUrl(response.url, allowedHosts)) throw new Error('Mojang 版本信息重定向到了非官方地址');
  return response.json();
}

async function officialMinecraftClient(version) {
  const now = Date.now();
  if (!minecraftManifestCache || now - minecraftManifestFetchedAt > 60 * 60 * 1000) {
    minecraftManifestCache = await fetchMinecraftJson(MINECRAFT_VERSION_MANIFEST, ['mojang.com']);
    minecraftManifestFetchedAt = now;
  }
  const entry = minecraftManifestCache.versions?.find((item) => item.id === version);
  if (!entry) throw new Error(`Minecraft ${version} 不在 Mojang 官方版本清单中`);
  const metadata = await fetchMinecraftJson(entry.url, ['mojang.com']);
  if (metadata.id !== version) throw new Error(`版本信息不匹配：请求 ${version}，收到 ${metadata.id ?? '未知版本'}`);
  const client = metadata.downloads?.client;
  if (!client || !validMinecraftUrl(client.url, ['mojang.com']) || !/^[a-f0-9]{40}$/i.test(client.sha1 ?? '')) {
    throw new Error(`Minecraft ${version} 缺少有效的官方客户端文件信息`);
  }
  return { metadata, client };
}

async function sha1File(file) {
  const hash = crypto.createHash('sha1');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function downloadMinecraftClient(version) {
  const paths = minecraftVersionPaths(version);
  await fsp.mkdir(paths.dir, { recursive: true });
  let existing;
  try {
    const stat = await fsp.stat(paths.jar);
    if (!stat.isFile()) throw new Error(`Minecraft ${version} 本体路径存在，但不是文件`);
    if (stat.isFile() && stat.size > 0) {
      let metadata = null;
      try { metadata = JSON.parse(await fsp.readFile(paths.json, 'utf8')); } catch { /* Older/manual cache has no metadata. */ }
      const expectedSha1 = metadata?.downloads?.client?.sha1;
      if (!expectedSha1) {
        return { ok: true, alreadyPresent: true, verified: false, path: paths.jar, size: stat.size };
      }
      sendToRenderer('minecraft:progress', { version, phase: 'verify', received: 0, total: stat.size });
      if ((await sha1File(paths.jar)).toLowerCase() === String(expectedSha1).toLowerCase()) {
        return { ok: true, alreadyPresent: true, verified: true, path: paths.jar, size: stat.size };
      }
      existing = stat;
    }
    if (stat.size === 0) existing = stat;
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }

  sendToRenderer('minecraft:progress', { version, phase: 'check', received: 0, total: 0 });
  const { metadata, client } = await officialMinecraftClient(version);
  const suffix = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const tempJar = `${paths.jar}.${suffix}.download`;
  const tempJson = `${paths.json}.${suffix}.download`;
  try {
    sendToRenderer('minecraft:progress', { version, phase: 'download', received: 0, total: Number(client.size) || 0 });
    const response = await fetch(client.url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(15 * 60 * 1000),
      headers: { 'User-Agent': `ModWorkbench/${app.getVersion()}` },
    });
    if (!response.ok || !response.body) throw new Error(`下载 Minecraft ${version} 客户端失败：HTTP ${response.status}`);
    if (!validMinecraftUrl(response.url, ['mojang.com'])) throw new Error('客户端文件重定向到了非官方地址');
    const total = Number(response.headers.get('content-length')) || Number(client.size) || null;
    let received = 0;
    let lastSent = 0;
    const stream = Readable.fromWeb(response.body);
    stream.on('data', (chunk) => {
      received += chunk.length;
      const now = Date.now();
      if (now - lastSent >= 200 || (total && received >= total)) {
        lastSent = now;
        sendToRenderer('minecraft:progress', { version, phase: 'download', received, total });
      }
    });
    await pipeline(stream, fs.createWriteStream(tempJar, { flags: 'wx' }));

    sendToRenderer('minecraft:progress', { version, phase: 'verify', received, total });
    const downloaded = await fsp.stat(tempJar);
    if (Number(client.size) > 0 && downloaded.size !== Number(client.size)) {
      throw new Error(`文件大小校验失败：应为 ${client.size} 字节，实际 ${downloaded.size} 字节`);
    }
    const actualSha1 = await sha1File(tempJar);
    if (actualSha1.toLowerCase() !== client.sha1.toLowerCase()) {
      throw new Error('客户端文件 SHA-1 校验失败');
    }

    await fsp.writeFile(tempJson, JSON.stringify(metadata, null, 2), 'utf8');
    if (existing) await fsp.rm(paths.jar, { force: true });
    await fsp.rename(tempJar, paths.jar);
    await fsp.rm(paths.json, { force: true });
    await fsp.rename(tempJson, paths.json);
    return { ok: true, alreadyPresent: false, verified: true, path: paths.jar, size: downloaded.size };
  } finally {
    await fsp.rm(tempJar, { force: true }).catch(() => {});
    await fsp.rm(tempJson, { force: true }).catch(() => {});
  }
}

function ensureMinecraftClient(version) {
  if (typeof version !== 'string' || !MINECRAFT_VERSION_RE.test(version)) {
    return Promise.reject(new Error('Minecraft 版本号格式无效'));
  }
  const active = activeMinecraftDownloads.get(version);
  if (active) return active;
  const task = downloadMinecraftClient(version).finally(() => {
    if (activeMinecraftDownloads.get(version) === task) activeMinecraftDownloads.delete(version);
  });
  activeMinecraftDownloads.set(version, task);
  return task;
}

handle('minecraft:status', async (_event, versions) => {
  const ids = Array.isArray(versions)
    ? [...new Set(versions.filter((id) => typeof id === 'string' && MINECRAFT_VERSION_RE.test(id)))].slice(0, 100)
    : [];
  const result = {};
  for (const version of ids) {
    const { jar } = minecraftVersionPaths(version);
    try {
      const stat = await fsp.stat(jar);
      result[version] = { available: stat.isFile() && stat.size > 0, size: stat.size };
    } catch (err) {
      if (err?.code !== 'ENOENT') throw err;
      result[version] = { available: false, size: 0 };
    }
  }
  return { ok: true, versions: result, directory: MINECRAFT_CACHE_DIR() };
});

handle('minecraft:ensure-version', async (_event, version) => {
  try {
    return await ensureMinecraftClient(version);
  } catch (err) {
    const error = String((err && err.message) || err);
    if (typeof version === 'string') sendToRenderer('minecraft:progress', { version, phase: 'error', error });
    return { ok: false, error };
  }
});

/** 下载与构建共用同一个安装任务，避免重复下载；JDK 始终落在工作台目录。 */
function ensureWorkbenchJdk(emit = null, major = REQUIRED_BUILD_JDK) {
  const active = activeJdkInstalls.get(major);
  if (active) return active;
  const publish = (progress) => {
    if (major === REQUIRED_BUILD_JDK) sendToRenderer('jdk:progress', { ...progress, major });
    emit?.(progress);
  };
  publish({ phase: 'start', received: 0, total: 0 });
  const task = CORE().ensureJdk({
    cacheDir: JDK_RUNTIME_DIR(),
    major,
    onProgress: ({ received, total }) => publish({ phase: 'download', received, total }),
  }).then((jdk) => {
    publish({ phase: 'complete', received: 1, total: 1, home: jdk.home });
    return jdk;
  }).catch((err) => {
    publish({ phase: 'error', error: String(err.message ?? err) });
    throw err;
  }).finally(() => {
    if (activeJdkInstalls.get(major) === task) activeJdkInstalls.delete(major);
  });
  activeJdkInstalls.set(major, task);
  return task;
}

handle('jdk:install', async () => {
  try {
    const jdk = await ensureWorkbenchJdk();
    return { ok: true, jdk, env: await probeJava(), installDir: JDK_RUNTIME_DIR() };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err), installDir: JDK_RUNTIME_DIR() };
  }
});

/**
 * 构建主流程。IPC 和无头自检共用同一条路径 ——
 * 否则「界面上能跑」这件事永远只能靠人点。
 */
async function runBuild(emit, opts = {}) {
  const core = CORE();
  const fsp = require('node:fs/promises');
  const target = projectDir();
  const {spec,revision} = currentProject;
  const session = activeBuild;
  localModel?.stop();
  /** 'build' 出 jar；'run' 直接起客户端试玩（同一个进程管理，所以停止、日志、错误解析全部复用）。 */
  const mode = opts.mode === 'run' ? 'run' : 'build';
  const modId = currentProject && currentProject.spec ? currentProject.spec.meta.modId : null;
  if (!target || !spec) return { ok: false, error: '还没有打开工程' };

  try {
    await fsp.access(target);
  } catch {
    return { ok: false, error: '工程目录还不存在，先点「生成」' };
  }

  const startedAt = Date.now();

  try {
    if (revision && (await core.readSpec(target))?.revision !== revision)
      throw Error('工程文件在外部发生了变化，请重新打开并生成。');
    const offline = process.argv.includes('--gradle-offline');
    const jdks = await core.detectJdks({ extraParents: [JDK_RUNTIME_DIR(), path.join(GRADLE_USER_HOME_DIR(), 'jdks')] });
    emit(`本机 JDK：${jdks.map((j) => `Java ${j.major}(${j.source})`).join(', ') || '无'}`, 'dim');

    const managedJdkHome = path.join(JDK_RUNTIME_DIR(), `jdk-${REQUIRED_BUILD_JDK}`);
    let jdk = jdks.find((candidate) => path.resolve(candidate.home).toLowerCase() === path.resolve(managedJdkHome).toLowerCase())
      ?? core.pickJdk(jdks, REQUIRED_BUILD_JDK);
    if (jdk === null) {
      if (offline) throw new Error(`离线模式缺少运行 Gradle 的 Java ${REQUIRED_BUILD_JDK} JDK。`);
      emit(`没有 Java ${REQUIRED_BUILD_JDK}，正在下载 Temurin 到工作台目录…`, 'task');
      // 进度按 10% 一档报，避免每个数据块都刷一行
      let lastPct = -10;
      jdk = await ensureWorkbenchJdk(({ received, total }) => {
          if (!total) return;
          const pct = Math.floor((received / total) * 100);
          if (pct >= lastPct + 10) {
            lastPct = pct;
            emit(`  下载 JDK ${pct}%`, 'dim');
          }
      });
    }
    emit(`构建 JDK：${jdk.home}（Java ${jdk.version}）`, 'dim');
    const javaMajor = spec.target.javaMajor;
    let toolchain = javaMajor === jdk.major ? jdk : core.pickJdk(jdks, javaMajor);
    if (!toolchain) {
      if (offline) throw new Error(`离线模式缺少当前模组的 Java ${javaMajor} JDK。`);
      emit(`正在准备模组使用的 Java ${javaMajor} 工具链…`, 'task');
      toolchain = await ensureWorkbenchJdk(null, javaMajor);
    }
    if (session?.cancelled) return { ok: false, cancelled: true, mode };
    emit(`编译目标：Java ${javaMajor}（${toolchain.home}）`, 'dim');

    // Reuse a healthy existing distribution. If the shared cache is incomplete,
    // repair it in a workbench-local cache so an older daemon cannot lock its jars.
    let gradle = await core.findGradle({ env: {}, cacheDir: GRADLE_DISTRIBUTION_DIR() });
    if (!gradle || gradle.version !== GRADLE_VERSION) gradle = await core.findGradle({ env: {}, cacheDir: path.join(CACHE(), 'gradle') });
    if (!gradle || gradle.version !== GRADLE_VERSION) {
      if (offline) throw new Error(`离线模式缺少 Gradle ${GRADLE_VERSION}。`);
      gradle = await core.ensureGradle({
        cacheDir: GRADLE_DISTRIBUTION_DIR(),
        version: GRADLE_VERSION,
      });
    }
    emit(`Gradle：${gradle.version}（${gradle.home}）`, 'dim');
    emit(`Gradle 数据目录：${GRADLE_USER_HOME_DIR()}`, 'dim');
    emit('─'.repeat(60), 'dim');

    if (session?.cancelled) return { ok: false, cancelled: true, mode };
    if (target !== projectDir() || revision !== currentProject.revision || (await core.readSpec(target))?.revision !== revision) {
      throw new Error('准备环境期间工程已变化，请重新打开后继续。');
    }
    const launch=core.launchObserver(modId);
    const logFile=path.join(target,'run','logs','latest.log');
    const beforeLog=mode==='run' ? await fsp.stat(logFile).catch(()=>null) : null;
    const options = {
      cwd: target,
      command: gradle.launcher,
      args: [mode === 'run' ? 'runClient' : 'build', '--console=plain', '--no-daemon',
        '-Porg.gradle.java.installations.fromEnv=MODWORK_SELECTED_TOOLCHAIN', ...(offline ? ['--offline'] : [])],
      env: { MODWORK_SELECTED_TOOLCHAIN: toolchain.home },
      javaHome: jdk.home,
      gradleUserHome: GRADLE_USER_HOME_DIR(),
      onLine: (line) => {
        if (!line.trim()) return;
        if (mode==='run' && modId) launch.accept(line);
        const ev = core.parseGradleLine(line);
        const kind =
          ev.kind === 'build' ? (ev.ok ? 'ok' : 'err')
          : ev.kind === 'compile-error' ? 'err'
          : ev.kind === 'task' ? 'task'
          : '';
        emit(line, kind);
      },
    };
    const result = await core.runWithRecovery({
      start:core.startGradle, options, mode, emit, preserveOffline: offline,
      isCancelled:()=>Boolean(session?.cancelled),
      unchanged:async()=> target===projectDir() && revision===currentProject.revision &&
        (await core.readSpec(target))?.revision===revision,
      onHandle:handle=>{if(session) session.handle=handle;},
    });
    if (result.cancelled) {
      emit('任务已取消，未继续构建。','dim');
      return {ok:false, cancelled:true, mode};
    }
    // Read only a new log from this launch. Gradle can omit or interleave console lines.
    if(mode==='run'){
      try {
        const after=await fsp.stat(logFile);
        if(after.isFile() && after.mtimeMs>=startedAt && after.mtimeMs!==beforeLog?.mtimeMs){
          const stream=fs.createReadStream(logFile,{encoding:'utf8',end:2*1024*1024-1});
          const lines=require('node:readline').createInterface({input:stream,crlfDelay:Infinity});
          for await (const line of lines) launch.accept(line);
        }
      } catch(e){ if(e.code!=='ENOENT')emit('未能读取本次客户端日志 · '+e.message,'dim'); }
    }
    const {modLoaded,resourcesLoaded,runtimeIssue}=launch.state;
    const s = core.summarize(result.code, result.events);
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);

    emit('─'.repeat(60), 'dim');
    emit(
      `退出码 ${s.code} · 耗时 ${seconds}s · 执行 ${s.tasksExecuted} 个任务 · 复用 ${s.tasksUpToDate}`,
      s.ok ? 'ok' : 'err',
    );

    // 产物定位只认 artifact.json，不看日志也不看文件时间（runClient 不产 jar，跳过）
    let artifact = null;
    if (s.ok && mode === 'build') {
      const check = await core.verifyArtifact(target, {
        modId: spec.meta.modId, version: spec.meta.version, spec
      });
      artifact = {
        ok: check.ok,
        path: check.ok && check.artifact ? path.resolve(target, check.artifact.path) : null,
        sizeBytes: check.sizeBytes,
        meta: check.meta,
        diagnostics: check.diagnostics,
      };
      if (check.ok && check.artifact && check.meta) {
        currentProject.artifactPath = artifact.path;
        emit(
          `产物：${check.artifact.path}（${(check.sizeBytes / 1024).toFixed(1)} KB，` +
            `模组标识 ${check.meta.modId}，版本 ${check.meta.version}）`,
          'ok',
        );
      } else {
        for (const d of check.diagnostics) emit(`产物校验失败：${d.message}`, 'err');
      }
    }

    if (mode === 'run') {
      if (!modLoaded) emit(`未确认加载模组 ${modId}，请查看客户端日志。`, 'err');
      else if (runtimeIssue) emit('运行异常 · '+runtimeIssue,'err');
      else if (!resourcesLoaded) emit('未确认游戏资源加载完成。','err');
      else if(s.ok) emit(`模组 ${modId} 与游戏资源已加载。`,'ok');
    }

    return {
      ok: s.ok && (mode === 'build' ? Boolean(artifact?.ok) : Boolean(modLoaded && resourcesLoaded && !runtimeIssue)),
      diagnosis: result.diagnosis,
      code: s.code,
      mode,
      modLoaded,
      resourcesLoaded,
      runtimeIssue,
      seconds,
      tasksExecuted: s.tasksExecuted,
      errors: s.errors,
      summary: s,
      artifact,
    };
  } catch (err) {
    emit(`构建失败：${err && err.message}`, 'err');
    return { ok: false, error: String(err && err.message) };
  }
}

handle('build:status', () => ({
  running: activeBuild !== null,
  target: projectDir(),
}));

handle('build:start', async () => {
  if (activeBuild || currentProject.saving || currentProject.generating) return { ok: false, error: '请等当前工程操作完成。' };
  currentProject.artifactPath = null;
  activeBuild = { handle: null, mode: 'build' };
  try {
    return await runBuild(emitLine, { mode: 'build' });
  } finally {
    activeBuild = null;
  }
});

/* 试玩：真的把客户端拉起来。和构建共用 activeBuild 与 build:line 通道，
   界面上是同一个日志区，「停止」也走 build:stop。
   注意 runClient 是长驻任务（直到玩家关掉游戏），所以这里不 await：
   立即回 started，结束/失败通过 build:ended 事件送回去。 */
handle('run:start', async () => {
  if (activeBuild || currentProject.saving || currentProject.generating) return { ok: false, error: '请等当前工程操作完成。' };
  activeBuild = { handle: null, mode: 'run' };
  emitLine('正在启动客户端（首次运行要下载游戏资源，之后秒开）…', 'task');
  runBuild(emitLine, { mode: 'run' })
    .then((r) => sendToRenderer('build:ended', r))
    .catch((e) => sendToRenderer('build:ended', { ok: false, error: String((e && e.message) || e) }))
    .finally(() => {
      activeBuild = null;
      sendToRenderer('build:idle', {});
    });
  return { ok: true, started: true };
});

handle('build:stop', async () => {
  if (!activeBuild) return { ok: false };
  activeBuild.cancelled = true;
  await activeBuild.handle?.stop();
  return { ok: true };
});

/* 「保留我的」：把清单里这个文件的基线 sha 改写成磁盘现状。
   这不是覆盖写入，只是承认「现状是新基线」，所以下次生成不会再报同一个冲突。*/
handle('project:adopt-file', async (_e, rel) => {
  if (!currentProject.path) return { ok: false, error: '没有打开的工程' };
  if (typeof rel !== 'string' || !rel) return { ok: false, error: '缺少文件路径' };
  const core = CORE();
  const work = path.join(currentProject.path, '.modwork');
  const targetId = core.targetIdFor(core.toScaffoldSpec(currentProject.spec));
  try {
    const r = await core.reconcileManifest(work, currentProject.path, targetId, [rel]);
    return { ok: true, reconciled: r };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

/* 「用生成的覆盖」：删掉该文件的写入记录，下次生成会当新文件重建。
   注意不能直接写文件——那会绕过事务与备份，也会留下错误的基线。*/
handle('project:drop-record', async (_e, rel) => {
  if (!currentProject.path) return { ok: false, error: '没有打开的工程' };
  if (typeof rel !== 'string' || !rel) return { ok: false, error: '缺少文件路径' };
  const core = CORE();
  const targetId = core.targetIdFor(core.toScaffoldSpec(currentProject.spec));
  const manifestPath = path.join(currentProject.path, '.modwork', 'managed', `${targetId}.json`);
  try {
    const manifest = await core.readManifest(manifestPath);
    if (!manifest) return { ok: false, error: '清单不存在' };
    const at = new Date().toISOString();
    const changed = core.removeRecord(manifest, rel, at);
    if (!changed) return { ok: false, error: '清单里没有这个文件的记录' };
    await core.writeManifestAtomic(manifestPath, manifest);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

/* ── 产物定位与日志导出 ──
   产物路径一律由渲染进程从 verifyArtifact 的结果里带过来，主进程不自己拼路径，
   避免「校验过的路径」和「实际打开的路径」出现两套真相。*/
handle('artifact:reveal', async (_e, absPath) => {
  if (typeof absPath !== 'string' || absPath !== currentProject.artifactPath) {
    return { ok: false, error: '请先构建并校验当前工程的 JAR。' };
  }
  const fsp = require('node:fs/promises');
  try {
    await fsp.access(absPath);
  } catch {
    return { ok: false, error: '文件不存在（可能被重新构建覆盖）' };
  }
  shell.showItemInFolder(absPath);
  return { ok: true };
});

handle('log:export', async (event, text) => {
  if (typeof text !== 'string') return { ok: false, error: '缺少内容' };
  const win = BrowserWindow.fromWebContents(event.sender);
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const picked = await dialog.showSaveDialog(win, {
    title: '导出控制台日志',
    defaultPath: `modwork-console-${stamp}.txt`,
    filters: [{ name: '文本', extensions: ['txt', 'log'] }]
  });
  if (picked.canceled || !picked.filePath) return { ok: false, canceled: true };
  const fsp = require('node:fs/promises');
  try {
    await fsp.writeFile(picked.filePath, text, 'utf8');
    return { ok: true, file: picked.filePath };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

/* ── 无头自检 ─────────────────────────────────────────
   `ModWorkbench.exe --selftest` 不建窗口，直接验证 core 已正确打进包里，
   打印 JSON 后退出。CI 和"装完能不能跑"都靠它，不用人去点界面。 */

async function prepareTestProject(target) {
  const opened = await openProject(target);
  if (!opened.ok) throw Error(opened.error);
  if (!process.argv.includes('--test-dragon')) return;
  const core = CORE();
  const spec = opened.spec;
  core.addDragonKit(spec, 'ember');
  core.addDragonKit(spec, 'frost');
  core.addDragonKit(spec, 'storm');
  await core.writeSpec(target, spec, currentProject.revision);
  const reopened = await openProject(target);
  if (!reopened.ok) throw Error(reopened.error);
}

function ensureFixtureGenerated(result) {
  const error = result.diagnostics.find((d) => d.level === 'error');
  if (!result.committed || error || result.conflicts.length) throw Error(error?.message ?? '示例工程文件没有完整生成。');
}

const SELFTEST = process.argv.includes('--selftest');

/* `ModWorkbench.exe --screenshot out.png`：离屏加载界面并截图后退出。
   CI 里用来做视觉回归，也用来验证「打包后的 renderer 到底能不能起来」。 */
const SHOT_AT = process.argv.indexOf('--screenshot');
const SCREENSHOT = SHOT_AT !== -1;
const DOMDUMP_AT = process.argv.indexOf('--dump-dom');
const DOMDUMP = DOMDUMP_AT !== -1;

if (SELFTEST) {
  app.whenReady().then(async () => {
    try {
      const core = require('./core.cjs');
      const fsp = require('node:fs/promises');
      const os = require('node:os');
      const sha = core.sha256('probe');
      const rows = [
        core.decide({ planned: true, policy: 'owned', onDisk: false, record: undefined }),
        core.decide({ planned: true, policy: 'owned', onDisk: true, record: undefined }),
        core.decide({
          planned: true, policy: 'owned', onDisk: true,
          record: { owner: 'x', policy: 'owned', sha256AfterWrite: sha, lastContentChangeAt: '' },
          diskSha256: 'edited',
        }),
        core.decide({
          planned: false, policy: 'seed', onDisk: true,
          record: { owner: 'x', policy: 'seed', sha256AfterWrite: sha, lastContentChangeAt: '' },
        }),
        core.decide({
          planned: false, policy: 'merge', onDisk: true,
          record: { owner: 'x', policy: 'merge', sha256AfterWrite: sha, lastContentChangeAt: '' },
        }),
      ];

      // 真实跑一遍脚手架：临时目录 → 写工程 → 事务提交 → 再跑一次必须零变更
      const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'modwork-selftest-'));
      const spec = {
        modId: 'selftest',
        modName: '自检模组',
        version: '0.0.1',
        javaPackage: 'com.example.selftest',
        mc: '1.21.11',
        loader: 'fabric',
        loaderVersion: '0.20.1',
        pluginVersion: '1.19.7',
        javaMajor: 21,
      };
      const genOpts = {
        root: tmp,
        spec,
        content: {
          items: [{ id: 'ruby', name: '红宝石', color: [200, 30, 50] }],
          recipes: [
            {
              id: 'ruby_block', type: 'shaped',
              pattern: ['RRR', 'RRR', 'RRR'],
              key: { R: 'ruby' },
              result: { item: 'ruby', count: 9 },
            },
          ],
        },
        now: () => new Date().toISOString(),
        txid: () => `st-${Date.now().toString(36)}`,
      };
      const first = await core.scaffold(genOpts);
      const second = await core.scaffold(genOpts);
      const files = first.outcomes.filter((o) => o.action === 'create').length;
      await fsp.rm(tmp, { recursive: true, force: true });

      const jdks = await core.detectJdks({extraParents:[JDK_RUNTIME_DIR()]});

      const report = {
        ok: true,
        version: app.getVersion(),
        electron: process.versions.electron,
        chrome: process.versions.chrome,
        node: process.versions.node,
        packVersion: core.toPackVersion('101.1'),
        merge: core.planMerge({
          base: null,
          current: '// @gen:start items\nx;\n// @gen:end items\n',
          next: { items: 'y;' },
          expectedRegionSha: { items: core.sha256('x;') },
        }).kind,
        matrix: rows.map((r) => (r.code ? `${r.op}:${r.code}` : r.op)),
        generate: {
          firstCommitted: first.committed,
          filesCreated: files,
          secondCommitted: second.committed,
          idempotent: second.committed === false,
        },
        java: { required: 25, found: jdks.map((j) => `Java ${j.major} @ ${j.source}`) },
      };
      console.log(JSON.stringify(report));
      app.exit(report.generate.idempotent ? 0 : 2);
    } catch (err) {
      console.error(JSON.stringify({ ok: false, error: String(err && err.stack || err) }));
      app.exit(1);
    }
  });
} else if (SCREENSHOT) {
  app.whenReady().then(async () => {
    await bootstrapProject();
    const fs = require('node:fs');
    const target = process.argv[SHOT_AT + 1] || path.join(process.cwd(), 'screenshot.png');
    const off = new BrowserWindow({
      width: 1440,
      height: 900,
      // 必须显示：show:false 的离屏窗口在 DOM 变更后不重绘，capturePage 会抓到旧帧
      show: true,
      backgroundColor: '#0c0e10',
      webPreferences: rendererPreferences(),
    });
    guardWorkbenchWindow(off, RENDERER);
    try {
      await off.loadFile(RENDERER);
      await new Promise((r) => setTimeout(r, 3000));
      // 与 --dump-dom 一致：先点一次配方节点，让截图能覆盖配方表单与 3×3 预览
      const hitRecipe = await off.webContents.executeJavaScript(
        `(() => { const n = document.querySelector('[data-act="select"][data-kind="recipe"]'); if (n) n.click(); return !!n; })()`
      );
      console.log(`recipe-clicked=${hitRecipe ? 1 : 0}`);
      await new Promise((r) => setTimeout(r, 700));
      // 离屏窗口（show:false）在 DOM 变更后不会自动重绘，capturePage 会抓到旧帧；
      // invalidate 强制走一次 paint，截图才和 DOM 一致。
      off.webContents.invalidate();
      await new Promise((r) => setTimeout(r, 500));
      const img = await off.webContents.capturePage();
      fs.writeFileSync(target, img.toPNG());
      console.log(`截图已保存 → ${target}`);
      app.exit(0);
    } catch (err) {
      console.error(`截图失败：${err && err.message}`);
      app.exit(1);
    }
  });
} else if (DOMDUMP) {
  /* `--dump-dom out.json`：离屏加载界面，导出「关键区摘要 + body 的 HTML」后退出。
     用来回答「界面到底渲染出了什么」——截图看得到布局，看不到被裁掉、视口外或被 CSS
     隐藏的文字，也看不到 input 的 value。 */
  app.whenReady().then(async () => {
    await bootstrapProject();
    const fs = require('node:fs');
    const out = process.argv[DOMDUMP_AT + 1] || path.join(process.cwd(), 'dom.json');
    const off = new BrowserWindow({
      width: 1440,
      height: 900,
      show: false,
      backgroundColor: '#0c0e10',
      webPreferences: rendererPreferences(),
    });
    guardWorkbenchWindow(off, RENDERER);
    try {
      await off.loadFile(RENDERER);
      await new Promise((r) => setTimeout(r, 2500));
      // 自检专用：主窗口没人点配方节点，这里替它点一下，dump 才能覆盖到配方表单
      const clickedRecipe = await off.webContents.executeJavaScript(
        `(() => { const n = document.querySelector('[data-act="select"][data-kind="recipe"]'); if (n) n.click(); return !!n; })()`
      );
      await new Promise((r) => setTimeout(r, 600));
      const dump = await off.webContents.executeJavaScript(`(() => {
        const texts = (sel) => Array.from(document.querySelectorAll(sel)).map((e) => (e.innerText || '').trim()).filter(Boolean);
        const values = (sel) => Array.from(document.querySelectorAll(sel)).map((e) => e.value);
        return JSON.stringify({
          clickedRecipe: ${clickedRecipe ? 1 : 0},
          tabs: texts('.tab'),
          editorTitle: texts('.editor-body > div > b, .editor-body .editor-title'),
          bindValues: values('.editor-body input[data-bind]'),
          recipeValues: values('.editor-body [data-recipe]'),
          recipeLabels: texts('.editor-body label'),
          rail: texts('#rail .rail-item, #rail .item'),
          panes: texts('#inspector .pane-title span'),
          status: texts('#console .tab, #console .status'),
          html: document.body.outerHTML,
        }, null, 2);
      })()`);
      fs.writeFileSync(out, dump, 'utf8');
      console.log(dump);
      app.exit(0);
    } catch (err) {
      console.error(`DOM 导出失败：${err && err.message}`);
      app.exit(1);
    }
  });
} else if (process.argv.includes('--ui-smoke')) {
  // An automated first-run check of the actual packaged renderer and preload.
  // Always isolate it from a real workspace, even if started from the installed EXE.
  app.whenReady().then(async () => {
    if (!process.env.MODWORK_DATA_ROOT || await fsp.readdir(WORKBENCH_DATA_DIR()).then(
      (files) => files.includes('sample-project'),
    )) {
      console.error('界面自检需要把 MODWORK_DATA_ROOT 设置为未使用的测试目录。');
      app.exit(1);
      return;
    }
    const off = new BrowserWindow({ width: 1280, height: 800, show: false, webPreferences: rendererPreferences() });
    guardWorkbenchWindow(off, RENDERER);
    try {
      await bootstrapProject();
      await off.loadFile(RENDERER);
      const report = await off.webContents.executeJavaScript(`(async () => {
        async function waitFor(fn, label) {
          for (let i = 0; i < 100; i++) {
            const value = await fn();
            if (value) return value;
            await new Promise((r) => setTimeout(r, 100));
          }
          throw Error('等待超时：' + label);
        }
        const button = (act) => document.querySelector('button[data-act="' + act + '"]:not(:disabled)');
        const info = await window.modwork.info();
        if (!window.modwork.isDesktop || typeof window.require !== 'undefined' || typeof window.process !== 'undefined') {
          throw Error('预加载环境不正确');
        }
        (await waitFor(() => button('open-planner'), '打开开发助手')).click();
        (await waitFor(() => document.querySelector('[data-engine="rules"]'), '选择离线规则')).click();
        const prompt = await waitFor(() => document.querySelector('[data-plan="prompt"]'), '输入需求');
        prompt.value = '制作青玉材料，只做头盔，不要其他盔甲和发光方块';
        prompt.dispatchEvent(new Event('input', { bubbles: true }));
        (await waitFor(() => button('plan-preview'), '预览方案')).click();
        const preview = await waitFor(() => document.querySelector('[data-preview]'), '预览完成');
        if (!preview.textContent.includes('jade_helmet') || /jade_(helmet_dummy|chestplate|leggings|boots|block)/.test(preview.textContent)) {
          throw Error('离线规划没有保留指定的头盔，或包含明确排除的内容');
        }
        (await waitFor(() => button('plan-apply'), '应用草稿')).click();
        (await waitFor(() => button('generate'), '生成文件')).click();
        await waitFor(async () => {
          const result = await window.modwork.project.current();
          return result.spec?.items.some((item) => item.id === 'jade_helmet');
        }, '规格写入');
        return { version: info.version, electron: info.electron, sandboxBridge: true, previewApplied: true };
      })()`);
      const ns = currentProject.spec.meta.modId;
      const folder = path.join(currentProject.path, 'src', 'main', 'resources', 'assets', ns, 'items');
      const helmet = path.join(folder, 'jade_helmet.json');
      let fileReady = false;
      for (let attempt = 0; attempt < 70; attempt++) {
        if (await fsp.stat(helmet).then((stat) => stat.isFile(), () => false)) { fileReady = true; break; }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      if (!fileReady) throw Error('已保存规格但没有生成头盔定义文件');
      console.log(JSON.stringify({ uiSmoke: true, ok: true, ...report, generatedHelmet: true }));
      app.exit(0);
    } catch (error) {
      console.error(JSON.stringify({ uiSmoke: true, ok: false, error: String(error.stack ?? error) }));
      app.exit(1);
    }
  });
} else if (process.argv.includes('--ai-test')) {
  app.whenReady().then(async()=>{
    const engine=getLocalModel();
    let ok=false;
    try {
      const core=CORE(), spec=core.defaultSpec('ai_check');
      const prompt='用两颗钻石和一颗绿宝石无序合成一枚紫色的星辉晶，ID 为 star_gem。做一个亮度为 14 的星辉晶块，再做一把耐久 800 的铁级镐和头盔，不要其他盔甲。';
      spec.items.push({id:'star_prism',name:'星辉晶',type:'item',maxStack:64});
      const plan=await core.modelPlan(engine,spec,prompt,await vanillaIds(spec.target.mc));
      const {items,blocks,recipes}=plan.draft;
      ok=plan.groups.length===1 && items.length===4 && blocks.length===1 && blocks[0].light===14 &&
        items.some(i=>i.id==='star_gem_pickaxe' && i.durability===800 && i.tier==='iron') &&
        items.some(i=>i.id==='star_gem_helmet') && recipes.length===5 &&
        recipes.find(r=>r.id==='star_gem')?.ingredients?.slice().sort().join(',')==='minecraft:diamond,minecraft:diamond,minecraft:emerald';
      console.log(JSON.stringify({aiTest:true,ok,tokens:plan.tokens,seconds:plan.seconds,steps:plan.steps,groups:plan.groups}));
    } catch(e){ console.error(e.message); }
    finally { engine.stop(); app.exit(ok?0:2); }
  });
} else if (process.argv.includes('--backup-test')) {
  // 端到端验证「生成 → 备份 → 回滚」这条 IPC 链路，与界面走同一批函数
  app.whenReady().then(async () => {
    try {
      const core = CORE();
      const fsp = require('node:fs/promises');
      const os = require('node:os');
      const target = await fsp.mkdtemp(path.join(os.tmpdir(), 'modwork-backuptest-'));
      await openProject(target);
      const spec = core.toScaffoldSpec(currentProject.spec);
      const content = core.toContentSpec(currentProject.spec);
      const now = () => new Date().toISOString();
      const work = path.join(target, '.modwork');

      const r1 = await core.scaffold({ root: target, spec, content, now, txid: () => 'bt-1' });
      const l1 = await core.listBackups(work);

      const changed = JSON.parse(JSON.stringify(content));
      if (Array.isArray(changed.items) && changed.items.length > 0) changed.items[0].name = 'Renamed';
      const r2 = await core.scaffold({ root: target, spec, content: changed, now, txid: () => 'bt-2' });
      const l2 = await core.listBackups(work);

      const res = await core.restoreBackup(work, target, l2[0].id, { targetId: core.targetIdFor(spec) });
      const l3 = await core.listBackups(work);

      console.log(JSON.stringify({
        backupTest: true,
        root: target,
        first: r1.committed,
        second: r2.committed,
        backupsAfterFirst: l1.length,
        backupsAfterSecond: l2.length,
        restore: { restored: res.restored, bytes: res.bytesRestored, skipped: res.skipped.length, reconciled: res.manifestInvalidated },
        backupsAfterRestore: l3.length,
      }));
      app.exit(0);
    } catch (err) {
      console.error(`备份自检失败：${err && err.stack}`);
      app.exit(1);
    }
  });
} else if (process.argv.includes('--template-test')) {
  // 端到端验证「签名模板包 → 安装 → 列表 → 当 emitter 用 → 篡改检测 → 卸载」
  app.whenReady().then(async () => {
    try {
      const core = CORE();
      const fsp = require('node:fs/promises');
      const os = require('node:os');
      const crypto = require('node:crypto');

      const target = await fsp.mkdtemp(path.join(os.tmpdir(), 'modwork-templatetest-'));
      await openProject(target);
      const work = path.join(target, '.modwork');
      const packDir = path.join(target, 'pack-src');
      await fsp.mkdir(path.join(packDir, 'templates'), { recursive: true });

      const body = 'plugins { id("fabric-loom") version "${pluginVersion}" }\n';
      await fsp.writeFile(path.join(packDir, 'templates', 'build.gradle.kts'), body, 'utf8');
      const meta = {
        schema: 1,
        id: 'fabric-base',
        label: 'Fabric 基础模板',
        version: '1.0.0',
        emitter: 'fabric',
        supportedRange: '>=1.21',
        testedTargets: [
          {
            mc: '1.21.11',
            loader: 'fabric',
            loaderVersion: '0.20.1',
            plugin: 'loom',
            pluginVersion: '1.19.7',
            gradle: '9.9.3',
            java: 25,
            mappings: 'mojang',
            status: 'passed',
          },
        ],
        files: [
          {
            rel: 'templates/build.gradle.kts',
            sha256: crypto.createHash('sha256').update(body).digest('hex'),
            bytes: Buffer.byteLength(body),
          },
        ],
      };
      const kp = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
      // 签名载荷只算一次：主进程与 core 共用 signTemplatePayload，避免各自序列化口径分叉
      const signed = { ...meta, signature: core.signTemplatePayload(meta, kp.privateKey) };
      await fsp.writeFile(path.join(packDir, 'pack.json'), JSON.stringify(signed, null, 2), 'utf8');

      const entry = await core.installTemplate(work, packDir, {
        publicKeys: [{ id: 'selftest', pem: kp.publicKey }],
        source: 'selftest',
      });
      const listed = await core.templateLockSummary(work);
      const emitted = await core.emitFromInstalledTemplate(
        work,
        'fabric-base',
        core.toScaffoldSpec(currentProject.spec)
      );

      // 篡改已安装的 pack.json（改 label 不重签）→ 必须报 TEMPLATE_TAMPERED
      const installedPack = path.join(work, 'templates', 'fabric-base', '1.0.0', 'pack.json');
      const onDisk = JSON.parse(await fsp.readFile(installedPack, 'utf8'));
      await fsp.writeFile(installedPack, JSON.stringify({ ...onDisk, label: 'tampered' }, null, 2), 'utf8');
      const tampered = await core.templateLockSummary(work);

      const removed = await core.uninstallTemplate(work, 'fabric-base');
      const left = await core.templateLockSummary(work);

      console.log(
        JSON.stringify({
          templateTest: true,
          root: target,
          installed: { id: entry.id, version: entry.version, verified: entry.verified, files: entry.files },
          listed: { total: listed.total, ok: listed.ok },
          emittedFiles: emitted.entries.length,
          emittedSample: String(emitted.entries[0].content).trim().split('\n')[0],
          tampered: tampered.items[0] && tampered.items[0].reason,
          removed,
          left: left.total,
        })
      );
      app.exit(0);
    } catch (err) {
      console.error(`模板自检失败：${err && err.stack}`);
      app.exit(1);
    }
  });
} else if (process.argv.includes('--metrics-test')) {
  // 端到端验证「真跑两次生成 → 审计 → 指标汇总 → 快照落盘」这条链路
  app.whenReady().then(async () => {
    try {
      const core = CORE();
      const fsp = require('node:fs/promises');
      const os = require('node:os');

      const target = await fsp.mkdtemp(path.join(os.tmpdir(), 'modwork-metricstest-'));
      await openProject(target);
      const work = path.join(target, '.modwork');
      const opts = {
        root: target,
        spec: core.toScaffoldSpec(currentProject.spec),
        content: core.toContentSpec(currentProject.spec),
        now: () => new Date().toISOString(),
        txid: () => `mt-${Date.now().toString(36)}`,
      };
      const first = await core.scaffold(opts);
      const second = await core.scaffold({ ...opts, txid: () => `mt-${Date.now().toString(36)}` });

      const metrics = await core.collectMetrics(work, { days: 1 });
      const file = await core.writeMetricsSnapshot(work, metrics);
      const written = JSON.parse(await fsp.readFile(file, 'utf8'));
      const report = core.renderMetricsReport(metrics);

      console.log(
        JSON.stringify({
          metricsTest: true,
          root: target,
          firstCounts: first.counts,
          secondCounts: second.counts,
          files: metrics.totals.files,
          runs: metrics.totals.runs,
          byAction: metrics.byAction,
          diagTop: metrics.byDiag.slice(0, 3),
          rates: metrics.rates,
          targets: metrics.targets.map((t) => ({ id: t.targetId, files: t.files, byPolicy: t.byPolicy })),
          snapshot: { file, schema: written.schema, files: written.totals.files },
          reportHead: report.split('\n').slice(0, 3),
        })
      );
      const ok = metrics.totals.files > 0 && metrics.totals.runs >= 1 && written.schema === 1;
      app.exit(ok ? 0 : 2);
    } catch (err) {
      console.error(`指标自检失败：${err && err.stack}`);
      app.exit(1);
    }
  });
} else if (process.argv.includes('--run-test')) {
  /* 一键试玩的无头证伪：真起客户端，等到「模组在清单里」+「纹理图集建完」（=进主界面）
     两个信号同时成立才算通过。只看退出码没用 —— runClient 是被我们杀掉的。 */
  app.whenReady().then(async () => {
    try {
      const core = CORE();
      const fsp = require('node:fs/promises');
      const os = require('node:os');

      const target = await fsp.mkdtemp(path.join(os.tmpdir(), 'modwork-runtest-'));
      await prepareTestProject(target);
      const generated = await core.scaffold({
        root: target,
        spec: core.toScaffoldSpec(currentProject.spec),
        content: core.toContentSpec(currentProject.spec),
        now: () => new Date().toISOString(),
        txid: () => `rt-${Date.now().toString(36)}`,
      });
      ensureFixtureGenerated(generated);
      const modId = currentProject.spec.meta.modId;
      const emit = (text, kind) => console.log(`[${kind || 'log'}] ${text}`);

      activeBuild = { handle: null, mode: 'run' };
      let exited = null;
      runBuild(emit, { mode: 'run' })
        .then((r) => { exited = r; })
        .catch((e) => { exited = { ok: false, error: String((e && e.message) || e) }; });

      const logPath = path.join(target, 'run', 'logs', 'latest.log');
      const crashDir = path.join(target, 'run', 'crash-reports');
      const deadline = Date.now() + 10 * 60 * 1000;
      let modLoaded = false;
      let menuReady = false;
      let crash = null;

      while (Date.now() < deadline && !exited) {
        await new Promise((r) => setTimeout(r, 2000));
        let txt = '';
        try { txt = await fsp.readFile(logPath, 'utf8'); } catch { /* 还没开始写 */ }
        if (txt) {
          if (!modLoaded && new RegExp('^\\s*-\\s+' + modId + '(?:\\s|$)', 'm').test(txt)) modLoaded = true;
          if (/atlas\/blocks\.png-atlas/.test(txt)) menuReady = true;
        }
        try {
          const files = (await fsp.readdir(crashDir)).filter((f) => f.endsWith('.txt'));
          if (files.length > 0) { crash = files[files.length - 1]; break; }
        } catch { /* 目录还没建 */ }
        if (modLoaded && menuReady) break;
      }

      if (activeBuild) {
        activeBuild.cancelled = true;
        await activeBuild.handle?.stop();
      }
      const ok = Boolean(modLoaded && menuReady && !crash);
      console.log(JSON.stringify({
        runTest: true,
        root: target,
        modId,
        modLoaded,
        menuReady,
        crash,
        exited: exited ? { ok: exited.ok, code: exited.code, modLoaded: exited.modLoaded } : null,
        ok,
      }));
      app.exit(ok ? 0 : 2);
    } catch (err) {
      console.error(`运行自检失败：${err && err.stack}`);
      app.exit(1);
    }
  });
} else if (process.argv.includes('--build-test')) {
  app.whenReady().then(async () => {
    try {
      const core = CORE();
      const fsp = require('node:fs/promises');
      const os = require('node:os');

      // 在临时目录里建一个带示例内容的工程，走与界面完全相同的路径
      const target = await fsp.mkdtemp(path.join(os.tmpdir(), 'modwork-buildtest-'));
      await prepareTestProject(target);

      const generated = await core.scaffold({
        root: target,
        spec: core.toScaffoldSpec(currentProject.spec),
        content: core.toContentSpec(currentProject.spec),
        now: () => new Date().toISOString(),
        txid: () => `bt-${Date.now().toString(36)}`,
      });
      ensureFixtureGenerated(generated);

      const r = await runBuild((text, kind) => console.log(`[${kind || 'log'}] ${text}`));
      console.log(JSON.stringify({ buildTest: true, root: target, ...r }));
      app.exit(r.ok ? 0 : 2);
    } catch (err) {
      console.error(`构建自检失败：${err && err.stack}`);
      app.exit(1);
    }
  });
} else if (!app.requestSingleInstanceLock()) {
  // 单实例：重复启动时聚焦已有窗口，不要开第二个工作台
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(async () => {
    await bootstrapProject();
    buildMenu();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
