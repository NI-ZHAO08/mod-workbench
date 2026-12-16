// paths.ts — 路径监狱（方案 §7.3 六步 + §11「四」的「不存在段不抛 realpath」）
// 这一层守的是「生成器绝不把文件写到工程目录之外」，也是 zip 解包时的唯一防线。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { createJail, safeRelPath } from '../src/index.ts';

const codeOf = (err) => err && typeof err === 'object' ? err.code ?? err.message : String(err);

async function box() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-jail-'));
  return { dir, done: () => fs.rm(dir, { recursive: true, force: true }) };
}

test('safeRelPath：正常相对路径，反斜杠归一并去掉空段与 .', () => {
  assert.equal(safeRelPath('a/b.txt'), 'a/b.txt');
  assert.equal(safeRelPath('a\\b\\c.txt'), 'a/b/c.txt');
  assert.equal(safeRelPath('./src//main/./A.java'), 'src/main/A.java');
  assert.equal(safeRelPath('单文件.json'), '单文件.json');
});

test('safeRelPath：绝对路径、盘符、.. 一律拒绝', () => {
  assert.throws(() => safeRelPath('/etc/passwd'), /拒绝绝对路径/);
  assert.throws(() => safeRelPath('C:\\Windows\\x.dll'), /拒绝绝对路径/);
  assert.throws(() => safeRelPath('d:/x'), /拒绝绝对路径/);
  assert.throws(() => safeRelPath('../outside.txt'), /拒绝目录穿越/);
  assert.throws(() => safeRelPath('a/../../b'), /拒绝目录穿越/);
  assert.throws(() => safeRelPath('a\\..\\b'), /拒绝目录穿越/);
});

test('createJail：工程目录不存在时自己建出来（§11 四，不许抛 realpath ENOENT）', async () => {
  const b = await box();
  try {
    const root = path.join(b.dir, 'x', 'y', 'proj');
    const jail = await createJail(root);
    assert.equal(jail.root, await fs.realpath(root));
    assert.ok((await fs.stat(root)).isDirectory());
  } finally {
    await b.done();
  }
});

test('createJail.resolve：正常相对路径映射到 root 下', async () => {
  const b = await box();
  try {
    const jail = await createJail(b.dir);
    const abs = await jail.resolve('src/main/A.java');
    assert.equal(abs, path.join(jail.root, 'src', 'main', 'A.java'));
    assert.equal(await jail.resolve('a\\b.txt'), path.join(jail.root, 'a', 'b.txt'));
  } finally {
    await b.done();
  }
});

test('createJail.resolve：空串、. 段、绝对路径、.. 全部 PATH_ESCAPE', async () => {
  const b = await box();
  try {
    const jail = await createJail(b.dir);
    for (const bad of ['', '.', './', '  ', '/etc/passwd', 'C:\\x', '..', '../x', 'a/../../b', 'a/..']) {
      await assert.rejects(jail.resolve(bad), (err) => codeOf(err) === 'PATH_ESCAPE', `${JSON.stringify(bad)} 应被拒`);
    }
  } finally {
    await b.done();
  }
});

test('createJail.resolve：中间目录还不存在不抛错（剩余段视为待创建）', async () => {
  const b = await box();
  try {
    const jail = await createJail(b.dir);
    const abs = await jail.resolve('deep/nested/never/created/file.txt');
    assert.equal(abs, path.join(jail.root, 'deep', 'nested', 'never', 'created', 'file.txt'));
    assert.equal(await fs.stat(abs).then(() => true, () => false), false);
  } finally {
    await b.done();
  }
});

test('createJail.resolve：路径里有符号链接段 → PATH_ESCAPE，绝不跟进制', async (t) => {
  const b = await box();
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'modwork-outside-'));
  try {
    const jail = await createJail(path.join(b.dir, 'proj'));
    await fs.symlink(outside, path.join(jail.root, 'link'), 'junction').catch(() => null);
    const made = await fs.lstat(path.join(jail.root, 'link')).then((s) => s.isSymbolicLink(), () => false);
    if (!made) {
      t.diagnostic('本机无法创建符号链接（需开发者模式/管理员），跳过该分支');
      return;
    }
    await assert.rejects(jail.resolve('link/evil.txt'), (err) => codeOf(err) === 'PATH_ESCAPE');
  } finally {
    await fs.rm(outside, { recursive: true, force: true });
    await b.done();
  }
});
