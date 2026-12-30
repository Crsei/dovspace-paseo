import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useHistory, notify, download } from "../ui";
import {
  buffer,
  boxBetween,
  layer,
  load,
  project,
  render,
  sample,
  uid,
  importImage,
  exportImage,
  type Point,
  type Mark,
  type Layer,
  type Project,
  type Box,
} from "./photos-engine";
import { imageMenus, studioMenus, paintMenus, resolve } from "./photos-commands";
import { pixelEffects, projectOK, raster, exportPSD } from "./photos-pixels";
import { useScale } from "./photos-common";

const shortcuts: Record<string, string> = {
  v: "Move",
  m: "Marquee",
  l: "Lasso",
  w: "Color region",
  c: "Crop",
  i: "Eyedropper",
  b: "Brush",
  s: "Clone stamp",
  e: "Eraser",
  g: "Gradient",
  r: "Smudge",
  o: "Dodge",
  t: "Text",
  u: "Rectangle",
  h: "Hand",
  z: "Zoom",
};
export const brushes: Record<string, number> = {
  Wash: 120,
  Round: 36,
  Detail: 10,
  Flat: 64,
  "Dry brush": 56,
};
export const filters = ["Brightness", "Contrast", "Saturation", "Hue", "Blur", "Sepia"];
const effects: Record<string, Record<string, number>> = {
  "Auto Tone": { Brightness: 15, Contrast: 20 },
  "Auto Contrast": { Contrast: 32 },
  "Cinematic grade": { Contrast: 18, Hue: -9, Saturation: -16, Sepia: 12 },
  Monochrome: { Saturation: -100 },
  "More contrast": { Contrast: 40 },
  Sepia: { Sepia: 75 },
  Invert: { Invert: 1 },
  "Gaussian blur": { Blur: 8 },
  Vivid: { Saturation: 65 },
};
type Drag = {
  start: Point;
  origin: Point;
  record: Layer;
  mode: string;
  mark?: Mark;
  lasso?: Point[];
};
const tools = new Set(Object.values(shortcuts));
export type PhotoModel = ReturnType<typeof usePhotoModel>;
export function usePhotoModel(slug: string) {
  const paint = slug === "layer-painting",
    studio = slug === "image-studio",
    editor = !paint && !studio;
  const [initial] = useState(() => project(slug));
  const history = useHistory(initial);
  const { state: p, set } = history;
  const [id, selectLayer] = useState(initial.layers[editor ? 5 : studio ? 6 : 0].id);
  const l = p.layers.find((a) => a.id === id) || p.layers[0];
  const [tool, pick] = useState(editor ? "Move" : "Brush");
  const [settings, configure] = useState({
    Size: paint ? 36 : 30,
    Opacity: paint ? 75 : 100,
    Water: 60,
    Softness: 40,
    "Paper grain": 40,
    Hardness: 80,
    Flow: 100,
    Spacing: 15,
  });
  const [pressureSize, pressSize] = useState(true),
    [pressureFlow, pressFlow] = useState(false);
  const [brush, choose] = useState("Round"),
    [medium, changeMedium] = useState("Watercolor");
  const [fg, color] = useState(paint ? "#7fa9cf" : studio ? "#16324f" : "#18181b"),
    [bg, background] = useState("#ffffff");
  const [zoom, magnify] = useState(1),
    [pan, move] = useState({ x: 0, y: 0 });
  const [snap, toggleSnap] = useState(true),
    [auto, automatic] = useState(true);
  const [mirror, reflect] = useState(false),
    [guides, toggleGuides] = useState(editor);
  const [rulers, toggleRulers] = useState(!paint),
    [panel, showPanel] = useState(innerWidth > 980);
  const [tab, inspect] = useState(paint ? "Brush" : "Properties"),
    [section, dock] = useState("Layers");
  const [chat, talk] = useState(false),
    [wet, water] = useState(false);
  const [modal, open] = useState(""),
    [input, enter] = useState("");
  const [selection, selectArea] = useState<Box & { path?: Point[]; inverse?: boolean }>();
  const [preview, draw] = useState<Layer>();
  const [hist, refresh] = useState(0);
  const [size, resize] = useState({ width: p.width, height: p.height });
  const [channel, switchChannel] = useState("RGB");
  const stage = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null),
    scratch = useRef<HTMLCanvasElement | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const operation = useRef<Drag | null>(null),
    source = useRef<Point | undefined>(undefined);
  const fit = useScale(stage, p.width, p.height, studio ? 44 : 96);
  const factor = fit * zoom;
  const scale = (n: number) => magnify(Math.max(0.12, Math.min(8, n)));
  const selected = preview || l;
  const active = p.layers.indexOf(l);
  function update(change: Partial<Project>, event: string) {
    set((prev) => ({ ...prev, ...change, log: [event, ...prev.log].slice(0, 30) }));
  }
  function patch(changes: Partial<Layer>, event = "Edited " + l.title) {
    if (l.locked && changes.locked === undefined && changes.hidden === undefined) {
      notify("Unlock this layer to edit it.");
      return;
    }
    const layers = p.layers.slice();
    layers[active] = { ...l, ...changes };
    update({ layers }, event);
  }
  function add(next: Layer) {
    const layers = p.layers.slice();
    layers.splice(active, 0, next);
    update({ layers }, "Added " + next.title);
    selectLayer(next.id);
  }
  function select(next: Layer) {
    selectLayer(next.id);
    draw(undefined);
  }
  function fitCanvas() {
    magnify(1);
    move({ x: 0, y: 0 });
  }
  function show(key: string) {
    if (["Image size", "Canvas size", "New document"].includes(key))
      resize({ width: p.width, height: p.height });
    enter(
      (
        { "Rename layer": l.title, "Edit text": l.text, "Rename project": p.name } as Record<
          string,
          string | undefined
        >
      )[key] || "",
    );
    open(key);
  }
  function crop(b: Box) {
    const layers = p.layers.map((v) => ({ ...v, x: v.x - b.x, y: v.y - b.y }));
    update({ layers, width: Math.round(b.w), height: Math.round(b.h) }, "Cropped canvas");
    fitCanvas();
    selectArea(undefined);
    pick("Move");
  }
  const [grid, showGrid] = useState(false);
  const [safe, showSafe] = useState(false);
  const [showWet, wetMap] = useState(false);
  const [maskTarget, maskEdit] = useState("");
  const [ratio, setRatio] = useState(0);
  const [radius, round] = useState(0);
  const [tolerance, setTolerance] = useState(35);
  const [lastFilter, filtered] = useState("Cinematic grade");
  const [colorPanel, expand] = useState("");
  const [editing, edit] = useState(false);
  const [clipboard, copy] = useState<{ image: string; box: Box }>();
  const [checkpoint, remember] = useState(initial);
  const [prior, previous] = useState<typeof selection>();
  const menus = paint ? paintMenus : studio ? studioMenus : imageMenus;
  function save() {
    remember(p);
    history.save();
  }
  function loadProject(next: Project) {
    if (!projectOK(next)) {
      notify("Choose a valid editor project");
      return;
    }
    set(next);
    remember(next);
    select(next.layers[0]);
    selectArea(undefined);
    maskEdit("");
    fitCanvas();
  }
  function selectPixels(cmd: string) {
    const box = selection || { x: 0, y: 0, w: p.width, h: p.height };
    if (["Cut", "Copy", "Copy Merged"].includes(cmd)) {
      const result = buffer(box.w, box.h);
      const c = result.getContext("2d")!;
      if (!canvas.current) return;
      c.drawImage(canvas.current, -box.x, -box.y);
      copy({ image: result.toDataURL("image/webp", 0.94), box });
      if (cmd !== "Cut") {
        notify("Selection copied");
        return;
      }
    }
    const clip = { ...box, ...relative(box, l) };
    const stroke = {
      tool: cmd === "Cut" || cmd === "Clear" ? "Clear" : cmd === "Stroke" ? "Stroke" : "Fill",
      color: cmd === "Fill with background" ? bg : fg,
      size: Math.min(50, settings.Size),
      alpha: 1,
      grain: 0,
      soft: 0,
      mirror: false,
      style: "Flat",
      points: [{ x: 0, y: 0 }],
      clip,
      path: selection?.path?.map((pos) => relative(pos, l)),
      inverse: selection?.inverse,
    };
    patch({ marks: [...l.marks, stroke] }, cmd);
  }
  function saveFormat(format: string) {
    if (!canvas.current) return;
    if (format === "PSD") exportPSD(canvas.current, p.name);
    else if (format === "Project")
      download(p.name + (studio ? ".imgstudio" : ".json"), JSON.stringify(p), "application/json");
    else exportImage(canvas.current, p.name, format);
  }
  function run(action: string) {
    const cmd = resolve(action);
    if (pixelEffects.includes(cmd)) {
      const defaults: Record<string, number> = {
        Emboss: 1,
        Threshold: 128,
        Posterize: 1,
        Sharpen: 45,
        "Add monochromatic noise": 35,
        "Mosaic / pixelate": 16,
      };
      patch({ tune: { ...l.tune, [cmd]: defaults[cmd] } }, cmd);
      filtered(cmd);
      inspect("Adjustments");
      return;
    }
    if (cmd in effects) filtered(cmd);
    switch (cmd) {
      case "Last Filter":
        run(lastFilter);
        return;
      case "New":
        show("New document");
        return;
      case "Save project":
        save();
        return;
      case "Open":
        edit(true);
        file.current?.click();
        return;
      case "Import image":
        edit(false);
        file.current?.click();
        return;
      case "Restore":
        loadProject(checkpoint);
        return;
      case "Download project":
        save();
        saveFormat("Project");
        return;
      case "Export PNG":
        saveFormat("png");
        return;
      case "PSD":
        saveFormat("PSD");
        return;
      case "Close":
        loadProject({ ...initial, name: "Untitled", layers: [layer("Layer 1", "Pixels")] });
        return;
      case "Copy":
      case "Cut":
      case "Clear":
      case "Copy Merged":
      case "Fill":
      case "Stroke":
      case "Fill with foreground":
      case "Fill with background":
        selectPixels(cmd);
        return;
      case "Paste":
      case "Paste in Place": {
        if (!clipboard) {
          notify("Copy pixels first");
          return;
        }
        const { box, image } = clipboard;
        add(
          layer("Pasted layer", "Image", {
            ...box,
            image,
            x: cmd === "Paste" ? Math.round((p.width - box.w) / 2) : box.x,
            y: cmd === "Paste" ? Math.round((p.height - box.h) / 2) : box.y,
          }),
        );
        return;
      }
      case "Lock / unlock layer":
        patch({ locked: !l.locked });
        return;
      case "Rasterize Layer":
      case "Merge down": {
        if (l.locked) return notify("Unlock this layer first.");
        if (cmd === "Merge down" && !p.layers[active + 1])
          return notify("Choose a layer above the bottom layer.");
        const n = cmd === "Merge down" ? 2 : 1;
        const flat = raster(p, p.layers.slice(active, active + n), l.title);
        const layers = p.layers.slice();
        layers.splice(active, n, flat);
        select(flat);
        update({ layers }, cmd);
        return;
      }
      case "Flatten Image": {
        const flat = raster(p, p.layers, "Background");
        select(flat);
        update({ layers: [flat] }, cmd);
        return;
      }
      case "Create Clipping Mask":
        patch({ clipping: !l.clipping });
        return;
      case "Enable / disable mask":
        if (l.mask) patch({ maskOff: !l.maskOff });
        else notify("Add a mask first");
        return;
      case "Invert layer mask":
        if (l.mask) patch({ maskInverted: !l.maskInverted });
        else notify("Add a mask first");
        return;
      case "Remove layer mask":
        patch({ mask: undefined, maskMarks: [] });
        maskEdit("");
        return;
      case "Rotate canvas 90° clockwise": {
        const layers = p.layers.map((a) => ({
          ...a,
          x: Math.round(p.height - a.y - a.h / 2 - a.w / 2),
          y: Math.round(a.x + a.w / 2 - a.h / 2),
          rotation: (a.rotation + 90) % 360,
        }));
        update({ width: p.height, height: p.width, layers }, cmd);
        fitCanvas();
        return;
      }
      case "Trim":
      case "Reveal All": {
        const all = p.layers.filter((a) => !a.hidden);
        if (!all.length) return;
        const x = Math.min(...all.map((a) => a.x)),
          y = Math.min(...all.map((a) => a.y));
        const w = Math.max(...all.map((a) => a.x + a.w)) - x,
          h = Math.max(...all.map((a) => a.y + a.h)) - y;
        if (w > 4096 || h > 4096) return notify("Layer bounds exceed 4096 pixels");
        crop({ x, y, w, h });
        return;
      }
      case "New Adjustment Layer":
        add(layer("Adjustment", "Adjustment", { w: p.width, h: p.height, tune: { Contrast: 25 } }));
        inspect("Adjustments");
        return;
      case "Insert type":
        add(
          layer("Text", "Text", {
            x: p.width * 0.15,
            y: p.height * 0.35,
            w: 600,
            h: 110,
            text: "New text",
            color: fg,
          }),
        );
        enter("New text");
        open("Edit text");
        pick("Move");
        return;
      case "Reselect":
        selectArea(prior);
        return;
      case "Inverse":
        if (selection) selectArea({ ...selection, inverse: !selection.inverse });
        else run("Select all");
        return;
      case "Load Layer Transparency":
        selectArea({ x: l.x, y: l.y, w: l.w, h: l.h });
        return;
      case "Expand selection":
      case "Contract selection": {
        if (!selection) return notify("Make a selection first.");
        const offset = cmd === "Expand selection" ? 10 : -10;
        selectArea({
          x: selection.x - offset,
          y: selection.y - offset,
          w: Math.max(1, selection.w + offset * 2),
          h: Math.max(1, selection.h + offset * 2),
        });
        return;
      }
      case "Color":
      case "Swatches":
        showPanel(true);
        talk(false);
        if (studio) expand(cmd);
        else inspect(cmd);
        return;
      case "History":
        showPanel(true);
        talk(false);
        dock("History");
        return;
      case "Navigator":
        showPanel(true);
        talk(false);
        inspect(cmd);
        return;
      case "Snap":
        toggleSnap(!snap);
        return;
      case "Grid":
        showGrid(!grid);
        return;
      case "Guides":
        showSafe(!safe);
        return;
      case "Clear Guides":
        showSafe(false);
        return;
      case "200%":
        scale(2 / fit);
        return;
      case "Mirror strokes":
        reflect(!mirror);
        return;
      case "Dry layer now":
        water(false);
        notify("Paint is dry");
        return;
      case "Show wet areas":
        wetMap(!showWet);
        return;
      case "Clear layer":
        patch({ kind: "Pixels", marks: [], image: undefined, text: "" }, cmd);
        return;
    }

    if (tools.has(cmd)) {
      pick(cmd);
      return;
    }
    if (cmd in effects) {
      patch({ tune: { ...l.tune, ...effects[cmd] } }, cmd);
      return;
    }
    switch (cmd) {
      case "Add layer":
        add(layer("Layer " + (p.layers.length + 1), "Pixels", { w: p.width, h: p.height }));
        break;
      case "Duplicate layer":
        add({ ...l, title: l.title + " copy", id: uid(), locked: false });
        break;
      case "Delete layer": {
        if (l.locked || p.layers.length < 2) {
          notify("Unlock this layer and keep at least one layer.");
          break;
        }
        const layers = p.layers.filter((v) => v.id !== l.id);
        selectLayer(layers[0].id);
        update({ layers }, cmd);
        break;
      }
      case "Move up":
      case "Move down": {
        const to = active + (cmd === "Move up" ? -1 : 1);
        if (to < 0 || to >= p.layers.length) return;
        const layers = p.layers.slice();
        layers.splice(active, 1);
        layers.splice(to, 0, l);
        update({ layers }, cmd);
        break;
      }
      case "Flip horizontal":
        patch({ flipX: !l.flipX }, cmd);
        break;
      case "Flip vertical":
        patch({ flipY: !l.flipY }, cmd);
        break;
      case "Rotate 90°":
        patch({ rotation: (l.rotation + 90) % 360 }, cmd);
        break;
      case "Reset adjustments":
        patch({ tune: {} }, cmd);
        break;
      case "Align horizontal centers":
        patch({ x: Math.round((p.width - l.w) / 2) }, cmd);
        break;
      case "Align vertical centers":
        patch({ y: Math.round((p.height - l.h) / 2) }, cmd);
        break;
      case "Zoom in":
        scale(zoom * 1.2);
        break;
      case "Zoom out":
        scale(zoom / 1.2);
        break;
      case "Actual size":
        scale(1 / fit);
        break;
      case "Fit canvas":
        fitCanvas();
        break;
      case "Add layer mask":
        patch({ mask: "round", maskOff: false }, cmd);
        inspect("Properties");
        break;
      case "Apply layer mask":
      case "Merge visible": {
        const single = cmd === "Apply layer mask";
        const el = buffer(single ? l.w : p.width, single ? l.h : p.height);
        const tile = buffer(el.width, el.height);
        render(
          el.getContext("2d")!,
          single
            ? {
                ...p,
                layers: [
                  {
                    ...l,
                    x: 0,
                    y: 0,
                    rotation: 0,
                    opacity: 100,
                    flipX: false,
                    flipY: false,
                    hidden: false,
                    blend: "source-over",
                  },
                ],
              }
            : p,
          tile,
        );
        const combined = layer(single ? l.title : "Merged", "Image", {
          w: el.width,
          h: el.height,
          image: el.toDataURL("image/webp", 0.92),
        });
        if (single)
          patch(
            {
              ...combined,
              id: l.id,
              x: l.x,
              y: l.y,
              rotation: l.rotation,
              opacity: l.opacity,
              flipX: l.flipX,
              flipY: l.flipY,
              blend: l.blend,
              mask: undefined,
            },
            cmd,
          );
        else {
          update({ layers: [combined, ...p.layers.filter((a) => a.hidden)] }, cmd);
          selectLayer(combined.id);
        }
        break;
      }
      case "Clear strokes":
        patch({ marks: [] }, cmd);
        break;
      case "Crop to selection":
        if (selection) crop(selection);
        else notify("Draw a selection first.");
        break;
      case "Select all":
        selectArea({ x: 0, y: 0, w: p.width, h: p.height });
        break;
      case "Deselect":
        previous(selection);
        selectArea(undefined);
        break;
      case "Swap colors":
        color(bg);
        background(fg);
        break;
      case "Default colors":
        color("#141414");
        background("#ffffff");
        break;
      case "Undo":
        history.undo?.();
        break;
      case "Redo":
        history.redo?.();
        break;

      case "Toggle rulers":
        toggleRulers(!rulers);
        break;
      case "Show transform controls":
        toggleGuides(!guides);
        break;
      case "Free transform":
        toggleGuides(true);
        pick("Move");
        break;
      case "Inspector":
        showPanel(!panel);
        break;
      case "Properties":
      case "Histogram":
      case "Adjustments":
      case "Layers":
        showPanel(true);
        talk(false);
        if (paint || cmd !== "Layers") inspect(cmd);
        else dock("Layers");
        break;
      default:
        show(cmd);
    }
  }
  function submit() {
    if (modal === "Edit text") patch({ text: input, kind: "Text" });
    if (modal === "Rename layer" && input.trim()) patch({ title: input });
    if (modal === "Rename project" && input.trim()) update({ name: input }, modal);
    if (modal === "Canvas size") {
      update({ ...size }, modal);
      fitCanvas();
    }
    if (modal === "Image size") {
      const f = size.width / p.width,
        g = size.height / p.height;
      const layers = p.layers.map((a) => ({
        ...a,
        x: Math.round(a.x * f),
        y: Math.round(a.y * g),
        w: Math.max(1, Math.round(a.w * f)),
        h: Math.max(1, Math.round(a.h * g)),
        font: Math.max(1, Math.round(a.font * f)),
      }));
      update({ ...size, layers }, modal);
      fitCanvas();
    }
    if (modal === "New document") {
      const empty = layer("Layer 1", "Pixels", { w: size.width, h: size.height });
      update({ name: input || "Untitled", layers: [empty], ...size }, modal);
      selectLayer(empty.id);
      fitCanvas();
    }
    if (modal === "Reset example") {
      history.reset();
      selectLayer(initial.layers[editor ? 5 : studio ? 6 : 0].id);
      selectArea(undefined);
      fitCanvas();
    }
    open("");
  }
  async function importFile(f: File) {
    try {
      if (/\.(json|imgstudio)$/i.test(f.name)) {
        if (f.size > 12000000) return notify("Choose a project under 12 MB");
        loadProject(JSON.parse(await f.text()));
        return;
      }
      const { src, width, height } = await importImage(f);
      if (editing) {
        loadProject({
          ...initial,
          width,
          height,
          name: f.name.replace(/\.[^.]+$/, ""),
          layers: [layer(f.name, "Image", { w: width, h: height, image: src })],
        });
        return;
      }
      const scaleFactor = Math.min(p.width / width, p.height / height);
      const w = Math.round(width * scaleFactor),
        h = Math.round(height * scaleFactor);
      add(
        layer(f.name, "Image", {
          image: src,
          w,
          h,
          x: Math.round((p.width - w) / 2),
          y: Math.round((p.height - h) / 2),
        }),
      );
    } catch {
      notify("Unable to open this image. Choose a smaller PNG, JPEG or WebP.");
    }
  }
  useEffect(() => {
    let disposed = false;
    const images = p.layers.flatMap((a) => (a.image ? [a.image] : []));
    const paintFrame = () => {
      const el = canvas.current;
      if (!el || disposed) return;
      scratch.current ??= buffer(1, 1);
      let scene = p;
      if (preview) {
        const layers = p.layers.slice();
        if (layers[active].id === preview.id) layers[active] = preview;
        else layers.unshift(preview);
        scene = { ...p, layers };
      }
      render(el.getContext("2d")!, scene, scratch.current);
      if (!preview) refresh((n) => n + 1);
    };
    let frame = 0;
    Promise.all(images.map(load))
      .then(() => {
        if (!disposed) frame = requestAnimationFrame(paintFrame);
        return frame;
      })
      .catch(() => {
        if (!disposed) notify("Some source images could not be opened.");
      });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
    };
  }, [p, preview, active]);
  useEffect(() => {
    if (!wet) return;
    const timer = setTimeout(() => water(false), 4100);
    return () => clearTimeout(timer);
  }, [wet]);
  useEffect(() => {
    function keyPress(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (modal || target.closest("input,textarea,select,[contenteditable],[role=menu]")) return;
      const combo =
        (e.altKey ? "Alt+" : "") +
        (e.shiftKey ? "Shift+" : "") +
        (e.ctrlKey || e.metaKey ? "Ctrl+" : "") +
        e.key.toLowerCase();
      const command: Record<string, string> = {
        "Ctrl+n": "New document",
        "Ctrl+o": "Open",
        "Ctrl+s": "Save project",
        "Shift+Ctrl+s": "PSD",
        "Ctrl+j": "Duplicate layer",
        "Ctrl+x": "Cut",
        "Ctrl+c": "Copy Merged",
        "Ctrl+v": "Paste",
        "Ctrl+d": "Deselect",
        "Ctrl+a": "Select all",
        "Ctrl+e": "Merge down",
        "Shift+Ctrl+e": paint ? "Export PNG" : "Export",
        "Ctrl+i": "Invert",
        "Shift+Ctrl+i": "Inverse",
        "Ctrl+k": "Search commands",
        "Ctrl+0": "Fit canvas",
        "Ctrl+1": "Actual size",
        "Ctrl+=": "Zoom in",
        "Ctrl+-": "Zoom out",
        "Ctrl+r": "Toggle rulers",
        "Ctrl+'": "Grid",
        "Alt+Ctrl+g": "Create Clipping Mask",
        "Alt+backspace": "Fill with foreground",
        "Ctrl+backspace": "Fill with background",
        delete: "Delete layer",
        "Shift+?": "Keyboard shortcuts",
      };
      if (tool === "Crop" && selection && e.key === "Enter") {
        e.preventDefault();
        crop(selection);
        return;
      }
      if (e.key === "Tab" && target === document.body) {
        e.preventDefault();
        showPanel(!panel);
        return;
      }
      if (command[combo]) {
        e.preventDefault();
        e.stopPropagation();
        run(command[combo]);
        return;
      }
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        modal ||
        (e.target as Element)?.closest("input,textarea,select,[contenteditable]")
      )
        return;
      const k = e.key.toLowerCase();
      if (shortcuts[k]) pick(shortcuts[k]);
      if (k === "escape") {
        selectArea(undefined);
        draw(undefined);
        operation.current = null;
      }
      if (k === "[" || k === "]")
        configure((o) => ({
          ...o,
          Size: Math.max(1, Math.min(300, o.Size + (k === "[" ? -5 : 5))),
        }));
      if (k === "x") {
        background(fg);
        color(bg);
      }
      if (k === "d") {
        background("#ffffff");
        color("#18181b");
      }
    }
    window.addEventListener("keydown", keyPress, true);
    return () => window.removeEventListener("keydown", keyPress, true);
  });
  function local(e: PointerEvent): Point {
    const bounds = area.current!.getBoundingClientRect();
    return {
      x: Math.round((e.clientX - bounds.left) / factor),
      y: Math.round((e.clientY - bounds.top) / factor),
    };
  }
  function down(e: PointerEvent<HTMLElement>, mode = tool) {
    if (!canvas.current || !area.current) return;
    e.preventDefault();
    area.current.setPointerCapture(e.pointerId);
    const point = local(e),
      c = canvas.current.getContext("2d")!;
    const { x, y } = point;
    let record = l;
    if (mode === "Move" && auto) {
      const hit = p.layers.find(
        (a) => !a.hidden && !a.locked && x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h,
      );
      if (hit) {
        record = hit;
        selectLayer(hit.id);
      }
    }
    if (mode === "Eyedropper") {
      color(sample(c, point));
      return;
    }
    if (mode === "Zoom") {
      scale(zoom * (e.shiftKey ? 0.8 : 1.25));
      return;
    }
    if (mode === "Hair dryer") {
      water(false);
      notify("Paint dry");
      return;
    }
    if (mode === "Text") {
      const next = layer("Text", "Text", { x, y, w: 540, h: 100, text: "New text", color: fg });
      add(next);
      enter("New text");
      open("Edit text");
      pick("Move");
      return;
    }
    if (mode === "Color region") {
      const rgb = c.getImageData(x, y, 1, 1).data;
      const data = c.getImageData(0, 0, p.width, p.height).data;
      let a = x,
        b = x,
        u = y,
        v = y;
      for (let j = 0; j < p.height; j += 4)
        for (let i = 0; i < p.width; i += 4) {
          const k = 4 * (j * p.width + i);
          if (
            Math.abs(rgb[0] - data[k]) +
              Math.abs(rgb[1] - data[k + 1]) +
              Math.abs(rgb[2] - data[k + 2]) <
            tolerance
          ) {
            a = Math.min(a, i);
            b = Math.max(b, i);
            u = Math.min(u, j);
            v = Math.max(v, j);
          }
        }
      selectArea(boxBetween({ x: a, y: u }, { x: b, y: v }));
      return;
    }
    const drag: Drag = {
      start: point,
      record,
      origin: { x: e.clientX - pan.x, y: e.clientY - pan.y },
      mode,
    };
    if (mode === "Lasso") drag.lasso = [point];
    if (["Marquee", "Lasso", "Crop", "Rectangle", "Hand"].includes(mode)) {
      operation.current = drag;
      return;
    }
    if (record.locked || (mode === "Move" ? record.lockPosition : record.lockPixels)) {
      notify("Unlock the layer first.");
      return;
    }
    if (!["Move", "Resize", "Rotate"].includes(mode)) {
      let pos = relative(point, l);
      // A stroke outside the selected pixel extent needs a new transparent layer.
      if (
        (mode === "Brush" || mode === "Gradient") &&
        (pos.x < 0 || pos.x >= l.w || pos.y < 0 || pos.y >= l.h || l.hidden)
      ) {
        drag.record = layer("Paint " + (p.layers.length + 1), "Pixels", {
          w: p.width,
          h: p.height,
        });
        pos = point;
      }
      if (mode === "Clone stamp" && e.altKey) {
        source.current = pos;
        notify("Clone source set");
        return;
      }
      const wetBrush = paint && medium === "Watercolor";
      const strength = e.pointerType === "pen" && e.pressure ? e.pressure : 1;
      const width = Math.max(1, settings.Size * (pressureSize ? strength : 1));
      const amount = settings.Opacity * 0.01 * settings.Flow * 0.01 * (pressureFlow ? strength : 1);
      drag.mark = {
        tool: mode,
        size: width,
        color: fg,
        style: brush,
        soft: paint ? (medium === "Ink" ? 0 : settings.Softness) : 100 - settings.Hardness,
        grain: paint ? settings["Paper grain"] : 0,
        alpha: amount * (wetBrush ? 1 - settings.Water / 250 : 1),
        mirror,
        inverse: selection?.inverse,
        source: source.current,
        clip: selection ? { ...selection, ...relative(selection, drag.record) } : undefined,
        path: selection?.path?.map((q) => relative(q, drag.record)),
        points: e.shiftKey && l.marks.at(-1) ? [l.marks.at(-1)!.points.at(-1)!, pos] : [pos],
      };
      draw(marked(drag.record, drag.mark));
      if (wetBrush) water(true);
    }
    operation.current = drag;
  }
  function marked(record: Layer, mark: Mark) {
    if (record.mask && maskTarget === record.id)
      return { ...record, maskMarks: [...(record.maskMarks || []), mark] };
    return { ...record, marks: [...record.marks, mark] };
  }
  function motion(e: PointerEvent<HTMLDivElement>, finish = false) {
    const d = operation.current;
    if (!d) return;
    const { start, record: r, mode, mark } = d;
    const pt = local(e);
    const dx = pt.x - start.x,
      dy = pt.y - start.y;
    const box = boxBetween(pt, start);
    let next = r;
    if (mode === "Hand") move({ x: e.clientX - d.origin.x, y: e.clientY - d.origin.y });
    else if (mode === "Move") {
      const spacing = snap ? 8 : 1;
      if (dx || dy)
        next = {
          ...r,
          x: Math.round((r.x + dx) / spacing) * spacing,
          y: Math.round((r.y + dy) / spacing) * spacing,
        };
    } else if (mode === "Resize")
      next = {
        ...r,
        w: Math.max(8, Math.min(4000, r.w + dx)),
        h: Math.max(8, Math.min(4000, r.h + dy)),
      };
    else if (mode === "Rotate")
      next = {
        ...r,
        rotation:
          Math.round((Math.atan2(pt.y - r.y - r.h / 2, pt.x - r.x - r.w / 2) * 180) / Math.PI) + 90,
      };
    else if (mark) {
      const pos = relative(pt, r);
      const last = mark.points.at(-1)!;
      if (
        Math.hypot(pos.x - last.x, pos.y - last.y) > (settings.Spacing * mark.size) / 100 ||
        finish
      )
        mark.points.push(pos);
      next = marked(r, mark);
    } else {
      if (d.lasso) {
        d.lasso.push(pt);
        const xs = d.lasso.map((q) => q.x),
          ys = d.lasso.map((q) => q.y);
        selectArea({
          ...boxBetween(
            { x: Math.min(...xs), y: Math.min(...ys) },
            { x: Math.max(...xs), y: Math.max(...ys) },
          ),
          path: d.lasso,
        });
      } else if (mode === "Crop")
        selectArea({ ...box, h: ratio ? Math.round(box.w / ratio) : box.h });
      else if (finish && mode === "Rectangle") {
        add(layer("Rectangle", "Fill", { ...box, color: fg, radius }));
        selectArea(undefined);
        pick("Move");
      } else selectArea(box);
    }
    if (finish) {
      if (next !== r) {
        const layers = p.layers.slice();
        const target = p.layers.indexOf(r);
        if (target >= 0) layers[target] = next;
        else {
          layers.unshift(next);
          selectLayer(next.id);
        }
        update({ layers }, mode + " · " + r.title);
      }
      operation.current = null;
      draw(undefined);
    } else if (next !== r) draw(next);
  }
  return {
    fitCanvas,
    prior,
    clipboard,
    menus,
    save,
    saveFormat,
    grid,
    safe,
    showWet,
    maskTarget,
    maskEdit,
    colorPanel,
    expand,
    ratio,
    setRatio,
    radius,
    round,
    tolerance,
    setTolerance,
    paint,
    studio,
    editor,
    p,
    l,
    history,
    selected,
    select,
    settings,
    configure,
    pressureSize,
    pressSize,
    pressureFlow,
    pressFlow,
    tool,
    pick,
    brush,
    choose,
    medium,
    changeMedium,
    fg,
    bg,
    color,
    background,
    pan,
    zoom,
    scale,
    factor,
    snap,
    toggleSnap,
    auto,
    automatic,
    mirror,
    reflect,
    guides,
    toggleGuides,
    rulers,
    panel,
    showPanel,
    tab,
    inspect,
    section,
    dock,
    chat,
    talk,
    wet,
    modal,
    open,
    input,
    enter,
    selection,
    hist,
    size,
    resize,
    channel,
    switchChannel,
    stage,
    canvas,
    area,
    file,
    update,
    patch,
    run,
    show,
    submit,
    importFile,
    down,
    motion,
  };
}
function relative(pt: Point, l: Layer) {
  const a = (-l.rotation * Math.PI) / 180,
    x = pt.x - l.x - l.w / 2,
    y = pt.y - l.y - l.h / 2;
  return {
    x: Math.round(l.w / 2 + (x * Math.cos(a) - y * Math.sin(a)) * (l.flipX ? -1 : 1)),
    y: Math.round(l.h / 2 + (x * Math.sin(a) + y * Math.cos(a)) * (l.flipY ? -1 : 1)),
  };
}
