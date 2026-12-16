// Shared finite set of choices for Java emission, validation and the editor.
export const gearKinds = {
  tool:{pickaxe:"镐", shovel:"锹", hoe:"锄"},
  armor:{helmet:"头盔", chestplate:"胸甲", leggings:"护腿", boots:"靴子"}
};
export const tiers = {wood:"木",stone:"石",leather:"皮革",copper:"铜",iron:"铁",gold:"金",diamond:"钻石",netherite:"下界合金"};
export const allowedTiers = type => Object.entries(tiers).filter(([id])=>type==="tool" ? id!=="leather" : !["stone","wood"].includes(id));
export const isGear = i => i?.type==="tool" || i?.type==="armor";
export const gearTag = {pickaxe:"pickaxes",shovel:"shovels",hoe:"hoes",helmet:"head_armor",chestplate:"chest_armor",leggings:"leg_armor",boots:"foot_armor"};
export const layerOf = i => i.equipment==="leggings" ? "humanoid_leggings" : "humanoid";
export function gearError(i,spec) {
  if ((spec.target?.mc??spec.mc)!=="1.21.11" || (spec.target?.loader??spec.loader??"fabric")!=="fabric")
    return "工具和盔甲需要 Fabric 1.21.11";
  if (typeof i.equipment!=="string" || !Object.hasOwn(gearKinds[i.type],i.equipment) || !allowedTiers(i.type).some(([id])=>id===i.tier))
    return "请选择有效的装备类别和材质";
  if (!/^#[0-9a-f]{6}$/i.test(i.color) || (i.maxStack??1)!==1) return "装备颜色需为六位色值，堆叠上限为 1";
  if (i.durability!=null && (!Number.isInteger(i.durability)||i.durability<0||i.durability>99999))
    return "耐久度需要 0–99999 的整数";
}
const shade=(color,light)=>"#"+color.slice(1).match(/../g).map(c=>{
  const n=parseInt(c,16);
  return Math.round(light<0?n*(1+light):n+(255-n)*light).toString(16).padStart(2,"0");
}).join("");
// Original 16px silhouettes. Render in the editor with the same pixels that go into the jar.
export function gearIcon(i) {
  const pixels=Array(256).fill(null);
  const color=/^#[0-9a-f]{6}$/i.test(i.color)?i.color:"#36ada1";
  const box=(x,y,w,h,fill=color)=>{
    for(let a=x;a<x+w;a++)for(let b=y;b<y+h;b++)pixels[b*16+a]=fill;
  };
  const trim="#ffda88";
  if(i.type==="tool") {
    for(let x=1;x<12;x++) box(x,14-x,2,2,"#945931");
    if(i.equipment==="shovel"){
      box(9,2,5,5); box(10,1,4,1); box(8,4,2,4); box(9,7,2,1,trim);
    } else {
      box(4,2,8,2); box(2,3,4,2); box(1,4,2,2);
      if(i.equipment==="pickaxe"){box(11,3,2,6);box(12,7,2,4);box(13,10,2,2);}
      else box(10,4,3,2);
      box(10,3,2,2,trim);
    }
  } else if(i.equipment==="helmet") {
    box(3,3,10,2);box(2,5,12,3);box(2,8,3,5);box(11,8,3,5);box(7,6,2,4,trim);
  } else if(i.equipment==="chestplate") {
    box(1,3,5,5);box(10,3,5,5);box(3,6,10,8);box(4,11,8,1,trim);box(7,7,2,2,trim);
  } else if(i.equipment==="leggings") {
    box(3,2,10,5);box(3,6,4,8);box(9,6,4,8);box(3,3,10,1,trim);
  } else {
    box(3,5,4,8);box(1,10,6,4);box(9,5,4,8);box(9,10,6,4);box(3,6,4,1,trim);box(9,6,4,1,trim);
  }
  return pixels.map((p,k)=>p ? shade(p,!pixels[k-16]?0.4:!pixels[k+16]?-0.38:(k%16<7?0.1:-0.12)) : null);
}
function armorSkin(i) {
  // 64x32 humanoid UV. Keep the visor, leg joints and unused limb areas clear.
  return Array.from({length:64*32},(_,k)=>{
    const x=k%64,y=k>>6;
    if(i.equipment==="helmet"){
      if(y>=16 || (x>=8&&x<16&&y>=11&&x!==11&&x!==12))return null;
    } else if(i.equipment==="boots"){
      if(y<26||x>=16)return null;
    } else if(i.equipment==="leggings"){
      if(y<16||x>=40||(x>=16&&y<28))return null;
    } else if(y<16||x<16||(x>=40&&y>25))return null;
    if(y===10||y===26||y===30) return (x%4===0)?"#fff0ac":"#cb9543";
    return shade(i.color, x%4===0 ? -0.32 : (x+y)%6===0 ? 0.26 : -0.06);
  });
}
export function gearResources(items,ns,encode) {
  const out=[], tags=new Map();
  const put=(file,content)=>out.push({rel:"src/main/resources/"+file,owner:"content.equipment",policy:"owned",content});
  const json=(file,obj)=>put(file+".json",JSON.stringify(obj,null,2)+"\n");
  for(const i of items.filter(isGear)){
    const tag=gearTag[i.equipment],value=ns+":"+i.id;
    if(!tags.has(tag))tags.set(tag,[]);
    tags.get(tag).push(value);
    if(i.type!=="armor")continue;
    const layer=layerOf(i);
    json(`assets/${ns}/equipment/${i.id}`,{layers:{[layer]:[{texture:value}]}});
    put(`assets/${ns}/textures/entity/equipment/${layer}/${i.id}.png`,encode(armorSkin(i),64,32));
  }
  for(const [tag,values] of tags)json("data/minecraft/tags/item/"+tag,{replace:false,values});
  return out;
}
export const armorHelper = ns=>`private static ArmorMaterial armor(String id, ArmorMaterial base) {
    return new ArmorMaterial(base.durability(), base.defense(), base.enchantmentValue(), base.equipSound(),
        base.toughness(), base.knockbackResistance(), base.repairIngredient(),
        ResourceKey.create(EquipmentAssets.ROOT_ID, Identifier.fromNamespaceAndPath("${ns}", id)));
}
`;
export function gearProperties(i) {
  const tier=i.tier.toUpperCase();
  const effect=i.type==="armor"
    ? `humanoidArmor(armor("${i.id}", ArmorMaterials.${tier}), ArmorType.${i.equipment.toUpperCase()})`
    : `${i.equipment}(ToolMaterial.${tier}, ${{pickaxe:"1f, -2.8f",shovel:"1.5f, -3f",hoe:"0f, -1f"}[i.equipment]})`;
  return `new Item.Properties().${effect}${i.durability ? ".durability("+i.durability+")" : ""}.setId(itemKey("${i.id}"))`;
}
