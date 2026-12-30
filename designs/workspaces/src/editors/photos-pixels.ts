import { download } from "../ui";
import { buffer, layer, render, type Layer, type Project, type Tune } from "./photos-engine";

export const pixelEffects = [
  "Sharpen",
  "Add monochromatic noise",
  "Mosaic / pixelate",
  "Emboss",
  "Posterize",
  "Threshold",
];

export function pixelFilter(ctx: CanvasRenderingContext2D, tune: Tune) {
  const { width: w, height: h } = ctx.canvas;
  if (!pixelEffects.some((name) => tune[name])) return;
  const im = ctx.getImageData(0, 0, w, h),
    pixels = im.data;
  const source = pixels.slice();
  const sharp = (tune.Sharpen || 0) / 100;
  const block = Math.max(1, Math.round(tune["Mosaic / pixelate"] || 1));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const noise =
        ((Math.imul(i + 1, 2654435761) >>> 0) / 4294967296 - 0.5) *
        (tune["Add monochromatic noise"] || 0);
      for (let ch = 0; ch < 3; ch++) {
        const j = i + ch;
        let v = source[j] + noise;
        if (block > 1) v = source[((y - (y % block)) * w + x - (x % block)) * 4 + ch];
        if (tune.Emboss && x && y) v = 128 + (source[j] - source[j - w * 4 - 4]) * 2;
        if (sharp && x && y && x < w - 1 && y < h - 1)
          v +=
            sharp * (4 * v - source[j + 4] - source[j - 4] - source[j + w * 4] - source[j - w * 4]);
        if (tune.Posterize) v = Math.round(v / 64) * 64;
        if (tune.Threshold) v = v >= tune.Threshold ? 255 : 0;
        pixels[j] = v;
      }
    }
  ctx.putImageData(im, 0, 0);
}

export function raster(p: Project, layers: Layer[], title: string) {
  const c = buffer(p.width, p.height);
  render(c.getContext("2d")!, { ...p, layers }, buffer(1, 1));
  return layer(title, "Image", { w: p.width, h: p.height, image: c.toDataURL("image/webp", 0.95) });
}

// PSD v1 with a flattened RGB composite and one extra alpha channel.
// Editable masks, text and brush paths are stored separately in the project file.
export function exportPSD(canvas: HTMLCanvasElement, title: string) {
  const { width, height } = canvas,
    n = width * height;
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, width, height).data;
  const bytes = new Uint8Array(40 + n * 4);
  const header = new DataView(bytes.buffer);
  header.setUint32(0, 0x38425053);
  header.setUint16(4, 1);
  header.setUint16(12, 4);
  header.setUint32(14, height);
  header.setUint32(18, width);
  header.setUint16(22, 8);
  header.setUint16(24, 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) bytes[40 + n * c + i] = pixels[i * 4 + c];
  download(title + ".psd", new Blob([bytes], { type: "image/vnd.adobe.photoshop" }));
}

function size(v: number) {
  return Number.isFinite(v) && v > 0 && v <= 4096;
}
export function projectOK(p: Project) {
  return (
    typeof p.name === "string" &&
    size(p.width) &&
    size(p.height) &&
    Array.isArray(p.log) &&
    Array.isArray(p.layers) &&
    !!p.layers.length &&
    p.layers.length <= 150 &&
    p.layers.every(
      (l) =>
        size(l.w) &&
        size(l.h) &&
        typeof l.title === "string" &&
        typeof l.id === "string" &&
        l.tune &&
        Array.isArray(l.marks) &&
        l.marks.every((m) => Array.isArray(m.points) && m.points.length > 0) &&
        (!l.image ||
          /^(data:image\/(webp|png|jpeg);base64,|\/media\/[a-z-]+\.webp$)/.test(l.image)),
    )
  );
}
