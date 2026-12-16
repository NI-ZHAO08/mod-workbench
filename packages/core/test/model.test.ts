import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultSpec,emitContent,toContentSpec,toScaffoldSpec} from '../src/core.ts';
import {compilePlan,modelPlan} from '../src/model-plan.js';
import {createLocalModel} from '../src/local-model.js';

const materials=new Set(['diamond','emerald','stick','wheat','gold_ingot','amethyst_shard'].map(s=>'minecraft:'+s));
const gem={name:'星辉晶',base:'star_gem',color:'#800080',actions:['block','pickaxe','helmet'],tier:'iron',
  durability:800,light:14,nutrition:5,ingredients:['minecraft:diamond','minecraft:diamond','minecraft:emerald']};
const data=(...sets)=>({sets,unsupported:''});
const initial=()=>defaultSpec('star_workshop');

test('模型参数实际写入装备、配方和方块，生成的文件可追溯',()=>{
  const seed=initial();
  const p=compilePlan(seed,'制作星辉晶块、镐和头盔',data(gem),materials);
  assert.equal(seed.items.length,0);
  assert.equal(p.draft.blocks[0].light,14);
  assert.equal(p.draft.items[1].tier,'iron');
  assert.equal(p.draft.items[1].durability,800);
  const {entries,diagnostics}=emitContent({...toScaffoldSpec(p.draft),...toContentSpec(p.draft)});
  assert.deepEqual(diagnostics.filter(d=>d.level==='error'),[]);
  const file=s=>entries.find(e=>e.rel.endsWith(s));
  assert.deepEqual(JSON.parse(file('/recipe/star_gem.json').content).ingredients,gem.ingredients);
  assert.match(file('/ModItems.java').regions.items,/ToolMaterial\.IRON/);
  assert.match(file('/ModItems.java').regions.items,/durability\(800\)/);
});

test('多组按顺序复用材料，拒绝任意额外字段、路径、代码、越界数字与虚构物品',()=>{
  const seed=initial();
  const food={...gem,name:'月光石',base:'moon_gem',ingredients:['star_gem'],actions:['food'],nutrition:8};
  const p=compilePlan(seed,'两种宝石',data(gem,food),materials);
  assert.equal(p.draft.items.at(-1).nutrition,8);
  for(const bad of [{base:'../file'},{name:'<img>'},{color:'red'},{light:16},{durability:-1},{tier:'bad'},
      {command:'echo'},{actions:['exec']},{ingredients:['minecraft:made_up']},{ingredients:['moon_gem']}]){
    assert.throws(()=>compilePlan(seed,'两种宝石',data(gem,{...food,...bad}),materials));
    assert.equal(seed.items.length,0);
  }
  assert.throws(()=>compilePlan(seed,'维度',{sets:[],unsupported:'暂不支持维度'},materials),/暂不支持维度/);
});

test('纠正重复衍生组和模型多加的锹、锄，保留用户明确要求的整套工具',()=>{
 const extra={...gem,base:'star_gem_block',actions:['block'],ingredients:['star_gem']};
 const full={...gem,actions:[...gem.actions,'hoe','shovel']};
 const a=compilePlan(initial(),'头盔、方块和镐',data(full,extra),materials);
 assert.equal(a.groups.length,1);
 assert.equal(a.draft.items.length,3);
 assert.equal(compilePlan(initial(),'全套工具',data(full),materials).draft.items.length,5);
});

test('仅发送精简上下文，拒绝旧目标和空输入，缺失模型不启动其他服务',async()=>{
 const engine={async infer(messages,schema){
    assert.ok(schema.properties.sets);
    assert.ok(!JSON.stringify(messages).includes('secret_marker'));
    return {value:data(gem),tokens:98};
 }};
 const spec=initial();
 spec.meta.description='secret_marker';
 const p=await modelPlan(engine,spec,'制作星辉晶',materials);
 assert.equal(p.tokens,98);
 await assert.rejects(modelPlan(engine,spec,' ',materials),/制作需求/);
 spec.target.loader='forge';
 await assert.rejects(modelPlan(engine,spec,'宝石',materials),/Fabric/);
 const missing=createLocalModel('nonexistent-model-dir');
 await assert.rejects(missing.infer([],{}),/缺少/);
});
test('新材料明确给定 ID 时，不给同名的旧材料重复添加装备',()=>{
 const s=initial();
 s.items.push({id:'star_prism',type:'item',name:gem.name});
 const old={...gem,base:'star_prism',ingredients:[],actions:['helmet','boots']};
 const p=compilePlan(s,'制作星辉晶，ID star_gem，镐、方块和头盔',data(gem,old),materials);
 assert.deepEqual(p.groups.map(g=>g.base),['star_gem']);
 assert.deepEqual(p.draft.items.map(i=>i.id),['star_prism','star_gem','star_gem_pickaxe','star_gem_helmet']);
 assert.throws(()=>compilePlan(s,'给另一种材料加靴子',data(old),materials),/明确/);
});
test('复用指定的原料时避免靴子被当成新材料',()=>{
 const s=initial();
 s.items.push({id:'star_prism',name:'星辉晶',type:'item'});
 const group={...gem,name:'星辉靴',base:'star_prism_boots',ingredients:[],actions:['boots']};
 const p=compilePlan(s,'复用工程中已有的星辉晶 star_prism，做一双靴子。',data(group),materials);
 assert.deepEqual(p.draft.items.map(i=>i.id),['star_prism','star_prism_boots']);
 assert.equal(p.draft.recipes[0].key.M,'star_prism');
 assert.throws(()=>compilePlan(initial(),'靴子',data(group),materials),/原料/);
});

test('单组明确指定新材料 ID 时，不接受同名旧材料或幻觉 ID',()=>{
  const s=initial();
  s.items.push({id:'star_prism',name:gem.name,type:'item'});
  const old={...gem,base:'star_prism',ingredients:[],actions:['helmet']};
  const wrong={...old,base:'made_up'};
  for(const output of [old,wrong]) assert.throws(
    ()=>compilePlan(s,'制作星辉晶（ID：star_gem），做一个头盔。',data(output),materials),
    /指定的材料 ID star_gem/);
  assert.deepEqual(s.items.map(i=>i.id),['star_prism']);
});

test('单组模型预览落实明确排除，计划及其摘要一致',()=>{
  const all={...gem,actions:['block','pickaxe','helmet','chestplate','leggings','boots']};
  const result=compilePlan(initial(),'只做头盔，不要其他盔甲，也不要方块。',data(all),materials);
  assert.deepEqual(result.draft.items.map(i=>i.id),['star_gem','star_gem_helmet']);
  assert.equal(result.draft.blocks.length,0);
  assert.ok(!result.groups[0].details.some(x=>x.includes('亮度')));
});

test('模型上下文不匹配 ID 子串，也不发送不适用的成品',async()=>{
  const engine={async infer(messages){
    const context=JSON.parse(messages[1].content).工程;
    assert.deepEqual(context.可复用材料,[['star_gem','星辉晶']]);
    return {value:data(gem),tokens:1};
  }};
  const spec=initial();
  spec.items.push({id:'star',name:'无关材料',type:'item'},
    {id:'star_gem',name:'星辉晶',type:'item'},
    {id:'old_helmet',name:'旧头盔',type:'armor'});
  // The spy checks context before the expected conflict on reusing a base
  // for which the model incorrectly supplied a new crafting recipe.
  await assert.rejects(modelPlan(engine,spec,'用 star_gem，不要旧头盔 old_helmet，做镐。',materials),/已有物品 star_gem/);
});
