import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readdir} from 'node:fs/promises';
import path from 'node:path';
import {skills} from './planner.js';

const exec = promisify(execFile);
const signatures = new Map();
// Only public MC declarations, from the selected version's local named Loom jar.
export async function queryApi(runtime, mc, query) {
  if (!/^\d+\.\d+(?:\.\d+)?$/.test(mc)) throw Error('游戏版本无效');
  const [name,member,...extra] = query.trim().split('#');
  if (!/^net\.minecraft\.[\w$]+(?:\.[\w$]+)*$/.test(name) || extra.length || (member && !/^[\w$]+$/.test(member)))
    throw Error('请输入 net.minecraft. 开头的类名，可附加 #方法名');
  const root = path.join(runtime,'gradle-user-home','caches','fabric-loom','minecraftMaven','net','minecraft','minecraft-merged');
  const folders = await readdir(root).catch(()=>[]);
  const dir = folders.sort().find(d=>d.startsWith(mc+'-loom.mappings.'));
  if (!dir) throw Error('缺少该版本的 Loom 映射缓存，请先构建一次工程。');
  const jar = path.join(root,dir,'minecraft-merged-'+dir+'.jar');
  const key = jar+'#'+name;
  if (!signatures.has(key)) {
    const exe = path.join(runtime,'jdk-25','bin',process.platform==='win32'?'javap.exe':'javap');
    let result;
    try {
      result = await exec(exe,['-public','-classpath',jar,name],{windowsHide:true,timeout:12000,maxBuffer:2*1024*1024});
    } catch(e) { throw Error(e.code === 'ENOENT' ? '请先在工作台安装 JDK 25' : '未找到公开类，请检查类名、目标版本和映射缓存。'); }
    if (signatures.size >= 32) signatures.delete(signatures.keys().next().value);
    signatures.set(key,result.stdout.trim().split(/\r?\n/));
  }
  const lines = signatures.get(key);
  const match = member ? lines.filter(s=>s.includes(' '+member+'(') || s.endsWith(' '+member+';')) : lines;
  if (!match.length) throw Error('当前版本没有此公开成员。');
  return match.join('\n').slice(0,50000);
}

// The optional model chooses skill IDs. It cannot provide paths, commands, URLs or Java source.
export async function localSkills(model, request, context, send = fetch) {
  if (!/^[a-zA-Z0-9_.:/-]{1,100}$/.test(model) || /cloud/i.test(model)) throw Error('请填写已安装的本地模型名');
  const ids = skills.map(s=>s.id);
  const response = await send('http://127.0.0.1:11434/api/chat',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(45000),
    headers:{'content-type':'application/json'},
    body:JSON.stringify({model,stream:false,options:{temperature:0,num_predict:140},
      format:{type:'object',properties:{skills:{type:'array',items:{type:'string',enum:ids}}},required:['skills']},
      messages:[{role:'system',content:'仅选出实现需求的技能 ID。不要选择无关技能。不支持则返回空数组。'+
        skills.map(s=>s.id+'='+s.title).join('，')},
        {role:'user',content:JSON.stringify({request:request.slice(0,1000),context})}]})
  });
  if (!response.ok) throw Error('本地模型返回 HTTP '+response.status);
  const actions = JSON.parse((await response.json()).message.content).skills;
  if (!Array.isArray(actions) || !actions.length || actions.length>ids.length || actions.some(x=>!ids.includes(x)))
    throw Error('模型未提供可执行的技能组合');
  return [...new Set(actions)];
}
