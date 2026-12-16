import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {defaultSpec,readSpec,writeSpec,emitContent,toScaffoldSpec,toContentSpec} from '../src/core.ts';
test('保存支持 BOM、保留前一版、拒绝覆盖外部改动和损坏的文件',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'modwork-safe-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const file=path.join(root,'mymod.spec.json');
  const first='\uFEFF'+JSON.stringify(defaultSpec('forest'));
  await fs.writeFile(file,first);
  const {spec,revision}=await readSpec(root);
  assert.equal(spec.meta.modId,'forest');
  spec.meta.modName='树林';
  await writeSpec(root,spec,revision);
  assert.equal(await fs.readFile(path.join(root,'.modwork','previous-spec.json'),'utf8'),first);
  await assert.rejects(writeSpec(root,spec,revision),/外部/);
  await fs.writeFile(file,'{bad');
  await assert.rejects(writeSpec(root,spec),/损坏/);
  assert.equal(await fs.readFile(file,'utf8'),'{bad');
});
import {planContent,projectContext} from '../src/planner.js';
import {localSkills} from '../src/assistant-host.js';
const request={prompt:'发光方块、工具、盔甲、饼干',base:'jade',name:'青玉'};
test('规划按依赖执行并校验，失败不改原工程',()=>{
 const input=defaultSpec('gemkit');
 const p=planContent(input,request);
 assert.equal(p.draft.items.length,9);
 assert.equal(p.draft.blocks[0].light,12);
 assert.equal(p.draft.recipes.length,11);
 assert.equal(input.items.length,0);
 assert.throws(()=>planContent(p.draft,request),/ID 已存在/);
 assert.throws(()=>planContent(input,{...request,actions:['shell']}),/未识别/);
 assert.throws(()=>planContent(input,{...request,base:'../evil'}),/小写/);
});
test('复用已有材料，不重复注册',()=>{
 const input=defaultSpec('gemkit');
 input.items.push({id:'jade',name:'青玉'});
 const p=planContent(input,{...request,prompt:'制作镐'});
 assert.equal(p.draft.items.length,2);
 assert.equal(p.draft.recipes[0].key.M,'jade');
 assert.deepEqual(projectContext(input).items,['jade']);
});
test('本地模型只接受受限技能 ID',async()=>{
 const mock=skills=>async(url,opts)=>{
   assert.equal(url,'http://127.0.0.1:11434/api/chat');
   assert.equal(JSON.parse(opts.body).stream,false);
   return {ok:true,json:async()=>({message:{content:JSON.stringify({skills})}})};
 };
 assert.deepEqual(await localSkills('my-model','块',{},mock(['block'])),['block']);
 await assert.rejects(localSkills('my-model','块',{},mock(['exec'])),/技能组合/);
});
test('装备真实 Java、标签和穿戴贴图与配方匹配',()=>{
 const {draft}=planContent(defaultSpec('gemkit'),request);
 draft.items.find(i=>i.equipment==='helmet').durability=543;
 const render=()=>emitContent({...toScaffoldSpec(draft),...toContentSpec(draft)});
 const {entries,diagnostics}=render();
 assert.deepEqual(diagnostics.filter(d=>d.level==='error'),[]);
 const file=end=>entries.find(f=>f.rel.endsWith(end));
 const java=file('ModItems.java').regions.items;
 for(const tool of ['shovel','pickaxe','hoe'])assert.ok(java.includes('.'+tool+'(ToolMaterial.DIAMOND'));
 assert.ok(java.includes('ArmorType.HELMET).durability(543)'));
 assert.equal(file('humanoid_leggings/jade_leggings.png').content.readUInt32BE(20),32);
 assert.equal(file('humanoid/jade_helmet.png').content.readUInt32BE(16),64);
 assert.deepEqual(JSON.parse(file('tags/item/head_armor.json').content).values,['gemkit:jade_helmet']);
 assert.equal(JSON.parse(file('equipment/jade_boots.json').content).layers.humanoid[0].texture,'gemkit:jade_boots');
 draft.items.find(i=>i.equipment==='helmet').tier='fake';
 assert.equal(render().entries.length,0);
});
import {parseGradleLine,startGradle,summarize} from '../src/core.ts';
import {diagnoseBuild,runWithRecovery} from '../src/build-help.js';
test('Windows 中文 javac 路径、毫秒耗时和警告区分',()=>{
  const file='E:\\我的 工作台\\src\\Demo.java';
  const e=parseGradleLine(file+':13:9: 错误：找不到符号');
  assert.deepEqual([e.file,e.line,e.col,e.kind],[file,13,9,'compile-error']);
  const events=[e,parseGradleLine(file+':21: warning: deprecated'),parseGradleLine('BUILD FAILED in 872ms')];
  assert.equal(summarize(1,events).errors.length,1);
  assert.equal(summarize(1,events).seconds,0.872);
  assert.equal(diagnoseBuild(['Connection reset'],[e]).code,'compile');
});
test('真实子进程 UTF-8 跨块输出和错误流不会串行',async()=>{
  const lines=[];
  const handle=startGradle({command:process.execPath,args:['-e',
    "const b=Buffer.from('C:/青 玉/Item.java:3: 错误: 无效类型');process.stdout.write(b.subarray(0,4));setTimeout(()=>console.error('warn'),15);setTimeout(()=>process.stdout.write(b.subarray(4)),45)"],
    cwd:process.cwd(),javaHome:process.cwd(),gradleUserHome:os.tmpdir(),onLine:v=>lines.push(v)});
  const result=await handle.done;
  assert.ok(lines.includes('warn'));
  assert.equal(result.events[0].file,'C:/青 玉/Item.java');
  assert.equal(result.events[0].message,'错误: 无效类型');
});
test('崩溃分类与运行时联网告警分离',()=>{
  for(const [line,code] of [['Mixin apply failed','mixin'],['Incompatible mods found','incompatible'],
    ['Unsupported class file major version 70','java'],['OutOfMemoryError','memory'],
    ['Failed to parse recipe','resources'],['Crash report saved to','crash'],
    ['Read timed out','unknown']]) {
    const d=diagnoseBuild([line],[],'run');
    assert.equal(d.code,code);assert.equal(d.retry,undefined);
  }
});
test('仅构建阶段执行一次缓存修复，禁止取消后、切换项目后或编译错误时重试',async()=>{
 const calls=[];
 let cancelled=false;
 const go=async(line,mode='build',same=true,stop=false)=>{
   calls.length=0;cancelled=false;
   return runWithRecovery({mode,options:{args:['build'],onLine:()=>{}},
     emit:()=>{},isCancelled:()=>cancelled,unchanged:async()=>same,onHandle:()=>{},
     start:({args,onLine})=>{
       calls.push(args);onLine(line);cancelled=stop;
       return {done:Promise.resolve({code:1,events:[parseGradleLine(line)]})};
     }});
 };
 const cache='Could not load entry from local build cache';
 await go(cache);assert.equal(calls.length,2);assert.deepEqual(calls[1],['build','--no-build-cache','--rerun-tasks']);
 await go(cache,'run');assert.equal(calls.length,1);
 await go(cache,'build',false);assert.equal(calls.length,1);
 assert.equal((await go(cache,'build',true,true)).cancelled,true);assert.equal(calls.length,1);
 await go('A.java:4: error: connection reset');assert.equal(calls.length,1);
});
import {recipeRepairs} from '../src/gameplay.js';
test('配方修复只补全有效原版材料并移除闲置键，保留同名本地材料、未知项和原草稿',()=>{
 const spec=defaultSpec('fixkit');
 spec.items=[{id:'stick',name:'自制棒'}];
 spec.recipes=[
   {id:'thing',type:'shaped',pattern:['AB'],key:{A:'stick',B:'gold_ingot',X:'extra'},result:{item:'stick'}},
   {id:'other',type:'shapeless',ingredients:['air','quartz','unknown'],result:{item:'stick'}}
 ];
 const vanilla=new Set(['minecraft:stick','minecraft:gold_ingot','minecraft:air','minecraft:quartz']);
 const {changes,recipes}=recipeRepairs(spec,vanilla);
 assert.equal(changes.length,3);
 assert.deepEqual(recipes[0].key,{A:'stick',B:'minecraft:gold_ingot'});
 assert.deepEqual(recipes[1].ingredients,['air','minecraft:quartz','unknown']);
 assert.deepEqual(spec.recipes[0].key,{A:'stick',B:'gold_ingot',X:'extra'});
 assert.equal(recipeRepairs({...spec,recipes},vanilla).changes.length,0);
});
test('阻止覆盖结构异常和未来格式的工程，只读打开时给出诊断',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'modwork-structure-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const file=path.join(root,'mymod.spec.json');
 for(const corrupt of [[],{...defaultSpec('forest'),items:[null]},{...defaultSpec('forest'),schemaVersion:99}]) {
   const input=JSON.stringify(corrupt);
   await fs.writeFile(file,input);
   const result=await readSpec(root);
   assert.equal(result.diagnostics[0].level,'error');
   await assert.rejects(writeSpec(root,defaultSpec('forest')));
   assert.equal(await fs.readFile(file,'utf8'),input);
 }
});
import {launchObserver} from '../src/build-help.js';
test('Fabric 实际启动清单可跨 Gradle 插入日志，严格匹配 ID，区分资源错误',()=>{
 const {state,accept}=launchObserver('jade');
 accept('  - jade 1.0');
 assert.equal(state.modLoaded,false);
 accept('[02:07:56] [main/INFO] (FabricLoader) Loading 51 mods:');
 accept('  - jade_other 0.1');
 accept('> Task :runClient');
 assert.equal(state.modLoaded,false);
 accept('  - jade 0.1');
 accept('Created: 2048x2048x4 minecraft:textures/atlas/blocks.png-atlas');
 accept('Failed to fetch Realms feature flags');
 assert.deepEqual(state,{modLoaded:true,resourcesLoaded:true,runtimeIssue:null});
 accept("Failed to parse recipe jade:jade_helmet");
 assert.ok(state.runtimeIssue);
});

test('离线规划不从显式排除中生成内容，只做允许的装备',()=>{
 const s=defaultSpec('gemkit');
 const p=planContent(s,{...request,prompt:'只做青玉头盔，不要其他盔甲，也不要发光方块。'});
 assert.deepEqual(p.draft.items.map(i=>i.id),['jade','jade_helmet']);
 assert.equal(p.draft.blocks.length,0);
 const q=planContent(s,{...request,prompt:'做工具，但不要锄和锹。'});
 assert.deepEqual(q.draft.items.map(i=>i.id),['jade','jade_pickaxe']);
 assert.throws(()=>planContent(s,{...request,prompt:'不要方块和食物'}),/未识别/);
 assert.equal(planContent(s,{...request,prompt:'做方块但不要发光。'}).draft.blocks[0].light,0);
 assert.equal(s.items.length,0);
});

test('显式要求离线时不转换为联网重试；缺失 JDK 有独立诊断',async()=>{
  assert.equal(diagnoseBuild(['Cannot find a Java installation on your machine for Java 21','No cached toolchain available for offline mode']).code,'java');
  const attempts=[];
  const result=await runWithRecovery({
    mode:'build', options:{args:['build','--offline'],onLine:()=>{}}, preserveOffline:true,
    emit:()=>{}, isCancelled:()=>false, unchanged:async()=>true, onHandle:()=>{},
    start:({args,onLine})=>{
      attempts.push(args);
      onLine('No cached dependency available for offline mode');
      return {done:Promise.resolve({code:1,events:[]})};
    },
  });
  assert.equal(result.diagnosis.code,'offline');
  assert.deepEqual(attempts,[['build','--offline']]);
});
