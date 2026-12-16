// Only retry proven infrastructure failures. Never patch source based on untrusted log text.
const rules = [
  ['mixin', /Mixin apply failed|MixinTransformerError|InvalidMixinException|InjectionError/i, 'Mixin 注入失败，请核对模组、游戏版本和映射。'],
  ['incompatible', /incompatible mod|requires version .* (?:of |but )|ModResolutionException/i, '模组依赖不兼容，请按日志里的版本要求检查加载器及前置模组。'],
  ['java', /unsupported class file major|unsupportedclassversionerror|invalid (?:source|target) release|release version .* not supported|cannot find a Java installation on your machine|no matching toolchains|无效的目标发行版|不支持发行版本/i, 'JDK 与目标版本不匹配，请检查构建 JDK 和 Java 工具链。'],
  ['memory', /OutOfMemoryError|Could not reserve enough space|GC overhead limit exceeded/i, 'Java 内存不足，请关闭占用内存的程序或检查 Gradle 的堆大小。'],
  ['resources', /parsing error loading|failed to parse (?:recipe|loot|data|tag)|couldn't (?:load tag|parse data)|unbound values|JsonSyntaxException|failed to load registries/i, '资源或数据文件无效，请检查日志中的 JSON 路径、物品 ID 和标签。'],
  ['crash', /crash report saved|encountered an unexpected exception|failed to start minecraft|ReportedException:/i, '客户端异常退出，请检查 run/crash-reports 或 run/logs/latest.log 中的首个 Caused by。'],
  ['cache', /could not (?:load|read).*from (?:local |remote )?build cache|failed to (?:unpack|load).*cache entry/i, '构建缓存读取失败，跳过构建缓存并重新执行任务。', ['--no-build-cache','--rerun-tasks']],
  ['daemon', /daemon disappeared unexpectedly|Gradle build daemon disappeared|DaemonDisappearedException/i, 'Gradle 进程意外退出，改用独立进程。', ['--no-daemon']],
  ['offline', /no cached .*available for offline mode|cannot access .*offline mode|unable to download .*offline mode/i, '本地依赖不完整，取消本次离线参数并下载缺少的依赖。', ['--refresh-dependencies']],
  ['network', /UnknownHostException|connect timed out|read timed out|connection reset|received status code 50[234]/i, '依赖下载出现临时网络错误，请检查网络或代理。', []],
  ['dependencies', /could not (?:resolve|find|download)|plugin .* was not found|PKIX path building failed/i, '无法获取依赖，请检查版本、仓库地址和证书。']
];
export function diagnoseBuild(lines, errors=[], mode='build') {
  const e=errors[0];
  if(e) return {code:'compile',message:`${e.file} 第 ${e.line} 行 · ${e.message}`,detail:'请先修复此处的编译错误，再重新构建。'};
  for(const [code,pattern,message,retry] of rules) {
    if(mode==='run' && code==='network') continue;
    const detail=lines.find(line=>pattern.test(line));
    if(detail) return {code,message,detail:detail.trim().slice(0,320),retry:mode==='build'?retry:undefined};
  }
  return {code:'unknown',message:'请查看上方首个错误和失败的任务。',detail:''};
}

export async function runWithRecovery({start,options,mode,emit,isCancelled,unchanged,onHandle,preserveOffline=false}) {
  let args=options.args;
  for(let attempt=0;attempt<2;attempt++){
    if(isCancelled()) return {cancelled:true};
    const lines=[];
    const handle=start({...options,args,onLine(line){
      // Keep the first cause even on long stack traces, and the most recent output.
      if(lines.length===400) lines.splice(100,100);
      lines.push(line.slice(0,2048));
      options.onLine(line);
    }});
    onHandle(handle);
    const result=await handle.done;
    onHandle(null);
    if(isCancelled()) return {cancelled:true};
    if(result.code===0) return result;
    let diagnosis=diagnoseBuild(lines,result.events.filter(e=>e.kind==='compile-error'),mode);
    if (preserveOffline && diagnosis.code==='offline') diagnosis={ ...diagnosis, retry:undefined,
      message:'离线模式下缺少依赖，请先正常联网完成一次构建。' };
    emit('诊断 · '+diagnosis.message,'err');
    if(diagnosis.detail) emit(diagnosis.detail,'dim');
    if(attempt || !diagnosis.retry || (diagnosis.code==='offline' && !args.includes('--offline')) ||
        !await unchanged() || isCancelled()) return {...result,diagnosis,cancelled:isCancelled()};
    if (preserveOffline && diagnosis.code==='network') return {...result,diagnosis,cancelled:false};
    args=[...new Set([...args.filter(a=>preserveOffline || a!=='--offline'),...diagnosis.retry])];
    emit('自动重试 1/1 · '+args.join(' '),'task');
  }
}
// Gradle can interleave its own log lines or omit the start of the Fabric list.
export function launchObserver(modId) {
  const state={modLoaded:false,resourcesLoaded:false,runtimeIssue:null};
  let remaining=0;
  function accept(line) {
    if (/atlas\/blocks\.png-atlas/.test(line)) state.resourcesLoaded=true;
    if (/crash report saved|encountered an unexpected exception|failed to start minecraft|Mixin apply failed/i.test(line) ||
        (line.includes(modId+':') && /parsing error|couldn't parse|failed to parse|couldn't load|unbound values/i.test(line)))
      state.runtimeIssue ??= line.trim().slice(0,400);
    const list=line.match(/Loading (\d+) mods?:/);
    if(list) remaining=Math.min(5000,Number(list[1]))*2+12;
    else if(remaining>0){
      remaining--;
      if(/^\[\d+:\d+:\d+\]/.test(line)) remaining=0;
      else if(line.match(/^\s*-\s+(\S+)\s+\S+/)?.[1]===modId) state.modLoaded=true;
    }
  }
  return {state,accept};
}
