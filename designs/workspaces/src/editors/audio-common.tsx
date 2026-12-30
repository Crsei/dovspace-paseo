import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play, SkipBack, Square } from "lucide-react";
import { Button, Modal, Tool, notify } from "../ui";
import { clock, noise, wav, clamp, type PCM, type Player, type Project } from "./audio-engine";

export function Tabs({
  items,
  active,
  set,
}: {
  items: string[];
  active: string;
  set: (s: string) => void;
}) {
  return (
    <div className="au-tabs">
      {items.map((t) => (
        <button key={t} type="button" aria-pressed={active === t} onClick={() => set(t)}>
          {t}
        </button>
      ))}
    </div>
  );
}
export function Switch({ name, on, change }: { name: string; on: boolean; change: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className="au-switch"
      aria-label={name}
      onClick={change}
    >
      <i />
    </button>
  );
}
export function Slider({
  name,
  value,
  min = 0,
  max = 100,
  step = 1,
  change,
  label,
  vertical = false,
}: {
  name: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  change: (n: number) => void;
  label?: ReactNode;
  vertical?: boolean;
}) {
  const percentage = ((value - min) / (max - min)) * 100;
  return (
    <label className={"au-slider" + (vertical ? " au-vertical" : "")}>
      {label}
      <input
        aria-label={name}
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => change(+e.target.value)}
        style={{
          background: vertical
            ? "linear-gradient(to top, color-mix(in srgb, var(--fg) 26%, var(--bg)) " +
              percentage +
              "%,var(--hover) " +
              percentage +
              "%)"
            : "linear-gradient(to right,var(--primary) " +
              percentage +
              "%,var(--hover) " +
              percentage +
              "%)",
        }}
      />
    </label>
  );
}
export function Transport({ player, stop = false }: { player: Player; stop?: boolean }) {
  return (
    <>
      <Tool icon={SkipBack} label="Go to start" onClick={() => player.seek(0)} />
      {stop && <Tool icon={Square} label="Stop" onClick={player.stop} />}
      <Tool
        icon={player.playing ? Pause : Play}
        label={player.playing ? "Pause" : "Play"}
        className="au-play"
        onClick={player.toggle}
      />
    </>
  );
}
export const Wave = memo(function Wave({
  seed = 0,
  file,
  detail = 130,
  factor = 1,
  offset = 0,
  duration,
}: {
  seed?: number;
  file?: PCM;
  detail?: number;
  factor?: number;
  offset?: number;
  duration?: number;
}) {
  const line: string[] = [],
    reverse: string[] = [];
  for (let i = 0; i < detail; i++) {
    const x = i / detail;
    let y = Math.max(
      0.03,
      (0.55 + 0.14 * Math.cos(18 * x + seed) + 0.27 * noise(i + seed * 87)) *
        Math.min(1, (1 - x) * 22, x * 59 + 0.35),
    );
    if (seed === 4 && detail <= 220) y = i % 8 === 0 ? 0.8 : 0.03;
    if (detail > 220)
      y =
        (0.2 + Math.pow((1 + noise(i + seed * 57)) / 2, 2) * 0.76) *
        (0.8 + 0.2 * Math.sin(x * 101)) *
        Math.min(1, 55 * x + 0.1, (1 - x) * 18);
    if (file) {
      const start = Math.floor(
        (offset + x * (duration ?? file.samples[0].length / file.rate)) * file.rate,
      );
      let peak = 0;
      for (let n = start; n < start + 180; n += 4)
        peak = Math.max(peak, Math.abs(file.samples[0][n] || 0));
      y = peak;
    }
    const height = y * 50 * factor;
    line.push(i + "," + (50 - height).toFixed(1));
    reverse.unshift(i + "," + (50 + height * 0.87).toFixed(1));
  }
  return (
    <svg
      className="au-wave"
      viewBox={"0 0 " + (detail - 1) + " 100"}
      preserveAspectRatio="none"
      aria-hidden
    >
      <polygon
        fill="currentColor"
        points={line.concat(reverse).join(" ")}
        opacity={detail > 220 ? 0.45 : 0.78}
      />
      {detail > 220 && (
        <polygon
          fill="currentColor"
          points={line.concat(reverse).join(" ")}
          transform="translate(0 29) scale(1 .42)"
          opacity=".92"
        />
      )}
      <path d={"M0 50h" + detail} stroke="currentColor" strokeWidth=".75" />
    </svg>
  );
});
export function ExportAudio({
  project,
  title,
  close,
  heading = "Export mix",
  bits = 16,
  onExport,
}: {
  project: Project;
  title: string;
  close: () => void;
  heading?: string;
  bits?: 16 | 24;
  onExport?: (title: string) => void;
}) {
  const [name, rename] = useState(title);
  const [rate, select] = useState(48000);
  const [status, progress] = useState<number>();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function output() {
    const abort = new AbortController();
    controller.current = abort;
    progress(0);
    try {
      await wav(project, name.trim(), rate, progress, abort.signal, bits);
      if (!abort.signal.aborted) {
        onExport?.(name.trim());
        notify("WAV file ready");
        close();
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "Audio export failed");
      progress(undefined);
    }
  }
  return (
    <Modal
      title={heading}
      open
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            disabled={status !== undefined || !name.trim()}
            onClick={() => void output()}
          >
            Download WAV
          </Button>
        </>
      }
    >
      <div className="au-fields">
        <label>
          File name
          <input className="ws-input" value={name} onChange={(e) => rename(e.target.value)} />
        </label>
        <label>
          Sample rate
          <select className="ws-input" value={rate} onChange={(e) => select(+e.target.value)}>
            {[22050, 44100, 48000].map((r) => (
              <option key={r} value={r}>
                {r / 1000} kHz
              </option>
            ))}
          </select>
        </label>
        <span>
          {clock(project.duration, 2)} · WAV · Stereo · {bits}-bit PCM ·{" "}
          {((project.duration * rate * (bits / 4)) / 1e6).toFixed(1)} MB
        </span>
        {status !== undefined && <progress max={100} value={status} />}
      </div>
    </Modal>
  );
}

export function Numeric({
  name,
  value,
  min,
  max,
  step = 1,
  change,
  className = "ws-input",
}: {
  name: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  change: (n: number) => void;
  className?: string;
}) {
  const [draft, type] = useState<string>();
  return (
    <input
      className={className}
      type="number"
      aria-label={name}
      min={min}
      max={max}
      step={step}
      value={draft ?? Number(value.toFixed(3))}
      onChange={(e) => {
        const val = e.target.value;
        type(val);
        if (val !== "" && +val >= min && +val <= max && +val !== value) change(+val);
      }}
      onBlur={(e) => {
        const val = e.currentTarget.value;
        if (val !== "" && clamp(+val, min, max) !== value) change(clamp(+val, min, max));
        type(undefined);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}
