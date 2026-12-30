import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Minus, PanelRight, Plus, Shirt } from "lucide-react";
import { Button, Header, Menu, Tool, download, notify, useHistory } from "../ui";
import {
  blocks,
  colours,
  dimensions,
  fabrics,
  initial,
  mountCloth,
  exportMesh,
  sizes,
  type Design,
} from "./drawing-cloth";

import { Pattern, Fields, exportPattern, exportSpecs, keys, measures } from "./drawing-pattern";
const sections = ["Garment", "Fabric", "Colour", "Fit", "Pattern", "Tech pack"];
const views = ["Front", "Three quarter", "Side", "Back", "Hood", "Pocket", "Cuff"];
const angles = [0, 0.52, 1.57, Math.PI, 0.35, 0.2, -0.78];
const fits = ["Slim", "Regular", "Relaxed", "Boxy"];
function Sketch({ variant, fill = "none" }: { variant: number; fill?: string }) {
  const hoodie = variant !== 3;
  const y = variant === 2 ? 66 : 85;
  const x = variant === 1 ? 24 : 30;
  return (
    <svg
      viewBox="0 0 130 94"
      width="100%"
      height="100%"
      role="img"
      aria-label={blocks[variant] + " technical sketch"}
      stroke="currentColor"
      fill={fill}
      strokeWidth="1.1"
      strokeLinejoin="round"
    >
      <path
        d={
          "M" +
          x +
          " 25Q14 34 8 " +
          (y - 8) +
          "l19 3 5 -36 1 42H97l1 -42 5 36 19 -3Q116 34 " +
          (130 - x) +
          " 25L78 20H52Z"
        }
      />
      {hoodie ? (
        <>
          <path d="M65 32C42 14 40 2 65 2S88 14 65 32ZM61 29v20M68 30v20" />
          <path d={"M44 " + (y - 4) + "V" + (y - 14) + "l8 -10h26l8 10V" + (y - 4) + ""} />
        </>
      ) : (
        <path d="M52 20Q65 37 78 20" />
      )}
      <path d={"M33 " + (y - 4) + "H97M" + x + " 25L33 77M" + (130 - x) + " 25L97 77"} />
      {Array.from({ length: 24 }, (_, i) => i * 2.5 + 36).map((n) => (
        <path key={n} d={"M" + n + " " + (y - 4) + "v6"} />
      ))}
    </svg>
  );
}
function Preview({
  s,
  angle,
  zoom,
  center,
  rotate,
  scale,
}: {
  s: Design;
  angle: number;
  zoom: number;
  center: number;
  rotate: (n: number) => void;
  scale: (n: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const model = useRef<ReturnType<typeof mountCloth> | null>(null);
  const [fallback, unsupported] = useState(false);
  const drag = useRef(0);
  useEffect(() => {
    if (!ref.current) return;
    try {
      const instance = mountCloth(ref.current, s);
      model.current = instance;
      return () => {
        instance.dispose();
        model.current = null;
      };
    } catch {
      unsupported(true);
    }
  }, [s]);
  useEffect(() => {
    const draw = () => model.current?.draw(angle, zoom, center);
    draw();
    if (!ref.current) return;
    const observer = new ResizeObserver(draw);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [angle, zoom, center, s]);
  return (
    <div className="dw-cloth">
      {fallback ? (
        <div className="dw-fallback" style={{ transform: "scale(" + zoom + ")" }}>
          <Sketch variant={s.block} fill={s.color} />
          <p>WebGL unavailable · Flat pattern</p>
        </div>
      ) : (
        <canvas
          ref={ref}
          tabIndex={0}
          aria-label="Garment preview"
          onPointerDown={(e) => {
            drag.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              rotate(angle + (e.clientX - drag.current) * 0.012);
              drag.current = e.clientX;
            }
          }}
          onWheel={(e) => scale(zoom * (e.deltaY > 0 ? 0.9 : 1.1))}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") rotate(angle - 0.2);
            if (e.key === "ArrowRight") rotate(angle + 0.2);
          }}
        />
      )}
    </div>
  );
}
function segment(items: string[], index: number, select: (n: number) => void) {
  return (
    <div className="dw-seg">
      {items.map((v, i) => (
        <button key={v} type="button" aria-pressed={index === i} onClick={() => select(i)}>
          {v}
        </button>
      ))}
    </div>
  );
}
const summary = (data: Record<string, string>) =>
  Object.entries(data).map(([k, v]) => (
    <div className="dw-line" key={k}>
      <span>{k}</span>
      <span className="ws-spacer" />
      {v}
    </div>
  ));
export default function Garment() {
  const { state: saved, set, undo, redo, save, reset } = useHistory(initial);
  const s = useMemo(() => ({ ...initial, ...saved }), [saved]);
  const [part, pick] = useState("Front");
  const [tab, page] = useState("Garment");
  const [panel, toggle] = useState(innerWidth > 850);
  const [view, choose] = useState(1);
  const [angle, rotate] = useState(angles[1]);
  const [zoom, scale] = useState(1);
  const [center, adjust] = useState(0);
  const d = dimensions(s);
  const label = Object.keys(colours).find((n) => colours[n] === s.color) || s.color;
  const specs: Record<string, string> = {
    Size: sizes[s.size],
    Fit: fits[s.fit],
    Fabric: fabrics[s.fabric][0],
    Colour: label,
    "Shell fabric": d.metres.toFixed(2) + " m",
    Cost: "$" + d.cost.toFixed(2),
  };
  const pack: Record<string, string> = {
    Style: s.name,
    Block: blocks[s.block],
    ...specs,
    "Body width": d.width + " cm",
    "Body length": d.height + " cm",
    Sleeve: d.length + " cm",
    Weight: fabrics[s.fabric][1] + " gsm",
    "Seam allowance": s.seam + " cm",
    Drawcord: s.drawcord ? s.cord : "None",
    Emblem: s.badge ? s.print : "None",
    Pocket: s.pocket ? "Yes" : "No",
  };
  function exportPack() {
    const rows = Object.entries(pack).map(
      ([k, v]) => k + ',"' + v.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"',
    );
    download(s.name + "-tech-pack.csv", ["Field,Specification", ...rows].join("\r\n"), "text/csv");
  }
  function update(changes: Partial<Design>) {
    set({ ...s, ...changes });
  }
  function updateView(n: number) {
    choose(n);
    rotate(angles[n]);
    scale(n >= 4 ? 2.4 : 1);
    adjust([0, 0, 0, 0, 0.91, -0.83, -1.2][n]);
  }
  function zoomBy(n: number) {
    scale(Math.min(3.4, Math.max(0.45, n)));
  }
  function changeTab(name: string) {
    page(name);
    toggle(true);
  }
  function image() {
    const canvas = document.querySelector<HTMLCanvasElement>(".dw-cloth canvas");
    if (!canvas) return notify("Switch to a 3D view first");
    canvas.toBlob((b) => {
      if (b) download(s.name + ".png", b);
    });
  }
  const menu = (
    <>
      <Menu
        trigger="File"
        items={[
          { label: "Save", onClick: save },
          { label: "Export tech pack", onClick: exportPack },
          { label: "Export pattern", onClick: () => exportPattern(s) },
          { label: "Export size spec", onClick: () => exportSpecs(s) },
          {
            label: "Export materials",
            onClick: () =>
              download(
                "materials.csv",
                [
                  "Material,Quantity,Colour",
                  fabrics[s.fabric][0] + "," + specs["Shell fabric"] + "," + s.color,
                  "Rib,1," + s.rib,
                  "Drawcord," + Number(s.drawcord) + "," + s.cord,
                  "Stitching,1," + s.stitching,
                ].join("\r\n"),
                "text/csv",
              ),
          },
          ...(["GLB", "OBJ"] as const).map((format) => ({
            label: "Export 3D garment (" + format + ")",
            onClick: () => {
              void exportMesh(s, format)
                .then((blob) => download(s.name + "." + format.toLowerCase(), blob))
                .catch(() => notify("Model export failed"));
            },
          })),
          { label: "Reset to sample", onClick: reset },
          { label: "Save image", onClick: image },
        ]}
      />
      <Menu
        trigger="Edit"
        items={[
          { label: "Undo", disabled: !undo, onClick: () => undo?.() },
          { label: "Redo", disabled: !redo, onClick: () => redo?.() },
          { label: "Reset garment", onClick: reset },
        ]}
      />
      <Menu
        trigger="View"
        items={views.map((item, i) => ({
          label: item,
          onClick: () => {
            if (tab === "Pattern" || tab === "Tech pack") page("Garment");
            updateView(i);
          },
        }))}
      />
    </>
  );
  function check(field: "drawcord" | "pocket" | "badge", name: string) {
    return (
      <label className="dw-line">
        <input
          type="checkbox"
          checked={s[field]}
          onChange={(e) => update({ [field]: e.target.checked })}
        />
        {name}
      </label>
    );
  }
  function number(
    key: "printWidth" | "chest" | "length" | "sleeve" | "seam",
    name: string,
    min: number,
    max: number,
  ) {
    return (
      <label key={key} className="dw-slider">
        {name}
        <span>{s[key]} cm</span>
        <input
          type="range"
          min={min}
          max={max}
          step={key === "seam" ? 0.1 : 1}
          value={s[key]}
          onChange={(e) => update({ [key]: Number(e.target.value) })}
        />
      </label>
    );
  }
  return (
    <>
      <Header
        icon={Shirt}
        subtitle={menu}
        undo={undo}
        redo={redo}
        actions={
          <Button variant="primary" onClick={exportPack}>
            <Download size={15} />
            Export tech pack
          </Button>
        }
      />
      <div className="ws-toolbar dw-garment-tabs">
        {sections.map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={name === tab}
            onClick={() => changeTab(name)}
          >
            {name}
          </button>
        ))}
        <span className="ws-spacer" />
        {segment(sizes, s.size, (n) => update({ size: n }))}
        <Tool
          label={panel ? "Hide panel" : "Show panel"}
          icon={PanelRight}
          onClick={() => toggle(!panel)}
        />
      </div>
      <div className="ws-split dw-garment">
        <div className="ws-column dw-product">
          {tab === "Pattern" ? (
            <Pattern s={s} part={part} pick={pick} />
          ) : tab === "Tech pack" ? (
            <div className="dw-pack ws-scroll">
              <h2>{s.name}</h2>
              <p>
                {blocks[s.block]} · {specs.Size} / {specs.Fit}
              </p>
              <div className="dw-line">
                <Sketch variant={s.block} fill={s.color} />
                <div>{summary(specs)}</div>
              </div>
              <h3>Points of measure</h3>
              <table>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k}>
                      <td>{measures[k][1]}</td>
                      <td>{measures[k][0]}</td>
                      <td>
                        {k === "length"
                          ? d.height
                          : k === "chest"
                            ? d.width
                            : k === "sleeve"
                              ? d.length
                              : s[k]}{" "}
                        cm
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Button onClick={() => exportSpecs(s)}>Export size spec</Button>{" "}
              <Button onClick={() => exportPattern(s)}>Export pattern</Button>
            </div>
          ) : (
            <Preview
              s={s}
              angle={angle}
              zoom={zoom}
              center={center}
              rotate={rotate}
              scale={zoomBy}
            />
          )}
          <div className="ws-toolbar">
            {segment(views, view, (n) => {
              if (tab === "Pattern" || tab === "Tech pack") page("Garment");
              updateView(n);
            })}
            <span className="ws-spacer" />
            {tab === "Pattern" ? (
              <Button onClick={() => exportPattern(s)}>Export pattern</Button>
            ) : tab === "Tech pack" ? (
              <Button onClick={exportPack}>Download CSV</Button>
            ) : (
              <>
                <Tool label="Zoom out" icon={Minus} onClick={() => zoomBy(zoom - 0.2)} />
                <Tool icon={Plus} label="Zoom in" onClick={() => zoomBy(zoom + 0.2)} />
              </>
            )}
          </div>
        </div>
        {panel && (
          <aside className="ws-scroll">
            <section>
              <div className="dw-line">
                <b>Style</b>
                <span className="ws-spacer" />
                <Tool
                  icon={PanelRight}
                  label="Close style"
                  className="dw-mobile"
                  onClick={() => toggle(false)}
                />
              </div>
              <input
                className="ws-input"
                aria-label="Style name"
                value={s.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </section>
            {tab === "Garment" && (
              <section>
                <b>Block</b>
                <div className="dw-samples">
                  {blocks.map((name, i) => (
                    <button
                      type="button"
                      key={name}
                      aria-pressed={s.block === i}
                      onClick={() =>
                        update({
                          block: i,
                          fit: [1, 2, 1, 1][i],
                          length: [70, 73, 51, 68][i],
                          sleeve: i === 2 ? 59 : 62,
                          pocket: i !== 3,
                          drawcord: i !== 3,
                        })
                      }
                    >
                      <Sketch variant={i} />
                      <b>{name}</b>
                      <span>
                        {
                          [
                            "Two-panel hood, patch pocket",
                            "Dropped shoulder, wide fit",
                            "Short body, deep hem",
                            "Rib collar, clean front",
                          ][i]
                        }
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {tab === "Fabric" && (
              <section>
                <b>Cloth</b>
                {fabrics.map(([name, gsm, price], i) => (
                  <Button
                    key={name}
                    variant={s.fabric === i ? "primary" : "outline"}
                    onClick={() => update({ fabric: i })}
                  >
                    {name}
                    <span className="ws-spacer" />
                    {gsm} gsm · ${price.toFixed(2)}/m
                  </Button>
                ))}
                <b>Specification</b>
                {summary({
                  Weight: fabrics[s.fabric][1] + " gsm",
                  "Cloth width": "180 cm",
                  "Shell fabric": specs["Shell fabric"],
                  "Material cost": "$" + (d.metres * fabrics[s.fabric][2]).toFixed(2),
                })}
              </section>
            )}
            {tab === "Colour" && (
              <section>
                <b>Colourway</b>
                <div className="dw-grid">
                  {Object.entries(colours).map(([name, color]) => (
                    <Button
                      key={name}
                      onClick={() =>
                        update({ color, sleeves: color, hood: color, pouch: color, rib: color })
                      }
                    >
                      <i
                        style={{ background: color, width: 14, height: 14, borderRadius: "100%" }}
                      />
                      {name}
                    </Button>
                  ))}
                </div>
                {(
                  [
                    "color",
                    "sleeves",
                    "hood",
                    "pouch",
                    "rib",
                    "cord",
                    "stitching",
                    "print",
                  ] as const
                ).map((field, i) => (
                  <label key={field} className="dw-line">
                    {
                      [
                        "Body",
                        "Sleeves",
                        "Hood",
                        "Pocket",
                        "Rib",
                        "Drawcord",
                        "Stitching",
                        "Emblem",
                      ][i]
                    }
                    <span className="ws-spacer" />
                    <input
                      type="color"
                      value={s[field]}
                      onChange={(e) => update({ [field]: e.target.value })}
                    />
                  </label>
                ))}
                {check("badge", "Chest emblem")}
                {s.badge && (
                  <>
                    <select
                      className="ws-input"
                      aria-label="Placement"
                      value={s.placement}
                      onChange={(e) => update({ placement: e.target.value })}
                    >
                      {["Centre chest", "Left chest", "Right chest"].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                    {number("printWidth", "Print width", 4, 28)}
                  </>
                )}
              </section>
            )}
            {tab === "Fit" && (
              <section>
                <b>Fit</b>
                {segment(fits, s.fit, (i) => update({ fit: i }))}
                <Fields s={s} update={update} />
                {check("pocket", "Kangaroo pocket")}
                {s.block !== 3 && check("drawcord", "Hood drawcord")}
              </section>
            )}
            {tab === "Pattern" && (
              <section>
                <b>Pattern piece</b>
                <select
                  className="ws-input"
                  aria-label="Pattern piece"
                  value={part}
                  onChange={(e) => pick(e.target.value)}
                >
                  {[
                    "Front",
                    "Back",
                    "Sleeve",
                    ...(s.block !== 3 ? ["Hood"] : []),
                    ...(s.pocket ? ["Pocket"] : []),
                    "Hem rib",
                    "Cuff",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <Fields s={s} update={update} part={part} />
                <b>Finished dimensions</b>
                {summary({
                  "Body width": pack["Body width"],
                  "Body length": pack["Body length"],
                  Sleeve: pack.Sleeve,
                })}
                {number("seam", "Seam allowance", 0.4, 2.4)}
                <p>
                  Cut two body panels and a mirrored pair of sleeves. Add seam allowance on all
                  sides.
                </p>
              </section>
            )}
            <section>
              <b>{tab === "Tech pack" ? "Tech pack" : "At a glance"}</b>
              {summary(tab === "Tech pack" ? pack : specs)}
              {tab === "Tech pack" && <Button onClick={exportPack}>Download CSV</Button>}
            </section>
          </aside>
        )}
      </div>
    </>
  );
}
