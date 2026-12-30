import { lazy, Suspense } from "react";
import {
  ArrowRight,
  Brush,
  ChartNoAxesGantt,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleHelp,
  Clock3,
  Copy,
  Cpu,
  Diamond,
  Download,
  Ellipsis,
  Eraser,
  FilePenLine,
  FlipHorizontal,
  Frame,
  Grid2x2,
  Hand,
  Hexagon,
  History,
  Image,
  Layers,
  Link2,
  Lock,
  Maximize2,
  Menu as MenuIcon,
  Minus,
  MousePointer2,
  MousePointer,
  PanelLeft,
  PanelRight,
  Pen,
  PenTool,
  Pencil,
  Pipette,
  Plus,
  Redo2,
  RotateCw,
  Save,
  Scale,
  Search,
  Shapes,
  Slash,
  SlidersHorizontal,
  Square,
  Star,
  StickyNote,
  Type,
  Undo2,
  Unlock,
  Vote,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import { Button, Tool, Menu, Header } from "../ui";
import {
  drawingKeys,
  linked,
  styled,
  transform,
  useCanvas,
  type CanvasModel,
} from "./drawing-engine";
import { Align, Dialogs, Geometry, Numeric, Paint, Panel, StyleBar, Tree } from "./drawing-panels";
import { Artwork } from "./drawing-art";
import "./drawing.css";

const Garment = lazy(() => import("./drawing-garment"));
const icons: Record<string, LucideIcon> = {
  Selection: MousePointer2,
  "Direct Selection": MousePointer,
  Pen: PenTool,
  Pencil,
  Type,
  Text: Type,
  Line: Minus,
  "Line Segment": Slash,
  Rectangle: Square,
  Ellipse: Circle,
  Polygon: Hexagon,
  Star,
  Brush,
  Paintbrush: Brush,
  Eraser,
  Gradient: FlipHorizontal,
  Eyedropper: Pipette,
  Artboard: Frame,
  Rotate: RotateCw,
  Hand,
  Zoom: Search,
  Scale,
  "Shape Builder": Shapes,
  Note: StickyNote,
  Shape: Shapes,
  Card: Frame,
  Vote,
  Connect: Link2,
  Diamond,
  Arrow: ArrowRight,
  Image,
};
const vectorTools = [
  "Selection",
  "Direct Selection",
  "Pen",
  "Pencil",
  "Text",
  "Line",
  "Rectangle",
  "Ellipse",
  "Polygon",
  "Star",
  "Brush",
  "Eraser",
  "Gradient",
  "Eyedropper",
  "Artboard",
  "Rotate",
  "Hand",
  "Zoom",
];
const illTools = [
  "Selection",
  "Direct Selection",
  "Pen",
  "Type",
  "Line Segment",
  "Rectangle",
  "Paintbrush",
  "Rotate",
  "Scale",
  "Shape Builder",
  "Gradient",
  "Eyedropper",
  "Artboard",
  "Hand",
  "Zoom",
];
const formats = [
  "Artboard as SVG",
  "All artwork as SVG",
  "Selection as SVG",
  "Artboard as PNG (2×)",
  "Document (.illustration.json)",
];
const extras: Record<string, string[]> = {
  Pen: ["Pen", "Add Anchor Point", "Delete Anchor Point", "Direct Selection"],
  Type: ["Type", "Text"],
  Rectangle: ["Rectangle", "Ellipse", "Polygon", "Star", "Diamond"],
  Paintbrush: ["Paintbrush", "Pencil"],
  Rotate: ["Rotate", "Reflect"],
};
const shortcuts: Record<string, string> = {
  Cut: "Ctrl+X",
  Copy: "Ctrl+C",
  Paste: "Ctrl+V",
  Open: "Ctrl+O",
  Save: "Ctrl+S",
  Group: "Ctrl+G",
  Ungroup: "Ctrl+Shift+G",
  "Lock Selection": "Ctrl+2",
  "Hide Selection": "Ctrl+3",
  "Search commands": "Alt+Q",
};
function menuItems(m: CanvasModel): Record<string, string[]> {
  return {
    File: m.white
      ? ["Open board JSON", "Save board JSON", "Export SVG"]
      : m.illustration
        ? ["New", "Open", "Save", "Place SVG", ...formats]
        : ["New", "Open", "Save", "Export", "Image", "Reset example"],
    Edit: m.white
      ? ["Undo", "Redo", "Cut", "Copy", "Paste", "Duplicate", "Delete", "Clear board"]
      : [
          "Undo",
          "Redo",
          "Cut",
          "Copy",
          "Paste",
          "Paste in Front",
          "Paste in Place",
          "Duplicate",
          "Delete",
          "Edit text",
          "Search commands",
        ],
    Object: [
      "Bring to front",
      "Send to back",
      "Rotate 90°",
      "Flip horizontal",
      "Flip vertical",
      "Group",
      "Ungroup",
      "Lock Selection",
      "Unlock All",
      "Hide Selection",
      "Show All",
      "Expand Shape",
      "Pathfinder",
    ],
    Type: ["Text", "Edit text", "Properties"],
    Path: [
      "Join paths",
      "Offset Path",
      "Simplify path",
      "Reverse Path Direction",
      "Unite",
      "Minus Front",
      "Intersect",
      "Exclude",
      "Divide",
    ],
    Select: [
      "Select all",
      "All on active artboard",
      "Deselect",
      "Inverse",
      "Same fill color",
      "Same stroke color",
    ],
    Effect: ["Drop shadow", "Outer glow", "Blur"],
    View: [
      "Outline",
      "Zoom in",
      "Zoom out",
      "Fit artboard in window",
      "Fit all",
      "Actual size",
      "Zoom to selection",
      "Rulers",
      "Grid",
      "Previous Artboard",
      "Next Artboard",
    ],
    Window: m.vector
      ? ["Inspector", "Layers", "History", "AI chat", "Artboards", "Pathfinder", "Libraries"]
      : ["Properties", "Layers", "Artboards", "Libraries"],
    Help: ["Search commands", "Keyboard shortcuts", "Renderer diagnostics"],
  };
}
function menu(m: CanvasModel, name: string, items: string[]) {
  const values = items.filter((c) => c !== "History" || m.vector);
  return (
    <Menu
      key={name}
      trigger={
        <>
          {name}
          {m.white && <ChevronDown size={14} />}
        </>
      }
      items={values.map((label) => ({
        label,
        shortcut: shortcuts[label],
        checked:
          label === "Outline"
            ? m.outline
            : label === "Grid"
              ? m.snap
              : label === "Rulers"
                ? m.rulers
                : undefined,
        onClick: () => m.command(label),
        disabled:
          ([
            "Cut",
            "Copy",
            "Selection as SVG",
            "Group",
            "Ungroup",
            "Lock Selection",
            "Hide Selection",
            "Expand Shape",
            "Same fill color",
            "Same stroke color",
            "Zoom to selection",
            "Edit text",
            "Duplicate",
            "Delete",
            "Rotate 90°",
            "Flip horizontal",
            "Flip vertical",
            "Blur",
            "Outer glow",
            "Drop shadow",
          ].includes(label) &&
            !m.chosen) ||
          (label === "Simplify path" && !m.chosen?.points) ||
          (label === "Undo" && !m.history.undo) ||
          (label === "Redo" && !m.history.redo),
      }))}
    />
  );
}
function ToolRow({ m, items }: { m: CanvasModel; items: string[] }) {
  return (
    <>
      {items.map((t, i) => {
        const Icon = icons[t];
        const label =
          m.white && t === "Selection" ? "Select tool" : m.white && t === "Hand" ? "Pan tool" : t;
        if (m.white && i > 1)
          return (
            <Button
              key={t}
              variant="ghost"
              className={m.tool === t ? "dw-active" : ""}
              onClick={() => m.toolChange(t)}
            >
              <Icon size={15} />
              {t}
            </Button>
          );
        const tool = (
          <button
            key={t}
            type="button"
            className="ws-tool"
            title={label}
            aria-label={label}
            aria-pressed={m.tool === t}
            onClick={() => (t === "Shape Builder" ? m.command("Shape Builder") : m.toolChange(t))}
          >
            <Icon size={15} />
            {m.drawing && i > 0 && <small>{i % 10}</small>}
          </button>
        );
        if (!m.illustration || !extras[t]) return tool;
        return (
          <span className="dw-fly" key={t}>
            {tool}
            <Menu
              label={"More " + t + " tools"}
              trigger="◢"
              items={extras[t].map((option) => ({
                label: option,
                onClick: () => m.toolChange(option),
                checked: m.tool === option,
              }))}
            />
          </span>
        );
      })}
    </>
  );
}
function ToolStrip({ m }: { m: CanvasModel }) {
  return (
    <aside className="dw-tools">
      <ToolRow m={m} items={m.vector ? vectorTools : illTools} />
      {m.vector ? (
        <>
          <Tool label="Duplicate" icon={Copy} disabled={!m.chosen} onClick={m.duplicate} />
          <Tool
            label="Show grid"
            icon={Grid2x2}
            active={m.snap}
            onClick={() => m.showGrid(!m.snap)}
          />
        </>
      ) : (
        <>
          <input
            type="color"
            aria-label="Active fill"
            value={m.fill}
            onChange={(e) => {
              m.setFill(e.target.value);
              if (m.chosen) m.patch({ fill: e.target.value, gradient: undefined });
            }}
          />
          <Menu
            label="More shapes"
            trigger={<Ellipsis size={14} />}
            items={[
              "Ellipse",
              "Star",
              "Diamond",
              "Polygon",
              "Pencil",
              "Eraser",
              "Swap Fill and Stroke",
              "Default Fill and Stroke",
              "None",
            ].map((label) => ({
              label,
              onClick: () =>
                label.includes("Stroke") || label === "None"
                  ? m.command(label)
                  : m.toolChange(label),
            }))}
          />
        </>
      )}
    </aside>
  );
}
function Canvas({ m }: { m: CanvasModel }) {
  const { ref, actual, selected, drawing, vector, illustration, white } = m;
  return (
    <div className="dw-wrap ws-column">
      {vector && (
        <div className="ws-toolbar">
          <b>{m.artboard?.text}</b>
          <span className="ws-spacer" />
          {selected.length} selected
        </div>
      )}
      <div
        className={
          "dw-stage " +
          (m.rulers && (illustration || vector) ? "dw-rulers " : "") +
          (m.snap ? "dw-gridbg" : "")
        }
      >
        {m.rulers && (illustration || vector) && (
          <>
            <button
              className="dw-unit"
              type="button"
              title="Hide rulers"
              onClick={() => m.rule(false)}
            >
              pt
            </button>
            <div className="dw-ruler">
              {Array.from({ length: 17 }, (_, i) => (i - 2) * (vector ? 200 : 100)).map((n) => (
                <span key={n}>{n}</span>
              ))}
            </div>
            <div className="dw-ruler dw-vertical">
              {Array.from({ length: 17 }, (_, i) => i * (vector ? 200 : 100)).map((n) => (
                <span key={n}>{n}</span>
              ))}
            </div>
          </>
        )}
        <svg
          ref={ref}
          viewBox={m.view}
          className={"dw-canvas" + (m.outline ? " dw-outline" : "")}
          aria-label="Drawing canvas"
          tabIndex={0}
          role="application"
          style={{
            backgroundColor: drawing ? m.board.background : undefined,
            cursor:
              m.tool === "Hand"
                ? "grab"
                : m.tool === "Zoom"
                  ? "zoom-in"
                  : m.tool.includes("Selection")
                    ? "default"
                    : "crosshair",
          }}
          onPointerDown={m.down}
          onPointerMove={m.motion}
          onPointerUp={m.up}
          onPointerCancel={m.up}
          onDoubleClick={m.dbl}
          onWheel={(e) => {
            if (!e.ctrlKey) m.zoomTo(m.zoom * (e.deltaY > 0 ? 0.9 : 1.1));
          }}
        >
          <defs>
            <marker
              id="dw-end"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path d="M1 1L9 5L1 9" fill="none" stroke="#525868" strokeWidth="1.5" />
            </marker>
          </defs>
          {actual
            .filter((n) => !n.hidden)
            .map((n) => {
              const p = linked(n, actual);
              return (
                <g
                  data-piece={p.id}
                  role={white ? "button" : undefined}
                  tabIndex={white ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (white && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      e.stopPropagation();
                      m.select([p.id]);
                    }
                  }}
                  aria-label={p.text || p.kind}
                  key={p.id}
                  transform={transform(p)}
                  style={styled(p)}
                >
                  <Artwork p={p} white={white} hand={drawing} />
                </g>
              );
            })}
          {actual
            .filter((n) => !n.hidden && selected.includes(n.id))
            .map((p) => (
              <g
                data-overlay="selection"
                key={p.id}
                transform={transform(p)}
                stroke="#3673fb"
                fill="white"
                strokeWidth=".9"
              >
                {m.tool === "Direct Selection" &&
                  p.points?.map(([x, y], i) => (
                    <circle
                      key={x + "-" + y + "-" + i.toString()}
                      cx={x}
                      cy={y}
                      r="3.5"
                      data-point={i}
                      style={{ cursor: "crosshair" }}
                    />
                  ))}
                <rect
                  width={Math.abs(p.w)}
                  height={Math.abs(p.h)}
                  fill="none"
                  pointerEvents="none"
                />
                {[0, 0.5, 1].flatMap((x) =>
                  [0, 0.5, 1].map((y) =>
                    x === 0.5 && y === 0.5 ? null : (
                      <rect
                        key={x + "-" + y}
                        x={p.w * x - 3.5}
                        y={p.h * y - 3.5}
                        width="7"
                        height="7"
                        data-resize={x + "," + y}
                        style={{
                          cursor:
                            x === 0.5
                              ? "ns-resize"
                              : y === 0.5
                                ? "ew-resize"
                                : x === y
                                  ? "nwse-resize"
                                  : "nesw-resize",
                        }}
                      />
                    ),
                  ),
                )}
              </g>
            ))}
        </svg>
        {drawing && <DrawingControls m={m} />}
        {(drawing || white) && <StyleBar m={m} />}
      </div>
      {vector && (
        <div className="ws-status">
          <select
            className="ws-input"
            aria-label="Active artboard"
            value={m.artboard?.id}
            onChange={(e) => m.fitBoard(m.boards.find((n) => n.id === e.target.value)!)}
          >
            {m.boards.map((n) => (
              <option key={n.id} value={n.id}>
                {n.text}
              </option>
            ))}
          </select>
          <span className="ws-spacer" />
          <Zoom m={m} />
        </div>
      )}
    </div>
  );
}
function DrawingControls({ m }: { m: CanvasModel }) {
  if (m.zen)
    return (
      <Button className="dw-file" onClick={() => m.quiet(false)}>
        Exit zen mode
      </Button>
    );
  return (
    <>
      <div className="dw-file">
        <Menu
          label="Canvas actions"
          trigger={<MenuIcon size={16} />}
          items={[
            "Open a file",
            "Export",
            "Save",
            "Background",
            "Libraries",
            "Grid",
            "Layers",
            "Clear board",
            "Zen mode",
            "Keyboard shortcuts",
          ].map((label) => ({ label, onClick: () => m.command(label) }))}
        />
      </div>
      <div className="dw-dock ws-toolbar">
        <Tool
          label="Keep tool active"
          icon={m.pinned ? Lock : Unlock}
          active={m.pinned}
          onClick={() => m.pin(!m.pinned)}
        />
        <span className="ws-divider" />
        <ToolRow m={m} items={["Hand", ...drawingKeys]} />
        <span className="ws-divider" />
        <Menu
          label="More tools"
          trigger={<Shapes size={15} />}
          items={["Star", "Polygon", "Note", "Card", "Pen"].map((label) => ({
            label,
            onClick: () => m.toolChange(label),
          }))}
        />
      </div>
      <div className="dw-draw-bottom">
        <Zoom m={m} />
        <Tool label="Undo" icon={Undo2} onClick={m.history.undo} disabled={!m.history.undo} />
        <Tool label="Redo" icon={Redo2} onClick={m.history.redo} disabled={!m.history.redo} />
        <span className="ws-spacer" />
        <Tool label="Help" icon={CircleHelp} onClick={() => m.open("Keyboard shortcuts")} />
      </div>
    </>
  );
}
function Zoom({ m }: { m: CanvasModel }) {
  const basic = m.drawing || m.illustration;
  const b = Math.max(0, m.boards.indexOf(m.artboard));
  return (
    <>
      <Tool icon={basic ? Minus : ZoomOut} label="Zoom out" onClick={() => m.command("Zoom out")} />
      {m.illustration && (
        <input
          type="range"
          aria-label="Zoom"
          min="5"
          max="250"
          value={m.zoom}
          onChange={(e) => m.zoomTo(+e.target.value)}
        />
      )}
      <button type="button" title="Reset zoom" onClick={m.fit}>
        {m.zoom}%
      </button>
      <Tool icon={basic ? Plus : ZoomIn} label="Zoom in" onClick={() => m.command("Zoom in")} />
      {!m.drawing && (
        <Button
          variant="ghost"
          aria-label={m.white ? "Fit board" : "Fit all artboards"}
          onClick={m.fit}
        >
          <Maximize2 size={14} />
          {m.white && "Fit board"}
        </Button>
      )}
      {m.illustration && m.artboard && (
        <>
          <Tool
            icon={ChevronLeft}
            label="Previous artboard"
            onClick={() => m.fitBoard(m.boards[(b + m.boards.length - 1) % m.boards.length])}
          />
          {m.artboard.text} {b + 1}/{m.boards.length}
          <Tool
            icon={ChevronRight}
            label="Next artboard"
            onClick={() => m.fitBoard(m.boards[(b + 1) % m.boards.length])}
          />
          <span className="ws-divider" />
          {m.tool}
        </>
      )}
    </>
  );
}
function VectorSide({ m }: { m: CanvasModel }) {
  return (
    <div className="dw-side">
      <Tool icon={SlidersHorizontal} label="Properties panel" onClick={() => m.show("Inspector")} />
      <Tool icon={Layers} label="Layers panel" onClick={() => m.show("Layers")} />
      <Tool icon={History} label="History panel" onClick={() => m.show("History")} />
      <Tool
        icon={Type}
        label="Character settings"
        onClick={() => {
          m.select([m.nodes.find((n) => n.kind === "Text")?.id || ""]);
          m.show("Inspector");
        }}
      />
      <Tool icon={Grid2x2} label="Color swatches" onClick={() => m.show("Libraries")} />
      <Tool
        icon={ChartNoAxesGantt}
        label="Pathfinder settings"
        onClick={() => m.show("Pathfinder")}
      />
      <span className="ws-spacer" />
      <Tool
        icon={Cpu}
        label="Renderer diagnostics"
        onClick={() => m.open("Renderer diagnostics")}
      />
    </div>
  );
}
function Editor({ slug }: { slug: string }) {
  const m = useCanvas(slug);
  const { vector, illustration, white, drawing, history } = m;
  const editor = illustration || vector;
  const allMenus = illustration
    ? ["File", "Edit", "Object", "Path", "Select", "Effect", "View", "Window", "Help"]
    : vector
      ? ["File", "Edit", "Object", "Type", "Select", "View", "Window", "Help"]
      : ["File", "Edit"];
  const menus = menuItems(m);
  const commands = Array.from(
    new Set([
      ...allMenus.flatMap((n) => menus[n]),
      "Rectangle",
      "Ellipse",
      "Pen",
      "Star",
      "Line",
      "Artboard",
      "Text",
    ]),
  );
  const actions = editor ? (
    <>
      <Button
        className="dw-find"
        variant="ghost"
        aria-label="Search commands"
        onClick={() => m.command("Search commands")}
      >
        <Search size={16} />
        {illustration && <span>Search commands and tools　Alt+Q</span>}
      </Button>
      {illustration && <Tool label="Save" icon={Save} onClick={history.save} />}
      {illustration ? (
        <span className="dw-export">
          <Menu
            label="Export"
            trigger={
              <>
                <Download size={15} />
                Export
                <ChevronDown size={14} />
              </>
            }
            items={formats.map((label) => ({
              label,
              disabled: label === "Selection as SVG" && !m.chosen,
              onClick: () => m.command(label),
            }))}
          />
        </span>
      ) : (
        <Button variant="primary" onClick={() => m.open("Export")}>
          <Download size={15} />
          Export
        </Button>
      )}
    </>
  ) : drawing ? (
    <>
      <Tool icon={PanelLeft} label="Boards" onClick={() => m.setTree(!m.tree)} />
      <Tool label="Version history" icon={Clock3} onClick={() => m.open("Version history")} />
      <Menu
        label="Board file"
        trigger={<Download size={15} />}
        items={["Open a file", "Copy board link", ".excalidraw file", "PNG image", "SVG image"].map(
          (label) => ({ label, onClick: () => m.command(label) }),
        )}
      />
      <Button variant="primary" onClick={() => m.command("New board")}>
        <Plus size={15} />
        New board
      </Button>
    </>
  ) : null;
  const name = (
    <input
      className="dw-title"
      aria-label="Project title"
      value={m.board.name}
      onChange={(e) => m.event({ sheets: [{ ...m.board, name: e.target.value }] }, "Rename")}
    />
  );
  return (
    <>
      <Header
        title={vector ? "Studio Vector" : undefined}
        icon={illustration ? Pen : vector ? PenTool : white ? Shapes : FilePenLine}
        undo={history.undo}
        redo={history.redo}
        hideHistory={!editor}
        actions={actions}
        subtitle={
          illustration
            ? name
            : drawing
              ? m.board.name + "　" + (history.dirty ? "Edited" : "Saved")
              : undefined
        }
      />
      <div className={"ws-column dw-app dw-" + slug} onKeyDown={m.key}>
        <input
          hidden
          type="file"
          accept=".json,.excalidraw,image/jpeg,image/webp,image/png,image/svg+xml"
          ref={m.file}
          onChange={(e) => {
            if (e.target.files?.[0]) m.importFile(e.target.files[0]);
            e.target.value = "";
          }}
        />
        {!drawing && (
          <div className="ws-toolbar dw-menu">
            {allMenus.map((n) => menu(m, n, menus[n]))}
            {white && name}
            <span className="ws-spacer" />
            {white ? (
              <Button
                onClick={() => {
                  history.save();
                  m.exportFile("JSON");
                }}
              >
                <Download size={14} />
                Save board
              </Button>
            ) : (
              <Tool
                label="Toggle inspector"
                icon={PanelRight}
                onClick={() => m.show(m.panel ? "" : vector ? "Inspector" : "Properties")}
              />
            )}
          </div>
        )}
        {illustration && (
          <div className="ws-toolbar dw-info">
            <b>{m.chosen?.kind || "No selection"}</b>
            <span className="ws-divider" />
            <Paint m={m} field="fill" />
            <Paint m={m} field="stroke" />
            <Numeric m={m} title="Weight" field="weight" />
            <Numeric m={m} title="Opacity" field="opacity" unit="%" />
            <span className="ws-divider" />
            <Geometry m={m} />
            <Align m={m} />
          </div>
        )}
        {white && (
          <div className="ws-toolbar">
            <ToolRow
              m={m}
              items={[
                "Selection",
                "Hand",
                "Note",
                "Shape",
                "Text",
                "Card",
                "Connect",
                "Pen",
                "Vote",
              ]}
            />
            <span className="ws-spacer" />
            <Button variant="ghost" onClick={() => m.show(m.panel ? "" : "Layers")}>
              <Layers size={15} />
              Layers
            </Button>
          </div>
        )}
        <div className="ws-split dw-work">
          {drawing && m.tree && !m.zen && <Tree m={m} />}
          {editor && <ToolStrip m={m} />}
          <Canvas m={m} />
          {vector && <VectorSide m={m} />}
          {!m.zen && <Panel m={m} />}
        </div>
        {(illustration || white) && (
          <div className="ws-status">
            <Zoom m={m} />
            <span className="ws-spacer" />
            {white
              ? m.nodes.length +
                " objects · " +
                m.nodes.reduce((a, n) => a + (n.votes || 0), 0) +
                " votes"
              : m.selected.length + " selected"}
          </div>
        )}
        <Dialogs m={m} commands={commands} />
      </div>
    </>
  );
}
export default function Drawing({ slug }: { slug: string }) {
  return slug === "garment-design" ? (
    <Suspense fallback={<div className="ws-status">Loading garment…</div>}>
      <Garment />
    </Suspense>
  ) : (
    <Editor slug={slug} />
  );
}
