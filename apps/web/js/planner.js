import {planContent} from '../../../packages/core/src/planner.js';

export function plannerDialog(state,esc) {
  const a=state.planner;
  const p=a.plan;
  const local=a.engine==='local';
  return `<div class="modal planner">
    <div class="modal-head"><div><div class="modal-title">开发助手</div>
      <div class="modal-sub">${esc(state.spec.meta.modName)} · ${esc(state.spec.target.mc)} · ${state.spec.items.length} 件物品 · ${state.spec.recipes.length} 个配方</div></div>
      <button class="btn ghost" data-act="close-modal" aria-label="关闭">✕</button></div>
    <div class="modal-body">
      <div class="planner-engines" aria-label="生成方式">
        ${[['local','本机 AI · Qwen3.5-9B'],['rules','离线规则'],['ollama','Ollama']].map(([key,title])=>
          `<button class="btn" data-act="plan-engine" data-engine="${key}" aria-pressed="${a.engine===key}" ${a.busy?'disabled':''}>${title}</button>`).join('')}
      </div>
      <label class="field">制作需求<textarea class="input" data-plan="prompt" rows="3" maxlength="1000" placeholder="描述材料、颜色、配方与要做的物品">${esc(a.prompt)}</textarea></label>
      ${local ? `<p class="hint">${a.available===false?'未检测到本机模型。可用离线规则；如已有模型，按 Alt 打开「帮助 → 选择已有的本机 AI 运行时」。':'用中文描述 1–4 种材料，AI 会在本机规划名称、ID 和配方。每组装备共用材质和耐久设置。'}</p>`:
      `<div class="field-grid">
        <label class="field">材料名称<input class="input" data-plan="name" maxlength="40" value="${esc(a.name)}"></label>
        <label class="field">材料 ID · 可复用原料<input class="input" data-plan="base" maxlength="40" value="${esc(a.base)}"></label>
        <label class="field">主色<input type="color" class="input dragon-color" data-plan="color" value="${esc(a.color)}"></label>
        ${a.engine==='ollama'?`<label class="field">本机 Ollama 模型名<input class="input" data-plan="model" value="${esc(a.model)}"></label>`:''}
      </div>`}
      <p class="hint">支持材料、储存方块、饼干、镐、锹、锄和四件盔甲。${a.engine==='ollama'?'需求与工程 ID 摘要将发送给本机 Ollama。':''}</p>
      <details class="advanced-options" ${a.apiResult?'open':''}><summary><b>Minecraft API 查询</b><span>本机 Loom 映射</span></summary>
        <div class="planner-query"><input class="input" data-plan="query" value="${esc(a.query)}"><button class="btn" data-act="plan-api" ${a.busy?'disabled':''}>查询</button></div>
        <pre>${esc(a.apiResult||"可查询完整类名，或在类名后加 #方法名。")}</pre></details>
      ${a.busy?`<p class="planner-wait" role="status">${a.busy==='api'?'正在查询本机映射…':local?'正在本机加载模型并生成方案，首次可能需要几十秒…':'正在生成方案…'}</p>`:''}
      ${a.error ? `<p role="alert">${esc(a.error)}</p>` : ""}
      ${p ? `<section data-preview><h4>${local?'Qwen3.5-9B · '+esc(p.seconds)+' 秒':a.engine==='ollama'?'Ollama':'离线匹配'} · ${p.steps.length} 个步骤</h4>
        ${p.unsupported ? `<p role="alert">未包含 · ${esc(p.unsupported)}</p>` : ''}
        ${(p.groups??[]).map(g=>`<div class="planner-group"><b><i style="background:${esc(g.color)}"></i>${esc(g.name)}</b> <code>${esc(g.base)}</code><p>${esc(g.details.join(' · '))}</p></div>`).join('')}
        <ol>${p.steps.map(s=>`<li>${esc(s)}</li>`).join("")}</ol>
        <p>新增 ${p.changes.length} 条内容和配方。应用到草稿后，点击「生成文件」写入工程。</p>
        <details><summary>查看变更明细</summary><pre>${esc(p.changes.map(x=>x.name+'  '+x.id).join('\n'))}</pre></details></section>` : ""}
    </div>
    <div class="modal-foot">
      ${local && a.busy==='plan'?'<button class="btn" data-act="plan-stop">取消推理</button>':''}
      <button class="btn" data-act="plan-preview" ${a.busy?'disabled':''}>${a.busy?'处理中…':'预览方案'}</button>
      <button class="btn primary" data-act="plan-apply" ${!p||a.busy?'disabled':''}>应用到草稿</button></div></div>`;
}

export function plannerHandlers(state,render,renderModal,snapshot) {
  function current(a) {return state.modal==='planner' && state.planner===a && a.snapshot===snapshot();}
  async function run(api) {
    const a=state.planner;
    if(a.busy || !current(a)) return;
    a.busy=api?'api':'plan';
    a.error='';
    if(!api) a.plan=null;
    const args={...a};
    renderModal();
    try {
      if(api) a.apiResult=await window.modwork.assistant.api(args.query);
      else if(a.engine==='local'){
        const plan=await window.modwork.assistant.plan(args.prompt,state.spec);
        if(current(a)) a.plan=plan;
      } else {
        const actions=a.engine==='ollama' ? await window.modwork.assistant.skills(args.model,args.prompt,state.spec) : undefined;
        if(current(a)) a.plan=planContent(state.spec,{...args,actions});
      }
    } catch(e) {a.error=e.message.replace(/^Error invoking remote method '[^']+': Error: /,'');}
    finally {
      a.busy=false;
      if(current(a)) renderModal();
    }
  }
  return {
    async 'open-planner'(){
      if(!state.project||state.build.running||state.generating||state.saving) return;
      const available=await window.modwork.assistant?.available?.().catch(()=>false);
      if(state.modal || state.build.running) return;
      state.planner={engine:available?'local':'rules',available,prompt:'制作青玉材料、发光方块、镐和整套盔甲',name:'青玉',base:'jade',color:'#43b3b1',model:'',
        snapshot:snapshot(),query:'net.minecraft.world.item.Item$Properties#pickaxe'};
      state.modal='planner';
      renderModal();
    },
    'plan-engine'(button) {
      const a=state.planner;
      if(!a||a.busy||a.engine===button.dataset.engine) return;
      a.engine=button.dataset.engine;
      a.plan=null;
      a.error='';
      renderModal();
    },
    'plan-stop'(){void window.modwork.assistant.cancel();},
    'plan-api':()=>run(true),
    'plan-preview':()=>run(false),
    'plan-apply'(){
      const a=state.planner;
      if(!current(a)||!a.plan||a.busy) return;
      const {draft,changes}=a.plan;
      const first=changes[0];
      state.spec=draft;
      state.selection={kind:first.bucket==='items'?'item':'block',id:first.id};
      state.dirty=true;
      state.mode='form';
      state.modal=null;
      state.planner=null;
      render();
    }
  };
}
