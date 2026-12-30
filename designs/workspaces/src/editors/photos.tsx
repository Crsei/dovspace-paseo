import { useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Blend,
  Brush,
  ChevronDown,
  CircleHelp,
  Copy,
  Crop,
  Download,
  Droplet,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal,
  FlipVertical,
  Grid2X2,
  Hand,
  Image as Picture,
  Keyboard,
  Lasso,
  Lock,
  Maximize,
  Minus,
  Move,
  PaintBucket,
  Paintbrush,
  PanelRight,
  Pipette,
  Plus,
  RotateCcw,
  Save,
  Scan,
  Search,
  Square,
  SquareDashed,
  Stamp,
  Sun,
  Trash2,
  Type,
  Unlock,
  Waves,
  X,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import { Header, Tool, Button, Menu, Modal } from "../ui";
import { resolve, accelerator } from "./photos-commands";
import { pixelEffects } from "./photos-pixels";
import { usePhotoModel, brushes, filters, type PhotoModel } from "./photos-model";
import { ExportDialog, Tabs, Histogram, Slider } from "./photos-common";
import type { Layer } from "./photos-engine";
import Development from "./photos-develop";
import "./photos.css";

type Props = { m: PhotoModel };
const tools: [string, LucideIcon][] = [
  ["Move", Move],
  ["Marquee", SquareDashed],
  ["Lasso", Lasso],
  ["Color region", Scan],
  ["Crop", Crop],
  ["Eyedropper", Pipette],
  ["Brush", Brush],
  ["Clone stamp", Stamp],
  ["Eraser", Eraser],
  ["Gradient", Blend],
  ["Smudge", Waves],
  ["Dodge", Sun],
  ["Text", Type],
  ["Rectangle", Square],
  ["Hand", Hand],
  ["Zoom", ZoomIn],
];
const paintTools: [string, LucideIcon][] = [
  ["Brush", Paintbrush],
  ["Eraser", Eraser],
  ["Clear water", Droplet],
  ["Blend", Blend],
  ["Hair dryer", Sun],
  ["Fill", PaintBucket],
  ["Eyedropper", Pipette],
  ["Hand", Hand],
];
const swatches = [
  "#101010",
  "#354356",
  "#6e879d",
  "#7fa9cf",
  "#b1d1e2",
  "#eff4f2",
  "#d7b7ac",
  "#de9472",
  "#c44929",
  "#e8bf59",
  "#889e70",
  "#254f44",
  "#36345e",
  "#9284d3",
  "#d880c8",
  "#ffffff",
];
const blends: GlobalCompositeOperation[] = [
  "source-over",
  "overlay",
  "multiply",
  "screen",
  "lighten",
  "darken",
  "color-burn",
  "color-dodge",
  "soft-light",
  "hard-light",
  "difference",
  "hue",
  "saturation",
  "color",
  "luminosity",
  "source-atop",
];
function Bar({ m }: Props) {
  const { paint, studio, editor, run, history, show } = m;
  const menus = Object.entries(m.menus).map(([name, actions]) => (
    <Menu
      key={name}
      trigger={name}
      items={actions.map((label) => {
        const cmd = resolve(label);
        return {
          label,
          onClick: () => run(label),
          shortcut: accelerator[cmd],
          disabled:
            (cmd === "Undo" && !history.undo) ||
            (cmd === "Redo" && !history.redo) ||
            (cmd === "Paste" && !m.clipboard) ||
            (cmd === "Reselect" && !m.prior),
          checked: (
            {
              Grid: m.grid,
              Snap: m.snap,
              Inspector: m.panel,
              Guides: m.safe,
              "Toggle rulers": m.rulers,
              "Mirror strokes": m.mirror,
              "Show wet areas": m.showWet,
            } as Record<string, boolean>
          )[cmd],
        };
      })}
    />
  ));
  const save = (
    <Button onClick={m.save}>
      <Save size={14} />
      {editor ? "Save project" : "Save"}
    </Button>
  );
  const output = (
    <Button variant="primary" onClick={() => show("Export")}>
      <Download size={15} />
      Export{studio && <ChevronDown size={13} />}
    </Button>
  );
  return (
    <>
      <Header
        icon={paint ? Paintbrush : Picture}
        subtitle={
          paint ? (
            <span className="ph-menu">{menus}</span>
          ) : studio ? (
            <button type="button" onClick={() => show("Rename project")}>
              {m.p.name}
            </button>
          ) : null
        }
        hideHistory={editor}
        undo={history.undo}
        redo={history.redo}
        actions={
          editor ? null : (
            <>
              {studio && save}
              {output}
            </>
          )
        }
      />
      <div className={"ws-toolbar ph-menubar " + (paint ? "ph-mobile-menu" : "")}>
        {menus}
        {editor && (
          <>
            <span className="ws-spacer" />
            <Tool label="Search commands" icon={Search} onClick={() => run("Search commands")} />
            {save}
            {output}
          </>
        )}
      </div>
    </>
  );
}
function Colors({ m }: Props) {
  return (
    <div className="ph-color">
      <input
        aria-label="Background color"
        type="color"
        value={m.bg}
        onChange={(e) => m.background(e.target.value)}
      />
      <input
        aria-label="Foreground color"
        type="color"
        value={m.fg}
        onChange={(e) => m.color(e.target.value)}
      />
      <Tool icon={ArrowLeftRight} label="Swap colors" onClick={() => m.run("Swap colors")} />
      <Tool icon={Grid2X2} label="Default colors" onClick={() => m.run("Default colors")} />
    </div>
  );
}
function Rail({ m }: Props) {
  const { paint, studio, tool, pick, editor } = m;
  return (
    <div className={paint ? "ws-toolbar ph-paintbar" : "ph-rail"}>
      {(paint ? paintTools : tools)
        .filter(([name]) => !editor || !["Smudge", "Dodge"].includes(name))
        .map(([label, Icon]) => (
          <Tool
            icon={Icon}
            key={label}
            label={label}
            active={tool === label}
            onClick={() => pick(label)}
          />
        ))}
      {paint ? (
        <>
          <span className="ws-divider" />
          <Tool
            icon={FlipHorizontal}
            label="Mirror strokes"
            active={m.mirror}
            onClick={() => m.reflect(!m.mirror)}
          />
          <input
            aria-label="Brush color"
            type="color"
            value={m.fg}
            onChange={(e) => m.color(e.target.value)}
          />
          <span className="ws-spacer" />
          <Tool
            icon={PanelRight}
            label="Inspector"
            active={m.panel}
            onClick={() => m.showPanel(!m.panel)}
          />
        </>
      ) : (
        <>
          {!studio && <span className="ws-spacer" />}
          <Colors m={m} />
          {editor && (
            <Tool
              icon={CircleHelp}
              label="Help and shortcuts"
              onClick={() => m.show("Keyboard shortcuts")}
            />
          )}
        </>
      )}
    </div>
  );
}
function Options({ m }: Props) {
  const { studio, tool, run, settings, configure } = m;
  const Icon = tools.find((t) => t[0] === tool)?.[1] || Brush;
  return (
    <div className="ws-toolbar ph-options">
      <Icon size={15} />
      {!studio && <b>{tool}</b>}
      <i className="ws-divider" />
      {tool === "Move" ? (
        <>
          <label>
            <input
              type="checkbox"
              checked={m.auto}
              onChange={(e) => m.automatic(e.target.checked)}
            />
            Auto-select
          </label>
          <select
            aria-label="Selection scope"
            value={m.auto ? "Layer" : "Current"}
            onChange={(e) => m.automatic(e.target.value === "Layer")}
            className="ws-input"
          >
            <option>Layer</option>
            <option>Current</option>
          </select>
          <label>
            <input
              type="checkbox"
              checked={m.guides}
              onChange={() => run("Show transform controls")}
            />
            Show transform controls
          </label>
          <i className="ws-divider" />
          <Tool
            icon={AlignCenterHorizontal}
            label="Align horizontal centers"
            onClick={() => run("Align horizontal centers")}
          />
          <Tool
            icon={AlignCenterVertical}
            label="Align vertical centers"
            onClick={() => run("Align vertical centers")}
          />
          <label>
            <input type="checkbox" checked={m.snap} onChange={() => m.toggleSnap(!m.snap)} />
            Snap
          </label>
        </>
      ) : tool === "Crop" ? (
        <>
          <select
            className="ws-input"
            aria-label="Aspect ratio"
            value={m.ratio}
            onChange={(e) => m.setRatio(+e.target.value)}
          >
            <option value={0}>Unconstrained</option>
            <option value={1}>1:1</option>
            <option value={4 / 3}>4:3</option>
            <option value={16 / 9}>16:9</option>
          </select>
          <Button disabled={!m.selection} onClick={() => run("Crop to selection")}>
            Apply crop
          </Button>
          <Button
            onClick={() => {
              run("Deselect");
              m.pick("Move");
            }}
          >
            Cancel
          </Button>
        </>
      ) : tool === "Zoom" ? (
        <>
          <Button onClick={() => run("Actual size")}>100%</Button>
          <Button onClick={() => run("Fit canvas")}>Fit screen</Button>
          <Button onClick={() => run("200%")}>200%</Button>
        </>
      ) : tool === "Text" ? (
        <>
          <Button onClick={() => run("Insert type")}>New type layer</Button>
          <Button disabled={m.l.kind !== "Text"} onClick={() => run("Edit text")}>
            Edit selected text
          </Button>
          {m.l.kind === "Text" && <Typography m={m} />}
        </>
      ) : tool === "Rectangle" ? (
        <>
          <label>
            Radius
            <input
              className="ws-input"
              type="number"
              min={0}
              value={m.radius}
              onChange={(e) => m.round(Math.max(0, +e.target.value))}
            />
          </label>
          <input
            type="color"
            aria-label="Shape color"
            value={m.fg}
            onChange={(e) => m.color(e.target.value)}
          />
        </>
      ) : ["Brush", "Clone stamp", "Eraser", "Smudge", "Dodge", "Gradient"].includes(tool) ? (
        <>
          {(["Size", "Hardness", "Opacity", "Flow", "Spacing"] as const).map((k) => (
            <label key={k}>
              {k}
              <input
                className="ws-input"
                type="number"
                min={1}
                max={k === "Size" ? 400 : 100}
                value={settings[k]}
                onChange={(e) =>
                  configure({
                    ...settings,
                    [k]: Math.max(1, Math.min(k === "Size" ? 400 : 100, +e.target.value)),
                  })
                }
              />
              {k === "Size" ? "px" : "%"}
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={m.pressureSize}
              onChange={() => m.pressSize(!m.pressureSize)}
            />
            Pressure size
          </label>
          <label>
            <input
              type="checkbox"
              checked={m.pressureFlow}
              onChange={() => m.pressFlow(!m.pressureFlow)}
            />
            Pressure flow
          </label>
        </>
      ) : (
        <>
          {tool === "Color region" && (
            <label>
              Tolerance
              <input
                className="ws-input"
                type="number"
                min={0}
                max={765}
                value={m.tolerance}
                onChange={(e) => m.setTolerance(+e.target.value)}
              />
            </label>
          )}
          <Button variant="ghost" onClick={() => run("Select all")}>
            Select all
          </Button>
          <Button variant="ghost" disabled={!m.selection} onClick={() => run("Inverse")}>
            Invert
          </Button>
          <Button variant="ghost" disabled={!m.selection} onClick={() => run("Deselect")}>
            Deselect
          </Button>
          <Button variant="ghost" disabled={!m.selection} onClick={() => run("Crop to selection")}>
            Crop to selection
          </Button>
          <input
            aria-label="Foreground"
            type="color"
            value={m.fg}
            onChange={(e) => m.color(e.target.value)}
          />
        </>
      )}
      <span className="ws-spacer" />
      <Tool icon={PanelRight} active={m.panel} label="Inspector" onClick={() => run("Inspector")} />
    </div>
  );
}
function Ruler({ m, vertical = false }: Props & { vertical?: boolean }) {
  const length = vertical ? m.p.height : m.p.width;
  const offset = (vertical ? m.pan.y : m.pan.x) - (length * m.factor) / 2;
  return (
    <div className={vertical ? "ph-ruler vertical" : "ph-ruler"}>
      {Array.from({ length: Math.ceil(length / 200) + 1 }, (_, n) => n * 200).map((v) => (
        <i
          key={v}
          style={{ [vertical ? "top" : "left"]: "calc(50% + " + (offset + v * m.factor) + "px)" }}
        >
          {v}
        </i>
      ))}
    </div>
  );
}
function Viewport({ m }: Props) {
  const { studio, editor, paint, p, selected: l, tool, run, factor: f, panel } = m;
  const percent = +(f * 100).toFixed(1);
  const channelFilter: Record<string, string> = {
    Red: "sepia(1) saturate(10) hue-rotate(325deg)",
    Green: "sepia(1) saturate(6) hue-rotate(70deg)",
    Blue: "sepia(1) saturate(6) hue-rotate(180deg)",
  };
  return (
    <div className="ph-center ws-column">
      {editor && <Options m={m} />}
      {studio && (
        <div className="ph-doc">
          <button type="button" onClick={() => m.show("Rename project")}>
            {p.name} <span>@ {percent}%</span>
          </button>
          <Tool icon={X} label={"Close " + p.name} onClick={() => m.show("New document")} />
        </div>
      )}
      <div className={"ph-artboard " + (m.rulers ? "ruled" : "")}>
        {m.rulers && (
          <>
            <Ruler m={m} />
            <Ruler m={m} vertical />
          </>
        )}
        <div className="ph-stage" ref={m.stage}>
          <div
            className={"ph-art" + (m.showWet && m.wet ? " ph-wet" : "")}
            ref={m.area}
            style={{
              width: Math.round(p.width * f),
              height: Math.round(p.height * f),
              transform: "translate(" + m.pan.x + "px," + m.pan.y + "px)",
              cursor:
                tool === "Move"
                  ? "move"
                  : tool === "Hand"
                    ? "grab"
                    : tool === "Zoom"
                      ? "zoom-in"
                      : "crosshair",
            }}
            onPointerDown={(e) => m.down(e)}
            onPointerMove={(e) => m.motion(e)}
            onPointerUp={(e) => m.motion(e, true)}
            onPointerCancel={(e) => m.motion(e, true)}
            onDoubleClick={() => {
              if (m.l.kind === "Text") m.show("Edit text");
            }}
          >
            <canvas
              width={p.width}
              height={p.height}
              aria-label={p.name + " canvas"}
              ref={m.canvas}
              style={{ filter: channelFilter[m.channel] }}
            />
            {m.grid && <div className="ph-mesh" />}
            {m.safe && <div className="ph-cross" />}
            {m.guides && tool === "Move" && !l.hidden && (
              <div
                className="ph-guide"
                style={{
                  left: l.x * f,
                  top: l.y * f,
                  width: l.w * f,
                  height: l.h * f,
                  transform: "rotate(" + l.rotation + "deg)",
                }}
              >
                <i />
                <i />
                <i />
                <button
                  type="button"
                  aria-label="Resize layer"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    m.down(e, "Resize");
                  }}
                />
                <button
                  type="button"
                  aria-label="Rotate layer"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    m.down(e, "Rotate");
                  }}
                />
              </div>
            )}
            {m.selection?.path && (
              <svg viewBox={"0 0 " + p.width + " " + p.height} className="ph-lasso">
                <polygon
                  points={m.selection.path.map((pt) => pt.x + "," + pt.y).join(" ")}
                  fill="#4985ed33"
                  stroke="white"
                  strokeDasharray="8 4"
                  strokeWidth="3"
                />
              </svg>
            )}
            {m.selection && !m.selection.path && (
              <div
                className={m.selection.inverse ? "ph-mark ph-inverse" : "ph-mark"}
                style={{
                  left: m.selection.x * f,
                  top: m.selection.y * f,
                  width: m.selection.w * f,
                  height: m.selection.h * f,
                }}
              />
            )}
          </div>
        </div>
      </div>
      <div className="ws-status ph-zoom">
        <Tool icon={paint ? ZoomOut : Minus} label="Zoom out" onClick={() => run("Zoom out")} />
        <button type="button" onClick={() => run("Actual size")}>
          {paint || editor ? Math.round(percent) : percent}%
        </button>
        <Tool icon={paint ? ZoomIn : Plus} label="Zoom in" onClick={() => run("Zoom in")} />
        {!studio ? (
          <Button variant="ghost" onClick={m.fitCanvas}>
            {paint && <Maximize size={15} />}
            {paint ? "Fit painting" : "Fit canvas"}
          </Button>
        ) : (
          <span>
            {p.width} × {p.height} px · 144 ppi
          </span>
        )}
        {editor && (
          <Tool
            label="Keyboard shortcuts"
            icon={Keyboard}
            onClick={() => m.show("Keyboard shortcuts")}
          />
        )}
        <span className="ws-spacer" />
        {studio && (
          <span>
            {tool === "Brush"
              ? "Brush with the foreground color. Use [ or ] for size. Shift-click for a straight line."
              : tool}
          </span>
        )}
        {paint && <span>{m.wet ? "Paint drying…" : "All paint dry"}</span>}
        {!panel && (
          <Tool icon={PanelRight} label="Show inspector" onClick={() => m.showPanel(true)} />
        )}
      </div>
    </div>
  );
}
function PaintPanel({ m }: Props) {
  return (
    <div className="ws-scroll">
      <section className="ph-part">
        <b>Medium</b>
        <select
          aria-label="Medium"
          className="ws-input"
          value={m.medium}
          onChange={(e) => m.changeMedium(e.target.value)}
        >
          {["Watercolor", "Ink", "Acrylic"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <small>
          {m.medium === "Watercolor"
            ? "Diluted pigment with soft, translucent edges"
            : m.medium === "Ink"
              ? "Crisp marks with no feathering"
              : "Opaque strokes with soft edges"}
        </small>
      </section>
      <section className="ph-part ph-brushes">
        <b>
          Brushes<span>5</span>
        </b>
        {Object.entries(brushes).map(([name, width]) => (
          <button
            key={name}
            type="button"
            aria-pressed={m.brush === name}
            onClick={() => {
              m.choose(name);
              m.pick("Brush");
              m.configure({ ...m.settings, Size: width });
            }}
          >
            <svg width="56" height="26" viewBox="0 0 56 26">
              <path
                d="M4 15Q14 4 28 13T52 12"
                stroke="currentColor"
                strokeOpacity={name === "Wash" ? 0.65 : 0.85}
                strokeWidth={Math.max(1, width / 14)}
                fill="none"
                strokeLinecap="round"
              />
            </svg>
            {name}
            <small>{width}px</small>
          </button>
        ))}
      </section>
      <section className="ph-part">
        <b>Settings</b>
        {(["Size", "Opacity", "Water", "Softness", "Paper grain"] as const).map((k) => (
          <Slider
            key={k}
            name={k}
            value={m.settings[k]}
            initial={k === "Size" ? 36 : 50}
            set={(v) => m.configure({ ...m.settings, [k]: v })}
            unit={k === "Size" ? "px" : "%"}
            max={k === "Size" ? 250 : 100}
            min={k === "Size" ? 1 : 0}
          />
        ))}
      </section>
    </div>
  );
}
function Swatches({ m }: Props) {
  return (
    <div className="ph-part">
      <input
        type="color"
        aria-label="Choose paint"
        className="ph-spectrum"
        value={m.fg}
        onChange={(e) => m.color(e.target.value)}
      />
      <div className="ph-swatches">
        {swatches.map((v) => (
          <button
            key={v}
            type="button"
            style={{ background: v }}
            aria-label={v}
            onClick={() => m.color(v)}
          />
        ))}
      </div>
      <div className="ph-line">
        <input
          aria-label="Hex color"
          key={m.fg}
          className="ws-input"
          defaultValue={m.fg}
          onBlur={(e) => {
            if (/^#[0-9a-f]{6}$/i.test(e.target.value)) m.color(e.target.value);
          }}
        />
        <Tool label="Pick from painting" icon={Pipette} onClick={() => m.pick("Eyedropper")} />
      </div>
    </div>
  );
}
function Typography({ m }: Props) {
  return (
    <div className="ph-line">
      <select
        aria-label="Font family"
        className="ws-input"
        value={m.l.family || "Arial"}
        onChange={(e) => m.patch({ family: e.target.value })}
      >
        {["Arial", "Georgia", "Courier New", "Inter", "Verdana"].map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      <Button
        variant={m.l.bold ? "primary" : "outline"}
        onClick={() => m.patch({ bold: !m.l.bold })}
      >
        Bold
      </Button>
      <Button
        variant={m.l.italic ? "primary" : "outline"}
        onClick={() => m.patch({ italic: !m.l.italic })}
      >
        Italic
      </Button>
      <select
        aria-label="Alignment"
        className="ws-input"
        value={m.l.align || "left"}
        onChange={(e) => m.patch({ align: e.target.value as CanvasTextAlign })}
      >
        {["left", "center", "right"].map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </div>
  );
}
function Properties({ m }: Props) {
  const { selected: l, studio, patch, run } = m;
  if (m.tab === "Color" || m.tab === "Swatches") return <Swatches m={m} />;
  if (m.tab === "Navigator")
    return (
      <div className="ph-part">
        <Slider
          name="Zoom"
          value={Math.round(m.zoom * 100)}
          min={12}
          max={800}
          set={(n) => m.scale(n / 100)}
        />
        <Button onClick={m.fitCanvas}>Fit canvas</Button>
      </div>
    );
  if (m.tab === "Histogram") return <Histogram source={m.canvas} sample={m.hist} />;
  if (m.tab === "Adjustments")
    return (
      <div className="ph-part">
        {["Monochrome", "Invert", "Cinematic grade", "Auto Tone", "Vivid", "Sepia"].map((label) => (
          <Button key={label} onClick={() => run(label)}>
            {label}
          </Button>
        ))}
        {[...filters, ...pixelEffects].map((name) => (
          <Slider
            key={name}
            name={name}
            min={["Blur", "Sepia", ...pixelEffects].includes(name) ? 0 : -100}
            max={name === "Blur" ? 36 : 100}
            value={l.tune[name] || 0}
            set={(v) => patch({ tune: { ...l.tune, [name]: v } }, name)}
          />
        ))}
      </div>
    );
  return (
    <div className="ph-part ph-props">
      <div className="ph-line">
        {studio ? (
          <small>TRANSFORM</small>
        ) : (
          <>
            <Type size={16} />
            {l.kind === "Text" ? "Type layer" : "Pixel layer"}
            <span className="ws-spacer" />
            <small>Transform</small>
          </>
        )}
      </div>
      <div className="ph-grid">
        {(["w", "h", "x", "y"] as const).map((k) => (
          <label key={k}>
            {k.toUpperCase()}
            <input
              className="ws-input"
              type="number"
              aria-label={"Transform " + k.toUpperCase()}
              value={l[k]}
              onChange={(e) =>
                patch({
                  [k]: Math.min(
                    4096,
                    Math.max(k === "w" || k === "h" ? 1 : -4096, Math.round(+e.target.value)),
                  ),
                })
              }
            />
          </label>
        ))}
      </div>
      <div className="ph-line">
        {!studio && (
          <>
            <label>
              ↻{" "}
              <input
                aria-label="Rotation"
                type="number"
                className="ws-input"
                value={l.rotation}
                onChange={(e) => patch({ rotation: +e.target.value })}
              />
            </label>
            <span className="ws-spacer" />
          </>
        )}
        {studio && <Button onClick={() => run("Free transform")}>Free Transform</Button>}
        {studio ? (
          <>
            <Button variant="ghost" onClick={() => run("Flip horizontal")}>
              Flip H
            </Button>
            <Button variant="ghost" onClick={() => run("Flip vertical")}>
              Flip V
            </Button>
          </>
        ) : (
          <>
            <Tool
              icon={FlipHorizontal}
              label="Flip horizontal"
              onClick={() => run("Flip horizontal")}
            />
            <Tool icon={FlipVertical} label="Flip vertical" onClick={() => run("Flip vertical")} />
            <Tool icon={Maximize} label="Free transform" onClick={() => run("Free transform")} />
          </>
        )}
      </div>
      {l.kind === "Text" && (
        <div className="ph-line">
          <Button onClick={() => m.show("Edit text")}>Edit text</Button>
          <input
            type="color"
            aria-label="Type color"
            value={l.color}
            onChange={(e) => patch({ color: e.target.value })}
          />
          <input
            type="number"
            className="ws-input"
            aria-label="Font size"
            value={l.font}
            onChange={(e) => patch({ font: Math.max(1, +e.target.value) })}
          />
        </div>
      )}
      {l.kind === "Text" && <Typography m={m} />}
      {l.mask && (
        <>
          <small>LAYER MASK</small>
          <Slider
            name="Density"
            value={l.density}
            initial={100}
            set={(v) => patch({ density: v })}
            unit="%"
          />
          <Slider name="Feather" value={l.feather} set={(v) => patch({ feather: v })} unit="px" />
          <div className="ph-line">
            {["Invert", l.maskOff ? "Enable" : "Disable", "Apply", "Delete"].map((label) => (
              <Button
                variant="ghost"
                key={label}
                onClick={() => {
                  if (label === "Apply") run("Apply layer mask");
                  else if (label === "Delete") patch({ mask: undefined });
                  else if (label === "Invert") run("Invert layer mask");
                  else patch({ maskOff: !l.maskOff });
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
function LayerList({ m }: Props) {
  const { p, l, studio, editor, section, select, run, patch } = m;
  const [query, find] = useState("");
  function visibility(a: Layer) {
    const layers = p.layers.slice();
    layers[layers.indexOf(a)] = { ...a, hidden: !a.hidden };
    m.update({ layers }, a.hidden ? "Show " + a.title : "Hide " + a.title);
  }
  return (
    <div className="ph-layers ws-column">
      {studio ? (
        <Tabs values={["Layers", "Channels", "History"]} value={section} choose={m.dock} />
      ) : (
        <>
          <div className="ws-toolbar">
            Layers {p.layers.length}
            <span className="ws-spacer" />
            <Tool icon={Plus} label="Add layer" onClick={() => run("Add layer")} />
          </div>
          {editor && (
            <input
              className="ws-input ph-find"
              value={query}
              onChange={(e) => find(e.target.value)}
              placeholder="Find a layer"
            />
          )}
        </>
      )}
      {section === "History" ? (
        <div className="ws-scroll">
          {p.log.map((v, i) => (
            <div key={v + String(p.log.length - i)} className="ws-toolbar">
              {v}
            </div>
          ))}
        </div>
      ) : section === "Channels" ? (
        <div className="ws-scroll">
          {["RGB", "Red", "Green", "Blue"].map((v) => (
            <Button
              key={v}
              variant={v === m.channel ? "outline" : "ghost"}
              onClick={() => m.switchChannel(v)}
            >
              {v}
            </Button>
          ))}
        </div>
      ) : (
        <>
          <div className="ws-toolbar ph-blend">
            <select
              aria-label="Blend mode"
              className="ws-input"
              value={l.blend}
              onChange={(e) => patch({ blend: e.target.value as GlobalCompositeOperation })}
            >
              {blends.map((v) => (
                <option key={v} value={v}>
                  {v === "source-over" ? "normal" : v}
                </option>
              ))}
            </select>
            <label>
              Opacity
              <input
                type="number"
                className="ws-input"
                min={0}
                max={100}
                value={l.opacity}
                onChange={(e) => patch({ opacity: Math.max(0, Math.min(100, +e.target.value)) })}
              />
            </label>
            {!studio && (
              <Tool
                icon={l.locked ? Lock : Unlock}
                label="Lock selected layer"
                active={!!l.locked}
                onClick={() => patch({ locked: !l.locked })}
              />
            )}
          </div>
          {studio && (
            <div className="ws-toolbar ph-lock">
              Lock
              <Tool
                icon={Lock}
                label="Lock all"
                active={!!l.locked}
                onClick={() => patch({ locked: !l.locked })}
              />
              <Tool
                icon={SquareDashed}
                label="Lock transparent pixels"
                active={!!l.lockAlpha}
                onClick={() => patch({ lockAlpha: !l.lockAlpha })}
              />
              <Tool
                icon={Brush}
                label="Lock image pixels"
                active={!!l.lockPixels}
                onClick={() => patch({ lockPixels: !l.lockPixels })}
              />
              <Tool
                icon={Move}
                label="Lock position"
                active={!!l.lockPosition}
                onClick={() => patch({ lockPosition: !l.lockPosition })}
              />
              <Tool icon={ArrowUp} label="Move layer up" onClick={() => run("Move up")} />
              <Tool icon={ArrowDown} label="Move layer down" onClick={() => run("Move down")} />
            </div>
          )}
          <div className="ws-scroll">
            {p.layers
              .filter((a) => a.title.toLowerCase().includes(query.toLowerCase()))
              .map((a) => (
                <div
                  key={a.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", a.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const from = p.layers.find(
                      (item) => item.id === e.dataTransfer.getData("text/plain"),
                    );
                    if (!from || from === a) return;
                    const layers = p.layers.slice();
                    layers.splice(layers.indexOf(from), 1);
                    layers.splice(p.layers.indexOf(a), 0, from);
                    m.update({ layers }, "Layer order");
                  }}
                  className={"ph-layer " + (a === l ? "active" : "")}
                >
                  <Tool
                    icon={a.hidden ? EyeOff : Eye}
                    label={(a.hidden ? "Show " : "Hide ") + a.title}
                    onClick={() => visibility(a)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      select(a);
                      m.maskEdit("");
                    }}
                    onDoubleClick={() => m.show(a.kind === "Text" ? "Edit text" : "Rename layer")}
                  >
                    <i
                      style={{
                        background: a.image
                          ? 'url("' + a.image + '") center/cover'
                          : a.kind === "Fill"
                            ? a.color
                            : undefined,
                      }}
                    >
                      {a.kind === "Text" ? (
                        a.text?.slice(0, 8)
                      ) : a.kind === "Skater" ? (
                        <Brush size={14} />
                      ) : null}
                    </i>

                    <span>
                      {a.clipping ? "↳ " : ""}
                      {a.title}
                    </span>
                    {a.locked ? (
                      <Lock size={12} />
                    ) : studio && a.kind === "Text" ? (
                      <Type size={12} />
                    ) : null}
                  </button>
                  {a.mask && (
                    <button
                      type="button"
                      aria-label={"Edit " + a.title + " mask"}
                      aria-pressed={m.maskTarget === a.id}
                      className="ph-mask-btn"
                      onClick={() => {
                        select(a);
                        m.maskEdit(m.maskTarget === a.id ? "" : a.id);
                        m.pick("Brush");
                      }}
                    >
                      <i className="ph-mask" />
                    </button>
                  )}
                </div>
              ))}
          </div>
          <div className="ws-toolbar ph-layer-actions">
            <span className="ws-spacer" />
            {studio && (
              <>
                <Tool
                  icon={Blend}
                  label="Create clipping mask"
                  active={!!l.clipping}
                  onClick={() => run("Create Clipping Mask")}
                />
                <Tool
                  icon={Sun}
                  label="New adjustment layer"
                  onClick={() => run("New Adjustment Layer")}
                />
              </>
            )}
            {m.paint && (
              <>
                <Tool icon={ArrowUp} label="Move layer up" onClick={() => run("Move up")} />
                <Tool icon={ArrowDown} label="Move layer down" onClick={() => run("Move down")} />
              </>
            )}
            <Tool icon={Square} label="Add layer mask" onClick={() => run("Add layer mask")} />
            <Tool icon={Copy} label="Duplicate layer" onClick={() => run("Duplicate layer")} />
            <Tool icon={Plus} label="Create a new layer" onClick={() => run("Add layer")} />
            <Tool icon={Trash2} label="Delete layer" onClick={() => run("Delete layer")} />
          </div>
        </>
      )}
    </div>
  );
}
function Assistant({ m }: Props) {
  const [reply, answer] = useState("Select a layer, then choose a local adjustment.");
  const [question, type] = useState("");
  function apply(text: string) {
    const hit = m.p.layers.find((l) => l.title.toLowerCase() === text.trim().toLowerCase());
    if (hit) {
      m.select(hit);
      answer("Selected " + hit.title);
      return;
    }
    if (m.l.locked) return answer("Unlock this layer first.");
    if (/mono|gray|grey/i.test(text)) m.run("Monochrome");
    else if (/contrast/i.test(text)) m.run("More contrast");
    else if (/blur/i.test(text)) m.run("Gaussian blur");
    else if (/bright/i.test(text)) m.patch({ tune: { ...m.l.tune, Brightness: 25 } });
    else return answer("Try a layer name, monochrome, contrast, brighten or blur.");
    answer("Applied to " + m.l.title + ". Undo to restore the previous appearance.");
    type("");
  }
  return (
    <div className="ph-part ws-column ph-chat">
      <p>{reply}</p>
      <span className="ws-spacer" />
      <div>
        {["Monochrome", "More contrast", "Skater"].map((v) => (
          <Button onClick={() => apply(v)} key={v}>
            {v}
          </Button>
        ))}
      </div>
      <input
        className="ws-input"
        placeholder="What would you change?"
        value={question}
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") apply(question);
        }}
      />
      <Button variant="primary" onClick={() => apply(question)}>
        Send message
      </Button>
    </div>
  );
}
function Inspector({ m }: Props) {
  const { colorPanel, expand } = m;
  if (!m.panel) return null;
  return (
    <aside className="ph-panel ws-column">
      {m.paint ? (
        <>
          <Tabs values={["Brush", "Color", "Layers", "Paper"]} value={m.tab} choose={m.inspect} />
          {m.tab === "Brush" ? (
            <PaintPanel m={m} />
          ) : m.tab === "Layers" ? (
            <LayerList m={m} />
          ) : m.tab === "Color" ? (
            <Swatches m={m} />
          ) : (
            <section className="ph-part">
              <b>Paper</b>
              <div className="ph-paper">
                {Object.entries({
                  "Cold press": "#f4e8d4",
                  "Hot press": "#fffdf6",
                  Rough: "#cac0a2",
                  "Toned grey": "#989ba0",
                  Kraft: "#92603d",
                  "Canvas board": "#ece9e0",
                }).map(([name, fill]) => (
                  <Button
                    key={name}
                    onClick={() =>
                      m.update({ paper: fill, texture: name === "Rough" ? 75 : 38 }, name)
                    }
                  >
                    <i style={{ background: fill }} />
                    {name}
                  </Button>
                ))}
              </div>
              <Button onClick={() => m.run("Dry layer now")}>Dry this layer now</Button>
              <input
                type="color"
                aria-label="Paper color"
                value={m.p.paper}
                onChange={(e) => m.update({ paper: e.target.value }, "Paper color")}
              />
              <Slider
                name="Texture"
                value={m.p.texture}
                set={(v) => m.update({ texture: v }, "Changed paper")}
                unit="%"
              />
            </section>
          )}
        </>
      ) : (
        <>
          {m.editor ? (
            <Tabs
              values={["Inspector", "AI chat"]}
              value={m.chat ? "AI chat" : "Inspector"}
              choose={(v) => m.talk(v === "AI chat")}
            />
          ) : (
            <>
              <div className="ws-toolbar ph-subtabs">
                <Tabs
                  values={["Color", "Swatches"]}
                  value={colorPanel || "Color"}
                  choose={(v) => expand(colorPanel === v ? "" : v)}
                />
                <span className="ws-spacer" />
                <Tool
                  icon={ChevronDown}
                  label="Expand Color"
                  onClick={() => expand(colorPanel ? "" : "Color")}
                />
                <Tool icon={X} label="Hide panels" onClick={() => m.showPanel(false)} />
              </div>
              {colorPanel && <Swatches m={m} />}
            </>
          )}
          {m.chat ? (
            <Assistant m={m} />
          ) : (
            <>
              <div className="ws-toolbar ph-subtabs">
                <Tabs
                  values={
                    m.studio
                      ? ["Properties", "Adjustments", "Histogram"]
                      : ["Properties", "Adjustments"]
                  }
                  value={m.tab}
                  choose={m.inspect}
                />
                <span className="ws-spacer" />
                <Tool
                  label="Reset adjustments"
                  icon={RotateCcw}
                  onClick={() => m.run("Reset adjustments")}
                />
              </div>
              <div className="ph-properties">
                <Properties m={m} />
              </div>
              <LayerList m={m} />
            </>
          )}
        </>
      )}
    </aside>
  );
}
function Dialogs({ m }: Props) {
  const close = () => m.open("");
  const { modal } = m;
  if (!modal) return null;
  if (modal === "Export")
    return (
      <ExportDialog
        source={m.canvas}
        name={m.p.name}
        studio={m.studio}
        extra={m.saveFormat}
        close={close}
      />
    );
  const plain =
    modal.startsWith("About") || ["Search commands", "Keyboard shortcuts"].includes(modal);
  return (
    <Modal
      open
      onClose={close}
      title={modal}
      footer={
        <>
          <Button onClick={close}>{plain ? "Close" : "Cancel"}</Button>
          {!plain && (
            <Button variant="primary" onClick={m.submit}>
              Apply
            </Button>
          )}
        </>
      }
    >
      <div className="ph-form">
        {modal === "New document" && (
          <input
            aria-label="Document name"
            className="ws-input"
            placeholder="Untitled"
            value={m.input}
            onChange={(e) => m.enter(e.target.value)}
          />
        )}
        {modal.startsWith("About") ? (
          <p>
            {m.p.name} · {m.p.width} × {m.p.height}px · {m.p.layers.length} layers. Save the
            editable project to return to its layers and masks.
          </p>
        ) : modal === "Keyboard shortcuts" ? (
          <p>
            V Move · M Marquee · C Crop · B Brush · E Eraser · I Eyedropper · T Type · H Hand · Z
            Zoom · X Swap colors · [ ] Brush size. Alt-click sets a clone source. Ctrl / ⌘ Z undoes
            a change.
          </p>
        ) : ["Image size", "Canvas size", "New document"].includes(modal) ? (
          (["width", "height"] as const).map((k) => (
            <label key={k}>
              {k}
              <input
                className="ws-input"
                type="number"
                value={m.size[k]}
                onChange={(e) =>
                  m.resize({
                    ...m.size,
                    [k]: Math.max(1, Math.min(4096, Math.round(+e.target.value))),
                  })
                }
              />
            </label>
          ))
        ) : modal === "Reset example" ? (
          <p>Restore the original layers? Undo can recover the previous version.</p>
        ) : modal === "Edit text" ? (
          <textarea
            className="ws-input"
            aria-label="Layer text"
            value={m.input}
            onChange={(e) => m.enter(e.target.value)}
          />
        ) : (
          <input
            className="ws-input"
            aria-label={modal}
            value={m.input}
            onChange={(e) => m.enter(e.target.value)}
          />
        )}
        {modal === "Search commands" &&
          [...new Set(Object.values(m.menus).flat())]
            .filter(
              (v) => v !== "Search commands" && v.toLowerCase().includes(m.input.toLowerCase()),
            )
            .map((v) => (
              <Button
                key={v}
                variant="ghost"
                onClick={() => {
                  close();
                  m.run(v);
                }}
              >
                {v}
              </Button>
            ))}
      </div>
    </Modal>
  );
}
function Editor({ slug }: { slug: string }) {
  const m = usePhotoModel(slug);
  return (
    <>
      <Bar m={m} />
      <div
        className={
          "ws-split ph-layout " + (m.paint ? "ph-paint" : m.studio ? "ph-studio" : "ph-editor")
        }
      >
        <input
          hidden
          ref={m.file}
          type="file"
          accept=".imgstudio,.json,image/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void m.importFile(f);
            e.target.value = "";
          }}
        />
        {!m.paint && <Rail m={m} />}
        <div className="ph-content ws-column">
          {m.paint && <Rail m={m} />}
          {m.studio && <Options m={m} />}
          <div className="ws-split">
            <Viewport m={m} />
            {!m.paint && <Inspector m={m} />}
          </div>
        </div>
        {m.paint && <Inspector m={m} />}
      </div>
      {m.paint && (
        <div className="ws-status ph-bottom">
          {m.p.name} · {m.p.width} × {m.p.height} px · {m.l.title}
          <span>
            {m.brush} · {m.medium}
          </span>
          <span className="ws-spacer" />
          Ready
        </div>
      )}
      <Dialogs m={m} />
    </>
  );
}
export default function Photos({ slug }: { slug: string }) {
  return slug === "photo-development" ? <Development /> : <Editor slug={slug} />;
}
