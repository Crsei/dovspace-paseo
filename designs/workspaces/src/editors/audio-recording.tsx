import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Clapperboard,
  Download,
  Ellipsis,
  Headphones,
  Magnet,
  Mic,
  Monitor,
  Music,
  PanelBottom,
  PanelRight,
  Plus,
  Radio,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button, Header, Menu, Modal, Tool, download, notify, useHistory } from "../ui";
import { clamp, clock, db, gain } from "./audio-engine";
import { Numeric, Slider, Switch, Tabs } from "./audio-common";

const transitions = ["Fade", "Cut", "Dip to black", "Wipe", "Slide"];
const graphics = ["Backdrop", "Colour", "Text", "Lower third", "Badge", "Countdown", "Clock"];
type Graphic = {
  id: string;
  kind: string;
  content: string;
  x: number;
  y: number;
  size: number;
  color: string;
  hidden: boolean;
};
function graphic(kind: string): Graphic {
  return {
    id: crypto.randomUUID(),
    kind,
    content:
      kind === "Badge"
        ? "ON AIR"
        : kind === "Lower third"
          ? "Name · Role"
          : kind === "Countdown"
            ? "60"
            : kind,
    x: kind === "Badge" ? 12 : 50,
    y: kind === "Badge" ? 12 : kind === "Lower third" ? 83 : 50,
    size: kind === "Badge" ? 36 : 58,
    color: "#ffffff",
    hidden: false,
  };
}

const titles = [
  "Starting soon",
  "Screen and camera",
  "Screen only",
  "Camera only",
  "Side by side",
  "Be right back",
];
function scene(name: string, i: number) {
  return {
    name,
    id: crypto.randomUUID(),
    kind: i,
    Screen: [1, 2, 4].includes(i),
    Camera: [1, 3, 4].includes(i),
    title: i === 0 || i === 5 ? name : "",
    x: 75,
    y: 60,
    size: 18,
    opacity: 100,
    background: "#68564b",
    image: "",
    graphics: [] as Graphic[],
    backdrop: "Wallpaper",
  };
}
type Scene = ReturnType<typeof scene>;
const initial = {
  title: "Workspaces walkthrough",
  scenes: titles.map(scene),
  height: 1080,
  fps: 30,
  rate: 8,
  transition: "Fade",
  length: 300,
  inputs: [
    { name: "Microphone", level: 0, muted: false },
    { name: "Music bed", level: -20, muted: false },
    { name: "Master", level: 0, muted: false },
  ],
  destinations: ["YouTube", "X", "Twitch"].map((name, i) => ({ name, enabled: i !== 2 })),
};
type Show = typeof initial;
interface Sources {
  portrait: HTMLImageElement;
  wallpaper: HTMLImageElement;
  overlay?: HTMLImageElement;
  Screen?: HTMLVideoElement;
  Camera?: HTMLVideoElement;
}
type InputKind = "Camera" | "Screen" | "Microphone";
function picture(src: string) {
  const image = new Image();
  image.src = src;
  return image;
}
function roundPanel(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.closePath();
}
function cover(
  c: CanvasRenderingContext2D,
  image: HTMLVideoElement | HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const iw = image instanceof HTMLVideoElement ? image.videoWidth : image.naturalWidth;
  const ih = image instanceof HTMLVideoElement ? image.videoHeight : image.naturalHeight;
  if (!iw || !ih) return;
  const ratio = Math.max(w / iw, h / ih);
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.drawImage(image, x + (w - iw * ratio) / 2, y + (h - ih * ratio) / 2, iw * ratio, ih * ratio);
  c.restore();
}
function draw(canvas: HTMLCanvasElement, item: Scene, media: Sources, seconds = 0) {
  const c = canvas.getContext("2d");
  if (!c) return;
  c.save();
  c.scale(canvas.width / 1600, canvas.height / 900);
  c.fillStyle = item.background;
  c.fillRect(0, 0, 1600, 900);
  c.globalAlpha = 0.55;
  if (item.backdrop === "Backdrop") {
    const gradient = c.createLinearGradient(0, 0, 1600, 900);
    gradient.addColorStop(0, item.background);
    gradient.addColorStop(0.5 + 0.35 * Math.sin(seconds / 3), "#6448ed");
    gradient.addColorStop(1, "#3eaec8");
    c.fillStyle = gradient;
    c.globalAlpha = 1;
    c.fillRect(0, 0, 1600, 900);
  } else if (item.backdrop !== "Colour") cover(c, media.wallpaper, 0, 0, 1600, 900);
  c.globalAlpha = 1;
  if (item.Screen) {
    const width = item.kind === 4 ? 835 : 1440,
      x = 80,
      y = 45,
      h = 810;
    c.save();
    c.shadowBlur = 48;
    c.shadowColor = "#0008";
    c.shadowOffsetY = 26;
    roundPanel(c, x, y, width, h, 18);
    c.fillStyle = "white";
    c.fill();
    c.shadowColor = "transparent";
    c.clip();
    if (media.Screen) cover(c, media.Screen, x, y, width, h);
    else {
      c.translate(x, y);
      c.scale(width / 1440, 1);
      c.fillStyle = "#111";
      c.font = "bold 24px Inter, sans-serif";
      c.fillText("⬡  Workspaces", 48, 48);
      c.font = "16px Inter, sans-serif";
      c.fillText(
        "Product        Editors        Templates        Updates        Resources",
        425,
        44,
      );
      c.fillStyle = "#171717";
      roundPanel(c, 1170, 16, 220, 43, 9);
      c.fill();
      c.fillStyle = "#fff";
      c.fillText("Open workspace", 1207, 44);
      c.textAlign = "center";
      c.fillStyle = "#333";
      c.fillText("Studio collection   /   60 editors in the browser", 720, 137);
      c.font = "bold 69px Inter, sans-serif";
      c.fillText("One workspace for", 720, 236);
      c.fillText("every creative tool.", 720, 307);
      c.font = "25px Inter, sans-serif";
      c.fillStyle = "#777";
      c.fillText("Design a page, review a document or refine your next release.", 720, 384);
      c.fillText("Choose a workspace to get started with a local project.", 720, 424);
      c.fillStyle = "#121212";
      roundPanel(c, 520, 474, 400, 50, 8);
      c.fill();
      c.fillStyle = "#fff";
      c.font = "bold 18px Inter, sans-serif";
      c.fillText("Browse editors      /      View templates", 720, 506);
      c.font = "bold 38px Inter, sans-serif";
      ["#222", "#129bab", "#078ba8", "#333", "#227ddc", "#19ac86"].forEach((color, i) => {
        c.fillStyle = color;
        c.fillText(["//", "≈", "✳", "◉", "Δ", "∨"][i], 526 + i * 76, 586);
      });
      c.strokeStyle = "#ddd";
      roundPanel(c, 280, 681, 880, 272, 20);
      c.stroke();
      c.fillStyle = "#111";
      c.font = "bold 23px Inter, sans-serif";
      c.fillText("Start a project", 720, 745);
    }
    c.restore();
  }
  if (item.Camera) {
    const full = item.kind === 3,
      split = item.kind === 4;
    const w = full ? 1600 : split ? 556 : 16 * item.size;
    const h = full ? 900 : split ? 810 : w;
    const x = full ? 0 : split ? 965 : item.x * 16;
    const y = full ? 0 : split ? 45 : item.y * 9;
    c.save();
    c.globalAlpha = item.opacity / 100;
    roundPanel(c, x, y, w, h, full ? 0 : split ? 20 : w / 2);
    c.shadowColor = "#0008";
    c.shadowBlur = 40;
    c.fillStyle = "#262626";
    c.fill();
    c.shadowBlur = 0;
    c.clip();
    cover(c, media.Camera ?? media.portrait, x, y, w, h);
    c.restore();
  }
  if (item.image && media.overlay) cover(c, media.overlay, 32, 670, 300, 190);
  if (item.title) {
    c.fillStyle = "#0006";
    c.fillRect(0, 0, 1600, 900);
    c.fillStyle = "white";
    c.textAlign = "center";
    c.font = "bold 68px Inter, sans-serif";
    c.fillText(item.title, 800, 452, 1480);
  }
  for (const layer of item.graphics ?? []) {
    if (layer.hidden) continue;
    c.save();
    c.translate(layer.x * 16, layer.y * 9);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "600 " + layer.size + "px Inter,sans-serif";
    const text =
      layer.kind === "Clock"
        ? new Date().toLocaleTimeString()
        : layer.kind === "Countdown"
          ? clock(Math.max(0, (Number(layer.content) || 60) - Math.floor(seconds)))
          : layer.content;
    const w = Math.min(1520, c.measureText(text).width + 52);
    if (["Badge", "Lower third"].includes(layer.kind)) {
      c.fillStyle = layer.kind === "Badge" ? "#dc263b" : "#111d";
      roundPanel(c, -w / 2, -layer.size * 0.84, w, layer.size * 1.68, 12);
      c.fill();
    }
    c.shadowBlur = 10;
    c.shadowColor = "#000a";
    c.fillStyle = layer.color;
    c.fillText(text, 0, 0, 1480);
    c.restore();
  }
  c.restore();
}
function Thumbnail({ item }: { item: Scene }) {
  return (
    <div className={"au-thumb au-thumb-" + item.kind}>
      {item.Screen && <div className="au-preview">Workspaces</div>}
      {item.Camera && <img src="/media/portrait.webp" alt="" />}
      {item.title && <b>{item.title}</b>}
    </div>
  );
}
type Take = { url: string; blob: Blob; title: string; length: number };
export default function Recording() {
  const { state: s, set, save, undo, redo, dirty } = useHistory(initial);
  const [id, select] = useState(initial.scenes[1].id);
  const sceneIndex = Math.max(
    0,
    s.scenes.findIndex((v) => v.id === id),
  );
  const item = s.scenes[sceneIndex];
  const [program, onAir] = useState("");
  const [selected, pick] = useState("");
  const [paused, pause] = useState(false);
  const [settings, configure] = useState(initial);
  const [options, setOptions] = useState({ studio: false, snap: true });
  const [platform, setPlatform] = useState("YouTube");
  const [tone, testTone] = useState(false);
  const graphicList = item.graphics ?? [];
  const layer = graphicList.find((v) => v.id === selected);
  const air = s.scenes.find((v) => v.id === program) ?? item;
  const preview = useRef<HTMLCanvasElement>(null);
  const importShow = useRef<HTMLInputElement>(null);
  const sceneTime = useRef(performance.now());
  const pausedAt = useRef(0);
  const animation = useRef<{ frame: HTMLCanvasElement; time: number } | null>(null);
  const [right, panel] = useState(innerWidth >= 900);
  const [bottom, dock] = useState(true);
  const [snap, snapping] = useState(true);
  const [tab, change] = useState("Session");
  const [view, switchTo] = useState("Scenes");
  const [dialog, show] = useState("");
  const [text, input] = useState("");
  const [sources, setSources] = useState<InputKind[]>([]);
  const [live, simulate] = useState(false);
  const [running, record] = useState(false);
  const [elapsed, tick] = useState(0);
  const [takes, store] = useState<Take[]>([]);
  const [bed, chooseBed] = useState("");
  const [monitor, listen] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const importFile = useRef<HTMLInputElement>(null);
  const importSound = useRef<HTMLInputElement>(null);
  const streams = useRef<Partial<Record<InputKind, MediaStream>>>({});
  const media = useRef<Sources | null>(null);
  const active = useRef(air);
  active.current = air;
  const title = useRef(s.title);
  title.current = s.title;
  const recorder = useRef<MediaRecorder | null>(null);
  const started = useRef(0);
  const nodes = useRef<GainNode[]>([]);
  const context = useRef<AudioContext | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const urls = useRef(new Set<string>());
  const alive = useRef(false);
  function update(p: Partial<Show>) {
    set((old) => ({ ...old, ...p }));
  }
  function modify(p: Partial<Scene>, target = item) {
    const scenes = s.scenes.slice();
    scenes[scenes.indexOf(target)] = { ...target, ...p };
    update({ scenes });
  }
  function changeGraphic(p: Partial<Graphic>) {
    if (layer) modify({ graphics: graphicList.map((v) => (v === layer ? { ...v, ...p } : v)) });
  }
  function arrange(direction: number) {
    if (!layer) return;
    const next = graphicList.slice();
    const i = next.indexOf(layer);
    next.splice(clamp(i + direction, 0, next.length - 1), 0, ...next.splice(i, 1));
    modify({ graphics: next });
  }
  function addGraphic(kind: string, copy?: Graphic) {
    show("");
    panel(true);
    change("Properties");
    if (kind === "Backdrop" || kind === "Colour") {
      modify({ backdrop: kind });
      pick("");
      return;
    }
    const next = copy
      ? {
          ...copy,
          id: crypto.randomUUID(),
          x: Math.min(95, copy.x + 3),
          y: Math.min(95, copy.y + 3),
        }
      : graphic(kind);
    pick(next.id);
    modify({ graphics: [...graphicList, next] });
  }
  function removeGraphic() {
    modify({ graphics: graphicList.filter((v) => v !== layer) });
    pick("");
  }
  function switchScene(index: number) {
    const next = s.scenes[(index + s.scenes.length) % s.scenes.length];
    if (!program) beginTransition();
    select(next.id);
    pick("");
  }
  function moveScene(v: Scene, d: number) {
    const rows = s.scenes.slice(),
      i = rows.indexOf(v);
    rows.splice(i + d, 0, ...rows.splice(i, 1));
    update({ scenes: rows });
  }
  function studio(enable: boolean) {
    onAir(enable ? item.id : "");
  }
  function beginTransition() {
    if (!canvas.current || s.transition === "Cut") return;
    const frame = document.createElement("canvas");
    frame.width = canvas.current.width;
    frame.height = canvas.current.height;
    frame.getContext("2d")?.drawImage(canvas.current, 0, 0);
    animation.current = { frame, time: performance.now() };
  }
  function take(cut = false) {
    if (!program) return;
    if (!cut) beginTransition();
    else animation.current = null;
    onAir(item.id);
    select(air.id);
    pick("");
  }
  function add(template?: Scene) {
    const next = template
      ? { ...template, id: crypto.randomUUID(), name: template.name + " copy" }
      : scene(text.trim(), 1);
    update({ scenes: [...s.scenes, next] });
    select(next.id);
    show("");
    input("");
    switchTo("Scenes");
  }
  function inputSetting(i: number, p: Partial<Show["inputs"][number]>) {
    const inputs = s.inputs.slice();
    inputs[i] = { ...inputs[i], ...p };
    update({ inputs });
  }
  function disconnect(kind: InputKind) {
    streams.current[kind]?.getTracks().forEach((t) => t.stop());
    delete streams.current[kind];
    if (media.current && kind !== "Microphone") delete media.current[kind];
    setSources((old) => old.filter((v) => v !== kind));
    if (media.current && canvas.current) draw(canvas.current, active.current, media.current);
  }
  async function connect(kind: InputKind) {
    show("");
    try {
      const stream =
        kind === "Screen"
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
          : await navigator.mediaDevices.getUserMedia(
              kind === "Camera" ? { video: true } : { audio: true },
            );
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      disconnect(kind);
      streams.current[kind] = stream;
      stream.getTracks()[0].addEventListener("ended", () => disconnect(kind));
      if (kind !== "Microphone" && media.current) {
        const video = document.createElement("video");
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        await video.play();
        media.current[kind] = video;
        modify({ [kind]: true });
      }
      setSources((old) => [...old, kind]);
    } catch {
      disconnect(kind);
      notify(kind + " unavailable or permission declined");
    }
  }
  useEffect(() => {
    alive.current = true;
    const resources = urls.current;
    const devices = streams.current;
    const images = {
      portrait: picture("/media/portrait.webp"),
      wallpaper: picture("/media/office.webp"),
    };
    media.current = images;
    const redraw = () => {
      if (canvas.current && media.current) draw(canvas.current, active.current, media.current);
    };
    images.portrait.addEventListener("load", redraw);
    images.wallpaper.addEventListener("load", redraw);
    return () => {
      alive.current = false;
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
      audio.current?.pause();
      audio.current = null;
      void context.current?.close();
      for (const stream of Object.values(devices)) stream.getTracks().forEach((t) => t.stop());
      for (const url of resources) URL.revokeObjectURL(url);
    };
  }, []);
  useEffect(() => {
    sceneTime.current = performance.now();
  }, [air.id]);
  useEffect(() => {
    const overlay = air.image ? picture(air.image) : undefined;
    const draft = item.image ? picture(item.image) : undefined;
    const dynamic = [air, item].some(
      (v) =>
        v.backdrop === "Backdrop" ||
        v.graphics?.some((g) => ["Countdown", "Clock"].includes(g.kind)),
    );
    let timer: number | undefined;
    const paint = () => {
      clearTimeout(timer);
      const out = canvas.current;
      if (!out || !media.current) return;
      const now = performance.now(),
        seconds = (now - sceneTime.current) / 1000;
      draw(out, air, { ...media.current, overlay }, seconds);
      if (program && preview.current)
        draw(preview.current, item, { ...media.current, overlay: draft });
      const tx = animation.current,
        ctx = out.getContext("2d");
      if (tx && ctx) {
        const amount = clamp((now - tx.time) / (s.length || 300), 0, 1);
        ctx.save();
        if (s.transition === "Wipe")
          ctx.drawImage(
            tx.frame,
            amount * out.width,
            0,
            out.width,
            out.height,
            amount * out.width,
            0,
            out.width,
            out.height,
          );
        else if (s.transition === "Slide") ctx.drawImage(tx.frame, -amount * out.width, 0);
        else if (s.transition === "Dip to black") {
          if (amount < 0.5) ctx.drawImage(tx.frame, 0, 0);
          ctx.globalAlpha = 1 - Math.abs(amount * 2 - 1);
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, out.width, out.height);
        } else {
          ctx.globalAlpha = 1 - amount;
          ctx.drawImage(tx.frame, 0, 0);
        }
        ctx.restore();
        if (amount >= 1) animation.current = null;
      }
      if (running && !paused) tick((Date.now() - started.current) / 1000);
      if (running || dynamic || animation.current || sources.some((k) => k !== "Microphone"))
        timer = window.setTimeout(paint, 1000 / (running || animation.current ? s.fps : 12));
    };
    overlay?.addEventListener("load", paint);
    draft?.addEventListener("load", paint);
    paint();
    return () => {
      clearTimeout(timer);
      overlay?.removeEventListener("load", paint);
      draft?.removeEventListener("load", paint);
    };
  }, [item, air, program, running, paused, sources, s.fps, s.height, s.transition, s.length]);
  useEffect(() => {
    nodes.current.forEach((node, i) => {
      node.gain.value = s.inputs[i].muted ? 0 : gain(s.inputs[i].level);
    });
  }, [s.inputs]);
  function start() {
    if (recorder.current && recorder.current.state !== "inactive") {
      if (recorder.current.state === "paused") started.current += Date.now() - pausedAt.current;
      pause(false);
      recorder.current.stop();
      return;
    }
    if (!canvas.current || !window.MediaRecorder) {
      notify("Recording requires MediaRecorder");
      return;
    }
    try {
      const output = canvas.current.captureStream(s.fps);
      const mic = streams.current.Microphone;
      if (mic || bed || tone) {
        const ac = new AudioContext();
        context.current = ac;
        const dest = ac.createMediaStreamDestination();
        const gains = s.inputs.map((v) => {
          const n = ac.createGain();
          n.gain.value = v.muted ? 0 : gain(v.level);
          return n;
        });
        nodes.current = gains;
        gains[0].connect(gains[2]);
        gains[1].connect(gains[2]);
        gains[2].connect(dest);
        if (mic) ac.createMediaStreamSource(mic).connect(gains[0]);
        if (tone) {
          const osc = ac.createOscillator();
          osc.frequency.value = 440;
          const trim = ac.createGain();
          trim.gain.value = 0.08;
          osc.connect(trim).connect(gains[1]);
          osc.start();
        }
        if (bed) {
          const player = new Audio(bed);
          audio.current = player;
          player.loop = true;
          ac.createMediaElementSource(player).connect(gains[1]);
          if (monitor) gains[1].connect(ac.destination);
          void player.play();
        }
        output.addTrack(dest.stream.getAudioTracks()[0]);
      }
      const rec = new MediaRecorder(output, { videoBitsPerSecond: s.rate * 1000000 });
      const chunks: Blob[] = [];
      rec.addEventListener("dataavailable", (e) => {
        if (e.data.size) chunks.push(e.data);
      });
      rec.addEventListener("stop", () => {
        output.getTracks().forEach((t) => t.stop());
        audio.current?.pause();
        audio.current = null;
        if (context.current && context.current.state !== "closed") void context.current.close();
        context.current = null;
        nodes.current = [];
        if (!alive.current) return;
        const blob = new Blob(chunks, { type: rec.mimeType });
        const url = URL.createObjectURL(blob);
        urls.current.add(url);
        const length = (Date.now() - started.current) / 1000;
        store((old) => [
          ...old,
          { url, blob, length, title: title.current + " " + (old.length + 1) },
        ]);
        record(false);
        switchTo("Takes");
        dock(true);
      });
      rec.start(500);
      recorder.current = rec;
      started.current = Date.now();
      tick(0);
      record(true);
    } catch {
      notify("Recording is unavailable in this browser");
    }
  }
  function pauseRecording() {
    const rec = recorder.current;
    if (!rec || rec.state === "inactive") return;
    if (rec.state === "recording") {
      rec.pause();
      pausedAt.current = Date.now();
      audio.current?.pause();
      pause(true);
    } else {
      rec.resume();
      started.current += Date.now() - pausedAt.current;
      void audio.current?.play();
      pause(false);
    }
  }
  function saveShow() {
    save();
    download(s.title + ".json", JSON.stringify(s, null, 2), "application/json");
  }
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (
      e.defaultPrevented ||
      e.altKey ||
      dialog ||
      (e.target as Element)?.closest?.(
        "input,textarea,select,[role=dialog],[role=menu],[contenteditable=true]",
      )
    )
      return;
    const key = e.key.toLowerCase();
    if (e.metaKey || e.ctrlKey) {
      if (key === "s") saveShow();
      else if (key === "o" && !running) importShow.current?.click();
      else if (key === "r" && e.shiftKey) start();
      else if (key === "d" && layer) addGraphic(layer.kind, layer);
      else return;
    } else if (key === "?") open("Keyboard shortcuts");
    else if (key === "s") studio(!program);
    else if (key === "c") take(true);
    else if (key === "enter" && program) take();
    else if (key === " " && !e.repeat && !(e.target as Element)?.closest?.("button")) {
      if (program) take();
      else start();
    } else if (/^[1-9]$/.test(key) && s.scenes[+key - 1]) switchScene(+key - 1);
    else if (key === "pagedown" || key === "pageup")
      switchScene(sceneIndex + (key === "pagedown" ? 1 : -1));
    else if (key === "escape") pick("");
    else if (layer && key === "delete") removeGraphic();
    else if (layer && (key === "[" || key === "]")) arrange(key === "[" ? -1 : 1);
    else if (layer && key === "f") changeGraphic({ x: 50, y: 50, size: 120 });
    else if (layer && key.startsWith("arrow")) {
      const step = e.shiftKey ? 10 : 1;
      changeGraphic({
        x: clamp(
          layer.x +
            (step * (Number(key === "arrowright") - Number(key === "arrowleft")) * 100) /
              ((s.height * 16) / 9),
          0,
          100,
        ),
        y: clamp(
          layer.y +
            (step * (Number(key === "arrowdown") - Number(key === "arrowup")) * 100) / s.height,
          0,
          100,
        ),
      });
    } else return;
    e.preventDefault();
  };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, []);
  function open(label: string, initialValue = "") {
    if (label === "Output settings") {
      configure(s);
      setOptions({ studio: !!program, snap });
    }
    show(label);
    input(initialValue);
  }
  function screenshot() {
    canvas.current?.toBlob((blob) => {
      if (blob) download(air.name + ".png", blob);
    });
  }
  const menu = (
    <>
      <Menu
        trigger="File"
        items={[
          { label: "New show…", onClick: () => open("New show"), disabled: running },
          {
            label: "Open sample show",
            onClick: () => {
              set(initial);
              select(initial.scenes[1].id);
              studio(false);
            },
            disabled: running,
          },
          {
            label: "Open…",
            shortcut: "⌘O",
            onClick: () => importShow.current?.click(),
            disabled: running,
          },
          { label: "Save show", shortcut: "⌘S", onClick: saveShow },
          { label: "Save program still", onClick: screenshot },
          { label: "Output settings…", onClick: () => open("Output settings") },
        ]}
      />
      <Menu
        trigger="Edit"
        items={[
          { label: "Undo", onClick: () => undo?.(), disabled: !undo },
          { label: "Redo", onClick: () => redo?.(), disabled: !redo },
          {
            label: "Duplicate item",
            shortcut: "⌘D",
            disabled: !layer,
            onClick: () => layer && addGraphic(layer.kind, layer),
          },
          { label: "Remove item", shortcut: "Del", disabled: !layer, onClick: removeGraphic },
          {
            label: "Fill the canvas",
            shortcut: "F",
            disabled: !layer,
            onClick: () => changeGraphic({ x: 50, y: 50, size: 120 }),
          },
          { label: "Raise", shortcut: "]", disabled: !layer, onClick: () => arrange(1) },
          { label: "Lower", shortcut: "[", disabled: !layer, onClick: () => arrange(-1) },
          { label: "Deselect", shortcut: "Esc", onClick: () => pick("") },
        ]}
      />
      <Menu
        trigger="Scene"
        items={[
          { label: "New scene", onClick: () => open("New scene") },
          { label: "Add source", onClick: () => open("Add source") },
          { label: "Duplicate scene", onClick: () => add(item) },
          { label: "Previous scene", shortcut: "PgUp", onClick: () => switchScene(sceneIndex - 1) },
          { label: "Next scene", shortcut: "PgDn", onClick: () => switchScene(sceneIndex + 1) },
          { label: "Take", shortcut: "Space", disabled: !program, onClick: () => take() },
          { label: "Cut", shortcut: "C", disabled: !program, onClick: () => take(true) },
          ...transitions.map((transition) => ({
            label: transition,
            checked: (s.transition ?? "Fade") === transition,
            onClick: () => update({ transition }),
          })),
        ]}
      />
      <Menu
        trigger="Output"
        items={[
          {
            label: running ? "Stop recording" : "Start recording",
            shortcut: "⇧⌘R",
            onClick: start,
          },
          {
            label: paused ? "Resume recording" : "Pause recording",
            disabled: !running,
            onClick: pauseRecording,
          },
          {
            label: live ? "End rehearsal" : "Go live…",
            onClick: () => (live ? simulate(false) : open("Go live")),
          },
          { label: "Output settings…", onClick: () => open("Output settings") },
        ]}
      />
      <Menu
        trigger="View"
        items={[
          {
            label: "Preview before air",
            shortcut: "S",
            checked: !!program,
            onClick: () => studio(!program),
          },
          { label: "Snap to guides", checked: snap, onClick: () => snapping(!snap) },
          { label: "Session panel", onClick: () => panel(!right), checked: right },
          { label: "Scenes and takes", onClick: () => dock(!bottom), checked: bottom },
          { label: "Keyboard shortcuts", shortcut: "?", onClick: () => open("Keyboard shortcuts") },
        ]}
      />
    </>
  );
  const status = paused ? "Paused" : running ? "Recording" : live ? "Local rehearsal" : "Ready";
  const sceneOptions = (v: Scene) => (
    <Menu
      label={v.name + " options"}
      trigger={<Ellipsis size={14} />}
      items={[
        {
          label: "Rename",
          onClick: () => {
            select(v.id);
            open("Rename scene", v.name);
          },
        },
        { label: "Duplicate", onClick: () => add(v) },
        { label: "Move left", disabled: s.scenes[0] === v, onClick: () => moveScene(v, -1) },
        { label: "Move right", disabled: s.scenes.at(-1) === v, onClick: () => moveScene(v, 1) },
        {
          label: "Delete scene",
          disabled: s.scenes.length < 2,
          onClick: () => update({ scenes: s.scenes.filter((d) => d !== v) }),
        },
      ]}
    />
  );
  const layers = (
    <section>
      <b>Sources</b>
      {graphicList.toReversed().map((v) => (
        <div className="au-source" key={v.id}>
          <Button
            variant="ghost"
            onClick={() => {
              pick(v.id);
              change("Properties");
            }}
          >
            {v.kind}
          </Button>
          <Switch
            name={"Show " + v.kind + " in this scene"}
            on={!v.hidden}
            change={() =>
              modify({
                graphics: graphicList.map((g) =>
                  g === v ? Object.assign({}, v, { hidden: !v.hidden }) : g,
                ),
              })
            }
          />
        </div>
      ))}
      {tone && (
        <Button disabled={running} onClick={() => testTone(false)}>
          Remove test tone
        </Button>
      )}
      {(["Screen", "Camera"] as const).map((kind) => (
        <div className="au-source" key={kind}>
          <img src={kind === "Screen" ? "/media/desk.webp" : "/media/portrait.webp"} alt="" />
          <span>
            {kind === "Screen" ? <Monitor size={13} /> : <Camera size={13} />} {kind}
            <small>{sources.includes(kind) ? "Connected" : "Demo source"}</small>
          </span>
          <Menu
            label={kind + " options"}
            trigger={<Ellipsis size={14} />}
            items={[
              {
                label: sources.includes(kind) ? "Disconnect" : "Connect " + kind,
                disabled: running,
                onClick: () => (sources.includes(kind) ? disconnect(kind) : void connect(kind)),
              },
              { label: "Properties", onClick: () => change("Properties") },
            ]}
          />
          <Switch
            name={"Show " + kind + " in this scene"}
            on={item[kind]}
            change={() => modify({ [kind]: !item[kind] })}
          />
        </div>
      ))}
      {item.image && <Button onClick={() => modify({ image: "" })}>Remove overlay</Button>}
      {sources.includes("Microphone") && (
        <Button disabled={running} onClick={() => disconnect("Microphone")}>
          Disconnect microphone
        </Button>
      )}
      {bed && (
        <Button disabled={running} onClick={() => chooseBed("")}>
          Remove music bed
        </Button>
      )}
    </section>
  );
  return (
    <>
      <Header
        icon={Clapperboard}
        subtitle={menu}
        undo={undo}
        redo={redo}
        actions={
          <>
            <Tool label="Save show" icon={Download} onClick={saveShow} />
            {running && <Button onClick={pauseRecording}>{paused ? "Resume" : "Pause"}</Button>}
            <Button variant="primary" onClick={start}>
              <i className="au-dot" />
              {running ? "Stop recording" : "Record"}
            </Button>
          </>
        }
      />
      <div className="au-app au-record ws-column">
        <div className="ws-split">
          <div className="au-center ws-column">
            <div className="ws-toolbar">
              <b>{item.name}</b>
              <input
                aria-label="Session title"
                value={s.title}
                onChange={(e) => update({ title: e.target.value })}
              />
              <span className="ws-spacer" />
              <Button variant="ghost" onClick={() => open("Add source")}>
                <Plus size={16} />
                Add source
              </Button>
              <Tool
                icon={Magnet}
                label="Snap to guides"
                active={snap}
                onClick={() => snapping(!snap)}
              />
              <Tool
                icon={PanelBottom}
                label="Scenes and takes"
                active={bottom}
                onClick={() => dock(!bottom)}
              />
              <Tool
                icon={PanelRight}
                label="Session panel"
                active={right}
                onClick={() => panel(!right)}
              />
            </div>
            <div className={"au-stage" + (program ? " au-studio-stage" : "")}>
              {program && (
                <>
                  <canvas
                    ref={preview}
                    width={Math.round((s.height * 16) / 9)}
                    height={s.height}
                    aria-label="Preview"
                  />
                  <div className="au-switcher">
                    <b>Preview · {item.name}</b>
                    <Button variant="primary" onClick={() => take()}>
                      Take
                    </Button>
                    <Button onClick={() => take(true)}>Cut</Button>
                    <b>Program · {air.name}</b>
                  </div>
                </>
              )}
              <canvas
                ref={canvas}
                width={Math.round((s.height * 16) / 9)}
                height={s.height}
                aria-label="Recording preview"
                onPointerDown={(e) => {
                  if (!program && (item.kind === 1 || layer))
                    e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const n = snap && !e.altKey ? 5 : 1;
                  if (layer) {
                    changeGraphic({
                      x: clamp(Math.round(((e.clientX - r.left) * 100) / r.width / n) * n, 0, 100),
                      y: clamp(Math.round(((e.clientY - r.top) * 100) / r.height / n) * n, 0, 100),
                    });
                    return;
                  }
                  modify({
                    x: clamp(
                      Math.round((((e.clientX - r.left) * 100) / r.width - item.size / 2) / n) * n,
                      0,
                      100 - item.size,
                    ),
                    y: clamp(
                      Math.round(
                        (((e.clientY - r.top) * 100) / r.height - (item.size * 8) / 9) / n,
                      ) * n,
                      0,
                      100 - (item.size * 16) / 9,
                    ),
                  });
                }}
              />
            </div>
            {bottom && (
              <>
                <div className="ws-toolbar au-record-tabs">
                  <Tabs items={["Scenes", "Takes", "Stats"]} active={view} set={switchTo} />
                  <span className="ws-spacer" />
                  <Button variant="ghost" onClick={() => open("New scene")}>
                    <Plus size={15} />
                    New scene
                  </Button>
                </div>
                <div className="au-scenes">
                  {view === "Scenes" &&
                    s.scenes.map((v, index) => (
                      <div className="au-scene" key={v.id}>
                        <button
                          type="button"
                          aria-label={"Switch to " + v.name}
                          aria-pressed={v === item}
                          onClick={() => switchScene(index)}
                        >
                          <Thumbnail item={v} />
                          <span>
                            {index + 1}　{v.name}
                          </span>
                        </button>
                        {sceneOptions(v)}
                      </div>
                    ))}
                  {view === "Takes" &&
                    (!takes.length
                      ? "Record a local take to see it here."
                      : takes.map((t) => (
                          <div className="au-take" key={t.url}>
                            <video src={t.url} controls />
                            <span>
                              {clock(t.length, 1)}
                              <Tool
                                label="Download take"
                                icon={Download}
                                onClick={() =>
                                  download(
                                    t.title + (t.blob.type.includes("mp4") ? ".mp4" : ".webm"),
                                    t.blob,
                                  )
                                }
                              />
                              <Tool
                                icon={Trash2}
                                label="Delete take"
                                onClick={() => {
                                  URL.revokeObjectURL(t.url);
                                  urls.current.delete(t.url);
                                  store(takes.filter((v) => v !== t));
                                }}
                              />
                            </span>
                          </div>
                        )))}
                  {view === "Stats" && (
                    <div>
                      <b>{status}</b>
                      <p>
                        {takes.length} takes ·{" "}
                        {(takes.reduce((sum, v) => sum + v.blob.size, 0) / 1e6).toFixed(2)} MB
                      </p>
                      <p>
                        {sources.join(", ") || "Sample sources"} · {s.fps} fps
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
          {right && (
            <aside className="au-sidebar ws-column">
              <div className="ws-toolbar">
                <Tabs items={["Session", "Layers", "Properties"]} active={tab} set={change} />
              </div>
              <div className="ws-scroll">
                {tab === "Session" && (
                  <>
                    <section>
                      <div className="au-actions">
                        <b>Session</b>
                        <span className="ws-spacer" />
                        <Tool
                          icon={SlidersHorizontal}
                          label="Output settings"
                          onClick={() => open("Output settings")}
                        />
                      </div>
                      <div className="au-actions">
                        <b className="au-ready">{status}</b>
                        <span className="ws-spacer" />
                        <code>{clock(elapsed)}</code>
                      </div>
                      <div>
                        Mode<span>Local recording</span>
                      </div>
                      <div>
                        Output
                        <span>
                          {s.height}p · {s.fps} fps · {s.rate} Mbps
                        </span>
                      </div>
                      <div>
                        Disk<span>About {(s.rate * 0.45).toFixed(1)} GB/hr</span>
                      </div>
                      <Button onClick={() => (live ? simulate(false) : open("Go live"))}>
                        <Radio size={15} />
                        {live ? "End rehearsal" : "Go live…"}
                      </Button>
                    </section>
                    <section>
                      <div>
                        <b>Destinations</b>
                        <Tool
                          icon={Plus}
                          label="Add destination"
                          onClick={() => open("Add destination")}
                        />
                      </div>
                      {s.destinations.map((dest, k) => (
                        <div key={dest.name} className="au-source">
                          <Radio size={16} />
                          <span>
                            Workspaces
                            <small>
                              {dest.name} · {dest.enabled ? "Ready" : "Off"}
                            </small>
                          </span>
                          <Tool
                            icon={Trash2}
                            label={"Remove " + dest.name}
                            onClick={() =>
                              update({ destinations: s.destinations.filter((v) => v !== dest) })
                            }
                          />
                          <Switch
                            name={"Stream to " + dest.name}
                            on={dest.enabled}
                            change={() => {
                              const next = s.destinations.slice();
                              next[k] = { ...dest, enabled: !dest.enabled };
                              update({ destinations: next });
                            }}
                          />
                        </div>
                      ))}
                    </section>
                    <section>
                      <b>Audio</b>
                      {s.inputs.map((v, k) => (
                        <div key={v.name} className="au-bus">
                          <div className="au-actions">
                            {!k && <Mic size={14} />}
                            {k === 1 && <Music size={14} />}
                            <b>{v.name}</b>
                            <span className="ws-spacer" />
                            {!k && !sources.includes("Microphone") ? "Off" : db(v.level)}
                            {k === 2 ? (
                              <Tool
                                label="Listen to the mix"
                                icon={Headphones}
                                active={monitor}
                                onClick={() => {
                                  if (context.current && audio.current) {
                                    const ac = context.current;
                                    if (monitor) nodes.current[1].disconnect(ac.destination);
                                    else nodes.current[1].connect(ac.destination);
                                  }
                                  listen(!monitor);
                                  notify(
                                    monitor
                                      ? "Monitoring off"
                                      : "Monitoring the audio file during recording",
                                  );
                                }}
                              />
                            ) : (
                              <Tool
                                icon={v.muted ? VolumeX : Volume2}
                                label={"Mute " + v.name}
                                active={v.muted}
                                onClick={() => inputSetting(k, { muted: !v.muted })}
                              />
                            )}
                          </div>
                          <progress
                            value={
                              (k === 0 && !sources.includes("Microphone")) ||
                              (k === 1 && !bed) ||
                              v.muted
                                ? 0
                                : gain(v.level) * (0.61 + 0.12 * Math.cos(elapsed * 11))
                            }
                            max={1}
                          />
                          <Slider
                            name={v.name + " volume"}
                            min={-60}
                            max={12}
                            value={v.level}
                            change={(level) => inputSetting(k, { level })}
                          />
                        </div>
                      ))}
                    </section>
                  </>
                )}
                {tab !== "Properties" ? (
                  layers
                ) : (
                  <section>
                    {layer && (
                      <>
                        <b>{layer.kind}</b>
                        {layer.kind !== "Clock" && (
                          <input
                            className="ws-input"
                            aria-label="Text"
                            value={layer.content}
                            onChange={(e) => changeGraphic({ content: e.target.value })}
                          />
                        )}
                        <label>
                          Accent
                          <input
                            type="color"
                            aria-label="Accent"
                            value={layer.color}
                            onChange={(e) => changeGraphic({ color: e.target.value })}
                          />
                        </label>
                        <Slider
                          name="Size (px)"
                          label="Size (px)"
                          min={12}
                          max={160}
                          value={layer.size}
                          change={(size) => changeGraphic({ size })}
                        />
                        {(["x", "y"] as const).map((k) => (
                          <Slider
                            key={k}
                            name={"Position " + k}
                            label={"Position " + k}
                            value={layer[k]}
                            change={(val) => changeGraphic({ [k]: val })}
                          />
                        ))}
                        <Button onClick={removeGraphic}>Remove item</Button>
                      </>
                    )}
                    <b>Scene properties</b>
                    <input
                      className="ws-input"
                      aria-label="Scene name"
                      value={item.name}
                      onChange={(e) => modify({ name: e.target.value })}
                    />
                    <input
                      className="ws-input"
                      placeholder="Title overlay"
                      value={item.title}
                      onChange={(e) => modify({ title: e.target.value })}
                    />
                    <label>
                      Background{" "}
                      <input
                        type="color"
                        value={item.background}
                        onChange={(e) => modify({ background: e.target.value })}
                      />
                    </label>
                    <Slider
                      name="Camera opacity"
                      label="Camera opacity"
                      value={item.opacity}
                      change={(opacity) => modify({ opacity })}
                    />
                    {item.kind === 1 &&
                      (["x", "y", "size"] as const).map((key) => (
                        <Slider
                          key={key}
                          name={key}
                          label={key}
                          value={item[key]}
                          min={key === "size" ? 5 : 0}
                          max={key === "size" ? 40 : 100}
                          change={(v) => modify({ [key]: v })}
                        />
                      ))}
                  </section>
                )}
              </div>
            </aside>
          )}
        </div>
        <div className="ws-status">
          <span className="au-ready">{status}</span>　
          {program
            ? "Build the next shot in Preview, then Take it live"
            : "Space records · 1–9 switch scenes"}
          <span className="ws-spacer" />
          {Math.round((s.height * 16) / 9)} × {s.height} · {s.fps} fps ·{" "}
          {dirty ? "Edited · not saved" : "Saved"}
        </div>
      </div>
      <input
        hidden
        ref={importFile}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (f.size > 1000000) {
            notify("Choose an image smaller than 1 MB");
            return;
          }
          const reader = new FileReader();
          reader.addEventListener("load", () => modify({ image: String(reader.result) }));
          reader.readAsDataURL(f);
          e.target.value = "";
        }}
      />
      <input
        hidden
        ref={importSound}
        type="file"
        accept="audio/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const url = URL.createObjectURL(f);
          urls.current.add(url);
          chooseBed(url);
          e.target.value = "";
        }}
      />
      <input
        hidden
        type="file"
        accept=".json,application/json"
        ref={importShow}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            if (file.size > 5000000) throw Error();
            const data: Show = JSON.parse(await file.text());
            if (
              !Array.isArray(data.scenes) ||
              !data.scenes.length ||
              typeof data.title !== "string" ||
              ![480, 720, 1080].includes(data.height) ||
              ![24, 25, 30, 50, 60].includes(data.fps) ||
              !Number.isFinite(data.rate) ||
              data.inputs.length !== 3 ||
              !data.inputs.every((v) => typeof v.name === "string" && Number.isFinite(v.level)) ||
              !data.destinations.every((d) => typeof d.name === "string") ||
              !data.scenes.every(
                (v) =>
                  typeof v.id === "string" &&
                  typeof v.name === "string" &&
                  typeof v.title === "string" &&
                  [v.x, v.y, v.size, v.opacity].every(Number.isFinite) &&
                  (!v.image || /^data:image\/(png|jpeg|webp|gif);base64,/.test(v.image)) &&
                  (v.graphics ?? []).every(
                    (g) =>
                      typeof g.content === "string" &&
                      graphics.includes(g.kind) &&
                      [g.x, g.y, g.size].every(Number.isFinite),
                  ),
              )
            )
              throw Error();
            set({ ...initial, ...data });
            select(data.scenes[0].id);
            studio(false);
            pick("");
            notify("Show opened");
          } catch {
            notify("Choose a valid recording studio show file");
          }
        }}
      />
      <Modal title={dialog} open={!!dialog} onClose={() => show("")}>
        <div className="au-fields">
          {dialog === "Add source" ? (
            <>
              <b>Graphics</b>
              <div className="au-graphics">
                {graphics.map((v) => (
                  <Button key={v} onClick={() => addGraphic(v)}>
                    {v}
                  </Button>
                ))}
              </div>
              <b>Video and sound</b>
              {(["Screen", "Camera", "Microphone"] as const).map((kind) => (
                <Button
                  key={kind}
                  disabled={running}
                  onClick={() => (sources.includes(kind) ? disconnect(kind) : void connect(kind))}
                >
                  {sources.includes(kind) ? "Disconnect " : "Connect "}
                  {kind}
                </Button>
              ))}
              <Button
                onClick={() => {
                  show("");
                  importFile.current?.click();
                }}
              >
                Image
              </Button>
              <Button
                disabled={running}
                onClick={() => {
                  show("");
                  importSound.current?.click();
                }}
              >
                Audio file
              </Button>
              <Button
                disabled={running}
                onClick={() => {
                  testTone(true);
                  show("");
                  panel(true);
                  change("Layers");
                }}
              >
                Test tone
              </Button>
              <Button
                onClick={() => {
                  panel(true);
                  change("Layers");
                  show("");
                }}
              >
                Existing source
              </Button>
            </>
          ) : dialog === "Keyboard shortcuts" ? (
            <div className="au-fields">
              {[
                "Save show|Ctrl S",
                "Open show|Ctrl O",
                "Undo / redo|Ctrl Z / Y",
                "Start or stop recording|Ctrl Shift R",
                "Switch scene|1–9",
                "Previous / next scene|Page Up / Down",
                "Preview before air|S",
                "Take preview to air|Enter",
                "Cut to preview|C",
                "Duplicate graphic|Ctrl D",
                "Remove item|Delete",
                "Nudge 1 px (Shift for 10)|Arrows",
                "Lower / raise|[ / ]",
                "Move without snapping|Alt-drag",
              ].map((v) => (
                <div key={v} className="au-actions">
                  {v.split("|")[0]}
                  <span className="ws-spacer" />
                  <kbd>{v.split("|")[1]}</kbd>
                </div>
              ))}
            </div>
          ) : dialog === "Output settings" ? (
            <>
              <label>
                Show name
                <input
                  className="ws-input"
                  value={settings.title}
                  onChange={(e) => configure({ ...settings, title: e.target.value })}
                />
              </label>
              {(["height", "fps"] as const).map((k, i) => (
                <label key={k}>
                  {["Output size", "Frame rate"][i]}
                  <select
                    disabled={running}
                    className="ws-input"
                    value={settings[k]}
                    onChange={(e) => configure({ ...settings, [k]: +e.target.value })}
                  >
                    {[
                      [1080, 720, 480],
                      [24, 25, 30, 50, 60],
                    ][i].map((v) => (
                      <option key={v} value={v}>
                        {i
                          ? v + " fps"
                          : v + "p · " + (v === 480 ? 854 : Math.round((v * 16) / 9)) + " × " + v}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <label>
                Recording bitrate (Mbps)
                <Numeric
                  name="Recording bitrate (Mbps)"
                  min={1}
                  max={50}
                  value={settings.rate}
                  change={(rate) => configure({ ...settings, rate })}
                />
              </label>
              <label>
                Transition
                <select
                  className="ws-input"
                  value={settings.transition}
                  onChange={(e) => configure({ ...settings, transition: e.target.value })}
                >
                  {transitions.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Transition length (ms)
                <Numeric
                  name="Transition length (ms)"
                  min={50}
                  max={3000}
                  step={50}
                  value={settings.length ?? 300}
                  change={(length) => configure({ ...settings, length })}
                />
              </label>
              <div className="au-actions">
                <Switch
                  name="Studio mode"
                  on={options.studio}
                  change={() => setOptions({ ...options, studio: !options.studio })}
                />
                Studio mode
              </div>
              <div className="au-actions">
                <Switch
                  name="Snap to guides"
                  on={options.snap}
                  change={() => setOptions({ ...options, snap: !options.snap })}
                />
                Snap to guides
              </div>
              <div className="au-actions">
                <span className="ws-spacer" />
                <Button onClick={() => show("")}>Cancel</Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    set(settings);
                    if (options.studio !== !!program) studio(options.studio);
                    snapping(options.snap);
                    show("");
                  }}
                >
                  Apply
                </Button>
              </div>
            </>
          ) : dialog === "Go live" ? (
            <>
              <p>
                This local rehearsal previews your selected destinations. No video will be sent to a
                streaming platform.
              </p>
              <Button
                onClick={() => {
                  simulate(true);
                  show("");
                }}
              >
                Start rehearsal
              </Button>
            </>
          ) : (
            <>
              {dialog === "Add destination" && (
                <label>
                  Platform
                  <select
                    className="ws-input"
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                  >
                    {["YouTube", "X", "Twitch", "Custom"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              )}
              <input
                value={text}
                className="ws-input"
                placeholder={dialog === "Add destination" ? "Channel" : "Name"}
                onChange={(e) => input(e.target.value)}
              />
              <Button
                variant="primary"
                disabled={!text.trim()}
                onClick={() => {
                  if (dialog === "New show") {
                    const v = scene("Scene 1", 1);
                    v.Screen = false;
                    v.Camera = false;
                    set({ ...initial, scenes: [v], title: text.trim() });
                    select(v.id);
                    studio(false);
                  } else if (dialog === "New scene") add();
                  else if (dialog === "Rename scene") modify({ name: text.trim() });
                  else if (!s.destinations.some((d) => d.name === text.trim()))
                    update({
                      destinations: [
                        ...s.destinations,
                        { name: platform + " · " + text.trim(), enabled: false },
                      ],
                    });
                  show("");
                  input("");
                }}
              >
                {dialog === "New scene"
                  ? "Create scene"
                  : dialog === "Add destination"
                    ? "Add destination"
                    : dialog === "New show"
                      ? "Create show"
                      : "Save"}
              </Button>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
