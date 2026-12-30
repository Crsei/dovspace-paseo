import { useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  Download,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Trash2,
} from "lucide-react";
import { Button, Header, Menu, Tool, download, notify, useHistory } from "../ui";
import { ExportAudio, Numeric, Slider, Switch, Tabs, Wave } from "./audio-common";
import {
  clock,
  clamp,
  gain,
  stereo,
  testSignal,
  useLibrary,
  usePlayer,
  type Library,
  type Project,
  type Source,
} from "./audio-engine";

const presets: Record<string, number> = {
  "Streaming, -14 LUFS": -14,
  "Apple Music, -16 LUFS": -16,
  "Loud master, -10 LUFS": -10,
  "EBU broadcast, -23 LUFS": -23,
  "Film and TV, -27 LUFS": -27,
};
const defaults = {
  drive: 7.7,
  ceiling: -1,
  release: 120,
  threshold: -22,
  ratio: 2,
  attack: 18,
  decay: 180,
  width: 105,
  low: 110,
  tone: true,
  stereo: true,
  dynamics: true,
  limiter: true,
};
type Settings = typeof defaults;
type Song = Source & Settings & { bands: { hz: number; level: number; q: number }[]; mix: number };
function song(source: Source, i: number): Song {
  return {
    ...defaults,
    ...source,
    mix: [-18.5, -19, -18, -20.5, -17][i] || -18,
    bands: [90, 320, 1250, 4400, 12000].map((hz, k) => ({ hz, level: k === 1 ? -1.5 : 0, q: 1 })),
  };
}
const album = {
  reference: null as Source | null,
  title: "Workspaces launch sessions",
  songs: ["Inspired", "Wallpaper", "Neon Laser Horizon", "Investigations", "Bossa Antigua"].map(
    (name, i) => song({ name, id: "demo" + i, duration: [44, 39, 49, 41, 52][i] }, i),
  ),
  preset: Object.keys(presets)[0],
};
const loud = (s: Song) => s.mix + (s.limiter ? s.drive - 3.2 : 0);

function sound(
  s: Song,
  library: Library,
  mode: string,
  match: boolean,
  referenceTrack?: Source | null,
): Project {
  const file = mode === "Reference" ? referenceTrack && library[referenceTrack.id] : library[s.id];
  const seed = s.id.startsWith("demo") ? Number(s.id.slice(-1)) : 0;
  function render(offset: number, size: number, rate: number) {
    const pair = stereo(size);
    const master = mode === "Master";
    const reference = mode === "Reference";
    const amp = gain(
      (master && s.limiter ? s.drive : 0) + (match && !master ? loud(s) - s.mix : 0),
    );
    const ceiling = master && s.limiter ? gain(s.ceiling) : 1;
    const dynamics = master && s.dynamics;
    const threshold = gain(s.threshold);
    const width = master && s.stereo ? s.width / 100 : 1;
    const filters = s.bands.map((b) => ({
      a: 1 - Math.exp((-2 * Math.PI * b.hz) / rate),
      g: (gain(b.level) - 1) * b.q,
      lo: 0,
      r: 0,
    }));
    const alpha = 1 - Math.exp((-2 * Math.PI * s.low) / rate);
    let bass = 0,
      envelope = 0,
      limit = 1;
    for (let i = 0; i < size; i++) {
      const t = offset + i / rate;
      const sample = reference ? 2 : seed;
      const j = Math.floor(t * (file?.rate ?? 0));
      const fade = clamp(Math.min(t * 8, (s.duration - t) / 2), 0, 1);
      let l = file
        ? file.samples[0][j] || 0
        : fade * 0.83 * (testSignal(sample, t) + testSignal(4, t) * 0.5);
      let r = file ? file.samples[1][j] || 0 : l * 0.8 + fade * 0.19 * testSignal(sample + 1, t);
      if (master && s.tone)
        for (const f of filters) {
          f.lo += f.a * (l - f.lo);
          f.r += f.a * (r - f.r);
          l += f.lo * f.g;
          r += f.r * f.g;
        }
      const mid = (l + r) / 2,
        side = (l - r) / 2;
      bass += alpha * (side - bass);
      const wide = (side - (master && s.stereo ? bass : 0)) * width;
      const peak = Math.max(Math.abs(l), Math.abs(r));
      envelope +=
        (peak - envelope) / Math.max(1, ((peak > envelope ? s.attack : s.decay) * rate) / 1000);
      const attenuation =
        dynamics && envelope > threshold ? (threshold / envelope) ** (1 - 1 / s.ratio) : 1;
      const desired = Math.min(1, ceiling / (0.000001 + peak * amp * attenuation));
      limit = desired < limit ? desired : limit + (1 - limit) / ((s.release * rate) / 1000);
      const volume = amp * attenuation * limit;
      pair[0][i] = clamp((mid + wide) * volume, -ceiling, ceiling);
      pair[1][i] = clamp((mid - wide) * volume, -ceiling, ceiling);
    }
    return pair;
  }
  return { render, duration: s.duration };
}
function combine(list: Project[]): Project {
  return {
    duration: list.reduce((n, s) => s.duration + n, 0),
    render(offset, length, rate) {
      let start = 0;
      const audio = stereo(length);
      for (const part of list) {
        const pos = Math.round((start - offset) * rate);
        const begin = Math.max(pos, 0);
        const n = Math.min(length, pos + Math.round(part.duration * rate)) - begin;
        if (n > 0) {
          const data = part.render((begin - pos) / rate, n, rate);
          audio[0].set(data[0], begin);
          audio[1].set(data[1], begin);
        }
        start += part.duration;
      }
      return audio;
    },
  };
}
const specs = {
  threshold: ["Threshold", -48, 0, "dB", 1],
  ratio: ["Ratio", 1, 8, "", 0.1],
  attack: ["Attack", 1, 100, "ms", 1],
  decay: ["Release", 30, 800, "ms", 10],
  width: ["Width", 0, 150, "%", 1],
  low: ["Mono low", 0, 300, "Hz", 5],
  drive: ["Drive", -12, 24, "dB", 0.1],
  ceiling: ["Ceiling", -6, 0, "dB", 0.1],
  release: ["Release", 20, 600, "ms", 10],
} as const;
const bandNames = ["Low", "Low mid", "Mid", "High mid", "High"];
const clean = (v: string) => v.replace(/[\r\n"\t]/g, " ");
function timestamp(t: number) {
  const frames = Math.round(t * 75);
  return [Math.floor(frames / 4500), Math.floor(frames / 75) % 60, frames % 75]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
function exportSheet(s: typeof album, title: string, pq = false) {
  const rows = pq
    ? ["Track\tTitle\tStart\tDuration\tLUFS"]
    : ['TITLE "' + clean(s.title) + '"', 'FILE "' + clean(title) + '.wav" WAVE'];
  let t = 0;
  for (const [i, track] of s.songs.entries()) {
    const num = String(i + 1).padStart(2, "0");
    if (pq)
      rows.push(
        [
          num,
          clean(track.name),
          timestamp(t),
          timestamp(track.duration),
          loud(track).toFixed(1),
        ].join("\t"),
      );
    else
      rows.push(
        "  TRACK " + num + " AUDIO",
        '    TITLE "' + clean(track.name) + '"',
        "    INDEX 01 " + timestamp(t),
      );
    t += track.duration;
  }
  download(title + (pq ? "-PQ.tsv" : ".cue"), rows.join("\r\n") + "\r\n");
}
export default function Mastering() {
  const { state: s, set, save, reset, undo, redo } = useHistory(album);
  const [id, choose] = useState("demo0");
  const [view, change] = useState("Master");
  const [mode, listen] = useState("Master");
  const [match, matchLevel] = useState(true);
  const [selected, band] = useState(1);
  const [percent, blend] = useState(70);
  const [output, exporting] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const reference = useRef<HTMLInputElement>(null);
  const dragging = useRef("");
  const { files, load } = useLibrary([...s.songs.map((t) => t.id), s.reference?.id ?? ""]);
  const i = Math.max(
    0,
    s.songs.findIndex((t) => t.id === id),
  );
  const t = s.songs[i];
  const current = t.bands[selected];
  const project = useMemo(
    () => sound(t, files, mode, match, s.reference),
    [t, files, mode, match, s.reference],
  );
  const player = usePlayer(project, undefined, 12);
  const reading = loud(t);
  const target = presets[s.preset] ?? -14;
  const levels = [t.mix, reading, -14];
  const labels = ["Mix", "Master", "Reference"];
  const pos = (player.time / t.duration) * 100;
  function switchTo(item: Song) {
    player.stop();
    choose(item.id);
  }
  function update(changes: Partial<Song>) {
    const songs = s.songs.slice();
    songs[i] = { ...t, ...changes };
    set({ ...s, songs });
  }
  function adjust(changes: Partial<typeof current>) {
    const bands = t.bands.slice();
    bands[selected] = { ...current, ...changes };
    update({ bands });
  }
  function move(a: string, b: string) {
    const songs = s.songs.slice();
    const to = songs.findIndex((d) => d.id === b);
    const from = songs.findIndex((d) => d.id === a);
    if (from < 0 || to < 0) return;
    songs.splice(to, 0, songs.splice(from, 1)[0]);
    set({ ...s, songs });
  }
  function switcher(name: "tone" | "dynamics" | "stereo" | "limiter") {
    const label = name[0].toUpperCase() + name.slice(1);
    return (
      <b>
        <Switch
          name={label + (t[name] ? " on" : " off")}
          on={t[name]}
          change={() => update({ [name]: !t[name] })}
        />
        {name === "limiter" ? "Loudness" : label}
      </b>
    );
  }
  function slider(key: keyof typeof specs) {
    const [label, min, max, unit, step] = specs[key];
    return (
      <div className="au-adjust" key={key}>
        {label}
        <Slider
          name={label}
          min={min}
          max={max}
          step={step}
          value={t[key]}
          change={(v) => update({ [key]: v })}
        />
        <span>
          <Numeric
            className="au-inline-number"
            name={label + " value"}
            min={min}
            max={max}
            step={step}
            value={t[key]}
            change={(v) => update({ [key]: v })}
          />{" "}
          <small>{unit}</small>
        </span>
      </div>
    );
  }
  function startExport(name: string) {
    player.pause();
    exporting(name);
  }
  function copyChain() {
    const settings = Object.fromEntries(
      Object.keys(defaults).map((key) => [key, t[key as keyof Settings]]),
    );
    set({
      ...s,
      songs: s.songs.map((trackItem) => ({
        ...trackItem,
        ...settings,
        bands: t.bands.map((b) => ({ ...b })),
      })),
    });
    notify("Copied the mastering chain to every track");
  }
  const menu = (
    <>
      <Menu
        trigger="File"
        items={[
          { label: "Add tracks", onClick: () => upload.current?.click() },
          { label: "Choose a reference", onClick: () => reference.current?.click() },
          { label: "Export album with cue sheet", onClick: () => startExport("Export album") },
          ...[24, 16].map((bits) => ({
            label: "Export track as " + bits + "-bit WAV",
            onClick: () => startExport("Export track as " + bits + "-bit WAV"),
          })),
          { label: "Export cue sheet", onClick: () => exportSheet(s, s.title) },
          { label: "Export PQ sheet", onClick: () => exportSheet(s, s.title, true) },
          { label: "Save", onClick: save },
        ]}
      />
      <Menu
        trigger="Edit"
        items={[
          { label: "Undo", disabled: !undo, onClick: () => undo?.() },
          { label: "Redo", disabled: !redo, onClick: () => redo?.() },
          { label: "Copy this chain to every track", onClick: copyChain },
          {
            label: "Restore example",
            onClick: () => {
              player.stop();
              reset();
            },
          },
        ]}
      />
      <Menu
        trigger="Play"
        items={[
          { label: "Play or pause", onClick: player.toggle },
          ...labels.map((label) => ({
            label: "Hear the " + label.toLowerCase(),
            onClick: () => listen(label),
            checked: mode === label,
          })),
          { label: "Return to start", onClick: player.stop },
        ]}
      />
    </>
  );
  async function importTrack(selection: File[], asReference = false) {
    try {
      if (asReference) {
        const ref = await load(selection[0]);
        set((old) => ({ ...old, reference: ref }));
        listen("Reference");
        return;
      }
      const added: Song[] = [];
      for (const file of selection) added.push(song(await load(file), 5));
      set((old) => ({ ...old, songs: [...old.songs, ...added] }));
      switchTo(added[0]);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not import this track");
    }
  }
  const albumTitle = (
    <input
      aria-label="Album title"
      value={s.title}
      onChange={(e) => set({ ...s, title: e.target.value })}
    />
  );
  return (
    <>
      <Header
        icon={AudioLines}
        subtitle={menu}
        undo={undo}
        redo={redo}
        actions={
          <Button variant="primary" onClick={() => startExport("Export album")}>
            <Download size={15} />
            Export album
          </Button>
        }
      />
      <div className="au-app au-master ws-column">
        <input
          type="file"
          hidden
          ref={reference}
          accept="audio/*"
          onChange={(e) => {
            if (e.target.files?.length) void importTrack([...e.target.files], true);
            e.target.value = "";
          }}
        />
        <input
          type="file"
          hidden
          ref={upload}
          multiple
          accept="audio/*"
          onChange={(e) => {
            if (e.target.files?.length) void importTrack([...e.target.files]);
            e.target.value = "";
          }}
        />
        <div className="ws-toolbar au-master-head">
          <Tabs items={["Master", "Release"]} active={view} set={change} />
          {albumTitle}
          <span className="ws-spacer" />
          <select
            className="ws-input"
            aria-label="Destination"
            value={s.preset}
            onChange={(e) => set({ ...s, preset: e.target.value })}
          >
            {Object.keys(presets).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
        <div className="au-album">
          {s.songs.map((item, index) => (
            <button
              key={item.id}
              type="button"
              draggable
              aria-label={index + 1 + ". " + item.name}
              onDragStart={() => (dragging.current = item.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => move(dragging.current, item.id)}
              onClick={() => switchTo(item)}
              aria-pressed={item === t}
            >
              <span>
                {index + 1}
                <b>{item.name}</b>
                {loud(item).toFixed(1)}
              </span>
              <Wave seed={index} file={files[item.id]} detail={360} />
              {item === t && <i style={{ left: pos + "%" }} />}
            </button>
          ))}
          <Tool icon={Plus} label="Add tracks" onClick={() => upload.current?.click()} />
        </div>
        <div className="ws-toolbar au-master-bar">
          <Tool
            icon={SkipBack}
            label="Previous track"
            disabled={!i}
            onClick={() => switchTo(s.songs[i - 1])}
          />
          <Tool
            className="au-play"
            icon={player.playing ? Pause : Play}
            label={player.playing ? "Pause" : "Play"}
            onClick={player.toggle}
          />
          <Tool
            icon={SkipForward}
            label="Next track"
            disabled={i === s.songs.length - 1}
            onClick={() => switchTo(s.songs[i + 1])}
          />
          <code>{clock(player.time, 2)}</code>
          <small>of {clock(t.duration)}</small>
          <span className="ws-spacer" />
          <Switch name="Level match" on={match} change={() => matchLevel(!match)} />
          Level match
          <div className="au-tabs">
            {labels.map((label, k) => (
              <button
                type="button"
                key={label}
                aria-label={label}
                title={label === "Reference" ? s.reference?.name : undefined}
                aria-pressed={mode === label}
                onClick={() => listen(label)}
              >
                {label} <small>{levels[k].toFixed(1)}</small>
              </button>
            ))}
          </div>
        </div>
        {view === "Release" ? (
          <div className="au-release ws-scroll">
            <h2>Release</h2>
            <p>
              {s.title} · {s.songs.length} tracks · {s.preset}
            </p>
            {s.songs.map((item, index) => (
              <div key={item.id}>
                {index + 1}.{" "}
                <button
                  type="button"
                  onClick={() => {
                    switchTo(item);
                    change("Master");
                  }}
                >
                  {item.name}
                </button>
                <span className="ws-spacer" />
                {clock(item.duration)} · {loud(item).toFixed(1)} LUFS
                <Tool
                  label="Move earlier"
                  icon={SkipBack}
                  disabled={!index}
                  onClick={() => move(item.id, s.songs[index - 1].id)}
                />
                <Tool
                  label="Remove track"
                  icon={Trash2}
                  disabled={s.songs.length === 1}
                  onClick={() => {
                    player.stop();
                    set({ ...s, songs: s.songs.filter((d) => item !== d) });
                  }}
                />
              </div>
            ))}
            <label>
              Track name{" "}
              <input
                className="ws-input"
                value={t.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>{" "}
            <Button onClick={() => startExport("Export track")}>Export track</Button>
          </div>
        ) : (
          <div className="au-master-body ws-scroll">
            <div className="ws-column au-main">
              <div className="au-compare">
                {["Mix", "Master"].map((label, k) => (
                  <div className="au-measure" key={label}>
                    <button type="button" onClick={() => listen(label)}>
                      {label}
                      <small>{levels[k].toFixed(1)} LUFS</small>
                    </button>
                    <div style={{ color: mode === label ? "#2879de" : "var(--muted)" }}>
                      <Wave
                        detail={1150}
                        seed={i + 5}
                        file={files[t.id]}
                        factor={0.62 * gain(levels[k] - t.mix)}
                      />
                    </div>
                  </div>
                ))}
                <div className="au-measure au-summary">
                  <span>Loudness</span>
                  <svg viewBox="0 0 600 40" preserveAspectRatio="none">
                    <path
                      d="M0 28Q2 0 14 9T85 8T205 9T528 9T600 12"
                      stroke="#2675eb"
                      strokeWidth="2"
                      fill="none"
                      transform={"translate(0 " + clamp(-14 - reading, -6, 12) + ")"}
                    />
                    <path
                      d="M0 38Q3 13 18 17T210 17T575 17L600 20"
                      stroke="currentColor"
                      fill="none"
                    />
                  </svg>
                </div>
                <div className="au-measure au-mini">
                  <span>Limiter</span>
                  <button type="button" aria-label="Jump to 0:34" onClick={() => player.seek(34)}>
                    {t.limiter && <i />}
                  </button>
                </div>
                <div className="au-measure au-mini">
                  <span>Time</span>
                  <div>
                    {Array.from({ length: 5 }, (_, n) => n * 10).map((n) => (
                      <small key={n}>{clock(n).slice(1)}</small>
                    ))}
                  </div>
                </div>
                <div className="au-cursor">
                  <i style={{ left: pos + "%" }} />
                  <input
                    type="range"
                    aria-label="Seek track"
                    min={0}
                    max={t.duration}
                    value={player.time}
                    step=".01"
                    onChange={(e) => player.seek(+e.target.value)}
                  />
                </div>
              </div>
              <div className="au-process">
                <section>
                  {switcher("tone")}
                  <div className="au-eq">
                    <svg viewBox="0 0 460 200" preserveAspectRatio="none">
                      <path
                        d="M0 165C40 140 55 20 80 24S130 148 179 74S260 54 278 92S329 23 371 135S413 160 460 192V200H0"
                        fill="#14a894"
                        opacity=".12"
                      />
                      <path
                        d="M0 165C40 140 55 20 80 24S130 148 179 74S260 54 278 92S329 23 371 135S413 160 460 192"
                        fill="none"
                        stroke="#277bf0"
                        strokeWidth="2"
                      />
                      <polyline
                        points={
                          "0,100 " +
                          t.bands
                            .map((b) => xpos(b.hz) * 4.6 + "," + (100 - b.level * 5))
                            .join(" ") +
                          " 460,100"
                        }
                        stroke="currentColor"
                        strokeWidth="1.7"
                        fill="none"
                      />
                    </svg>
                    {t.bands.map((b, index) => (
                      <button
                        key={keyOf(index)}
                        type="button"
                        aria-label={bandNames[index] + " band"}
                        aria-pressed={index === selected}
                        style={{ left: xpos(b.hz) + "%", top: 50 - b.level * 2.5 + "%" }}
                        onClick={() => band(index)}
                        onPointerDown={(e) => {
                          band(index);
                          e.currentTarget.setPointerCapture(e.pointerId);
                        }}
                        onPointerMove={(e) => {
                          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                          const r = e.currentTarget.parentElement!.getBoundingClientRect();
                          adjust({
                            hz: clamp(
                              Math.round(20 * 1000 ** ((e.clientX - r.left) / r.width)),
                              30,
                              16000,
                            ),
                            level: clamp(
                              Math.round((0.5 - (e.clientY - r.top) / r.height) * 400) / 10,
                              -12,
                              12,
                            ),
                          });
                        }}
                        onDoubleClick={() => adjust({ level: 0 })}
                      />
                    ))}
                  </div>
                  <div className="au-actions">
                    <b>{bandNames[selected]}</b>
                    {(["level", "hz", "q"] as const).map((field, index) => (
                      <label key={field}>
                        {["Gain", "Hz", "Q"][index]}{" "}
                        <Numeric
                          name={bandNames[selected] + " " + ["Gain", "Hz", "Q"][index]}
                          step={index === 1 ? 1 : 0.1}
                          min={[-12, 30, 0.3][index]}
                          max={[12, 16000, 4][index]}
                          value={current[field]}
                          change={(v) => adjust({ [field]: v })}
                        />
                      </label>
                    ))}
                    <Slider name="How far to match the reference" value={percent} change={blend} />
                    <Button
                      onClick={() =>
                        adjust({
                          level: Number(
                            (current.level * (1 - percent / 100) + (3 * percent) / 100).toFixed(1),
                          ),
                        })
                      }
                    >
                      Match {percent}%
                    </Button>
                  </div>
                </section>
                <section>
                  {switcher("dynamics")}
                  <svg viewBox="0 0 168 110" className="au-curve">
                    <path d="M0 110L90 46L168 12" stroke="#2563eb" fill="none" strokeWidth="2" />
                    <circle cx={t.threshold + 152} cy={20 + t.ratio} r="4" fill="currentColor" />
                  </svg>
                  {slider("threshold")}
                  {slider("ratio")}
                  {slider("attack")}
                  {slider("decay")}
                </section>
                <section>
                  {switcher("stereo")}
                  <svg viewBox="-90 -90 180 180" className="au-phase">
                    <path
                      d="M-80 0L0 -80L80 0L0 80Z M0 -80V80 M-80 0H80"
                      stroke="var(--border)"
                      fill="none"
                    />
                    <polyline
                      points={phase(t.width, player.time)}
                      stroke="currentColor"
                      strokeWidth=".55"
                      opacity=".54"
                      fill="none"
                    />
                  </svg>
                  {slider("width")}
                  {slider("low")}
                </section>
              </div>
            </div>
            <aside className="au-levels ws-scroll">
              <section>
                {switcher("limiter")}
                <h2>
                  {reading.toFixed(1)} <small>LUFS</small>{" "}
                  <small>{Math.abs(reading - target) < 0.1 ? "On target" : "Off target"}</small>
                </h2>
                <meter min={-30} max={-6} value={reading} />
                <div className="au-measurements">
                  {["True peak", "Crest", "Range", "Limiter"].map((label, n) => (
                    <div key={label}>
                      <small>{label}</small>
                      {
                        [
                          (t.ceiling - 0.3).toFixed(1) + " dB",
                          (t.ceiling - reading - 0.3).toFixed(1) + " dB",
                          "0.7 LU",
                          Math.max(0, t.drive - 7.2).toFixed(1) + " dB",
                        ][n]
                      }
                    </div>
                  ))}
                </div>
                {["L", "R", "GR"].map((l, n) => (
                  <div className="au-actions" key={l}>
                    <small>{l}</small>
                    <progress
                      max="100"
                      value={n === 2 ? 3 : 87 + 9 * Math.sin(player.time * (9 + n))}
                    />
                  </div>
                ))}
                <div className="au-measurements" title="Estimated loudness · locally rendered">
                  <div>
                    <small>Momentary</small>
                    {(reading + 0.25 * Math.sin(player.time)).toFixed(1)}
                  </div>
                  <div>
                    <small>Short-term</small>
                    {(reading + 0.5 * Math.cos(player.time / 2)).toFixed(1)}
                  </div>
                </div>
              </section>
              <section>
                {slider("drive")}
                {slider("ceiling")}
                {slider("release")}
                <Button
                  disabled={Math.abs(reading - target) < 0.01}
                  onClick={() =>
                    update({ drive: clamp(target - t.mix + 3.2, -12, 24), limiter: true })
                  }
                >
                  Reach {target.toFixed(1)} LUFS
                </Button>
              </section>
              <section>
                Where it plays
                {["Spotify", "YouTube", "Apple Music", "Tidal"].map((service, n) => (
                  <div className="au-actions" key={service}>
                    <small>{service}</small>
                    <span className="ws-spacer" />
                    {reading > [-14, -14, -16, -14][n]
                      ? ([-14, -14, -16, -14][n] - reading).toFixed(1) + " dB"
                      : "Plays as is"}
                  </div>
                ))}
                <p>
                  <Check size={13} /> Current track · {t.name}
                </p>
              </section>
            </aside>
          </div>
        )}
      </div>
      {output && (
        <ExportAudio
          heading={output}
          bits={output.includes("24-bit") ? 24 : 16}
          onExport={output === "Export album" ? (name) => exportSheet(s, name) : undefined}
          project={
            output === "Export album"
              ? combine(s.songs.map((item) => sound(item, files, "Master", false)))
              : sound(t, files, "Master", false)
          }
          title={output === "Export album" ? s.title : t.name}
          close={() => exporting("")}
        />
      )}
    </>
  );
}
function keyOf(index: number) {
  return "band" + index;
}
function xpos(hz: number) {
  return (100 * Math.log(hz / 20)) / Math.log(1000);
}
function phase(width: number, t: number) {
  return Array.from(
    { length: 260 },
    (_, i) =>
      Math.sin(70 * i + t * 10) * Math.cos(i * 0.23) * 0.15 * width +
      "," +
      Math.sin(i * 2.7) * Math.cos(i * 3.7) * 44,
  ).join(" ");
}
