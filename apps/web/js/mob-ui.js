import { breeds, defaultDragonElement, offerings, dragonStats, hasElementPowers, isDragon, supportsElements } from "../../../packages/core/src/dragon-kit.js";

export function portrait(d) {
  if (!isDragon(d)) {
    const color = /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : "#78af80";
    return `<svg class="dragon-portrait" viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true">
      <path fill="${color}" d="M8 4h16v3h3v14h-3v4h-4v4H8v-4H5V8h3z"/>
      <path fill="#131c30" opacity=".38" d="M20 8h7v13h-3v4h-4zM8 23h12v6H8z"/>
      <path fill="#d7fcb9" d="M8 4h16v2H8zm0 9h4v4H8zm7 0h4v4h-4z"/>
      <path fill="#152732" d="M10 14h2v3h-2zm7 0h2v3h-2zm-6 6h5v2h-5z"/>
      <path fill="#fff" opacity=".4" d="M5 8h15v2H5z"/>
    </svg>`;
  }
  const b = breeds[d.element] ?? breeds.ember;
  const color = /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : b.color;
  const crowns = {
    ember:"M17 11V7h3V5h3V2h4v5h-3v3h-3v2z M12 10V6h2V4h3v6z",
    frost:"M20 10h5V7h5v4h-3v3h-5v2h-3z M14 9V6h3V3h4v4h-2v4z",
    storm:"M12 11V5h2v2h2V2h3v5h2V4h2v7z"
  };
  return `<svg class="dragon-portrait" viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="${color}" d="M12 9h11v3h2v6h2v4h2v6H17v-3h-4v-3H4v-2H2v-6h6v-3h4z"/>
    <path fill="#101c30" opacity=".38" d="M3 18h11v-2h3v5h3v4h4v3h-7v-3h-4v-3H4zM23 17h2v4h-2z"/>
    <path fill="${b.accent}" d="${crowns[d.element] ?? crowns.ember}M11 12h6v4h-6zM5 20h9v2H5zM16 22h2v3h-2zM19 25h3v3h-3z"/>
    <path fill="#121726" d="M4 15h2v2H4zM12 12h2v4h-2zM21 15h2v2h-2z"/>
    <path fill="white" d="M14 12h2v1h-2zM4 14h4v1H4z" opacity=".75"/>
  </svg>`;
}
const dragonTemplate = {model:"sky_dragon", element:defaultDragonElement, color:breeds[defaultDragonElement].color};

export function mobEntry() {
  return `<button class="target mob-entry" type="button" data-act="create-content" data-type="mob">
    <span><b class="target-name">生物</b><span class="target-note">普通生物与龙型生物，可设置孵化、驯养和骑乘飞行</span></span>
    <span class="mob-icons">${portrait({})}${portrait(dragonTemplate)}</span>
    <span class="mob-arrow" aria-hidden="true">›</span>
  </button>`;
}

export function mobPicker(target) {
  const active = supportsElements(target);
  const card = (template, id, name, details, tag, color, disabled) => `
    <button type="button" data-act="create-mob" data-template="${id}" class="breed" style="--scale-color:${color}" ${disabled?"disabled":""}>
      ${portrait(template)}
      <span class="breed-copy"><b>${name}</b><span>${details}</span><strong>${tag}</strong></span>
    </button>`;
  return `<div class="modal mob-picker">
    <div class="modal-head">
      <div><div class="modal-title">新建生物</div>
        <div class="modal-sub">选择生物类型，创建后可修改名称和能力。</div></div>
      <button class="btn ghost" data-act="close-modal" aria-label="关闭">✕</button>
    </div>
    <div class="modal-body">
      <div class="breed-list">
        ${card({}, "plain", "普通生物", "默认人形模型 · 自带生成蛋", "可选元素能力", "#78af80", false)}
        ${card(dragonTemplate, "dragon", "龙型生物", "孵化、驯养、骑乘飞行", "可选焰系、霜系或雷系", dragonTemplate.color, !active)}
      </div>
      <p class="mob-help">${active ? "龙型生物默认使用焰系。在「元素属性」中切换元素，可改变栖息地、孵化底座和骑乘效果。" :
        "普通生物可以直接创建。元素能力和龙型生物需要 Fabric 1.21.11。"}</p>
    </div>
    <div class="modal-foot"><button class="btn" data-act="add-item">返回</button>
      <button class="btn" data-act="open-project" data-example="skybond">打开「云脊龙契」工程</button></div>
  </div>`;
}

export function mobForm(node, idField, target, {esc,field,options,advancedOptions,renderAttachedRecipes,spawnOpen}) {
  const dragon = isDragon(node);
  const powered = hasElementPowers(node);
  const enabled = supportsElements(target);
  const b = breeds[node.element] ?? breeds.ember;
  const powers = Object.entries(breeds).map(([element,b])=>[element, b.title+"系 · "+b.power]);
  if (!dragon) powers.unshift(["plain","普通 · 自由活动"]);
  const stat = (key, title, help) => {
    const [min,max,precision] = dragonStats[key];
    return field(title,`<input class="input" type="number" data-bind="${key}" min="${min}" max="${max}" step="${precision ? 0.01 : 1}" value="${esc(node[key])}">`,help);
  };
  const dimensions = dragon ? "" : ["width","height"].map((key,i) => field("碰撞箱"+(i?"高度":"宽度"),
    `<input class="input" type="number" min="0.1" max="16" step="0.1" data-bind="${key}" value="${esc(node[key] ?? (i ? 1.8 : 0.8))}">`)).join("");
  const health = stat("maxHealth","最大生命值","每 2 点相当于 1 颗心") + stat("movementSpeed","地面移速","默认值适合普通生物");
  const color = field(dragon ? "鳞片主色" : "默认颜色",
    `<input class="input dragon-color" type="color" data-bind="color" value="${esc(node.color ?? "#709a62")}">`,
    dragon ? "同时用于龙蛋和生成蛋" : "已有的人形贴图会保留");
  const summary = powered
    ? `<span data-mob-habitat data-home="${b.home}">${node.nestChance ? b.home+"可以找到巢穴。" : "野外巢穴已关闭。"}</span>将蛋放在${b.baseName}上孵化。成年后空手右键骑乘，按 W 朝视线方向飞行。`
    : "使用默认行动和生成蛋。选择任意元素，即可在保留人形外观的同时启用孵化、驯养、飞行和召回。";
  return `<div class="field-grid">
    <div class="wide dragon-summary">${portrait(node)}<div><b>${dragon ? "龙型生物" : "人形"} · ${powered ? b.title+"系伙伴" : "普通生物"}</b><span>${summary}</span></div></div>
    ${field("游戏内名称",`<input class="input" data-bind="name" value="${esc(node.name)}" placeholder="例如森林守卫" required>`)}
    ${field(dragon ? "元素属性" : "生物能力",`<select class="input" data-bind="mobElement" ${!enabled && !powered?"disabled":""}>${options(powers,powered ? node.element : "plain")}</select>`,
      !enabled ? "元素能力需要 Fabric 1.21.11" : dragon ? "切换元素会同步默认属性和龙蛋配方，保留自定义值" : "元素决定栖息地、孵化底座和骑乘效果")}
    ${powered ? `
      ${color}
      ${field("驯养食物",`<select class="input" data-bind="bondFood">${options(Object.entries(offerings),node.bondFood)}</select>`,"初次喂食结契，之后可加速成长或治疗")}
      ${stat("hatchSeconds","孵化时间（秒）","4–3600 秒，需要留在附近")}
      ${stat("growthMinutes","自然成长（分钟）","1–180 分钟，再喂 6 次可直接成年")}
      ${stat("nestChance","野外巢穴间隔（区块）","每 N 个适宜区块平均尝试一次，填 0 关闭")}
      ${stat("flightSpeed","飞行加速度","0.05–0.35")}
    ` : health}
    ${renderAttachedRecipes(node)}
    ${powered ? `<details class="advanced-options wide" ${spawnOpen ? "open" : ""}>
      <summary><b>生成蛋配方</b><span>跳过孵化，直接生成生物</span></summary>
      ${renderAttachedRecipes(node, true)}
    </details>
    <details class="advanced-options wide"><summary><b>龙鳞与呼风铃</b><span>所有元素生物共享</span></summary>
      <div class="mob-help">给满血的成年伙伴喂食可获得一枚鳞片，间隔 5 分钟。龙鳞也可以用于其他配方。<br>
      合成时在工作台中央放紫水晶碎片，正上方放一枚任意龙鳞，左、右、下各放一枚铜锭。<br>
      在空地使用呼风铃，可召回 64 格内已结契的伙伴。拴住的伙伴和骑乘中的伙伴会留在原地。</div></details>` : ""}
    ${advancedOptions("更多设置",powered ? "生命、移速、ID 和译名" : "生物 ID、碰撞箱和贴图颜色",
      (powered ? health : color) + idField + dimensions)}
  </div>`;
}
