// The built-in examples are synthesized test signals. User files stay local.
import { useEffect, useRef, useState } from "react";
import { download, notify } from "../ui";

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const db = (v: number) => v.toFixed(1) + " dB";
export function clock(seconds: number, places = 0) {
  const ticks = Math.floor(seconds * 10 ** places + 0.0001);
  return (
    [
      String(Math.floor(seconds / 60)).padStart(2, "0"),
      String(Math.floor(seconds % 60)).padStart(2, "0"),
    ].join(":") + (places ? "." + String(ticks % 10 ** places).padStart(places, "0") : "")
  );
}
export const gain = (v: number) => Math.pow(10, v / 20);
export type Pair = [Float32Array, Float32Array];
export type PCM = { samples: Pair; rate: number };
export type Range = { from: number; to: number };
export type Project = {
  duration: number;
  render: (offset: number, length: number, rate: number) => Pair;
};
export type Library = Record<string, PCM>;
export const stereo = (size: number): Pair => [new Float32Array(size), new Float32Array(size)];

async function fileStore<T>(op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const storeDb = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("ws.audio.imports", 1);
    request.addEventListener("upgradeneeded", () => request.result.createObjectStore("samples"));
    request.addEventListener("error", () => reject(request.error));
    request.addEventListener("success", () => resolve(request.result));
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = storeDb.transaction("samples", "readwrite");
      const request = op(tx.objectStore("samples"));
      tx.addEventListener("complete", () => resolve(request.result));
      tx.addEventListener("abort", () => reject(tx.error));
    });
  } finally {
    storeDb.close();
  }
}
export function useLibrary(ids: string[]) {
  const [files, setFiles] = useState<Library>({});
  const key = JSON.stringify(ids.filter((id) => id.startsWith("local-")));
  useEffect(() => {
    let valid = true;
    const localIds = JSON.parse(key) as string[];
    for (const id of localIds) {
      fileStore<PCM>((store) => store.get(id))
        .then((samples) => {
          if (!samples) {
            notify("Local sample is missing. Reimport it on this device.");
            return;
          }
          if (valid) setFiles((old) => ({ ...old, [id]: samples }));
          return samples;
        })
        .catch(() => notify("Unable to reopen an imported sample"));
    }
    return () => {
      valid = false;
    };
  }, [key]);
  async function load(file: File) {
    if (file.size > 32 * 1024 * 1024) throw Error("Use an audio file smaller than 32 MB");
    const decoder = new OfflineAudioContext(2, 1, 32000);
    const data = await decoder.decodeAudioData(await file.arrayBuffer());
    if (data.duration > 180) throw Error("Use an audio file up to 3 minutes");
    const id = "local-" + crypto.randomUUID();
    const pcm: PCM = {
      samples: [
        data.getChannelData(0),
        data.getChannelData(Math.min(1, data.numberOfChannels - 1)),
      ],
      rate: data.sampleRate,
    };
    await fileStore((store) => store.put(pcm, id));
    setFiles((old) => ({ ...old, [id]: pcm }));
    return { id, duration: data.duration, name: file.name.replace(/\.[^.]+$/, "") };
  }
  return { files, load };
}

export function usePlayer(project: Project, loop?: Range, initial = 0) {
  const [time, setTime] = useState(initial);
  const [playing, play] = useState(false);
  const context = useRef<AudioContext | null>(null);
  const cursor = useRef(initial);
  const active = useRef(project);
  active.current = project;
  function pause() {
    play(false);
    const previous = context.current;
    context.current = null;
    if (previous && previous.state !== "closed") void previous.close();
  }
  function run(start: number) {
    pause();
    try {
      const ac = new AudioContext();
      context.current = ac;
      void ac.resume();
      const limiter = ac.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.ratio.value = 10;
      limiter.connect(ac.destination);
      const end = () => Math.min(loop?.to ?? Infinity, active.current.duration);
      const origin = loop?.from ?? 0;
      const first = start >= end() || start < origin ? origin : start;
      let when = ac.currentTime + 0.045,
        offset = first;
      const beginning = when;
      const schedule = () => {
        if (context.current !== ac) return;
        const now = ac.currentTime;
        const boundary = end();
        const length = Math.max(0.001, boundary - origin);
        const elapsed = Math.max(0, now - beginning) + first;
        if (!loop && elapsed >= boundary) {
          setTime(boundary);
          cursor.current = boundary;
          pause();
          return;
        }
        while (when < now + 0.22) {
          if (offset >= boundary - 0.0001) {
            if (!loop) break;
            offset = origin;
          }
          const seconds = Math.min(0.14, boundary - offset);
          const frames = Math.max(1, Math.floor(seconds * ac.sampleRate));
          const pair = active.current.render(offset, frames, ac.sampleRate);
          const src = ac.createBufferSource();
          src.buffer = ac.createBuffer(2, frames, ac.sampleRate);
          src.buffer.getChannelData(0).set(pair[0]);
          src.buffer.getChannelData(1).set(pair[1]);
          src.connect(limiter);
          src.start(when);
          when += frames / ac.sampleRate;
          offset += frames / ac.sampleRate;
        }
        const stamp = loop ? origin + ((elapsed - origin) % length) : elapsed;
        cursor.current = stamp;
        setTime(stamp);
        setTimeout(schedule, 42);
      };
      play(true);
      schedule();
    } catch {
      pause();
      notify("Audio output is unavailable in this browser");
    }
  }
  function seek(sec: number) {
    const pos = clamp(sec, 0, project.duration);
    cursor.current = pos;
    setTime(pos);
    if (playing) run(pos);
  }
  function stop() {
    pause();
    cursor.current = 0;
    setTime(0);
  }
  function toggle() {
    if (playing) pause();
    else run(cursor.current);
  }
  const commands = useRef({ toggle, stop });
  commands.current = { toggle, stop };
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        (e.target as Element)?.closest?.(
          "input,textarea,[contenteditable=true],button,select,[role=dialog]",
        )
      )
        return;
      if (e.code === "Space") {
        e.preventDefault();
        commands.current.toggle();
      }
      if (e.code === "Home") commands.current.stop();
    }
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      const previous = context.current;
      context.current = null;
      if (previous && previous.state !== "closed") void previous.close();
    };
  }, []);
  return { time: Math.min(time, project.duration), playing, seek, stop, toggle, run, pause };
}
export type Player = ReturnType<typeof usePlayer>;

export async function wav(
  project: Project,
  title: string,
  rate: number,
  progress: (value: number) => void,
  signal: AbortSignal,
  bits: 16 | 24 = 16,
) {
  const count = Math.round(rate * project.duration);
  if (count > rate * 360) throw Error("Limit the export to six minutes");
  const frame = bits / 4;
  const bytes = new ArrayBuffer(44 + count * frame);
  const view = new DataView(bytes);
  function label(index: number, name: string) {
    for (let i = 0; i < name.length; i++) view.setUint8(index + i, name.charCodeAt(i));
  }
  label(0, "RIFF");
  view.setUint32(4, 36 + frame * count, true);
  label(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * frame, true);
  view.setUint16(32, frame, true);
  view.setUint16(34, bits, true);
  label(36, "data");
  view.setUint32(40, count * frame, true);
  const sample = (at: number, value: number) => {
    const scaled = Math.round(clamp(value, -1, 1) * (bits === 16 ? 32767 : 8388607));
    view.setInt16(at, scaled, true);
    if (bits === 24) view.setUint8(at + 2, scaled >> 16);
  };
  const chunk = rate * 2;
  for (let start = 0; start < count; start += chunk) {
    if (signal.aborted) return;
    const n = Math.min(chunk, count - start);
    const [l, r] = project.render(start / rate, n, rate);
    for (let i = 0; i < n; i++) {
      const index = 44 + (i + start) * frame;
      sample(index, l[i]);
      sample(index + frame / 2, r[i]);
    }
    progress(Math.round(((start + n) / count) * 100));
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (!signal.aborted) download(title + ".wav", new Blob([bytes], { type: "audio/wav" }));
}

export interface Source {
  id: string;
  name: string;
  duration: number;
}
export interface Track {
  id: string;
  name: string;
  color: string;
  level: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  tone: number;
  reverb: number;
  instrument: string;
}
export interface Note {
  id: string;
  t: number;
  n: number;
  len: number;
  velocity?: number;
}
export interface Clip {
  id: string;
  track: string;
  title: string;
  source: string;
  start: number;
  offset: number;
  length: number;
  fadeIn: number;
  fadeOut: number;
  level: number;
  notes: Note[];
}
export interface Session {
  name: string;
  tracks: Track[];
  clips: Clip[];
  sources: Source[];
  tempo: number;
  swing: number;
  key: string;
  level: number;
}
export const parts = [
  "Intro",
  "Verse 1",
  "Chorus 1",
  "Verse 2",
  "Chorus 2",
  "Break",
  "Chorus 3",
  "Outro",
];
export const bars = [0, 4, 12, 20, 28, 36, 40, 48, 52];
export const instruments = [
  "Studio drum kit",
  "Bass guitar",
  "Wurlitzer",
  "Electric guitar",
  "Vibraphone",
  "Cello",
  "Upright piano",
  "Triangle",
  "Soft sine",
];
export const keys = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"].flatMap(
  (k) => [k + " minor", k + " major"],
);
export function track(id: string, name: string, color: string, level: number): Track {
  return {
    id,
    name,
    color,
    level,
    pan: 0,
    mute: false,
    solo: false,
    tone: 100,
    reverb: 0,
    instrument: "Soft sine",
  };
}
export function clip(
  row: string,
  title: string,
  start: number,
  length: number,
  source = "",
  notes: Note[] = [],
): Clip {
  return {
    id: crypto.randomUUID(),
    track: row,
    title,
    source,
    start,
    offset: 0,
    length,
    fadeIn: 0,
    fadeOut: 0,
    level: 0,
    notes,
  };
}
export function demo(music: boolean): Session {
  const names = music
    ? ["Drums", "Bass", "Keys", "Guitar", "Lead", "Strings"]
    : ["Narration", "Customer", "Keys", "Bass", "Drums", "Effects"];
  const colors = music
    ? ["#f76ba0", "#91cf1c", "#32b5ef", "#efbb03", "#b576fc", "#22c1ad"]
    : ["#5fc0a0", "#67badf", "#a58ada", "#df9e5d", "#dc74a1", "#84b65c"];
  const levels = music ? [-2.5, 1, -11, -7, -6, -14] : [0, 0, -7, -14, -11, -15];
  const tracks = names.map((name, i) => {
    const row = track("t" + i, name, colors[i], levels[i]);
    if (music) {
      row.instrument = instruments[i];
      row.pan = [0, 0, -12, 34, -28, 22][i];
      row.reverb = [10, 0, 20, 26, 32, 34][i];
    }
    return row;
  });
  const clips: Clip[] = [];
  const sources = music
    ? []
    : [
        "Narration take 3",
        "Customer quote",
        "Keys stem",
        "Bass stem",
        "Drums stem",
        "Keyboard typing",
        "Air whoosh",
        "Mouse click",
      ].map((name, i) => ({
        id: "sample" + i,
        name,
        duration: [35, 6, 46.839, 46.839, 46.839, 4, 1.4, 0.58][i],
      }));
  if (!music) {
    const sequence: [number, string, number, number, number?][] = [
      [0, "Open", 1.2, 1.8],
      [0, "Blank page", 3.3, 4.5],
      [0, "Pieces", 8.3, 3],
      [0, "Blocks", 11.7, 5.55],
      [0, "Pick", 18.06, 2.6],
      [0, "Yours", 21, 2.1],
      [0, "Look", 28.9, 3],
      [0, "Time", 32.6, 4.6],
      [0, "Close", 37.8, 6.1],
      [1, "Friday", 23.35, 2.75],
      [1, "Month", 26.5, 1.9],
      [2, "Keys", 0, 35],
      [2, "Ending", 36.129, 10.71],
      [3, "Bass", 2.581, 32],
      [3, "Ending", 36.129, 10.71],
      [4, "Groove", 7.742, 15.45],
      [4, "Groove back", 28.387, 7.3],
      [4, "Ending", 36.129, 10.71],
      [5, "Typing", 3.45, 3.75, 5],
      [5, "Whoosh", 6.642, 1.38, 6],
      [5, "Click", 18.2, 0.58, 7],
      [5, "Click", 19.28, 0.58, 7],
      [5, "Whoosh", 35.029, 1.36, 6],
    ];
    tracks[5].pan = 12;
    for (const [row, title, start, duration, sound] of sequence) {
      const part = clip("t" + row, title, start, duration, "sample" + (sound ?? row));
      part.fadeIn = 0.02;
      part.fadeOut = 0.05;
      if (title === "Pieces") Object.assign(part, { offset: 7.896, length: 2.944 });
      if (title === "Whoosh")
        Object.assign(part, { length: 1.399, level: 4, fadeIn: 0.01, fadeOut: 0.2 });
      clips.push(part);
    }
  } else {
    // A sparse grid of independent pitched test pulses, editable in the note view.
    for (const [index, row] of tracks.entries()) {
      for (const [part, label] of parts.entries()) {
        if (
          ["1:5", "3:0", "3:5", "3:7", "4:0", "4:1", "5:0", "5:1", "5:3"].includes(
            index + ":" + part,
          )
        )
          continue;
        const length = bars[part + 1] - bars[part];
        const count = length * [12, 4, 8, 3, 4, 1][index] - (part === 2 && index === 4 ? 1 : 0);
        const notes: Note[] = Array.from({ length: count }, (_, k) => {
          const position = Math.floor((k * (length * 16)) / count) / 16;
          const n =
            [36, 38, 50, 57, 62, 45][index] +
            [0, 3, 5, 7, 10][(k * k + index * part + k * 3 + Math.floor(k / 7)) % 5];
          return {
            id: "n" + k,
            t: position,
            velocity: 82 + ((k * 19) % 37),
            n,
            len: [0.035, 0.085, 0.08, 0.12, 0.09, 0.73][index],
          };
        });
        clips.push(clip(row.id, label, bars[part], length, "", notes));
      }
    }
  }
  return {
    name: music ? "Workspaces launch theme" : "Workspaces launch film",
    tracks,
    clips,
    sources,
    tempo: music ? 88 : 93,
    key: "D minor",
    level: music ? 0 : 0.8,
    swing: 56,
  };
}
export function noise(index: number) {
  let n = Math.imul(index, 0x9e3779b1);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) | 0) / 2147483648;
}
const tau = Math.PI * 2;
export function testSignal(index: number, t: number) {
  const pulse = t % 0.325;
  const carrier = tau * t;
  if (index === 4 || index === 5 || index === 7)
    return (
      (noise(Math.floor(16000 * t)) * 0.35 + Math.sin(88 * carrier) * 0.5) *
      Math.exp(-pulse * (index === 4 ? 24 : 74))
    );
  if (index === 6) return noise(Math.floor(13000 * t)) * 0.38 * Math.sin(t * 2.24) ** 2;
  const freq = [190, 212, 220, 73.42][index % 4];
  const envelope = 0.4 + 0.3 * Math.cos(t * 8.5 + index) + 0.2 * Math.sin(t * 11.7);
  return (
    (Math.sin(carrier * freq + Math.sin(t * 7.2)) + 0.42 * Math.sin(carrier * freq * 1.5)) *
    (index < 2 ? envelope : 0.34) *
    0.5
  );
}
export function sessionProject(s: Session, music: boolean, library: Library): Project {
  const factor = music ? 240 / s.tempo : 1;
  const duration = Math.max(music ? 52 : 1, ...s.clips.map((c) => c.start + c.length)) * factor;
  const solo = s.tracks.some((t) => t.solo);
  const pitch =
    Math.floor(
      keys.indexOf(s.key.replace("D♯", "E♭").replace("G♯", "A♭").replace("A♯", "B♭")) / 2,
    ) - 2;
  const voices = s.tracks
    .filter((t) => !t.mute && (!solo || t.solo))
    .map((row) => ({ row, clips: s.clips.filter((c) => c.track === row.id) }));
  function render(offset: number, length: number, rate: number) {
    const pair = stereo(length);
    for (const { row, clips } of voices) {
      const instrument = instruments.indexOf(row.instrument);
      const amp = 0.35 * gain(row.level + s.level);
      const left = amp * Math.cos(((row.pan + 100) * Math.PI) / 400);
      const right = amp * Math.sin(((row.pan + 100) * Math.PI) / 400);
      const buffer = new Float32Array(length);
      for (const c of clips) {
        const start = c.start * factor - offset;
        const end = start + c.length * factor;
        if (start * rate >= length || end < 0) continue;
        if (!music) {
          const source = library[c.source];
          if (!source && c.source.startsWith("local-")) continue;
          const id = Number(c.source.slice(-1)),
            volume = gain(c.level);
          for (
            let i = Math.max(0, Math.ceil(start * rate));
            i < Math.min(length, Math.ceil(end * rate));
            i++
          ) {
            const relative = i / rate - start;
            const position = relative + c.offset;
            const fade = Math.min(
              1,
              relative / Math.max(0.006, c.fadeIn),
              (end - i / rate) / Math.max(0.006, c.fadeOut),
            );
            const g = volume * fade;
            if (source) {
              const j = Math.floor(position * source.rate);
              pair[0][i] += (source.samples[0][j] || 0) * g * left;
              pair[1][i] += (source.samples[1][j] || 0) * g * right;
            } else buffer[i] += g * testSignal(id, position);
          }
        } else {
          for (const note of c.notes) {
            const swing = Math.round(note.t * 16) % 2 ? (s.swing - 50) / 800 : 0;
            const when = start + (note.t + swing) * factor;
            const len = Math.min(note.len * factor, end - when);
            if (len <= 0) continue;
            const freq =
              440 *
              2 **
                ((note.n + pitch + (s.key.endsWith("major") && note.n % 12 === 5 ? 1 : 0) - 69) /
                  12);
            if (when + len + 0.34 < 0 || when * rate >= length) continue;
            for (const delay of [0, 0.167, 0.31]) {
              if (delay && !row.reverb) continue;
              const begin = when + delay;
              const volume = delay ? (row.reverb / 100) * (delay < 0.2 ? 0.7 : 0.3) : 1;
              const finish = Math.min(length, Math.ceil((begin + len) * rate));
              for (let i = Math.max(0, Math.ceil(begin * rate)); i < finish; i++) {
                const t = i / rate - begin,
                  phase = tau * freq * t;
                const env =
                  Math.min(1, t / 0.006, (len - t) / 0.018) *
                  Math.exp((-(instrument === 0 ? 6 : 1.9) * t) / len);
                const wave =
                  instrument === 0
                    ? Math.sin(phase * 1.5) + noise(Math.floor(t * rate)) * 0.35
                    : Math.sin(phase) +
                      Math.sin(phase * (2 + (instrument % 4))) * 0.32 * (row.tone / 100);
                buffer[i] += volume * wave * env * 0.65 * ((note.velocity ?? 100) / 100);
              }
            }
          }
        }
      }
      for (let i = 0; i < length; i++) {
        pair[0][i] += left * buffer[i];
        pair[1][i] += right * buffer[i];
      }
    }
    return pair;
  }
  return { duration, render };
}
