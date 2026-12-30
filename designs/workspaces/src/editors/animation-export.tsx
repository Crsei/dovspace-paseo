import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { download } from "../ui";
import { Stage } from "./animation-stage";
import type { Project } from "./animation-model";

export const outputs = [
  "WebM video",
  "Current frame · PNG",
  "Vector artwork · SVG",
  "Animated HTML",
  "PNG sequence",
  "Editable project",
  "Export animation · SVG",
];
function png(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(Error("Could not encode this frame"));
    }, "image/png"),
  );
}

export function validProject(value: Project) {
  return (
    typeof value.name === "string" &&
    value.frames >= 1 &&
    value.frames <= 1800 &&
    Number.isInteger(value.frames) &&
    value.fps >= 1 &&
    value.fps <= 120 &&
    Array.isArray(value.layers) &&
    value.layers.length > 0 &&
    value.layers.every(
      (layer) =>
        typeof layer.id === "string" &&
        typeof layer.label === "string" &&
        Array.isArray(layer.keys) &&
        layer.keys.length > 0 &&
        layer.keys.every((k) =>
          [k.x, k.y, k.angle, k.scale, k.opacity, k.time].every(Number.isFinite),
        ) &&
        (!layer.image || /^data:image\/(png|webp|jpeg);base64,/.test(layer.image)),
    )
  );
}
export async function renderProject(
  project: Project,
  vector: boolean,
  time: number,
  format: string,
  filename: string,
  report: (percent: number) => void,
  signal: AbortSignal,
) {
  if (format === "Editable project") {
    download(filename + ".json", JSON.stringify(project, null, 2), "application/json");
    return;
  }
  const container = document.createElement("div");
  const renderer = createRoot(container);
  const width = project.width || 1280,
    height = project.height || 720;
  function svg(frame: number, motion = false) {
    flushSync(() =>
      renderer.render(
        <Stage
          project={project}
          selected=""
          vector={vector}
          time={frame}
          preview
          exportMotion={motion}
        />,
      ),
    );
    const element = container.querySelector("svg")!;
    element.setAttribute("width", String(width));
    element.setAttribute("height", String(height));
    return new XMLSerializer().serializeToString(element);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  async function draw(frame: number) {
    signal.throwIfAborted();
    const picture = new Image();
    const url = URL.createObjectURL(new Blob([svg(frame)], { type: "image/svg+xml" }));
    try {
      picture.src = url;
      await picture.decode();
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(picture, 0, 0, width, height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  try {
    if (format === "Animated HTML") {
      const embedded = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg(time, true));
      download(
        filename + ".html",
        '<!doctype html><html lang="en"><meta charset="utf-8"><title>Animation</title><style>body{margin:0;display:grid;place-items:center;background:#0a0a0a;height:100dvh}img{width:100%;height:100vh;object-fit:contain}</style><img alt="Animation" src="' +
          embedded +
          '"></html>',
        "text/html",
      );
      return;
    }
    if (format.endsWith("SVG")) {
      download(
        filename + ".svg",
        svg(time, format.startsWith("Export animation")),
        "image/svg+xml",
      );
      return;
    }
    if (format.endsWith("PNG")) {
      await draw(time);
      download(filename + ".png", await png(canvas));
      return;
    }
    const first = project.inPoint || 0;
    const last = project.outPoint || project.frames;
    const length = last - first;
    if (format === "PNG sequence") {
      const { Zip, ZipPassThrough } = await import("fflate");
      const parts: BlobPart[] = [];
      let size = 0;
      const archive = new Zip((err, chunk) => {
        if (err) throw err;
        parts.push(Uint8Array.from(chunk));
        size += chunk.length;
      });
      for (let i = 0; i < length; i++) {
        await draw(first + i);
        const item = new ZipPassThrough("frame-" + String(i + 1).padStart(5, "0") + ".png");
        archive.add(item);
        item.push(new Uint8Array(await (await png(canvas)).arrayBuffer()), true);
        if (size > 192 * 1024 * 1024)
          throw Error("Choose a shorter work area for PNG sequences larger than 192 MB.");
        report(Math.round(((i + 1) * 100) / length));
      }
      archive.end();
      download(filename + ".zip", new Blob(parts, { type: "application/zip" }));
      return;
    }
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported("video/webm"))
      throw Error("This browser cannot record WebM.");
    await draw(first);
    const stream = canvas.captureStream(project.fps);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    const parts: BlobPart[] = [];
    recorder.addEventListener("dataavailable", (e) => parts.push(e.data));
    const finish = new Promise<void>((resolve, reject) => {
      recorder.addEventListener("stop", () => resolve(), { once: true });
      recorder.addEventListener("error", () => reject(Error("Video export failed")), {
        once: true,
      });
    });
    try {
      recorder.start();
      const start = performance.now();
      let rendered = -1;
      while (performance.now() - start < (1000 * length) / project.fps) {
        signal.throwIfAborted();
        const frame = Math.floor(((performance.now() - start) * project.fps) / 1000);
        if (frame > rendered) {
          await draw(first + frame);
          report(Math.round((frame * 100) / length));
          rendered = frame;
        }
        await new Promise((resolve) => setTimeout(resolve, 8));
      }
      recorder.stop();
      await finish;
      if (!signal.aborted) download(filename + ".webm", new Blob(parts, { type: "video/webm" }));
    } finally {
      if (recorder.state === "recording") recorder.stop();
      stream.getTracks().forEach((t) => t.stop());
    }
  } finally {
    renderer.unmount();
  }
}
