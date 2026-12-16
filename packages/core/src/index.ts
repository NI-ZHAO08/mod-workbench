// @modwork/core 公共入口。
// 现阶段：从发行包反编译恢复的单文件实现（./core.ts）；
// 后续按 modules.json 记录的模块边界逐步拆成 decide/merge3/manifest/... 独立文件。
export * from './core.ts';
export { addStarlightKit } from './starter.js';
export { addDragonKit } from './dragon-kit.js';
export { inspectGameplay } from './gameplay.js';
export { planContent, projectContext, skills } from './planner.js';
export { localSkills, queryApi } from './assistant-host.js';
export { diagnoseBuild, runWithRecovery, launchObserver } from './build-help.js';
export { createLocalModel } from './local-model.js';
export { modelPlan, compilePlan } from './model-plan.js';
