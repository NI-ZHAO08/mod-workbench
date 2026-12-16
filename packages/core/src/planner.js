import {inspectGameplay} from './gameplay.js';

const patterns = {
  pickaxe:['MMM',' S ',' S '], shovel:['M','S','S'], hoe:['MM',' S',' S'],
  helmet:['MMM','M M'], chestplate:['M M','MMM','MMM'], leggings:['MMM','M M','M M'], boots:['M M','M M']
};
const labels = {pickaxe:'镐', shovel:'锹', hoe:'锄', helmet:'头盔',chestplate:'胸甲',leggings:'护腿',boots:'靴子'};
const item = (id,name,color,type='item') => ({kind:'item',id,name,color,type,maxStack:type==='item'?64:1,rarity:'common',shape:'gem'});
function gear(ctx,kind) {
  const id = ctx.base+'_'+kind;
  const tool = ['pickaxe','shovel','hoe'].includes(kind);
  const gear = {...item(id,ctx.name+labels[kind],ctx.color,tool?'tool':'armor'),equipment:kind,tier:ctx.tier,...(ctx.durability?{durability:ctx.durability}:{})};
  ctx.add('items',gear);
  ctx.recipe(id,patterns[kind],{M:ctx.base,...(tool ? {S:'minecraft:stick'} : {})});
}
export const skills = [
  {id:'material',title:'基础物品和原料配方',match:/材料|物品|晶体|宝石|锭|material|item/i,
    run(c){
      if(c.existing) return;
      c.add('items',item(c.base,c.name,c.color));
      if(c.ingredients.length) c.add('recipes',{kind:'recipe',id:c.base,type:'shapeless',ingredients:c.ingredients,result:{item:c.base,count:1}});
      else c.recipe(c.base,['AG','GA'],{A:'minecraft:amethyst_shard',G:'minecraft:gold_ingot'});
    }},
  {id:'block',title:'储存方块与拆解配方',match:/方块|储存|压缩|block/i,
    run(c){
      const id=c.base+'_block';
      c.add('blocks',{kind:'block',id,name:c.name+'块',model:'cube_all',color:c.color,tool:'pickaxe',hardness:3,light:c.light});
      c.recipe(id,['MMM','MMM','MMM'],{M:c.base});
      c.add('recipes',{kind:'recipe',id:c.base+'_unpack',type:'shapeless',ingredients:[id],result:{item:c.base,count:9}});
    }},
  {id:'food',title:'食物与合成配方',match:/食物|食品|料理|饼干|food/i,
    run(c){const id=c.base+'_cookie'; c.add('items',{...item(id,c.name+'饼干',c.color,'food'),nutrition:c.nutrition,saturation:0.6,maxStack:64});
      c.recipe(id,['WMW'],{W:'minecraft:wheat',M:c.base},4);}},
  ...Object.entries(labels).map(([id,label])=>({
    id,title:label+'及合成配方',
    match:new RegExp(({pickaxe:'工具|镐',shovel:'工具|锹|铲',hoe:'工具|锄',helmet:'盔甲|护甲|头盔',chestplate:'盔甲|护甲|胸甲',leggings:'盔甲|护甲|护腿',boots:'盔甲|护甲|靴'})[id]+'|'+id,'i'),
    run:c=>gear(c,id)
  }))
];
const clauseParts=prompt=>prompt.split(/[，,。；;！？!?\r\n]/).map(x=>x.trim()).filter(Boolean);
const negative=/(?:不需要|不想要|不要|不做|不生成|不添加|无需|别做|别加|不含|排除|\bdo not(?: make| add| generate)?|\bdon't(?: make| add| generate)?|\bno\b)\s*/i;
// Support a small set of explicit restrictions on known skill names,
// not arbitrary natural language. Never execute a denied skill.
export function respectSkillLimits(prompt,candidates){
  const allowed=new Set(), named=new Set(), denied=new Set(), deniedOthers=new Set();
  for(const clause of clauseParts(prompt)){
    const match=negative.exec(clause);
    const head=match ? clause.slice(0,match.index) : clause;
    const only=/(?:只做|只要|仅制作|仅生成|仅做|\bonly(?: make| add| generate)?)\s*/i.exec(head);
    for(const skill of skills) if(skill.match.test(head)) named.add(skill.id);
    if(only){
      const part=head.slice(only.index+only[0].length);
      for(const skill of skills) if(skill.match.test(part)) allowed.add(skill.id);
    }
    if(match){
      const part=clause.slice(match.index+match[0].length);
      const bucket=/^(?:其[他余]|剩[余下]|other\b)/i.test(part) ? deniedOthers : denied;
      for(const skill of skills) if(skill.match.test(part)) bucket.add(skill.id);
    }
  }
  return candidates.filter(id=>!denied.has(id) && (!deniedOthers.has(id)||named.has(id)) && (!allowed.size||allowed.has(id)));
}
const positiveClauses=prompt=>clauseParts(prompt).map(clause=>clause.split(negative)[0]).join('，');
const ruleSkills=prompt=>skills.filter(s=>s.match.test(positiveClauses(prompt))).map(s=>s.id);

export function projectContext(spec) {
  return {target:spec.target.mc,loader:spec.target.loader,modId:spec.meta.modId,
    items:spec.items.slice(0,60).map(i=>i.id),blocks:spec.blocks.slice(0,40).map(i=>i.id),
    mobCount:spec.mobs?.length??0,recipeCount:spec.recipes.length};
}
export function planContent(spec,{prompt,base,name,color='#43b3b1',actions,tier='diamond',durability=0,light,nutrition=5,ingredients=[],applySkillLimits=true}) {
  prompt=String(prompt??'').trim();
  if(!prompt || prompt.length>1000 || !/^[a-z][a-z0-9_]{1,39}$/.test(base) || !name?.trim() || !/^#[0-9a-f]{6}$/i.test(color))
    throw Error('请填写需求、材料名称、颜色和 2–40 位小写 ID');
  if(spec.target.loader!=='fabric'||spec.target.mc!=='1.21.11') throw Error('请先选择 Fabric 1.21.11');
  const candidates=actions ?? ruleSkills(prompt);
  const selected=new Set(applySkillLimits ? respectSkillLimits(prompt,candidates) : candidates);
  if(!selected.size || [...selected].some(id=>!skills.some(s=>s.id===id))) throw Error('未识别需求，请指定材料、方块、食物、镐、锹、锄或盔甲');
  selected.add('material');
  const draft=structuredClone(spec), changes=[], steps=[];
  const existing=spec.items.find(i=>i.id===base);
  if(existing && (existing.maxStack??64)<9 && selected.has('block')) throw Error('原料堆叠上限不足 9，不能生成压缩方块');
  const ctx={base,name:name.trim(),color,prompt,existing,tier,durability,ingredients,nutrition,
    light:light??(/发光|照明/.test(positiveClauses(prompt))?12:0),
    add(bucket,value){
      if(draft[bucket].some(n=>n.id===value.id)) throw Error('ID 已存在，未改写 '+value.id);
      draft[bucket].push(value);
      changes.push({bucket,id:value.id,name:value.name||value.id});
    },
    recipe(id,pattern,key,count=1){this.add('recipes',{kind:'recipe',id,type:'shaped',pattern,key,result:{item:id,count}});}
  };
  for(const skill of skills) if(selected.has(skill.id)) {
    skill.run(ctx);
    steps.push(skill.id==='material'&&existing?'复用已有原料 '+base:skill.title);
  }
  if(!changes.length) throw Error('已有该材料，请选择需要添加的内容');
  const issues=inspectGameplay(draft);
  const problem=issues.find(d=>d.level==='error');
  if(problem) throw Error(problem.message);
  return {draft,changes,steps,issues};
}
