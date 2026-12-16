// texture.js —— 由 0.1.0 发行包 renderer bundle 反编译恢复（apps/web/js 原样拆分）。
// apps/web/js/texture.js
import {isGear,gearIcon} from '../../../packages/core/src/equipment.js';
var SIZE = 16;
function hash(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h >>>= 0;
    h ^= h >> 17;
    h ^= h << 5;
    h >>>= 0;
    return h / 4294967296;
  };
}
function shade(hex, amount) {
  if (Array.isArray(hex)) hex = "#" + hex.map(v => Number(v).toString(16).padStart(2, "0")).join("");
  if (typeof hex !== "string") hex = "#709a62";
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, (n >> 16 & 255) + amount));
  const g = Math.min(255, Math.max(0, (n >> 8 & 255) + amount));
  const b = Math.min(255, Math.max(0, (n & 255) + amount));
  return `rgb(${r},${g},${b})`;
}
function pixelTexture(color, seed, shape = "gem") {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  const rnd = hash(seed);
  if (shape === "sword") {
    for (let i = 3; i < 13; i++) {
      ctx.fillStyle = shade(color, Math.floor(rnd() * 40) - 20);
      ctx.fillRect(i, 14 - i, 2, 2);
    }
    ctx.fillStyle = "#4a3b2a";
    ctx.fillRect(2, 11, 4, 2);
    ctx.fillStyle = "#2f2a22";
    ctx.fillRect(1, 13, 3, 2);
    return canvas.toDataURL();
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const edge = x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1;
      const n = Math.floor(rnd() * 34) - 17;
      ctx.fillStyle = edge ? shade(color, -70) : shade(color, n);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = shade(color, 60);
    ctx.fillRect(3 + Math.floor(rnd() * 6), 3 + Math.floor(rnd() * 6), 1, 1);
  }
  return canvas.toDataURL();
}
function pixelTextureFromCells(pixels) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const image = ctx.createImageData(SIZE, SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const value = pixels[i];
    if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?$/.test(value)) continue;
    const hex = value.slice(1);
    image.data[i * 4] = parseInt(hex.slice(0, 2), 16);
    image.data[i * 4 + 1] = parseInt(hex.slice(2, 4), 16);
    image.data[i * 4 + 2] = parseInt(hex.slice(4, 6), 16);
    image.data[i * 4 + 3] = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) : 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}
var cache = /* @__PURE__ */ new Map();
function textureFor(node) {
  if(isGear(node) && !node.texturePixels) node={...node,texturePixels:gearIcon(node)};
  const hasPixels = Array.isArray(node.texturePixels) && node.texturePixels.length === SIZE * SIZE;
  const key = `${node.id}:${node.color}:${node.shape ?? "gem"}:${hasPixels ? node.texturePixels.join(";") : "default"}`;
  if (!cache.has(key)) {
    for (const oldKey of cache.keys()) if (oldKey.startsWith(`${node.id}:`)) cache.delete(oldKey);
    cache.set(key, hasPixels ? pixelTextureFromCells(node.texturePixels) : pixelTexture(node.color, node.id, node.shape ?? "gem"));
  }
  return cache.get(key);
}

export {
  textureFor,
};
