const { contextBridge, ipcRenderer } = require('electron');

/** 白名单桥。渲染进程只能调这里列出的方法，拿不到 ipcRenderer 本体。 */
contextBridge.exposeInMainWorld('modwork', {
  isDesktop: true,
  assistant: {
    available: () => ipcRenderer.invoke('assistant:available'),
    plan: (prompt,draft) => ipcRenderer.invoke('assistant:plan',prompt,draft),
    cancel: () => ipcRenderer.invoke('assistant:cancel'),
    api: query => ipcRenderer.invoke('assistant:api',query),
    skills: (model,prompt,spec) => ipcRenderer.invoke('assistant:skills',model,prompt,spec),
  },
  info: () => ipcRenderer.invoke('app:info'),
  selftest: () => ipcRenderer.invoke('core:selftest'),
  /** 探测本机 JDK，返回候选列表与为当前目标选中的那个 */
  env: () => ipcRenderer.invoke('env:probe'),
  /** 下载/准备 JDK 25，并固定安装在工作台程序目录下 */
  installJdk: () => ipcRenderer.invoke('jdk:install'),
  onJdkProgress: (fn) => {
    const listener = (_e, payload) => fn(payload);
    ipcRenderer.on('jdk:progress', listener);
    return () => ipcRenderer.removeListener('jdk:progress', listener);
  },
  /** 在应用数据目录里跑一次真实脚手架，返回每个文件的决策结果 */
  demo: () => ipcRenderer.invoke('generate:demo'),
  /** 对工程做体检，返回真实诊断 */
  lint: draft => ipcRenderer.invoke('project:lint', draft),

  project: {
    materials: mc => ipcRenderer.invoke('project:materials', mc),
    current: () => ipcRenderer.invoke('project:current'),
    open: (example) => ipcRenderer.invoke('project:open', example === 'skybond' ? 'skybond' : null),
    save: (spec) => ipcRenderer.invoke('project:save', spec),
    /** 占位（seed）策略下、已不再被 spec 声明、但文件仍保留的资产 */
    keptAssets: () => ipcRenderer.invoke('project:kept-assets'),
    /** 冲突处理：把磁盘现状记为基线（等价「保留我的」） */
    adoptFile: (rel) => ipcRenderer.invoke('project:adopt-file', rel),
    /** 冲突处理：删掉该文件的写入记录（等价「用生成的覆盖」，下次生成重建） */
    dropRecord: (rel) => ipcRenderer.invoke('project:drop-record', rel),
  },

  /** Minecraft 原版客户端缓存：缺失时从 Mojang 官方版本清单下载并校验。 */
  minecraft: {
    status: (versions) => ipcRenderer.invoke('minecraft:status', versions),
    ensureVersion: (version) => ipcRenderer.invoke('minecraft:ensure-version', version),
    onProgress: (fn) => {
      const listener = (_e, payload) => fn(payload);
      ipcRenderer.on('minecraft:progress', listener);
      return () => ipcRenderer.removeListener('minecraft:progress', listener);
    },
  },

  /** 备份与回滚：每次落盘的生成都留过一份快照 */
  backup: {
    list: () => ipcRenderer.invoke('backup:list'),
    restore: (id) => ipcRenderer.invoke('backup:restore', id),
    remove: (id) => ipcRenderer.invoke('backup:delete', id),
    prune: () => ipcRenderer.invoke('backup:prune'),
  },

  /** 模板仓库：模板包安装 / 列清单 / 卸载（签名校验在 core 里做） */
  template: {
    list: () => ipcRenderer.invoke('template:list'),
    install: (arg) => ipcRenderer.invoke('template:install', arg),
    remove: (arg) => ipcRenderer.invoke('template:uninstall', arg),
  },

  /** 结构化指标：只读汇总审计与清单，不另记事件 */
  metrics: {
    summary: (arg) => ipcRenderer.invoke('metrics:summary', arg),
    snapshot: (arg) => ipcRenderer.invoke('metrics:snapshot', arg),
  },

  build: {
    status: () => ipcRenderer.invoke('build:status'),
    start: () => ipcRenderer.invoke('build:start'),
    stop: () => ipcRenderer.invoke('build:stop'),
    /** 在资源管理器里定位产物 jar；路径由渲染进程从 verifyArtifact 结果带过来 */
    reveal: (absPath) => ipcRenderer.invoke('artifact:reveal', absPath),
    /** 把控制台文本存成 txt（弹保存对话框） */
    exportLog: (text) => ipcRenderer.invoke('log:export', text),
    /** 订阅构建日志流，返回取消订阅函数 */
    onLine: (fn) => {
      const listener = (_e, payload) => fn(payload);
      ipcRenderer.on('build:line', listener);
      return () => ipcRenderer.removeListener('build:line', listener);
    },
  },

  /** 试玩：真的起客户端。start 立即返回，结束/失败从 onEnded 拿 */
  run: {
    start: () => ipcRenderer.invoke('run:start'),
    onEnded: (fn) => {
      const listener = (_e, payload) => fn(payload);
      ipcRenderer.on('build:ended', listener);
      return () => ipcRenderer.removeListener('build:ended', listener);
    },
  },
});
