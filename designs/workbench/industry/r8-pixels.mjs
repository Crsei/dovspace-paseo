import { sha256 } from "@noble/hashes/sha2.js";

// Pixel coordinates in results always refer to the decoded, oriented image.
// Bound the working grid so detection takes linear time and memory per image.
const edge = 1024;
const maxImages = 40;
const limit = 48;
export const defaults = { level: 36, area: 8, polarity: "both", reference: -1 };
export const types = ["待定", "划痕", "点蚀", "污点", "缺口", "其他"];

function integral(gray, width, height) {
  const sums = new Uint32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let sum = 0;
    for (let x = 0; x < width; x++) {
      sum += gray[y * width + x];
      const at = y * (width + 1) + x + 1;
      sums[at + width + 1] = sums[at] + sum;
    }
  }
  return sums;
}

function fill(mask, queue, width, height, i) {
  queue[0] = i;
  let head = 0,
    length = 1,
    x0 = width,
    y0 = height,
    x1 = 0,
    y1 = 0,
    peak = mask[i];
  mask[i] = 0;
  while (head < length) {
    const p = queue[head++];
    const x = p % width,
      y = Math.floor(p / width);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
    for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row++) {
      for (let col = Math.max(0, x - 1); col <= Math.min(width - 1, x + 1); col++) {
        const offset = row * width + col;
        if (!mask[offset]) continue;
        peak = Math.max(peak, mask[offset]);
        queue[length++] = offset;
        mask[offset] = 0;
      }
    }
  }
  return { length, x0, y0, x1, y1, peak };
}

function components(mask, width, height, area) {
  // Flood fill 8-connected foreground. Zero each pixel before enqueuing it.
  const queue = new Uint32Array(mask.length);
  const found = [];
  let count = 0;
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i]) continue;
    const { length, x0, y0, x1, y1, peak } = fill(mask, queue, width, height, i);
    if (length < area) continue;
    count++;
    if (found.length === limit && length <= found.at(-1).pixels) continue;
    const hit = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, pixels: length, peak };
    const pos = found.findIndex((v) => v.pixels < length);
    found.splice(pos === -1 ? found.length : pos, 0, hit);
    if (found.length > limit) found.pop();
  }
  return { hits: found, count };
}

export function detect(image, settings, reference = null) {
  const { width, height, gray, originalWidth = width, originalHeight = height } = image;
  if (
    reference &&
    (reference.width !== width ||
      reference.height !== height ||
      (reference.originalWidth ?? width) !== originalWidth ||
      (reference.originalHeight ?? height) !== originalHeight)
  )
    return null;
  const { level, polarity, area } = settings;
  const sums = reference ? null : integral(gray, width, height);
  const mask = new Uint8Array(gray.length);
  const stride = width + 1;
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - 8),
      bottom = Math.min(height, y + 9);
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let delta;
      if (reference) delta = gray[i] - reference.gray[i];
      else {
        const left = Math.max(0, x - 8),
          right = Math.min(width, x + 9);
        const sum =
          sums[bottom * stride + right] -
          sums[top * stride + right] -
          sums[bottom * stride + left] +
          sums[top * stride + left];
        delta = gray[i] - Math.round(sum / ((right - left) * (bottom - top)));
      }
      let residual = Math.abs(delta);
      if (polarity === "dark") residual = -delta;
      if (polarity === "light") residual = delta;
      if (residual >= level) mask[i] = residual;
    }
  }
  const result = components(mask, width, height, area);
  for (const box of result.hits) {
    const right = Math.ceil(((box.x + box.w) * originalWidth) / width);
    const bottom = Math.ceil(((box.y + box.h) * originalHeight) / height);
    box.x = Math.floor((box.x * originalWidth) / width);
    box.y = Math.floor((box.y * originalHeight) / height);
    box.w = right - box.x;
    box.h = bottom - box.y;
  }
  return result;
}

// Smoothly shaded brushed metal coupons. The detector sees only grayscale
// pixels and has no access to the rules used to make these training images.
function coupon(i) {
  const width = 752,
    height = 442;
  const gray = new Uint8ClampedArray(width * height);
  let seed = 17 + i;
  const sample = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const r = (x, y, a, b) => Math.hypot(x - a, y - b);
  for (let y = 0; y < height; y++) {
    const grain = 13 * (sample() - 0.5);
    for (let x = 0; x < width; x++) {
      let value =
        143 +
        53 * Math.cos((x - y * 0.65) / 112) +
        15 * Math.sin(y * 0.06) +
        grain +
        12 * (sample() - 0.5);
      if (i === 0) {
        if (
          x > 208 &&
          x < 474 &&
          Math.abs(y - 315 + (x - 208) * 0.52 - Math.sin(x / 18) * 1.8) < 1.9
        )
          value *= 0.3;
        if (r(x, y, 536, 124) < 8 + sample()) value *= 0.27;
      }
      if (i === 2 && r(x, y, 230, 155) < 6) value += 115;
      if (i === 3 && r(x, y, 452, 249) < 23) value -= 24;
      if (i === 4 && r(x, y, 243, 274) < 4) value *= 0.25;
      gray[y * width + x] = value;
    }
  }
  return { width, height, gray };
}

// Cache local file handles and small analysis grids in memory only. An object
// URL is generated only for the selected image and revoked when switching.
const cache = new Map();
let shown;
export function clearImageUrl() {
  if (shown) URL.revokeObjectURL(shown.url);
  shown = null;
}
function keep(key, image) {
  cache.delete(key);
  cache.set(key, image);
  if (cache.size > maxImages + 5) cache.delete(cache.keys().next().value);
}
export function imageFor(key) {
  if (!cache.has(key) && /^sample-[0-4]$/.test(key)) keep(key, coupon(Number(key.at(-1))));
  return cache.get(key);
}

function asCanvas(image) {
  const { width, height, gray } = image;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const pixels = ctx.createImageData(width, height);
  for (let i = 0; i < gray.length; i++) {
    const v = gray[i],
      p = i * 4;
    pixels.data[p] = v * 0.93;
    pixels.data[p + 1] = v;
    pixels.data[p + 2] = Math.min(255, v * 1.07);
    pixels.data[p + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

export function preview(key, small = false) {
  if (typeof document === "undefined") return "";
  const image = imageFor(key);
  if (!image) return "";
  if (small && image.thumb) return image.thumb;
  if (!small && image.file) {
    if (shown?.key !== key) {
      clearImageUrl();
      shown = { key, url: URL.createObjectURL(image.file) };
    }
    return shown.url;
  }
  if (!image.display) {
    const canvas = asCanvas(image);
    image.thumb = thumb(canvas);
    image.display = canvas.toDataURL("image/png");
  }
  if (small) return image.thumb;
  return image.display;
}

function thumb(canvas) {
  const crop = document.createElement("canvas");
  crop.width = 96;
  crop.height = 64;
  const ctx = crop.getContext("2d");
  const scale = Math.min(96 / canvas.width, 64 / canvas.height);
  const w = canvas.width * scale,
    h = canvas.height * scale;
  ctx.drawImage(canvas, (96 - w) / 2, (64 - h) / 2, w, h);
  return crop.toDataURL("image/jpeg", 0.8);
}

// A moving format can show a different frame from the one analyzed. Skip
// whole PNG and WebP chunks when looking for an animation declaration.
export function animated(bytes, webp) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = webp ? 12 : 8;
  while (pos + 8 <= bytes.length) {
    const type = data.getUint32(pos + (webp ? 0 : 4));
    if (type === 0x6163544c || type === 0x414e494d || type === 0x414e4d46) return true; // acTL / ANIM / ANMF
    if (!webp && type === 0x49444154) return false; // IDAT
    const length = data.getUint32(pos + (webp ? 4 : 0), webp);
    pos += webp ? 8 + length + (length % 2) : 12 + length;
  }
  return false;
}
async function decode(file) {
  if (!file.size || file.size > 48 * 1024 * 1024)
    throw Error("单张图片须在 48 MiB 以内且包含图像内容。");
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const matches = (offset, ...codes) => codes.every((code, i) => header[i + offset] === code);
  const png = matches(0, 137, 80, 78, 71, 13, 10, 26, 10);
  const webp = matches(0, 82, 73, 70, 70) && matches(8, 87, 69, 66, 80);
  if (!png && !webp && !matches(0, 255, 216, 255))
    throw Error("请选择 PNG、JPEG 或 WebP 静态图片。");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if ((png || webp) && animated(bytes, webp)) throw Error("检测只接受静态图像，请先导出单帧。");
  const digest = crypto.subtle
    ? new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
    : sha256(bytes);
  const key = Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("");
  let source;
  try {
    source = await createImageBitmap(file);
  } catch {
    throw Error("图片解码失败，请检查文件或重新导出。");
  }
  try {
    const { width: originalWidth, height: originalHeight } = source;
    if (!originalWidth || !originalHeight || originalWidth * originalHeight > 48000000)
      throw Error("图片超过 4800 万像素，请裁剪后导入。");
    const scale = Math.min(1, edge / Math.max(originalWidth, originalHeight));
    const width = Math.max(1, Math.round(originalWidth * scale));
    const height = Math.max(1, Math.round(originalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const gray = new Uint8Array(width * height);
    for (let i = 0; i < gray.length; i++) {
      const j = i * 4;
      gray[i] = (77 * rgba[j] + 150 * rgba[j + 1] + 29 * rgba[j + 2]) >> 8;
    }
    return { key, file, gray, width, height, originalWidth, originalHeight, thumb: thumb(canvas) };
  } finally {
    source.close();
  }
}

export function runDetector(items, settings) {
  const baseline = items[settings.reference];
  const ref = baseline ? imageFor(baseline.key) : null;
  if (baseline && !ref) return false;
  const images = items.map((row) => imageFor(row.key));
  if (images.some((image) => !image)) return false;
  for (const [i, image] of images.entries()) {
    const row = items[i];
    row.reference = baseline === row;
    row.result = row.reference ? null : detect(image, settings, ref);
  }
  return true;
}

function createRow(key, name) {
  const image = imageFor(key);
  return {
    key,
    name,
    width: image.originalWidth ?? image.width,
    height: image.originalHeight ?? image.height,
    cols: image.width,
    rows: image.height,
    good: false,
    boxes: [],
    note: "",
  };
}

function makeBatch(labels, prepared) {
  const items = labels.map(({ key, name }) => createRow(key, name));
  const settings = { ...defaults };
  if (prepared)
    items.forEach((item, index) => {
      item.result = prepared[index];
    });
  else runDetector(items, settings);
  return {
    items,
    settings,
    draft: { ...settings },
    index: 0,
    filter: "all",
    active: -1,
    hit: 0,
    kind: 1,
    show: true,
    zoom: false,
    drawing: false,
    message: "",
  };
}
export function samples() {
  return makeBatch(
    Array.from({ length: 5 }, (_, i) => ({
      key: "sample-" + i,
      name: "试片 " + String(i + 1).padStart(2, "0"),
    })),
  );
}

export async function readBatch(files, action, state) {
  if (!files.length || files.length > maxImages) throw Error("每批可选择 1 至 40 张图片。");
  const loaded = [],
    prepared = [];
  for (const file of files) {
    const result = await decode(file);
    if (loaded.some((image) => image.key === result.key))
      throw Error("批次中含内容相同的图片，请先去重。");
    if (action === "relink" && !state.scan?.items.some((row) => row.key === result.key))
      throw Error("图像摘要与原批次不符，已保留标注。请重新选择原图。");
    // Interleave analysis with file decoding instead of blocking one long
    // browser turn on all of a large batch. Commit only after every file fits.
    if (action !== "relink") prepared.push(detect(result, defaults));
    loaded.push(result);
  }
  for (const item of loaded) keep(item.key, item);
  if (action === "relink")
    return { action: "qa-relinked", message: `已关联 ${files.length} 张原图` };
  const batch = makeBatch(
    loaded.map(({ key, file }) => ({ key, name: file.name })),
    prepared,
  );
  return {
    action: "qa-imported",
    value: JSON.stringify(batch),
    message: `已检测 ${files.length} 张图片`,
  };
}
