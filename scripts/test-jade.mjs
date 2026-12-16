// Offline integration test. Creates a new project and a temporary single-player world.
// Run npm run build first. Pass the portable directory containing runtime as argument 1.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import core from '../apps/desktop/dist/core.cjs';

const runtime=path.resolve(process.argv[2]??'.','runtime');
const java21=path.join(runtime,'jdk-21');
const has21=await fs.stat(java21).then(s=>s.isDirectory(),()=>false);
const javaHome=path.join(runtime,'jdk-25');
const gradleUserHome=path.join(runtime,'gradle-user-home');
const command=path.join(runtime,'gradle','gradle-9.9.3','bin',process.platform==='win32'?'gradle.bat':'gradle');
for (const p of [javaHome,command,gradleUserHome]) await fs.access(p);
const root=await fs.mkdtemp(path.join(path.resolve(process.argv[3]??os.tmpdir()),'jade-test-'));
console.log('独立测试目录',root);
const seed=core.defaultSpec('jade_workshop');
seed.meta.javaPackage='studio.jadeworkshop';
seed.meta.modName='青玉工坊';
const {draft}=core.planContent(seed,{prompt:'青玉材料、发光方块、饼干、工具和盔甲',name:'青玉',base:'jade',color:'#35aba2'});
await core.writeSpec(root,draft,null);
const {spec}=await core.readSpec(root);
const generated=await core.scaffold({root,spec:core.toScaffoldSpec(spec),content:core.toContentSpec(spec),
  now:()=>new Date().toISOString(),txid:()=>'check-'+Date.now()});
assert.equal(generated.committed,true,JSON.stringify(generated.diagnostics));
assert.equal(generated.conflicts.length,0);
assert.deepEqual((await core.lintProject(root,{modId:spec.meta.modId,mc:spec.target.mc})).filter(d=>d.level==='error'),[]);

const java=path.join(root,'src/main/java/studio/jadeworkshop/SprintCheck.java');
await fs.copyFile(new URL('./fixtures/SprintCheck.java',import.meta.url),java);
const file=path.join(root,'src/main/resources/fabric.mod.json');
const mod=JSON.parse(await fs.readFile(file,'utf8'));
mod.entrypoints.client=['studio.jadeworkshop.SprintCheck'];
await fs.writeFile(file,JSON.stringify(mod,null,2));
await fs.mkdir(path.join(root,'run'),{recursive:true});
await fs.writeFile(path.join(root,'run/options.txt'),
  'version:4671\nonboardAccessibility:false\nrenderDistance:5\nsimulationDistance:5\npauseOnLostFocus:false\n');
let passed=0,finished=false,failed=false;
const task=core.startGradle({cwd:root,command,javaHome,gradleUserHome,
  args:['runClient','--console=plain','--offline','--no-daemon', ...(has21?['-Porg.gradle.java.installations.fromEnv=MODWORK_SELECTED_TOOLCHAIN']:[])],
  env:has21?{MODWORK_SELECTED_TOOLCHAIN:java21}:undefined,
  onLine(line){
    if(line.includes('SPRINT_OK '))passed++;
    if(line.includes('SPRINT_PASS'))finished=true;
    if(line.includes('SPRINT_FAIL'))failed=true;
    if(/SPRINT_|^BUILD |error:|错误[:：]|^FAILURE:|^> /.test(line))console.log(line);
  }});
const timeout=setTimeout(()=>{failed=true;void task.stop()},300000);
const result=await task.done;
clearTimeout(timeout);
assert.equal(result.code,0);
assert.equal(failed,false);
assert.equal(finished,true,'未完成单人世界测试');
assert.equal(passed,21);
console.log('青玉工坊游戏内验证通过',passed);
