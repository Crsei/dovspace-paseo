import { saveJson, openJson } from "./project-file";
import { outputs, renderProject, validProject } from "./animation-export";
import {
  aliases,
  curve,
  motionMenus,
  vectorMenus,
  shortcuts,
  loadArtwork,
} from "./animation-commands";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Brush,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Diamond,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FilePlus2,
  Grid2X2,
  Hand,
  Layers,
  Lock,
  Magnet,
  Maximize,
  MessageSquare,
  Minus,
  MousePointer2,
  PaintBucket,
  PanelRight,
  Pause,
  PenTool,
  Play,
  Plus,
  Redo2,
  Repeat,
  RotateCw,
  Search,
  Settings2,
  SkipBack,
  SkipForward,
  Spline,
  Square,
  SquareDashed,
  Trash2,
  Type,
  Undo2,
  Unlock,
  ZoomIn,
  type LucideIcon,
} from "lucide-react";
import { Button, Header, Menu, Modal, Tool, notify, useHistory } from "../ui";
import {
  interpolate,
  makeLayer,
  pose,
  seed,
  stamp,
  withKey,
  type Project,
  type Track,
  type Pose,
  type Shape,
} from "./animation-model";
import { Stage } from "./animation-stage";
import "./animation.css";

const tools: [string, LucideIcon][] = [
  ["Selection", MousePointer2],
  ["Free transform", SquareDashed],
  ["Edit path nodes", Spline],
  ["Pen", PenTool],
  ["Brush", Brush],
  ["Line", Minus],
  ["Rectangle", Square],
  ["Ellipse", Circle],
  ["Text", Type],
  ["Paint fill", PaintBucket],
  ["Erase object", Eraser],
  ["Hand", Hand],
  ["Zoom", ZoomIn],
];
const transformFields = {
  x: "Position X",
  y: "Position Y",
  scale: "Scale",
  angle: "Rotation",
  opacity: "Opacity",
};
const shapes: Record<string, Shape> = {
  Pen: "pen",
  Brush: "pen",
  Line: "line",
  Rectangle: "rect",
  Ellipse: "circle",
  Text: "text",
};
const presets = ["Fade in", "Slide up", "Bounce", "Rotate", "Scale in"];
function Tabs({
  values,
  value,
  onChange,
}: {
  values: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="an-tabs">
      {values.map((v) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}
function Numeric({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="an-num">
      {label}
      <input
        className="ws-input"
        type="number"
        value={Math.round(value)}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}
function clamp(n: number, max: number, min = 0) {
  return Math.min(max, Math.max(min, n));
}
function localPoint(e: React.PointerEvent, stage: HTMLDivElement) {
  const bounds = stage.querySelector("svg")!.getBoundingClientRect();
  return {
    x: ((e.clientX - bounds.left) * 1280) / bounds.width,
    y: ((e.clientY - bounds.top) * 720) / bounds.height,
  };
}
function replace(layers: Track[], layer: Track) {
  const next = layers.slice();
  const i = layers.findIndex((l) => l.id === layer.id);
  if (i < 0) next.unshift(layer);
  else next[i] = layer;
  return next;
}

export default function Animation({ slug }: { slug: string }) {
  const vector = slug === "vector-animation";
  const menus = vector ? vectorMenus : motionMenus;
  const initial = useMemo(() => seed(vector), [vector]);
  const { state: s, set, undo, redo, save, reset } = useHistory(initial);
  const [selected, select] = useState(initial.layers[vector ? 6 : 2].id);
  const current = s.layers.find((l) => l.id === selected) || s.layers[0];
  const [tick, seek] = useState(vector ? 54 : 72);
  const time = Math.min(tick, s.frames);
  const [playing, play] = useState(false);
  const [loop, repeat] = useState(true);
  const [grid, showGrid] = useState(vector);
  const [snap, snapping] = useState(true);
  const [paths, showPaths] = useState(vector);
  const [onion, skins] = useState(vector);
  const [automatic, auto] = useState(true);
  const [zoom, scale] = useState(1);
  const [timelineZoom, magnify] = useState(1);
  const [tool, pick] = useState("Selection");
  const [right, inspect] = useState(innerWidth > 900);
  const [chat, toggleChat] = useState(innerWidth > 1170);
  const [maximize, max] = useState(false);
  const [mode, change] = useState(vector ? "Animate" : "Default");
  const [panel, tab] = useState(vector ? "AI chat" : "Properties");
  const [modal, open] = useState("");
  const [query, find] = useState("");
  const [request, ask] = useState("");
  const [pan, move] = useState({ x: 0, y: 0 });
  const [draft, edit] = useState<Track>();
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    layer?: Track;
    pan?: typeof pan;
    adding?: boolean;
  } | null>(null);
  const playhead = useRef(time);
  playhead.current = time;
  const preview = playing || mode === "Preview" || mode === "Review";
  const point = interpolate(current, time);
  const displayedProject = draft ? { ...s, layers: replace(s.layers, draft) } : s;
  useEffect(() => {
    if (!playing) return;
    const epoch = performance.now();
    let first: number | undefined,
      frame = 0;
    function advance(now: number) {
      const begin = s.inPoint || 0,
        end = s.outPoint || s.frames;
      if (first === undefined)
        first = playhead.current >= end || playhead.current < begin ? begin : playhead.current;
      const n = first + Math.floor(((now - epoch) * s.fps) / 1000);
      if (!loop && n >= end) {
        seek(end);
        play(false);
        return;
      }
      seek(begin + ((n - begin) % Math.max(1, end - begin + 1)));
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
    // Playback samples the starting frame once, then follows the clock.
  }, [playing, s.frames, s.fps, loop, s.inPoint, s.outPoint]);
  function changeProject(patch: Partial<Project>) {
    set((old) => ({ ...old, ...patch }));
  }
  function update(layer: Track, patch: Partial<Track>) {
    changeProject({ layers: replace(s.layers, { ...layer, ...patch }) });
  }
  function keyAt(patch: Partial<Pose>) {
    if (current.locked) return;
    update(current, withKey(current, { ...point, ...patch }));
  }
  function reorder(delta: number) {
    const layers = s.layers.slice(),
      i = layers.indexOf(current);
    layers.splice(i, 1);
    layers.splice(clamp(i + delta, layers.length), 0, current);
    changeProject({ layers });
  }
  function add(layer: Track) {
    changeProject({ layers: [layer, ...s.layers] });
    select(layer.id);
  }
  function create(kind: Shape, x = 640, y = 360) {
    const label =
      (Object.keys(shapes).find((t) => shapes[t] === kind) || "Shape") +
      " " +
      (s.layers.length + 1);
    return makeLayer(
      kind,
      label,
      kind === "text" && !vector ? "#ffffff" : "#6366f1",
      kind === "text" ? 400 : 160,
      kind === "line" ? 5 : 100,
      [pose(time, x, y)],
      56,
      "New title",
    );
  }
  function remove(layer: Track) {
    if (layer.locked || s.layers.length < 2) return;
    const layers = s.layers.filter((l) => l !== layer);
    changeProject({ layers });
    select(layers[0].id);
  }
  function apply(value: string) {
    if (current.locked) return;
    const begin = Math.min(time, s.frames - s.fps);
    const a = interpolate(current, begin),
      b = { ...a, time: begin + s.fps };
    if (value === "Fade in") a.opacity = 0;
    if (value === "Slide up") a.y += 180;
    if (value === "Scale in") a.scale = 1;
    if (value === "Rotate") b.angle += 180;
    if (value === "Bounce") b.y += 175;
    const tween = withKey(
      withKey(
        { ...current, keys: current.keys.filter((k) => k.time < begin || k.time > b.time) },
        a,
      ),
      b,
    );
    update(current, { ...tween, ease: value === "Bounce" ? "Bounce" : "Smooth" });
    seek(begin);
    notify(value + " added at " + stamp(begin, s.fps));
  }
  const operation = useRef<AbortController | null>(null);
  const [progress, report] = useState<number | null>(null);
  const [filename, setFilename] = useState(s.name);
  const [searchTerm, search] = useState("");
  const [safe, showSafe] = useState(false);
  const [checker, checkers] = useState(false);
  const [animated, showAnimated] = useState(false);
  const [graph, showGraph] = useState(false);
  const [multiple, group] = useState<string[]>([]);
  const [clip, copyTracks] = useState<Track[]>([]);
  const chosen = multiple.includes(current.id)
    ? s.layers.filter((l) => multiple.includes(l.id))
    : s.layers.filter((l) => l.id === current.id || (current.group && l.group === current.group));
  const selectedIds = new Set(chosen.map((l) => l.id));
  const [draftConfig, configure] = useState(s);

  async function output(format: string) {
    if (operation.current) return;
    operation.current = new AbortController();
    report(0);
    try {
      await renderProject(
        s,
        vector,
        time,
        format,
        filename.trim() || s.name,
        report,
        operation.current.signal,
      );
      open("");
    } catch (error) {
      if (!operation.current.signal.aborted)
        notify(error instanceof Error ? error.message : "Export failed");
    } finally {
      operation.current = null;
      report(null);
    }
  }
  function beginExport() {
    setFilename(s.name);
    open("Export");
  }
  function changeChosen(patch: Partial<Track>) {
    const layers = s.layers.slice();
    for (const item of chosen) layers[layers.indexOf(item)] = { ...item, ...patch };
    changeProject({ layers });
  }
  function removeFrame() {
    if (current.keys.length <= 1) {
      notify("Keep at least one keyframe");
      return;
    }
    update(current, { keys: current.keys.filter((k) => k.time !== time) });
  }
  function paste() {
    if (!clip.length) {
      notify("Copy a layer first");
      return;
    }
    const copies = structuredClone(clip);
    const id = crypto.randomUUID();
    for (const item of copies) {
      item.id = crypto.randomUUID();
      item.group = copies.length > 1 ? id : undefined;
      for (const k of item.keys) {
        k.x += 24;
        k.y += 24;
      }
    }
    changeProject({ layers: [...copies, ...s.layers] });
    select(copies[0].id);
    group(copies.map((l) => l.id));
  }
  function run(command: string) {
    const cmd = aliases[command] || command;
    switch (cmd) {
      case "New composition":
      case "Composition settings":
        configure(
          cmd === "New composition"
            ? {
                ...initial,
                name: "Untitled",
                layers: [{ ...create("rect"), label: "Layer 1", keys: [pose(0, 640, 360)] }],
              }
            : s,
        );
        open(cmd);
        return;
      case "Export":
        beginExport();
        return;
      case "Open project":
        openJson<Project>(validProject, (project) => {
          set(project);
          seek(0);
          select(project.layers[0].id);
          group([]);
          setFilename(project.name);
        });
        return;
      case "Open demo project":
        reset();
        select(initial.layers[vector ? 6 : 2].id);
        seek(vector ? 54 : 72);
        setFilename(initial.name);
        group([]);
        return;
      case "Import media":
        loadArtwork((image, width, height, label) =>
          add({ ...create("rect"), image, width, height, label }),
        );
        return;
      case "Save frame as PNG":
        void output("Current frame · PNG");
        return;
      case "Save project":
        save();
        saveJson(s.name, s);
        return;
      case "Rename":
      case "Rename layer":
      case "New symbol":
      case "Convert to symbol":
      case "Edit symbol":
        setFilename(cmd === "Rename" ? s.name : current.symbol || current.label);
        open(cmd);
        return;
      case "Copy":
        copyTracks(structuredClone(chosen));
        notify("Copied " + chosen.length + " layers");
        return;
      case "Cut":
        if (chosen.length === s.layers.length) {
          notify("Keep at least one layer");
          return;
        }
        copyTracks(structuredClone(chosen));
        changeProject({ layers: s.layers.filter((l) => !selectedIds.has(l.id)) });
        group([]);
        return;
      case "Paste":
        paste();
        return;
      case "Select all":
        group(s.layers.filter((l) => !l.locked).map((l) => l.id));
        notify("Selected all unlocked layers");
        return;
      case "Group":
      case "Ungroup":
        if (cmd === "Group" && chosen.length === 1) {
          notify("Shift-click a second layer to group");
          return;
        }
        changeChosen({ group: cmd === "Group" ? crypto.randomUUID() : undefined });
        group([]);
        return;
      case "Bring to front":
        reorder(-s.layers.length);
        return;
      case "Send to back":
        reorder(s.layers.length);
        return;
      case "Flip horizontal":
        changeChosen({ flipX: !current.flipX });
        return;
      case "Flip vertical":
        changeChosen({ flipY: !current.flipY });
        return;
      case "Blank keyframe":
        keyAt({ opacity: 0 });
        return;
      case "Delete layer / keyframe":
        if (current.keys.some((k) => k.time === time) && current.keys.length > 1) removeFrame();
        else remove(current);
        return;
      case "Remove keyframe":
        removeFrame();
        return;
      case "Shape tween": {
        const end = Math.min(s.frames, time + s.fps);
        update(
          current,
          withKey(withKey(current, point), {
            ...point,
            time: end,
            angle: point.angle + 90,
            scale: point.scale * 1.5,
          }),
        );
        return;
      }
      case "Remove tween":
        update(current, { ease: "Hold" });
        return;
      case "Extend by 24 frames":
        changeProject({
          frames: s.frames + 24,
          layers: s.layers.map((l) =>
            l.end >= s.frames ? Object.assign({}, l, { end: s.frames + 24 }) : l,
          ),
        });
        return;
      case "Auto keyframe":
        auto(!automatic);
        return;
      case "Actual size":
        scale(1280 / Math.max(1, stage.current?.querySelector("svg")?.clientWidth || 1280));
        return;
      case "Zoom in":
        scale(Math.min(5, zoom + 0.25));
        return;
      case "Zoom out":
        scale(Math.max(0.1, zoom - 0.25));
        return;
      case "Toggle snapping":
        snapping(!snap);
        return;
      case "Set work area start":
        changeProject({ inPoint: Math.min(time, (s.outPoint || s.frames) - 1) });
        return;
      case "Set work area end":
        changeProject({ outPoint: Math.max(time, (s.inPoint || 0) + 1) });
        return;
      case "Add marker":
        changeProject({ markers: [...new Set([...(s.markers || []), time])] });
        return;
      case "New solid":
        add({ ...create("rect"), label: "Solid", width: 1280, height: 720 });
        return;
      case "New null object":
        add({ ...create("rect"), label: "Null", color: "transparent", width: 64, height: 64 });
        return;
      case "New chromatic orbit":
        add({ ...create("ring"), label: "Chromatic orbit", width: 590, height: 470 });
        return;
      case "Glow":
      case "Soft Blur":
      case "Exposure":
      case "Hue / Saturation":
        if (cmd === "Glow") update(current, { glow: 14 });
        if (cmd === "Soft Blur") update(current, { blur: 5 });
        if (cmd === "Exposure") update(current, { exposure: 0.3 });
        if (cmd === "Hue / Saturation") update(current, { hue: 85, saturation: 125 });
        inspect(true);
        tab("Properties");
        return;
      case "Reset all effects":
        update(current, { blur: 0, glow: 0, exposure: 0, saturation: 100, hue: 0 });
        return;
      case "Pulse":
        update(
          current,
          withKey(
            withKey(withKey(current, point), {
              ...point,
              time: time + Math.floor(s.fps / 2),
              scale: point.scale * 1.2,
            }),
            { ...point, time: time + s.fps },
          ),
        );
        return;
      case "Linear":
      case "Smooth":
      case "Hold":
        update(current, { ease: cmd });
        return;
      case "Graph editor":
        showGraph(!graph);
        return;
      case "Default workspace":
      case "Animation workspace":
      case "Effects workspace":
      case "Review workspace":
        change(cmd.split(" ")[0]);
        tab(cmd.startsWith("Effects") ? "Presets" : "Properties");
        inspect(true);
        return;
      case "Title / action safe":
        showSafe(!safe);
        return;
      case "Transparency grid":
        checkers(!checker);
        return;
      case "Maximize viewer":
        max(!maximize);
        return;
      case "Show animated properties":
        showAnimated(!animated);
        return;
      case "Command palette":
        search("");
        open(cmd);
        return;
    }
    if (shapes[cmd]) {
      add(create(shapes[cmd]));
      return;
    }
    if (presets.includes(cmd)) {
      apply(cmd);
      return;
    }
    switch (cmd) {
      case "Undo":
        undo?.();
        break;
      case "Redo":
        redo?.();
        break;

      case "Reset project":
        reset();
        break;
      case "Inspector":
        inspect(!right);
        break;
      case "Play":
        play(!playing);
        break;
      case "Fit stage":
        scale(1);
        move({ x: 0, y: 0 });
        break;
      case "Toggle grid":
        showGrid(!grid);
        break;
      case "Motion paths":
        showPaths(!paths);
        break;
      case "Onion skin":
        skins(!onion);
        break;
      case "New layer":
        add(create("rect"));
        break;
      case "Duplicate layer": {
        const copy = structuredClone(current);
        copy.id = crypto.randomUUID();
        copy.label += " copy";
        copy.keys.forEach((k) => {
          k.x += 32;
          k.y += 32;
        });
        add(copy);
        break;
      }
      case "Delete layer":
        remove(current);
        break;
      case "Move layer up":
        reorder(-1);
        break;
      case "Move layer down":
        reorder(1);
        break;
      case "Reset transform":
        update(current, { keys: [pose(0, 640, 360)] });
        break;
      case "Loop playback":
        repeat(!loop);
        break;
      case "First frame":
        seek(0);
        break;
      case "Last frame":
        seek(s.frames);
        break;
      case "Keyframe":
        keyAt({});
        notify("Keyframe at " + time);
        break;
      case "Create tween":
        apply("Slide up");
        break;
      case "Export JSON":
      case "Export animation":
      case "Download current frame":
        void output(cmd);
        break;
      default:
        open(cmd);
    }
  }
  function start(e: React.PointerEvent, layer?: Track) {
    if (!stage.current || preview) return;
    const p = localPoint(e, stage.current);
    stage.current.setPointerCapture(e.pointerId);
    if (tool === "Hand") {
      drag.current = { ...p, pan: { x: pan.x - e.clientX, y: pan.y - e.clientY } };
      return;
    }
    if (tool === "Zoom") {
      scale(clamp(zoom + 0.25, 3));
      return;
    }
    if (shapes[tool]) {
      const l = create(shapes[tool], p.x, p.y);
      if (l.kind === "pen") {
        l.points = [[0, 0]];
        l.height = tool === "Pen" ? 4 : 14;
      }
      edit(l);
      drag.current = { ...p, layer: l, adding: true };
      return;
    }
    if (!layer) return;
    select(layer.id);
    group([]);
    if (layer.locked) return;
    if (tool === "Erase object") {
      remove(layer);
      return;
    }
    if (tool === "Paint fill") {
      update(layer, { color: layer.color === "#2563eb" ? "#ff875f" : "#2563eb" });
      return;
    }
    if (tool === "Edit path nodes") {
      showPaths(true);
      tab("Properties");
      inspect(true);
    }
    drag.current = { ...p, layer };
  }
  function pointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || !stage.current) return;
    if (d.pan) {
      move({ x: e.clientX + d.pan.x, y: e.clientY + d.pan.y });
      return;
    }
    const layer = d.layer;
    if (!layer) return;
    const dest = localPoint(e, stage.current);
    const dx = dest.x - d.x,
      dy = dest.y - d.y;
    if (d.adding) {
      if (layer.points) edit((old) => ({ ...layer, points: [...(old?.points || []), [dx, dy]] }));
      else
        edit({
          ...layer,
          width: Math.max(6, Math.abs(dx)),
          height: layer.kind === "line" ? 4 : Math.max(6, Math.abs(dy)),
          keys: [pose(time, d.x + dx / 2, d.y + dy / 2)],
        });
      return;
    }
    function shifted(p: Pose) {
      const round = (v: number) => (snap ? Math.round(v / 8) * 8 : v);
      if (tool === "Free transform")
        return { ...p, scale: Math.max(1, p.scale + dx / 4), angle: p.angle + dy / 2 };
      return { ...p, x: round(p.x + dx), y: round(p.y + dy) };
    }
    edit(
      automatic
        ? withKey(layer, shifted(interpolate(layer, time)))
        : { ...layer, keys: layer.keys.map(shifted) },
    );
  }
  function endGesture() {
    if (draft) {
      update(draft, {});
      select(draft.id);
      if (drag.current?.adding) pick("Selection");
    }
    drag.current = null;
    edit(undefined);
  }
  const menuBar = (
    vector
      ? ["File", "Edit", "View", "Insert", "Modify", "Animate", "Help"]
      : ["File", "Edit", "Composition", "Layer", "Effect", "Animation", "View", "Help"]
  ).map((label) => (
    <Menu
      key={label}
      trigger={label}
      items={menus[label].map((cmd) => ({
        label: cmd,
        onClick: () => run(cmd),
        shortcut: shortcuts[cmd],
        disabled:
          (cmd === "Undo" && !undo) ||
          (cmd === "Redo" && !redo) ||
          (cmd === "Paste" && !clip.length) ||
          (cmd === "Edit symbol" && !current.symbol),
        checked: (
          {
            "Toggle grid": grid,
            "Onion skin": onion,
            "Motion paths": paths,
            "Toggle snapping": snap,
            "Loop playback": loop,
            "Graph editor": graph,
            "Auto keyframe": automatic,
          } as Record<string, boolean>
        )[cmd],
      }))}
    />
  ));
  const exportButton = (
    <Button variant="primary" onClick={beginExport}>
      <Download size={15} />
      Export
    </Button>
  );
  const strip = (
    <>
      {tools.map(([name, icon]) => (
        <Tool
          key={name}
          label={name}
          icon={icon}
          active={tool === name}
          onClick={() => pick(name)}
        />
      ))}
      <Tool label="Snap to grid" icon={Magnet} active={snap} onClick={() => snapping(!snap)} />
    </>
  );
  const controls = (
    <div className="ws-toolbar an-transport">
      <Tool icon={Maximize} label="Fit stage" onClick={() => run("Fit stage")} />
      <Tool icon={Minus} label="Zoom out" onClick={() => scale(Math.max(0.25, zoom - 0.25))} />
      {Math.round(zoom * 100)}%
      <Tool icon={Plus} label="Zoom in" onClick={() => scale(Math.min(4, zoom + 0.25))} />
      <span className="ws-divider" />
      <Tool icon={SkipBack} label="First frame" onClick={() => seek(0)} />
      <Tool icon={ChevronLeft} label="Previous frame" onClick={() => seek(Math.max(0, time - 1))} />
      <Tool
        icon={playing ? Pause : Play}
        label={playing ? "Pause" : "Play"}
        onClick={() => play(!playing)}
      />
      <Tool
        icon={ChevronRight}
        label="Next frame"
        onClick={() => seek(Math.min(s.frames, time + 1))}
      />
      <Tool icon={SkipForward} label="Last frame" onClick={() => seek(s.frames)} />
      <Tool icon={Repeat} label="Loop playback" active={loop} onClick={() => repeat(!loop)} />
      <span className="ws-spacer" />
      <output>{vector ? (time / s.fps).toFixed(2) + "s" : stamp(time, s.fps)}</output>
      <Tool label="Toggle grid" icon={Grid2X2} active={grid} onClick={() => showGrid(!grid)} />
      <Tool label="Maximize viewer" icon={Maximize} onClick={() => max(!maximize)} />
    </div>
  );
  function assistant(cmd: string) {
    if (/up/i.test(cmd)) keyAt({ y: point.y - (Number(cmd.match(/\d+/)?.[0]) || 24) });
    else if (/rotate/i.test(cmd))
      keyAt({ angle: point.angle + (Number(cmd.match(/\d+/)?.[0]) || 15) });
    else if (/bounce/i.test(cmd)) update(current, { ease: "Bounce" });
    else if (/fade/i.test(cmd)) apply("Fade in");
    else notify("Try “rotate 30 degrees”, “move up 20”, “fade in” or “bounce”.");
    ask("");
  }
  const helper = (
    <div className="an-chat ws-column">
      <div className="ws-toolbar">{current.label}</div>
      <p>
        {vector
          ? "Polish the logo animation."
          : "Build a launch film with bold type and a measured pace."}
      </p>
      <span>Choose a layer to adjust its motion and timing.</span>
      <div className="ws-spacer" />
      <div>
        {(vector
          ? ["Move up 24 pixels", "Rotate 15 degrees", "Use bounce easing"]
          : ["Fade in", "Slide up"]
        ).map((c) => (
          <Button onClick={() => (c === "Slide up" ? apply(c) : assistant(c))} key={c}>
            {c}
          </Button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          assistant(request);
        }}
      >
        <input
          value={request}
          onChange={(e) => ask(e.target.value)}
          placeholder="Describe the motion…"
        />
        <div>
          {current.label}
          <Button variant="primary" type="submit" disabled={!request} aria-label="Send message">
            <ArrowUp size={15} />
          </Button>
        </div>
      </form>
    </div>
  );
  const properties = (
    <div className="an-props ws-scroll">
      <section>
        <input
          className="an-title"
          aria-label="Layer name"
          value={current.label}
          onChange={(e) => update(current, { label: e.target.value })}
        />
        <div>{current.kind} layer</div>
      </section>
      <section>
        <b>Transform</b>
        <Tool label="Reset transform" icon={RotateCw} onClick={() => run("Reset transform")} />
        {Object.entries(transformFields).map(([key, label]) => {
          const field = key as keyof typeof transformFields;
          return (
            <div className="an-attr" key={field}>
              <Numeric label={label} value={point[field]} onChange={(n) => keyAt({ [field]: n })} />
              <Tool
                icon={Diamond}
                label={"Add " + label + " keyframe"}
                active={current.keys.some((k) => k.time === time)}
                onClick={() => keyAt({})}
              />
            </div>
          );
        })}
        <label className="an-num">
          Easing
          <select
            className="ws-input"
            value={current.ease}
            onChange={(e) => update(current, { ease: e.target.value })}
          >
            {["Smooth", "Linear", "Bounce", "Hold"].map((e) => (
              <option key={e}>{e}</option>
            ))}
          </select>
        </label>
      </section>
      {current.kind === "text" && (
        <section>
          <b>Character</b>
          <textarea
            aria-label="Layer text"
            value={current.content}
            onChange={(e) => update(current, { content: e.target.value })}
          />
          <Numeric
            label="Font size"
            value={current.size}
            onChange={(n) => update(current, { size: Math.max(1, n) })}
          />
        </section>
      )}
      <section>
        <b>Appearance</b>
        <label className="an-num">
          Fill color
          <input
            type="color"
            value={current.color}
            onChange={(e) => update(current, { color: e.target.value })}
          />
        </label>
        <Numeric
          label="Soft blur"
          value={current.blur}
          onChange={(n) => update(current, { blur: n })}
        />
        <Numeric
          label="Exposure"
          value={current.exposure || 0}
          onChange={(n) => update(current, { exposure: clamp(n, 6, -6) })}
        />
        <Numeric
          label="Saturation"
          value={current.saturation ?? 100}
          onChange={(n) => update(current, { saturation: clamp(n, 300) })}
        />
        <Numeric
          label="Hue"
          value={current.hue || 0}
          onChange={(n) => update(current, { hue: n })}
        />
        <Numeric label="Glow" value={current.glow} onChange={(n) => update(current, { glow: n })} />
        <Numeric
          label="Width"
          value={current.width}
          onChange={(n) => update(current, { width: Math.max(1, n) })}
        />
        <Numeric
          label="Height"
          value={current.height}
          onChange={(n) => update(current, { height: Math.max(1, n) })}
        />
      </section>
      <section>
        <b>Timing</b>
        <Numeric
          label="In frame"
          value={current.start}
          onChange={(n) => update(current, { start: clamp(n, current.end) })}
        />
        <Numeric
          label="Out frame"
          value={Math.min(current.end, s.frames)}
          onChange={(n) => update(current, { end: clamp(n, s.frames, current.start) })}
        />
        {current.keys.map((k) => (
          <div className="an-attr" key={k.time}>
            <Button variant="ghost" onClick={() => seek(k.time)}>
              <Diamond size={11} />
              {stamp(k.time, s.fps)}
            </Button>
            <span className="ws-spacer" />
            <Tool
              icon={Trash2}
              label={"Remove keyframe " + k.time}
              disabled={current.keys.length === 1}
              onClick={() => update(current, { keys: current.keys.filter((n) => n !== k) })}
            />
          </div>
        ))}
      </section>
    </div>
  );
  const timeline = (
    <section className="an-timeline ws-column">
      <div className="ws-toolbar">
        <b>{vector ? "Timeline" : stamp(time, s.fps)}</b>
        {!vector && (
          <input
            placeholder="Find a layer…"
            className="ws-input"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
        )}
        <Tool label="Onion skin" icon={Layers} active={onion} onClick={() => skins(!onion)} />
        <Tool label="Motion paths" icon={Spline} active={paths} onClick={() => showPaths(!paths)} />
        <Tool
          label="Auto keyframe"
          icon={Diamond}
          active={automatic}
          onClick={() => auto(!automatic)}
        />
        <span className="ws-spacer" />
        <Button variant="ghost" onClick={() => run("Keyframe")}>
          <Plus size={14} />
          Keyframe
        </Button>
        <Button variant="ghost" onClick={() => run("Create tween")}>
          Create tween
        </Button>
      </div>
      {graph && (
        <svg
          className="an-graph"
          viewBox="0 0 600 112"
          preserveAspectRatio="none"
          role="img"
          aria-label="Graph editor"
        >
          {(["x", "y", "angle", "opacity"] as const).map((property, index) => (
            <polyline
              key={property}
              fill="none"
              stroke={["#ef4444", "#3b82f6", "#16a34a", "#a855f7"][index]}
              strokeWidth="1.6"
              points={curve(current, s, property)}
            />
          ))}
        </svg>
      )}
      <div className="ws-scroll">
        <div style={{ width: timelineZoom * 100 + "%", minWidth: 500 }}>
          <div className="an-row an-ruler">
            <div>
              Layers
              <span className="ws-spacer" />
              {s.layers.length}
            </div>
            <div>
              <input
                aria-label="Timeline frame"
                type="range"
                min={0}
                max={s.frames}
                value={time}
                onChange={(e) => seek(+e.target.value)}
              />
              {s.markers?.map((n) => (
                <button
                  className="an-marker"
                  title={"Marker " + n}
                  type="button"
                  key={n}
                  style={{ left: (n / s.frames) * 100 + "%" }}
                  onClick={() => seek(n)}
                  onDoubleClick={() =>
                    changeProject({ markers: s.markers?.filter((m) => m !== n) })
                  }
                />
              ))}
              {Array.from({ length: 13 }, (_, i) => i).map((n) => (
                <span key={n}>
                  {vector ? Math.round((n * s.frames) / 12) : "0:" + String(n).padStart(2, "0")}
                </span>
              ))}
            </div>
          </div>
          {s.layers
            .filter((l) => !animated || l.keys.length > 1)
            .filter((l) => l.label.toLowerCase().includes(query.toLowerCase()))
            .map((l) => (
              <div className={"an-row " + (selectedIds.has(l.id) ? "chosen" : "")} key={l.id}>
                <div>
                  <button
                    className="an-label"
                    type="button"
                    onClick={(event) => {
                      if (event.shiftKey) group([...new Set([...multiple, current.id, l.id])]);
                      else group([]);
                      select(l.id);
                    }}
                  >
                    <i style={{ background: l.color }} />
                    {l.label}
                  </button>
                  <Tool
                    label={"Toggle visibility " + l.label}
                    icon={l.hidden ? EyeOff : Eye}
                    onClick={() => update(l, { hidden: !l.hidden })}
                  />
                  <Tool
                    label={"Toggle lock " + l.label}
                    icon={l.locked ? Lock : Unlock}
                    onClick={() => update(l, { locked: !l.locked })}
                  />
                </div>
                <div
                  className="an-bar"
                  onClick={(e) => {
                    const box = e.currentTarget.getBoundingClientRect();
                    select(l.id);
                    seek(Math.round(((e.clientX - box.left) * s.frames) / box.width));
                  }}
                >
                  <div
                    style={{
                      left: (100 * l.start) / s.frames + "%",
                      width: (100 * (Math.min(l.end, s.frames) - l.start)) / s.frames + "%",
                      background: vector ? l.color : "#b19de6",
                    }}
                  />
                  {l.keys
                    .filter((k) => k.time <= s.frames)
                    .map((k) => (
                      <button
                        key={k.time}
                        type="button"
                        aria-label={l.label + " frame " + k.time}
                        style={{ left: (k.time * 100) / s.frames + "%" }}
                        onClick={(e) => {
                          e.stopPropagation();
                          select(l.id);
                          seek(k.time);
                        }}
                      />
                    ))}
                  <i style={{ left: (time * 100) / s.frames + "%" }} />
                </div>
              </div>
            ))}
        </div>
      </div>
      <div className="ws-toolbar">
        <Tool label="New layer" icon={Plus} onClick={() => run("New layer")} />
        <Tool label="Duplicate layer" icon={Copy} onClick={() => run("Duplicate layer")} />
        <Tool
          label="Delete layer"
          icon={Trash2}
          disabled={s.layers.length < 2}
          onClick={() => remove(current)}
        />
        <Tool label="Move layer up" icon={ArrowUp} onClick={() => reorder(-1)} />
        <Tool label="Move layer down" icon={ArrowDown} onClick={() => reorder(1)} />
        <span className="ws-spacer" />
        <input
          className="ws-input"
          type="number"
          aria-label="Current frame"
          value={time}
          onChange={(e) => seek(clamp(+e.target.value, s.frames))}
        />{" "}
        / {s.frames} · {s.fps} fps
        <Tool
          label="Zoom timeline out"
          icon={Minus}
          onClick={() => magnify(Math.max(1, timelineZoom - 0.5))}
        />
        <Tool
          label="Zoom timeline in"
          icon={Plus}
          onClick={() => magnify(Math.min(5, timelineZoom + 0.5))}
        />
      </div>
    </section>
  );
  const side = (
    <aside className="an-panel ws-column">
      <div className="ws-toolbar">
        <Tabs
          values={
            vector ? ["Properties", "Library", "AI chat"] : ["Properties", "Assets", "Presets"]
          }
          value={panel}
          onChange={tab}
        />
        <Tool label="Hide inspector" icon={PanelRight} onClick={() => inspect(false)} />
      </div>
      {panel === "AI chat" && helper}
      {panel === "Properties" && properties}
      {panel === "Presets" && (
        <div className="an-options">
          {presets.map((p) => (
            <Button key={p} onClick={() => apply(p)}>
              {p}
            </Button>
          ))}
        </div>
      )}
      {["Assets", "Library"].includes(panel) && (
        <div className="an-options">
          {Object.keys(shapes).map((k) => (
            <Button key={k} onClick={() => run(k)}>
              <FilePlus2 size={16} />
              {k}
            </Button>
          ))}
          {s.layers.map((l) => (
            <Button
              key={l.id}
              onClick={() => {
                select(l.id);
                tab("Properties");
              }}
            >
              {l.label}
            </Button>
          ))}
        </div>
      )}
    </aside>
  );
  function shortcutsForStage(e: KeyboardEvent) {
    if (
      e.defaultPrevented ||
      modal ||
      (e.target as HTMLElement)?.closest?.(
        "input,textarea,select,[contenteditable=true],[role=dialog],[role=menu]",
      )
    )
      return;
    let key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (key === " ") key = "Space";
    if (key === "?" && e.shiftKey) key = "/";
    const chord =
      (e.ctrlKey || e.metaKey ? "Ctrl " : "") +
      (e.shiftKey && key !== "*" ? "Shift " : "") +
      (e.altKey ? "Alt " : "") +
      key;
    const cmd = Object.keys(shortcuts).find((c) => shortcuts[c] === chord);
    if (!cmd || (vector && cmd === "Command palette")) return;
    if ((e.target as HTMLElement)?.closest?.("button") && ["Space", "Enter"].includes(chord))
      return;
    e.preventDefault();
    e.stopPropagation();
    run(cmd);
  }
  useEffect(() => {
    window.addEventListener("keydown", shortcutsForStage, true);
    return () => window.removeEventListener("keydown", shortcutsForStage, true);
  });
  useEffect(
    () => () => {
      operation.current?.abort();
    },
    [],
  );

  function handleKey(e: React.KeyboardEvent) {
    if ((e.target as HTMLElement).closest("input,textarea,select,button")) return;
    if (e.key === " ") {
      e.preventDefault();
      play(!playing);
    }
    if (e.key === "Delete") remove(current);
    if (e.key === "ArrowRight") seek(Math.min(s.frames, time + 1));
    if (e.key === "ArrowLeft") seek(Math.max(0, time - 1));
    if (e.key === "Escape") {
      max(false);
      inspect(false);
      pick("Selection");
    }
  }
  return (
    <>
      <Header
        icon={vector ? Spline : Circle}
        subtitle={vector ? menuBar : null}
        hideHistory={!vector}
        undo={undo}
        redo={redo}
        actions={vector ? exportButton : null}
      />
      <div
        className={"ws-split an-app " + (vector ? "an-vector" : "an-motion")}
        tabIndex={0}
        onKeyDown={handleKey}
      >
        {!vector && chat && !maximize && (
          <aside className="an-assistant ws-column">
            <div className="ws-toolbar">
              <b>{s.name}</b>
              <span className="ws-spacer" />
              <Tool label="Close chat" icon={MessageSquare} onClick={() => toggleChat(false)} />
              <Tool label="Commands" icon={Search} onClick={() => run("Command palette")} />
            </div>
            {helper}
          </aside>
        )}
        {vector && (
          <div className="an-tools">
            {strip}
            <Tool
              icon={Settings2}
              label="Composition settings"
              onClick={() => run("Composition settings")}
            />
          </div>
        )}
        <div className="ws-column an-main">
          {!vector && (
            <>
              <div className="ws-toolbar">
                {menuBar}
                <span className="ws-spacer" />
                {exportButton}
              </div>
              <div className="ws-toolbar">
                {strip}
                <Tool icon={Undo2} label="Undo" onClick={undo} disabled={!undo} />
                <Tool icon={Redo2} label="Redo" onClick={redo} disabled={!redo} />
                <Tool
                  icon={MessageSquare}
                  label="AI chat"
                  onClick={() => toggleChat(!chat)}
                  active={chat}
                />
                <span className="ws-spacer" />
                <Tool
                  icon={Settings2}
                  label="Composition settings"
                  onClick={() => run("Composition settings")}
                />
              </div>
            </>
          )}
          <div className="ws-split">
            <div className="ws-column an-main">
              <div className="ws-toolbar">
                <Tabs
                  values={
                    vector ? ["Animate", "Preview"] : ["Default", "Animation", "Effects", "Review"]
                  }
                  value={mode}
                  onChange={(v) => {
                    change(v);
                    play(v === "Preview");
                    if (v === "Effects") {
                      inspect(true);
                      tab("Presets");
                    }
                    showPaths(v === "Animation" || v === "Animate");
                  }}
                />
                {vector && (
                  <>
                    <span className="ws-spacer" />
                    {s.name}
                  </>
                )}
                <Tool
                  icon={PanelRight}
                  label="Inspector"
                  onClick={() => inspect(!right)}
                  active={right}
                />
              </div>
              <div
                className={"an-stage " + (checker ? "an-checker " : "") + (safe ? "an-safe" : "")}
                ref={stage}
                onPointerDown={(e) => start(e)}
                onPointerMove={pointerMove}
                onPointerUp={endGesture}
                onPointerCancel={endGesture}
              >
                <div
                  style={{
                    aspectRatio: (s.width || 1280) + "/" + (s.height || 720),
                    transform: "translate(" + pan.x + "px," + pan.y + "px) scale(" + zoom + ")",
                  }}
                >
                  <Stage
                    vector={vector}
                    project={displayedProject}
                    selected={current.id}
                    select={(l, e) => {
                      e.stopPropagation();
                      start(e, l);
                    }}
                    time={time}
                    preview={preview}
                    grid={grid}
                    path={paths}
                    onion={onion}
                  />
                </div>
              </div>
              {controls}
            </div>
            {!vector && right && !maximize && side}
          </div>
          {!maximize && timeline}
        </div>
        {vector && right && !maximize && side}
      </div>
      <Modal
        open={!!modal}
        title={modal}
        onClose={() => {
          operation.current?.abort();
          open("");
        }}
      >
        {(modal === "Composition settings" || modal === "New composition") && (
          <div className="an-options">
            <input
              aria-label="Composition name"
              className="ws-input"
              value={draftConfig.name}
              onChange={(e) => configure({ ...draftConfig, name: e.target.value })}
            />
            <Numeric
              label="Width"
              value={draftConfig.width || 1280}
              onChange={(width) => configure({ ...draftConfig, width: clamp(width, 4096, 16) })}
            />
            <Numeric
              label="Height"
              value={draftConfig.height || 720}
              onChange={(height) => configure({ ...draftConfig, height: clamp(height, 4096, 16) })}
            />
            <Numeric
              label="Duration"
              value={draftConfig.frames / draftConfig.fps}
              onChange={(v) =>
                configure({
                  ...draftConfig,
                  frames: clamp(Math.round(v * draftConfig.fps), 1800, 1),
                })
              }
            />
            <label className="an-num">
              Frame rate
              <select
                className="ws-input"
                value={draftConfig.fps}
                onChange={(e) => configure({ ...draftConfig, fps: +e.target.value })}
              >
                {[24, 25, 30, 50, 60, 120].map((v) => (
                  <option key={v} value={v}>
                    {v} fps
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={!!draftConfig.transparent}
                onChange={(e) => configure({ ...draftConfig, transparent: e.target.checked })}
              />{" "}
              Transparent background
            </label>
            <label>
              Background{" "}
              <input
                type="color"
                value={draftConfig.background}
                onChange={(e) => configure({ ...draftConfig, background: e.target.value })}
              />
            </label>
            <Button
              variant="primary"
              onClick={() => {
                set({ ...draftConfig, inPoint: 0, outPoint: draftConfig.frames });
                if (modal === "New composition") {
                  seek(0);
                  select(draftConfig.layers[0].id);
                }
                open("");
              }}
            >
              Apply
            </Button>
          </div>
        )}
        {["Rename", "Rename layer", "New symbol", "Convert to symbol", "Edit symbol"].includes(
          modal,
        ) && (
          <div className="an-options">
            <input
              aria-label="Name"
              className="ws-input"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
            />
            <Button
              disabled={!filename.trim()}
              onClick={() => {
                if (modal === "Rename") changeProject({ name: filename });
                else if (modal === "New symbol")
                  add({ ...create("rect"), label: filename, symbol: filename });
                else
                  update(current, {
                    label: filename,
                    symbol: modal.includes("symbol") ? filename : current.symbol,
                  });
                open("");
              }}
            >
              Apply
            </Button>
          </div>
        )}
        {modal === "About" && (
          <p>
            {vector ? "Animate" : "Motion design"} · {s.width || 1280} × {s.height || 720} · {s.fps}{" "}
            fps · {s.layers.length} layers
          </p>
        )}
        {modal === "Command palette" && (
          <div className="an-options">
            <input
              className="ws-input"
              placeholder="Search commands…"
              value={searchTerm}
              onChange={(e) => search(e.target.value)}
            />
            {Object.values(menus)
              .flat()
              .filter(
                (cmd) =>
                  cmd !== "Command palette" && cmd.toLowerCase().includes(searchTerm.toLowerCase()),
              )
              .map((cmd) => (
                <Button
                  variant="ghost"
                  key={cmd}
                  onClick={() => {
                    open("");
                    run(cmd);
                  }}
                >
                  {cmd}
                  <span className="ws-spacer" />
                  {shortcuts[cmd]}
                </Button>
              ))}
          </div>
        )}
        {modal === "Keyboard shortcuts" && (
          <div className="an-options">
            <p>Shift-click layer names to select multiple layers.</p>
            {Object.entries(shortcuts).map(([cmd, k]) => (
              <div className="an-num" key={cmd}>
                {cmd}
                <kbd>{k}</kbd>
              </div>
            ))}
          </div>
        )}
        {modal === "Export" && (
          <div className="an-options">
            <label>
              File name{" "}
              <input
                className="ws-input"
                aria-label="File name"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
              />
            </label>
            <p>
              {s.width || 1280} × {s.height || 720} · {s.fps} fps ·{" "}
              {(s.outPoint || s.frames) - (s.inPoint || 0)} frames
            </p>
            {outputs.map((format) => (
              <Button key={format} disabled={progress !== null} onClick={() => void output(format)}>
                {format}
              </Button>
            ))}
            {progress !== null && (
              <>
                <progress value={progress} max="100" />
                <Button onClick={() => operation.current?.abort()}>Cancel</Button>
              </>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
