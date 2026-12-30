import { useEffect, useState, Fragment } from "react";
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  Bold,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleHelp,
  Command,
  Copy,
  Download,
  Ellipsis,
  Frame,
  Grid2X2,
  Hand,
  ImagePlus,
  Info,
  Italic,
  LayoutPanelTop,
  Layers,
  Lock,
  Magnet,
  Maximize,
  MessageCircle,
  Minus,
  MousePointer2,
  Move,
  NotebookPen,
  PanelLeft,
  PanelRight,
  PanelsTopLeft,
  Pen,
  PenTool,
  Play,
  Plus,
  Redo2,
  Share2,
  Shapes,
  Square,
  Star,
  Timer,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  X,
  ZoomIn,
  type LucideIcon,
} from "lucide-react";
import { Button, Header, Menu, Tool } from "../ui";
import { ToolOptions } from "./design-extras";
import { edMenus, uiMenu } from "./design-operations";
import { Artwork } from "./design-art";
import { Dialogs, Inspector, LayersPanel, SelectBar, SocialPanel } from "./design-panels";
import { useEditor, type Editor } from "./design-model";
import Sites from "./design-site";
import "./design.css";

const tools: Record<string, LucideIcon> = {
  Move: MousePointer2,
  Frame: Frame,
  Rectangle: Square,
  Ellipse: Circle,
  Line: Minus,
  Pen: PenTool,
  Text: Type,
  Hand,
  Image: ImagePlus,
  "Image frame": ImagePlus,
  Commands: Command,
  Zoom: ZoomIn,
  "Direct selection": Move,
  Comment: MessageCircle,
  Guides: Grid2X2,
  Snap: Magnet,
};
const socialTabs: Record<string, LucideIcon> = {
  Design: LayoutPanelTop,
  Elements: Shapes,
  Text: Type,
  Uploads: Upload,
  Brand: Star,
  Draw: Pen,
  Projects: Layers,
};
function EditTools({ m }: { m: Editor }) {
  const names = m.studio
    ? ["Move", "Frame", "Rectangle", "Pen", "Text", "Comment"]
    : m.ui
      ? [
          "Move",
          "Frame",
          "Rectangle",
          "Ellipse",
          "Line",
          "Pen",
          "Text",
          "Hand",
          "Image",
          "Commands",
        ]
      : [
          "Move",
          "Direct selection",
          "Text",
          "Image frame",
          "Rectangle",
          "Ellipse",
          "Line",
          "Hand",
          "Zoom",
          "Guides",
          "Snap",
        ];
  return (
    <div className={m.editorial ? "ds-rail" : "ds-float"}>
      {names.map((n) => (
        <Fragment key={n}>
          <Tool
            key={n}
            icon={tools[n]}
            label={n}
            active={n === "Guides" ? m.guides : n === "Snap" ? m.snap : m.tool === n}
            onClick={() => m.clickTool(n)}
          />
          {m.studio && <ToolOptions m={m} name={n} />}
        </Fragment>
      ))}
      {m.studio && (
        <>
          <Tool label="Present" icon={Play} onClick={() => m.display(true)} />
          <Tool label="Quick actions" icon={Command} onClick={() => m.open("Quick actions")} />
        </>
      )}
    </div>
  );
}
function Mobile({ m }: { m: Editor }) {
  return (
    <div className="ds-mobile">
      {!m.editorial && (
        <Tool label="Toggle layers" icon={PanelLeft} onClick={() => m.side(!m.panel)} />
      )}
      <Tool label="Toggle inspector" icon={PanelRight} onClick={() => m.show(!m.right)} />
    </div>
  );
}
function Zoom({ m }: { m: Editor }) {
  return (
    <>
      <Tool label="Zoom out" icon={Minus} onClick={() => m.action("Zoom out")} />
      <Button
        variant="ghost"
        aria-label={m.ui ? "Fit design to canvas" : undefined}
        onClick={() => m.action("Fit")}
      >
        {Math.round((m.zoom * m.fit) / 100)}%
      </Button>
      <Tool label="Zoom in" icon={Plus} onClick={() => m.action("Zoom in")} />
    </>
  );
}
function Slides({ m }: { m: Editor }) {
  const selected = m.selected;
  return (
    <>
      <div className="ws-toolbar ds-textbar">
        <input
          type="color"
          aria-label="Text color"
          value={selected?.color || m.page.fill}
          onChange={(e) =>
            selected ? m.patch({ color: e.target.value }) : m.update({ fill: e.target.value })
          }
        />
        {selected?.kind === "Text" ? (
          <>
            <select
              aria-label="Font family"
              className="ws-input"
              value={selected?.font || "Inter"}
              onChange={(e) => m.patch({ font: e.target.value })}
            >
              {["Georgia", "Inter", "Arial", "Times New Roman", "monospace"].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <input
              type="number"
              aria-label="Font size"
              className="ws-input"
              value={Math.round(selected?.size || 24)}
              onChange={(e) => m.patch({ size: Math.max(1, +e.target.value) })}
            />
            <Tool
              icon={Bold}
              label="Bold"
              active={selected?.bold}
              onClick={() => m.action("Bold")}
            />
            <Tool
              icon={Italic}
              label="Italic"
              active={selected?.italic}
              onClick={() => m.action("Italic")}
            />
            <Menu
              label="Text alignment"
              trigger={<AlignLeft size={16} />}
              items={(["start", "middle", "end"] as const).map((v, i) => ({
                label: ["Left", "Center", "Right"][i],
                onClick: () => m.patch({ align: v }),
              }))}
            />
          </>
        ) : (
          <Button
            variant="ghost"
            onClick={() => {
              m.switchTab("Layers");
              m.side(true);
            }}
          >
            {selected?.kind || "Styles"}
          </Button>
        )}
        <span className="ws-divider" />
        {["Transparency", "Position"].map((n) => (
          <Button key={n} variant="ghost" disabled={!selected} onClick={() => m.open(n)}>
            {n}
          </Button>
        ))}
        <span className="ws-spacer" />
        <Tool
          icon={Copy}
          label="Duplicate (Ctrl+D)"
          disabled={!selected}
          onClick={() => m.action("Duplicate")}
        />
        <Tool
          icon={selected?.locked ? Lock : Unlock}
          label="Lock or unlock"
          disabled={!selected}
          onClick={() => m.action("Lock")}
        />
        <Tool
          icon={Trash2}
          label="Delete"
          disabled={!selected}
          onClick={() => m.action("Delete")}
        />
        <Menu
          label="More element actions"
          trigger={<Ellipsis size={16} />}
          items={m.menu(["Rename page", "Bring to front", "Send to back", "Copy", "Paste", "Hide"])}
        />
      </div>
      <div className="ds-page-top">
        <span>
          Page {m.index + 1} · {m.page.name}
        </span>
        <span className="ws-spacer" />
        <Tool
          label="Previous page"
          icon={ArrowUp}
          disabled={!m.index}
          onClick={() => m.navigate(m.index - 1)}
        />
        <Tool
          label="Next page"
          icon={ArrowDown}
          disabled={m.index === m.pages.length - 1}
          onClick={() => m.navigate(m.index + 1)}
        />
        <PageButtons m={m} />
      </div>
    </>
  );
}
function PageButtons({ m }: { m: Editor }) {
  return (
    <>
      <Tool icon={Copy} label="Duplicate page" onClick={() => m.addPage(true)} />
      <Tool
        label="Delete page"
        icon={Trash2}
        disabled={m.pages.length === 1}
        onClick={m.removePage}
      />
      <Tool label="Add page" icon={Plus} onClick={() => m.addPage()} />
    </>
  );
}
function Strip({ m }: { m: Editor }) {
  return (
    <div className="ds-strip">
      {m.pages.map((p, i) => (
        <button
          key={p.id}
          className={i === m.index ? "is-on" : ""}
          aria-label={m.social ? p.name : "Go to page " + (i + 1)}
          draggable={m.social}
          onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
          onDragOver={(e) => {
            if (m.social) e.preventDefault();
          }}
          onDrop={(e) => {
            if (!m.social) return;
            e.preventDefault();
            const from = Number(e.dataTransfer.getData("text/plain"));
            if (!m.pages[from]) return;
            const pages = m.pages.slice();
            pages.splice(i, 0, pages.splice(from, 1)[0]);
            m.set({ ...m.state, pages });
            m.navigate(i);
          }}
          onClick={() => m.navigate(i)}
        >
          <Artwork page={p} />
          <span>{i + 1}</span>
        </button>
      ))}
      {m.editorial ? (
        <>
          <span className="ws-spacer" />
          <PageButtons m={m} />
        </>
      ) : (
        <Tool icon={Plus} label="Add page" onClick={() => m.addPage()} />
      )}
    </div>
  );
}
function SocialStatus({ m }: { m: Editor }) {
  return (
    <div className="ws-status">
      <Button
        variant="ghost"
        onClick={() => {
          m.input(m.page.notes);
          m.open("Notes");
        }}
      >
        <NotebookPen size={15} />
        Notes
      </Button>
      <Button variant="ghost" onClick={() => m.open("Timing")}>
        <Timer size={15} />
        {m.pages.reduce((a, p) => a + p.seconds, 0)}s
      </Button>
      <Button
        aria-label="Move page earlier"
        variant="ghost"
        disabled={!m.index}
        onClick={() => m.reorder(-1)}
      >
        ← Page
      </Button>
      <Button
        aria-label="Move page later"
        variant="ghost"
        disabled={m.index >= m.pages.length - 1}
        onClick={() => m.reorder(1)}
      >
        Page →
      </Button>
      <span className="ws-spacer" />
      {m.index + 1} / {m.pages.length} pages
      <input
        type="range"
        aria-label="Zoom"
        min={25}
        max={300}
        value={m.zoom}
        onChange={(e) => m.scale(+e.target.value)}
      />
      <Button variant="ghost" onClick={() => m.action("Fit")}>
        {Math.round(0.65 * m.zoom)}%
      </Button>
      <Tool icon={Grid2X2} label="Page overview" onClick={() => m.open("Page overview")} />
      <Tool icon={Maximize} label="Full screen" onClick={() => m.display(true)} />
      <Tool
        icon={Info}
        label="Rendering information"
        onClick={() => m.open("Rendering information")}
      />
    </div>
  );
}
function SocialRail({ m }: { m: Editor }) {
  return (
    <>
      <div className="ds-rail ds-social-tabs">
        {Object.entries(socialTabs).map(([t, Icon]) => (
          <button
            key={t}
            className={m.panel && m.tab === t ? "is-on" : ""}
            onClick={() => {
              m.side(m.tab !== t || !m.panel);
              m.switchTab(t);
              if (t !== "Draw") m.pick("Move");
            }}
          >
            <Icon size={16} />
            {t}
          </button>
        ))}
        <span className="ws-spacer" />
        <Tool icon={CircleHelp} label="Help" onClick={() => m.open("Keyboard shortcuts")} />
      </div>
      {m.panel && <SocialPanel m={m} />}
    </>
  );
}
function Canvas({ m }: { m: Editor }) {
  const { editorial, social, studio, ui } = m;
  return (
    <div
      className={
        "ds-stage" +
        (m.outline ? " ds-outline" : "") +
        (m.grid ? " ds-grid" : "") +
        (m.parentRule ? " ds-rule" : "")
      }
      ref={m.canvas}
      onWheel={(e) => {
        if (m.ui || m.studio || e.ctrlKey)
          m.scale(Math.min(400, Math.max(20, m.zoom - Math.sign(e.deltaY) * 10)));
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) m.select("");
      }}
    >
      {m.rulers && !m.proof && (
        <>
          <div className="ds-ruler">
            {Array.from({ length: 32 }, (_, i) => (
              <span key={i * 50 - 50}>{i * 50 - 50}</span>
            ))}
          </div>
          <div className="ds-ruler ds-y">
            {Array.from({ length: 32 }, (_, i) => (
              <span key={i * 50 - 50}>{i * 50 - 50}</span>
            ))}
          </div>
        </>
      )}
      <div
        className="ds-fit"
        style={{
          aspectRatio: m.spread.reduce((sum, p) => sum + p.w / p.h, 0),
          transform: "translate(" + m.pan.x + "px," + m.pan.y + "px) scale(" + m.zoom / 100 + ")",
        }}
      >
        {ui && <span className="ds-caption">{m.page.layers[0]?.name}</span>}
        {m.spread.map((p) => (
          <div
            key={p.id}
            data-board={p.id}
            className={"ds-board " + (m.guides && editorial && !m.proof ? "ds-guides" : "")}
            style={{
              cursor: m.tool === "Move" ? "default" : m.tool === "Hand" ? "grab" : "crosshair",
            }}
            onPointerDown={(e) => m.start(e, p)}
            onPointerMove={m.moving}
            onPointerUp={m.end}
            onPointerCancel={m.cancel}
            onDoubleClick={m.editText}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              const target = (e.target as SVGElement).closest<SVGGElement>("[data-ds]");
              const layer = p.layers.find((l) => l.id === target?.dataset.ds);
              if (layer?.kind === "Comment") {
                e.preventDefault();
                m.focus(layer);
              }
            }}
          >
            <Artwork
              page={m.boardWithDraft(p)}
              selected={m.proof ? [] : m.selection.map((l) => l.id)}
              show={m.comments && !m.proof}
            />
          </div>
        ))}
      </div>
      {studio && <Mobile m={m} />}
      {(studio || ui) && <EditTools m={m} />}
      {ui && (
        <>
          <div className="ds-hint">Space to pan · Scroll to zoom</div>
          <div className="ds-zoom">
            <Zoom m={m} />
          </div>
        </>
      )}
      {social && (
        <Tool
          icon={MessageCircle}
          className="ds-comment"
          label="Open personal notes"
          onClick={() => {
            m.input(m.page.notes);
            m.open("Notes");
          }}
        />
      )}
    </div>
  );
}
function Present({ m }: { m: Editor }) {
  const [auto, toggle] = useState(false);
  useEffect(() => {
    if (!auto) return;
    const id = setTimeout(() => m.navigate((m.index + 1) % m.pages.length), m.page.seconds * 1000);
    return () => clearTimeout(id);
  }, [auto, m]);
  return (
    <div className="ds-present" role="dialog" aria-label="Presentation">
      <div className="ds-present-board" onPointerDown={(e) => m.start(e, m.page)}>
        <Artwork page={m.page} />
      </div>
      <div className="ws-toolbar">
        <Tool
          icon={ChevronLeft}
          label="Previous page"
          disabled={!m.index}
          onClick={() => m.navigate(m.index - 1)}
        />
        {m.index + 1} / {m.pages.length}
        <Tool
          icon={ChevronRight}
          label="Next page"
          disabled={m.index === m.pages.length - 1}
          onClick={() => m.navigate(m.index + 1)}
        />
        <Tool icon={Play} label="Auto play" active={auto} onClick={() => toggle(!auto)} />
        <Tool icon={X} label="Exit presentation" onClick={() => m.display(false)} />
      </div>
    </div>
  );
}
function Surface({ slug }: { slug: string }) {
  const m = useEditor(slug);
  const { studio, editorial, social, ui, title } = m;
  const exportButton = (
    <Button variant="primary" onClick={() => m.open("Export")}>
      <Download size={15} />
      Export
    </Button>
  );
  const present = (
    <Button variant={social ? "ghost" : "outline"} onClick={() => m.display(true)}>
      <Play size={15} />
      Present
    </Button>
  );
  return (
    <>
      <Header
        icon={studio ? Frame : editorial ? PanelsTopLeft : LayoutPanelTop}
        subtitle={
          editorial ? (
            Object.entries(edMenus).map(([k, v]) => <Menu key={k} trigger={k} items={m.menu(v)} />)
          ) : !ui ? (
            <input
              aria-label="Design name"
              value={title}
              onChange={(e) => m.set({ ...m.state, title: e.target.value })}
            />
          ) : undefined
        }
        undo={m.undo}
        redo={m.redo}
        hideHistory={social || ui}
        dirty={social && m.dirty ? true : undefined}
        actions={
          !ui && (
            <>
              {!editorial && present}
              {social && (
                <Button onClick={() => m.open("Share")}>
                  <Share2 size={14} />
                  Share
                </Button>
              )}
              {exportButton}
            </>
          )
        }
      />
      <div className={"ds-app ws-column ds-" + slug}>
        <input
          hidden
          type="file"
          accept=".json,.dstudio,.folio"
          aria-label="Open design file"
          ref={m.documentInput}
          onChange={(e) => {
            void m.openFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          type="file"
          hidden
          ref={m.file}
          accept="image/jpeg,image/webp,image/png,image/svg+xml"
          onChange={(e) => {
            m.upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {ui && (
          <div className="ws-toolbar">
            <Menu
              label="Design menu"
              trigger={
                <>
                  Design <ChevronDown size={14} />
                </>
              }
              items={m.menu(uiMenu)}
            />
            <span className="ws-divider" />
            <Tool icon={PanelLeft} label="Toggle layers panel" onClick={() => m.side(!m.panel)} />
            <span className="ds-muted">Workspace　/　</span>
            <button onClick={() => m.action("Rename")}>{title}</button>
            <span className="ws-spacer" />
            <small>{m.dirty ? "Unsaved" : "Saved"}</small>
            <Tool label="Present" icon={Play} onClick={() => m.display(true)} />
            {exportButton}
          </div>
        )}
        {social && (
          <div className="ws-toolbar">
            <Menu
              trigger="File"
              items={m.menu([
                "Create a new design",
                "Open designs",
                "Save a version",
                "Version history",
                "Import editable design",
                "Download",
                "Switch light / dark theme",
                "New page",
                "Rename",
                "Save",
                "Duplicate page",
                "Delete page",
                "Export",
                "Project JSON",
              ])}
            />
            <Button variant="ghost" onClick={() => m.open("Resize")}>
              Resize <ChevronDown size={14} />
            </Button>
            <span className="ws-divider" />
            <Tool label="Undo (Ctrl+Z)" icon={Undo2} disabled={!m.undo} onClick={m.undo} />
            <Tool label="Redo (Ctrl+Shift+Z)" icon={Redo2} disabled={!m.redo} onClick={m.redo} />
            <span className="ws-spacer" />
            <Tool
              label="Layers"
              icon={Layers}
              onClick={() => {
                m.switchTab("Layers");
                m.side(true);
              }}
            />
          </div>
        )}
        <div className="ws-split ds-frame">
          {social && <SocialRail m={m} />}
          {editorial && <EditTools m={m} />}
          {(studio || ui) && m.panel && <LayersPanel m={m} />}
          <div className="ws-column ds-work">
            {social && <Slides m={m} />}
            {ui && (
              <div className="ds-row ds-muted">
                {m.page.name}
                <span className="ws-spacer" />
                <Mobile m={m} />
              </div>
            )}
            {editorial && (
              <div className="ds-row">
                <SelectBar
                  tabs={["Layout", "Preview"]}
                  value={m.proof ? "Preview" : "Layout"}
                  active={(t) => {
                    m.proofing(t === "Preview");
                    m.select("");
                  }}
                />
                <span className="ws-spacer" />
                <Mobile m={m} />
              </div>
            )}
            <Canvas m={m} />
            {editorial && (
              <div className="ws-toolbar">
                <Button variant="ghost" onClick={() => m.action("Fit")}>
                  Fit spread
                </Button>
                <Zoom m={m} />
                <span className="ws-spacer" />
                <Tool
                  icon={ChevronLeft}
                  label="Previous spread"
                  disabled={!m.leftIndex}
                  onClick={() => m.turn(-1)}
                />
                {m.leftIndex + 1}
                {m.spread.length > 1 ? "–" + (m.leftIndex + 2) : ""} / {m.pages.length}
                <Tool
                  icon={ChevronRight}
                  label="Next spread"
                  disabled={m.leftIndex + m.spread.length === m.pages.length}
                  onClick={() => m.turn(1)}
                />
                <Tool icon={Maximize} label="Fit spread" onClick={() => m.action("Fit")} />
              </div>
            )}
            {(social || (editorial && m.strip)) && <Strip m={m} />}
            {social && <SocialStatus m={m} />}
          </div>
          {!social && m.right && <Inspector m={m} />}
        </div>
        <Dialogs m={m} />
        {m.preview && <Present m={m} />}
      </div>
    </>
  );
}
export default function Design({ slug }: { slug: string }) {
  return slug === "website-editing" ? <Sites /> : <Surface slug={slug} />;
}
