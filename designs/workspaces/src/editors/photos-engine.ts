import { pixelFilter, pixelEffects } from "./photos-pixels";
import { garden, skater } from "./photos-art";
import { download, notify } from "../ui";

type Context = CanvasRenderingContext2D;
export const media = (key: string) => "/media/" + key + ".webp";
export const uid = () => crypto.randomUUID() as string;
export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };
export type Mark = {
  tool: string;
  color: string;
  size: number;
  alpha: number;
  soft: number;
  grain: number;
  style: string;
  points: Point[];
  clip?: Box;
  path?: Point[];
  mirror: boolean;
  inverse?: boolean;
  source?: Point;
};
export type Tune = Record<string, number>;
export type Layer = Box & {
  id: string;
  title: string;
  kind: string;
  image?: string;
  text?: string;
  color: string;
  font: number;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  opacity: number;
  blend: GlobalCompositeOperation;
  hidden?: boolean;
  locked?: boolean;
  lockPixels?: boolean;
  lockPosition?: boolean;
  lockAlpha?: boolean;
  clipping?: boolean;
  radius?: number;
  bold?: boolean;
  italic?: boolean;
  family?: string;
  align?: CanvasTextAlign;
  maskMarks?: Mark[];
  maskInverted?: boolean;
  mask?: "top" | "bottom" | "round" | "full";
  maskOff?: boolean;
  density: number;
  feather: number;
  marks: Mark[];
  tune: Tune;
};
export interface Project {
  layers: Layer[];
  name: string;
  width: number;
  height: number;
  paper: string;
  texture: number;
  log: string[];
}
export function layer(title: string, kind: string, opts: Partial<Layer> = {}): Layer {
  return {
    title,
    id: uid(),
    kind,
    w: 1800,
    h: 1200,
    x: 0,
    y: 0,
    color: "#ffffff",
    font: 64,
    rotation: 0,
    flipX: false,
    flipY: false,
    opacity: 100,
    blend: "source-over",
    density: 100,
    feather: 6,
    marks: [],
    tune: {},
    ...opts,
  };
}
function type(
  title: string,
  text: string,
  x: number,
  y: number,
  w: number,
  font: number,
  color = "#ffffff",
) {
  return layer(title, "Text", {
    text,
    x,
    y,
    w,
    h: Math.round(font * 1.15 * text.split("\n").length),
    font,
    color,
  });
}
export function project(slug: string): Project {
  const base = {
    width: 1800,
    height: 1200,
    paper: "#faf5e8",
    texture: 25,
    log: ["Opened project"],
  };
  if (slug === "layer-painting")
    return {
      ...base,
      name: "Flower garden, Bermuda",
      layers: [
        layer("Flowers", "Flowers"),
        layer("House and garden", "Garden"),
        layer("Sky and sea", "Pixels"),
        layer("First washes", "Fill", { color: "#f0eadb", locked: true }),
      ],
    };
  if (slug === "image-studio")
    return {
      ...base,
      name: "Low tide",
      layers: [
        type("Footer", "Tide tables   ·   Autumn issue    ·    No. 04", 103, 1102, 770, 19),
        type(
          "Subtitle",
          "S A N D ,   S A L T   A N D   T H E   L A S T   L I G H T",
          104,
          1052,
          780,
          19,
        ),
        type("Title", "Low tide", 99, 838, 930, 184, "#fff6e9"),
        layer("Warm grade", "Fill", { color: "#ffe7bf", opacity: 27, blend: "soft-light" }),
        layer("Sun bloom", "Glow", { color: "#ffeaae", opacity: 42, blend: "screen" }),
        layer("Sky reflection", "Shade", {
          mask: "bottom",
          opacity: 92,
        }),
        layer("Evening sky", "Sky detail", {
          image: media("sea"),
          h: 306,
          blend: "overlay",
          opacity: 90,
          mask: "top",
        }),
        layer("Sand flats", "Image", {
          image: media("sea"),
          tune: { Saturation: -66, Contrast: 13 },
        }),
      ],
    };
  return {
    ...base,
    name: "Concrete dusk",
    height: 1350,
    layers: [
      type("Website", "studio.example", 75, 1220, 350, 26),
      layer("Footer rule", "Fill", { x: 75, y: 1184, w: 550, h: 2, opacity: 55 }),
      type("Supporting copy", "Ready for the next drop.\nBuilt for the ride.", 75, 1060, 600, 33),
      type("Brand", "W O R K S P A C E S", 1490, 1236, 258, 23),
      type("Studio logo", "◈", 1406, 1208, 72, 67),
      layer("Skater", "Skater", { mask: "full", w: 365, h: 457, x: 1117, y: 93 }),
      type("Headline", "Make your\nnext move.", 75, 105, 916, 171, "#0a1d21"),
      layer("Ground shade", "Shade", { mask: "full", h: 1350, opacity: 94 }),
      layer("Dusk glow", "Sky", { h: 1350 }),
      layer("Studio", "Image", { h: 1350, image: media("skate"), locked: true }),
    ],
  };
}

export function buffer(w: number, h: number) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el;
}
const images = new Map<string, HTMLImageElement>();
export async function load(src: string) {
  const cached = images.get(src);
  if (cached) return cached;
  const img = new Image();
  img.src = src;
  await img.decode();
  if (images.size > 26) images.delete(images.keys().next().value!);
  images.set(src, img);
  return img;
}
export async function importImage(file: File) {
  if (!file.type.startsWith("image/")) throw Error("Choose an image file");
  const img = await createImageBitmap(file);
  const size = Math.min(1, 1800 / Math.max(img.width, img.height));
  const el = buffer(Math.round(size * img.width), Math.round(size * img.height));
  el.getContext("2d")!.drawImage(img, 0, 0, el.width, el.height);
  img.close();
  return { src: el.toDataURL("image/webp", 0.86), width: el.width, height: el.height };
}
export function exportImage(
  canvas: HTMLCanvasElement | null,
  name: string,
  format = "png",
  quality = 92,
) {
  if (canvas)
    canvas.toBlob(
      (blob) => {
        if (blob) download(name + "." + format, blob);
        else notify("Export failed");
      },
      "image/" + format,
      quality / 100,
    );
}
export function cover(c: Context, img: HTMLImageElement | HTMLCanvasElement, w: number, h: number) {
  const f = Math.max(w / img.width, h / img.height);
  c.drawImage(
    img,
    (w - img.width * f) / 2,
    (h - img.height * f) / 2,
    img.width * f,
    img.height * f,
  );
}
export function filter(t: Tune) {
  const components: string[] = [];
  if (t.Exposure || t.Brightness)
    components.push("brightness(" + 2 ** ((t.Exposure || 0) + (t.Brightness || 0) / 100) + ")");
  if (t.Contrast) components.push("contrast(" + (100 + t.Contrast) + "%)");
  if (t.Saturation) components.push("saturate(" + (100 + t.Saturation) + "%)");
  if (t.Hue) components.push("hue-rotate(" + t.Hue + "deg)");
  if (t.Blur) components.push("blur(" + t.Blur + "px)");
  if (t.Invert) components.push("invert(1)");
  if (t.Sepia) components.push("sepia(" + t.Sepia + "%)");
  return components.join(" ") || "none";
}
export function paint(c: Context, mark: Mark, w: number, h: number) {
  const { points, size, style, tool, clip, color, source } = mark;
  const first = points[0],
    last = points.at(-1)!;
  c.save();
  if (clip) {
    c.beginPath();
    if (mark.path?.length) mark.path.forEach((p) => c.lineTo(p.x, p.y));
    else c.rect(clip.x, clip.y, clip.w, clip.h);
    if (mark.inverse) c.rect(0, 0, w, h);
    c.clip(mark.inverse ? "evenodd" : "nonzero");
  }
  if (mark.mirror) {
    c.save();
    c.translate(w, 0);
    c.scale(-1, 1);
    paint(c, { ...mark, mirror: false }, w, h);
    c.restore();
  }
  c.globalAlpha = mark.alpha;
  c.fillStyle = c.strokeStyle = color;
  c.lineCap = style === "Flat" ? "square" : "round";
  c.lineJoin = "round";
  c.lineWidth = size;
  if (tool === "Eraser" || tool === "Clear water") c.globalCompositeOperation = "destination-out";
  if (tool === "Dodge") {
    c.globalCompositeOperation = "screen";
    c.strokeStyle = "#ffffff";
    c.globalAlpha = 0.16;
  }
  if (tool === "Clone stamp" || tool === "Smudge" || tool === "Blend") {
    const snap = buffer(w, h);
    snap.getContext("2d")!.drawImage(c.canvas, 0, 0);
    const start = source || { x: first.x - size, y: first.y - size };
    if (tool !== "Clone stamp") {
      c.filter = "blur(" + Math.max(2, size / 6) + "px)";
      c.globalAlpha = 0.35;
    }
    points.forEach((p) => {
      c.save();
      c.beginPath();
      c.arc(p.x, p.y, size / 2, 0, Math.PI * 2);
      c.clip();
      const dx = tool === "Clone stamp" ? start.x - first.x : -5,
        dy = tool === "Clone stamp" ? start.y - first.y : -5;
      c.drawImage(
        snap,
        p.x + dx - size / 2,
        p.y + dy - size / 2,
        size,
        size,
        p.x - size / 2,
        p.y - size / 2,
        size,
        size,
      );
      c.restore();
    });
  } else if (tool === "Clear") c.clearRect(0, 0, w, h);
  else if (tool === "Stroke") c.strokeRect(clip?.x || 0, clip?.y || 0, clip?.w || w, clip?.h || h);
  else if (tool === "Fill") c.fillRect(0, 0, w, h);
  else if (tool === "Gradient") {
    const grad = c.createLinearGradient(first.x, first.y, last.x, last.y);
    grad.addColorStop(0, color);
    grad.addColorStop(1, color + "00");
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
  } else {
    c.beginPath();
    c.moveTo(first.x - 0.1, first.y);
    points.forEach((p) => c.lineTo(p.x, p.y));
    if (mark.soft > 0) c.filter = "blur(" + Math.min(20, mark.soft * 0.002 * size) + "px)";
    c.stroke();
    if (mark.grain || style === "Dry brush") {
      const count = Math.min(points.length, 125);
      c.filter = "none";
      c.globalAlpha *= 0.25;
      for (let i = 0; i < count; i++) {
        const p = points[Math.floor((i * points.length) / count)];
        for (let j = 0; j < mark.grain / 2; j++)
          c.fillRect(
            p.x + Math.sin(i * 317 + j * 31) * size * 0.52,
            p.y + Math.sin(i * 754 + j * 437) * size * 0.48,
            2,
            2,
          );
      }
    }
  }
  c.restore();
}
const artCache = new Map<string, HTMLCanvasElement>();
function backdrop(c: Context, l: Layer) {
  const w = l.w,
    h = l.h;
  c.fillStyle = l.color;
  if (l.image) {
    const image = images.get(l.image);
    if (image && l.kind === "Sky detail") {
      // Preserve the original horizon when working on the upper strip of the seascape.
      c.drawImage(
        image,
        0,
        0,
        image.width,
        Math.min(image.height, (image.width * h) / w),
        0,
        0,
        w,
        h,
      );
    } else if (image) cover(c, image, w, h);
  } else if (l.kind === "Garden" || l.kind === "Flowers") {
    let art = artCache.get(l.kind);
    if (!art) {
      art = buffer(1800, 1200);
      garden(art.getContext("2d")!, l.kind === "Flowers");
      artCache.set(l.kind, art);
    }
    c.drawImage(art, 0, 0, w, h);
  } else if (l.kind === "Skater") {
    c.save();
    c.scale(w / 365, h / 457);
    skater(c);
    c.restore();
  } else if (l.kind === "Text") {
    c.textBaseline = "top";
    const typeface = l.title === "Title" || l.italic ? "italic " : "";
    c.font =
      typeface +
      (l.title === "Headline" || l.bold ? "bold " : "") +
      l.font +
      "px " +
      (l.family || (l.title === "Title" ? "Georgia, serif" : "Arial, sans-serif"));
    c.textAlign = l.align || "left";
    l.text
      ?.split("\n")
      .forEach((line, i) =>
        c.fillText(
          line,
          l.align === "center" ? w / 2 : l.align === "right" ? w : 0,
          i * l.font * 1.08,
          w,
        ),
      );
  } else if (l.kind === "Fill") {
    c.beginPath();
    c.roundRect(0, 0, w, h, l.radius || 0);
    c.fill();
  } else if (l.kind === "Glow") {
    const g = c.createRadialGradient(w * 0.7, h * 0.3, 0, w * 0.7, h * 0.3, w * 0.45);
    g.addColorStop(0, l.color);
    g.addColorStop(1, l.color + "00");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  } else if (l.kind === "Sky" || l.kind === "Shade") {
    const sky = l.kind === "Sky",
      g = sky
        ? c.createLinearGradient(w * 0.18, 0, w * 0.3, h * 0.64)
        : c.createLinearGradient(0, h * 0.44, 0, h);
    if (sky) {
      g.addColorStop(0, "#80c6d5");
      g.addColorStop(0.55, "#f0d6c8");
      g.addColorStop(0.79, "#ffcd96ff");
      g.addColorStop(1, "#ffddaa00");
    } else {
      g.addColorStop(0, "#031a1d00");
      g.addColorStop(0.45, "#0a1d2c8a");
      g.addColorStop(0.89, "#06121ed9");
      g.addColorStop(1, "#06191ad0");
    }
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    if (sky) {
      const horizon = c.createLinearGradient(0, h * 0.46, 0, h * 0.98);
      horizon.addColorStop(0, "#152421ee");
      horizon.addColorStop(0.5, "#071614aa");
      horizon.addColorStop(1, "#050d0b66");
      c.fillStyle = horizon;
      c.beginPath();
      c.moveTo(0, h * 0.49);
      c.bezierCurveTo(w * 0.23, h * 0.47, w * 0.33, h * 0.58, w * 0.65, h * 0.495);
      c.lineTo(w, h * 0.495);
      c.lineTo(w, h);
      c.lineTo(0, h);
      c.fill();
      c.save();
      for (const x of [
        0.053, 0.098, 0.138, 0.186, 0.32, 0.355, 0.47, 0.5, 0.535, 0.77, 0.82, 0.93, 0.98,
      ]) {
        const height = 0.08 + (Math.cos(x * 70) + 1) * 0.026;
        c.save();
        c.translate(w * x, h * (x < 0.25 ? 0.5 : x < 0.6 ? 0.54 : 0.5));
        c.scale(height * w * 0.53, height * h);
        c.fillStyle = "#152623";
        c.beginPath();
        c.ellipse(0, -0.898, 0.079, 0.083, 0, 0, Math.PI * 2);
        c.fill();
        c.fillRect(-0.105, -0.827, 0.208, 0.398);
        c.strokeStyle = "#122621";
        c.lineJoin = "round";
        c.lineCap = "round";
        c.lineWidth = 0.087;
        c.beginPath();
        c.moveTo(-0.084, -0.758);
        c.lineTo(-0.14, -0.53);
        c.lineTo(-0.085, -0.38);
        c.moveTo(0.084, -0.748);
        c.lineTo(0.14, -0.53);
        c.lineTo(0.12, -0.4);
        c.moveTo(-0.05, -0.478);
        c.lineTo(-0.074, -0.03);
        c.moveTo(0.05, -0.478);
        c.lineTo(0.101, -0.03);
        c.stroke();
        c.restore();
      }
      c.restore();
    }
  }
}
function mask(c: Context, l: Layer) {
  if (!l.mask || l.maskOff) return;
  c.save();
  c.globalCompositeOperation = l.maskInverted ? "destination-out" : "destination-in";
  if (l.mask === "full") {
    c.fillStyle = "rgba(0,0,0," + l.density / 100 + ")";
    c.fillRect(0, 0, l.w, l.h);
  } else {
    const grad =
      l.mask === "round"
        ? c.createRadialGradient(l.w / 2, l.h / 2, 0, l.w / 2, l.h / 2, Math.min(l.w, l.h) * 0.5)
        : c.createLinearGradient(
            0,
            l.mask === "bottom" ? l.h : 0,
            0,
            l.mask === "bottom" ? 0 : l.h,
          );
    grad.addColorStop(0, "#000000");
    grad.addColorStop(Math.max(0.02, 0.92 - l.feather / 100), "#000000");
    grad.addColorStop(1, "rgba(0,0,0," + (1 - l.density / 100) + ")");

    c.fillStyle = grad;
    c.fillRect(0, 0, l.w, l.h);
  }
  c.restore();
  for (const m of l.maskMarks || []) paint(c, { ...m, tool: "Eraser" }, l.w, l.h);
}
export function render(c: Context, p: Project, work: HTMLCanvasElement) {
  c.clearRect(0, 0, p.width, p.height);
  for (const l of p.layers.toReversed()) {
    if (l.hidden || !l.opacity) continue;
    c.save();
    c.translate(l.x + l.w / 2, l.y + l.h / 2);
    c.rotate((l.rotation * Math.PI) / 180);
    c.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1);
    c.translate(-l.w / 2, -l.h / 2);
    c.filter = filter(l.tune);
    c.globalCompositeOperation = l.clipping ? "source-atop" : l.blend;
    c.globalAlpha = l.opacity / 100;
    if (l.kind === "Adjustment") {
      work.width = p.width;
      work.height = p.height;
      work.getContext("2d")!.drawImage(c.canvas, 0, 0);
      c.drawImage(work, 0, 0);
    } else if (l.marks.length || l.mask || pixelEffects.some((k) => l.tune[k])) {
      if (work.width !== l.w) work.width = l.w;
      if (work.height !== l.h) work.height = l.h;
      const tmp = work.getContext("2d")!;
      tmp.clearRect(0, 0, l.w, l.h);
      tmp.save();
      backdrop(tmp, l);
      if (l.lockAlpha) tmp.globalCompositeOperation = "source-atop";
      for (const m of l.marks) paint(tmp, m, l.w, l.h);
      tmp.globalCompositeOperation = "source-over";
      pixelFilter(tmp, l.tune);
      mask(tmp, l);
      tmp.restore();
      c.drawImage(work, 0, 0);
    } else backdrop(c, l);
    c.restore();
  }
  if (p.layers.some((l) => l.kind === "Garden" || l.title === "First washes")) {
    c.save();
    c.globalAlpha = p.texture * 0.004;
    c.fillStyle = p.paper;
    c.fillRect(0, 0, p.width, p.height);
    c.restore();
  }
}
export function boxBetween(a: Point, b: Point): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.max(1, Math.abs(b.x - a.x)),
    h: Math.max(1, Math.abs(b.y - a.y)),
  };
}
export function sample(c: Context, p: Point) {
  return (
    "#" +
    Array.from(c.getImageData(p.x, p.y, 1, 1).data.slice(0, 3))
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  );
}
