import { useState, type ReactNode } from "react";
import {
  ArrowDown,
  Layers,
  ChartColumn,
  ChartBar,
  ChartLine,
  ChartArea,
  ChartPie,
  ChartScatter,
  StickyNote,
  Trash2,
  Replace as ReplaceIcon,
  ListFilter,
  RefreshCw,
  AArrowDown,
  AArrowUp,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowUp,
  Ban,
  Bold,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clipboard,
  Columns2,
  Copy,
  DollarSign,
  Download,
  FileSpreadsheet,
  Grid2X2,
  Grid3X3,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Maximize,
  Merge,
  Minus,
  PaintBucket,
  Paintbrush,
  Palette,
  PanelRight,
  Percent,
  Plus,
  Printer,
  Redo2,
  Rows3,
  Scissors,
  Search,
  Sheet,
  Sigma,
  Square,
  SquareDashed,
  SquareFunction,
  Strikethrough,
  TextAlignCenter,
  Underline,
  Undo2,
  WrapText,
  X,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  type LucideIcon,
} from "lucide-react";
import { Header, Tool, Menu, Modal, Button } from "../ui";
import { library } from "./sheets-formulas";
import { formatValue, functions, clamp, point } from "./sheets-engine";
import { numberStyles, fonts, type Model } from "./sheets-model";

type Props = { m: Model };
const palette = ["", "Grey", "Blue", "Green", "Amber", "Red", "Violet"];
const textColors = ["", "#64748b", "#2563eb", "#15803d", "#b45309", "#dc2626", "#7c3aed"];
const fills = ["", "#e2e8f0", "#dbeafe", "#dcfce7", "#fef3c7", "#fee2e2", "#ede9fe"];
const menus: Record<string, string[]> = {
  File: [
    "Save",
    "Import CSV",
    "Export CSV",
    "Export workbook",
    "Print",
    "Rename sheet",
    "Delete sheet",
    "Reset workbook",
  ],
  Home: [
    "Copy",
    "Cut",
    "Paste",
    "Format Painter",
    "Clear",
    "Clear formatting",
    "Cell appearance",
    "Find",
  ],
  Edit: [
    "Undo",
    "Redo",
    "Copy",
    "Cut",
    "Paste",
    "Fill",
    "Clear",
    "Clear formatting",
    "Select all",
    "Find",
  ],
  Insert: ["New sheet", "Insert row", "Insert column", "Chart", "Comment", "Insert function"],
  "Page Layout": ["Gridlines", "Fit to width", "Print"],
  Formulas: [...functions, "Show formulas"],
  Data: ["Sort ascending", "Sort descending", "Filter", "Clear filter", "Import CSV"],
  Review: ["Comment", "Comments"],
  View: [
    "Gridlines",
    "Show formulas",
    "Freeze top row",
    "Zoom to 100%",
    "Fit to width",
    "Inspector",
    "AI chat",
    "Hide panel",
  ],
  Help: ["Help", "Find a command"],
  Table: [
    "Insert row",
    "Insert column",
    "Delete row",
    "Delete column",
    "Table heading",
    "Remove table",
    "Gridlines",
  ],
  Arrange: ["Move up", "Move down", "Fit to width", "Inspector", "Hide panel"],
  Styles: ["Conditional Formatting", "Format as Table", "Cell Styles"],
  Cells: ["Insert row", "Insert column", "Delete row", "Delete column", "Cell appearance"],
  Editing: ["AutoSum", "Fill", "Clear", "Sort ascending", "Sort descending", "Filter", "Find"],
};
const shortcuts: Record<string, string> = {
  "Add worksheet": "New sheet",
  "Open report": "Open workbook",
  "Save report": "Export workbook",
  "Export as XLSX": "Export Excel",
  "Save editable workbook": "Export workbook",
  "Excel workbook (.xlsx)": "Export Excel",
  "Current sheet (.csv)": "Export CSV",
  "CSV (.csv)": "Export CSV",
  "Tab-separated text (.tsv)": "Export TSV",
  "Editable workbook (.json)": "Export workbook",
  "Project file (.json)": "Export workbook",
  "Print / PDF": "Print",
  "Select all on this page": "Select all",
  Page: "New sheet",
  Table: "Add table",
  Delete: "Remove table",
  "Format painter": "Format Painter",
  "Clear contents": "Clear",
  "Print worksheet": "Print",
  "Function library": "Insert function",
  "Inspect cell": "Inspector",
  "Sort range": "Custom sort",
  "Filter values": "Filter",
  "Clear filters": "Clear filter",
  "Format as table": "Format as Table",
  "Conditional formatting": "Conditional Formatting",
  "Add note": "Comment",
  "Cell note": "Comment",
  "Show notes": "Comments",
  "Delete worksheet": "Delete sheet",
  "Toggle gridlines": "Gridlines",
  "Reset zoom": "Zoom to 100%",
  "Keyboard shortcuts": "Help",
  "About Spreadsheet": "Info",
  "Load sample workbook": "Reset workbook",
  Column: "Column chart",
  Line: "Line chart",
  Bar: "Bar chart",
  Note: "Comment",
  "Insert Function": "Insert function",
  "Name Manager": "Named ranges",
  "Show Formulas": "Show formulas",
  "Calculate Now": "Recalculate",
  "Refresh All": "Recalculate",
  "Sort A to Z": "Sort ascending",
  "Sort Z to A": "Sort descending",
  Sort: "Custom sort",
  Reapply: "Recalculate",
  "New Note": "Comment",
  Replace: "Find and replace",
  "100%": "Zoom to 100%",
  "Save a Copy": "Download",
  New: "New workbook",
  Open: "Open workbook",
  Conditional: "Conditional Formatting",
  Format: "Cell appearance",
};
const compactMenus: Record<string, string[]> = {
  File: [
    "New workbook",
    "Rename workbook",
    "Open workbook",
    "Save editable workbook",
    "Export Excel",
    "Export CSV",
    "Print",
    "Toggle autosave",
  ],
  Home: [
    "Cut",
    "Copy",
    "Paste",
    "Format painter",
    "Borders",
    "Increase font size",
    "Decrease font size",
    "More decimal places",
    "Fewer decimal places",
    "Merge / unmerge",
    "Auto-fit columns",
    "Normal style",
    "Good style",
    "Heading style",
    "Warning style",
    "Clear contents",
    "Clear formatting",
    "Clear all",
  ],
  Insert: [
    "Insert row",
    "Insert column",
    "Column chart",
    "Line chart",
    "Bar chart",
    "Doughnut chart",
    "Cell note",
  ],
  "Page Layout": [
    "Print worksheet",
    "Print selection",
    "Freeze at active cell",
    "Freeze top row",
    "Freeze first column",
    "Unfreeze panes",
  ],
  Formulas: [
    "Function library",
    "AutoSum",
    "Named ranges",
    "Recalculate",
    "Show formulas",
    "Inspect cell",
    "Fill down",
    "Fill right",
  ],
  Data: [
    "Sort ascending",
    "Sort descending",
    "Custom sort",
    "Filter values",
    "Clear filters",
    "Remove duplicates",
    "Format as table",
    "Conditional formatting",
  ],
  Review: [
    "Find and replace",
    "Add note",
    "Show notes",
    "Toggle read-only sheet",
    "Delete row",
    "Delete column",
    "Delete worksheet",
  ],
  View: [
    "Toggle gridlines",
    "Reset zoom",
    "All worksheets",
    "Show formulas",
    "Renderer diagnostics",
    "Inspector",
    "AI chat",
    "Hide panel",
  ],
  Help: ["Keyboard shortcuts", "About Spreadsheet", "Load sample workbook"],
};
const canvasMenus: Record<string, string[]> = {
  File: ["Open report", "Save report", "Export as XLSX"],
  Edit: ["Undo", "Redo", "Duplicate", "Delete", "Select all on this page"],
  Insert: ["Table", "Chart from this table", "Text", "Page"],
  Table: [
    "Add row above",
    "Add row below",
    "Add column before",
    "Add column after",
    "Delete row",
    "Delete column",
  ],
  Arrange: [
    "Bring to front",
    "Bring forward",
    "Send backward",
    "Send to back",
    "Align left",
    "Align centres",
    "Align right",
    "Align tops",
    "Align middles",
    "Align bottoms",
  ],
};
const panes = ["Freeze at active cell", "Freeze top row", "Freeze first column", "Unfreeze panes"];
const ribbonGroups: Record<string, Record<string, string[]>> = {
  Insert: {
    Tables: ["PivotTable", "Table"],
    Charts: ["Column", "Bar", "Line", "Area", "Pie", "Scatter"],
    Notes: ["Note"],
  },
  Formulas: {
    "Function Library": [
      "Insert Function",
      "AutoSum",
      "Financial",
      "Logical",
      "Text",
      "Date & Time",
      "Lookup & Reference",
      "Math & Trig",
      "Statistical",
    ],
    "Defined Names": ["Name Manager", "Define Name"],
    "Formula Auditing": ["Show Formulas"],
    Calculation: ["Calculate Now"],
  },
  Data: {
    Queries: ["Refresh All"],
    "Sort & Filter": ["Sort A to Z", "Sort Z to A", "Sort", "Filter", "Clear", "Reapply"],
    "Data Tools": ["Data Validation"],
  },
  Review: { Notes: ["New Note", "Delete Note"], Find: ["Find", "Replace"] },
  View: {
    Show: ["Gridlines", "Headings", "Formula Bar"],
    Zoom: ["Zoom", "100%"],
    Window: ["Freeze Panes"],
  },
};
function send(m: Model, label: string) {
  if (label === "Table" && m.bench) return m.command("Format as Table");
  if (label === "Clear" && m.category === "Data") return m.command("Clear filter");
  m.command(shortcuts[label] || label);
}
function options(m: Model, labels: string[]) {
  return labels.map((label) => ({ label, onClick: () => send(m, label) }));
}
function TabMenu({ m, tab, trigger }: { m: Model; tab: string; trigger?: ReactNode }) {
  const entries = m.canvas ? canvasMenus : m.simple ? compactMenus : menus;
  return (
    <Menu label={tab} trigger={trigger ?? tab} items={options(m, entries[tab] || menus[tab])} />
  );
}
const funcMenus: Record<string, string[]> = {
  Financial: ["PMT", "FV", "PV", "NPV"],
  Logical: library.Logical,
  Text: library.Text,
  "Date & Time": library.Date,
  "Lookup & Reference": library.Lookup,
  "Math & Trig": library.Math,
  Statistical: library.Statistical,
};
const ribbonIcons: Record<string, LucideIcon> = {
  PivotTable: Grid2X2,
  Table: Grid3X3,
  Column: ChartColumn,
  Bar: ChartBar,
  Line: ChartLine,
  Area: ChartArea,
  Pie: ChartPie,
  Scatter: ChartScatter,
  Note: StickyNote,
  "New Note": StickyNote,
  "Delete Note": Trash2,
  Find: Search,
  Replace: ReplaceIcon,
  Sort: ListFilter,
  Filter: ListFilter,
  "Refresh All": RefreshCw,
  "Calculate Now": RefreshCw,
  Gridlines: Grid2X2,
  Headings: Columns2,
  "Freeze Panes": PanelRight,
  Zoom: Search,
  "100%": Maximize,
};
function RibbonCommand({ m, label }: { m: Model; label: string }) {
  const Icon = ribbonIcons[label] ?? SquareFunction;
  const trigger = (
    <>
      <Icon size={17} />
      {label}
    </>
  );
  if (label === "Freeze Panes")
    return <Menu label={label} trigger={trigger} items={options(m, panes)} />;
  if (funcMenus[label])
    return (
      <Menu
        label={label}
        trigger={trigger}
        items={funcMenus[label].map((k) => ({ label: k, onClick: () => m.insertFunction(k) }))}
      />
    );
  return (
    <Button variant="ghost" onClick={() => send(m, label)}>
      {trigger}
    </Button>
  );
}
export function BookHeader({ m }: { m: Model }) {
  const { bench, canvas, h } = m;
  const subtitle = bench ? (
    <input
      className="sh-title-input"
      key={m.book.name}
      aria-label="Workbook name"
      defaultValue={m.book.name}
      onBlur={(e) => {
        const v = e.target.value.trim();
        if (v && v !== m.book.name)
          m.update((_, __, b) => {
            b.name = v;
          });
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  ) : null;
  const menu = (
    <div className="sh-canvas-menu">
      {["File", "Edit", "Insert", "Table", "Arrange"].map((k) => (
        <TabMenu m={m} key={k} tab={k} />
      ))}
    </div>
  );
  return (
    <div className={"sh-heading" + (canvas ? " sh-can-heading" : "")}>
      <Header
        icon={bench ? FileSpreadsheet : Sheet}
        title={m.simple ? m.book.name : undefined}
        hideHistory={bench}
        redo={h.redo}
        undo={h.undo}
        subtitle={canvas ? menu : subtitle}
        actions={
          canvas ? (
            <Button variant="primary" onClick={m.newTable}>
              <Plus size={14} />
              Add table
            </Button>
          ) : (
            <>
              {bench ? (
                <Button variant="ghost" onClick={() => m.command("Print")}>
                  <Printer size={15} />
                  Print
                </Button>
              ) : (
                <Tool
                  icon={Search}
                  label="Find a command"
                  onClick={() => m.command("Find a command")}
                />
              )}
              {bench ? (
                <div className="sh-export">
                  <Menu
                    label="Export"
                    trigger={
                      <>
                        <Download size={15} />
                        Export
                        <ChevronDown size={14} />
                      </>
                    }
                    items={options(m, [
                      "Excel workbook (.xlsx)",
                      "CSV (.csv)",
                      "Tab-separated text (.tsv)",
                      "Project file (.json)",
                    ])}
                  />
                </div>
              ) : (
                <Button variant="primary" onClick={() => m.command("Download")}>
                  <Download size={15} />
                  Export
                </Button>
              )}
            </>
          )
        }
      />
      {canvas && <div className="sh-mobile-menu ws-toolbar">{menu}</div>}
      <input
        ref={m.fileRef}
        hidden
        type="file"
        accept=".csv,.tsv,.json,.xlsx,text/csv"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void m.importFile(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}
function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="sh-group">
      <div>{children}</div>
      <small>{label}</small>
    </section>
  );
}
function Font({ m }: Props) {
  const { style, styleCells } = m;
  return (
    <>
      <select
        className="ws-input"
        aria-label="Font family"
        value={style.font ?? (m.simple ? "Aptos" : "Inter")}
        onChange={(e) => styleCells({ font: e.target.value })}
      >
        {fonts.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      <input
        className="ws-input sh-font-size"
        type="number"
        aria-label="Font size"
        min={6}
        max={72}
        key={m.active + "-" + m.fontSize}
        defaultValue={Math.round(m.fontSize * (m.canvas ? 1 : 0.75))}
        onBlur={(e) => {
          const size = clamp(Number(e.target.value), 6, 72) / (m.canvas ? 1 : 0.75);
          if (size !== m.fontSize) styleCells({ size });
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </>
  );
}
function NumberPicker({ m }: Props) {
  const current = m.style.format ?? (m.canvas ? "Automatic" : "General");
  return (
    <select
      aria-label="Number format"
      className="ws-input"
      value={current}
      onChange={(e) => m.styleCells({ format: e.target.value, decimals: undefined })}
    >
      {numberStyles.map((v) => (
        <option key={v} value={v}>
          {m.simple ? v.toLowerCase() : v}
        </option>
      ))}
    </select>
  );
}
function Emphasis({ m }: Props) {
  const { style, styleCells } = m;
  return (
    <>
      <Tool
        label="Bold"
        icon={Bold}
        active={!!style.bold}
        onClick={() => styleCells({ bold: !style.bold })}
      />
      <Tool
        label="Italic"
        icon={Italic}
        active={!!style.italic}
        onClick={() => styleCells({ italic: !style.italic })}
      />
      <Tool
        label="Underline"
        icon={Underline}
        active={!!style.underline}
        onClick={() => styleCells({ underline: !style.underline })}
      />
      {!m.simple && (
        <Tool
          label="Strikethrough"
          icon={Strikethrough}
          active={!!style.strike}
          onClick={() => styleCells({ strike: !style.strike })}
        />
      )}
    </>
  );
}
function Alignment({ m, vertical = false }: { m: Model; vertical?: boolean }) {
  const { style, styleCells } = m;
  return vertical ? (
    <>
      <Tool
        label="Top Align"
        icon={AlignVerticalJustifyStart}
        active={style.vertical === "top"}
        onClick={() => styleCells({ vertical: "top" })}
      />
      <Tool
        label="Middle Align"
        icon={AlignVerticalJustifyCenter}
        active={
          m.canvas ? !style.vertical || style.vertical === "middle" : style.vertical === "middle"
        }
        onClick={() => styleCells({ vertical: "middle" })}
      />
      <Tool
        label="Bottom Align"
        icon={AlignVerticalJustifyEnd}
        active={
          m.bench ? !style.vertical || style.vertical === "bottom" : style.vertical === "bottom"
        }
        onClick={() => styleCells({ vertical: "bottom" })}
      />
    </>
  ) : (
    <>
      <Tool
        label="Align left"
        icon={AlignLeft}
        active={style.align === "left"}
        onClick={() => styleCells({ align: "left" })}
      />
      <Tool
        label="Align center"
        icon={AlignCenter}
        active={style.align === "center"}
        onClick={() => styleCells({ align: "center" })}
      />
      <Tool
        label="Align right"
        icon={AlignRight}
        active={style.align === "right"}
        onClick={() => styleCells({ align: "right" })}
      />
    </>
  );
}
const Wrap = ({ m }: Props) => (
  <Tool
    label="Wrap text"
    icon={WrapText}
    active={!!m.style.wrap}
    onClick={() => m.styleCells({ wrap: !m.style.wrap })}
  />
);
const MergeTool = ({ m }: Props) => (
  <Tool
    label={m.simple ? "Merge cells" : "Merge & Center"}
    icon={Merge}
    active={!!m.table.merges[m.active]}
    onClick={m.toggleMerge}
  />
);
function Compact({ m }: Props) {
  return (
    <div className="ws-toolbar sh-compact">
      <Font m={m} />
      <span className="ws-divider" />
      <Emphasis m={m} />
      <span className="ws-divider" />
      <Alignment m={m} />
      <Wrap m={m} />
      <MergeTool m={m} />
      <span className="ws-divider" />
      <NumberPicker m={m} />
      <Button variant="ghost" onClick={() => m.command("Cell appearance")}>
        Cell appearance
      </Button>
      <Tool
        icon={PanelRight}
        label="Toggle inspector"
        className={m.panel ? "sh-compact-toggle" : ""}
        onClick={() => m.sidebar(!m.panel)}
      />
    </div>
  );
}
function Decimals({ m }: Props) {
  const d = m.style.decimals ?? (m.style.format === "Percent" ? 1 : 0);
  function apply(n: number) {
    m.styleCells({
      decimals: clamp(n, 0, 8),
      format:
        !m.style.format || ["General", "Automatic"].includes(m.style.format)
          ? "Number"
          : m.style.format,
    });
  }
  return (
    <>
      <button
        type="button"
        title="Fewer decimals"
        aria-label={m.bench ? "Decrease Decimal" : "Fewer decimals"}
        onClick={() => apply(d - 1)}
      >
        .0 ←
      </button>
      <button
        type="button"
        title="More decimals"
        aria-label={m.bench ? "Increase Decimal" : "More decimals"}
        onClick={() => apply(d + 1)}
      >
        .00 →
      </button>
    </>
  );
}
function ColorWell({ m, fill }: { m: Model; fill: boolean }) {
  const Icon = fill ? PaintBucket : TextAlignCenter;
  const color = fill ? m.style.fill : m.style.color;
  const label = fill ? "Fill Color" : "Font Color";
  return (
    <div className="sh-color-box">
      <button
        type="button"
        className="sh-color"
        aria-label={label}
        onClick={() => m.command(label)}
      >
        <Icon size={15} />
        <span style={{ background: color || (fill ? "#ffe300" : "#db0000") }} />
      </button>
      <Menu
        label={label + " options"}
        trigger={<ChevronDown size={11} />}
        items={palette.map((name, i) => ({
          label: name || "Automatic",
          onClick: () =>
            m.styleCells({ [fill ? "fill" : "color"]: (fill ? fills : textColors)[i] }),
        }))}
      />
    </div>
  );
}
function LargeTools({ m }: Props) {
  const { command, styleCells, style } = m;
  const groups: [string, LucideIcon][] = [
    ["Styles", Palette],
    ["Cells", Grid2X2],
    ["Editing", Search],
  ];
  if (m.category !== "Home")
    return (
      <div className="sh-groups">
        {Object.entries(ribbonGroups[m.category] ?? {}).map(([group, items]) => (
          <Group key={group} label={group}>
            <div className="sh-group-tools">
              {items.map((label) => (
                <RibbonCommand key={label} m={m} label={label} />
              ))}
            </div>
          </Group>
        ))}
      </div>
    );
  return (
    <div className="sh-groups">
      <Group label="Clipboard">
        <div className="sh-hline">
          <button className="sh-paste" type="button" onClick={() => command("Paste")}>
            <Clipboard size={17} />
            Paste
          </button>
          <div className="sh-stack">
            <Tool label="Cut" icon={Scissors} onClick={() => command("Cut")} />
            <Tool label="Copy" icon={Copy} onClick={() => command("Copy")} />
            <Tool
              label="Format Painter"
              icon={Paintbrush}
              active={!!m.brush}
              onClick={() => command("Format Painter")}
            />
          </div>
        </div>
      </Group>
      <Group label="Font">
        <div className="sh-hline">
          <Font m={m} />
          <Tool
            label="Increase Font Size"
            icon={AArrowUp}
            onClick={() => styleCells({ size: clamp(m.fontSize + 1, 6, 90) })}
          />
          <Tool
            label="Decrease Font Size"
            icon={AArrowDown}
            onClick={() => styleCells({ size: clamp(m.fontSize - 1, 6, 90) })}
          />
        </div>
        <div className="sh-hline">
          <Emphasis m={m} />
          <Tool
            label="Borders"
            icon={Grid2X2}
            active={style.border === "all"}
            onClick={() => m.command("Borders")}
          />
          <ColorWell m={m} fill />
          <ColorWell m={m} fill={false} />
        </div>
      </Group>
      <Group label="Alignment">
        <div className="sh-hline">
          <Alignment m={m} vertical />
          <Wrap m={m} />
        </div>
        <div className="sh-hline">
          <Alignment m={m} />
          <Tool
            label="Decrease Indent"
            icon={IndentDecrease}
            onClick={() => styleCells({ indent: Math.max(0, (style.indent || 0) - 8) })}
          />
          <Tool
            label="Increase Indent"
            icon={IndentIncrease}
            onClick={() => styleCells({ indent: (style.indent || 0) + 8 })}
          />
          <MergeTool m={m} />
          <Menu
            label="Merge & Center options"
            trigger={<ChevronDown size={12} />}
            items={options(m, ["Merge & Center", "Merge Across", "Merge Cells", "Unmerge Cells"])}
          />
        </div>
      </Group>
      <Group label="Number">
        <NumberPicker m={m} />
        <div className="sh-hline">
          <Tool
            label="Accounting Number Format"
            icon={DollarSign}
            onClick={() => styleCells({ format: "Currency" })}
          />
          <Tool
            label="Percent Style"
            icon={Percent}
            onClick={() => styleCells({ format: "Percent" })}
          />
          <Tool
            label="Comma Style"
            icon={Grid3X3}
            onClick={() => styleCells({ format: "Number" })}
          />
          <Decimals m={m} />
        </div>
      </Group>
      {groups.map(([name, Icon]) => (
        <Group key={name} label={name}>
          <TabMenu
            m={m}
            tab={name}
            trigger={
              <>
                <Icon size={16} />
                <span>
                  {name} <ChevronDown size={10} />
                </span>
              </>
            }
          />
        </Group>
      ))}
    </div>
  );
}
export function Ribbon({ m }: Props) {
  const tabs = [
    "File",
    "Home",
    "Insert",
    "Page Layout",
    "Formulas",
    "Data",
    "Review",
    "View",
    "Help",
  ];
  if (m.simple)
    return (
      <>
        <div className="ws-toolbar sh-menus">
          {tabs.map((k) => (
            <TabMenu m={m} key={k} tab={k} />
          ))}
        </div>
        <Compact m={m} />
      </>
    );
  return (
    <>
      <div className="ws-toolbar sh-tabs">
        {tabs
          .filter((k) => k !== "Help" && k !== "Page Layout")
          .map((k) =>
            k === "File" ? (
              <button type="button" key={k} onClick={() => m.command("File")}>
                File
              </button>
            ) : (
              <button
                type="button"
                aria-pressed={m.category === k}
                key={k}
                onClick={() => {
                  m.chooseCategory(k);
                  m.toggleRibbon(true);
                }}
              >
                {k}
              </button>
            ),
          )}
        <span className="ws-spacer" />
        <Tool icon={Undo2} label="Undo" disabled={!m.h.undo} onClick={m.h.undo} />
        <Tool icon={Redo2} label="Redo" disabled={!m.h.redo} onClick={m.h.redo} />
        <Tool
          icon={m.ribbon ? ChevronUp : ChevronDown}
          label={m.ribbon ? "Collapse ribbon" : "Expand ribbon"}
          onClick={() => m.toggleRibbon(!m.ribbon)}
        />
      </div>
      {m.ribbon && <LargeTools m={m} />}
    </>
  );
}
export function Formula({ m }: Props) {
  const { canvas, bench } = m;
  const name = m.multiple ? m.area + ":" + m.last : m.active;
  const apply = () => {
    m.commit();
    m.focus();
  };
  return (
    <div className={"sh-formula" + (m.formula ? " expanded" : "")}>
      {canvas ? (
        <span>
          {m.table.name} {m.active}
        </span>
      ) : (
        <>
          <input
            className="sh-name"
            aria-label={m.simple ? "Cell address or range" : "Cell address"}
            value={m.nameBox ?? name}
            onFocus={(e) => e.target.select()}
            onChange={(e) => m.enterName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") m.jump(e.currentTarget.value);
              if (e.key === "Escape") {
                m.enterName(null);
                m.focus();
              }
            }}
            onBlur={() => m.enterName(null)}
          />
          {bench && (
            <Menu
              label="Defined names"
              trigger={<ChevronDown size={12} />}
              items={[
                ...Object.keys(m.book.names || {}).map((key) => ({
                  label: key,
                  onClick: () => m.named(key),
                })),
                { label: "Name Manager", onClick: () => m.command("Named ranges") },
              ]}
            />
          )}
          <span className="ws-divider" />
          <Tool
            icon={X}
            label={bench ? "Cancel" : "Cancel edit"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={m.cancel}
          />
          <Tool
            icon={Check}
            label={bench ? "Enter" : "Apply edit"}
            onMouseDown={(e) => e.preventDefault()}
            onClick={apply}
          />
        </>
      )}
      {bench ? (
        <button
          type="button"
          aria-label="Insert function"
          onClick={() => m.command("Insert function")}
        >
          fx
        </button>
      ) : (
        <Tool
          label="Insert function"
          icon={SquareFunction}
          onClick={() => m.command("Insert function")}
        />
      )}
      <textarea
        rows={1}
        aria-label={canvas ? "Formula" : "Formula bar"}
        value={m.editing ? m.draft : m.raw}
        onFocus={() => m.begin("formula")}
        onChange={(e) => {
          if (m.editing !== "formula") m.begin("formula", e.target.value);
          else m.type(e.target.value);
        }}
        onKeyDown={m.editKeys}
        onBlur={m.commit}
      />
      {!canvas && (
        <Tool
          icon={m.formula ? ChevronUp : ChevronDown}
          label={m.simple ? "Expand formula input" : "Expand formula bar"}
          onClick={() => m.toggleFormula(!m.formula)}
        />
      )}
    </div>
  );
}
function Zoom({ m }: Props) {
  return (
    <div className="sh-hline">
      <Tool label="Zoom out" icon={Minus} onClick={() => m.zoomTo(m.zoom - 10)} />
      {m.bench && (
        <input
          aria-label="Zoom"
          type="range"
          min={40}
          max={180}
          value={m.zoom}
          onChange={(e) => m.zoomTo(Number(e.target.value))}
        />
      )}
      {!m.bench && (
        <button type="button" aria-label="Zoom to 100%" onClick={() => m.zoomTo(100)}>
          {m.zoom}%
        </button>
      )}
      <Tool label="Zoom in" icon={Plus} onClick={() => m.zoomTo(m.zoom + 10)} />
      {m.bench && (
        <button type="button" aria-label="Zoom to 100%" onClick={() => m.zoomTo(100)}>
          {m.zoom}%
        </button>
      )}
      {m.canvas && (
        <>
          <Tool label="Fit to width" icon={Maximize} onClick={() => m.command("Fit to width")} />
          <Tool
            label="Inspector"
            icon={PanelRight}
            active={m.panel}
            onClick={() => m.sidebar(!m.panel)}
          />
        </>
      )}
    </div>
  );
}
export function Tabs({ m }: Props) {
  const status = m.table.locked
    ? "Read only"
    : m.multiple
      ? "Count " + m.cells.length + " · Sum " + m.total.toLocaleString()
      : m.editing
        ? "Editing"
        : "Ready";
  return (
    <>
      <div className="sh-footer">
        {m.bench && (
          <>
            <Tool
              label="Previous sheet"
              icon={ChevronLeft}
              disabled={!m.p}
              onClick={() => m.changePage(m.p - 1)}
            />
            <Tool
              label="Next sheet"
              icon={ChevronRight}
              disabled={m.p === m.book.pages.length - 1}
              onClick={() => m.changePage(m.p + 1)}
            />
          </>
        )}
        <div className="sh-page-tabs">
          {m.book.pages.map((pg, i) => (
            <button
              type="button"
              key={pg.name}
              aria-pressed={m.p === i}
              onClick={() => m.changePage(i)}
              onDoubleClick={() => m.command("Rename sheet")}
            >
              {pg.name}
            </button>
          ))}
        </div>
        <Tool
          label={m.canvas ? "Add a page" : m.simple ? "New worksheet" : "New sheet"}
          icon={Plus}
          onClick={m.newSheet}
        />
        <span className="ws-spacer" />
        {m.simple && m.multiple && <span>{status}</span>}
        {!m.bench && <Zoom m={m} />}
      </div>
      {m.bench && (
        <div className="ws-status">
          <span>{status}</span>
          <span className="ws-spacer" />
          <Zoom m={m} />
        </div>
      )}
    </>
  );
}
function Colors({ m, fill }: { m: Model; fill: boolean }) {
  const colors = fill ? fills : textColors;
  return (
    <div className="sh-colors">
      <span>{fill ? "Fill" : "Text"}</span>
      {palette.map((v, i) => {
        const label =
          (v || (fill ? "No" : "Automatic")) +
          (fill ? " fill" : " text") +
          (!fill && !v ? " colour" : "");
        return (
          <button
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={(m.style[fill ? "fill" : "color"] || "") === colors[i]}
            key={label}
            style={fill ? { background: colors[i] } : { color: colors[i] }}
            onClick={() => m.styleCells({ [fill ? "fill" : "color"]: colors[i] })}
          >
            {i === 0 ? <Ban size={15} /> : fill ? "" : "A"}
          </button>
        );
      })}
    </div>
  );
}
function Size({ m, columns }: { m: Model; columns: boolean }) {
  const axis = columns ? "cols" : "rows";
  const index = columns ? m.x : m.y;
  return (
    <label>
      {columns ? "Column width" : "Row height"}
      <input
        type="number"
        className="ws-input"
        key={axis + m.active + m.table[axis][index]}
        defaultValue={m.table[axis][index]}
        onBlur={(e) => {
          if (Number(e.target.value) !== m.table[axis][index])
            m.resize(axis, index, Number(e.target.value));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
function Dimensions({
  m,
  label,
  field,
}: {
  m: Model;
  label: string;
  field: "rows" | "cols" | "x" | "y" | "heads" | "sides" | "foot";
}) {
  const cols = field === "cols",
    dimension = cols || field === "rows";
  const offset = field === "x" ? 48 : field === "y" ? 160 + m.s * 305 : 0;
  const value = dimension
    ? m.table[field].length
    : offset + (m.table[field] ?? (field === "heads" || field === "sides" ? 1 : 0));
  return (
    <label>
      {label}
      <input
        className="ws-input"
        type="number"
        key={field + value}
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const next = Math.round(+e.target.value);
          if (next === value) return;
          m.update((t) => {
            if (dimension) {
              const count = clamp(next, 1, cols ? 40 : 256);
              while (t[field].length < count) t[field].push(cols ? 104 : 28);
              t[field].length = count;
              for (const address of Object.keys(t.cells)) {
                const [c, r] = point(address);
                if (c >= t.cols.length || r >= t.rows.length) {
                  delete t.cells[address];
                  delete t.styles[address];
                  delete t.merges[address];
                }
              }
            } else t[field] = clamp(next, 0, 4000) - offset;
          });
        }}
      />
    </label>
  );
}
function TablePanel({ m }: Props) {
  const moves: [string, LucideIcon][] = [
    ["Bring to front", Layers],
    ["Bring forward", ArrowUp],
    ["Send backward", ArrowDown],
    ["Send to back", Layers],
    ["Duplicate", Copy],
    ["Delete", Trash2],
  ];
  const names = new Set(
    Object.values(m.table.cells).flatMap((v) =>
      [...v.matchAll(/(?:'([^']+)'|(\w+))!/g)].map((x) => x[1] || x[2]),
    ),
  );
  const linked = m.book.pages
    .flatMap((pg, i) => pg.tables.map((t, j) => ({ t, i, j })))
    .filter(
      ({ t }) =>
        t !== m.table &&
        (names.has(t.name) ||
          (m.table.name === "Key numbers" &&
            ["Budget", "Sales by plan", "Assumptions"].includes(t.name))),
    );
  return (
    <>
      <section>
        <div className="sh-hline">
          <Grid2X2 size={18} />
          <div>
            <b>{m.table.name}</b>
            <div>
              {m.table.rows.length} rows, {m.table.cols.length} columns
            </div>
          </div>
        </div>
      </section>
      <section>
        Style
        <div className="sh-table-thumbs">
          {["Band", "Plain", "Statement", "Grid"].map((label) => (
            <button
              type="button"
              key={label}
              aria-pressed={(m.table.theme || "Plain") === label}
              onClick={() =>
                m.update((t) => {
                  t.theme = label;
                  t.grid = label === "Grid";
                  t.banded = label === "Band";
                })
              }
            >
              <i />
              {label}
            </button>
          ))}
        </div>
        <label className="sh-hline">
          Banded rows
          <span className="ws-spacer" />
          <input
            type="checkbox"
            role="switch"
            checked={!!m.table.banded}
            onChange={(e) =>
              m.update((t) => {
                t.banded = e.target.checked;
              })
            }
          />
        </label>
      </section>
      <section>
        Size
        <div className="sh-hline">
          <Dimensions m={m} label="Rows" field="rows" />
          <Dimensions m={m} label="Columns" field="cols" />
        </div>
        <div className="sh-hline">
          <Dimensions m={m} label="Header rows" field="heads" />
          <Dimensions m={m} label="Header cols" field="sides" />
          <Dimensions m={m} label="Footer rows" field="foot" />
        </div>
      </section>
      <section>
        Connected
        {linked.map(({ t, i, j }) => (
          <Button
            variant="ghost"
            key={t.name}
            onClick={() => {
              m.changePage(i);
              m.select([0, 0], [0, 0], j);
              requestAnimationFrame(() =>
                m.gridRef.current
                  ?.querySelector('[data-table="' + j + '"]')
                  ?.scrollIntoView({ block: "center" }),
              );
            }}
          >
            ↙ {t.name}
            <span className="ws-spacer" />
            Reads from
          </Button>
        ))}
        <Button onClick={() => m.command("Chart from this table")}>
          <ChartColumn size={15} />
          Chart this table
        </Button>
      </section>
      <section>
        Arrange
        <div className="sh-hline">
          <Dimensions m={m} label="X" field="x" />
          <Dimensions m={m} label="Y" field="y" />
        </div>
        <div className="sh-hline">
          {moves.map(([label, icon]) => (
            <Tool label={label} key={label} icon={icon} onClick={() => send(m, label)} />
          ))}
        </div>
      </section>
    </>
  );
}
function Inspector({ m }: Props) {
  const value = m.solve(m.table, m.active);
  const borders: [string, LucideIcon][] = [
    ["", SquareDashed],
    ["all", Grid2X2],
    ["outside", Square],
    ["top", Rows3],
    ["bottom", Rows3],
  ];
  if (m.panelTab === "Table") return <TablePanel m={m} />;
  return (
    <>
      <section>
        <div className="sh-hline">
          {m.active}
          <span className="ws-spacer" />
          <span>{typeof value === "number" ? "Number" : "Text"}</span>
        </div>
        <strong>{formatValue(value, m.style) || "Empty cell"}</strong>
        {!m.canvas && <Button onClick={() => m.command("Comment")}>Add or edit note</Button>}
        <div className="sh-hline">
          <span>Insert total</span>
          <span className="ws-spacer" />
          <Button onClick={() => m.command("SUM")}>Sum</Button>
          <Button onClick={() => m.command("AVERAGE")}>Average</Button>
        </div>
      </section>
      <section>
        Number
        <div className="sh-hline">
          <NumberPicker m={m} />
          <Decimals m={m} />
        </div>
      </section>
      <section>
        Text
        <div className="sh-hline">
          <select
            className="ws-input"
            aria-label="Text size"
            value={Math.round(m.fontSize)}
            onChange={(e) => m.styleCells({ size: Number(e.target.value) })}
          >
            {[8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 21, 22, 24, 26, 28, 32, 36, 48].map((n) => (
              <option key={n} value={n}>
                {n} px
              </option>
            ))}
          </select>
          <Emphasis m={m} />
        </div>
        <div className="sh-hline">
          <Alignment m={m} />
          <span className="ws-spacer" />
          <Alignment m={m} vertical />
        </div>
        <label className="sh-hline">
          Wrap text
          <span className="ws-spacer" />
          <input
            type="checkbox"
            role="switch"
            checked={!!m.style.wrap}
            onChange={(e) => m.styleCells({ wrap: e.target.checked })}
          />
        </label>
      </section>
      <section>
        Colour
        <Colors m={m} fill={false} />
        <Colors m={m} fill />
      </section>
      <section>
        Borders
        <div className="sh-hline">
          {borders.map(([name, Icon]) => (
            <Tool
              key={name}
              label={
                name
                  ? name[0].toUpperCase() +
                    name.slice(1) +
                    " border" +
                    (name === "top" || name === "bottom" ? "" : "s")
                  : "No borders"
              }
              icon={Icon}
              active={!!name && m.style.border === name}
              onClick={() => m.border(name)}
            />
          ))}
        </div>
      </section>
      <section>
        Cell size
        <div className="sh-hline">
          <Size m={m} columns />
          <Size m={m} columns={false} />
        </div>
      </section>
    </>
  );
}
function Assistant({ m }: Props) {
  const [value, input] = useState("");
  const submit = () => {
    m.ai(value);
    input("");
  };
  return (
    <div className="sh-chat ws-column">
      <div>
        {m.page.name} · {m.active}
      </div>
      <div className="ws-scroll">
        <p>Ask about the selected formula, adjust numeric inputs, or format a range.</p>
        {m.messages.map((msg, i) => (
          <p key={msg + m.messages.slice(0, i).join("").length} className={i % 2 ? "" : "sh-query"}>
            {msg}
          </p>
        ))}
      </div>
      {[
        "Explain selected formula",
        "Increase selected values by 10%",
        "Format selection as currency",
      ].map((v) => (
        <Button key={v} variant="ghost" onClick={() => m.ai(v)}>
          {v}
        </Button>
      ))}
      <div className="sh-chat-box">
        <textarea
          aria-label="Ask about your workbook"
          placeholder="Ask about your workbook…"
          value={value}
          onChange={(e) => input(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
        />
        <div className="sh-hline">
          {m.active}
          <div className="ws-spacer" />
          <Tool label="Send message" disabled={!value.trim()} icon={ArrowUp} onClick={submit} />
        </div>
      </div>
    </div>
  );
}
export function Sidebar({ m }: Props) {
  if (!m.panel) return null;
  const tabs = m.canvas ? ["Table", "Cell"] : ["Inspector", "AI chat"];
  return (
    <aside className="sh-panel ws-column">
      <div className="ws-toolbar">
        <div className="sh-page-tabs">
          {tabs.map((label) => (
            <button
              type="button"
              key={label}
              aria-pressed={m.panelTab === label}
              onClick={() => m.pickPanel(label)}
            >
              {label}
            </button>
          ))}
        </div>
        <Tool
          label="Close inspector"
          className={m.bench ? "" : "sh-panel-close"}
          icon={X}
          onClick={() => m.sidebar(false)}
        />
      </div>
      {m.panelTab === "AI chat" ? (
        <Assistant m={m} />
      ) : (
        <div className="ws-scroll">
          <Inspector m={m} />
        </div>
      )}
    </aside>
  );
}
export function Dialogs({ m }: Props) {
  const d = m.dialog;
  const close = () => m.present("");
  if (!d) return null;
  const menu = [
    "Help",
    "Find a command",
    "Insert function",
    "Comments",
    "Chart",
    "Export workbook",
    "Info",
    "File",
    "Renderer diagnostics",
    "All worksheets",
    "Custom sort",
    "Borders",
    "Cell actions",
  ].includes(d);
  const allTables = m.book.pages.flatMap((pg) => pg.tables);
  const entries = allTables.flatMap((t) => Object.values(t.cells));

  const confirm = ["Delete sheet", "Reset workbook"].includes(d);
  const matches = [
    ...new Set([
      ...Object.values(compactMenus).flat(),
      "Duplicate worksheet",
      "Add worksheet",
      "Toggle dark mode",
      "Find",
      "Save",
      "Chart",
      "New sheet",
      "Import CSV",
      "Export workbook",
    ]),
  ].filter((v) => v.toLowerCase().includes(m.text.toLowerCase()));
  const comments = Object.entries(m.table.styles).filter(([, style]) => style.comment);
  return (
    <Modal
      title={d === "Insert function" && m.simple ? "Function library" : d}
      open
      onClose={close}
      footer={
        menu ? undefined : (
          <>
            <Button onClick={close}>Cancel</Button>
            <Button variant={confirm ? "danger" : "primary"} onClick={m.apply}>
              {confirm ? d : "Apply"}
            </Button>
          </>
        )
      }
    >
      <div className="sh-modal-body">
        {d === "Cell actions" &&
          [
            "Cut",
            "Copy",
            "Paste",
            "Insert row",
            "Insert column",
            "Delete row",
            "Delete column",
            "Comment",
            "Clear contents",
            "Clear formatting",
          ].map((label) => (
            <Button
              key={label}
              onClick={() => {
                close();
                send(m, label);
              }}
            >
              {label}
            </Button>
          ))}
        {d === "Find and replace" && (
          <div className="sh-hline">
            <input
              className="ws-input"
              aria-label="Replace with"
              placeholder="Replace with"
              value={m.replacement}
              onChange={(e) => m.setReplacement(e.target.value)}
            />
            <Button onClick={() => m.present("Find")}>Find next</Button>
          </div>
        )}
        {d === "Data Validation" && (
          <p>Enter the permitted values separated by commas. Leave empty to remove validation.</p>
        )}
        {d === "Named ranges" && (
          <>
            <p>
              {m.table.name}!{m.area}:{m.last}
            </p>
            {Object.entries(m.book.names || {}).map(([key, value]) => (
              <div className="sh-hline" key={key}>
                <Button onClick={() => m.named(key)}>
                  {key} · {value.sheet}!{value.range}
                </Button>
                <Tool
                  icon={Trash2}
                  label={"Remove " + key}
                  onClick={() =>
                    m.update((_, __, book) => {
                      if (book.names) delete book.names[key];
                    })
                  }
                />
              </div>
            ))}
          </>
        )}
        {d === "Export workbook" &&
          [
            "Editable workbook (.json)",
            "Excel workbook (.xlsx)",
            "Current sheet (.csv)",
            "Print / PDF",
          ].map((label) => (
            <Button
              key={label}
              onClick={() => {
                close();
                send(m, label);
              }}
            >
              {label}
            </Button>
          ))}
        {d === "File" && (
          <>
            <div className="sh-hline">
              {["Back", "Info", "New", "Open", "Save a Copy", "Print"].map((label) => (
                <Button
                  variant="ghost"
                  key={label}
                  onClick={() => {
                    close();
                    if (label !== "Back") send(m, label);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
          </>
        )}
        {["File", "Info", "Renderer diagnostics"].includes(d) && (
          <>
            <h3>{m.book.name}</h3>
            {Object.entries({
              Sheets: m.book.pages.length,
              Tables: allTables.length,
              "Cells with content": entries.filter(Boolean).length,
              Formulas: entries.filter((v) => v.startsWith("=")).length,
              "Defined names": Object.keys(m.book.names || {}).length,
              Charts: allTables.reduce((n, t) => n + t.charts.length, 0),
            }).map(([key, value]) => (
              <div className="sh-hline" key={key}>
                {key}
                <span className="ws-spacer" />
                {value}
              </div>
            ))}
            {d === "Renderer diagnostics" && (
              <p>
                DOM grid · SVG charts · {m.zoom}% · {m.table.rows.length} × {m.table.cols.length}
              </p>
            )}
          </>
        )}
        {d === "All worksheets" &&
          m.book.pages.map((pg, i) => (
            <Button
              key={pg.name}
              onClick={() => {
                m.changePage(i);
                close();
              }}
            >
              {pg.name}
            </Button>
          ))}
        {d === "Custom sort" &&
          ["Sort ascending", "Sort descending"].map((label) => (
            <Button
              key={label}
              onClick={() => {
                close();
                m.command(label);
              }}
            >
              {label} · {m.active}
            </Button>
          ))}
        {d === "Borders" &&
          ["all", "outside", "top", "bottom", "left", "right", ""].map((k) => (
            <Button
              key={k}
              onClick={() => {
                m.border(k);
                close();
              }}
            >
              {k || "No"} borders
            </Button>
          ))}
        {d === "Help" && (
          <>
            <p>
              Double-click a cell or press F2. Drag across cells to select a range. Shift and arrow
              keys extend a selection.
            </p>
            <p>
              Enter formulas beginning with =, for example =SUM(B2:B5) or =Assumptions!B2*3.5. Use
              single quotes for names with spaces.
            </p>
            <p>
              Supported functions: {functions.join(", ")}. Use Ctrl or ⌘ with C, X, V, B, I, U or S.
            </p>
            <p>
              CSV export includes calculated values. Export workbook saves a JSON snapshot with
              formulas and styles.
            </p>
          </>
        )}
        {d === "Chart" && (
          <>
            <p>
              Chart range · {m.area}:{m.last}
            </p>
            <input
              aria-label="Chart title"
              className="ws-input"
              value={m.chartHeading}
              onChange={(e) => m.chartTitle(e.target.value)}
            />
            <Button onClick={() => m.addChart("bar")}>
              <Columns2 size={14} />
              Column chart
            </Button>
            <Button onClick={() => m.addChart("row")}>Bar chart</Button>
            <Button onClick={() => m.addChart("line")}>Line chart</Button>
            <Button onClick={() => m.addChart("doughnut")}>Doughnut chart</Button>
          </>
        )}
        {d === "Insert function" && (
          <input
            type="search"
            aria-label="Search functions"
            placeholder="Search functions"
            className="ws-input"
            value={m.text}
            onChange={(e) => m.setText(e.target.value)}
          />
        )}
        {d === "Insert function" &&
          functions
            .filter((name) => name.includes(m.text.toUpperCase()))
            .map((name) => (
              <Button
                key={name}
                onClick={() => {
                  close();
                  m.insertFunction(name);
                }}
              >
                <Sigma size={14} />
                {name}
              </Button>
            ))}
        {d === "Comments" &&
          (comments.length ? (
            comments.map(([a, st]) => (
              <Button
                key={a}
                onClick={() => {
                  close();
                  m.jump(a);
                }}
              >
                {a} · {st.comment}
              </Button>
            ))
          ) : (
            <p>No comments in this sheet</p>
          ))}
        {(!menu || d === "Find a command") && !confirm && (
          <label>
            {d === "Filter" ? "Show rows containing" : d}
            <input
              className="ws-input"
              aria-label={d}
              value={m.text}
              onChange={(e) => m.setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !menu) m.apply();
              }}
            />
          </label>
        )}
        {d === "Find a command" &&
          matches.map((v) => (
            <Button
              key={v}
              variant="ghost"
              onClick={() => {
                close();
                m.command(v);
              }}
            >
              {v}
            </Button>
          ))}
        {confirm && (
          <p>
            {d === "Delete sheet"
              ? "Remove " + m.page.name + " from this workbook?"
              : "Restore the original example data and formatting?"}
          </p>
        )}
      </div>
    </Modal>
  );
}
