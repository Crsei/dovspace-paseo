import { useState } from "react";
import type { WritingModel, Ink } from "./writing-model";

export function InkOverlay({ m }: { m: WritingModel }) {
  const [stroke, draw] = useState<Ink>();
  const ink = m.state.ink || [];
  const editing = !m.readOnly && m.inkTool !== "Select";
  function position(e: React.PointerEvent<SVGSVGElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    return (
      Math.round(((e.clientX - bounds.left) * 100) / m.zoom) +
      " " +
      Math.round(((e.clientY - bounds.top) * 100) / m.zoom)
    );
  }
  return (
    <svg
      className="wr-ink"
      aria-label="Document ink"
      style={{
        pointerEvents: editing ? "auto" : "none",
        cursor: m.inkTool === "Eraser" ? "cell" : "crosshair",
      }}
      onPointerDown={(e) => {
        if (m.inkTool === "Eraser") return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const high = m.inkTool === "Highlighter";
        draw({
          id: crypto.randomUUID(),
          path: "M" + position(e),
          size: m.thickness * (high ? 5 : 1),
          color: m.inkColor + (high ? "66" : ""),
          page: m.page,
        });
      }}
      onPointerMove={(e) => {
        if (e.buttons && stroke) draw({ ...stroke, path: stroke.path + " L" + position(e) });
      }}
      onPointerUp={() => {
        if (stroke) {
          m.set({ ...m.state, ink: [...ink, stroke] });
          draw(undefined);
        }
      }}
      onPointerCancel={() => draw(undefined)}
    >
      {(stroke ? [...ink, stroke] : ink).map((t) => (
        <path
          key={t.id}
          d={t.path}
          stroke={t.color}
          strokeWidth={t.size}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          onPointerDown={() => {
            if (m.inkTool === "Eraser")
              m.set({ ...m.state, ink: ink.filter((k) => k.id !== t.id) });
          }}
        />
      ))}
    </svg>
  );
}

export function Ruler({ m, width }: { m: WritingModel; width: number }) {
  const [drag, setDrag] = useState("");
  const [position, move] = useState<Record<string, number>>({});
  const [anchor, start] = useState(0);
  const fraction = (100 * m.margins) / width;
  const names = ["First line indent", "Left indent", "Right indent"];
  function apply(name: string, offset: number) {
    const line = m.savedRange.current?.startContainer;
    const parent =
      (line instanceof Element ? line : line?.parentElement)?.closest<HTMLElement>(
        "p,li,h1,h2,h3",
      ) || m.root.current?.querySelector("p");
    if (!parent || m.readOnly) return;
    const amount = Math.round((offset * width) / 100);
    if (name === names[0]) parent.style.textIndent = amount + "px";
    else if (name === names[1]) parent.style.marginLeft = amount + "px";
    else parent.style.marginRight = -amount + "px";
    m.commit();
  }
  return (
    <div className="wr-ruler" style={{ "--wr-fraction": fraction + "%" } as React.CSSProperties}>
      {Array.from({ length: m.ai ? 18 : 7 }, (_, i) => i + 1).map((n) => (
        <span key={n}>{m.ai ? n - 1 : n}</span>
      ))}
      {names.map((name, i) => (
        <button
          key={name}
          type="button"
          title={name}
          aria-label={name}
          className={"wr-ruler-handle " + (i === 0 ? "wr-first-line" : "")}
          style={{ left: (i === 2 ? 100 - fraction : fraction) + (position[name] || 0) + "%" }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            start(e.clientX - ((position[name] || 0) * width * m.zoom) / 10000);
            setDrag(name);
          }}
          onPointerMove={(e) => {
            if (drag === name) {
              const offset = ((e.clientX - anchor) * 10000) / (width * m.zoom);
              move({ ...position, [name]: Math.max(-35, Math.min(35, offset)) });
            }
          }}
          onPointerUp={() => {
            apply(name, position[name] || 0);
            setDrag("");
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              const offset = (position[name] || 0) + (e.key === "ArrowRight" ? 1 : -1);
              move({ ...position, [name]: offset });
              apply(name, offset);
            }
          }}
        />
      ))}
    </div>
  );
}
