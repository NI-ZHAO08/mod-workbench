// artifact.ts — 产物定位与校验（方案 §3：modworkArtifact → build/modwork/artifact.json）
// 关键在「绝不能把 sources/dev/api 版 jar 当产物」：只认 artifact.json 明确写下的那一个，
// 并且要一路校验到 jar 内的 fabric.mod.json / mods.toml。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseArtifactJson, readArtifact, verifyArtifact, ARTIFACT_REL } from '../src/index.ts';

/** 造一个 store 模式的最小 zip（jar 只是 zip；读取端不校验 CRC，填 0 足够）。 */
function makeJar(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  const names = Object.keys(files);
  for (const name of names) {
    const nameBuf = Buffer.from(name, 'utf8');
    const data = Buffer.from(files[name], 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8); // store
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 10); // store
    cd.writeUInt32LE(data.length, 20);
    cd.writeUInt32LE(data.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    centrals.push(cd, nameBuf);

    offset += 30 + nameBuf.length + data.length;
  }
  const cdBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(names.length, 8);
  eocd.writeUInt16LE(names.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cdBuf, eocd]);
}

async function project(files = {}) {
  const box = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-artifact-'));
  const root = path.join(box, 'proj');
  await fs.mkdir(root, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, content);
  }
  return { root, done: () => fs.rm(box, { recursive: true, force: true }) };
}

const writeArtifact = async (root, patch) => {
  const abs = path.join(root, ARTIFACT_REL);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, JSON.stringify({ task: 'modworkArtifact', path: 'build/libs/demo.jar', modId: 'demo', version: '0.1.0', ...patch }));
};

test('parseArtifactJson：四个必需字段缺一不可', () => {
  const ok = parseArtifactJson(JSON.stringify({ task: 'modworkArtifact', path: 'build/libs/a.jar', modId: 'demo', version: '0.1.0' }));
  assert.deepEqual(ok, { task: 'modworkArtifact', path: 'build/libs/a.jar', modId: 'demo', version: '0.1.0' });

  assert.throws(() => parseArtifactJson('{ 不是 JSON'), /不是合法 JSON/);
  for (const key of ['task', 'path', 'modId', 'version']) {
    const o = { task: 't', path: 'p', modId: 'm', version: 'v' };
    delete o[key];
    assert.throws(() => parseArtifactJson(JSON.stringify(o)), new RegExp(`缺少字段 ${key}`));
    assert.throws(() => parseArtifactJson(JSON.stringify({ ...o, [key]: '   ' })), new RegExp(`缺少字段 ${key}`));
  }
});

test('readArtifact：没有 artifact.json 时返回 null（不是抛错）', async () => {
  const p = await project();
  try {
    assert.equal(await readArtifact(p.root), null);
    assert.equal(ARTIFACT_REL, 'build/modwork/artifact.json');
  } finally {
    await p.done();
  }
});

test('verifyArtifact：没有 artifact.json → ARTIFACT_MISSING', async () => {
  const p = await project();
  try {
    const r = await verifyArtifact(p.root);
    assert.equal(r.ok, false);
    assert.equal(r.artifact, null);
    assert.deepEqual(r.diagnostics.map((d) => d.code), ['ARTIFACT_MISSING']);
    assert.equal(r.diagnostics[0].rel, ARTIFACT_REL);
  } finally {
    await p.done();
  }
});

test('verifyArtifact：path 指向工程外 → ARTIFACT_ESCAPE', async () => {
  const p = await project();
  try {
    await writeArtifact(p.root, { path: '../../evil.jar' });
    const r = await verifyArtifact(p.root);
    assert.equal(r.ok, false);
    assert.deepEqual(r.diagnostics.map((d) => d.code), ['ARTIFACT_ESCAPE']);
  } finally {
    await p.done();
  }
});

test('verifyArtifact：jar 不存在 → ARTIFACT_NOT_FOUND；空文件 → ARTIFACT_EMPTY', async () => {
  const p = await project();
  try {
    await writeArtifact(p.root);
    let r = await verifyArtifact(p.root);
    assert.deepEqual(r.diagnostics.map((d) => d.code), ['ARTIFACT_NOT_FOUND']);

    await fs.mkdir(path.join(p.root, 'build/libs'), { recursive: true });
    await fs.writeFile(path.join(p.root, 'build/libs/demo.jar'), Buffer.alloc(0));
    r = await verifyArtifact(p.root);
    assert.deepEqual(r.diagnostics.map((d) => d.code), ['ARTIFACT_EMPTY']);
    assert.equal(r.sizeBytes, 0);
  } finally {
    await p.done();
  }
});

test('verifyArtifact：不是 zip → ARTIFACT_UNREADABLE；zip 里没有 meta → ARTIFACT_NO_META', async () => {
  const p = await project();
  try {
    await writeArtifact(p.root);
    await fs.mkdir(path.join(p.root, 'build/libs'), { recursive: true });

    await fs.writeFile(path.join(p.root, 'build/libs/demo.jar'), Buffer.from('这不是 zip，只是随便几个字节'));
    let r = await verifyArtifact(p.root);
    assert.deepEqual(r.diagnostics.map((d) => d.code), ['ARTIFACT_UNREADABLE']);

    await fs.writeFile(path.join(p.root, 'build/libs/demo.jar'), makeJar({ 'README.txt': 'hi' }));
    r = await verifyArtifact(p.root);
    assert.deepEqual(r.diagnostics.map((d) => d.code), ['ARTIFACT_NO_META']);
  } finally {
    await p.done();
  }
});

test('verifyArtifact：fabric jar 正常 → ok，meta 来自 fabric.mod.json', async () => {
  const p = await project();
  try {
    await writeArtifact(p.root);
    await fs.mkdir(path.join(p.root, 'build/libs'), { recursive: true });
    await fs.writeFile(
      path.join(p.root, 'build/libs/demo.jar'),
      makeJar({ 'fabric.mod.json': JSON.stringify({ id: 'demo', version: '0.1.0', schemaVersion: 1 }) }),
    );
    const r = await verifyArtifact(p.root, { modId: 'demo', version: '0.1.0' });
    assert.equal(r.ok, true);
    assert.equal(r.meta.modId, 'demo');
    assert.equal(r.meta.version, '0.1.0');
    assert.equal(r.meta.source, 'fabric.mod.json');
    assert.ok(r.sizeBytes > 0);
    assert.deepEqual(r.diagnostics, []);
  } finally {
    await p.done();
  }
});

test('verifyArtifact：forge jar 走 META-INF/*.mods.toml', async () => {
  const p = await project();
  try {
    await writeArtifact(p.root);
    await fs.mkdir(path.join(p.root, 'build/libs'), { recursive: true });
    await fs.writeFile(
      path.join(p.root, 'build/libs/demo.jar'),
      makeJar({ 'META-INF/neoforge.mods.toml': 'modId="demo"\nversion="0.1.0"\n' }),
    );
    const r = await verifyArtifact(p.root);
    assert.equal(r.ok, true);
    assert.equal(r.meta.source, 'META-INF/neoforge.mods.toml');
  } finally {
    await p.done();
  }
});

test('verifyArtifact：artifact.json 与 jar 对不上 → META_MISMATCH；与期望对不上 → ID/VERSION_MISMATCH', async () => {
  const p = await project();
  try {
    await writeArtifact(p.root, { modId: 'other' });
    await fs.mkdir(path.join(p.root, 'build/libs'), { recursive: true });
    await fs.writeFile(
      path.join(p.root, 'build/libs/demo.jar'),
      makeJar({ 'fabric.mod.json': JSON.stringify({ id: 'demo', version: '0.2.0' }) }),
    );
    let r = await verifyArtifact(p.root, { modId: 'demo', version: '0.1.0' });
    assert.equal(r.ok, false);
    assert.deepEqual(r.diagnostics.map((d) => d.code), ['ARTIFACT_META_MISMATCH', 'ARTIFACT_VERSION_MISMATCH']);

    await writeArtifact(p.root, { modId: 'demo', version: '0.1.0' });
    r = await verifyArtifact(p.root, { modId: 'nope' });
    assert.deepEqual(r.diagnostics.map((d) => d.code), ['ARTIFACT_ID_MISMATCH']);
  } finally {
    await p.done();
  }
});
