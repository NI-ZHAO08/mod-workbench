# Windows 发布与独立验收

在 Windows x64 上使用独立候验目录和可丢弃的工程。必须以本次交付 ZIP 的 SHA-256 标识候选；旧日志和其他 ZIP 的验证不能沿用。

## 构建和校验目录包

~~~powershell
npm.cmd ci
npm.cmd run setup:electron
npm.cmd test
npm.cmd run build
npm.cmd run test:smoke
npm.cmd run package:windows -- --plan
$out = Join-Path ([IO.Path]::GetTempPath()) ('modwork-package-' + [guid]::NewGuid().ToString('N'))
npm.cmd run package:windows -- --output "$out"
$app = Join-Path $out '模组工作台'
npm.cmd run package:windows -- --verify "$app"
~~~

上一条失败时先排查。打包使用现有 `apps/desktop/dist`；不要并行重建同一目录。`--plan` 不等于打包通过；`--output` 要求传入尚不存在的绝对路径。`--verify` 校验候选目录中的发行清单及 SHA-256，但它不是代码签名。正式成品是源码目录 `release/` 下的一个 Windows x64 ZIP；打开 ZIP 核对结构，解压到新目录，再用 `--verify` 校验最终交付的目录，不以中间目录代替。

## 隔离检查

下列命令用打包版，不会使用日常打开的工程或运行时。执行前将 `$app` 指向已解压候选目录（不要指向旧版）。示例运行时为空，适用于离线界面自检，并非完整的构建或 AI 测试。

~~~powershell
$run = Join-Path ([IO.Path]::GetTempPath()) ('modwork-check-' + [guid]::NewGuid().ToString('N'))
$env:MODWORK_DATA_ROOT = Join-Path $run 'data'
$env:MODWORK_RUNTIME_ROOT = Join-Path $run 'runtime'
$exe = Join-Path $app '模组工作台.exe'
try {
  $proc = Start-Process -FilePath $exe -ArgumentList '--ui-smoke' -Wait -PassThru -WindowStyle Hidden
  if ($proc.ExitCode -ne 0) { throw "界面自检失败：$($proc.ExitCode)" }
} finally {
  Remove-Item Env:MODWORK_DATA_ROOT,Env:MODWORK_RUNTIME_ROOT
}
~~~

- `--ui-smoke` 必须指定未使用的新数据目录。打包版正常启动、核心 `--selftest` 和 UI 冒烟分别记录，不互相替代。
- 通过隔离工程做一次“预览 → 应用草稿 → 生成 → 检查 → 构建 JAR”；记录模组 ID、Minecraft / 加载器 / JDK / Gradle 版本、产物与日志。相同规格重复生成不应无故重写文件；外部改动不得被静默覆盖。
- 实测 `--gradle-offline` 只使用已具备所需依赖的热缓存，避免声称空缓存离线也能构建；需要冷缓存时另建测试目录和运行时。不要将开发测试下载到旧版运行目录。
- 实际启动游戏须有游戏日志中的模组加载或初始化证据；进入游戏、独立启动器加载最终 JAR，以及多人/其他目标都应按实际结果分别写。不要从 JAR 构建成功推断进游戏。
- AI 分为离线规则、模拟契约、真实本机模型。验证模型时分别记录典型中文输入、已有 ID 冲突和非法输出，并核对预览和确认边界；没有模型时标真实推理未测。

## 交接与公开边界

交接给验收方：候选版本、ZIP 哈希、启动命令、隔离测试方法；验收方独立重跑，不预给结论。报告记录命令、退出码、失败与复现、仍未测范围。公开仓库只放源码和可公开文档；不要上传私有工程、旧分发、模型/游戏缓存、历史原始参考资产、机器路径或诊断日志。

依据 OpenAI [项目指令](https://learn.chatgpt.com/docs/agent-configuration/agents-md)、[构建技能](https://learn.chatgpt.com/docs/build-skills)及[技能评估](https://developers.openai.com/blog/eval-skills)：把长期约束和按需流程分开，按可观察行为验收。
