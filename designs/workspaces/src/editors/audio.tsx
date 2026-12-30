import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import {
  ArrowUp,
  AudioLines,
  ChevronDown,
  Copy,
  Download,
  Ellipsis,
  FileAudio,
  FolderOpen,
  Headphones,
  Magnet,
  Minus,
  PanelLeft,
  PanelRight,
  Piano,
  Plus,
  Redo2,
  Repeat,
  Scissors,
  SlidersVertical,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button, Header, Menu, Modal, Tool, notify, useHistory } from "../ui";
import {
  bars,
  clamp,
  clip,
  clock,
  db,
  demo,
  instruments,
  keys,
  parts,
  sessionProject,
  track,
  useLibrary,
  usePlayer,
  type Clip,
  type Session,
  type Track,
  type Source,
} from "./audio-engine";
import { ExportAudio, Numeric, Slider, Tabs, Transport, Wave } from "./audio-common";
import Mastering from "./audio-master";
import Recording from "./audio-recording";
import "./audio.css";

export default function AudioWorkspace({ slug }: { slug: string }) {
  if (slug === "mastering") return <Mastering />;
  if (slug === "recording-studio") return <Recording />;
  return <Desk music={slug === "music-studio"} />;
}
function position(value: number) {
  return value === 0 ? "Centre" : Math.abs(value) + (value > 0 ? " R" : " L");
}
function color(value: string) {
  return { "--au-color": value } as CSSProperties;
}
function useDesk(music: boolean) {
  const initial = useMemo(() => demo(music), [music]);
  const history = useHistory(initial);
  const { state: s, set } = history;
  const [chosen, pick] = useState(
    s.clips.find((c) => (music ? c.track === "t4" : c.title === "Pieces"))?.id ?? "",
  );
  const [rowID, onRow] = useState(music ? "t4" : "t0");
  const [panel, change] = useState("AI chat");
  const [files, openFiles] = useState(innerWidth >= 960);
  const [right, openRight] = useState(innerWidth >= 960);
  const [mixer, mix] = useState(true);
  const [zoom, scale] = useState(80);
  const [dialog, show] = useState("");
  const [loop, setLoop] = useState(-1);
  const [snap, setSnap] = useState(true);
  const [drag, preview] = useState<Clip>();
  const file = useRef<HTMLInputElement>(null);
  const library = useLibrary(s.sources.map((v) => v.id));
  const project = useMemo(() => sessionProject(s, music, library.files), [s, music, library.files]);
  const unit = music ? 240 / s.tempo : 1;
  const player = usePlayer(
    project,
    loop < 0 ? undefined : { from: bars[loop] * unit, to: bars[loop + 1] * unit },
  );
  const current = s.clips.find((v) => v.id === chosen);
  const row = s.tracks.find((t) => t.id === (current?.track || rowID)) ?? s.tracks[0];
  function update(changes: Partial<Session>) {
    set((old) => ({ ...old, ...changes }));
  }
  function patch(target: Track, changes: Partial<Track>) {
    const next = s.tracks.slice();
    next[next.indexOf(target)] = { ...target, ...changes };
    update({ tracks: next });
  }
  function choose(target: Clip) {
    pick(target.id);
    onRow(target.track);
  }
  function edit(changes: Partial<Clip>, target = current) {
    if (!target) return;
    const clips = s.clips.slice();
    const next = { ...target, ...changes };
    next.fadeIn = Math.min(next.fadeIn, next.length / 2);
    next.fadeOut = Math.min(next.fadeOut, next.length / 2);
    clips[clips.indexOf(target)] = next;
    update({ clips });
  }
  function selectTrack(target: Track) {
    onRow(target.id);
    pick("");
  }
  function insert(source: Source, imported = false) {
    const target = track(crypto.randomUUID(), source.name, "#34b5bc", -4);
    const added = clip(
      target.id,
      source.name,
      imported ? 0 : player.time,
      source.duration,
      source.id,
    );
    update({
      sources: imported ? [...s.sources, source] : s.sources,
      tracks: [...s.tracks, target],
      clips: [...s.clips, added],
    });
    choose(added);
    openFiles(false);
    openRight(true);
    change("Inspector");
  }
  async function load(item: File) {
    try {
      insert(await library.load(item), true);
      notify("Track added to the local session");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not read this file");
    }
  }
  function command(name: string) {
    if (name === "Undo") {
      history.undo?.();
      return;
    }
    if (name === "Redo") {
      history.redo?.();
      return;
    }
    if (name === "Save") {
      history.save();
      return;
    }
    if (name === "Export mix") {
      player.pause();
      show("Export mix");
      return;
    }
    if (name === "Import audio") {
      file.current?.click();
      return;
    }
    if (!current) {
      notify("Select a clip first");
      return;
    }
    if (name === "Duplicate clip") {
      const after = current.start + current.length;
      if (
        music &&
        (after + current.length > 52 ||
          s.clips.some(
            (c) =>
              c.track === row.id && c.start < after + current.length && c.start + c.length > after,
          ))
      ) {
        notify("There is no free space after this clip");
        return;
      }
      const copy = {
        ...current,
        id: crypto.randomUUID(),
        start: after,
        title: current.title + " copy",
      };
      update({ clips: [...s.clips, copy] });
      choose(copy);
      notify("Copy added to " + row.name);
    }
    if (name === "Delete clip") {
      update({ clips: s.clips.filter((c) => c !== current) });
    }
    if (name === "Split at playhead") {
      const offset = player.time - current.start;
      if (offset <= 0.04 || offset >= current.length - 0.04) {
        notify("Move the playhead inside the selected clip");
        return;
      }
      const clips = s.clips.slice();
      const rightClip = {
        ...current,
        id: crypto.randomUUID(),
        start: player.time,
        length: current.length - offset,
        offset: current.offset + offset,
        fadeIn: 0,
      };
      clips.splice(
        clips.indexOf(current),
        1,
        { ...current, length: offset, fadeOut: 0 },
        rightClip,
      );
      update({ clips });
      choose(rightClip);
    }
  }
  const shortcuts = useRef(command);
  shortcuts.current = command;
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.altKey ||
        dialog ||
        (e.target as Element)?.closest?.(
          "input,textarea,select,[contenteditable=true],[role=dialog],[role=menu]",
        )
      )
        return;
      if (!e.ctrlKey && !e.metaKey && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        shortcuts.current("Delete clip");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [dialog]);
  function toggleLoop(i: number) {
    if (loop === i || i < 0) {
      setLoop(-1);
      player.pause();
    } else {
      player.stop();
      player.seek(bars[i] * unit);
      setLoop(i);
    }
  }
  return {
    s,
    music,
    history,
    player,
    project,
    unit,
    row,
    current,
    patch,
    choose,
    edit,
    selectTrack,
    command,
    update,
    files,
    openFiles,
    right,
    openRight,
    panel,
    change,
    mixer,
    mix,
    dialog,
    show,
    insert,
    load,
    library,
    file,
    snap,
    setSnap,
    drag,
    preview,
    zoom,
    scale,
    loop,
    toggleLoop,
  };
}
type DeskModel = ReturnType<typeof useDesk>;
function Solo({ m, t, wide = false }: { m: DeskModel; t: Track; wide?: boolean }) {
  return (
    <div className="au-ms">
      {(["mute", "solo"] as const).map((key) => {
        const name = key === "mute" ? "Mute" : "Solo";
        return (
          <button
            key={key}
            type="button"
            aria-label={name + " " + t.name}
            aria-pressed={t[key]}
            title={name + " " + t.name}
            onClick={() => m.patch(t, { [key]: !t[key] })}
          >
            {wide ? name : name[0]}
          </button>
        );
      })}
    </div>
  );
}
function Files({ m }: { m: DeskModel }) {
  const [q, filter] = useState("");
  const [source, open] = useState<Source>();
  const visible = m.s.sources.filter((v) => v.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <aside className="au-files ws-column">
      <div className="ws-toolbar">
        Files {m.s.sources.length}
        <span className="ws-spacer" />
        <Tool label="Import audio" icon={Plus} onClick={() => m.command("Import audio")} />
      </div>
      <input
        className="ws-input"
        value={q}
        aria-label="Search audio files"
        onChange={(e) => filter(e.target.value)}
        placeholder="Search files"
      />
      <div className="ws-scroll">
        {visible.map((v) => (
          <button
            type="button"
            className="au-file"
            key={v.id}
            onClick={() => {
              const linked = m.s.clips.find((c) => c.source === v.id);
              if (linked) m.choose(linked);
              else open(v);
            }}
            onDoubleClick={() => open(v)}
          >
            <FileAudio size={15} />
            <span>{v.name}</span>
            <small>{clock(v.duration)}</small>
          </button>
        ))}
        {!visible.length && <p>No matching files</p>}
      </div>
      <footer>
        <FolderOpen size={14} /> Session files<p>Import audio to add another track.</p>
      </footer>
      {source && (
        <Modal
          title={source.name}
          open
          onClose={() => open(undefined)}
          footer={
            <>
              <Button onClick={() => open(undefined)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  m.insert(source);
                  open(undefined);
                }}
              >
                Add to timeline
              </Button>
            </>
          }
        >
          <div className="au-file-source">
            <Wave file={m.library.files[source.id]} detail={500} />
          </div>
          {clock(source.duration, 3)} ·{" "}
          {source.id.startsWith("local-") ? "Imported audio" : "Local test signal"}
        </Modal>
      )}
    </aside>
  );
}
function PianoClip({ c }: { c: Clip }) {
  const min = Math.min(...c.notes.map((n) => n.n));
  const range = Math.max(3, Math.max(...c.notes.map((n) => n.n)) - min);
  return (
    <svg className="au-wave" viewBox="0 0 160 22" preserveAspectRatio="none">
      {c.notes.map((n) => (
        <rect
          key={n.id}
          fill="currentColor"
          x={(n.t * 160) / c.length}
          y={18 - (16 * (n.n - min)) / range}
          width={Math.max(1, (n.len * 150) / c.length)}
          height={1.7}
        />
      ))}
    </svg>
  );
}
function Arrangement({ m }: { m: DeskModel }) {
  const { s, music, unit, current, player } = m;
  const total = music ? m.project.duration / unit : Math.max(60, m.project.duration + 4);
  const drag = useRef<{
    c: Clip;
    x: number;
    y: number;
    scale: number;
    edge: "start" | "end" | "move";
  } | null>(null);
  const width = music ? "100%" : Math.round(total * 0.3 * m.zoom) + "px";
  function start(e: PointerEvent<HTMLButtonElement>, c: Clip) {
    e.stopPropagation();
    m.choose(c);
    const bounds = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      c,
      x: e.clientX,
      y: e.clientY,
      scale: total / e.currentTarget.parentElement!.clientWidth,
      edge:
        bounds.right - e.clientX < 6
          ? "end"
          : !music && e.clientX - bounds.left < 6
            ? "start"
            : "move",
    };
  }
  function moving(e: PointerEvent<HTMLButtonElement>) {
    if (!drag.current) return;
    const { c, x, y, scale, edge } = drag.current;
    const step = music ? 0.25 : m.snap && !e.altKey ? 0.1 : 0.001;
    const delta = Math.round(((e.clientX - x) * scale) / step) * step;
    const max = s.sources.find((v) => v.id === c.source)?.duration ?? total;
    const next = { ...c };
    if (edge === "start") {
      const trim = clamp(delta, -Math.min(c.start, c.offset), c.length - 0.1);
      next.length -= trim;
      next.start += trim;
      next.offset += trim;
    } else if (edge === "end")
      next.length = clamp(
        c.length + delta,
        music ? 0.25 : 0.1,
        music ? total - c.start : max - c.offset,
      );
    else {
      next.start = clamp(c.start + delta, 0, total - c.length);
      const index = s.tracks.findIndex((t) => t.id === c.track);
      const offset = Math.round((e.clientY - y) / e.currentTarget.parentElement!.offsetHeight);
      next.track = s.tracks[clamp(index + offset, 0, s.tracks.length - 1)].id;
    }
    m.preview(next);
  }
  function end() {
    const next = m.drag;
    if (next && drag.current) {
      if (
        music &&
        s.clips.some(
          (c) =>
            c.id !== next.id &&
            c.track === next.track &&
            next.start < c.start + c.length &&
            next.start + next.length > c.start,
        )
      )
        notify("There is no free space here");
      else if (
        next.start !== drag.current.c.start ||
        next.length !== drag.current.c.length ||
        next.track !== drag.current.c.track
      ) {
        m.edit(next, drag.current.c);
        m.choose(next);
      }
    }
    drag.current = null;
    m.preview(undefined);
  }
  return (
    <div className="au-arrange ws-scroll">
      <div className="au-sheet">
        <div className="au-head">
          <div className="au-channel au-heading">
            {music ? (
              <>
                <b>{s.name}</b>
                <small>
                  {Math.round(total)} bars · {clock(m.project.duration)}
                </small>
              </>
            ) : (
              "Tracks"
            )}
          </div>
          {s.tracks.map((t, i) => (
            <div
              key={t.id}
              style={color(t.color)}
              className={"au-channel " + (m.row === t ? "selected" : "")}
            >
              <button type="button" className="au-choose" onClick={() => m.selectTrack(t)}>
                {music ? <i /> : <small>{String(i + 1).padStart(2, "0")} </small>}
                <b>{t.name}</b>
                {music && <small>{t.instrument}</small>}
              </button>
              <Solo t={t} m={m} />
              {!music && <small>{db(t.level)}</small>}
            </div>
          ))}
        </div>
        <div className="au-lanes" style={{ width }}>
          {music && (
            <div className="au-parts">
              {parts.map((label, i) => (
                <button
                  key={label}
                  type="button"
                  aria-label={"Loop this " + label.split(" ")[0].toLowerCase()}
                  aria-pressed={i === m.loop}
                  onClick={() => m.toggleLoop(i)}
                  style={{ width: (100 * (bars[i + 1] - bars[i])) / total + "%" }}
                >
                  {label.split(" ")[0]}
                </button>
              ))}
            </div>
          )}
          <div className="au-ruler">
            {Array.from(
              { length: Math.ceil(total / (music ? 4 : 5)) },
              (_, i) => i * (music ? 4 : 5),
            ).map((at) => (
              <span key={at} style={{ width: (100 * (music ? 4 : 5)) / total + "%" }}>
                {music ? at + 1 : clock(at)}
              </span>
            ))}
            <input
              title="Seek"
              type="range"
              min="0"
              max={total * unit}
              step=".01"
              value={player.time}
              aria-label="Playhead"
              onChange={(e) => player.seek(+e.target.value)}
            />
          </div>
          {s.tracks.map((t, i) => (
            <div
              key={t.id}
              className="au-lane"
              style={{
                ...color(t.color),
                backgroundSize: music
                  ? 100 / total + "% 100%"
                  : 0.3 * m.zoom * (60 / s.tempo) + "px 100%",
              }}
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  m.selectTrack(t);
                  player.seek(
                    ((e.clientX - e.currentTarget.getBoundingClientRect().left) /
                      e.currentTarget.clientWidth) *
                      total *
                      unit,
                  );
                }
              }}
            >
              {s.clips
                .filter((c) => c.track === t.id)
                .map((c) => {
                  const view = m.drag?.id === c.id ? m.drag : c;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className="au-clip"
                      style={{
                        left: (view.start / total) * 100 + "%",
                        width: "calc(" + (view.length / total) * 100 + "% - 1px)",
                        opacity: t.mute ? 0.44 : 1,
                        transform:
                          view.track === c.track
                            ? undefined
                            : "translateY(calc(var(--au-row) * " +
                              (s.tracks.findIndex((trackItem) => trackItem.id === view.track) - i) +
                              "))",
                      }}
                      aria-label={
                        c.title +
                        " on " +
                        t.name +
                        (music ? "" : ", starts at " + clock(c.start, 3))
                      }
                      aria-pressed={current === c}
                      onPointerDown={(e) => start(e, c)}
                      onPointerMove={moving}
                      onPointerUp={end}
                      onPointerCancel={() => {
                        drag.current = null;
                        m.preview(undefined);
                      }}
                      onClick={(e) => {
                        if (!e.detail) m.choose(c);
                      }}
                      onDoubleClick={() => {
                        m.openRight(true);
                        m.change("Inspector");
                        if (music) m.mix(false);
                      }}
                    >
                      <span>{c.title}</span>
                      {music ? (
                        <PianoClip c={view} />
                      ) : (
                        <Wave
                          seed={i}
                          file={m.library.files[c.source]}
                          offset={view.offset}
                          duration={view.length}
                          detail={Math.min(220, Math.round(8 * c.length + 10))}
                        />
                      )}
                    </button>
                  );
                })}
            </div>
          ))}
          <div className="au-playhead" style={{ left: (100 * player.time) / unit / total + "%" }} />
        </div>
      </div>
    </div>
  );
}
function Inspector({ m }: { m: DeskModel }) {
  const { row: t, current: c } = m;
  const [text, type] = useState("");
  const [action, prepare] = useState("");
  const options = ["Raise track by 2 dB", "Fade in over 2 seconds", "Pan left"];
  function propose(value: string) {
    if (/fade/i.test(value)) prepare(options[1]);
    else if (/left|pan/i.test(value)) prepare(options[2]);
    else if (/raise|gain|volume/i.test(value)) prepare(options[0]);
    else notify("Try gain, pan left or fade in.");
    type("");
  }
  function apply() {
    if (action === options[0]) m.patch(t, { level: Math.min(12, t.level + 2) });
    if (action === options[1] && c) m.edit({ fadeIn: Math.min(c.length / 2, 2) });
    if (action === options[2]) m.patch(t, { pan: -50 });
    prepare("");
    notify("Edit applied to " + t.name);
  }
  return (
    <aside className="au-inspector ws-column">
      <div className="ws-toolbar">
        <Tabs items={["Inspector", "AI chat"]} active={m.panel} set={m.change} />
      </div>
      {m.panel === "Inspector" ? (
        <div className="ws-scroll au-fields au-track-fields">
          <input
            aria-label="Track name"
            className="au-field-title"
            value={t.name}
            onChange={(e) => m.patch(t, { name: e.target.value })}
          />
          <small>Track settings</small>
          <label>
            Gain (dB)
            <Numeric
              name="Gain (dB)"
              min={-60}
              max={12}
              step={0.1}
              value={t.level}
              change={(level) => m.patch(t, { level })}
            />
          </label>
          <label>
            Pan (−1 to 1)
            <Numeric
              name="Pan (−1 to 1)"
              min={-1}
              max={1}
              step={0.05}
              value={t.pan / 100}
              change={(pan) => m.patch(t, { pan: Math.round(pan * 100) })}
            />
          </label>
          {c ? (
            <>
              <input
                className="au-field-title"
                aria-label="Clip name"
                value={c.title}
                onChange={(e) => m.edit({ title: e.target.value })}
              />
              <small>Selected clip · editable audio</small>
              {(["start", "length", "level", "fadeIn", "fadeOut"] as const).map((field, i) => {
                const name = [
                  "Start (sec)",
                  "Duration (sec)",
                  "Clip gain (dB)",
                  "Fade in (sec)",
                  "Fade out (sec)",
                ][i];
                return (
                  <label key={field}>
                    {name}
                    <Numeric
                      name={name}
                      min={field === "length" ? 0.1 : field === "level" ? -60 : 0}
                      max={
                        field === "level"
                          ? 12
                          : field === "start"
                            ? 300
                            : field === "length"
                              ? (m.s.sources.find((f) => f.id === c.source)?.duration ?? c.length) -
                                c.offset
                              : c.length / 2
                      }
                      step={0.1}
                      value={Number(c[field].toFixed(2))}
                      change={(v) => m.edit({ [field]: v })}
                    />
                  </label>
                );
              })}
              <div className="au-actions">
                <Button onClick={() => m.command("Split at playhead")}>
                  <Scissors size={14} />
                  Split
                </Button>
                <Menu
                  label="Clip actions"
                  trigger={<Ellipsis size={15} />}
                  items={["Duplicate clip", "Delete clip"].map((label) => ({
                    label,
                    onClick: () => m.command(label),
                  }))}
                />
              </div>
            </>
          ) : (
            <small>Select a clip to edit its timing and fades.</small>
          )}
        </div>
      ) : (
        <>
          <div className="au-caption">
            {t.name}
            {c ? " · " + c.title : ""}
          </div>
          <div className="au-chat ws-scroll ws-column">
            <p>Create a polished mix of the {m.s.name}.</p>
            <span>
              Arrange the tracks, listen to the mix, and refine the selected audio. I can prepare a
              gain, pan, or fade edit for you to review.
            </span>
            {action && (
              <div className="au-proposal">
                <b>Proposed edit</b>
                <p>
                  {action === options[0]
                    ? db(t.level) + " → " + db(Math.min(12, t.level + 2))
                    : action === options[1]
                      ? "Fade in · " + Math.min((c?.length || 0) / 2, 2) + "s"
                      : "Pan · 50 L"}
                </p>
                <Button variant="primary" onClick={apply}>
                  Apply edit
                </Button>{" "}
                <Button onClick={() => prepare("")}>Discard</Button>
              </div>
            )}
            <div className="ws-spacer" />
            <div>
              {options.map((q) => (
                <Button key={q} disabled={!c && q === options[1]} onClick={() => propose(q)}>
                  {q}
                </Button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                propose(text);
              }}
            >
              <textarea
                aria-label="Message"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && text.trim()) {
                    e.preventDefault();
                    propose(text);
                  }
                }}
                value={text}
                placeholder="Describe an audio edit…"
                onChange={(e) => type(e.target.value)}
              />
              <div>
                {c?.title || t.name}
                <span className="ws-spacer" />
                <Button
                  type="submit"
                  variant="primary"
                  aria-label="Send message"
                  disabled={!text.trim()}
                >
                  <ArrowUp size={15} />
                </Button>
              </div>
            </form>
          </div>
        </>
      )}
    </aside>
  );
}
function PianoView({ m }: { m: DeskModel }) {
  const c = m.current;
  const [zoom, scale] = useState(1);
  const [selected, select] = useState("");
  const [preview, show] = useState<Clip["notes"][number]>();
  const drag = useRef<
    | { x: number; y: number; resize: boolean; note: Clip["notes"][number]; px: number; py: number }
    | undefined
  >(undefined);
  if (!c) return <div className="au-piano ws-scroll">Select a clip to edit its notes</div>;
  const center = Math.round(
    (Math.max(...c.notes.map((n) => n.n), 48) + Math.min(...c.notes.map((n) => n.n), 72)) / 2,
  );
  const low = Math.min(center - 12, ...c.notes.map((n) => n.n - 1));
  const high = Math.max(center + 12, ...c.notes.map((n) => n.n + 1));
  const rows = Array.from({ length: high - low + 1 }, (_, i) => high - i);
  const steps = c.length * 16;
  const notes = c.notes.map((n) => (preview?.id === n.id ? preview : n));
  function remove(id: string) {
    if (c) m.edit({ notes: c.notes.filter((n) => n.id !== id) });
    select("");
  }
  function commit() {
    if (preview && c) m.edit({ notes });
    drag.current = undefined;
    show(undefined);
  }
  return (
    <div className="au-piano ws-scroll">
      <div
        className="au-roll"
        style={{
          ...color(m.row.color),
          width: zoom * 100 + "%",
          minWidth: Math.max(384, steps * 4 + 52),
          gridTemplateRows: "28px repeat(" + rows.length + ",minmax(14px,1fr)) 70px",
        }}
      >
        <div className="au-actions">
          <Tool
            label="Zoom out"
            icon={ZoomOut}
            disabled={zoom <= 1}
            onClick={() => scale(zoom / 2)}
          />
          <Tool
            label="Zoom in"
            icon={ZoomIn}
            disabled={zoom >= 8}
            onClick={() => scale(zoom * 2)}
          />
        </div>
        <div className="au-roll-bars">
          {Array.from({ length: Math.ceil(c.length) }, (_, i) => i + c.start + 1).map((n) => (
            <small key={n}>{n}</small>
          ))}
        </div>
        {rows.map((n) => (
          <div key={n} className="au-note-row">
            <span className={[1, 3, 6, 8, 10].includes(n % 12) ? "au-accidental" : ""}>
              {n % 12 === 0 ? "C" + (n / 12 - 1) : ""}
            </span>
            <div style={{ backgroundSize: 100 / steps + "% 100%, " + 400 / steps + "% 100%" }}>
              <button
                type="button"
                aria-label={"Add note " + n}
                onClick={(e) => {
                  const step = clamp(
                    Math.floor(
                      ((e.clientX - e.currentTarget.getBoundingClientRect().left) /
                        e.currentTarget.clientWidth) *
                        steps,
                    ),
                    0,
                    steps - 1,
                  );
                  const note = {
                    id: crypto.randomUUID(),
                    t: step / 16,
                    n,
                    len: 0.0625,
                    velocity: 100,
                  };
                  m.edit({ notes: [...c.notes, note] });
                  select(note.id);
                }}
              />
              {c.notes
                .filter((v) => v.n === n)
                .map((note) => {
                  const v = preview?.id === note.id ? preview : note;
                  return (
                    <button
                      key={note.id}
                      type="button"
                      aria-label={"Note " + n + " at " + note.t}
                      style={{
                        left: (100 * v.t) / c.length + "%",
                        width: (100 * v.len) / c.length + "%",
                        transform: "translateY(" + (note.n - v.n) * 100 + "%)",
                      }}
                      aria-pressed={selected === v.id}
                      title="Drag to move, drag right edge to resize, double-click to delete"
                      onDoubleClick={() => remove(v.id)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        remove(v.id);
                      }}
                      onKeyDown={(e) => {
                        if (["Delete", "Backspace"].includes(e.key)) {
                          e.preventDefault();
                          remove(v.id);
                        }
                      }}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        const r = e.currentTarget.getBoundingClientRect();
                        select(v.id);
                        e.currentTarget.setPointerCapture(e.pointerId);
                        drag.current = {
                          x: e.clientX,
                          y: e.clientY,
                          note,
                          px: e.currentTarget.parentElement!.clientWidth / c.length,
                          py: e.currentTarget.parentElement!.offsetHeight,
                          resize: r.right - e.clientX < Math.min(6, r.width * 0.36),
                        };
                      }}
                      onPointerMove={(e) => {
                        const d = drag.current;
                        if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
                        const dt = Math.round(((e.clientX - d.x) * 16) / d.px) / 16;
                        show({
                          ...d.note,
                          ...(d.resize
                            ? { len: clamp(d.note.len + dt, 1 / 16, c.length - d.note.t) }
                            : {
                                t: clamp(d.note.t + dt, 0, c.length - d.note.len),
                                n: clamp(
                                  d.note.n - Math.round((e.clientY - d.y) / d.py),
                                  low,
                                  high,
                                ),
                              }),
                        });
                      }}
                      onPointerUp={commit}
                      onPointerCancel={() => {
                        show(undefined);
                        drag.current = undefined;
                      }}
                    />
                  );
                })}
            </div>
          </div>
        ))}
        <small>Velocity</small>
        <div className="au-velocity">
          {notes.map((v, i) => (
            <input
              key={v.id}
              type="range"
              aria-label={"Velocity " + (i + 1)}
              min={1}
              max={127}
              value={v.velocity ?? 100}
              style={{
                left: (100 * v.t) / c.length + "%",
                background:
                  "linear-gradient(to top, var(--au-color) " +
                  (100 * (v.velocity ?? 100)) / 127 +
                  "%, transparent 0)",
              }}
              onChange={(e) =>
                m.edit({
                  notes: notes.map((note) =>
                    note.id === v.id
                      ? Object.assign({}, note, { velocity: +e.target.value })
                      : note,
                  ),
                })
              }
            />
          ))}
        </div>
      </div>
    </div>
  );
}
function MusicDetails({ m }: { m: DeskModel }) {
  const { row: t, current: c } = m;
  const changePitch = (delta: number) => {
    if (c) m.edit({ notes: c.notes.map((n) => ({ ...n, n: clamp(n.n + delta, 12, 100) })) });
  };
  function quantize() {
    if (c) {
      m.edit({
        notes: c.notes.map((n) => ({
          ...n,
          t: Math.round(n.t * 16) / 16,
          len: Math.max(1, Math.round(n.len * 16)) / 16,
        })),
      });
      notify("Quantized to sixteenths");
    }
  }
  return (
    <div className="au-synth ws-scroll" style={color(t.color)}>
      <section>
        <b>
          <i />
          {t.name}
        </b>
        <select
          className="ws-input"
          aria-label="Instrument"
          value={t.instrument}
          onChange={(e) => m.patch(t, { instrument: e.target.value })}
        >
          {instruments
            .filter(
              (i) =>
                i === t.instrument || !["Studio drum kit", "Triangle", "Soft sine"].includes(i),
            )
            .map((i) => (
              <option key={i}>{i}</option>
            ))}
        </select>
        <Slider
          name="Volume"
          label={
            <span>
              Volume<b>{db(t.level)}</b>
            </span>
          }
          value={t.level}
          min={-36}
          max={6}
          step={0.5}
          change={(level) => m.patch(t, { level })}
        />
        <Slider
          name="Pan"
          label={
            <span>
              Pan<b>{position(t.pan)}</b>
            </span>
          }
          value={t.pan}
          min={-100}
          change={(pan) => m.patch(t, { pan })}
        />
        <Slider
          name="Tone"
          label={
            <span>
              Tone<b>{t.tone === 100 ? "Open" : t.tone + "%"}</b>
            </span>
          }
          value={t.tone}
          change={(tone) => m.patch(t, { tone })}
        />
        <Slider
          name="Reverb"
          label={
            <span>
              Reverb<b>{t.reverb}%</b>
            </span>
          }
          value={t.reverb}
          change={(reverb) => m.patch(t, { reverb })}
        />
      </section>
      {c && (
        <section>
          <div className="au-actions">
            <b>{c.title}</b>
            <span className="ws-spacer" />
            <Tool icon={Copy} label="Duplicate clip" onClick={() => m.command("Duplicate clip")} />
            <Tool icon={Trash2} label="Delete clip" onClick={() => m.command("Delete clip")} />
          </div>
          <small>
            {c.length} bars · {c.notes.length} notes
          </small>
          <div className="au-actions">
            Transpose
            <span className="ws-spacer" />
            <Tool icon={Minus} label="Down a semitone" onClick={() => changePitch(-1)} />
            <Tool icon={Plus} label="Up a semitone" onClick={() => changePitch(1)} />
          </div>
          <Button onClick={quantize}>Quantize to sixteenths</Button>
        </section>
      )}
    </div>
  );
}
function Mixer({ m }: { m: DeskModel }) {
  return (
    <div className="au-mixer ws-split">
      {[...m.s.tracks, track("master", "Master", "#777", m.s.level)].map((t) => {
        const master = t.id === "master";
        return (
          <div key={t.id} className="au-strip ws-column" style={color(t.color)}>
            <b>
              {!master && <i />}
              {t.name}
            </b>
            {m.music && !master && (
              <>
                <Slider
                  name={t.name + " pan"}
                  value={t.pan}
                  min={-100}
                  label={
                    <span>
                      Pan<b>{position(t.pan)}</b>
                    </span>
                  }
                  change={(pan) => m.patch(t, { pan })}
                />
                <Slider
                  name={t.name + " reverb"}
                  value={t.reverb}
                  label={
                    <span>
                      Reverb<b>{t.reverb}%</b>
                    </span>
                  }
                  change={(reverb) => m.patch(t, { reverb })}
                />
              </>
            )}
            {!m.music && <small>{db(t.level)}</small>}
            {master && m.music && (
              <small>
                Output
                <br />
                Stereo
              </small>
            )}
            <div className="au-fader">
              <Slider
                name={t.name + (m.music ? " volume" : " gain")}
                value={t.level}
                vertical={m.music}
                min={m.music ? -36 : -60}
                max={m.music ? 6 : 12}
                step={m.music ? 0.5 : 0.1}
                change={(level) => (master ? m.update({ level }) : m.patch(t, { level }))}
              />
              {m.music && (
                <>
                  <progress
                    className="au-vu"
                    value={
                      m.player.playing && !t.mute
                        ? 0.25 + 0.21 * Math.cos(m.player.time * 12 + t.level)
                        : 0
                    }
                    max={1}
                  />
                  <div className="au-scale">
                    {["+6", "0", "-12", "-24", "-36"].map((n) => (
                      <small key={n}>{n}</small>
                    ))}
                  </div>
                </>
              )}
            </div>
            <div className="au-actions">
              {m.music && (
                <>
                  {db(t.level)}
                  <span className="ws-spacer" />
                </>
              )}
              {master ? !m.music && "Stereo output" : <Solo m={m} t={t} wide={!m.music} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}
function Desk({ music }: { music: boolean }) {
  const m = useDesk(music);
  const { history, s, player, unit } = m;
  const beat = player.time / unit;
  const currentPart = clamp(
    bars.findLastIndex((at) => at <= beat),
    0,
    parts.length - 1,
  );
  const exportButton = (
    <Button variant={music ? "outline" : "primary"} onClick={() => m.command("Export mix")}>
      <Download size={15} />
      Export mix
    </Button>
  );
  const toolbar = (
    <div className="ws-toolbar au-menu">
      {Object.entries({
        File: ["Save", "Import audio", "Export mix"],
        Edit: ["Undo", "Redo", "Split at playhead", "Duplicate clip", "Delete clip"],
      }).map(([name, commands]) => (
        <Menu
          key={name}
          trigger={
            <>
              {name}
              <ChevronDown size={14} />
            </>
          }
          items={commands.map((label) => ({
            label:
              label === "Import audio"
                ? "Import audio…"
                : label === "Export mix"
                  ? "Export WAV mix"
                  : label,
            disabled:
              label === "Undo"
                ? !history.undo
                : label === "Redo"
                  ? !history.redo
                  : name === "Edit" && !m.current,
            onClick: () => m.command(label),
          }))}
        />
      ))}
      <span>Multitrack</span>
      <span className="ws-spacer" />
      <span>{s.name}</span>
      <span className="ws-spacer" />
      <Tool label="Undo" icon={Undo2} disabled={!history.undo} onClick={history.undo} />
      <Tool label="Redo" icon={Redo2} disabled={!history.redo} onClick={history.redo} />
    </div>
  );
  return (
    <>
      <Header
        hideHistory={!music}
        icon={AudioLines}
        undo={history.undo}
        redo={history.redo}
        actions={exportButton}
      />
      <div className={"au-app ws-column " + (music ? "au-music" : "au-edit")}>
        <input
          hidden
          ref={m.file}
          type="file"
          accept="audio/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void m.load(f);
            e.target.value = "";
          }}
        />
        {!music && toolbar}
        <div className="ws-split">
          {!music && m.files && <Files m={m} />}
          <div className="au-center ws-column">
            {!music && (
              <div className="ws-toolbar au-session">
                <Tool
                  label="Toggle files"
                  icon={PanelLeft}
                  active={m.files}
                  onClick={() => {
                    m.openFiles(!m.files);
                    if (innerWidth < 960) m.openRight(false);
                  }}
                />
                <AudioLines size={15} />
                <b>{s.name}</b>
                <span className="ws-spacer" />
                <small>{s.tempo} BPM · Stereo</small>
                <Tool
                  icon={PanelRight}
                  label="Toggle inspector"
                  active={m.right}
                  onClick={() => {
                    m.openRight(!m.right);
                    if (innerWidth < 960) m.openFiles(false);
                  }}
                />
              </div>
            )}
            <Arrangement m={m} />
            <div className="ws-toolbar au-transport">
              <Transport player={player} stop={!music} />
              {music ? (
                <>
                  <Tool
                    label="Loop section"
                    icon={Repeat}
                    active={m.loop >= 0}
                    onClick={() => m.toggleLoop(m.loop >= 0 ? -1 : currentPart)}
                  />
                  <code>
                    {Math.floor(beat) + 1}.{Math.floor((beat % 1) * 4) + 1}.
                    {(Math.floor(beat * 16) % 4) + 1}
                  </code>
                </>
              ) : null}
              <code>{clock(player.time, music ? 1 : 3)}</code>
              {music ? (
                <>
                  <span className="ws-divider" />
                  <label>
                    Tempo
                    <Numeric
                      name="Tempo in beats per minute"
                      min={50}
                      max={180}
                      value={s.tempo}
                      change={(tempo) => m.update({ tempo })}
                    />
                  </label>
                  Swing
                  <Slider
                    name="Swing"
                    value={s.swing}
                    min={50}
                    max={78}
                    change={(swing) => m.update({ swing })}
                  />
                  {s.swing}%
                  <select
                    aria-label="Key"
                    className="ws-input"
                    value={s.key}
                    onChange={(e) => m.update({ key: e.target.value })}
                  >
                    {keys
                      .filter((k) => k.endsWith("minor") || k === s.key)
                      .map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                  </select>
                  <span className="ws-spacer" />
                  <Button variant="ghost" aria-pressed={!m.mixer} onClick={() => m.mix(false)}>
                    <Piano size={15} />
                    Notes
                  </Button>
                  <Button variant="ghost" aria-pressed={m.mixer} onClick={() => m.mix(true)}>
                    <SlidersVertical size={15} />
                    Mixer
                  </Button>{" "}
                  Master{" "}
                  <progress
                    value={player.playing ? 0.43 + 0.19 * Math.sin(player.time * 21) : 0}
                    max={1}
                  />
                </>
              ) : (
                <>
                  <span className="ws-spacer" />
                  <Tool
                    label="Snap to beat"
                    icon={Magnet}
                    active={m.snap}
                    onClick={() => m.setSnap(!m.snap)}
                  />
                  {s.tempo} BPM
                  <Tool
                    label="Zoom out timeline"
                    icon={Minus}
                    disabled={m.zoom <= 20}
                    onClick={() => m.scale(m.zoom - 10)}
                  />
                  {m.zoom}%
                  <Tool
                    label="Zoom in timeline"
                    icon={Plus}
                    disabled={m.zoom >= 240}
                    onClick={() => m.scale(m.zoom + 10)}
                  />
                </>
              )}
            </div>
            {music ? (
              <div className="ws-split au-studio-bottom">
                <MusicDetails m={m} />
                {m.mixer ? <Mixer m={m} /> : <PianoView m={m} />}
              </div>
            ) : (
              <>
                <div className="ws-toolbar au-mixer-header">
                  <button type="button" onClick={() => m.mix(!m.mixer)} aria-expanded={m.mixer}>
                    Mixer
                  </button>
                  <span className="ws-spacer" />
                  <small>{s.tracks.length} tracks · 48 kHz output</small>
                </div>
                {m.mixer && <Mixer m={m} />}
              </>
            )}
          </div>
          {!music && m.right && <Inspector m={m} />}
        </div>
        {!music && (
          <div className="ws-status">
            <Headphones size={13} />
            Stereo output
            <span className="ws-spacer" />
            {s.tracks.length} tracks · {s.clips.length} clips · {clock(m.project.duration, 3)}
          </div>
        )}
      </div>
      {m.dialog && <ExportAudio project={m.project} title={s.name} close={() => m.show("")} />}
    </>
  );
}
