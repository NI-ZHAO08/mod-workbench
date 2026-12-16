// A complete, editable survival path. IDs are local so changing modId is safe.
const palette = {
  ".": null, x: "#102233", k: "#203958", b: "#285879", t: "#258f9e",
  g: "#47c9bb", c: "#9ff5d7", w: "#f2fff1", o: "#9a4d32", a: "#df8744",
  y: "#ffcf67", l: "#fff2b2"
};
function sprite(rows) {
  return Array.from({ length: 256 }, (_, i) => palette[rows[i >> 4]?.[i & 15]] ?? null);
}
function lantern() {
  return Array.from({ length: 256 }, (_, i) => {
    const x = Math.min(i % 16, 15 - (i % 16)), y = Math.min(i >> 4, 15 - (i >> 4));
    const edge = Math.min(x, y);
    if (edge === 0) return palette.x;
    if (edge === 1) return palette[x === y ? "l" : x + y === 3 ? "a" : "o"];
    if (edge === 2) return palette[x === y ? "y" : "k"];
    if (x === y && x < 5) return palette[x === 3 ? "a" : "y"];
    if (x + y >= 13 || edge === 7) return palette.w;
    if (x === 7 || y === 7) return palette[x + y >= 11 ? "l" : "y"];
    return palette[x + y > 10 ? "c" : x + y > 8 ? "g" : "t"];
  });
}
export function starlightKit() {
  const item = (id, name, color, pixels) => ({ id, name, kind: "item", type: "item", maxStack: 64, color, texturePixels: pixels });
  return {
    items: [
      item("star_dust", "微光砂", "#df8744", sprite([
        "", "..........l", ".........lyl", ".....y....y", ".............y", ".......xx", "....x.xlyx",
        "...xyxlgcox.x", "..xllacyyayxyx", "..xygtyolylccx", ".xaylyacgoygayx",
        ".xycaoyyayoaox", "..xxoaaoooxxx", "....xxxxxx"
      ])),
      { ...item("star_prism", "星辉晶", "#47c9bb", sprite([
        ".......xx", "......xcwx...l", ".....xcwgx..lyl", "....xcwwgtx..y",
        "....xwcggtx", "...xcwcggtbx", "...xccggttbx", "..xwcggtttbkx",
        "..xcggggttbkx", "..xgccccggttx", "...xgttgtbbx", "...xtbtgtbkx",
        "....xbbgbkx", ".....xbtbx", "......xkx", ".......x"
      ])), rarity: "uncommon" }
    ],
    blocks: [{ kind: "block", id: "star_lamp", name: "星辉灯", color: "#47c9bb", model: "cube_all",
      hardness: 1.5, tool: "pickaxe", requiresTool: true, toolLevel: "stone", light: 15, texturePixels: lantern() }],
    recipes: [
      { id: "star_dust", type: "shapeless", ingredients: ["minecraft:amethyst_shard", "minecraft:glowstone_dust", "minecraft:sand"], result: { item: "star_dust", count: 3 } },
      { id: "star_prism", type: "smelting", ingredients: ["star_dust"], experience: 0.35, cookingtime: 200, result: { item: "star_prism", count: 1 } },
      { id: "star_lamp", type: "shaped", pattern: ["SSS", "SSS", "SSS"], key: { S: "star_prism" }, result: { item: "star_lamp", count: 1 } },
      { id: "star_prism_from_lamp", type: "shapeless", ingredients: ["star_lamp"], result: { item: "star_prism", count: 9 } }
    ].map(r => ({ ...r, kind: "recipe" }))
  };
}

export function addStarlightKit(spec) {
  const kit = starlightKit();
  const taken = new Set([...spec.items, ...spec.blocks, ...(spec.mobs ?? []).map(m => ({ id: m.id + "_spawn_egg" }))].map(o => o.id));
  const ids = new Set((spec.recipes ?? []).map(r => r.id));
  if ([...kit.items, ...kit.blocks].some(o => taken.has(o.id)) || kit.recipes.some(r => ids.has(r.id))) return false;
  spec.items.push(...kit.items);
  spec.blocks.push(...kit.blocks);
  (spec.recipes ??= []).push(...kit.recipes);
  const en = ((spec.lang ??= {}).en_us ??= {});
  const ns = spec.meta.modId;
  en["item." + ns + ".star_dust"] ??= "Glimmer Sand";
  en["item." + ns + ".star_prism"] ??= "Starlight Prism";
  en["block." + ns + ".star_lamp"] ??= "Starlight Lamp";
  return true;
}
