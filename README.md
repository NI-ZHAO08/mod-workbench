# Minecraft Java 版模组工作台

在 Windows 上编辑 Minecraft Java 模组内容，预览并生成源码和资源，再构建 JAR、启动游戏试玩。工作台支持物品、方块、配方、装备和生物；具体可用功能取决于工程选择的加载器与游戏版本。

## 开始使用

1. 下载 Windows x64 发布 ZIP，完整解压到可写目录，双击「模组工作台.exe」。不要只搬动 EXE，也不要用新版覆盖旧版目录。v1.0.0 使用 Electron 45.7.0，未做 Windows 代码签名；只从可信发布页下载，先核对发布页的 ZIP SHA-256。
2. 点击「打开 / 新建工程」，选择一个空文件夹开始，或选择含 `mymod.spec.json` 的已有工程。新版启动时不会自动迁移旧版；改已有工程前先备份。
3. 添加或编辑内容，依次执行「生成文件 → 检查 → 构建 JAR」。第一次构建或试玩可能需要下载游戏依赖；有错误时先查看工作台日志。构建生成 JAR 后，可单独使用「启动游戏」验证加载。
4. 可在「开发助手 · 生成套装」中先用离线规则预览，再确认应用到草稿。发布包不包含模型。如果旧版已有本机 AI 运行环境，按 Alt 显示菜单，选择「帮助 → 选择已有的本机 AI 运行时」，然后选择旧版的 `runtime` 目录。应用只引用该位置，不会复制模型或自动迁移旧数据。

## 从源码复验

需要 Windows x64、Node.js 22.12 或更新版本。从含 `package.json` 的目录运行：

~~~powershell
npm.cmd ci
npm.cmd run setup:electron
npm.cmd test
npm.cmd run build
npm.cmd run test:smoke
npm.cmd run package:windows -- --plan
~~~

`setup:electron` 下载 Electron 二进制，需要能访问官方 GitHub 下载端点，必要时使用你自己的合规代理。开发启动用 `npm.cmd start`；实际打包命令和隔离测试见[发布与独立验收](docs/release-checklist.md)。维护者可查看[项目规则](AGENTS.md)。
