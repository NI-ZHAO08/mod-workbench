// data.js —— 由 0.1.0 发行包 renderer bundle 反编译恢复（apps/web/js 原样拆分）。
// apps/web/js/data.js
var project = {
  modId: "mymod",
  name: "\u6211\u7684\u6A21\u7EC4",
  version: "0.1.0",
  javaPackage: "com.example.mymod",
  lang: "zh_cn"
};
var targets = [
  {
    id: "fabric-1.21.11",
    mc: "1.21.11",
    loader: "fabric",
    level: "supported",
    combo: { java: 21, plugin: "fabric-loom 1.19.7", gradle: "9.9.3", loaderVersion: "0.20.1", mappings: "official" },
    note: "\u5B9E\u6D4B\u6784\u5EFA\u901A\u8FC7\uFF0C\u4EA7\u51FA ruby_kit.jar"
  },
  {
    id: "fabric-26.3",
    mc: "26.3",
    loader: "fabric",
    level: "broken",
    combo: { java: 25, plugin: "fabric-loom 1.19.7", gradle: "9.9.3", loaderVersion: "0.20.1", mappings: "official" },
    note: "Loom \u627E\u4E0D\u5230 26.3 \u7684\u5B98\u65B9\u6620\u5C04\uFF0C\u6784\u5EFA\u5361\u5728\u914D\u7F6E\u9636\u6BB5"
  },
  {
    id: "fabric-26.2",
    mc: "26.2",
    loader: "fabric",
    level: "broken",
    combo: { java: 25, plugin: "fabric-loom 1.19.7", gradle: "9.9.3", loaderVersion: "0.20.1", mappings: "official" },
    note: "\u540C 26.3\uFF0C\u5B98\u65B9\u6620\u5C04\u7F3A\u5931\uFF0C\u6784\u5EFA\u5361\u5728\u914D\u7F6E\u9636\u6BB5"
  },
  {
    id: "fabric-26.4",
    mc: "26.4",
    loader: "fabric",
    level: "broken",
    combo: { java: 25, plugin: "fabric-loom 1.19.7", gradle: "9.9.3", loaderVersion: "0.20.1", mappings: "official" },
    note: "2026-12-09 \u5192\u70DF\u5931\u8D25\uFF0C\u7B49 Loom \u8DDF\u8FDB"
  },
  {
    id: "neoforge-26.3",
    mc: "26.3",
    loader: "neoforge",
    level: "experimental",
    combo: { java: 25, plugin: "ModDevGradle 2.0.148", gradle: "8.14", loaderVersion: "26.3.0.119", mappings: "official" },
    note: "\u6A21\u677F\u5C31\u7EEA\uFF0C\u672A\u8DD1\u5192\u70DF"
  },
  {
    id: "neoforge-1.21.1",
    mc: "1.21.1",
    loader: "neoforge",
    level: "experimental",
    combo: { java: 21, plugin: "ModDevGradle 2.0.148", gradle: "8.14", loaderVersion: "21.1.268", mappings: "official" },
    note: "\u957F\u5C3E\u70ED\u95E8\u7248\u672C\uFF0C\u5F85\u6D4B"
  },
  {
    id: "forge-1.20.1",
    mc: "1.20.1",
    loader: "forge",
    level: "unsupported",
    combo: { java: 17, plugin: "ForgeGradle 6.0", gradle: "8.1.1", loaderVersion: "47.4.29", mappings: "official" },
    note: "\u6682\u65E0\u6A21\u677F"
  }
];
var items = [
  { kind: "item", id: "ruby", name: "\u7EA2\u5B9D\u77F3", maxStack: 64, rarity: "common", tab: "mymod:main", color: "#d7263d", shape: "gem" },
  { kind: "item", id: "ruby_sword", name: "\u7EA2\u5B9D\u77F3\u5251", maxStack: 1, rarity: "rare", tab: "mymod:main", color: "#e8455c", shape: "sword" },
  { kind: "item", id: "raw_ruby", name: "\u7C97\u7EA2\u5B9D\u77F3", maxStack: 64, rarity: "common", tab: "mymod:main", color: "#8f1b2b", shape: "gem" }
];
var blocks = [
  { kind: "block", id: "ruby_block", name: "\u7EA2\u5B9D\u77F3\u5757", model: "cube_all", hardness: 5, tool: "pickaxe", color: "#b3122a", shape: "gem" }
];
var diagnostics = [
  {
    level: "error",
    code: "MISSING_MODEL",
    file: "assets/mymod/items/ruby_sword.json",
    message: "\u7F3A\u5C11\u7269\u54C1\u6A21\u578B\u5B9A\u4E49\uFF0C1.21.4 \u8D77\u8FD9\u662F\u5FC5\u9700\u6587\u4EF6",
    anchor: { kind: "item", id: "ruby_sword" },
    fix: "\u751F\u6210\u6A21\u578B\u5B9A\u4E49"
  },
  {
    level: "warn",
    code: "LANG_MISSING",
    file: "assets/mymod/lang/zh_cn.json",
    message: "\u4E2D\u6587\u8BED\u8A00\u6587\u4EF6\u7F3A\u5C11\u300C\u7EA2\u5B9D\u77F3\u5757\u300D\u7684\u663E\u793A\u540D",
    anchor: { kind: "block", id: "ruby_block" },
    fix: "\u8865\u9F50\u8BED\u8A00\u952E"
  },
  {
    level: "warn",
    code: "PACK_FORMAT",
    file: "pack.mcmeta",
    message: "\u76EE\u6807 26.3 \u5E94\u6539\u7528\u6700\u5C0F/\u6700\u5927\u683C\u5F0F\u7248\u672C\uFF0C\u5F53\u524D\u8FD8\u662F\u65E7\u7684\u5355\u503C\u5199\u6CD5",
    anchor: null,
    fix: "\u6309\u7248\u672C\u6863\u6848\u91CD\u5199"
  },
  {
    level: "warn",
    code: "USER_EDIT_CONFLICT",
    file: "targets/fabric-26.3/build.gradle.kts",
    message: "\u6784\u5EFA\u811A\u672C\u88AB\u624B\u52A8\u6539\u8FC7\uFF0C\u672C\u6B21\u751F\u6210\u5DF2\u8DF3\u8FC7\u8BE5\u6587\u4EF6",
    anchor: null,
    conflict: true
  },
  {
    level: "info",
    code: "SEED_ORPHAN_KEPT",
    file: "assets/mymod/textures/item/",
    message: "3 \u4E2A\u5360\u4F4D\u8D34\u56FE\u56E0\u7269\u54C1\u5220\u9664\u800C\u4FDD\u7559\uFF08\u5360\u4F4D\u7B56\u7565\u4E0D\u5220\u9664\u7528\u6237\u8D44\u4EA7\uFF09",
    anchor: null,
    keep: true
  }
];
var keptAssets = [
  { path: "assets/mymod/textures/item/amethyst.png", size: "412 B", when: "2026-12-08 14:02" },
  { path: "assets/mymod/textures/item/sapphire.png", size: "398 B", when: "2026-12-08 14:02" },
  { path: "assets/mymod/textures/item/topaz.png", size: "421 B", when: "2026-12-08 14:02" }
];
var conflict = {
  file: "targets/fabric-26.3/src/main/java/com/example/mymod/registry/ModItems.java",
  region: "items",
  base: [
    '    public static final Item RUBY = register("ruby");',
    '    public static final Item RAW_RUBY = register("raw_ruby");'
  ],
  current: [
    '    public static final Item RUBY = register("ruby");',
    '    public static final Item RAW_RUBY = register("raw_ruby");',
    '    public static final Item DEBUG_WAND = register("debug_wand");'
  ],
  next: [
    '    public static final Item RUBY = register("ruby");',
    '    public static final Item RAW_RUBY = register("raw_ruby");',
    '    public static final Item RUBY_SWORD = register("ruby_sword");'
  ],
  outsideChanged: true,
  outsideNote: "\u533A\u57DF\u5916\u8FD8\u6709 1 \u5904\u624B\u52A8\u4FEE\u6539\uFF08\u628A\u624B\u90E8\u7269\u54C1\u7684\u6CE8\u518C\u540D\u6539\u4E86\uFF09\uFF0C\u5408\u5E76\u65F6\u4F1A\u539F\u6837\u4FDD\u7559\u3002"
};
var POLICY_LABEL = {
  owned: "\u6258\u7BA1",
  seed: "\u5360\u4F4D",
  merge: "\u5408\u5E76"
};
var POLICY_HINT = {
  owned: "\u751F\u6210\u5668\u638C\u7BA1\uFF0C\u53EF\u8986\u76D6\u53EF\u5220\u9664",
  seed: "\u53EA\u751F\u6210\u4E00\u6B21\uFF0C\u4E4B\u540E\u5F52\u4F60\uFF0C\u6C38\u4E0D\u8986\u76D6",
  merge: "\u53EA\u66FF\u6362\u6807\u8BB0\u533A\u57DF\uFF0C\u533A\u57DF\u5916\u4E0D\u52A8"
};
var DIAG_LABEL = {
  SURVIVAL_PATH: "生存获取途径",
  UNKNOWN_ITEM_REF: "找不到材料",
  EMPTY_NAME: "缺少名称",
  BLOCK_PROPERTIES: "方块属性",
  BLOCK_TOOL: "采掘工具",
  BLOCK_DROP: "掉落物",
  RECIPE_COUNT_INVALID: "产出数量",
  RECIPE_PATTERN_KEY: "图案缺少材料",
  RECIPE_RESULT_UNKNOWN: "找不到产物",
  RECIPE_SELF_LOOP: "重复消耗",
  TARGET_TEMPLATE: "构建目标",
  CHECK_FAILED: "检查失败",
  MISSING_MODEL: "\u7F3A\u5C11\u7269\u54C1\u6A21\u578B",
  MISSING_TEXTURE: "\u7F3A\u5C11\u8D34\u56FE",
  INVALID_TEXTURE_PIXELS: "\u81EA\u5B9A\u4E49\u8D34\u56FE\u6570\u636E\u65E0\u6548",
  LANG_MISSING: "\u7F3A\u5C11\u8BED\u8A00\u952E",
  PACK_FORMAT: "\u5305\u683C\u5F0F\u4E0D\u5339\u914D",
  RECIPE_SCHEMA: "\u914D\u65B9\u7ED3\u6784\u4E0D\u5408\u6CD5",
  LOOT_ABSENT: "\u7F3A\u5C11\u6389\u843D\u8868",
  ID_CONFLICT: "\u6807\u8BC6\u7B26\u91CD\u590D",
  UNMANAGED_COLLISION: "\u672A\u6258\u7BA1\u540C\u540D\u6587\u4EF6",
  USER_EDIT_CONFLICT: "\u6587\u4EF6\u51B2\u7A81",
  REGION_EDIT_CONFLICT: "\u533A\u57DF\u51B2\u7A81",
  REGION_STRUCTURE_BROKEN: "\u6807\u8BB0\u7ED3\u6784\u635F\u574F",
  ORPHAN_USER_EDITED: "\u5B64\u7ACB\u6587\u4EF6\u5DF2\u4FDD\u7559",
  SEED_ORPHAN_KEPT: "\u4FDD\u7559\u8D44\u4EA7",
  UNKNOWN_CREATIVE_TAB: "\u7269\u54C1\u680F\u4E0D\u5B58\u5728",
  INVALID_ID: "\u6807\u8BC6\u4E0D\u5408\u89C4",
  PACK_VERSION_UNKNOWN: "\u5305\u7248\u672C\u53F7\u672A\u77E5",
  DRY_RUN: "\u4EC5\u9884\u89C8",
  NO_PROJECT: "\u8FD8\u6CA1\u6709\u5DE5\u7A0B"
};
var RARITY = [
  ["common", "\u666E\u901A"],
  ["uncommon", "\u7F55\u89C1"],
  ["rare", "\u7A00\u6709"],
  ["epic", "\u53F2\u8BD7"]
];
var BLOCK_MODELS = [
  ["cube_all", "\u5168\u65B9\u5757\uFF08\u516D\u9762\u540C\u7EB9\u7406\uFF09"],
  ["cube", "\u6807\u51C6\u65B9\u5757\uFF08\u5206\u9762\u7EB9\u7406\uFF09"],
  ["cube_bottom_top", "\u4E0A\u4E0B\u9876\u4E09\u9762\u7EB9\u7406"],
  ["cross", "\u5341\u5B57\u690D\u7269"]
];
var TOOLS = [
  ["pickaxe", "\u9550"],
  ["axe", "\u65A7"],
  ["shovel", "\u9539"],
  ["none", "\u5F92\u624B\u53EF\u6316"]
];
var TEXTURE_POLICIES = [
  ["seed", "\u751F\u6210\u5360\u4F4D\u8D34\u56FE\uFF0C\u4E4B\u540E\u5F52\u4F60"],
  ["none", "\u4E0D\u751F\u6210\uFF0C\u6211\u81EA\u5DF1\u653E"]
];
var MAPPING_LABEL = {
  official: "\u5B98\u65B9\u6620\u5C04",
  yarn: "Yarn \u6620\u5C04",
  parchment: "Parchment \u6620\u5C04"
};
var LEVEL_LABEL = {
  supported: "\u5DF2\u6D4B\u8BD5",
  experimental: "\u5B9E\u9A8C",
  broken: "\u6784\u5EFA\u5931\u8D25",
  unsupported: "\u4E0D\u652F\u6301"
};
var CONSOLE_TABS = [
  ["build", "\u6784\u5EFA"],
  ["run", "\u8FD0\u884C"],
  ["meta", "\u5143\u6570\u636E"]
];

export {
  project,
  targets,
  items,
  blocks,
  diagnostics,
  keptAssets,
  conflict,
  POLICY_LABEL,
  POLICY_HINT,
  DIAG_LABEL,
  RARITY,
  BLOCK_MODELS,
  TOOLS,
  TEXTURE_POLICIES,
  MAPPING_LABEL,
  LEVEL_LABEL,
  CONSOLE_TABS,
};
