import { useState } from "react";
import {
  ArrowDownAZ,
  ArrowUpAZ,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsLeft,
  ChevronsRight,
  ClipboardPaste,
  Copy,
  Database,
  Download,
  Ellipsis,
  FilePlus2,
  FileText,
  Filter,
  FilterX,
  Keyboard,
  ListTodo,
  PanelLeft,
  Play,
  Plus,
  Printer,
  Redo2,
  RefreshCw,
  Rows3,
  Save,
  Search,
  Sigma,
  Table2,
  TableProperties,
  Trash2,
  Undo2,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button, Menu, Tool } from "../ui";
import { Backstage } from "./records-studio";
import { Views } from "./records-views";
import type { RecordsModel } from "./records-model";

const ribbons: Record<string, Record<string, string[][]>> = {
  File: {
    Workspace: [["Save"], ["New table", "Import data"]],
    Share: [["Export CSV", "Export JSON", "Print"]],
  },
  Home: {
    Views: [["View"]],
    Clipboard: [["Paste"], ["Copy"]],
    "Sort & Filter": [["Ascending", "Descending", "Remove filter"], ["Filter"]],
    Records: [["Refresh all"], ["New", "Delete", "Totals"]],
    Find: [["Find"], ["Select all"]],
    History: [["Undo", "Redo"]],
  },
  Create: {
    Tables: [["Table"], ["Table design"]],
    Queries: [["Query design"]],
    Forms: [["Form"]],
    Reports: [["Report"]],
    Macros: [["Macro"]],
  },
  "External data": {
    Import: [
      ["New data source"],
      ["Append records", "JSON File", "Import text"],
      ["Database file"],
    ],
    Export: [["Text file"], ["JSON"], ["Export database"], ["PDF Report"]],
  },
  "Database tools": { Tools: [["Relationships"], ["Validate database"], ["SQL Query"]] },
  Help: { Help: [["About database studio"], ["Keyboard shortcuts"]] },
};
const symbols: Record<string, LucideIcon> = {
  View: Table2,
  Paste: ClipboardPaste,
  Copy: Copy,
  Ascending: ArrowUpAZ,
  Descending: ArrowDownAZ,
  "Remove filter": FilterX,
  Filter: Filter,
  "Refresh all": RefreshCw,
  New: FilePlus2,
  Delete: Trash2,
  Totals: Sigma,
  Find: Search,
  "Select all": Table2,
  Undo: Undo2,
  Redo: Redo2,
  "New table": TableProperties,
  "Export CSV": Download,
  "Export JSON": Download,
  "Import data": Upload,
  Print: Printer,
  Save: Save,
  "Keyboard shortcuts": Keyboard,
  "New query": Filter,
  "Add a field": Plus,
  Report: FileText,
  Form: ListTodo,
};
function RibbonCommand({ m, label }: { m: RecordsModel; label: string }) {
  const Icon = symbols[label] || Database;
  const inactive =
    (label === "Undo" && !m.undo) ||
    (label === "Redo" && !m.redo) ||
    (!m.chosen.length && ["Delete", "Copy"].includes(label)) ||
    (m.revenue && ["Delete", "Paste", "New", "Add a field", "Form", "Design"].includes(label));
  if (label === "View")
    return (
      <Menu
        trigger={
          <>
            <Icon size={15} />
            View
          </>
        }
        label="View"
        items={["Grid", "Form", "Report", "Design"].map((v) => ({
          label: v === "Grid" ? "Datasheet View" : v + " View",
          checked: v === m.view.mode,
          onClick: () => m.patch({ mode: v as "Grid" | "Form" | "Report" | "Design" }),
          disabled: m.revenue && ["Form", "Design"].includes(v),
        }))}
      />
    );
  function run() {
    if (label === "New query") {
      m.setFilterDraft(m.view.filters);
      m.setDraftAny(false);
    }
    m.action(label);
  }
  return (
    <button
      type="button"
      disabled={inactive}
      onClick={run}
      aria-pressed={label === "Totals" ? m.totals : undefined}
    >
      <Icon size={15} />
      {label === "Import text"
        ? "Text file"
        : label === "Export database"
          ? "Database file"
          : label}
    </button>
  );
}
function Ribbon({ m }: { m: RecordsModel }) {
  const [selected, choose] = useState("Home");
  const [show, toggle] = useState(true);
  return (
    <>
      <div className="rec-ribbon-tabs ws-toolbar">
        {Object.keys(ribbons).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === selected}
            onClick={() => {
              if (key === "File") {
                m.page(true);
                return;
              }
              choose(key);
              toggle(true);
            }}
          >
            {key}
          </button>
        ))}
        <span className="ws-spacer" />
        <Tool
          icon={show ? ChevronUp : ChevronDown}
          label={show ? "Collapse ribbon" : "Expand ribbon"}
          onClick={() => toggle(!show)}
        />
      </div>
      {show && (
        <div className="rec-ribbon ws-toolbar">
          {Object.entries(ribbons[selected]).map(([group, sets]) => (
            <div key={group} className="rec-ribbon-group">
              {sets.map((commands) => (
                <div
                  key={commands[0]}
                  className={
                    commands.length === 1 && (sets[0] === commands || commands[0] === "Filter")
                      ? "rec-command-tall"
                      : "rec-command"
                  }
                >
                  {commands.map((cmd) => (
                    <RibbonCommand key={cmd} label={cmd} m={m} />
                  ))}
                </div>
              ))}
              <small>{group}</small>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
const objects: Record<string, LucideIcon> = {
  Tables: Table2,
  Queries: Rows3,
  Forms: ListTodo,
  Reports: FileText,
  Macros: Play,
};
function Objects({ m }: { m: RecordsModel }) {
  const [closed, toggle] = useState<string[]>([]);
  const [query, search] = useState("");
  const groups: Record<string, string[]> = {
    Tables: m.tables.map((t) => t.name),
    Queries: [
      "UK Customer Accounts",
      "Unpaid Orders",
      "Revenue by Customer",
      ...m.queries.map((q) => q.name),
    ],
    Forms: ["Customer Details", "Product Details"],
    Reports: ["Customer Directory", "Revenue Summary"],
    Macros: ["Open Account Directory"],
  };
  for (const item of m.state.objects || []) groups[item.kind].push(item.name);
  function change(key: string) {
    toggle(closed.includes(key) ? closed.filter((n) => n !== key) : [...closed, key]);
  }
  function view(name: string, mode: "Grid" | "Design") {
    m.switchTab(name, mode === "Design");
  }
  return (
    <aside className="rec-db-objects ws-column">
      <div>
        <strong>All database objects</strong>
        <Tool icon={ChevronsLeft} label="Collapse object navigation" onClick={() => m.nav(false)} />
      </div>
      <input
        className="ws-input"
        placeholder="Search..."
        aria-label="Search database objects"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="ws-scroll">
        {Object.keys(groups).map((key) => {
          const Icon = objects[key];
          const hidden = closed.includes(key);
          const Arrow = hidden ? ChevronRight : ChevronDown;
          const matches = groups[key].filter((n) => n.toLowerCase().includes(query.toLowerCase()));
          return matches.length ? (
            <section key={key}>
              <button type="button" aria-expanded={!hidden} onClick={() => change(key)}>
                <Arrow size={15} />
                {key}
              </button>
              {!hidden &&
                matches.map((name) => (
                  <div key={name} className="rec-object" data-active={m.active === name}>
                    <button type="button" onClick={() => m.switchTab(name)}>
                      <Icon size={15} />
                      {name}
                    </button>
                    <Menu
                      trigger={<Ellipsis size={14} />}
                      label={"Actions for " + name}
                      items={[
                        { label: "Open", onClick: () => m.switchTab(name) },
                        ...(key === "Tables"
                          ? [
                              {
                                label: "Design View",
                                onClick: () => view(name, "Design"),
                              },
                            ]
                          : []),
                        ...(key === "Tables" ||
                        m.state.objects?.some((o) => o.name === name) ||
                        m.queries.some((q) => q.name === name)
                          ? [
                              { label: "Rename", onClick: () => m.request("Rename object", name) },
                              {
                                label: "Delete",
                                onClick: () => m.request("Delete object", name),
                                disabled: key === "Tables" && m.tables.length === 1,
                              },
                            ]
                          : []),
                        {
                          label: "Close",
                          onClick: () => m.closeTab(name),
                          disabled: !m.tabs.includes(name),
                        },
                      ]}
                    />
                  </div>
                ))}
            </section>
          ) : null;
        })}
      </div>
    </aside>
  );
}
function Navigation({ m }: { m: RecordsModel }) {
  const { rows, row, view, patch } = m;
  const cursor = rows.indexOf(row);
  const count = rows.length;
  function go(index: number) {
    if (rows[index]) m.focus(rows[index]);
  }
  return (
    <div className="ws-toolbar rec-dbnavigate">
      Record:
      <Tool label="First record" icon={ChevronsLeft} disabled={cursor <= 0} onClick={() => go(0)} />
      <Tool
        label="Previous record"
        icon={ChevronLeft}
        disabled={cursor <= 0}
        onClick={() => go(cursor - 1)}
      />
      <input
        type="number"
        min="1"
        aria-label="Record number"
        max={count}
        value={cursor + 1}
        onChange={(e) => go(+e.target.value - 1)}
        className="ws-input"
      />
      of {count}
      <Tool
        label="Next record"
        icon={ChevronRight}
        disabled={cursor >= count - 1}
        onClick={() => go(cursor + 1)}
      />
      <Tool
        label="Last record"
        icon={ChevronsRight}
        disabled={cursor >= count - 1}
        onClick={() => go(count - 1)}
      />
      <Tool label="New record" icon={Plus} disabled={m.revenue} onClick={() => m.record()} />
      <Button variant="ghost" onClick={() => m.action("Remove filter")}>
        {view.filters.length || view.search ? "Clear filter" : "No filter"}
      </Button>
      <input
        ref={m.searchRef}
        placeholder="Search"
        aria-label="Search"
        value={view.search}
        onChange={(e) => patch({ search: e.target.value })}
        className="ws-input"
        type="search"
      />
    </div>
  );
}
export function Studio({ m }: { m: RecordsModel }) {
  if (m.filePage)
    return (
      <>
        <Backstage m={m} />
        <div className="ws-status">{m.status}</div>
      </>
    );
  return (
    <div className="rec-app rec-db ws-column">
      <Ribbon m={m} />
      <div className="ws-split">
        {m.objectNav && <Objects m={m} />}
        <div className="ws-column rec-dbsheet">
          <div className="ws-toolbar rec-db-tabs">
            {!m.objectNav && (
              <Tool label="Database objects" icon={PanelLeft} onClick={() => m.nav(true)} />
            )}
            {m.tabs.map((name) => (
              <div key={name}>
                <button
                  type="button"
                  aria-pressed={name === m.active}
                  onClick={() => m.switchTab(name)}
                >
                  <Table2 size={16} />
                  {name}
                </button>
                <Tool icon={X} label={"Close " + name} onClick={() => m.closeTab(name)} />
              </div>
            ))}
          </div>
          {m.active ? (
            <>
              <Views key={m.active} m={m} />
              <Navigation m={m} />
            </>
          ) : (
            <div className="rec-empty">
              <Button onClick={() => m.nav(true)}>Open database objects</Button>
            </div>
          )}
        </div>
      </div>
      <div className="ws-status">{m.status}</div>
    </div>
  );
}
