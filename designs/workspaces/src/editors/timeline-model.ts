import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { download, notify, useHistory } from "../ui";
import {
  clamp,
  covers,
  defaults,
  fps,
  looks,
  photo,
  srt,
  uid,
  useClock,
  type Adjust,
  type Caption,
} from "./timeline-base";
export const trackNames = ["T1", "V2", "V1", "A1"];
export const shortSources = [
  "desk",
  "office",
  "architecture",
  "skate",
  "office",
  "portrait",
  "city",
];
export const longSources = ["city", "desk", "office", "architecture", "portrait", "city"];
const shortTitles = [
  "Begin",
  "with an empty page.",
  "Find a hero.",
  "Choose your pricing.",
  "Finish with a footer.",
  "Real sections,",
  "ready to adapt.",
  "Bring them",
  "into your app,",
  "add your voice,",
  "and publish today.",
  "Your next launch",
  "begins here.",
];
const names = [
  "City at dawn",
  "Wireframe on glass",
  "Logo sketches",
  "Code on laptop",
  "Reviewing the build",
  "City at dawn",
];
const shortNames = [
  "Desk and blank notebook",
  "Drafting a layout",
  "Code on a monitor",
  "Hands on the keys",
  "Laptop on the couch",
  "Browsing on a phone",
  "Sunrise over the city",
];
export type Key = keyof Adjust;
export interface Clip extends Caption {
  track: string;
  src: string;
  video?: boolean;
  enabled: boolean;
  adjust: Adjust;
  keys: Partial<Record<Key, { at: number; v: number }[]>>;
  transition: string;
  offset: number;
  gain: number;
}
export function clip(track: string, name: string, start: number, end: number, src = ""): Clip {
  return {
    track,
    name,
    start,
    end,
    id: uid(),
    src,
    enabled: true,
    adjust: { ...defaults },
    keys: {},
    offset: 0,
    transition: "None",
    gain: 100,
  };
}
function seed(short: boolean) {
  const times = (
    short ? [0, 76, 119, 171, 222, 299, 401, 469] : [0, 132, 240, 336, 444, 510, 576]
  ).map((n) => n / fps);
  const sources = short ? shortSources : longSources;
  const clips = (short ? shortNames : names).map((s, i) =>
    clip("V1", s, times[i], times[i + 1], photo(sources[i])),
  );
  for (const c of clips)
    c.keys.scale = [
      { at: 0, v: 100 },
      { at: c.end - c.start, v: 105 },
    ];
  const cutaways = short
    ? []
    : [
        clip("V2", "Pencil close-up", 11.75, 13.75, photo("desk")),
        clip("V2", "Hands on keyboard", 16.5, 18.25, photo("office")),
      ];
  const captions = short
    ? shortTitles
    : [
        "From idea to interface",
        "Start with a sketch.",
        "Build it with real blocks.",
        "Start building",
      ];
  const starts = (
    short ? [12, 29, 83, 127, 180, 231, 256, 307, 316, 337, 356, 409, 426] : [12, 156, 342, 516]
  ).map((n) => n / fps);
  const lengths = short ? [17, 37, 30, 40, 35, 25, 37, 9, 21, 19, 38, 17, 30] : [108, 72, 60, 54];
  const ends = starts.map((t, i) => t + lengths[i] / fps);
  const titles = captions.map((s, i) => clip("T1", s, starts[i], ends[i]));
  const duration = times[times.length - 1];
  const audio = (short ? ["Voiceover", "Ambient bed"] : ["Production sound"]).map((s) =>
    clip("A1", s, 0, duration),
  );
  return {
    clips: [...clips, ...cutaways, ...titles, ...audio],
    markers: short
      ? [{ time: 0, name: "Hook" }]
      : ["Opening", "Idea", "Interface", "Launch"].map((name, i) => ({
          name,
          time: [0, 5.5, 14, 21.25][i],
        })),
    color: "#ffffff",
    size: "Medium",
    position: 69,
    project: short ? "Launch reel" : "Workspaces — From idea to interface",
    history: [] as string[],
    notes: [] as { time: number; text: string }[],
  };
}
type Project = ReturnType<typeof seed>;
export function getValues(c: Clip, time: number) {
  const values = { ...c.adjust };
  const at = time - c.start;
  for (const k of Object.keys(c.keys) as Key[]) {
    const list = c.keys[k]!;
    if (!list.length) continue;
    const a = list.findLast((i) => i.at <= at) ?? list[0],
      b = list.find((i) => i.at > at) ?? a;
    values[k] = a.v + (b.v - a.v) * clamp((at - a.at) / (b.at - a.at || 1));
  }
  return values;
}
function parseTime(value: string) {
  const [h, m, s] = value.replace(",", ".").split(":").map(Number);
  return h * 3600 + m * 60 + s;
}
export function useMovie(short: boolean) {
  const base = useMemo(() => seed(short), [short]);
  const history = useHistory(base);
  const { state: s, set } = history;
  const [selected, select] = useState(s.clips[0].id);
  const [panel, show] = useState("Properties");
  const [mode, view] = useState("Edit");
  const [drawer, open] = useState("Captions");
  const [dialog, modal] = useState("");
  const [chat, toggleChat] = useState(!short && innerWidth >= 1140);
  const [inspector, inspect] = useState(innerWidth > 900);
  const [library, browse] = useState(innerWidth > 720);
  const [tool, pick] = useState("Select");
  const [safe, guide] = useState(true);
  const [format, shape] = useState("TikTok");
  const [magnetic, magnet] = useState(true);
  const [monitorSource, sourceMode] = useState(false);
  const [quality, resolution] = useState(short ? 640 : 1280);
  const [volume, monitor] = useState(1);
  const [muted, mute] = useState(false);
  const [snap, snapping] = useState(true);
  const [zoom, scale] = useState(1);
  const [sources, load] = useState<Record<string, string>>({});
  const uploads = useRef(new Map<string, string>());
  const input = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  const duration = Math.max(...s.clips.map((c) => c.end));
  const clock = useClock(duration, 2.5);
  const { t, seek } = clock;
  const active = s.clips.find((c) => c.id === selected) || s.clips[0];
  const values = getValues(active, t);
  const titles = s.clips.filter((c) => c.track === "T1").toSorted((a, b) => a.start - b.start);
  const at = Math.min(t, duration - 0.001);
  const current =
    (monitorSource && active.track.startsWith("V") ? active : undefined) ??
    s.clips.findLast((c) => c.track === "V2" && covers(c, at) && c.enabled) ??
    s.clips.findLast((c) => c.track === "V1" && covers(c, at) && c.enabled);
  const caption = monitorSource ? undefined : titles.findLast((c) => c.enabled && covers(c, at));
  const marker = s.markers.find((m) => Math.abs(m.time - t) < 0.02);
  const snapAt = (value: number) => Math.round(value * fps) / fps;
  const update = useCallback(
    (changes: Partial<Project>, action: string) => {
      set((prev) => ({ ...prev, ...changes, history: [action, ...prev.history].slice(0, 60) }));
    },
    [set],
  );
  function patch(c: Clip, p: Partial<Clip>, action: string) {
    const clips = s.clips.slice();
    clips[clips.indexOf(c)] = { ...c, ...p };
    update({ clips }, action);
  }
  function focus(c: Clip, time = c.start) {
    select(c.id);
    seek(time);
    show("Properties");
  }
  function add(c: Clip) {
    update({ clips: [...s.clips, c] }, "Added " + c.name);
    focus(c);
  }
  function timing(c: Clip, start: number, end: number, trim = false) {
    const a = clamp(snapAt(start), 0, 3599),
      b = clamp(snapAt(end), a + 0.08, 3600);
    patch(
      c,
      { start: a, end: b, offset: Math.max(0, c.offset + (trim ? a - c.start : 0)) },
      "Retimed " + c.name,
    );
    select(c.id);
    seek(a);
  }
  function split(c = active, time = t) {
    const pos = snapAt(time);
    if (pos <= c.start + 0.04 || pos >= c.end - 0.04) {
      notify("Move the playhead inside a clip first.");
      return;
    }
    const after = { ...c, id: uid(), start: pos, offset: c.offset + pos - c.start };
    const before = { ...c, end: pos };
    after.keys = {};
    before.keys = {};
    const mid = getValues(c, pos);
    for (const k of Object.keys(c.keys) as Key[]) {
      before.keys[k] = [
        ...c.keys[k]!.filter((i) => i.at < pos - c.start),
        { at: pos - c.start, v: mid[k] },
      ];
      after.keys[k] = [
        { at: 0, v: mid[k] },
        ...c.keys[k]!.filter((i) => i.at > pos - c.start).map((i) => ({
          at: i.at - pos + c.start,
          v: i.v,
        })),
      ];
    }
    const clips = s.clips.slice();
    clips.splice(clips.indexOf(c), 1, before, after);
    update({ clips }, "Split " + c.name);
    focus(after);
  }
  function adjust(k: Key, v: number, toggle = false) {
    const atTime = clamp(snapAt(t - active.start), 0, active.end - active.start);
    const list = active.keys[k] || [];
    if (toggle || list.length) {
      const rest = list.filter((i) => Math.abs(i.at - atTime) > 0.016);
      if (!toggle || rest.length === list.length) rest.push({ at: atTime, v });
      patch(
        active,
        { keys: { ...active.keys, [k]: rest.toSorted((a, b) => a.at - b.at) } },
        "Changed " + k + " keyframes",
      );
    } else patch(active, { adjust: { ...active.adjust, [k]: v } }, "Changed " + k);
  }
  function preset(name: string) {
    if (name === "Fade in and out") {
      const span = active.end - active.start,
        d = Math.min(span / 3, 0.5);
      patch(
        active,
        {
          keys: {
            ...active.keys,
            opacity: [
              { at: 0, v: 0 },
              { at: d, v: 100 },
              { at: span - d, v: 100 },
              { at: span, v: 0 },
            ],
          },
        },
        name,
      );
    } else {
      const a = looks[name] || looks["Teal and orange"];
      patch(
        active,
        {
          adjust: {
            ...active.adjust,
            contrast: 100,
            saturation: 100,
            warmth: 0,
            brightness: 100,
            ...a,
          },
        },
        "Applied " + name,
      );
    }
  }
  async function importFile(file: File) {
    if (file.name.toLowerCase().endsWith(".srt")) {
      const text = await file.text();
      const incoming: Clip[] = [];
      for (const block of text.trim().split(/\r?\n\s*\r?\n/)) {
        const [, start, end, words] =
          block.match(/(\d+:\d+:\d+[,.]\d+)\s*-->\s*(\d+:\d+:\d+[,.]\d+)[^\n]*\n([\s\S]+)/) || [];
        if (start && end && parseTime(start) < parseTime(end))
          incoming.push(
            clip("T1", words.trim().replaceAll("\n", " "), parseTime(start), parseTime(end)),
          );
      }
      if (!incoming.length) {
        notify("No timed captions found in the SRT file.");
        return;
      }
      update(
        { clips: [...s.clips.filter((c) => c.track !== "T1"), ...incoming] },
        "Imported subtitles",
      );
      focus(incoming[0]);
      notify(incoming.length + " captions imported");
      return;
    }
    const src = URL.createObjectURL(file);
    const video = file.type.startsWith("video/");
    const audio = file.type.startsWith("audio/");
    const track = audio ? "A1" : "V1";
    const start = Math.max(0, ...s.clips.filter((c) => c.track === track).map((c) => c.end));
    let length = 4;
    if (video || audio) {
      const probe = document.createElement("video");
      probe.src = src;
      try {
        await new Promise<void>((resolve, reject) => {
          probe.addEventListener("loadedmetadata", () => resolve(), { once: true });
          probe.addEventListener("error", reject, { once: true });
        });
      } catch {
        notify("Unsupported media format.");
        URL.revokeObjectURL(src);
        return;
      }
      length = Number.isFinite(probe.duration) ? probe.duration : 4;
    }
    const key = "local:" + file.name;
    const prior = uploads.current.get(key);
    if (prior) URL.revokeObjectURL(prior);
    uploads.current.set(key, src);
    load(Object.fromEntries(uploads.current));
    const existing = s.clips.find((k) => k.src === key);
    if (existing) focus(existing);
    else add({ ...clip(track, file.name, start, start + length, key), video });
    notify("Local file attached for this visit. Add the same file to reconnect after reload.");
  }
  useEffect(() => {
    const urls = uploads.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  function setTransition(name: string, all = false) {
    const primary = s.clips.filter((c) => c.track === "V1").toSorted((a, b) => a.start - b.start);
    const target = active.track.startsWith("V") ? active : current;
    update(
      {
        clips: s.clips.map((c) =>
          (all ? c.track === "V1" && c !== primary[0] : c === target)
            ? { ...c, transition: name }
            : c,
        ),
      },
      "Changed transition to " + name,
    );
  }
  function run(cmd: string) {
    switch (cmd) {
      case "Undo":
        history.undo?.();
        return;
      case "Redo":
        history.redo?.();
        return;
      case "Save project":
        history.save();
        return;
      case "Enable magnetic edit":
      case "Disable magnetic edit":
        magnet(!magnetic);
        return;
      case "Delete":
      case "Delete clip":
        if (s.clips.length < 2) return;
        update(
          {
            clips: s.clips
              .filter((c) => c !== active)
              .map((c) => {
                if (
                  !magnetic ||
                  active.track !== "V1" ||
                  c.track !== "V1" ||
                  c.start < active.end - 0.00001
                )
                  return c;
                const shift = active.end - active.start;
                return Object.assign({}, c, { start: c.start - shift, end: c.end - shift });
              }),
          },
          "Removed " + active.name,
        );
        return;
      case "Duplicate":
      case "Duplicate clip":
        add({ ...active, id: uid(), start: duration, end: duration + active.end - active.start });
        return;
      case "Split at playhead":
      case "Split clip":
        split();
        return;
      case "Trim start to playhead":
      case "Trim end to playhead":
        if (t <= active.start || t >= active.end) {
          notify("Select a frame inside the clip.");
          return;
        }
        if (cmd.startsWith("Trim start")) timing(active, t, active.end, true);
        else timing(active, active.start, t);
        return;
      case "Add studio tour":
        add({
          ...clip("V1", "Studio tour", duration, duration + 6, "/media/studio.webm"),
          video: true,
        });
        return;
      case "Add title":
        add(clip("T1", "New title", t, t + 2));
        if (short) {
          open("Text");
          browse(true);
        } else inspect(true);
        return;
      case "Add marker":
        if (marker) {
          update({ markers: s.markers.filter((m) => m !== marker) }, "Removed marker");
        } else
          update(
            { markers: [...s.markers, { time: t, name: "Marker " + (s.markers.length + 1) }] },
            "Added marker",
          );
        return;
      case "Import media":
      case "Import SRT":
        if (input.current) {
          input.current.accept = cmd === "Import SRT" ? ".srt" : "video/*,image/*,audio/*";
          input.current.click();
        }
        return;
      case "Export SRT":
        download("captions.srt", srt(titles));
        return;
      case "AI chat":
        toggleChat(!chat);
        return;
      case "Inspector":
        inspect(!inspector);
        return;
      case "Library":
        browse(!library);
        return;
      case "Timeline":
        scale(1);
        return;
      case "Safe area guide":
        guide(!safe);
        return;
      case "Fit":
        scale(1);
        return;
      case "Loop playback":
        clock.repeat(!clock.loop);
        return;
      case "Reset clip effects":
        patch(active, { adjust: { ...defaults }, keys: {}, transition: "None" }, cmd);
        return;
      default:
        modal(cmd);
    }
  }
  return {
    s,
    short,
    clock,
    t,
    current,
    caption,
    values,
    active,
    selected,
    panel,
    show,
    mode,
    view,
    drawer,
    open,
    chat,
    toggleChat,
    inspector,
    inspect,
    library,
    browse,
    tool,
    pick,
    safe,
    guide,
    format,
    shape,
    zoom,
    scale,
    sources,
    screen,
    input,
    dialog,
    modal,
    magnetic,
    magnet,
    monitorSource,
    sourceMode,
    quality,
    resolution,
    volume,
    monitor,
    muted,
    mute,
    snap,
    snapping,
    duration,
    titles,
    history,
    focus,
    update,
    add,
    patch,
    adjust,
    setTransition,
    split,
    timing,
    preset,
    run,
    importFile,
  };
}
export type Movie = ReturnType<typeof useMovie>;
