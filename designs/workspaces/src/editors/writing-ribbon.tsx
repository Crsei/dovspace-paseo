import { useState, type ReactNode } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowDownToLine,
  ArrowUpToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  Rows2,
  Columns2,
  Trash2,
  TableOfContents,
  ScrollText,
  BookOpen,
  ZoomIn,
  ZoomOut,
  MessageSquare,
  NotebookPen,
  ChartColumnBig,
  Heading,
  TextCursorInput,
  SquareCheck,
  SunMoon,
  Check,
  X,
  PanelRight,
  PanelLeft,
  ChevronRight,
  ChevronLeft,
  Scan,
  Volume2,
  Ruler,
  Pen,
  HighlighterIcon,
  FilePlus,
  AppWindow,
  FileSpreadsheet,
  ArrowUpAZ,
  Baseline,
  Bold,
  CaseSensitive,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Code,
  CodeXml,
  Copy,
  Eraser,
  FileText,
  Highlighter,
  Image,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Paintbrush,
  Palette,
  Pilcrow,
  Quote,
  Redo2,
  RemoveFormatting,
  Replace,
  Scissors,
  Search,
  TextSelect,
  Strikethrough,
  Subscript,
  Superscript,
  Table2,
  Underline,
  Undo2,
  UnfoldVertical,
  type LucideIcon,
} from "lucide-react";
import type { WritingModel } from "./writing-model";
import { Menu, Tool } from "../ui";
type Command = (command: string, value?: string) => void;
interface Settings {
  run: Command;
  active: string[];
  style: string;
  m: WritingModel;
}
const basic = [
  ["bold", Bold, "Bold"],
  ["italic", Italic, "Italic"],
  ["underline", Underline, "Underline"],
  ["strikeThrough", Strikethrough, "Strikethrough"],
] as const;
const lists = [
  ["insertUnorderedList", List, "Bulleted list"],
  ["insertOrderedList", ListOrdered, "Numbered list"],
] as const;
const alignment = [
  ["justifyLeft", AlignLeft, "Align left"],
  ["justifyCenter", AlignCenter, "Align center"],
  ["justifyRight", AlignRight, "Align right"],
  ["justifyFull", AlignJustify, "Justify"],
] as const;
export const formatting = [
  ...basic,
  ...lists,
  ...alignment,
  ["subscript", Subscript],
  ["superscript", Superscript],
] as const;
const styles = {
  p: "Paragraph",
  h1: "Heading 1",
  h2: "Heading 2",
  h3: "Heading 3",
  blockquote: "Quote",
  pre: "Code block",
};
function tools({ run, active, m }: Settings) {
  return ([cmd, Icon, label]: readonly [string, LucideIcon, string]) => (
    <Tool
      key={cmd}
      label={
        m.ai
          ? (
              {
                Bold: "Bold (Ctrl+B)",
                Italic: "Italic (Ctrl+I)",
                Underline: "Underline (Ctrl+U)",
                Justify: "Align justify",
              } as Record<string, string>
            )[label] || label
          : label
      }
      icon={Icon}
      active={active.includes(cmd)}
      onClick={() => run(cmd)}
    />
  );
}
export function Toolbar(props: Settings & { children?: ReactNode }) {
  const t = tools(props);
  return (
    <div
      className="ws-toolbar wr-toolbar"
      aria-label="Text formatting"
      role="toolbar"
      onMouseDown={keep}
    >
      {props.children}
      <select
        className="wr-select"
        aria-label="Text style"
        value={props.style}
        onChange={(e) => props.run("formatBlock", e.target.value)}
      >
        {Object.entries(styles).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <i className="ws-divider" />
      {basic.map(t)}
      {t(["code", Code, "Inline code"])}
      {t(["hiliteColor", Highlighter, "Highlight"])}
      {t(["link", Link2, "Link"])}
      {!props.m.wiki && (
        <>
          <i className="ws-divider" />
          {lists.map(t)}
          {t(["task", ListChecks, "Task list"])}
          <i className="ws-divider" />
          {t(["quote", Quote, "Quote"])}
          {t(["pre", CodeXml, "Code block"])}
          {t(["divider", Minus, "Divider"])}
          {t(["table", Table2, "Table"])}
          <i className="ws-divider" />
          {alignment.map(t)}
          <i className="ws-divider" />
          {t(["removeFormat", Eraser, "Clear formatting"])}
        </>
      )}
    </div>
  );
}
function keep(e: React.MouseEvent) {
  if ((e.target as Element).closest("button")) e.preventDefault();
}
const wordTabs: Record<string, Record<string, string[]>> = {
  Insert: {
    Pages: ["Page Break"],
    Tables: ["Table"],
    Links: ["Link"],
    Comments: ["Comment"],
    "Header & Footer": ["Header", "Footer", "Page Numbers"],
    Text: ["Horizontal Line", "Date", "Symbol"],
  },
  Layout: {
    "Page Setup": ["Margins", "Orientation", "Size"],
    Paragraph: ["Decrease Indent", "Increase Indent", "Line spacing"],
    "Header & Footer": ["Edit Header & Footer", "Different First Page", "Page Numbers"],
    Breaks: ["Page Break"],
  },
  Review: {
    Proofing: ["Word Count"],
    Comments: ["New Comment", "Delete", "Previous comment", "Next comment", "Show Comments"],
    Tracking: ["Track Changes", "Display for review", "Reviewing Pane"],
    Changes: ["Accept", "Reject", "Previous change", "Next change"],
  },
  View: {
    Views: ["Read Mode", "Print Layout", "Web Layout"],
    Immersive: ["Focus"],
    Show: ["Ruler", "Navigation Pane"],
    Zoom: ["Zoom In", "Zoom Out", "100%", "Page Width"],
  },
};
const aiTabs: Record<string, Record<string, string[]>> = {
  Insert: {
    Pages: ["Cover page", "Blank page", "Page break"],
    Tables: ["Table", "Add row", "Add column", "Delete table"],
    Illustrations: ["Picture", "Chart"],
    "Links & comments": ["Link", "Comment"],
    "Header & footer": ["Header", "Page numbers"],
    "Text & symbols": ["Date & time", "Symbol", "Equation", "Divider"],
  },
  Draw: {
    Tools: ["Select", "Pen", "Highlighter", "Eraser"],
    "Ink appearance": ["Color", "Thickness"],
    Manage: ["Clear page ink"],
  },
  Design: {
    "Document palette": ["Sage", "Ocean", "Iris", "Terracotta", "Slate"],
    Typography: ["Modern", "Editorial", "Classic"],
    "Paragraph rhythm": ["Compact", "Relaxed"],
    Workspace: ["Light / dark"],
  },
  Layout: {
    "Page setup": ["Margins", "Orientation", "Size", "Breaks"],
    Paragraph: ["Before", "After", "Increase indent", "Decrease indent", "Line spacing"],
    Settings: ["Custom setup", "Fit page"],
  },
  References: {
    Contents: ["Table of contents", "Update contents"],
    "Notes & citations": ["Endnote", "Citation"],
    Captions: ["Insert caption"],
    Navigate: ["Navigation"],
  },
  Review: {
    Proofing: ["Spelling", "Word count", "Read aloud"],
    Comments: ["New comment", "Show comments"],
    Tracking: ["Track changes", "Accept all", "Reject all"],
    Revisions: ["Review changes"],
  },
  View: {
    "Document views": ["Print layout", "Reading mode"],
    Show: ["Navigation pane", "Ruler", "Paragraph marks"],
    Zoom: ["Zoom", "100%", "One page", "Page width"],
    Workspace: ["Focus", "Light / dark"],
  },
};
const icons: Record<string, LucideIcon> = {
  table: Table2,
  picture: Image,
  link: Link2,
  pen: Pen,
  highlighter: HighlighterIcon,
  eraser: Eraser,
  "task list": ListChecks,
  quote: Quote,
  divider: Minus,
  "word count": FileText,
  "zoom in": ZoomIn,
  "zoom out": ZoomOut,
  comment: MessageSquare,
  "new comment": MessageSquare,
  "track changes": NotebookPen,
  chart: ChartColumnBig,
  "cover page": FileText,
  "blank page": FilePlus,
  "page break": FilePlus,
  "horizontal line": Minus,
  "show comments": MessageSquare,
  "decrease indent": IndentDecrease,
  "increase indent": IndentIncrease,
  "table of contents": TableOfContents,
  "read aloud": Volume2,
  "web layout": AppWindow,
  "read mode": BookOpen,
  "print layout": FileText,
  "navigation pane": PanelLeft,
  "reviewing pane": PanelRight,
  "previous comment": ChevronLeft,
  "next comment": ChevronRight,
  "previous change": ChevronLeft,
  "next change": ChevronRight,
  accept: Check,
  reject: X,
  "accept all": Check,
  "reject all": X,
  delete: Trash2,
  "light / dark": SunMoon,
  ruler: Ruler,
  focus: Scan,
  "delete table": Trash2,
  "add row": Rows2,
  "add column": Columns2,
  "paragraph marks": Pilcrow,
  "review changes": SquareCheck,
  "insert caption": TextCursorInput,
  "page numbers": FileSpreadsheet,
  "date & time": ScrollText,
  header: Heading,
  "page width": Scan,
  "fit page": Scan,
  select: TextSelect,
};
const aliases: Record<string, string> = {
  "Page Break": "Page break",
  "Horizontal Line": "Divider",
  Date: "Date & time",
  "Page Numbers": "Page numbers",
  "Word Count": "Word count",
  "Show Comments": "Show comments",
  "New Comment": "Comment",
  "New comment": "Comment",
  "Track Changes": "Track changes",
  "Reviewing Pane": "Review changes",
  "Accept all": "Accept changes",
  "Reject all": "Reject changes",
  "Read Mode": "Read mode",
  "Print Layout": "Print layout",
  "Web Layout": "Web layout",
  "Navigation Pane": "Navigation",
  "Navigation pane": "Navigation",
  "Zoom In": "Zoom in",
  "Zoom Out": "Zoom out",
  "Page Width": "Fit width",
  "Page width": "Fit width",
  "Reading mode": "Read mode",
  "Paragraph marks": "marks",
  "Edit Header & Footer": "Header",
  "Different First Page": "Different first page",
  "Increase Indent": "indent",
  "Decrease Indent": "outdent",
  "Increase indent": "indent",
  "Decrease indent": "outdent",
};
const shades: Record<string, string> = {
  Sage: "#28766e",
  Ocean: "#306b9b",
  Iris: "#7657b3",
  Terracotta: "#b45c44",
  Slate: "#556575",
};
function choices(m: WritingModel, key: string, values: string[]) {
  return values.map((v) => ({ label: v, onClick: () => m.run(key, v) }));
}
function Spacing({ m }: { m: WritingModel }) {
  return (
    <Menu
      label={m.ai ? "Line and paragraph spacing" : "Line spacing"}
      trigger={
        <>
          <UnfoldVertical size={15} />
          {!m.ai && "Spacing"}
        </>
      }
      items={choices(
        m,
        "Spacing",
        m.ai
          ? ["1.00", "1.15", "1.50", "1.65", "2.00", "2.50", "3.00"]
          : ["1.0", "1.08", "1.15", "1.5", "2.0", "2.5", "3.0"],
      )}
    />
  );
}
function TabAction({ name, m }: { name: string; m: WritingModel }) {
  const Icon = icons[name.toLowerCase()] || FileText;
  const nameMap: Record<string, string> = {
    "Previous change": "Previous",
    "Previous comment": "Previous",
    "Next change": "Next",
    "Next comment": "Next",
  };
  const text = nameMap[name] || name;
  const command = aliases[name] || name;
  const sub: Record<string, string[]> = {
    Margins: ["Normal margins", "Narrow margins", "Wide margins", "Custom setup"],
    Orientation: ["Portrait", "Landscape"],
    Size: ["Letter", "A4", "Legal", "A5"],
    Zoom: ["50", "75", "100", "125", "150", "200"],
    Before: ["0", "3", "6", "12", "24"],
    After: ["0", "3", "6", "12", "24"],
    "Display for review": ["All Markup", "Simple Markup", "No Markup", "Original"],
  };
  if (sub[name]) {
    const pickAction = (label: string) => {
      if (name === "Margins" || name === "Orientation") m.run(label);
      else m.run(name === "Zoom" ? "Set zoom" : name, label);
    };
    const display =
      name === "Display for review" ? m.display : name === "Size" ? m.paperSize : name;
    return (
      <Menu
        label={name}
        trigger={
          <>
            {display}
            <ChevronDown size={12} />
          </>
        }
        items={sub[name].map((label) => ({ label, onClick: () => pickAction(label) }))}
      />
    );
  }
  if (name === "Line spacing") return <Spacing m={m} />;
  if (name === "Thickness")
    return (
      <label>
        Thickness{" "}
        <input
          type="range"
          min={1}
          max={16}
          value={m.thickness}
          onChange={(e) => m.thicken(+e.target.value)}
        />
        {m.thickness} px
      </label>
    );
  if (name === "Color")
    return (
      <input
        type="color"
        aria-label="Ink color"
        value={m.inkColor}
        onChange={(e) => m.color(e.target.value)}
      />
    );
  const inkTool = ["Pen", "Highlighter", "Eraser", "Select"].includes(name);
  function action() {
    if (inkTool) {
      m.pen(name);
      return;
    }
    if (name === "Clear page ink") {
      m.set({ ...m.state, ink: (m.state.ink || []).filter((t) => t.page !== m.page) });
      return;
    }
    if (name === "Delete" || (name.endsWith(" comment") && name !== "New comment")) {
      m.show("Comments");
      const comments = m.comments.slice();
      if (!comments.length) return;
      if (name === "Delete") comments.shift();
      else if (name === "Previous comment") comments.unshift(comments.pop()!);
      else comments.push(comments.shift()!);
      m.set({ ...m.state, comments });
      return;
    }
    m.run(command);
  }
  const selected = inkTool
    ? m.inkTool === name
    : name === "Ruler"
      ? m.ruler
      : command === "Track changes"
        ? m.track
        : undefined;
  const disabled = ["Add row", "Add column", "Delete table"].includes(name) && !m.cell;
  if (name === "Accept" || name === "Reject")
    return (
      <span className="wr-accept">
        <button
          type="button"
          aria-label={name + " changes"}
          onClick={() => m.run(name + " changes")}
        >
          <Icon size={16} />
          {name}
        </button>
        <Menu
          label={name + " options"}
          trigger={<ChevronDown size={12} />}
          items={[
            { label: name + " change", onClick: () => m.review(m.changeIndex, name) },
            { label: name + " all changes", onClick: () => m.run(name + " changes") },
          ]}
        />
      </span>
    );
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={name}
      aria-pressed={selected}
      onClick={action}
    >
      {shades[name] ? (
        <span className="wr-swatch" style={{ background: shades[name] }} />
      ) : (
        <Icon size={16} />
      )}
      {text}
    </button>
  );
}
export function TableTools({ m }: { m: WritingModel }) {
  const cell = m.cell,
    el = m.root.current;
  const tableEl = cell?.closest("table");
  if (!cell || !tableEl || !el?.contains(cell) || m.readOnly) return null;
  const coords = tableEl.getBoundingClientRect(),
    paper = el.parentElement!.getBoundingClientRect();
  const zoom = m.ribbon ? m.zoom / 100 : 1;
  const options: [string, LucideIcon][] = [
    ["Add row above", ArrowUpToLine],
    ["Add row below", ArrowDownToLine],
    ["Add column before", ArrowLeftToLine],
    ["Add column after", ArrowRightToLine],
    ["Delete row", Rows2],
    ["Delete column", Columns2],
    ["Delete table", Trash2],
  ];
  return (
    <div
      className="wr-float wr-table-tools"
      style={{
        top: Math.max(0, (coords.top - paper.top) / zoom - 46),
        left: Math.max(2, (coords.left - paper.left) / zoom),
      }}
      onMouseDown={keep}
    >
      {options.map(([label, icon]) => (
        <Tool key={label} icon={icon} label={label} onClick={() => m.tableCommand(label)} />
      ))}
    </div>
  );
}
const colors: Record<string, string> = {
  Black: "#111827",
  Gray: "#687580",
  Blue: "#306b9b",
  Teal: "#28766e",
  Green: "#4b8d72",
  Amber: "#d3a24e",
  Red: "#af5e69",
  Purple: "#7657b3",
};
const extraColors = [
  "#263f52",
  "#306b9b",
  "#28766e",
  "#4b8d72",
  "#82984d",
  "#d3a24e",
  "#bd7652",
  "#af5e69",
  "#111827",
  "#556575",
  "#8d9aa5",
  "#c9d1d8",
  "#e8edf2",
  "#ffffff",
  "#fff0a8",
  "#f1c6d0",
  "#daf0eb",
  "#dce9f8",
  "#e3def3",
  "#f9e6d5",
  "#88bdcf",
  "#91b7aa",
  "#bed092",
  "#f1d17a",
];
function ColorPicker({
  m,
  label,
  icon: Icon,
  initial,
}: {
  m: WritingModel;
  label: string;
  icon: LucideIcon;
  initial: string;
}) {
  const [value, choose] = useState(initial);
  const shading = label === "Paragraph shading";
  function apply(next: string) {
    choose(next);
    m.run(shading ? "shading" : label, next);
  }
  const entries = m.ai ? extraColors.map((c) => ["Color " + c, c]) : Object.entries(colors);
  const button = <Icon size={15} />;
  const options = (
    <Menu
      label={m.ai ? label : label + " options"}
      trigger={m.ai ? button : <ChevronDown size={11} />}
      items={[
        ...entries.map(([caption, color]) => ({ label: caption, onClick: () => apply(color) })),
        {
          label: m.ai ? "No color" : "Automatic",
          onClick: () => apply(shading ? "" : label === "Font color" ? "#171717" : "transparent"),
        },
      ]}
    />
  );
  return (
    <span className="wr-ink-menu">
      {!m.ai && (
        <button
          type="button"
          style={{ borderBottom: "3px solid " + value }}
          onClick={() => apply(value)}
          title={label}
          aria-label={label}
        >
          {button}
        </button>
      )}
      {options}
    </span>
  );
}
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="wr-group">
      <div>{children}</div>
      <small>{title}</small>
    </section>
  );
}
export function Ribbon(
  props: Settings & {
    ai: boolean;
    undo?: () => void;
    redo?: () => void;
    extra?: ReactNode;
    font: string;
    size: number;
  },
) {
  const [tab, change] = useState("Home"),
    [collapsed, collapse] = useState(false);
  const { ai, run, undo, redo } = props,
    t = tools(props);
  const iconButton = (k: string, I: LucideIcon) => (
    <button type="button" key={k} onClick={() => run(k)}>
      <I size={15} />
      {k}
    </button>
  );
  const color = (name: string, c: string, Icon: LucideIcon) => (
    <ColorPicker m={props.m} label={name} icon={Icon} initial={c} />
  );
  return (
    <div className="wr-ribbon" onMouseDown={keep}>
      <div className="ws-toolbar wr-tabs">
        {[
          "File",
          "Home",
          "Insert",
          ...(ai ? ["Draw", "Design"] : []),
          "Layout",
          ...(ai ? ["References"] : []),
          "Review",
          "View",
        ].map((k) => (
          <button
            type="button"
            key={k}
            className={tab === k ? "is-active" : ""}
            onClick={() => {
              if (k === "File") {
                run("File");
                return;
              }
              if (k !== "Draw") props.m.pen("Select");
              if (tab === k) collapse(!collapsed);
              else collapse(false);
              change(k);
            }}
          >
            {k}
          </button>
        ))}
        <span className="ws-spacer" />
        {ai ? (
          props.extra
        ) : (
          <>
            <Tool icon={Undo2} disabled={!undo} label="Undo" onClick={undo} />
            <Tool icon={Redo2} disabled={!redo} label="Redo" onClick={redo} />
            <Tool
              icon={collapsed ? ChevronDown : ChevronUp}
              label={collapsed ? "Expand ribbon" : "Collapse ribbon"}
              onClick={() => collapse(!collapsed)}
            />
          </>
        )}
      </div>
      {!collapsed && (
        <div className={"wr-groups " + (ai ? "wr-ai-groups" : "")}>
          {tab === "Home" ? (
            <>
              <Group title="Clipboard">
                <button type="button" className="wr-paste" onClick={() => run("Paste")}>
                  <ClipboardPaste size={16} />
                  Paste
                </button>
                <div className="wr-vertical">
                  {iconButton("Cut", Scissors)}
                  {iconButton("Copy", Copy)}
                  {iconButton(ai ? "Format painter" : "Format Painter", Paintbrush)}
                </div>
              </Group>
              <Group title="Font">
                <div>
                  <div className="wr-line">
                    <select
                      aria-label={ai ? "Font family" : "Font"}
                      value={props.font}
                      onChange={(e) => run("fontName", e.target.value)}
                    >
                      {[
                        ...new Set([
                          props.font,
                          "Arial",
                          "Lora",
                          "Inter",
                          "Merriweather",
                          "Roboto",
                          "Georgia",
                          "Times New Roman",
                          "Verdana",
                          "Courier New",
                        ]),
                      ].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Font size"
                      value={props.size}
                      onChange={(e) => run("fontSize", e.target.value)}
                    >
                      {Array.from({ length: 73 }, (_, i) => i + 8).map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                    {ai ? (
                      <>
                        <button
                          type="button"
                          title="Increase font size"
                          onClick={() => run("grow")}
                        >
                          A+
                        </button>
                        <button
                          type="button"
                          title="Decrease font size"
                          onClick={() => run("shrink")}
                        >
                          A−
                        </button>
                      </>
                    ) : (
                      <>
                        {t(["grow", ArrowUpAZ, "Grow font"])}
                        {t(["shrink", ArrowDownAZ, "Shrink font"])}
                      </>
                    )}
                    <Menu
                      trigger={<CaseSensitive size={16} />}
                      label="Change case"
                      items={choices(props.m, "case", [
                        ai ? "Sentence case" : "Sentence case.",
                        "lowercase",
                        "UPPERCASE",
                        "Capitalize Each Word",
                      ])}
                    />
                    {!ai && t(["removeFormat", RemoveFormatting, "Clear formatting"])}
                  </div>
                  <div className="wr-line">
                    {basic.map(t)}
                    {t(["subscript", Subscript, "Subscript"])}
                    {t(["superscript", Superscript, "Superscript"])}
                    {ai && <i className="ws-divider" />}
                    {!ai && color("Font color", "#bb1122", Baseline)}
                    {color(ai ? "Text highlight color" : "Highlight color", "#ffef8c", Highlighter)}
                    {ai && color("Font color", "#bb1122", Baseline)}
                    {ai && t(["removeFormat", Eraser, "Clear formatting"])}
                  </div>
                </div>
              </Group>
              <Group title="Paragraph">
                <div>
                  <div className="wr-line">
                    {lists.map(t)}
                    {t(["outdent", IndentDecrease, "Decrease indent"])}
                    {t(["indent", IndentIncrease, "Increase indent"])}
                    {ai && t(["marks", Pilcrow, "Show paragraph marks"])}
                  </div>
                  <div className="wr-line">
                    {alignment.map(t)}
                    <Spacing m={props.m} />
                    {ai && color("Paragraph shading", "#fff0a8", Palette)}
                  </div>
                </div>
              </Group>
              <Group title="Styles">
                <div className="wr-presets">
                  {(ai
                    ? ["Normal", "Title", "Heading 1", "Heading 2", "Quote"]
                    : ["Normal", "No Spacing", "Heading 1", "Heading 2", "Heading 3"]
                  ).map((k, i) => (
                    <button type="button" key={k} onClick={() => run(k)} title={"Apply " + k}>
                      <span style={{ fontFamily: i > 1 && !ai ? "Georgia" : undefined }}>
                        {ai ? (i === 1 ? "Aa" : "AaBb") : "AaBbCc"}
                      </span>
                      {k}
                    </button>
                  ))}
                </div>
                {!ai && (
                  <Menu
                    trigger={<ChevronDown size={14} />}
                    label="More styles"
                    items={[
                      "Normal",
                      "No Spacing",
                      "Heading 1",
                      "Heading 2",
                      "Heading 3",
                      "Title",
                      "Subtitle",
                      "Quote",
                      "Caption",
                    ].map((label) => ({ label, onClick: () => run(label) }))}
                  />
                )}
              </Group>
              <Group title="Editing">
                <div className="wr-vertical">
                  {iconButton("Find", Search)}
                  {iconButton("Replace", Replace)}
                  {iconButton("Select all", TextSelect)}
                </div>
              </Group>
            </>
          ) : (
            Object.entries((ai ? aiTabs : wordTabs)[tab]).map(([title, items]) => (
              <Group key={title} title={title}>
                <div className="wr-tab-tools">
                  {items.map((name) => (
                    <TabAction name={name} m={props.m} key={name} />
                  ))}
                </div>
              </Group>
            ))
          )}
        </div>
      )}
    </div>
  );
}
