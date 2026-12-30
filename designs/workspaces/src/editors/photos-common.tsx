import { useEffect, useRef, useState, type RefObject } from "react";
import { Button, Modal } from "../ui";
import { exportImage, buffer } from "./photos-engine";
export function Tabs({
  values,
  value,
  choose,
}: {
  values: string[];
  value: string;
  choose: (v: string) => void;
}) {
  return (
    <div className="ph-tabs">
      {values.map((v) => (
        <button
          key={v}
          type="button"
          className={v === value ? "on" : ""}
          aria-pressed={v === value}
          onClick={() => choose(v)}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
export function Slider({
  name,
  value,
  set,
  min = 0,
  max = 100,
  step = 1,
  unit,
  initial = 0,
}: {
  name: string;
  value: number;
  set: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  initial?: number;
}) {
  return (
    <div className="ph-slider">
      <div>
        <button type="button" title="Reset" onClick={() => set(initial)}>
          {name}
        </button>
        {unit === undefined ? (
          <input
            type="number"
            className="ws-input"
            aria-label={name + " value"}
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => set(Math.min(max, Math.max(min, +e.target.value)))}
          />
        ) : (
          <span>
            {value} {unit}
          </span>
        )}
      </div>
      <input
        type="range"
        aria-label={name}
        min={min}
        max={max}
        step={step}
        value={value}
        onDoubleClick={() => set(initial)}
        onChange={(e) => set(Number(e.target.value))}
        style={{
          background:
            "linear-gradient(to right,var(--primary) " +
            (100 * (value - min)) / (max - min) +
            "%,var(--hover) 0)",
        }}
      />
    </div>
  );
}
type Source = RefObject<HTMLCanvasElement | null>;
export function Histogram({ source, sample }: { source: Source; sample: number }) {
  const hist = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!source.current || !hist.current) return;
    const c = hist.current.getContext("2d")!;
    const small = buffer(160, 120).getContext("2d")!;
    small.drawImage(source.current, 0, 0, 160, 120);
    const data = small.getImageData(0, 0, 160, 120).data;
    c.clearRect(0, 0, 256, 64);
    ["#ef44444d", "#2f9b634d", "#5076c258"].forEach((color, channel) => {
      const counts = new Uint32Array(256);
      for (let i = channel; i < data.length; i += 4) counts[data[i]]++;
      c.fillStyle = color;
      counts.forEach((n, x) => c.fillRect(x, 64, 1, -Math.min(63, n / 5)));
    });
  }, [sample, source]);
  return (
    <div className="ph-hist">
      <div className="ph-line">
        Histogram
        <span className="ws-spacer" />
        RGB
      </div>
      <canvas width="256" height="64" ref={hist} />
    </div>
  );
}
export function ExportDialog({
  source,
  name,
  close,
  studio,
  extra,
  photos,
}: {
  source: Source;
  name: string;
  close: () => void;
  studio?: boolean;
  extra?: (format: string) => void;
  photos?: (
    file: string,
    format: string,
    quality: number,
    edge: number,
    batch: boolean,
    recipe: boolean,
  ) => Promise<void>;
}) {
  const [edge, resize] = useState(0),
    [recipe, include] = useState(true),
    [busy, working] = useState(false);
  async function submit(batch: boolean) {
    if (!photos) return;
    working(true);
    try {
      await photos(file || name, format, quality, edge, batch, recipe);
      close();
    } finally {
      working(false);
    }
  }
  const [format, choose] = useState("png");
  const [quality, change] = useState(92);
  const [file, title] = useState(name);
  return (
    <Modal
      open
      onClose={close}
      title={photos ? "Export photographs" : "Export image"}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => {
              if (photos) {
                void submit(false);
                return;
              }
              exportImage(source.current, file || name, format, quality);
              close();
            }}
          >
            Download {format.toUpperCase()}
          </Button>
        </>
      }
    >
      <div className="ph-form">
        {photos && (
          <>
            <label>
              Long edge
              <select
                className="ws-input"
                value={edge}
                onChange={(e) => resize(Number(e.target.value))}
              >
                {[0, 4096, 2048, 1280, 640].map((px) => (
                  <option key={px} value={px}>
                    {px ? px + " px" : "Full size"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input type="checkbox" checked={recipe} onChange={(e) => include(e.target.checked)} />{" "}
              Include development recipes in ZIP
            </label>
            <Button disabled={busy} onClick={() => void submit(true)}>
              Export selected as ZIP
            </Button>
          </>
        )}
        {studio && (
          <>
            <Button
              onClick={() => {
                extra?.("PSD");
                close();
              }}
            >
              Photoshop document (.psd)
            </Button>
            <Button
              onClick={() => {
                extra?.("Project");
                close();
              }}
            >
              Image studio document (.imgstudio)
            </Button>
          </>
        )}
        <label>
          File name
          <input className="ws-input" value={file} onChange={(e) => title(e.target.value)} />
        </label>
        <label>
          Format
          <select className="ws-input" value={format} onChange={(e) => choose(e.target.value)}>
            {["png", "jpeg", "webp"].map((v) => (
              <option key={v} value={v}>
                {v.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        {format !== "png" && (
          <Slider name="Quality" value={quality} set={change} unit="%" min={1} />
        )}
        <span>
          {source.current?.width} × {source.current?.height} px
        </span>
      </div>
    </Modal>
  );
}
export function useScale(ref: RefObject<HTMLElement | null>, w: number, h: number, gap: number) {
  const [factor, setFactor] = useState(0.4);
  useEffect(() => {
    if (!ref.current) return;
    const watcher = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      const margin = width < 560 ? 16 : gap;
      setFactor(Math.max(0.01, Math.min((width - margin) / w, (height - margin) / h)));
    });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, [ref, w, h, gap]);
  return factor;
}
