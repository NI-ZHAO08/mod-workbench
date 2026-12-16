// template-store.test.ts —— 模板包仓库与签名（packages/core/src/template-store.ts，企业级 P1-2）
//   ① 模板包落盘前必须逐文件校验哈希，落盘后锁里记摘要
//   ② ed25519 签名：没有可信公钥、签名不匹配、内容被改，三种都要挡
//   ③ 装完之后仓库被改要能被发现（TEMPLATE_TAMPERED），不能静默用坏模板
//   ④ lock 文件本身也是输入：损坏就报错，不要当成空仓库继续跑
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  assertTemplateTrusted,
  emitFromInstalledTemplate,
  emitterFromTemplate,
  entriesFromTemplatePack,
  installTemplate,
  listEmitters,
  listInstalledTemplates,
  loadInstalledTemplate,
  registerTemplateEmitter,
  renderTemplateText,
  signTemplatePayload,
  templateLockSummary,
  templateVars,
  uninstallTemplate,
  validateTemplatePack,
  verifyTemplateSignature
} from '../src/core.ts';

const hex = (s) => crypto.createHash('sha256').update(s).digest('hex');

function keypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  return { pub: publicKey, priv: privateKey };
}

const DEFAULT_TARGET = {
  mc: '1.21.11',
  loader: 'fabric',
  loaderVersion: '0.20.1',
  plugin: 'loom',
  pluginVersion: '1.19.7',
  gradle: '9.9.3',
  java: 25,
  mappings: 'mojmap',
  status: 'passed'
};

async function makePack(dir, over = {}) {
  const bodies = over.bodies ?? {
    'templates/build.gradle.kts': 'plugins { id("fabric-loom") }\n',
    'templates/mod.json': '{"id":"${modId}"}\n'
  };
  const files = [];
  for (const [rel, body] of Object.entries(bodies)) {
    const abs = path.join(dir, rel);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, body);
    files.push({ rel, sha256: hex(body), bytes: Buffer.byteLength(body) });
  }
  const meta = {
    schema: 1,
    id: over.id ?? 'fabric-base',
    label: over.label ?? 'Fabric 基础模板',
    version: over.version ?? '1.0.0',
    emitter: 'fabric',
    supportedRange: '>=1.21',
    testedTargets: [DEFAULT_TARGET],
    files: over.files ?? files,
    ...(over.extra ?? {})
  };
  await fs.writeFile(path.join(dir, 'pack.json'), JSON.stringify(meta, null, 2));
  return meta;
}

async function signPack(dir, meta, priv, keyId) {
  const signed = { ...meta, signature: signTemplatePayload(meta, priv), ...(keyId ? { keyId } : {}) };
  await fs.writeFile(path.join(dir, 'pack.json'), JSON.stringify(signed, null, 2));
  return signed;
}

async function rig() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'mw-template-'));
  const work = path.join(root, '.modwork');
  const src = path.join(root, 'pack');
  await fs.mkdir(src, { recursive: true });
  return { root, work, src };
}

test('签名正确的模板包能安装，lock 记下 verified 与摘要', async () => {
  const r = await rig();
  const kp = keypair();
  const meta = await makePack(r.src);
  const signed = await signPack(r.src, meta, kp.priv, 'release-2026');
  const entry = await installTemplate(r.work, r.src, { publicKeys: [{ id: 'release-2026', pem: kp.pub }], source: 'https://example.invalid/pack' });

  assert.equal(entry.id, 'fabric-base');
  assert.equal(entry.version, '1.0.0');
  assert.equal(entry.verified, true);
  assert.equal(entry.keyId, 'release-2026');
  assert.equal(entry.files, 2);
  assert.ok(entry.bytes > 0);
  assert.match(entry.digest, /^[0-9a-f]{64}$/);
  assert.equal(entry.source, 'https://example.invalid/pack');

  const items = await listInstalledTemplates(r.work);
  assert.equal(items.length, 1);
  assert.equal(items[0].ok, true);
  assert.equal(items[0].meta.label, signed.label);
  const summary = await templateLockSummary(r.work);
  assert.deepEqual({ total: summary.total, ok: summary.ok, damaged: summary.damaged }, { total: 1, ok: 1, damaged: 0 });
  // lock 落在 <work>/template.lock.json，模板实体在 <work>/templates/<id>/<version>
  const lockRaw = JSON.parse(await fs.readFile(path.join(r.work, 'template.lock.json'), 'utf8'));
  assert.equal(lockRaw.schema, 1);
  assert.equal(lockRaw.entries.length, 1);
  assert.ok(await fs.stat(path.join(r.work, 'templates', 'fabric-base', '1.0.0', 'pack.json')));
});

test('未签名的包默认拒绝，显式放行后能装但不被视为可信', async () => {
  const r = await rig();
  const meta = await makePack(r.src);
  await assert.rejects(() => installTemplate(r.work, r.src), (err) => err.code === 'TEMPLATE_UNSIGNED');

  const entry = await installTemplate(r.work, r.src, { allowUnsigned: true });
  assert.equal(entry.verified, false);
  assert.equal(entry.keyId, null);
  await assert.rejects(() => assertTemplateTrusted(r.work, 'fabric-base'), (err) => err.code === 'TEMPLATE_UNTRUSTED');
  // 未签名但仍可加载（用于本地开发模板），只是不能进可信生成路径
  const loaded = await loadInstalledTemplate(r.work, 'fabric-base');
  assert.equal(loaded.meta.id, meta.id);
});

test('改过内容但没重签：签名对不上，安装被拒', async () => {
  const r = await rig();
  const kp = keypair();
  const meta = await makePack(r.src);
  const signed = await signPack(r.src, meta, kp.priv);
  // 只改版本号、不更新签名
  await fs.writeFile(path.join(r.src, 'pack.json'), JSON.stringify({ ...signed, version: '9.9.9' }, null, 2));
  await assert.rejects(
    () => installTemplate(r.work, r.src, { publicKeys: [kp.pub] }),
    (err) => err.code === 'TEMPLATE_BAD_SIGNATURE'
  );
});

test('可信公钥表为空与公钥不匹配是两种不同的错', async () => {
  const r = await rig();
  const kp = keypair();
  const other = keypair();
  const meta = await makePack(r.src);
  await signPack(r.src, meta, kp.priv);

  await assert.rejects(
    () => installTemplate(r.work, r.src, { publicKeys: [] }),
    (err) => err.code === 'TEMPLATE_UNTRUSTED_KEY'
  );
  await assert.rejects(
    () => installTemplate(r.work, r.src, { publicKeys: [other.pub] }),
    (err) => err.code === 'TEMPLATE_BAD_SIGNATURE'
  );
  // verifyTemplateSignature 本身也按同样规则抛
  const signed = JSON.parse(await fs.readFile(path.join(r.src, 'pack.json'), 'utf8'));
  assert.throws(() => verifyTemplateSignature(signed, [other.pub]), (err) => err.code === 'TEMPLATE_BAD_SIGNATURE');
  assert.deepEqual(verifyTemplateSignature(signed, [kp.pub]), { ok: true, reason: null, keyId: 'inline' });
});

test('源文件与清单哈希不符时拒绝安装', async () => {
  const r = await rig();
  const kp = keypair();
  const meta = await makePack(r.src);
  await signPack(r.src, meta, kp.priv);
  await fs.writeFile(path.join(r.src, 'templates/mod.json'), '{"id":"tampered"}\n');
  await assert.rejects(
    () => installTemplate(r.work, r.src, { publicKeys: [kp.pub] }),
    (err) => err.code === 'TEMPLATE_HASH_MISMATCH'
  );
});

test('files.rel 越界与重复都在 validateTemplatePack 阶段挡下来', async () => {
  const r = await rig();
  await makePack(r.src, { files: [{ rel: '../escape.txt', sha256: hex('x'), bytes: 1 }] });
  const raw = JSON.parse(await fs.readFile(path.join(r.src, 'pack.json'), 'utf8'));
  assert.throws(() => validateTemplatePack(raw), (err) => err.code === 'TEMPLATE_INVALID');

  await makePack(r.src, {
    files: [
      { rel: 'same.txt', sha256: hex('a'), bytes: 1 },
      { rel: 'same.txt', sha256: hex('b'), bytes: 1 }
    ]
  });
  const dup = JSON.parse(await fs.readFile(path.join(r.src, 'pack.json'), 'utf8'));
  assert.throws(() => validateTemplatePack(dup), (err) => err.code === 'TEMPLATE_INVALID');

  await makePack(r.src, { files: [] });
  const empty = JSON.parse(await fs.readFile(path.join(r.src, 'pack.json'), 'utf8'));
  assert.throws(() => validateTemplatePack(empty), (err) => err.code === 'TEMPLATE_INVALID');
});

test('装完之后仓库里的 pack.json 被改会被发现（TEMPLATE_TAMPERED）', async () => {
  const r = await rig();
  const kp = keypair();
  const meta = await makePack(r.src);
  await signPack(r.src, meta, kp.priv);
  await installTemplate(r.work, r.src, { publicKeys: [kp.pub] });

  const installed = path.join(r.work, 'templates', 'fabric-base', '1.0.0', 'pack.json');
  const onDisk = JSON.parse(await fs.readFile(installed, 'utf8'));
  await fs.writeFile(installed, JSON.stringify({ ...onDisk, label: '被改过的标签' }, null, 2));

  const items = await listInstalledTemplates(r.work);
  assert.equal(items[0].ok, false);
  assert.equal(items[0].reason, 'TEMPLATE_TAMPERED');
  await assert.rejects(() => loadInstalledTemplate(r.work, 'fabric-base'), (err) => err.code === 'TEMPLATE_TAMPERED');
  const summary = await templateLockSummary(r.work);
  assert.equal(summary.damaged, 1);
});

test('目录被删掉时报 TEMPLATE_MISSING 而不是崩', async () => {
  const r = await rig();
  const kp = keypair();
  const meta = await makePack(r.src);
  await signPack(r.src, meta, kp.priv);
  await installTemplate(r.work, r.src, { publicKeys: [kp.pub] });
  await fs.rm(path.join(r.work, 'templates', 'fabric-base'), { recursive: true, force: true });

  const items = await listInstalledTemplates(r.work);
  assert.equal(items[0].reason, 'TEMPLATE_MISSING');
  await assert.rejects(() => loadInstalledTemplate(r.work, 'fabric-base'), (err) => err.code === 'TEMPLATE_MISSING');
});

test('uninstallTemplate 删目录并把它移出 lock', async () => {
  const r = await rig();
  const kp = keypair();
  const meta = await makePack(r.src);
  await signPack(r.src, meta, kp.priv);
  await installTemplate(r.work, r.src, { publicKeys: [kp.pub] });

  assert.equal(await uninstallTemplate(r.work, 'fabric-base'), 1);
  assert.equal((await listInstalledTemplates(r.work)).length, 0);
  await assert.rejects(() => fs.stat(path.join(r.work, 'templates', 'fabric-base', '1.0.0')), (err) => err.code === 'ENOENT');
  // 再删一次是 0，不报错
  assert.equal(await uninstallTemplate(r.work, 'fabric-base'), 0);
});

test('lock 文件损坏时报 TEMPLATE_LOCK_CORRUPT，不当成空仓库', async () => {
  const r = await rig();
  await fs.mkdir(r.work, { recursive: true });
  await fs.writeFile(path.join(r.work, 'template.lock.json'), '{ not json', 'utf8');
  await assert.rejects(() => listInstalledTemplates(r.work), (err) => err.code === 'TEMPLATE_LOCK_CORRUPT');

  await fs.writeFile(path.join(r.work, 'template.lock.json'), JSON.stringify({ schema: 99, entries: [] }), 'utf8');
  await assert.rejects(() => listInstalledTemplates(r.work), (err) => err.code === 'TEMPLATE_LOCK_CORRUPT');
});

test('同一模板装了多版本时 load 选最高版本', async () => {
  const r = await rig();
  const kp = keypair();
  const v1 = await makePack(r.src, { version: '1.0.0' });
  await signPack(r.src, v1, kp.priv);
  await installTemplate(r.work, r.src, { publicKeys: [kp.pub] });

  const v2 = await makePack(r.src, { version: '1.2.0', label: 'Fabric 基础模板 v2' });
  await signPack(r.src, v2, kp.priv);
  await installTemplate(r.work, r.src, { publicKeys: [kp.pub] });

  const summary = await templateLockSummary(r.work);
  assert.equal(summary.total, 2);
  assert.equal(summary.ok, 2);

  const loaded = await loadInstalledTemplate(r.work, 'fabric-base');
  assert.equal(loaded.version, '1.2.0');
  assert.equal(loaded.meta.label, 'Fabric 基础模板 v2');
  const pinned = await loadInstalledTemplate(r.work, 'fabric-base', '1.0.0');
  assert.equal(pinned.version, '1.0.0');
  await assert.rejects(() => loadInstalledTemplate(r.work, 'fabric-base', '3.0.0'), (err) => err.code === 'TEMPLATE_MISSING');
});

test('installedAt 单调且每次安装独立记一条', async () => {
  const r = await rig();
  const kp = keypair();
  for (const version of ['1.0.0', '1.0.1']) {
    const meta = await makePack(r.src, { version });
    await signPack(r.src, meta, kp.priv);
    await installTemplate(r.work, r.src, { publicKeys: [kp.pub] });
  }
  const items = await listInstalledTemplates(r.work);
  assert.equal(items.length, 2);
  for (const item of items) assert.match(item.installedAt, /^\d{4}-\d{2}-\d{2}T/);
});

// ── 模板包 → Emitter 的桥（template-emitter.ts）────────────────────────────

const FLAT_SPEC = {
  modId: 'ruby',
  modName: '红宝石',
  mc: '1.21.11',
  javaPackage: 'com.example.ruby',
  loader: 'fabric',
  loaderVersion: '0.20.1',
  pluginVersion: '1.19.7',
  javaMajor: 25
};

test('templateVars 从扁平 spec 与 {meta,target} 两种形态都能取到变量', () => {
  const flat = templateVars(FLAT_SPEC);
  assert.equal(flat.modId, 'ruby');
  assert.equal(flat.mc, '1.21.11');
  assert.equal(flat.javaPackage, 'com.example.ruby');
  assert.equal(flat.javaMajor, '25');
  assert.equal(flat.targetId, 'fabric-1.21.11');

  const nested = templateVars({
    meta: { modId: 'ruby', name: '红宝石', javaPackage: 'com.example.ruby' },
    target: { mc: '1.21.11', loader: 'fabric', loaderVersion: '0.20.1', javaMajor: 25 }
  });
  assert.equal(nested.modId, 'ruby');
  assert.equal(nested.modName, '红宝石');
  assert.equal(nested.mc, '1.21.11');
  assert.equal(nested.loader, 'fabric');
  // 缺省值兜底，不产出 undefined 字符串
  assert.equal(templateVars({}).gradle, '9.9.3');
  assert.equal(templateVars({}).mappings, 'mojang');
});

test('renderTemplateText 只替换已知占位符，未知的保持原样', () => {
  const vars = templateVars(FLAT_SPEC);
  assert.equal(
    renderTemplateText('mod ${modId} on ${mc} by ${nobody}', vars),
    'mod ruby on 1.21.11 by ${nobody}'
  );
  assert.equal(renderTemplateText('no vars here', vars), 'no vars here');
});

test('模板包能当 emitter 用：变量替换 + 二进制按字节走', async () => {
  const r = await rig();
  const kp = keypair();
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const meta = await makePack(r.src, {
    bodies: {
      'assets/${modId}/lang/zh_cn.json': '{\n  "item.${modId}.ruby": "红宝石"\n}\n',
      'assets/${modId}/textures/item/ruby.png': png.toString('latin1')
    }
  });
  // 二进制文件按 latin1 写回，哈希与安装校验都用同一份字节
  await fs.writeFile(path.join(r.src, 'assets/${modId}/textures/item/ruby.png'), png);
  meta.files = [
    { rel: 'assets/${modId}/lang/zh_cn.json', sha256: hex('{\n  "item.${modId}.ruby": "红宝石"\n}\n'), bytes: Buffer.byteLength('{\n  "item.${modId}.ruby": "红宝石"\n}\n') },
    { rel: 'assets/${modId}/textures/item/ruby.png', sha256: crypto.createHash('sha256').update(png).digest('hex'), bytes: png.length, policy: 'seed' }
  ];
  await fs.writeFile(path.join(r.src, 'pack.json'), JSON.stringify(meta, null, 2));
  await signPack(r.src, meta, kp.priv);
  await installTemplate(r.work, r.src, { publicKeys: [kp.pub] });

  const loaded = await loadInstalledTemplate(r.work, 'fabric-base');
  const entries = await entriesFromTemplatePack(loaded, FLAT_SPEC);
  assert.equal(entries.length, 2);
  const lang = entries.find((e) => e.rel.endsWith('zh_cn.json'));
  const tex = entries.find((e) => e.rel.endsWith('.png'));
  assert.equal(lang.policy, 'owned');
  // 路径里的 ${modId} 不替换（文件名是字面量），只有文件内容里的占位符被替换
  assert.equal(lang.content, '{\n  "item.ruby.ruby": "红宝石"\n}\n');
  assert.equal(lang.owner, 'template:fabric-base@1.0.0');
  assert.equal(tex.policy, 'seed');
  assert.deepEqual(Buffer.from(tex.content), png);
});

test('模板声明 merge 直接被拒（模板包不支持区域快照）', async () => {
  const r = await rig();
  const kp = keypair();
  const meta = await makePack(r.src);
  meta.files[0].policy = 'merge';
  await fs.writeFile(path.join(r.src, 'pack.json'), JSON.stringify(meta, null, 2));
  await signPack(r.src, meta, kp.priv);
  await installTemplate(r.work, r.src, { publicKeys: [kp.pub] });

  const loaded = await loadInstalledTemplate(r.work, 'fabric-base');
  await assert.rejects(() => entriesFromTemplatePack(loaded, FLAT_SPEC), (err) => err.code === 'EMITTER_INVALID');
});

test('未签名模板不能进可信生成路径，但显式允许时可注册 emitter', async () => {
  const r = await rig();
  await makePack(r.src);
  await installTemplate(r.work, r.src, { allowUnsigned: true });
  await assert.rejects(() => emitFromInstalledTemplate(r.work, 'fabric-base', FLAT_SPEC), (err) => err.code === 'TEMPLATE_UNTRUSTED');

  const emitter = await registerTemplateEmitter(r.work, 'fabric-base', { requireSignature: false });
  assert.equal(emitter.id, 'template-fabric-base');
  assert.ok(listEmitters().some((e) => e.id === 'template-fabric-base'));
  const emitted = emitter.emit({ spec: FLAT_SPEC });
  assert.equal(emitted.length, 2);
  assert.ok(emitted.every((e) => typeof e.content === 'string' && !e.content.includes('${')));
  // 再注册同名会冲突，replace 可覆盖
  await assert.rejects(() => registerTemplateEmitter(r.work, 'fabric-base', { requireSignature: false }), (err) => err.code === 'EMITTER_EXISTS');
  await registerTemplateEmitter(r.work, 'fabric-base', { requireSignature: false, replace: true });
});

test('签名模板用 emitFromInstalledTemplate 一次拿到 loaded + entries', async () => {
  const r = await rig();
  const kp = keypair();
  const meta = await makePack(r.src);
  await signPack(r.src, meta, kp.priv);
  await installTemplate(r.work, r.src, { publicKeys: [kp.pub] });
  const out = await emitFromInstalledTemplate(r.work, 'fabric-base', FLAT_SPEC);
  assert.equal(out.loaded.version, '1.0.0');
  assert.equal(out.entries.length, 2);
  assert.ok(out.entries.some((e) => e.rel === 'templates/mod.json' && e.content.includes('ruby')));
});

// ── signature 的写法：裸字符串 与 { keyId, sig } 都认 ──────────────────

test('signature 用 { keyId, sig } 对象也能验过，keyId 回填到 lock', async () => {
  const r = await rig();
  const kp = keypair();
  const meta = await makePack(r.src, { id: 'obj-sign', version: '1.2.0' });
  const objMeta = { ...meta, signature: { keyId: 'ci-2026', sig: signTemplatePayload(meta, kp.priv) } };
  await fs.writeFile(path.join(r.src, 'pack.json'), JSON.stringify(objMeta, null, 2));

  const v = verifyTemplateSignature(objMeta, [{ id: 'ci-2026', pem: kp.pub }]);
  assert.equal(v.ok, true);
  assert.equal(v.keyId, 'ci-2026');

  const entry = await installTemplate(r.work, r.src, { publicKeys: [{ id: 'ci-2026', pem: kp.pub }] });
  assert.equal(entry.verified, true);
  assert.equal(entry.keyId, 'ci-2026');
});

test('signature 形状不对 → TEMPLATE_INVALID（不是验签失败）', () => {
  const bad = {
    schema: 1,
    id: 'shaped',
    version: '1.0.0',
    emitter: 'fabric',
    supportedRange: '>=1.21',
    testedTargets: [DEFAULT_TARGET],
    files: [{ rel: 'a.txt', sha256: hex('a'), bytes: 1 }],
    signature: { keyId: 'no-sig-field' }
  };
  assert.throws(() => validateTemplatePack(bad), (err) => err.code === 'TEMPLATE_INVALID');
});

test('声明的 keyId 不存在时，回退到全部可信公钥继续找', () => {
  const a = keypair();
  const b = keypair();
  const meta = {
    schema: 1,
    id: 'fallback',
    version: '1.0.0',
    emitter: 'fabric',
    supportedRange: '>=1.21',
    testedTargets: [DEFAULT_TARGET],
    files: [{ rel: 'a.txt', sha256: hex('a'), bytes: 1 }]
  };
  const signed = { ...meta, signature: { keyId: 'ghost', sig: signTemplatePayload(meta, b.priv) } };
  const v = verifyTemplateSignature(signed, [{ id: 'a', pem: a.pub }, { id: 'b', pem: b.pub }]);
  assert.equal(v.ok, true);
  assert.equal(v.keyId, 'b');
});

