import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  type LucideIcon,
} from "lucide-react";
import { Header, Button, Tool, Menu, Modal, download, notify } from "../ui";

export const fps = 24;
export const uid = () => crypto.randomUUID();
export const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
export const pad = (n: number) => String(n).padStart(2, "0");
export const stamp = (n: number) =>
  pad(Math.floor(n / 60)) +
  ":" +
  pad(Math.floor(n) % 60) +
  ":" +
  pad(Math.floor(n * fps + 0.0001) % fps);
export function timecode(n: number) {
  return pad(Math.floor(n / 3600)) + ":" + stamp(n % 3600);
}
export function csv(rows: (string | number)[][]) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const text = String(value);
          const safe = typeof value === "string" && /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
          return '"' + safe.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
}
export const photo = (name: string) => "/media/" + name + ".webp";
export const seconds = (n: number) => Math.floor(n / 60) + ":" + pad(Math.floor(n) % 60);
export const percent = (n: number) => 100 * n + "%";
export function position(e: React.PointerEvent | React.MouseEvent) {
  const r = e.currentTarget.getBoundingClientRect();
  return clamp((e.clientX - r.left) / r.width);
}
export function covers({ start, end }: { start: number; end: number }, t: number) {
  return t >= start && t < end;
}
export const palette = ["#246ef5", "#db37e7", "#81c525", "#f97316", "#04b981", "#0ba5d5"];
export const shots = [
  "City at dawn",
  "Wireframe on a whiteboard",
  "Logo sketches",
  "Pencil close-up",
  "Typing code",
  "Hands on keyboard",
  "Reviewing code",
  "City at dawn, ending",
];
export const assets = [
  "city",
  "desk",
  "office",
  "architecture",
  "office",
  "desk",
  "portrait",
  "city",
];
const tc = (n: number) =>
  new Date(Math.round(n * 1000)).toISOString().slice(11, 23).replace(".", ",");
export function srt(lines: { start: number; end: number; name: string }[]) {
  return lines
    .toSorted((a, b) => a.start - b.start)
    .map((c, i) => i + 1 + "\n" + tc(c.start) + " --> " + tc(c.end) + "\n" + c.name + "\n")
    .join("\n");
}
export function useClock(duration: number, start = 0) {
  const [t, update] = useState(start);
  const [playing, play] = useState(false);
  const [speed, rate] = useState(1);
  const [loop, repeat] = useState(false);
  const playhead = useRef(start);
  const seek = useCallback(
    (n: number) => {
      playhead.current = clamp(n, 0, duration);
      update(playhead.current);
    },
    [duration],
  );
  useEffect(() => {
    if (playhead.current > duration) seek(duration);
  }, [duration, seek]);
  const toggle = useCallback(() => {
    if (playhead.current >= duration) seek(0);
    play((b) => !b);
  }, [duration, seek]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0,
      last = performance.now();
    function advance(now: number) {
      if (now - last >= 1000 / fps - 4) {
        const next = playhead.current + (Math.max(0, now - last) * speed) / 1000;
        seek(loop ? next % duration : next);
        last = now;
        if (next >= duration && !loop) {
          play(false);
          return;
        }
      }
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, duration, seek, loop]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        (e.target as HTMLElement).closest(
          "input,textarea,select,button,[contenteditable],[role=dialog]",
        )
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        seek((Math.round(playhead.current * fps) + (e.key === "ArrowRight" ? 1 : -1)) / fps);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [seek, toggle]);
  return {
    t: Math.min(t, duration),
    playing,
    play,
    toggle,
    seek,
    speed,
    rate,
    loop,
    repeat,
    duration,
  };
}
export type Clock = ReturnType<typeof useClock>;
export function Transport({
  clock: c,
  edits,
  label = "edit",
}: {
  clock: Clock;
  edits?: number[];
  label?: string;
}) {
  const list = edits?.toSorted((a, b) => a - b);
  return (
    <div className="tl-transport">
      {list && (
        <Tool
          label={"Previous " + label}
          icon={SkipBack}
          onClick={() => c.seek(list.findLast((t) => t < c.t - 0.05) ?? 0)}
        />
      )}
      <Tool
        label="Previous frame"
        icon={ChevronLeft}
        onClick={() => c.seek((Math.round(c.t * fps) - 1) / fps)}
      />
      <Tool
        label={c.playing ? "Pause" : "Play"}
        icon={c.playing ? Pause : Play}
        onClick={c.toggle}
      />
      <Tool
        label="Next frame"
        icon={ChevronRight}
        onClick={() => c.seek((Math.round(c.t * fps) + 1) / fps)}
      />
      {list && (
        <Tool
          label={"Next " + label}
          icon={SkipForward}
          onClick={() => c.seek(list.find((t) => t > c.t + 0.05) ?? c.duration)}
        />
      )}
    </div>
  );
}
export function Rate({ clock: c }: { clock: Clock }) {
  return (
    <select
      className="ws-input"
      aria-label="Playback speed"
      value={c.speed}
      onChange={(e) => c.rate(+e.target.value)}
    >
      {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
        <option key={n} value={n}>
          {n}×
        </option>
      ))}
    </select>
  );
}
export function Tabs({
  options,
  active,
  onSelect,
}: {
  options: string[];
  active: string;
  onSelect: (v: string) => void;
}) {
  return (
    <div className="tl-tabs">
      {options.map((k) => (
        <button type="button" key={k} aria-pressed={k === active} onClick={() => onSelect(k)}>
          {k}
        </button>
      ))}
    </div>
  );
}
export function TimelineHeader({
  icon,
  title,
  undo,
  redo,
  actions,
  menus,
  run,
}: {
  icon: LucideIcon;
  title?: string;
  undo?: () => void;
  redo?: () => void;
  actions: ReactNode;
  menus: Record<string, string[]>;
  run: (cmd: string) => void;
}) {
  const nav = Object.entries(menus).map(([k, values]) => (
    <Menu
      key={k}
      trigger={k}
      items={values.map((label) => ({
        label,
        onClick: () => run(label),
        disabled: (label === "Undo" && !undo) || (label === "Redo" && !redo),
      }))}
    />
  ));
  return (
    <>
      <Header icon={icon} title={title} subtitle={nav} undo={undo} redo={redo} actions={actions} />
      <div className="tl-mobile ws-toolbar">{nav}</div>
    </>
  );
}
export function SaveButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="primary" onClick={onClick}>
      <Download size={15} />
      Export
    </Button>
  );
}
export const Wave = memo(function Wave({ seed = 1 }: { seed?: number }) {
  const bars = Array.from({ length: 300 }, (_, n) => n)
    .map((i) => {
      const amp =
        (0.15 + 0.85 * Math.abs(Math.sin(i * 0.107 + seed)) ** 0.5) *
        (0.12 +
          0.83 *
            Math.abs(
              Math.sin(i * 12.9898 + seed) * Math.cos(i * 2.324 + seed) + Math.sin(i * 1.767) * 0.2,
            )) *
        49;
      return "M" + i + " " + (50 - amp) + "v" + 2 * amp;
    })
    .join("");
  return (
    <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="tl-wave" aria-hidden>
      <path fill="none" d={bars} stroke="currentColor" strokeWidth=".85" />
    </svg>
  );
});
export function Ruler({ duration, step = 5 }: { duration: number; step?: number }) {
  return (
    <div className="tl-ruler">
      {Array.from({ length: Math.ceil(duration / step) }, (_, i) => i * step).map((n) => (
        <span key={n} style={{ left: percent(n / duration) }}>
          {seconds(n)}
        </span>
      ))}
    </div>
  );
}
export interface Caption {
  name: string;
  id: string;
  start: number;
  end: number;
}
export interface Adjust {
  opacity: number;
  x: number;
  y: number;
  scale: number;
  rotate: number;
  crop: number;
  contrast: number;
  saturation: number;
  brightness: number;
  warmth: number;
  blur: number;
}
export const defaults: Adjust = {
  opacity: 100,
  x: 0,
  y: 0,
  scale: 100,
  rotate: 0,
  crop: 0,
  contrast: 100,
  saturation: 100,
  brightness: 100,
  warmth: 0,
  blur: 0,
};
export const looks: Record<string, Partial<Adjust>> = {
  Original: {},
  "Teal and orange": { contrast: 123, saturation: 154, warmth: -8 },
  "Print film": { contrast: 112, saturation: 76, warmth: 8 },
  "Golden hour": { warmth: 49, saturation: 136, brightness: 112 },
  "Blue hour": { warmth: -48, contrast: 121 },
  "Day for night": { brightness: 48, warmth: -35, contrast: 144 },
  "Bleach bypass": { saturation: 24, contrast: 150 },
  "Faded stock": { contrast: 68, saturation: 74, brightness: 108 },
  "Cross process": { contrast: 142, saturation: 167, warmth: 35 },
  Monochrome: { saturation: 0 },
};
export function filter(a: Partial<Adjust>) {
  const { contrast, saturation, brightness, warmth, blur } = Object.assign({}, defaults, a);
  return (
    "brightness(" +
    brightness +
    "%) contrast(" +
    contrast +
    "%) sepia(" +
    Math.abs(warmth) +
    "%) hue-rotate(" +
    (warmth < 0 ? 179 : 0) +
    "deg) saturate(" +
    saturation +
    "%) blur(" +
    blur +
    "px)"
  );
}
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  media: HTMLImageElement | HTMLVideoElement,
  a: Adjust = defaults,
) {
  const { width: w, height: h } = ctx.canvas;
  const iw = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth,
    ih = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
  if (!iw || !ih) return;
  const scale = (Math.max(w / iw, h / ih) * a.scale) / 100;
  ctx.save();
  ctx.globalAlpha = clamp(a.opacity / 100);
  ctx.filter = filter(a);
  ctx.beginPath();
  ctx.rect((w * a.crop) / 100, (h * a.crop) / 100, w * (1 - a.crop / 50), h * (1 - a.crop / 50));
  ctx.clip();
  ctx.translate(w / 2 + (w * a.x) / 100, h / 2 + (h * a.y) / 100);
  ctx.rotate((a.rotate * Math.PI) / 180);
  ctx.drawImage(media, (-iw * scale) / 2, (-ih * scale) / 2, iw * scale, ih * scale);
  ctx.restore();
}
export function drawText(
  ctx: CanvasRenderingContext2D,
  s: string,
  vertical = false,
  color = "#fff",
  size = 1,
  y = 69,
) {
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.shadowBlur = 8;
  ctx.shadowColor = "rgba(0,0,0,.86)";
  ctx.shadowOffsetY = 1;
  if (vertical) {
    ctx.font = "800 " + w * 0.069 * size + "px Inter,sans-serif";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#151515";
    ctx.lineWidth = w * 0.012;
    ctx.strokeText(s, w / 2, (h * y) / 100, w * 0.92);
    ctx.fillText(s, w / 2, (h * y) / 100, w * 0.92);
  } else {
    ctx.font = "500 " + w * 0.034 * size + "px Inter,sans-serif";
    ctx.letterSpacing = w * 0.009 + "px";
    ctx.fillText(s.toUpperCase(), w / 2, h * 0.48, w * 0.9);
    ctx.font = "500 " + w * 0.011 + "px Inter,sans-serif";
    ctx.letterSpacing = w * 0.004 + "px";
    ctx.fillText("A LAUNCH FILM", w / 2, h * 0.62);
    ctx.font = "600 " + w * 0.009 + "px Inter,sans-serif";
    ctx.fillText("WORKSPACES", w / 2, h * 0.32);
    ctx.font = w * 0.038 + "px sans-serif";
    ctx.fillText("⬡", w / 2, h * 0.21);
  }
  ctx.restore();
}
const images = new Map<string, HTMLImageElement>();
export function frameSource(src: string) {
  if (!images.has(src)) {
    const img = new Image();
    img.src = src;
    images.set(src, img);
  }
  return images.get(src)!;
}
export function useFrame(
  canvas: RefObject<HTMLCanvasElement | null>,
  src: string,
  paint: (ctx: CanvasRenderingContext2D, image: HTMLImageElement) => void,
) {
  useEffect(() => {
    const image = frameSource(src);
    function draw() {
      const ctx = canvas.current?.getContext("2d", { willReadFrequently: true });
      if (ctx && image.naturalWidth) paint(ctx, image);
    }
    if (image.complete) draw();
    else image.addEventListener("load", draw);
    return () => image.removeEventListener("load", draw);
  }, [canvas, src, paint]);
}
export function FlatScreen({
  src,
  caption,
  time,
  version = 3,
  screen,
}: {
  src: string;
  caption: string;
  time: number;
  version?: number;
  screen?: RefObject<HTMLCanvasElement | null>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = screen ?? ref;
  useFrame(target, src, (ctx, img) => {
    drawFrame(ctx, img, {
      ...defaults,
      brightness: 73,
      scale: 100 + (time % 6) * 1.1,
      saturation: [38, 72, 105][version - 1],
    });
    if (caption) drawText(ctx, caption, false, "white", version === 1 ? 0.82 : 1);
  });
  return <canvas width={1024} height={576} ref={target} aria-label="Playback preview" />;
}
export function Fullscreen({ screen }: { screen: RefObject<HTMLCanvasElement | null> }) {
  return (
    <Tool
      label="Fullscreen viewer"
      icon={Maximize}
      onClick={() =>
        screen.current
          ?.requestFullscreen()
          .catch(() => notify("Fullscreen is unavailable in this window."))
      }
    />
  );
}
export function png(screen: HTMLCanvasElement | null, name: string) {
  screen?.toBlob((b) => {
    if (b) download(name + ".png", b);
    else notify("Unable to capture frame");
  }, "image/png");
}
export function useRender(screen: RefObject<HTMLCanvasElement | null>, c: Clock, name: string) {
  const [recording, busy] = useState(false);
  const encoder = useRef<MediaRecorder | null>(null);
  const cancel = useCallback(() => {
    const running = encoder.current;
    encoder.current = null;
    if (running?.state === "recording") running.stop();
    busy(false);
  }, []);
  useEffect(() => {
    if (recording && !c.playing && encoder.current?.state === "recording") encoder.current.stop();
  }, [recording, c.playing]);
  useEffect(
    () => () => {
      if (encoder.current) {
        const recorder = encoder.current;
        encoder.current = null;
        if (recorder.state !== "inactive") recorder.stop();
      }
    },
    [],
  );
  function record(mimeType = "video/webm") {
    try {
      if (!screen.current || !MediaRecorder.isTypeSupported(mimeType)) throw Error();
      const stream = screen.current.captureStream(fps);
      const recorder = new MediaRecorder(stream, { mimeType });
      const parts: Blob[] = [];
      encoder.current = recorder;
      recorder.addEventListener("dataavailable", (event) => parts.push(event.data));
      recorder.addEventListener("stop", () => {
        if (encoder.current === recorder)
          download(
            name + (mimeType.includes("mp4") ? ".mp4" : ".webm"),
            new Blob(parts, { type: mimeType }),
          );
        encoder.current = null;
        stream.getTracks().forEach((track) => track.stop());
        busy(false);
      });
      c.seek(0);
      c.rate(1);
      c.repeat(false);
      c.play(true);
      busy(true);
      requestAnimationFrame(() => {
        if (encoder.current === recorder) {
          try {
            recorder.start();
          } catch {
            stream.getTracks().forEach((track) => track.stop());
            cancel();
            c.play(false);
            notify("This video format is unavailable.");
          }
        } else stream.getTracks().forEach((track) => track.stop());
      });
    } catch {
      notify("This video format is unavailable. Export a still frame or project instead.");
    }
  }
  function finish() {
    if (encoder.current?.state === "recording") encoder.current.stop();
    busy(false);
    c.play(false);
  }
  return { recording, finish, cancel, record };
}
export function RenderOverlay({
  clock,
  encoder,
}: {
  clock: Clock;
  encoder: ReturnType<typeof useRender>;
}) {
  return (
    <Modal
      open={encoder.recording}
      title="Rendering silent video"
      onClose={() => {
        encoder.cancel();
        clock.play(false);
      }}
    >
      <div className="tl-form">
        <progress value={clock.t} max={clock.duration} />
        {stamp(clock.t)} / {stamp(clock.duration)}
        <Button onClick={encoder.finish}>Finish at this frame</Button>
      </div>
    </Modal>
  );
}
