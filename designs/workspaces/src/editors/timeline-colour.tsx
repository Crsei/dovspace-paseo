import { useRef, useState, type ReactNode } from "react";
import { Columns2, Eye, Film, Plus, RotateCcw } from "lucide-react";
import { Button, Tool, Modal, download, notify, useHistory } from "../ui";
import {
  TimelineHeader,
  RenderOverlay,
  useRender,
  SaveButton,
  Transport,
  Tabs,
  assets,
  shots,
  photo,
  stamp,
  filter,
  looks,
  defaults,
  drawFrame,
  useFrame,
  clamp,
  useClock,
  percent,
  png,
  position,
} from "./timeline-base";

const wheels = ["Lift", "Gamma", "Gain"];
const channels = ["Y", "R", "G", "B"];
const limits = {
  Exposure: [-3, 3, 0.05],
  Temperature: [-100, 100, 1],
  Tint: [-100, 100, 1],
  Contrast: [0, 200, 1],
  Pivot: [0, 1, 0.005],
  Saturation: [0, 200, 1],
  Hue: [-180, 180, 1],
};
type Name = keyof typeof limits;
const neutral = {
  Exposure: 0,
  Temperature: 0,
  Tint: 0,
  Contrast: 100,
  Pivot: 0.435,
  Saturation: 100,
  Hue: 0,
  curves: channels.map(() => [0, 0.25, 0.75, 1]),
  wheels: wheels.map(() => [0, 0, 0]),
};
type Grade = typeof neutral;
const initial = {
  grades: assets.map(() => ({
    ...neutral,
    Contrast: 102,
    Saturation: 108,
    curves: [[0, 0.21, 0.8, 1], ...neutral.curves.slice(1)],
    wheels: [
      [-0.02, 0, 0.04],
      [0.03, 0.03, 0.04],
      [0.03, 0, -0.05],
    ],
  })),
  custom: {} as Record<string, Grade>,
};
const duration = 31.25;
const shotStarts = [0, 5.5, 10, 14, 17, 21.5, 24.5, 27.5];
function gradeFilter(g: Grade) {
  return (
    "brightness(" +
    Math.pow(2, g.Exposure) +
    ") hue-rotate(" +
    g.Hue +
    "deg) saturate(" +
    g.Saturation +
    "%)"
  );
}
const validRows = (v: number[][], count: number, length: number, min: number, max: number) =>
  Array.isArray(v) &&
  v.length === count &&
  v.every(
    (row) =>
      Array.isArray(row) &&
      row.length === length &&
      row.every((n) => Number.isFinite(n) && n >= min && n <= max),
  );
function validGrade(g: Grade) {
  return (
    g &&
    (Object.keys(limits) as Name[]).every(
      (k) => Number.isFinite(g[k]) && g[k] >= limits[k][0] && g[k] <= limits[k][1],
    ) &&
    validRows(g.wheels, 3, 3, -1, 1) &&
    validRows(g.curves, 4, 4, 0, 1)
  );
}
// Feed a uniform RGB lattice through the same two stages as the preview.
function cube(grade: Grade) {
  const size = 17,
    canvas = document.createElement("canvas");
  canvas.width = size * size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const palette = ctx.createImageData(canvas.width, canvas.height);
  for (let i = 0; i < size ** 3; i++) {
    for (let channel = 0; channel < 3; channel++) {
      palette.data[i * 4 + channel] = ((Math.floor(i / size ** channel) % size) * 255) / (size - 1);
    }
    palette.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(palette, 0, 0);
  ctx.filter = gradeFilter(grade);
  ctx.drawImage(canvas, 0, 0);
  const sampled = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const table = transform(grade);
  const rows = [
    'TITLE "Workspace grade"',
    "LUT_3D_SIZE " + size,
    "DOMAIN_MIN 0 0 0",
    "DOMAIN_MAX 1 1 1",
  ];
  for (let i = 0; i < sampled.length; i += 4)
    rows.push(
      table.map((values, channel) => (values[sampled[i + channel]] / 255).toFixed(6)).join(" "),
    );
  return rows.join("\n") + "\n";
}

function curve(points: number[], v: number) {
  const x = clamp(v),
    slot = x <= 0.25 ? 0 : x > 0.75 ? 2 : 1;
  const t = (x - [0, 0.25, 0.75][slot]) / [0.25, 0.5, 0.25][slot];
  return points[slot] * (1 - t) + points[slot + 1] * t;
}
function transform(g: Grade) {
  return [0, 1, 2].map((channel) => {
    const gain = g.wheels[2][channel],
      gamma = g.wheels[1][channel],
      lift = g.wheels[0][channel];
    const tint = [g.Temperature * 0.18, -g.Tint * 0.27, -g.Temperature * 0.18][channel] / 100;
    return Array.from({ length: 256 }, (_, i) => {
      let v = ((i / 255 - g.Pivot) * g.Contrast) / 100 + g.Pivot + tint;
      v = Math.max(0, v * (1 + gain) + lift * (1 - v)) ** (1 / (1 + gamma));
      return 255 * curve(g.curves[channel + 1], curve(g.curves[0], v));
    });
  });
}
function drawScope(canvas: HTMLCanvasElement | null, data: ImageData, mode: string) {
  const ctx = canvas?.getContext("2d");
  if (!ctx || !canvas) return;
  const { width: w, height: h } = canvas;
  ctx.fillStyle = "#090909";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#313137";
  ctx.lineWidth = 1;
  ctx.fillStyle = "#aaa";
  ctx.font = "10px monospace";
  if (mode === "Histogram") {
    const bins = channels.slice(1).map(() => new Uint32Array(256));
    for (let i = 0; i < data.data.length; i += 16)
      for (let j = 0; j < 3; j++) bins[j][data.data[i + j]]++;
    const peak = Math.max(1, ...bins.map((b) => Math.max(...b)));
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    bins.forEach((counts, i) => {
      ctx.fillStyle = ["#f53748aa", "#49e473aa", "#4386ffaa"][i];
      ctx.beginPath();
      ctx.moveTo(0, h);
      counts.forEach((n, k) => ctx.lineTo((k * w) / 255, h - h * Math.sqrt(n / peak)));
      ctx.lineTo(w, h);
      ctx.fill();
    });
    ctx.restore();
    return;
  }
  const vector = mode === "Vectorscope";
  if (vector) {
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, h * 0.47, 0, Math.PI * 2);
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    const labels = ["R", "Mg", "B", "Cy", "G", "Yl"];
    labels.forEach((s, i) =>
      ctx.fillText(
        s,
        w / 2 + h * 0.4 * Math.cos((i * Math.PI) / 3 - 2),
        h / 2 + h * 0.4 * Math.sin((i * Math.PI) / 3 - 2),
      ),
    );
  } else
    for (let n = 0; n <= 4; n++) {
      ctx.fillText(String(100 - 25 * n), 0, Math.min(h - 3, (n * h) / 4 + 10));
      ctx.fillRect(20, (n * h) / 4, w - 20, 0.25);
    }
  const pixels = ctx.getImageData(0, 0, w, h);
  const dot = (x: number, y: number, r: number, g: number, b: number) => {
    const p = (Math.floor(clamp(x, 0, w - 1)) + Math.floor(clamp(y, 0, h - 1)) * w) * 4;
    pixels.data[p] += r;
    pixels.data[p + 1] += g;
    pixels.data[p + 2] += b;
  };
  const bytes = data.data;
  for (let j = 0; j < bytes.length; j += 44) {
    const r = bytes[j],
      g = bytes[j + 1],
      b = bytes[j + 2],
      Y = 0.299 * r + 0.587 * g + 0.114 * b;
    const x = ((j / 4) % data.width) / data.width;
    if (vector)
      dot(w * 0.5 + (b - Y) * 0.56, h * 0.5 - (r - Y) * 0.7, r * 0.45, g * 0.45, b * 0.45);
    else if (mode === "Waveform") dot(w * x, h * (1 - Y / 255), 61, 61, 61);
    else {
      dot(15 + (x * (w - 15)) / 3, h * (1 - r / 255), 94, 10, 6);
      dot(15 + ((1 + x) * (w - 15)) / 3, h * (1 - g / 255), 10, 100, 10);
      dot(15 + ((2 + x) * (w - 15)) / 3, h * (1 - b / 255), 10, 35, 110);
    }
  }
  ctx.putImageData(pixels, 0, 0);
}
function resetButton(name: string, fn: () => void) {
  return <Tool icon={RotateCcw} label={"Reset " + name} onClick={fn} />;
}
function pointId(n: number) {
  return "point-" + n;
}
export function Colour() {
  const { state: s, set, undo, redo, save } = useHistory(initial);
  const c = useClock(duration);
  const index = shotStarts.findLastIndex((t) => t <= c.t);
  const shotLength = (shotStarts[index + 1] ?? duration) - shotStarts[index];
  const g = s.grades[index];
  const [a, b] = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)];
  const screen = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [copied, copy] = useState<Grade | null>(null);
  const [format, chooseFormat] = useState("cube");
  const encoder = useRender(screen, c, "graded-film");
  const [modes, mode] = useState(["RGB parade", "Vectorscope"]);
  const [channel, pick] = useState("Y");
  const [split, compare] = useState(false);
  const [disabled, bypass] = useState(false);
  const [dialog, show] = useState("");
  const [name, title] = useState("");
  const [mobile, panel] = useState("Wheels");
  const [splitAt, cut] = useState(0.5);
  const points = g.curves[channels.indexOf(channel)];
  function update(p: Partial<Grade>) {
    const grades = s.grades.slice();
    grades[index] = { ...g, ...p };
    set({ ...s, grades });
  }
  function wheel(i: number, values: number[]) {
    const next = g.wheels.slice();
    next[i] = values;
    update({ wheels: next });
  }
  function edit(values: number[]) {
    const next = g.curves.slice();
    next[channels.indexOf(channel)] = values;
    update({ curves: next });
  }
  const activeSrc = photo(assets[index]);
  useFrame(screen, activeSrc, (ctx, img) => {
    const { width: w, height: h } = ctx.canvas;
    const scale = 100 + (3 * (c.t - shotStarts[index])) / shotLength;
    drawFrame(ctx, img, { ...defaults, scale });
    if (!disabled) {
      const source = ctx.getImageData(0, 0, w, h);
      ctx.filter = gradeFilter(g);
      ctx.drawImage(ctx.canvas, 0, 0);
      ctx.filter = "none";
      const image = ctx.getImageData(0, 0, w, h),
        rgb = transform(g);
      for (let j = 0; j < image.data.length; j += 4) {
        image.data[j] = rgb[0][image.data[j]];
        image.data[j + 1] = rgb[1][image.data[j + 1]];
        image.data[j + 2] = rgb[2][image.data[j + 2]];
      }
      ctx.putImageData(image, 0, 0);
      if (split) {
        ctx.putImageData(source, 0, 0, 0, 0, w * splitAt, h);
        ctx.fillStyle = "white";
        ctx.fillRect(w * splitAt, 0, 2, h);
      }
    }
    const result = ctx.getImageData(0, 0, w, h);
    drawScope(a.current, result, modes[0]);
    drawScope(b.current, result, modes[1]);
  });
  function auto() {
    const ctx = screen.current?.getContext("2d");
    if (!ctx) return;
    const data = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
    let r = 0,
      green = 0,
      blue = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      green += data[i + 1];
      blue += data[i + 2];
    }
    const count = data.length / 4;
    update({
      Temperature: clamp((blue - r) / count, -100, 100),
      Tint: clamp((green - (r + blue) / 2) / count, -100, 100),
      Exposure: clamp(Math.log2((110 * count * 3) / (1 + r + green + blue)), -2, 2),
    });
  }
  function run(cmd: string) {
    switch (cmd) {
      case "Undo":
        undo?.();
        return;
      case "Redo":
        redo?.();
        return;
      case "Save grade":
        save();
        download("grades.json", JSON.stringify(s, null, 2), "application/json");
        return;
      case "Open grade…":
        file.current?.click();
        return;
      case "Export…":
        show("Export");
        return;
      case "Copy grade":
        copy(g);
        notify("Grade copied");
        return;
      case "Paste grade":
        if (copied) update(copied);
        else notify("Copy a grade first.");
        return;
      case "Before and after":
        compare(!split);
        return;
      case "Turn the grade on":
      case "Turn the grade off":
        bypass(!disabled);
        return;
      case "Save as a look…":
        show("Save as a look");
        return;
      case "Reset this shot":
        update(neutral);
        return;
      case "Apply to every shot":
        set({ ...s, grades: s.grades.map(() => g) });
        return;
      case "Auto balance":
        auto();
        return;
      default:
        show(cmd);
    }
  }
  function movePoint(e: React.PointerEvent<SVGSVGElement>) {
    if (!e.buttons) return;
    const x = position(e),
      box = e.currentTarget.getBoundingClientRect();
    const current = points.slice();
    current[x < 0.12 ? 0 : x < 0.5 ? 1 : x < 0.875 ? 2 : 3] = clamp(
      1 - (e.clientY - box.top) / box.height,
    );
    edit(current);
  }
  const menus = {
    File: ["Open grade…", "Save grade", "Export…"],
    Edit: ["Undo", "Redo", "Copy grade", "Paste grade", "Apply to every shot", "Reset this shot"],
    Colour: [
      "Auto balance",
      "Save as a look…",
      "Before and after",
      disabled ? "Turn the grade on" : "Turn the grade off",
    ],
  };
  const dial = (label: string, i: number) => {
    const [r, green, blue] = g.wheels[i];
    function onMove(e: React.PointerEvent<HTMLDivElement>) {
      if (!e.buttons) return;
      const box = e.currentTarget.getBoundingClientRect();
      const x = position(e) - 0.5,
        y = clamp((e.clientY - box.top) / box.height) - 0.5;
      const k = Math.min(1, 0.45 / Math.hypot(x, y));
      const master = (r + green + blue) / 3;
      wheel(i, [master - k * x + 0.5 * y * k, master - y * k, master + x * k + 0.5 * y * k]);
    }
    const x = (blue - r) / 2,
      y = (r + green + blue) / 3 - green;
    return (
      <div className="tl-dial" key={label}>
        <div className="tl-pair">
          {label}
          {resetButton(label.toLowerCase(), () => wheel(i, [0, 0, 0]))}
        </div>
        <div
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            onMove(e);
          }}
          onPointerMove={onMove}
          className="tl-wheel"
        >
          <i style={{ left: percent(0.5 + x), top: percent(0.5 + y) }} />
        </div>
        <input
          type="range"
          aria-label={label + " brightness"}
          style={{
            background:
              "linear-gradient(to right,var(--fg) " +
              percent(((r + green + blue) / 3 + 0.35) / 0.7) +
              ",var(--hover) 0)",
          }}
          min={-0.35}
          max={0.35}
          step={0.01}
          value={(r + green + blue) / 3}
          onChange={(e) =>
            wheel(
              i,
              g.wheels[i].map((v) => v - (r + green + blue) / 3 + +e.target.value),
            )
          }
        />
        <div className="tl-pair">
          {g.wheels[i].map((v, n) => (
            <small key={channels[n]}>{v.toFixed(2)}</small>
          ))}
        </div>
      </div>
    );
  };
  function section(key: string, body: ReactNode) {
    return (
      <section className={"tl-" + key.toLowerCase() + (mobile === key ? " tl-shown" : "")}>
        {body}
      </section>
    );
  }
  return (
    <>
      <TimelineHeader
        icon={Film}
        menus={menus}
        undo={undo}
        redo={redo}
        run={run}
        actions={<SaveButton onClick={() => show("Export")} />}
      />
      <div className="tl tl-grade ws-column">
        <div className="ws-split">
          {section(
            "Looks",
            <>
              <div className="ws-toolbar">
                Looks
                <span className="ws-spacer" />
                <Tool label="Save as a look" icon={Plus} onClick={() => show("Save as a look")} />
              </div>
              <div className="tl-presets">
                {[...Object.keys(looks), ...Object.keys(s.custom)].map((key) => {
                  const preset = looks[key] || {};
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        bypass(false);
                        update(
                          s.custom[key] || {
                            ...neutral,
                            Contrast: preset.contrast ?? 100,
                            Temperature: preset.warmth ?? 0,
                            Exposure: Math.log2((preset.brightness || 100) / 100),
                            Saturation: preset.saturation ?? 100,
                          },
                        );
                      }}
                    >
                      <img src={activeSrc} alt="" style={{ filter: filter(preset) }} />
                      {key}
                    </button>
                  );
                })}
              </div>
            </>,
          )}
          <div className="tl-main ws-column">
            <div className="tl-film">
              {split && !disabled && (
                <div className="tl-compare-labels">
                  <span>Before</span>
                  <span>After</span>
                </div>
              )}
              <canvas
                width={864}
                height={486}
                ref={screen}
                aria-label="Graded frame"
                onPointerDown={(e) => {
                  if (split) {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    cut(position(e));
                  }
                }}
                onPointerMove={(e) => {
                  if (split && e.buttons) cut(position(e));
                }}
              />
            </div>
            <div className="tl-player ws-toolbar">
              <Transport clock={c} edits={shotStarts} label="shot" />
              <time>
                {stamp(c.t)} / {stamp(duration)}
              </time>
              <span className="ws-spacer" />
              <Tool
                icon={Columns2}
                label="Before and after"
                active={split}
                onClick={() => compare(!split)}
              />
              <Tool
                icon={Eye}
                label={disabled ? "Turn the grade on" : "Turn the grade off"}
                active={disabled}
                onClick={() => bypass(!disabled)}
              />
              {resetButton("this shot", () => run("Reset this shot"))}
            </div>
          </div>
          {section(
            "Scopes",
            [a, b].map((ref, n) => (
              <div key={pointId(n)}>
                <select
                  aria-label={"Scope " + (n + 1)}
                  className="ws-input"
                  value={modes[n]}
                  onChange={(e) => {
                    const next = modes.slice();
                    next[n] = e.target.value;
                    mode(next);
                  }}
                >
                  {["RGB parade", "Waveform", "Vectorscope", "Histogram"].map((label) => (
                    <option key={label}>{label}</option>
                  ))}
                </select>
                <canvas ref={ref} width={300} height={228} />
              </div>
            )),
          )}
        </div>
        <div className="tl-shots">
          {shots.map((label, i) => (
            <button
              type="button"
              key={label}
              aria-label={"Shot " + (i + 1) + ", " + label}
              aria-pressed={index === i}
              onClick={() => c.seek(shotStarts[i])}
            >
              <img src={photo(assets[i])} alt="" />
              <span>
                {i + 1} {label}
              </span>
            </button>
          ))}
        </div>
        <div className="tl-grade-tabs">
          <Tabs
            active={mobile}
            options={["Wheels", "Curves", "Primaries", "Looks", "Scopes"]}
            onSelect={panel}
          />
        </div>
        <div className="tl-lower">
          {section(
            "Wheels",
            <>
              <div className="tl-pair">
                <b>Colour wheels</b>
                <Button variant="ghost" onClick={auto}>
                  Auto balance
                </Button>
              </div>
              <div>{wheels.map(dial)}</div>
            </>,
          )}
          {section(
            "Curves",
            <>
              <div className="tl-pair">
                Curves
                <Tabs options={channels} active={channel} onSelect={pick} />
                {resetButton("this curve", () => edit(neutral.curves[0]))}
              </div>
              <svg
                viewBox="0 0 200 200"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  movePoint(e);
                }}
                onPointerMove={movePoint}
              >
                <polyline
                  fill="none"
                  stroke={
                    ["currentColor", "#e74f4c", "#2fba61", "#4388ff"][channels.indexOf(channel)]
                  }
                  strokeWidth="1.5"
                  points={points
                    .map((v, i) => [0, 50, 150, 200][i] + "," + (1 - v) * 200)
                    .join(" ")}
                />
                {points.map((v, i) => (
                  <circle
                    key={pointId(i)}
                    cx={[0, 50, 150, 200][i]}
                    cy={(1 - v) * 200}
                    r={4}
                    stroke="currentColor"
                    fill="var(--bg)"
                  />
                ))}
              </svg>
            </>,
          )}
          {section(
            "Primaries",
            <>
              <b>Primaries</b>
              <div>
                {(Object.keys(limits) as Name[]).map((key) => {
                  const [min, max, step] = limits[key];
                  const props = {
                    min,
                    max,
                    step,
                    value: +g[key].toFixed(3),
                    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
                      update({ [key]: clamp(+e.target.value, min, max) }),
                  };
                  return (
                    <div key={key} className="tl-primary">
                      <span>{key}</span>
                      <input
                        type="range"
                        aria-label={key}
                        style={{
                          background:
                            "linear-gradient(to right,var(--fg) " +
                            percent((g[key] - min) / (max - min)) +
                            ",var(--hover) 0)",
                        }}
                        {...props}
                      />
                      <input
                        type="number"
                        className="ws-input"
                        aria-label={key + " value"}
                        {...props}
                      />
                    </div>
                  );
                })}
              </div>
            </>,
          )}
        </div>
      </div>
      <input
        type="file"
        hidden
        accept=".json"
        ref={file}
        onChange={async (e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (!chosen) return;
          try {
            const parsed = JSON.parse(await chosen.text()) as typeof initial;
            if (
              !Array.isArray(parsed.grades) ||
              parsed.grades.length !== shots.length ||
              !parsed.grades.every(validGrade) ||
              !parsed.custom ||
              typeof parsed.custom !== "object" ||
              Array.isArray(parsed.custom) ||
              !Object.values(parsed.custom).every(validGrade) ||
              Object.keys(parsed.custom).some((k) => k in looks)
            )
              throw Error();
            set(parsed);
            notify("Grades loaded");
          } catch {
            notify("Choose a saved grade JSON for this film.");
          }
        }}
      />
      <RenderOverlay clock={c} encoder={encoder} />
      <Modal title={dialog} open={!!dialog} onClose={() => show("")}>
        {dialog === "Export" ? (
          <div className="tl-form">
            <p>
              A LUT carries the selected shot’s grade into another application. Video exports play
              the film once without audio.
            </p>
            <label className="tl-pair">
              Format
              <select
                className="ws-input"
                value={format}
                onChange={(e) => chooseFormat(e.target.value)}
              >
                <option value="cube">LUT for this shot (.cube)</option>
                <option value="png">Graded still (.png)</option>
                <option value="video/webm;codecs=vp9">Film, WebM · VP9</option>
                <option value="video/webm;codecs=vp8">Film, WebM · VP8</option>
                <option value="video/mp4">Film, MP4 · browser encoder</option>
                <option value="json">Project (.json)</option>
              </select>
            </label>
            <div className="tl-pair">
              <Button onClick={() => show("")}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  show("");
                  if (format === "cube") download("grade-" + (index + 1) + ".cube", cube(g));
                  else if (format === "json") run("Save grade");
                  else {
                    compare(false);
                    bypass(false);
                    requestAnimationFrame(() =>
                      requestAnimationFrame(() => {
                        if (format === "png") png(screen.current, "grade");
                        else encoder.record(format);
                      }),
                    );
                  }
                }}
              >
                Export
              </Button>
            </div>
          </div>
        ) : (
          <div className="tl-form">
            <p>Keeps this shot’s grade in the looks panel.</p>
            <input
              aria-label="Name"
              className="ws-input"
              value={name}
              placeholder="Look name"
              onChange={(e) => title(e.target.value)}
            />
            <Button
              disabled={!name.trim() || name.trim() in looks || name.trim() in s.custom}
              onClick={() => {
                set({ ...s, custom: { ...s.custom, [name.trim()]: g } });
                title("");
                show("");
              }}
            >
              Save look
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}
