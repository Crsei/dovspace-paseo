import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowLeftRight,
  Brush,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crop,
  Download,
  Eye,
  Flag,
  FlipHorizontal,
  FlipVertical,
  Info,
  Maximize,
  PanelRight,
  Pipette,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Star,
  Upload,
} from "lucide-react";
import { Header, Button, Tool, Menu, Modal, notify, download, useHistory } from "../ui";
import { Tabs, Histogram, Slider, useScale, ExportDialog } from "./photos-common";
import { pixelFilter } from "./photos-pixels";
import { buffer, media, load, cover, importImage, type Point, type Tune } from "./photos-engine";

const recipes: Record<string, Tune> = {
  "Desert gold": { Temperature: 36, Contrast: 18, Exposure: 0.28 },
  "Alpine air": { Exposure: 0.14, Temperature: -20, Vibrance: 30 },
  "Soft cinema": { Contrast: -12, Tint: 15, Temperature: 15, Fade: 10 },
  "Silver halide": { Contrast: 38, Saturation: -100 },
  "Quiet morning": { Exposure: 0.36, Saturation: -29, Highlights: -17 },
  "Deep forest": { Exposure: -0.24, Tint: -22, Saturation: 30, Contrast: 16 },
  Editorial: { Contrast: 35, Vibrance: 23, Exposure: 0.2 },
  "Blue hour": { Exposure: -0.16, Contrast: 14, Shadows: 18, Temperature: -23 },
};
const port = ["landscape", "city", "coast", "architecture", "sea", "forest", "mountain", "desert"];
const names = [
  "Lake house, blue hour",
  "City after dark",
  "Evening waves",
  "Low cloud over the city",
  "Sea breeze",
  "Forest light",
  "First light on the peak",
  "The ridge",
];
const groups: Record<string, string[]> = {
  Light: ["Exposure", "Contrast", "Highlights", "Shadows", "Whites", "Blacks"],
  Color: ["Temperature", "Tint", "Vibrance", "Saturation"],
  "Tone curve": ["Midtones", "Fade"],
  "Color mixer": ["Red", "Green", "Blue"],
  "Color grading": ["Warm shadows", "Cool lights"],
  Detail: ["Texture", "Clarity", "Sharpening", "Noise reduction", "Softness"],
  Effects: ["Dehaze", "Vignette", "Grain", "Grain size"],
  Optics: ["Distortion"],
};
interface Photo {
  src: string;
  title: string;
  stars: number;
  picked: boolean;
  rejected?: boolean;
  width: number;
  height: number;
  tune: Tune;
  keywords: string;
  log: { event: string; tune: Tune }[];
}
function seed() {
  const photos: Photo[] = port.map((key, i) => {
    const tune = i === 0 ? recipes["Blue hour"] : {};
    return {
      src: media(key),
      title: names[i],
      stars: [5, 4, 4, 3, 4, 3, 5, 4][i],
      picked: [0, 1, 2, 6].includes(i),
      width: 1280,
      height: 960,
      tune,
      keywords: key,
      log: [
        { event: "Original", tune: {} },
        ...(i === 0 ? [{ event: "Preset · Blue hour", tune }] : []),
      ],
    };
  });
  return { photos, recipes };
}
function develop(el: HTMLCanvasElement, img: HTMLImageElement, t: Tune, clipping = false) {
  const c = el.getContext("2d", { willReadFrequently: true })!;
  const { width: w, height: h } = el;
  const v = (key: string) => t[key] || 0;
  const rad = ((v("Angle") + v("Rotation")) * Math.PI) / 180;
  const zoom = 1 + v("Crop") / 100 + v("Distortion") / 300;
  c.fillStyle = "#151515";
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(rad);
  c.scale(zoom * (v("Flip X") ? -1 : 1), zoom * (v("Flip Y") ? -1 : 1));
  c.translate(-w / 2, -h / 2);
  if (v("Softness") || v("Noise reduction"))
    c.filter =
      "blur(" + (Math.abs(v("Softness")) / 14 + Math.abs(v("Noise reduction")) / 50) + "px)";
  cover(c, img, w, h);
  c.restore();
  if (v("Sharpening") || v("Texture"))
    pixelFilter(c, { Sharpen: v("Sharpening") + v("Texture") / 3 });
  const pixels = c.getImageData(0, 0, w, h);
  const a = pixels.data;
  const light = 2 ** v("Exposure"),
    contrast = 1 + v("Contrast") / 100 + v("Clarity") / 200 + v("Dehaze") / 180;
  const red = v("Temperature") * 0.78 + v("Red"),
    green = v("Green") - v("Tint") * 0.54,
    blue = v("Blue") - v("Temperature") * 0.8;
  const sat = 1 + (v("Saturation") + v("Vibrance") * 0.5) / 100;
  const dark = v("Shadows") * 0.5 + v("Blacks") * 0.45,
    white = v("Highlights") * 0.55 + v("Whites") * 0.45,
    fade = v("Fade") * 0.6,
    mid = v("Midtones") * 0.7;
  const warm = v("Warm shadows") * 0.6,
    cool = v("Cool lights") * 0.6,
    grain = v("Grain") * 0.4,
    grainSize = 1 + Math.floor(v("Grain size") / 20),
    vig = v("Vignette") * 0.55;
  const mask = v("Mask exposure") * 52;
  for (let i = 0; i < a.length; i += 4) {
    const brightness = a[i] * 0.28 + a[i + 1] * 0.58 + a[i + 2] * 0.14;
    const x = ((i / 4) % w) / w,
      y = Math.floor(i / 4 / w) / h,
      f = brightness / 255;
    const distance = (x - 0.5) ** 2 + (y - 0.5) ** 2;
    const m =
      v("Mask") === 1
        ? Math.max(0, 1 - ((x - v("Mask X") / 100) ** 2 + (y - v("Mask Y") / 100) ** 2) * 10)
        : 1 - y;
    const tone =
      ((brightness * light - 128) * contrast + 128) * (1 - fade / 255) +
      fade +
      dark * (1 - f) ** 2 +
      white * f * f +
      mid * f * (1 - f) * 4 +
      grain * (((Math.floor(i / 4 / grainSize) * 308) % 511) / 511 - 0.5) -
      vig * distance * 3 +
      mask * m;
    a[i] = tone + (a[i] - brightness) * sat + red + warm * (1 - f);
    a[i + 1] = tone + (a[i + 1] - brightness) * sat + green;
    a[i + 2] = tone + (a[i + 2] - brightness) * sat + blue + cool * f;
    if (clipping) {
      if (a[i] === 255 || a[i + 1] === 255 || a[i + 2] === 255) {
        a[i] = 255;
        a[i + 1] = a[i + 2] = 0;
      } else if (!a[i] && !a[i + 1] && !a[i + 2]) a[i + 2] = 255;
    }
  }
  c.putImageData(pixels, 0, 0);
}
const commands: Record<string, string[]> = {
  File: [
    "Import photographs",
    "Export photographs",
    "Save development recipe",
    "Load recipe",
    "Back up catalog recipes",
  ],
  Edit: [
    "Undo",
    "Redo",
    "Copy settings",
    "Paste settings",
    "Sync to selected",
    "Reset to original",
  ],
  Photo: [
    "Create virtual copy",
    "Pick photograph",
    "Reject photograph",
    "Rotate clockwise",
    "Remove from catalog",
  ],
  View: ["Library", "Develop", "Compare", "Show original", "Highlight clipping", "Full screen"],
  Help: ["Shortcuts & about"],
};
async function encodedPhoto(q: Photo, format: string, quality: number, edge: number) {
  const ratio = edge ? Math.min(1, edge / Math.max(q.width, q.height)) : 1;
  const out = buffer(Math.round(q.width * ratio), Math.round(q.height * ratio));
  develop(out, await load(q.src), q.tune);
  return new Promise<Blob>((resolve, reject) =>
    out.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode image"));
      },
      "image/" + format,
      quality / 100,
    ),
  );
}
const tools = [
  "Adjust photograph",
  "Crop and straighten",
  "Local masks",
  "White balance picker",
  "Photo information",
];
const icons = [SlidersHorizontal, Crop, Brush, Pipette, Info];

export default function Development() {
  const [init] = useState(seed);
  const { state, set, undo, redo } = useHistory(init);
  const { photos } = state;
  const [current, select] = useState(0),
    [multi, mark] = useState([0]);
  const index = photos[current] ? current : 0;
  const p = photos[index];
  const [view, mode] = useState("Compare"),
    [tab, choose] = useState("Adjust"),
    [tool, pick] = useState(tools[0]);
  const [panel, show] = useState(innerWidth > 980),
    [full, expand] = useState(false);
  const [modal, open] = useState(""),
    [input, enter] = useState("");
  const [split, divide] = useState(50),
    [original, peek] = useState(false),
    [zoom, magnify] = useState(1);
  const [hist, refresh] = useState(0),
    [pickedOnly, limit] = useState(false);
  const [clipping, highlight] = useState(false);
  const inputRecipe = useRef<HTMLInputElement>(null);
  const [copy, copyTune] = useState<Tune>();
  const [collection, filterCollection] = useState("All photographs"),
    [groupFilter, filterGroup] = useState("All presets");
  const [search, query] = useState(""),
    [rating, rate] = useState(0),
    [sort, order] = useState("Original order");
  const [opened, toggle] = useState(["Light", "Color"]);
  const [before, snapshot] = useState<Tune>();
  const canvas = useRef<HTMLCanvasElement>(null),
    stage = useRef<HTMLDivElement>(null),
    file = useRef<HTMLInputElement>(null);
  const scale = useScale(stage, p.width, p.height, 90);
  const tune = p.tune;
  function patch(part: Partial<Photo>) {
    const updates = photos.slice();
    updates[index] = { ...p, ...part };
    set({ ...state, photos: updates });
  }
  function apply(next: Tune, event: string) {
    const log = p.log[0]?.event === event ? p.log.slice(1) : p.log;
    patch({ tune: next, log: [{ event, tune: next }, ...log].slice(0, 25) });
  }
  function adjust(k: string, value: number) {
    apply({ ...tune, [k]: value }, k);
  }
  function goto(i: number, multiple = false) {
    if (i < 0 || i >= photos.length) return;
    if (multiple) {
      const next = multi.includes(i) ? multi.filter((id) => id !== i) : [...multi, i];
      if (next.length) {
        mark(next);
        if (!next.includes(index)) select(next[0]);
      }
    } else {
      mark([i]);
      select(i);
    }
    snapshot(undefined);
    magnify(1);
  }
  function sync() {
    const updates = photos.slice();
    multi.forEach((i) => {
      if (i !== index && photos[i])
        updates[i] = {
          ...photos[i],
          tune,
          log: [{ event: "Synced settings", tune }, ...photos[i].log],
        };
    });
    set({ ...state, photos: updates });
    notify("Synced " + multi.length + " photos");
  }
  async function exportPhotos(
    name: string,
    format: string,
    quality: number,
    edge: number,
    batch: boolean,
    recipe: boolean,
  ) {
    try {
      if (!batch) {
        download(name + "." + format, await encodedPhoto(p, format, quality, edge));
        return;
      }
      const { zipSync, strToU8 } = await import("fflate");
      const entries: Record<string, Uint8Array> = {};
      for (const [i, q] of photos.entries()) {
        if (!multi.includes(i) && !(index === i && !multi.some((j) => photos[j]))) continue;
        const base = i + 1 + "-" + q.title.replace(/[^a-zA-Z0-9_ .-]/g, "_");
        entries[base + "." + format] = new Uint8Array(
          await (await encodedPhoto(q, format, quality, edge)).arrayBuffer(),
        );
        if (recipe) entries[base + ".json"] = strToU8(JSON.stringify(q.tune));
      }
      download(
        name + ".zip",
        new Blob([Uint8Array.from(zipSync(entries, { level: 0 }))], { type: "application/zip" }),
      );
    } catch {
      notify("Could not export photographs. Try a smaller size.");
    }
  }
  async function loadRecipe(f: File) {
    try {
      if (f.size > 100000) throw new Error();
      const recipe = JSON.parse(await f.text());
      if (
        !recipe ||
        typeof recipe !== "object" ||
        Array.isArray(recipe) ||
        Object.values(recipe).some(
          (value) =>
            typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 10000,
        )
      )
        throw new Error();
      apply(recipe, "Loaded recipe");
    } catch {
      notify("Choose a development recipe in JSON format.");
    }
  }
  function run(cmd: string) {
    switch (cmd) {
      case "Export photographs":
        open("Export");
        break;
      case "Load recipe":
        inputRecipe.current?.click();
        break;
      case "Back up catalog recipes":
        download(
          "catalog.json",
          JSON.stringify(
            photos.map(({ title, tune: settings, stars, picked, rejected, keywords }) => ({
              title,
              tune: settings,
              stars,
              picked,
              rejected,
              keywords,
            })),
            null,
            2,
          ),
          "application/json",
        );
        break;
      case "Sync to selected":
        sync();
        break;
      case "Show original":
        peek(!original);
        break;
      case "Highlight clipping":
        highlight(!clipping);
        break;
      case "Reject photograph":
        patch({ rejected: !p.rejected, picked: false });
        break;
      case "Create virtual copy":
        set({ ...state, photos: [...photos, { ...p, title: p.title + " · Copy" }] });
        select(photos.length);
        mark([photos.length]);
        break;
      case "Remove from catalog": {
        if (photos.length < 2) {
          notify("Keep one photograph in the catalog");
          break;
        }
        set({ ...state, photos: photos.filter((_, i) => i !== index) });
        goto(Math.min(index, photos.length - 2));
        break;
      }
      case "Import photographs":
      case "Import":
        file.current?.click();
        break;
      case "Save development recipe":
      case "Save recipe":
        download(p.title + ".json", JSON.stringify(tune, null, 2), "application/json");
        break;
      case "Undo":
        undo?.();
        break;
      case "Redo":
        redo?.();
        break;
      case "Copy settings":
      case "Copy development settings":
        copyTune(tune);
        notify("Settings copied");
        break;
      case "Paste settings":
        if (copy) apply(copy, "Pasted settings");
        else notify("Copy development settings first");
        break;
      case "Reset to original":
      case "Original":
        apply({}, cmd);
        break;
      case "Pick photograph":
        patch({ picked: !p.picked, rejected: false });
        break;
      case "Rotate left":
      case "Rotate clockwise":
      case "Rotate right":
        adjust("Rotation", (tune.Rotation || 0) + (cmd === "Rotate left" ? -90 : 90));
        break;
      case "Library":
      case "Develop":
      case "Compare":
        mode(cmd);
        break;
      case "Full screen":
        expand(!full);
        break;
      default:
        open(cmd);
    }
  }
  useEffect(() => {
    if (view === "Library") return;
    let disposed = false,
      frame = 0;
    load(p.src)
      .then((img) => {
        frame = requestAnimationFrame(() => {
          if (!disposed && canvas.current) {
            develop(canvas.current, img, tune, clipping);
            refresh((n) => n + 1);
          }
        });
        return frame;
      })
      .catch(() => notify("Unable to read this photo."));
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
    };
  }, [p.src, tune, view, clipping]);
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (
        modal ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target as Element)?.closest("input,select,textarea")
      )
        return;
      const k = e.key;
      if (k === "Escape") expand(false);
      if (k === "ArrowLeft" || k === "ArrowRight") {
        const i = index + (k === "ArrowLeft" ? -1 : 1);
        if (i >= 0 && i < photos.length) {
          select(i);
          mark([i]);
        }
      }
      if (k === "\\") peek((v) => !v);
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [index, photos.length, modal]);
  function pointer(e: PointerEvent<HTMLDivElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    const pos: Point = {
      x: Math.max(0, Math.min(100, ((e.clientX - bounds.left) / bounds.width) * 100)),
      y: Math.max(0, Math.min(100, ((e.clientY - bounds.top) / bounds.height) * 100)),
    };
    if (tool === tools[2] && tab === "Adjust")
      apply(
        {
          ...tune,
          Mask: 1,
          "Mask X": pos.x,
          "Mask Y": pos.y,
          "Mask exposure": tune["Mask exposure"] || 0.6,
        },
        "Radial mask",
      );
    else if (tool === tools[3] && canvas.current && tab === "Adjust") {
      const data = canvas.current
        .getContext("2d")!
        .getImageData((p.width * pos.x) / 100, (p.height * pos.y) / 100, 1, 1).data;
      adjust("Temperature", Math.max(-100, Math.min(100, Math.round((data[2] - data[0]) / 2))));
      pick(tools[0]);
    } else divide(pos.x);
  }
  async function add(f: File) {
    try {
      const pic = await importImage(f);
      const next = {
        ...p,
        ...pic,
        title: f.name,
        tune: {},
        stars: 0,
        picked: false,
        rejected: false,
        keywords: f.name,
        log: [{ event: "Original", tune: {} }],
      };
      set({ ...state, photos: [...photos, next] });
      select(photos.length);
      mark([photos.length]);
      mode("Develop");
    } catch {
      notify("Choose a PNG, JPEG or WebP photograph");
    }
  }
  const slider = (name: string, min = -100, max = 100, step = 1) => (
    <Slider
      key={name}
      name={name}
      min={min}
      max={max}
      step={step}
      value={tune[name] || 0}
      set={(v) => adjust(name, v)}
    />
  );
  const controls = (
    <div className="ph-adjust">
      <Histogram sample={hist} source={canvas} />
      <div className="ws-toolbar">
        {tools.map((v, i) => (
          <Tool
            key={v}
            label={v}
            icon={icons[i]}
            active={tool === v}
            onClick={() => {
              pick(v);
              snapshot(tune);
            }}
          />
        ))}
      </div>
      {tool === tools[0] &&
        Object.entries(groups).map(([group, fields]) => (
          <section className="ph-part" key={group}>
            <button
              type="button"
              className="ph-line"
              aria-expanded={opened.includes(group)}
              onClick={() =>
                toggle(
                  opened.includes(group) ? opened.filter((v) => v !== group) : [...opened, group],
                )
              }
            >
              {group}
              <span className="ws-spacer" />
              <ChevronDown size={14} />
            </button>
            {opened.includes(group) && (
              <>
                {group === "Light" && (
                  <div className="ph-line">
                    <select
                      aria-label="Color profile"
                      className="ws-input"
                      value={
                        tune.Saturation === -100 ? "Monochrome" : tune.Neutral ? "Neutral" : "Color"
                      }
                      onChange={(e) =>
                        apply(
                          {
                            ...tune,
                            Saturation:
                              e.target.value === "Monochrome"
                                ? -100
                                : e.target.value === "Neutral"
                                  ? -12
                                  : 0,
                            Neutral: e.target.value === "Neutral" ? 1 : 0,
                          },
                          "Color profile",
                        )
                      }
                    >
                      <option>Color</option>
                      <option>Monochrome</option>
                      <option>Neutral</option>
                    </select>
                    <Button
                      onClick={() =>
                        apply(
                          { ...tune, Exposure: 0.15, Highlights: -18, Shadows: 22, Contrast: 18 },
                          "Auto",
                        )
                      }
                    >
                      Auto
                    </Button>
                  </div>
                )}
                {group === "Color" && (
                  <select
                    aria-label="White balance"
                    className="ws-input"
                    value={
                      [24, 40, -36].includes(tune.Temperature)
                        ? String(tune.Temperature)
                        : tune.Temperature
                          ? "Custom"
                          : "As shot"
                    }
                    onChange={(e) => adjust("Temperature", Number(e.target.value) || 0)}
                  >
                    <option>Custom</option>
                    <option>As shot</option>
                    <option value="24">Daylight</option>
                    <option value="-36">Tungsten</option>
                    <option value="40">Cloudy</option>
                  </select>
                )}
                {fields.map((k) =>
                  k === "Exposure"
                    ? slider(k, -4, 4, 0.01)
                    : slider(
                        k,
                        [
                          "Grain",
                          "Softness",
                          "Grain size",
                          "Sharpening",
                          "Noise reduction",
                        ].includes(k)
                          ? 0
                          : -100,
                      ),
                )}
              </>
            )}
          </section>
        ))}
      {tool === tools[1] && (
        <div className="ph-part">
          <b>Crop and straighten</b>
          {slider("Crop", 0, 160)}
          {slider("Angle", -45, 45)}
          <div className="ph-line">
            <Tool icon={RotateCcw} label="Rotate left" onClick={() => run("Rotate left")} />
            <Tool icon={RotateCw} label="Rotate right" onClick={() => run("Rotate right")} />
            <Tool
              icon={FlipHorizontal}
              label="Flip horizontally"
              onClick={() => adjust("Flip X", tune["Flip X"] ? 0 : 1)}
            />
            <Tool
              icon={FlipVertical}
              label="Flip vertically"
              onClick={() => adjust("Flip Y", tune["Flip Y"] ? 0 : 1)}
            />
          </div>
          <Button
            onClick={() =>
              apply(
                { ...tune, Angle: 0, Crop: 0, Rotation: 0, "Flip X": 0, "Flip Y": 0 },
                "Reset geometry",
              )
            }
          >
            Reset geometry
          </Button>
          <div className="ph-line">
            <Button
              onClick={() => {
                if (before) apply(before, "Cancelled crop");
                pick(tools[0]);
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" onClick={() => pick(tools[0])}>
              Apply crop
            </Button>
          </div>
        </div>
      )}
      {tool === tools[2] && (
        <div className="ph-part">
          <b>Local masks</b>
          <p>Click the photograph to position a radial mask.</p>
          {["New radial mask", "New linear mask"].map((v, i) => (
            <Button
              key={v}
              onClick={() =>
                apply(
                  { ...tune, Mask: i + 1, "Mask X": 50, "Mask Y": 50, "Mask exposure": 0.65 },
                  v,
                )
              }
            >
              {v}
            </Button>
          ))}
          {slider("Mask exposure", -2, 2, 0.05)}
          <Button onClick={() => pick(tools[0])}>Done</Button>
        </div>
      )}
      {tool === tools[3] && (
        <div className="ph-part">
          Sample a neutral area of the photograph to balance its colors.
        </div>
      )}
      {tool === tools[4] && (
        <div className="ph-part">
          <b>{p.title}</b>
          {p.width} × {p.height}
          <label>
            Keywords
            <input
              className="ws-input"
              value={p.keywords}
              onChange={(e) => patch({ keywords: e.target.value })}
            />
          </label>
          <Button onClick={() => run("Save recipe")}>Save recipe</Button>
        </div>
      )}
    </div>
  );
  const visible = photos.filter(
    (q) =>
      (!pickedOnly || q.picked) &&
      (collection === "All photographs" ||
        (collection === "Picked" && q.picked) ||
        (collection === "Rejected" && q.rejected) ||
        (collection === "Unrated" && !q.stars)) &&
      q.stars >= rating &&
      (q.title + q.keywords).toLowerCase().includes(search.toLowerCase()),
  );
  if (sort === "Title") visible.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "Rating") visible.sort((a, b) => b.stars - a.stars);
  const thumbs = visible.map((q) => {
    const i = photos.indexOf(q);
    return (
      <button
        key={q.src.slice(-36) + q.title + String(i)}
        type="button"
        aria-label={"Open " + q.title}
        aria-pressed={multi.includes(i)}
        onDoubleClick={() => mode("Develop")}
        onClick={(e) => goto(i, e.shiftKey || e.ctrlKey || e.metaKey)}
      >
        <img alt={q.title} src={q.src} />
        {q.picked && <Flag size={12} />}
        <span>
          {q.rejected ? "✕ " : ""}
          {q.title} · {q.stars}★
        </span>
      </button>
    );
  });
  const menus = Object.entries(commands).map(([label, list]) => (
    <Menu
      key={label}
      trigger={label}
      items={list.map((v) => ({ label: v, onClick: () => run(v) }))}
    />
  ));
  return (
    <>
      <input
        ref={inputRecipe}
        hidden
        type="file"
        accept=".json"
        onChange={(e) => {
          const item = e.target.files?.[0];
          if (item) void loadRecipe(item);
          e.target.value = "";
        }}
      />
      <Header
        icon={Camera}
        subtitle={<span className="ph-menu">{menus}</span>}
        undo={undo}
        redo={redo}
        actions={
          <Button
            variant="primary"
            onClick={() => {
              if (view === "Library") mode("Develop");
              open("Export");
            }}
          >
            <Download size={16} />
            Export
          </Button>
        }
      />
      <div className="ph-mobile-menu ws-toolbar">{menus}</div>
      <input
        type="file"
        ref={file}
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void add(f);
          e.target.value = "";
        }}
      />
      <div className="ws-split ph-layout ph-develop">
        <div className="ws-column ph-center">
          {!full && (
            <div className="ws-toolbar">
              <Tabs values={["Library", "Develop", "Compare"]} value={view} choose={mode} />
              <span className="ws-spacer" />
              <Tool label="Inspector" icon={PanelRight} onClick={() => show(!panel)} />
            </div>
          )}
          <div className="ph-stage" ref={stage}>
            {view === "Library" ? (
              <div className="ph-library ws-column">
                <div className="ws-toolbar">
                  <input
                    type="search"
                    className="ws-input"
                    placeholder="Search photographs…"
                    value={search}
                    onChange={(e) => query(e.target.value)}
                  />
                  <select
                    aria-label="Collection"
                    value={collection}
                    onChange={(e) => filterCollection(e.target.value)}
                  >
                    {["All photographs", "Picked", "Rejected", "Unrated"].map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Sort photographs"
                    value={sort}
                    onChange={(e) => order(e.target.value)}
                  >
                    {["Original order", "Title", "Rating"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Minimum rating"
                    value={rating}
                    onChange={(e) => rate(+e.target.value)}
                  >
                    {[0, 1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} stars & up
                      </option>
                    ))}
                  </select>
                </div>
                <div className="ws-scroll ph-gallery">
                  {thumbs}
                  {!visible.length && <p>No photographs match these filters.</p>}
                </div>
              </div>
            ) : (
              <div
                className="ph-frame"
                style={{ width: p.width * scale * zoom, height: p.height * scale * zoom }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  pointer(e);
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1 && tool !== tools[2]) pointer(e);
                }}
              >
                <canvas
                  width={p.width}
                  height={p.height}
                  ref={canvas}
                  aria-label="Developed photograph"
                />
                {(view === "Compare" || original) && (
                  <img
                    alt="Original"
                    src={p.src}
                    style={{ clipPath: "inset(0 " + (original ? 0 : 100 - split) + "% 0 0)" }}
                  />
                )}
                {view === "Compare" && !original && (
                  <div className="ph-divider" style={{ left: split + "%" }}>
                    <ArrowLeftRight size={16} />
                  </div>
                )}
              </div>
            )}
            {view === "Compare" && (
              <>
                <small className="ph-before">Original</small>
                <small className="ph-after">Developed</small>
              </>
            )}
            {view !== "Library" && (
              <div className="ph-caption">
                {p.title}
                <span>
                  {p.width} × {p.height}
                </span>
              </div>
            )}
          </div>
          <div className="ws-toolbar">
            <select
              aria-label="Photo zoom"
              className="ws-input"
              value={zoom}
              onChange={(e) => magnify(+e.target.value)}
            >
              <option value={1}>Fit</option>
              <option value={0.75}>75%</option>
              <option value={1.5}>150%</option>
              <option value={2}>200%</option>
            </select>
            <Tool
              icon={Eye}
              label="Show original"
              active={original}
              onClick={() => peek(!original)}
            />
            <span className="ws-divider" />
            <Tool
              icon={Flag}
              label="Pick photograph"
              active={p.picked}
              onClick={() => run("Pick photograph")}
            />
            <Star size={15} fill="currentColor" />
            <select
              aria-label="Photo rating"
              value={p.stars}
              onChange={(e) => patch({ stars: +e.target.value })}
            >
              {[0, 1, 2, 3, 4, 5].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <span className="ws-spacer" />
            <Tool
              icon={ChevronLeft}
              label="Previous photograph"
              disabled={!index}
              onClick={() => goto(index - 1)}
            />
            <Tool
              icon={ChevronRight}
              label="Next photograph"
              disabled={index === photos.length - 1}
              onClick={() => goto(index + 1)}
            />
            <Tool icon={Maximize} label="Full screen" active={full} onClick={() => expand(!full)} />
          </div>
          {!full && (
            <>
              <div className="ws-toolbar ph-filmbar">
                <Button variant="ghost" onClick={() => run("Import")}>
                  <Upload size={14} />
                  Import
                </Button>
                <span className="ws-spacer" />
                <small>
                  {photos.length} photographs · {multi.length} selected
                </small>
                <span className="ws-spacer" />
                <Tool
                  icon={Flag}
                  label="Filter picked photographs"
                  active={pickedOnly}
                  onClick={() => limit(!pickedOnly)}
                />
              </div>
              <div className="ph-filmstrip">{thumbs}</div>
            </>
          )}
        </div>
        {panel && !full && (
          <aside className="ph-panel ws-column">
            <Tabs values={["Adjust", "Presets", "History"]} value={tab} choose={choose} />
            <div className="ws-scroll">
              {tab === "Adjust" ? (
                controls
              ) : tab === "Presets" ? (
                <section className="ph-part">
                  <Button onClick={() => open("Save preset")}>Save preset</Button>
                  <select
                    aria-label="Preset group"
                    className="ws-input"
                    value={groupFilter}
                    onChange={(e) => filterGroup(e.target.value)}
                  >
                    {["All presets", "Landscape", "Creative", "Monochrome", "Custom"].map(
                      (item) => (
                        <option key={item}>{item}</option>
                      ),
                    )}
                  </select>
                  {Object.entries(state.recipes)
                    .filter(
                      ([k]) =>
                        groupFilter === "All presets" ||
                        groupFilter ===
                          (!(k in recipes)
                            ? "Custom"
                            : ["Desert gold", "Alpine air", "Deep forest"].includes(k)
                              ? "Landscape"
                              : k === "Silver halide"
                                ? "Monochrome"
                                : "Creative"),
                    )
                    .map(([k, r]) => (
                      <Button key={k} onClick={() => apply(r, "Preset · " + k)}>
                        {k}
                      </Button>
                    ))}
                </section>
              ) : (
                <section className="ph-part">
                  {p.log.map(({ event, tune: t }, i) => (
                    <Button
                      key={event + String(p.log.length - i)}
                      onClick={() => apply(t, "Restore · " + event)}
                    >
                      {event}
                    </Button>
                  ))}
                </section>
              )}
            </div>
            <div className="ws-toolbar">
              <Tool
                label="Copy development settings"
                icon={Copy}
                onClick={() => run("Copy development settings")}
              />
              <span className="ws-spacer" />
              <Button disabled={multi.length < 2} variant="ghost" onClick={sync}>
                Sync selected ({multi.length})
              </Button>
            </div>
          </aside>
        )}
      </div>
      {modal === "Export" ? (
        <ExportDialog photos={exportPhotos} source={canvas} close={() => open("")} name={p.title} />
      ) : (
        <Modal open={!!modal} title={modal} onClose={() => open("")}>
          {modal === "Save preset" ? (
            <div className="ph-form">
              <input
                aria-label="Preset name"
                value={input}
                className="ws-input"
                onChange={(e) => enter(e.target.value)}
              />
              <Button
                variant="primary"
                disabled={!input.trim()}
                onClick={() => {
                  set({ ...state, recipes: { ...state.recipes, [input]: tune } });
                  open("");
                  enter("");
                }}
              >
                Save
              </Button>
            </div>
          ) : (
            <p>
              Use ← and → to browse. Shift-click thumbnails to select several photos. Press
              backslash for the original and Escape to leave full screen.
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
