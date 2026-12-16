import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:net';
import {stat} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import path from 'node:path';

const modelName='Qwen3.5-9B-Q4_K_M.gguf';
function loopbackPort(){
  return new Promise((resolve,reject)=>{
    const server=createServer();
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>{
      const port=server.address().port;
      server.close(()=>resolve(port));
    });
  });
}

// One private inference worker per desktop app. No command line options come from requests.
export function createLocalModel(runtime, idleMs=90000) {
  const root=path.join(runtime,'ai');
  const model=path.join(root,modelName);
  const exe=path.join(root,'llama.cpp','llama-server.exe');
  let running=null,active=null,idle;
  async function available() {
    try { return (await stat(exe)).isFile() && (await stat(model)).size===5680522464; }
    catch { return false; }
  }
  function stop() {
    clearTimeout(idle);
    active?.abort();
    const worker=running;
    running=null;
    if(worker && worker.process.exitCode===null && !worker.process.killed) worker.process.kill();
  }
  async function ready(signal) {
    if(running?.ready) return running;
    if(!await available()) throw Error('缺少本机 Qwen3.5 模型或推理程序，请检查工作台 runtime/ai。');
    const port=await loopbackPort();
    signal.throwIfAborted();
    const key=randomBytes(32).toString('hex');
    const child=spawn(exe,['-m',model,'--host','127.0.0.1','--port',String(port),
      '--api-key',key,'--no-webui','--no-slots','--no-mmproj','--reasoning','off',
      '-c','8192','-ngl','99','-np','1','--no-warmup'],{
      windowsHide:true,cwd:path.dirname(exe),stdio:['ignore','ignore','pipe']
    });
    const worker={process:child,url:`http://127.0.0.1:${port}`,headers:{authorization:'Bearer '+key,'content-type':'application/json'}};
    running=worker;
    let fail='';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data',s=>{
      if(/out of memory|failed to allocate/i.test(s)) fail='显存或内存不足';
      if(/offloaded \d+\/\d+ layers/i.test(s)) worker.layers=s.match(/offloaded \d+\/\d+ layers/i)[0];
    });
    const ended=()=>{ if(running===worker) running=null; };
    child.once('error',e=>{fail=e.code;ended()});
    child.once('exit',ended);
    while(running===worker) {
      signal.throwIfAborted();
      try {
        const resp=await fetch(worker.url+'/health',{headers:worker.headers,redirect:'error',
          signal:AbortSignal.any([signal,AbortSignal.timeout(1500)])});
        const data=await resp.json();
        if(resp.ok && data.status==='ok' && running===worker){ worker.ready=true;return worker; }
      } catch { signal.throwIfAborted(); }
      await delay(200,undefined,{signal});
    }
    throw Error('本机模型启动失败，'+(fail||'请检查推理程序和可用显存'));
  }
  async function infer(messages,schema) {
    if(active) throw Error('本地模型正在处理另一条需求，请稍后重试。');
    clearTimeout(idle);
    active=new AbortController();
    const timeout=AbortSignal.timeout(120000);
    const signal=AbortSignal.any([active.signal,timeout]);
    try {
      const worker=await ready(signal);
      const response=await fetch(worker.url+'/v1/chat/completions',{
        method:'POST',redirect:'error',headers:worker.headers,signal,
        body:JSON.stringify({messages,temperature:0,max_tokens:1400,stream:false,
          response_format:{type:'json_schema',json_schema:{name:'mod_plan',strict:true,schema}}})
      });
      if(!response.ok) throw Error('本机推理请求失败 HTTP '+response.status);
      const data=await response.json();
      const choice=data.choices?.[0];
      if(!choice?.message?.content || choice.finish_reason==='length') throw Error('本机模型返回内容不完整，请缩短需求。');
      return {value:JSON.parse(choice.message.content),tokens:data.usage?.completion_tokens,layers:worker.layers};
    } catch(e) {
      const cancelled=signal.aborted;
      stop();
      if(timeout.aborted) throw Error('本地推理超时，请检查显存后重试。');
      if(cancelled) throw Error('已取消本地推理。');
      throw e;
    } finally {
      active=null;
      if(running) idle=setTimeout(stop,idleMs).unref();
    }
  }
  return {available,infer,stop};
}
