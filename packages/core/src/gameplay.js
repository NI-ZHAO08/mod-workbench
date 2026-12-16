// The editor and the generator share one interpretation of a recipe.
export const cookingTypes = {
  smelting: ["熔炉烧炼", 200],
  blasting: ["高炉冶炼", 100],
  smoking: ["烟熏炉烹饪", 100],
  campfire_cooking: ["营火烹饪", 600]
};
export const recipeTypes = { shaped: "有序合成", shapeless: "无序合成",
  ...Object.fromEntries(Object.entries(cookingTypes).map(([id, [name]]) => [id, name])) };
export const isCooking = type => Object.hasOwn(cookingTypes, type);
export const toolLevels = { any: "不限等级", stone: "石质及以上", iron: "铁质及以上", diamond: "钻石及以上" };
export const blockTool = block => block.tool ?? (block.requiresTool ? "pickaxe" : "none");
export const fullId = (ns, value) => {
  const id = String(value ?? "").trim();
  return id.includes(":") ? id : ns + ":" + id;
};
export function materials(recipe) {
  if (recipe.type !== "shaped") return Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  return (Array.isArray(recipe.pattern) ? recipe.pattern : []).flatMap(row =>
    [...String(row)].filter(ch => ch !== " ").map(ch => recipe.key?.[ch] ?? ""));
}

export function recipeData(r, ns, mc) {
  const [major, minor, patch = 0] = String(mc).split(".").map(Number);
  const modern = major > 1 || minor > 21 || (minor === 21 && patch >= 2);
  const ingredient = raw => {
    const id = fullId(ns, raw);
    return modern ? id : id.startsWith("#") ? { tag: id.slice(1) } : { item: id };
  };
  const result = { id: fullId(ns, r.result?.item), count: r.result?.count ?? 1 };
  if (isCooking(r.type)) return {
    type: "minecraft:" + r.type,
    category: r.type === "smoking" || r.type === "campfire_cooking" ? "food" : "misc",
    ingredient: ingredient(r.ingredients?.[0]), result,
    experience: r.experience ?? 0.35, cookingtime: r.cookingtime ?? cookingTypes[r.type][1]
  };
  if (r.type === "shaped") return {
    type: "minecraft:crafting_shaped", pattern: r.pattern,
    key: Object.fromEntries(Object.entries(r.key ?? {}).map(([ch, raw]) => [ch, ingredient(raw)])), result
  };
  return { type: "minecraft:crafting_shapeless", ingredients: materials(r).map(ingredient), result };
}

export function recipeAdvancement(r, ns) {
  const id = fullId(ns, r.id);
  const criteria = { has_the_recipe: { trigger: "minecraft:recipe_unlocked", conditions: { recipe: id } } };
  // One OR group. Picking up any ingredient is enough to show the recipe.
  for (const item of new Set(materials(r).map(raw => fullId(ns, raw)))) {
    criteria["has_material_" + Object.keys(criteria).length] = {
      trigger: "minecraft:inventory_changed", conditions: { items: [{ items: item }] }
    };
  }
  return { parent: "minecraft:recipes/root", criteria, requirements: [Object.keys(criteria)], rewards: { recipes: [id] } };
}

import { hasElementPowers, dragonError } from "./dragon-kit.js";
import {isGear,gearError} from "./equipment.js";
const localId = /^[a-z][a-z0-9_]{1,63}$/;
const resource = /^[a-z0-9_.-]+:[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*$/;
export function inspectGameplay(spec, vanilla = null, missingLocal = null) {
  const ns = spec.modId ?? spec.meta?.modId;
  const refs = new Map(), recipes = new Set(), routes = [], diagnostics = [];
  const add = (level, code, message, anchor, recipeIndex) =>
    diagnostics.push({ level, code, message, anchor, recipeIndex, rel: anchor?.id ?? "" });
  const idOf = raw => fullId(ns, raw);
  const checkRef = (raw, allowTag) => {
    const id = idOf(raw);
    const tag = allowTag && id.startsWith("#");
    if (!resource.test(tag ? id.slice(1) : id) || id === "minecraft:air") return "材料或产物 ID 无效 " + String(raw ?? "");
    if (!tag && id.startsWith(ns + ":") && !refs.has(id)) return "找不到 " + id + "，原版材料请写 minecraft: 前缀";
    if (vanilla && !tag && id.startsWith("minecraft:") && !vanilla.has(id)) return "当前游戏版本没有物品 " + id;
    return "";
  };
  for (const kind of ["item", "block", "mob"]) {
    for (const node of spec[kind + "s"] ?? []) {
      const key = idOf(node.id + (kind === "mob" ? "_spawn_egg" : ""));
      const anchor = { kind, id: node.id };
      if (!localId.test(node.id ?? "")) add("error", "INVALID_ID", "内容 ID 需要 2–64 个小写字母、数字或下划线，以字母开头", anchor);
      if (refs.has(key)) add("error", "ID_CONFLICT", "物品注册名重复 " + key, anchor);
      refs.set(key, { node, anchor });
      if (kind==="item" && isGear(node)) {
        const message = gearError(node,spec);
        if (message) add("error","EQUIPMENT",message,anchor);
      }
      if (kind === "mob" && hasElementPowers(node)) {
        const reason = dragonError(node, spec);
        if (reason) add("error", "DRAGON_SETTINGS", reason, anchor);
        for (const suffix of ["_egg", "_roost", "_scale"]) {
          const id = idOf(node.id + suffix);
          if (refs.has(id)) add("error", "ID_CONFLICT", "龙蛋或龙巢注册名重复 " + id, anchor);
          refs.set(id, { node, anchor });
        }
        if (node.nestChance) routes.push({ inputs: [], output: idOf(node.id + "_egg") });
      }
      if (!String(node.name ?? "").trim()) add("warn", "EMPTY_NAME", node.id + " 还没有游戏内名称", anchor);
      if (kind !== "block") continue;
      const tool = blockTool(node);
      if (!["none", "axe", "pickaxe", "shovel", "hoe"].includes(tool) ||
          (node.requiresTool && (tool === "none" || !Object.hasOwn(toolLevels, node.toolLevel ?? "any"))))
        add("error", "BLOCK_TOOL", "请选择有效的采掘工具和等级", anchor);
      if (!Number.isFinite(node.hardness ?? 3) || (node.hardness ?? 3) < 0 ||
          !Number.isInteger(node.light ?? 0) || node.light < 0 || node.light > 15)
        add("error", "BLOCK_PROPERTIES", "硬度不能为负数，亮度须为 0–15 的整数", anchor);
    }
  }
  const dragons = (spec.mobs ?? []).filter(hasElementPowers);
  if (dragons.length) {
    const anchor = { kind:"mob", id:dragons[0].id };
    if (refs.has(idOf("sky_chime"))) add("error","ID_CONFLICT","sky_chime 已用于呼风铃，请更改重名的物品或方块",anchor);
    refs.set(idOf("sky_chime"),{node:dragons[0],anchor});
    recipes.add("sky_chime");
    for (const d of dragons) {
      routes.push({inputs:[idOf(d.id+"_egg")],output:idOf(d.id+"_scale")});
      routes.push({inputs:[idOf(d.id+"_scale")],output:idOf("sky_chime")});
    }
  }
  for (const block of spec.blocks ?? []) {
    if (!block.dropItem) continue;
    const problem = checkRef(block.dropItem, false);
    if (problem) add("error", "BLOCK_DROP", block.id + " 的掉落物有误，" + problem, { kind: "block", id: block.id });
    else routes.push({ inputs: [idOf(block.id)], output: idOf(block.dropItem) });
  }
  for (const [index, r] of (spec.recipes ?? []).entries()) {
    const output = idOf(r.result?.item);
    const owner = refs.get(output);
    const anchor = owner?.anchor ?? { kind: "recipe", id: r.id };
    const issue = (code, msg, level = "error") => add(level, code, "配方 " + r.id + " · " + msg, anchor, index);
    if (!localId.test(r.id ?? "")) issue("INVALID_ID", "请填写 2–64 位的小写配方 ID");
    if (recipes.has(r.id)) issue("ID_CONFLICT", "配方 ID 已重复，请改名");
    recipes.add(r.id);
    if (!Object.hasOwn(recipeTypes, r.type)) issue("RECIPE_SCHEMA", "无法识别配方类型");
    const input = materials(r);
    if (r.type === "shaped") {
      const rows = Array.isArray(r.pattern) ? r.pattern : [];
      if (!input.length || rows.length > 3 || rows.some(s => typeof s !== "string" || s.length !== rows[0].length || s.length > 3))
        issue("RECIPE_SCHEMA", "图案需有材料，各行等宽且不超过 3×3，空格代表空位");
      const used = new Set(rows.join("").split("").filter(ch => ch !== " "));
      for (const ch of used) if (!r.key?.[ch]) issue("RECIPE_PATTERN_KEY", "请给 " + ch + " 选择材料");
      for (const ch of Object.keys(r.key ?? {})) if (!used.has(ch)) issue("RECIPE_PATTERN_KEY", "图案未使用字符 " + ch);
    } else if (isCooking(r.type)) {
      const ticks = r.cookingtime ?? cookingTypes[r.type][1], xp = r.experience ?? 0.35;
      if (input.length !== 1 || !Number.isInteger(ticks) || ticks < 1 || ticks > 2147483647 || !Number.isFinite(xp) || xp < 0)
        issue("RECIPE_SCHEMA", "请选 1 个原料，时间填正整数，经验不能为负数");
    } else if (input.length < 1 || input.length > 9) issue("RECIPE_SCHEMA", "无序合成需要 1–9 份材料");
    for (const raw of new Set(input)) {
      if (!raw && r.type === "shaped") continue;
      const error = checkRef(raw, true);
      if (error) {
        issue("UNKNOWN_ITEM_REF", error);
        if (!refs.has(idOf(raw))) missingLocal?.add(raw);
      }
    }
    const invalid = checkRef(r.result?.item, false);
    if (invalid) issue("RECIPE_RESULT_UNKNOWN", invalid);
    const count = r.result?.count ?? 1;
    const limit = isCooking(r.type) || isGear(owner?.node) || owner?.node.type === "weapon" ? 1 : owner?.node.maxStack ?? 64;
    if (!Number.isInteger(count) || count < 1 || count > Math.min(64, limit))
      issue("RECIPE_COUNT_INVALID", "产出数量应在 1–" + limit + " 之间");
    const inputs = input.map(idOf);
    if (inputs.includes(output)) issue("RECIPE_SELF_LOOP", "产物也是原料，请检查是否会循环复制或白白消耗物品", "warn");
    if (input.length && input.length <= 9 && input.every(Boolean)) routes.push({ inputs, output });
  }
  // Reachability is a hint, not a guarantee: external loot, trades and worldgen are not visible here.
  const reachable = new Set();
  let changed;
  do {
    changed = false;
    for (const { inputs, output } of routes) {
      if (!reachable.has(output) && inputs.every(id => !id.startsWith(ns + ":") || reachable.has(id))) {
        reachable.add(output);
        changed = true;
      }
    }
  } while (changed);
  for (const [id, { node, anchor }] of refs) {
    if (hasElementPowers(node) && id === idOf(node.id + "_egg") && !reachable.has(id))
      add("warn", "DRAGON_PATH", node.name + " 已关闭野外龙巢，建议为龙蛋添加配方", anchor);
    if (anchor.kind !== "mob" && !reachable.has(id))
      add("warn", "SURVIVAL_PATH", (node.name || node.id) + " 缺少可追溯的生存获取途径。可添加原版材料配方，已有自定义掉落或交易时可忽略。", anchor);
  }
  return diagnostics;
}
// Propose only reversible draft changes. Missing ingredients and unknown IDs need user input.
export function recipeRepairs(spec, vanilla) {
  const changes=[];
  const recipes=structuredClone(spec.recipes ?? []);
  const unknown=new Set();
  inspectGameplay(spec,vanilla,unknown);
  for(const r of recipes) {
    function qualify(value) {
      if (!unknown.has(value) || typeof value!=='string' || !/^[a-z0-9_]+$/.test(value) ||
          value==='air' || !vanilla?.has('minecraft:'+value)) return value;
      changes.push(r.id+' · '+value+' → minecraft:'+value);
      return 'minecraft:'+value;
    }
    if(r.type==='shaped' && Array.isArray(r.pattern) && r.pattern.length && r.pattern.every(v=>typeof v==='string') &&
       r.pattern.join('').trim() && r.key && typeof r.key==='object' && !Array.isArray(r.key)){
      const used=new Set(r.pattern.join('').replaceAll(' ',''));
      for(const key of Object.keys(r.key)) {
        if(used.has(key)) r.key[key]=qualify(r.key[key]);
        else { delete r.key[key]; changes.push(r.id+' · 移除图案未使用的材料键 '+key); }
      }
    } else if((isCooking(r.type)||r.type==='shapeless') && Array.isArray(r.ingredients)) {
      r.ingredients=r.ingredients.map(qualify);
    }
  }
  return {recipes,changes:[...new Set(changes)]};
}
