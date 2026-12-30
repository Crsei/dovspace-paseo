import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  BadgeCheck,
  BookOpen,
  BookText,
  ChevronDown,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  FilePenLine,
  FileText,
  FileType,
  Globe,
  GripVertical,
  Languages,
  Maximize,
  MessageSquare,
  MessagesSquare,
  Minus,
  PanelLeft,
  PanelRight,
  PanelRightClose,
  Pencil,
  Plus,
  UsersRound,
} from "lucide-react";
import { Header, Button, Tool, Menu } from "../ui";
import { InkOverlay, Ruler } from "./writing-ink";
import { Ribbon, Toolbar, TableTools } from "./writing-ribbon";
import { useWriting, modeOptions, type WritingModel } from "./writing-model";
import {
  Documents,
  Outline,
  Navigation,
  Comments,
  Assistant,
  Team,
  WritingDialog,
} from "./writing-panels";
import "./writing.css";

function RevisionControls({ m }: { m: WritingModel }) {
  const comments = (
    <Button
      aria-label={m.ai ? "Comments" : "Revisions and comments"}
      variant="ghost"
      onClick={() =>
        m.word ? m.show(m.panel === "Changes" ? "Annotations" : "Changes") : m.run("Show comments")
      }
    >
      {m.ai ? <MessageSquare size={15} /> : <MessagesSquare size={15} />}
      <span>Comments</span>
    </Button>
  );
  const modes = (
    <Menu
      trigger={
        <>
          {m.ai ? <BookOpen size={15} /> : <Pencil size={15} />}
          <span>{m.mode}</span>
          {!m.ai && <ChevronDown size={14} />}
        </>
      }
      label={m.ai ? m.mode : "Mode: " + m.mode}
      items={(m.ai ? ["Editing", "Reading"] : modeOptions).map((k) => ({
        label: k,
        checked: m.mode === k,
        onClick: () => m.changeMode(k),
      }))}
    />
  );
  return (
    <div className="wr-revisions">
      {m.ai ? (
        <>
          {comments}
          {modes}
        </>
      ) : (
        <>
          {modes}
          {comments}
        </>
      )}
    </div>
  );
}
function Status({ m }: { m: WritingModel }) {
  const { stats, ai, team, word, online, page, run, zoom, doc } = m;
  const count = stats.words.toLocaleString("en-US") + " words";
  if (!m.ribbon)
    return (
      <div className="ws-status">
        {team ? (
          <Button
            variant="ghost"
            aria-label={online ? "Go offline" : "Reconnect"}
            onClick={m.reconnect}
          >
            {online ? <Cloud size={16} /> : <CloudOff size={16} />}
            {online ? "Live · 3 others here" : "Offline · " + m.offline + " changes waiting"}
          </Button>
        ) : (
          <span>
            {doc.status} · Edited {doc.time}
          </span>
        )}
        <span className="ws-spacer" />
        {count}
        <span>{stats.chars.toLocaleString("en-US")} characters</span>
        <span>{stats.minutes} min read</span>
      </div>
    );
  return (
    <div className="ws-status wr-bottom">
      <Menu
        trigger={"Page " + page + " of " + stats.pages}
        items={Array.from({ length: stats.pages }, (_, i) => ({
          label: "Page " + (i + 1),
          checked: page === i + 1,
          onClick: () => m.toPage(i + 1),
        }))}
      />
      <button type="button" onClick={() => run("Word count")}>
        {count}
      </button>
      <Menu
        trigger={
          <>
            {ai && <Languages size={16} />}
            {m.lang}
          </>
        }
        items={["English (US)", "English (UK)", "Français", "Deutsch", "Español"].map((k) => ({
          label: k,
          checked: k === m.lang,
          onClick: () => m.language(k),
        }))}
      />
      {word && (
        <button type="button" onClick={() => run("Track changes")}>
          Track Changes: {m.track ? "On" : "Off"}
        </button>
      )}
      <span className="ws-spacer" />
      {ai ? (
        <>
          <Tool
            icon={Maximize}
            label="Focus mode"
            active={!m.panel}
            onClick={() => m.show(m.panel ? "" : "AI chat")}
          />
          <Tool
            icon={FilePenLine}
            label="Editing mode"
            active={!m.readOnly}
            onClick={() => run("Print layout")}
          />
          <Tool
            icon={BookOpen}
            label="Reading mode"
            active={m.readOnly}
            onClick={() => run("Read mode")}
          />
        </>
      ) : (
        <>
          <Tool
            icon={BookOpen}
            label="Read Mode"
            active={m.readOnly}
            onClick={() => run("Read mode")}
          />
          <Tool
            icon={FileText}
            label="Print Layout"
            active={m.layout === "Print layout"}
            onClick={() => run("Print layout")}
          />
          <Tool
            icon={Globe}
            label="Web Layout"
            active={m.layout === "Web layout"}
            onClick={() => run("Web layout")}
          />
        </>
      )}
      <Tool icon={Minus} label="Zoom out" onClick={() => run("Zoom out")} />
      <input
        aria-label="Zoom"
        type="range"
        min={30}
        max={200}
        value={zoom}
        step={5}
        onChange={(e) => m.run("Set zoom", e.target.value)}
      />
      <Tool icon={Plus} label="Zoom in" onClick={() => run("Zoom in")} />
      <button type="button" aria-label="Fit page to width" onClick={() => run("Fit width")}>
        {zoom}%
      </button>
    </div>
  );
}

function WikiHeading({ m }: { m: WritingModel }) {
  const { doc } = m;
  return (
    <div className="wr-trail">
      {doc.folder}
      <ChevronRight size={13} />
      <strong>{doc.title}</strong>
      <span className="ws-spacer" />
      <span className="wr-verified">
        {doc.status === "Verified" && <BadgeCheck size={14} />}
        {doc.status}
      </span>
      <span className="wr-author-meta">
        <i>LF</i>Lena Fischer · Updated {doc.time}
      </span>
    </div>
  );
}
function Paper({ m }: { m: WritingModel }) {
  const { ai, word, ribbon, wiki, root, doc, scroll, zoom, readOnly, panel } = m;
  const [hover, target] = useState<HTMLElement | null>(null);
  const dragBlock = useRef<HTMLElement | null>(null);
  const [turning, turn] = useState(false);
  const [dragY, moveDrag] = useState<number>();
  const [bubble, locate] = useState({ top: 0, left: 0 });
  useEffect(() => {
    if (!wiki || !m.selection) return;
    const range = m.savedRange.current,
      container = root.current?.parentElement;
    if (!range || !container) return;
    const box = range.getBoundingClientRect(),
      paper = container.getBoundingClientRect();
    locate({
      top: box.top - paper.top - 48,
      left: Math.min(Math.max(0, box.left - paper.left), Math.max(0, paper.width - 350)),
    });
  }, [wiki, m.selection, m.savedRange, root]);

  const [y, at] = useState(0);
  const widths: Record<string, number[]> = {
    A5: [560, 794],
    Letter: [816, 1056],
    A4: [794, 1123],
    Legal: [816, 1344],
  };
  const size = widths[m.paperSize][m.wide ? 1 : 0];
  const include = word && panel === "Annotations";
  const paperStyle = {
    "--wr-size": size + "px",
    "--wr-zoom": zoom / 100,
    "--wr-margin": m.margins + "px",
    "--wr-paper": m.paper || undefined,
    "--wr-ink": m.paper ? "#181818" : undefined,
  } as CSSProperties;
  function modifyBlock(op: string) {
    if (!hover || !root.current?.contains(hover)) return;
    if (op === "Turn into") {
      turn(true);
      return;
    }
    if (op.startsWith("as:")) {
      const tag = op.slice(3);
      const node = document.createElement(tag);
      node.append(...hover.childNodes);
      hover.replaceWith(node);
      target(node);
      turn(false);
    }
    if (op === "Duplicate") hover.after(hover.cloneNode(true));
    if (op === "Delete") {
      hover.remove();
      target(null);
    }
    if (op === "Move up") hover.previousElementSibling?.before(hover);
    if (op === "Move down") hover.nextElementSibling?.after(hover);
    if (op === "Add paragraph") {
      const p = document.createElement("p");
      p.append(document.createElement("br"));
      hover.after(p);
      root.current.focus();
      window.getSelection()?.collapse(p, 0);
    }
    if (op === "Turn into heading" || op === "Turn into text") {
      const el = document.createElement(op === "Turn into heading" ? "h2" : "p");
      el.textContent = hover.textContent;
      hover.replaceWith(el);
      target(el);
    }
    m.commit();
  }
  return (
    <div className="ws-column ws-spacer" style={paperStyle}>
      {ai && (
        <div className="ws-toolbar wr-document-name">
          <input
            aria-label="Document name"
            value={doc.title}
            onChange={(e) => m.patch({ title: e.target.value })}
          />
          <span>/　Document</span>
          <span className="ws-spacer" />
          <Tool
            label={panel ? "Hide document panel" : "Show document panel"}
            icon={PanelRightClose}
            onClick={() => m.show(panel ? "" : "AI chat")}
          />
        </div>
      )}
      <div
        ref={scroll}
        className={
          "ws-scroll wr-scroll " +
          (include ? "wr-with-notes " : "") +
          (m.layout === "Web layout" ? "wr-web" : "")
        }
        onScroll={m.onScroll}
      >
        <div className="wr-page-wrap">
          {ribbon && m.ruler && <Ruler m={m} width={size} />}
          <div
            className={"wr-paper " + (m.border ? "wr-bordered" : "")}
            data-markup={m.display}
            data-numbers={m.showNumbers}
            data-different={m.different}
            onMouseLeave={(e) => {
              if (!e.currentTarget.querySelector("[aria-expanded=true]") && !turning) target(null);
            }}
          >
            {wiki && <WikiHeading m={m} />}
            {wiki && (
              <div className={"wr-block " + (hover ? "wr-visible" : "")} style={{ top: y }}>
                <Tool
                  label="Add block below"
                  icon={Plus}
                  onClick={() => modifyBlock("Add paragraph")}
                />
                <span
                  draggable
                  onDragStart={(e) => {
                    dragBlock.current = hover;
                    e.dataTransfer.setData("text/plain", hover?.textContent || "");
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    dragBlock.current = null;
                    moveDrag(undefined);
                  }}
                >
                  <Menu
                    label="Block actions, or drag to move"
                    trigger={<GripVertical size={16} />}
                    items={["Turn into", "Move up", "Move down", "Duplicate", "Delete"].map(
                      (op) => ({ label: op, onClick: () => modifyBlock(op) }),
                    )}
                  />
                </span>
                {turning && (
                  <div className="wr-turn">
                    {Object.entries({
                      p: "Paragraph",
                      h1: "Heading 1",
                      h2: "Heading 2",
                      h3: "Heading 3",
                      blockquote: "Quote",
                      pre: "Code block",
                    }).map(([tag, name]) => (
                      <Button variant="ghost" key={tag} onClick={() => modifyBlock("as:" + tag)}>
                        {name}
                      </Button>
                    ))}
                    <Button onClick={() => turn(false)}>Cancel</Button>
                  </div>
                )}
              </div>
            )}
            {wiki && m.selection && (
              <div className="wr-float wr-selection" style={bubble}>
                <Toolbar m={m} active={m.active} run={m.run} style={m.style} />
              </div>
            )}
            {dragY !== undefined && <div className="wr-drop" style={{ top: dragY }} />}
            <div
              ref={root}
              contentEditable={!readOnly}
              spellCheck={m.spell}
              lang={
                (
                  {
                    "English (US)": "en-US",
                    "English (UK)": "en-GB",
                    Français: "fr",
                    Deutsch: "de",
                    Español: "es",
                  } as Record<string, string>
                )[m.lang]
              }
              className={"wr-article " + (m.marks ? "wr-marks" : "")}
              suppressContentEditableWarning
              role="textbox"
              aria-label={wiki ? "Page" : ribbon ? "Document content" : "Document"}
              aria-multiline="true"
              onInput={m.commit}
              onClick={(e) => {
                if (e.target instanceof HTMLInputElement) {
                  e.target.toggleAttribute("checked", e.target.checked);
                  m.commit();
                }
              }}
              onMouseMove={(e) => {
                if (!wiki) return;
                let el = e.target as HTMLElement;
                while (el.parentElement !== root.current && el !== root.current && el.parentElement)
                  el = el.parentElement;
                if (el !== root.current && el !== hover) {
                  target(el);
                  at(el.offsetTop);
                }
              }}
              onMouseUp={m.applyPainter}
              onPaste={(e) => {
                e.preventDefault();
                document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
              }}
              onDragOver={(e) => {
                if (!dragBlock.current) return;
                e.preventDefault();
                const candidate = Array.from(e.currentTarget.children).find(
                  (c) => c.getBoundingClientRect().bottom > e.clientY,
                ) as HTMLElement | undefined;
                moveDrag(candidate?.offsetTop ?? e.currentTarget.offsetHeight);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const source = dragBlock.current;
                if (!source) return;
                const candidate = Array.from(e.currentTarget.children).find(
                  (c) => c.getBoundingClientRect().bottom > e.clientY,
                );
                e.currentTarget.insertBefore(source, candidate || null);
                dragBlock.current = null;
                moveDrag(undefined);
                target(null);
                m.commit();
              }}
              onKeyDown={(e) => {
                if (e.key === "Tab" && m.cell && !m.readOnly) {
                  const table = m.cell.closest("table");
                  if (table) {
                    const cells = Array.from(table.querySelectorAll<HTMLTableCellElement>("td,th"));
                    const next = cells[cells.indexOf(m.cell) + (e.shiftKey ? -1 : 1)];
                    if (next || !e.shiftKey) {
                      e.preventDefault();
                      if (next) m.place(next);
                      else m.tableCommand("Add row below");
                    }
                  }
                  return;
                }
                if (!(e.metaKey || e.ctrlKey)) return;
                const key = e.key.toLowerCase();
                if (key === "z" || key === "y") {
                  e.preventDefault();
                  if (e.shiftKey || key === "y") m.redo?.();
                  else m.undo?.();
                }
                if (key === "k") {
                  e.preventDefault();
                  m.run("link");
                }
                if (ribbon && (key === "h" || key === "f")) {
                  e.preventDefault();
                  m.run(key === "f" ? "Find" : "Replace");
                }
                if (ribbon && key === "m" && e.altKey) {
                  e.preventDefault();
                  m.comment();
                }
                if (ribbon && key === "e" && e.shiftKey) {
                  e.preventDefault();
                  m.run("Track changes");
                }
              }}
            />
            <TableTools m={m} />
            {ai && <InkOverlay m={m} />}
          </div>
        </div>
        {include && <Comments m={m} inline />}
      </div>
    </div>
  );
}
export default function Writing({ slug }: { slug: string }) {
  const m = useWriting(slug);
  const { ai, word, team, wiki, ribbon, panel, doc, show, setOutline, undo, redo } = m;
  const toggle = () => show(panel ? "" : team ? "People" : wiki ? "Pages" : "Documents");
  const tools = { m, run: m.run, active: m.active, style: m.style };
  useEffect(() => {
    const query = matchMedia("(max-width:900px)");
    function resize() {
      if (query.matches) {
        show("");
        setOutline(false);
      }
    }
    resize();
    query.addEventListener("change", resize);
    return () => query.removeEventListener("change", resize);
  }, [show, setOutline]);
  useEffect(() => {
    const el = m.root.current;
    if (!m.track || !el) return;
    const track = (e: Event) => m.trackInput(e as InputEvent);
    el.addEventListener("beforeinput", track);
    return () => el.removeEventListener("beforeinput", track);
  }, [m]);
  const title = (
    <input
      aria-label="Document name"
      className="wr-name"
      value={doc.title}
      onChange={(e) => m.patch({ title: e.target.value })}
    />
  );
  const leftToggle = (
    <Tool
      label={team ? "People and versions" : wiki ? "Pages" : "Documents"}
      icon={team ? PanelRight : PanelLeft}
      className={wiki ? "" : "wr-mobile"}
      onClick={toggle}
    />
  );
  return (
    <>
      <Header
        subtitle={word ? title : ai ? undefined : doc.title}
        icon={word ? FileType : wiki ? BookText : team ? UsersRound : ai ? FileText : FilePenLine}
        hideHistory={ribbon}
        undo={undo}
        redo={redo}
        actions={
          ribbon ? (
            <>
              {word && <RevisionControls m={m} />}
              <Button
                variant="primary"
                onClick={() => (word ? void m.exportFile("Word") : m.run("Export"))}
              >
                <Download size={16} />
                Export
              </Button>
            </>
          ) : (
            <>
              {wiki && (
                <>
                  {leftToggle}
                  <Tool
                    icon={PanelRight}
                    label="On this page"
                    onClick={() => m.setOutline(!m.outline)}
                  />
                </>
              )}
              <Button
                variant="primary"
                disabled={!team && doc.status === (wiki ? "Verified" : "Published")}
                onClick={m.publish}
              >
                {team ? "Save version" : doc.status === "Published" ? "Published" : "Publish"}
              </Button>
            </>
          )
        }
      />
      <div className={"wr-root ws-column ws-spacer wr-" + slug}>
        {ribbon ? (
          <Ribbon
            {...tools}
            ai={ai}
            undo={undo}
            redo={redo}
            size={m.size}
            font={m.font}
            extra={<RevisionControls m={m} />}
          />
        ) : wiki ? null : (
          <Toolbar {...tools}>{leftToggle}</Toolbar>
        )}
        <div className="ws-split wr-main">
          {word && m.navigation && <Navigation m={m} />}
          {(panel === "Pages" || panel === "Documents") && <Documents m={m} />}
          <Paper m={m} />
          {team && panel && <Team m={m} />}
          {wiki && m.outline && <Outline m={m} />}
          {["Comments", "Changes", "Insights"].includes(panel) && <Comments m={m} />}
          {ai && <Assistant m={m} />}
        </div>
        {!wiki && <Status m={m} />}
        <WritingDialog m={m} />
        <input
          type="file"
          hidden
          ref={m.file}
          accept=".docx,.json,.md,.html,.htm,.txt,text/plain"
          onChange={(e) => {
            m.upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          type="file"
          hidden
          ref={m.photo}
          accept="image/jpeg,image/webp,image/png,image/gif"
          onChange={(e) => {
            m.upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
    </>
  );
}
