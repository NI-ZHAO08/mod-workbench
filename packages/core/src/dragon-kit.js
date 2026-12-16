// A single dragon model uses these element settings in the editor and Fabric generator.
export const defaultDragonElement = "ember";
export const breeds = {
  ember: {
    title: "焰", color: "#cb5632", accent: "#ffe07e",
    home: "沙漠、恶地", biomes: ["DESERT", "BADLANDS", "WOODED_BADLANDS"], base: "MAGMA_BLOCK", baseName: "岩浆块",
    power: "抗火", effect: "FIRE_RESISTANCE", particle: "FLAME", food: "cooked_beef", crystal: "blaze_powder", hp: 52, flight: 0.15
  },
  frost: {
    title: "霜", color: "#418eae", accent: "#c2ffff",
    home: "积雪平原、雪林、冰刺之地", biomes: ["SNOWY_PLAINS", "GROVE", "ICE_SPIKES"], base: "PACKED_ICE", baseName: "浮冰",
    power: "水下呼吸", effect: "WATER_BREATHING", particle: "SNOWFLAKE", food: "salmon", crystal: "snowball", hp: 60, flight: 0.14
  },
  storm: {
    title: "雷", color: "#8061b8", accent: "#fff294",
    home: "风袭丘陵、裸岩山峰、草甸", biomes: ["WINDSWEPT_HILLS", "STONY_PEAKS", "MEADOW"], base: "COPPER_BLOCK", baseName: "铜块",
    power: "夜视", effect: "NIGHT_VISION", particle: "ELECTRIC_SPARK", food: "rabbit", crystal: "amethyst_shard", hp: 44, flight: 0.19
  }
};
export const offerings = {
  cooked_beef: "牛排", salmon: "生鲑鱼", rabbit: "生兔肉", cod: "生鳕鱼",
  cooked_chicken: "熟鸡肉", golden_carrot: "金胡萝卜", sweet_berries: "甜浆果"
};
export const isDragon = mob => mob?.model === "sky_dragon";
// Older projects attach the behaviour to the dragon model. Humanoids opt in independently.
export const hasElementPowers = mob => isDragon(mob) || mob?.elemental === true;
export const supportsElements = target => target?.mc === "1.21.11" && target.loader === "fabric";
export function mobOutputs(mob, id = mob.id) {
  const suffixes = hasElementPowers(mob) ? ["_egg", "_roost", "_spawn_egg", "_scale"] : ["_spawn_egg"];
  return suffixes.map(suffix => id + suffix);
}
export const dragonStats = {
  maxHealth: [1,1024,0], movementSpeed: [0.01,2,2], growthMinutes: [1,180,0],
  hatchSeconds: [4,3600,0], nestChance: [0,1024,0], flightSpeed: [0.05,0.35,2]
};
export function dragonError(d, spec) {
  if ((spec.target?.mc ?? spec.mc) !== "1.21.11" || (spec.target?.loader ?? spec.loader ?? "fabric") !== "fabric")
    return "元素能力需要 Fabric 1.21.11，请先切换构建目标";
  if (!Object.hasOwn(breeds, d.element) || !Object.hasOwn(offerings, d.bondFood) || !/^#[0-9a-f]{6}$/i.test(d.color))
    return "请选择有效的元素、食物和主色";
  for (const [key, [lo,hi,precision]] of Object.entries(dragonStats)) {
    if (!Number.isFinite(d[key]) || (!precision && !Number.isInteger(d[key])) || d[key]<lo || d[key]>hi)
      return "请检查生物参数 " + key + "（" + lo + "–" + hi + "）";
  }
  if (!isDragon(d) && [d.width ?? 0.8,d.height ?? 1.8].some(n => !Number.isFinite(n) || n < 0.1 || n > 16))
    return "碰撞箱尺寸应在 0.1 到 16 之间";
}
function eggRecipe(id, b) {
  return {id: id.slice(0,60) + "_egg", type:"shaped", pattern:["ACA","DED","ACA"],
    key:{A:"minecraft:gold_ingot",C:"minecraft:"+b.crystal,D:"minecraft:diamond",E:"minecraft:egg"},
    result:{item:id+"_egg", count:1}, unlock:true};
}
export function elementConflict(spec, mob) {
  if (!supportsElements(spec.target)) return "元素能力需要 Fabric 1.21.11，请先切换构建目标。";
  const reserved = new Set(["sky_chime"]);
  if (mob) for (const id of mobOutputs({...mob, elemental:true})) reserved.add(id);
  const taken = [...(spec.items ?? []), ...(spec.blocks ?? [])].map(n=>n.id);
  for (const other of spec.mobs ?? []) if (other !== mob) taken.push(...mobOutputs(other));
  if (spec.recipes?.some(r=>r.id === "sky_chime")) taken.push("sky_chime");
  const hit = taken.find(id=>reserved.has(id));
  return hit ? "工程中已有同名内容 " + hit + "，请先更改冲突的 ID。" : "";
}
// Keep the original spawn egg and its recipes when a humanoid gains an element.
// A disabled hatch recipe lives on the mob, outside the list emitted to the datapack.
export function setMobElement(spec, mob, element) {
  const recipes = spec.recipes ??= [];
  const ns = spec.meta.modId;
  const output = mob.id + "_egg";
  const isEgg = r => [output, ns + ":" + output].includes(r.result?.item);
  if (element === "plain") {
    if (isDragon(mob)) return "龙型生物需要选择一种元素属性。";
    if (!hasElementPowers(mob)) return "";
    mob.storedEggRecipes = recipes.filter(isEgg);
    spec.recipes = recipes.filter(r => !isEgg(r));
    mob.elemental = false;
    return "";
  }
  if (!Object.hasOwn(breeds, element)) return "请选择有效的生物能力。";
  const reason = elementConflict(spec, mob);
  if (reason) return reason;
  const b = breeds[element];
  const previous = breeds[mob.element];
  if (isDragon(mob) && previous && mob.element !== element) {
    // Only follow defaults that still match the old element. Never change registry IDs or names.
    for (const [key, source] of [["color","color"], ["bondFood","food"], ["maxHealth","hp"], ["flightSpeed","flight"]]) {
      if (mob[key] === previous[source]) mob[key] = b[source];
    }
    const original = eggRecipe(mob.id, previous);
    const recipe = recipes.find(r => isEgg(r) && r.id === original.id);
    if (recipe?.type === original.type && recipe.result.count === 1 &&
        JSON.stringify(recipe.pattern) === JSON.stringify(original.pattern) &&
        Object.keys(recipe.key ?? {}).length === Object.keys(original.key).length &&
        Object.entries(original.key).every(([letter, item]) => recipe.key[letter] === item)) {
      recipe.key.C = "minecraft:" + b.crystal;
    }
  }
  if (!hasElementPowers(mob)) {
    const restore = mob.storedEggRecipes ?? [eggRecipe(mob.id,b)];
    const used = new Set(recipes.map(r=>r.id));
    for (const r of restore) {
      const stem = r.id.slice(0,55);
      for (let n=2; used.has(r.id); n++) r.id = stem + "_" + n;
      used.add(r.id);
      r.result.item = output;
      recipes.push(r);
    }
    delete mob.storedEggRecipes;
    mob.elemental = true;
    mob.color ??= b.color;
    mob.bondFood ??= b.food;
    mob.nestChance ??= 14;
    mob.growthMinutes ??= 12;
    mob.hatchSeconds ??= 60;
    mob.flightSpeed ??= b.flight;
    mob.maxHealth ??= 20;
    mob.movementSpeed ??= 0.25;
  }
  mob.element = element;
  return "";
}
// Reserve the dragon, its generated resources and its hatch recipe as one unit.
export function addDragonKit(spec, element = defaultDragonElement) {
  if (!Object.hasOwn(breeds, element)) return [];
  const b = breeds[element];
  const ns = spec.meta.modId;
  const english = ((spec.lang ??= {}).en_us ??= {});
  const mobs = spec.mobs ??= [], recipes = spec.recipes ??= [];
  const used = new Set([...(spec.items ?? []), ...(spec.blocks ?? []), ...mobs, ...recipes].map(n => n.id));
  for (const m of mobs) for (const id of mobOutputs(m)) used.add(id);
  const model = "sky_dragon";
  let n = 1, id = "dragon_1";
  while ([id,...mobOutputs({model,id})].some(key => used.has(key))) id = "dragon_" + ++n;
  const suffix = n === 1 ? "" : " " + n;
  const mob = { kind:"mob", model, id, name:"龙型生物" + suffix, color:b.color,
    element, bondFood:b.food, nestChance:14, growthMinutes:12, hatchSeconds:60,
    maxHealth:b.hp, movementSpeed:0.27, flightSpeed:b.flight, width:1.6, height:1.65 };
  mobs.push(mob);
  english["entity."+ns+"."+id] = "Dragon" + suffix;
  english["item."+ns+"."+id+"_spawn_egg"] = "Dragon" + suffix + " Spawn Egg";
  recipes.push(eggRecipe(id, b));
  return [mob];
}
export function dragonGuide(d) {
  const b = breeds[d.element];
  if (!b) return "";
  return `${d.name} · ${d.nestChance ? b.home + "可找到龙巢，采集获得龙蛋。" : "野外龙巢已关闭。"}将蛋放在${b.baseName}上，留出上方空间，约 ${d.hatchSeconds} 秒孵化。喂${offerings[d.bondFood]}结契，约 ${d.growthMinutes} 分钟成年。骑乘时获得${b.power}。`;
}
