# 模组工作台开发规则

- 在本文件所在的源码根目录工作。相邻的 `mod-workbench-*` 是历史或正在使用的分发目录，不是源码。除非明确获授权，不覆盖已安装版、用户工程、游戏存档或已知可用产物。
- `packages/core` 负责规格、生成与文件事务；桌面主进程接 IPC；preload 只暴露必要方法；`apps/web` 通过 IPC 操作。修改 IPC 时同步核对 main、preload、renderer 及失败和取消路径，不绕开校验。
- 规格变更与实际写盘分开。保留外部修改检测、路径边界、事务恢复和生成区外的用户代码；不得为修复快照或通过测试而删掉这些保护。改动 `packages/core/src/core.ts` 的分段位置后，运行 `node scripts/regen-modules.mjs`。
- 生成 Minecraft 内容前，从目标工程核对加载器、游戏、映射、JDK、Gradle 版本；不要默认换版本。对实际支持范围或构建链的修改使用 `$mod-workbench-release`；若技能未被宿主发现，直接读 [验收手册](docs/release-checklist.md)。
- 交付报告注明产物版本、SHA-256、运行命令、失败及未测范围。源码测试、打包启动、模组编译、实际进入游戏是四种不同证据。
