import { breeds, isDragon } from "./dragon-kit.js";
import { dragonEntity, eggBlock, windChime } from "./dragon-entity.js";
import { dragonClient } from "./dragon-model.js";

function dragonRegistry(pkg, ns, dragons) {
  const fields = [], biomes = [];
  for (const d of dragons) {
    const b = breeds[d.element], field = d.id.toUpperCase();
    fields.push(`    public static final Item SCALE_${field} = registerItem("${d.id}_scale", Item::new);
    public static final EntityType<SkyDragon> TYPE_${field} = species("${d.id}",
        new SkyDragon.Traits(Items.${d.bondFood.toUpperCase()}, ${d.growthMinutes*1200}, ${d.flightSpeed}f, MobEffects.${b.effect}, ParticleTypes.${b.particle}, SCALE_${field}, ${isDragon(d) ? 1.21 : Math.max(2, d.height ?? 1.8)}f),
        ${d.maxHealth}, ${d.movementSpeed}, ${d.element === "ember"}, ${isDragon(d) ? "1.6f, 1.65f" : `${d.width ?? 0.8}f, ${d.height ?? 1.8}f`});
    public static final Block EGG_${field} = register("${d.id}_egg", props ->
        new BroodEgg(props.lightLevel(state -> 4 + state.getValue(BroodEgg.STAGE)*3), TYPE_${field}, Blocks.${b.base}, ${d.hatchSeconds}, ParticleTypes.${b.particle}));
    public static final Block ROOST_${field} = register("${d.id}_roost", props -> new Block(props.lightLevel(s -> 9)));`);
    if (d.nestChance) biomes.push(`        BiomeModifications.addFeature(BiomeSelectors.includeByKey(${b.biomes.map(v => "Biomes." + v).join(", ")}),
            GenerationStep.Decoration.VEGETAL_DECORATION, ResourceKey.create(Registries.PLACED_FEATURE, id("${d.id}_roost")));`);
  }
  return `package ${pkg}.registry;

import java.util.function.Function;
import ${pkg}.entity.SkyDragon;
import ${pkg}.block.BroodEgg;
import ${pkg}.item.WindChime;
import net.fabricmc.fabric.api.biome.v1.*;
import net.fabricmc.fabric.api.object.builder.v1.entity.FabricDefaultAttributeRegistry;
import net.minecraft.core.Registry;
import net.minecraft.core.particles.ParticleTypes;
import net.minecraft.core.registries.*;
import net.minecraft.resources.*;
import net.minecraft.world.effect.MobEffects;
import net.minecraft.world.entity.*;
import net.minecraft.world.entity.ai.attributes.Attributes;
import net.minecraft.world.entity.animal.Animal;
import net.minecraft.world.item.*;
import net.minecraft.world.level.biome.Biomes;
import net.minecraft.world.level.block.*;
import net.minecraft.world.level.block.state.BlockBehaviour;
import net.minecraft.world.level.levelgen.GenerationStep;
import net.minecraft.world.level.material.PushReaction;

public final class DragonRegistry {
    private DragonRegistry() {}
    private static Identifier id(String path) { return Identifier.fromNamespaceAndPath("${ns}",path); }

${fields.join("\n")}
    public static final Item SKY_CHIME = registerItem("sky_chime", p -> new WindChime(p.stacksTo(1)));
    private static Item registerItem(String name, Function<Item.Properties,Item> factory) {
        ResourceKey<Item> key = ResourceKey.create(Registries.ITEM,id(name));
        return Registry.register(BuiltInRegistries.ITEM,key,factory.apply(new Item.Properties().setId(key)));
    }

    private static EntityType<SkyDragon> species(String path, SkyDragon.Traits traits, double health, double speed, boolean heatproof, float width, float height) {
        ResourceKey<EntityType<?>> key = ResourceKey.create(Registries.ENTITY_TYPE, id(path));
        var builder = EntityType.Builder.<SkyDragon>of((type, level) -> new SkyDragon(type,level,traits),
                MobCategory.CREATURE).sized(width,height).clientTrackingRange(12);
        if (heatproof) builder.fireImmune();
        EntityType<SkyDragon> type = Registry.register(BuiltInRegistries.ENTITY_TYPE,key,builder.build(key));
        FabricDefaultAttributeRegistry.register(type, Animal.createAnimalAttributes()
            .add(Attributes.MAX_HEALTH,health).add(Attributes.MOVEMENT_SPEED,speed).add(Attributes.ATTACK_DAMAGE,6));
        return type;
    }
    private static Block register(String name, Function<BlockBehaviour.Properties,Block> factory) {
        ResourceKey<Block> key = ResourceKey.create(Registries.BLOCK,id(name));
        Block block = Registry.register(BuiltInRegistries.BLOCK,key,factory.apply(
            BlockBehaviour.Properties.of().setId(key).strength(0.8f).noOcclusion().pushReaction(PushReaction.BLOCK).sound(SoundType.WOOD)));
        ResourceKey<Item> item = ResourceKey.create(Registries.ITEM,id(name));
        Registry.register(BuiltInRegistries.ITEM,item,new BlockItem(block,new Item.Properties().setId(item).useBlockDescriptionPrefix()));
        return block;
    }
    public static void init() {
${biomes.join("\n")}
    }
}
`;
}

function tint(hex, light) {
  return "#" + hex.slice(1).match(/../g).map(v => {
    const base = parseInt(v,16);
    return Math.round(Math.max(0, Math.min(255, light > 0 ? base+(255-base)*light : base*(1+light)))).toString(16).padStart(2,"0");
  }).join("");
}
function texture(size, pixel) {
  return Array.from({ length:size*size }, (_,i) => pixel(i%size, Math.floor(i/size)));
}
function scales(d, x, y) {
  const b = breeds[d.element];
  const offset = (x + 3*(Math.floor(y/4)%2))%6;
  const edge = y%4 === (offset < 1 || offset > 4 ? 1 : 2);
  const noise = (x*7+y*11+x*y)%17 / 125;
  if (y>=96) return tint(b.accent,y%4 === 0 ? -0.36 : -0.14+noise);
  if (y>=88) return "#141323";
  if (y>=80) return tint(b.accent,0.3);
  if (y>=64) return tint(b.accent,edge ? -0.16 : noise);
  if (y>=40) return tint(d.color, (x+y*2)%12===0 ? 0.32 : (y-40)/35-0.44+noise);
  return tint(d.color,edge ? -0.32 : noise-0.12+(offset===2 && y%4===0 ? 0.25 : 0));
}
function eggPixel(d,x,y,sprite) {
  const dx=x-7.5, dy=y-8;
  const r = (dx/(5.7+dy*0.12))**2 + (dy/7.1)**2;
  if (sprite && r>1) return null;
  if (sprite && r>0.7) return tint(d.color,-0.56);
  if ((x+2*y)%9<2 || (y===7 && x>3 && x<12)) return breeds[d.element].accent;
  return tint(scales(d,x,y),sprite ? 0.38-(x+y)/37 : -0.05);
}
function cuboid(from,to,texture) {
  return {from,to,faces:Object.fromEntries(["up","down","east","west","north","south"].map(face=>[face,{texture}]))};
}
function shellModel(ns, id, roost) {
  const bottom = roost ? 2 : 0;
  const parts = [[4,0,4,12,2,12],[3,2,3,13,8,13],[4,8,4,12,11,12],[5,11,5,11,13,11],[6,13,6,10,14,10]];
  const elements = parts.map(([x,y,z,u,v,w]) => cuboid([x,y+bottom,z],[u,v+bottom,w],"#shell"));
  if (roost) {
    for (const [x,y,z,u,v,w] of [[0,0,0,16,2,16],[0,2,0,3,6,16],[13,2,0,16,6,16],[3,2,0,13,5,3],[3,2,13,13,5,16]])
      elements.push(cuboid([x,y,z],[u,v,w],"#twigs"));
  }
  return { parent:"minecraft:block/block", textures:{particle:"#shell",shell:ns+":block/"+id+"_egg",twigs:ns+":block/roost_twigs"}, elements };
}

export function emitDragons({ spec, dragons, ns, groupEntries, langDefault, registryLines, generatePixelTexture }) {
  const entries = [], pkg = spec.javaPackage;
  const put = (rel,content) => entries.push({rel:"src/main/"+rel,policy:"owned",owner:"content.dragons",content});
  const java = (file,source) => put("java/"+pkg.replaceAll(".","/")+"/"+file+".java",source);
  const asset = "resources/assets/"+ns+"/", data = "resources/data/"+ns+"/";
  const json = (file, value) => put(file+".json",JSON.stringify(value,null,2)+"\n");
  const png = (file,size,pixel) => put(asset+"textures/"+file+".png",generatePixelTexture(texture(size,pixel),size));
  java("registry/DragonRegistry",dragonRegistry(pkg,ns,dragons));
  java("entity/SkyDragon",dragonEntity(pkg));
  java("item/WindChime",windChime(pkg));
  java("block/BroodEgg",eggBlock(pkg));
  // Humanoids use ModEntitiesClient even when they share the tameable entity behaviour.
  java("client/SkyDragonClient",dragonClient(pkg,ns,dragons.filter(isDragon)));
  png("block/roost_twigs",16,(x,y)=>tint("#88502e",((x*3+y*13)%11)/22-(y%3===0 ? 0.5 : 0.24)));
  const collection = {};
  const sprite = (id, pixels) => {
    png("item/"+id,16,pixels);
    json(asset+"models/item/"+id,{parent:"minecraft:item/generated",textures:{layer0:ns+":item/"+id}});
    json(asset+"items/"+id,{model:{type:"minecraft:model",model:ns+":item/"+id}});
  };
  const bell = [
    "      dddd      ","     dg  gd     ","     dg  gd     ","    dggggggd    ",
    "   dyyggggggd   ","  dyygddddgggd  ","  dggd pp dggd  ","  dgd pwwp dgd  ",
    "  dgd  pp  dgd  "," dgggd pp dgggd ","dyyggggggggggggd","dddddddddddddddd",
    "      dggd      ","       dd       ","       pp       ","       w        "
  ];
  sprite("sky_chime",(x,y)=>({d:"#43293e",g:"#e58250",y:"#ffdc93",p:"#9376cf",w:"#ccffff"})[bell[y][x]] ?? null);
  langDefault["item."+ns+".sky_chime"] = "呼风铃";
  groupEntries.push("entries.accept(DragonRegistry.SKY_CHIME);");
  const scalesList = dragons.map(d => ns+":"+d.id+"_scale");
  json(data+"recipe/sky_chime",{type:"minecraft:crafting_shaped",pattern:[" S ","CAC"," C "],
    key:{S:scalesList,C:"minecraft:copper_ingot",A:"minecraft:amethyst_shard"},result:{id:ns+":sky_chime",count:1}});
  json(data+"advancement/recipes/sky_chime",{parent:"minecraft:recipes/root",
    criteria:{molt:{trigger:"minecraft:inventory_changed",conditions:{items:[{items:scalesList}]}}},
    rewards:{recipes:[ns+":sky_chime"]}});
  const firstEgg = ns+":"+dragons[0].id+"_egg";
  const first = { find:{trigger:"minecraft:inventory_changed",conditions:{items:[{items:dragons.map(d=>ns+":"+d.id+"_egg")}]}} };
  json(data+"advancement/sky/root",{ criteria:first, display:{
    title:"云脊初遇", description:dragons.every(isDragon) ? "找到或制作一枚龙蛋" : "找到或制作一枚孵化蛋", icon:{id:firstEgg},
    background:"minecraft:gui/advancements/backgrounds/husbandry",announce_to_chat:false
  }});
  for (const d of dragons) {
    const {id,name} = d, field = id.toUpperCase();
    const spawn = id+"_spawn_egg", egg = id+"_egg", roost = id+"_roost";
    groupEntries.push(`entries.accept(DragonRegistry.EGG_${field});`);
    if (isDragon(d)) {
      registryLines.push(`public static final Item ${field}_SPAWN_EGG = register("${spawn}", SpawnEggItem::new, new Item.Properties().spawnEgg(DragonRegistry.TYPE_${field}).setId(itemKey("${spawn}")));`);
      groupEntries.push(`entries.accept(ModItems.${field}_SPAWN_EGG);`);
    }
    groupEntries.push(`entries.accept(DragonRegistry.ROOST_${field});`);
    langDefault[`entity.${ns}.${id}`] = name;
    langDefault[`item.${ns}.${spawn}`] = name + " 生成蛋";
    langDefault[`block.${ns}.${egg}`] = name + "蛋";
    langDefault[`block.${ns}.${roost}`] = name + "巢";
    langDefault[`item.${ns}.${id}_scale`] = name + "鳞";
    groupEntries.push(`entries.accept(DragonRegistry.SCALE_${field});`);
    sprite(id+"_scale",(x,y)=>{
      const dx = Math.abs(x-7.5);
      if (y<2 || y>14 || dx>Math.min(y+1,14.8-y,5.6)) return null;
      if (dx>Math.min(y,13.7-y,4.6)) return tint(d.color,-0.55);
      if (y<4 || Math.abs(y+dx-10)<0.6) return breeds[d.element].accent;
      return tint(d.color, x<8 ? 0.25 : -0.1);
    });
    if (isDragon(d)) {
      png("entity/"+id,128,(x,y)=>scales(d,x,y));
      sprite(spawn,(x,y)=>eggPixel(d,x,y,true));
    }
    png("block/"+egg,16,(x,y)=>eggPixel(d,x,y,false));
    for (const item of [egg,roost]) {
      json(asset+"items/"+item,{model:{type:"minecraft:model",model:ns+":item/"+item}});
      const model = ns+":block/"+item;
      json(asset+"blockstates/"+item,{variants:{"":{model}}});
      json(asset+"models/block/"+item,shellModel(ns,id,item===roost));
      json(asset+"models/item/"+item,{parent:model});
      json(data+"loot_table/blocks/"+item,{type:"minecraft:block",pools:[{rolls:1,
        conditions:[{condition:"minecraft:survives_explosion"}],entries:[{type:"minecraft:item",name:ns+":"+egg}]}]});
    }
    if (d.nestChance) {
      json(data+"worldgen/configured_feature/"+roost,{type:"minecraft:simple_block",
        config:{to_place:{type:"minecraft:simple_state_provider",state:{Name:ns+":"+roost}}}});
      json(data+"worldgen/placed_feature/"+roost,{feature:ns+":"+roost,placement:[
        {type:"minecraft:rarity_filter",chance:d.nestChance},{type:"minecraft:in_square"},
        {type:"minecraft:heightmap",heightmap:"MOTION_BLOCKING_NO_LEAVES"},
        {type:"minecraft:block_predicate_filter",predicate:{type:"minecraft:all_of",predicates:[
          {type:"minecraft:matching_blocks",blocks:["minecraft:air","minecraft:snow","minecraft:short_grass"]},
          {type:"minecraft:solid",offset:[0,-1,0]}
        ]}},
        {type:"minecraft:biome"}
      ]});
    }
    const tame = {trigger:"minecraft:tame_animal",conditions:{entity:{type:ns+":"+id}}};
    collection[id] = tame;
    json(data+"advancement/sky/tame_"+id,{parent:ns+":sky/root", criteria:{tame}, rewards:{experience:20},
      display:{icon:{id:ns+":"+spawn},title:"结契 · "+name,description:"与"+name+"结为伙伴",frame:"goal"}});
  }
  if (dragons.length>1) json(data+"advancement/sky/flock",{parent:ns+":sky/root",criteria:collection,
    requirements:Object.keys(collection).map(k=>[k]),rewards:{experience:150},
    display:{icon:{id:"minecraft:feather"},title:"群翼共鸣",description:"与全部 "+dragons.length+(dragons.every(isDragon) ? " 种龙结契" : " 种元素生物结契"),frame:"challenge"}});
  return entries;
}
