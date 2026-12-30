import { useContext, useEffect } from "react";
import {
  ArrowUpDown,
  Database,
  Download,
  EyeOff,
  Filter,
  Group,
  ListTree,
  PaintBucket,
  Plus,
  Rows3,
  Search,
  Table2,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { Button, Header, Menu, Tool } from "../ui";
import { Shell } from "../shell";
import { type RecordsModel, useRecords } from "./records-model";
import { Fields } from "./records-controls";
import { RecordPanel } from "./records-panel";
import { Dialogs } from "./records-dialogs";
import { Studio } from "./records-database";
import { Views } from "./records-views";
import "./records.css";

function FileMenus({ m }: { m: RecordsModel }) {
  const menus: Record<string, string[]> = {
    File: ["Open base", "Save base", "Import CSV", "Export view as CSV", "Export JSON", "Print"],
    Edit: [
      "Undo",
      "Redo",
      "Duplicate record",
      "Delete records",
      "Find in view",
      "Copy",
      "Paste",
      "Select all",
    ],
    Data: ["New field", "New table", "Rename table", "Delete table", "Reset view"],
  };
  if (m.list) delete menus.Data;
  return (
    <div className="rec-file-menus">
      {Object.entries(menus).map(([key, commands]) => (
        <Menu
          key={key}
          trigger={key}
          items={commands.map((label) => ({
            label,
            onClick: () => m.action(label),
            disabled:
              (label === "Undo" && !m.undo) ||
              (label === "Redo" && !m.redo) ||
              (!m.chosen.length && ["Duplicate record", "Copy", "Delete records"].includes(label)),
          }))}
        />
      ))}
    </div>
  );
}
function trigger(Graphic: LucideIcon, label: string, n = 0) {
  return (
    <span className={n ? "rec-engaged" : ""}>
      <Graphic size={15} />
      {label}
      {n > 0 && <small>{n}</small>}
    </span>
  );
}
function Bars({ m }: { m: RecordsModel }) {
  const { view, table, tables, patch, active, list } = m;
  const visibleFields = table.fields;
  const hidden = visibleFields.filter((f) => view.hidden.includes(f.name)).length;
  const listTitle = table.name + " by " + view.group.toLowerCase();
  let viewName = "All " + table.name.toLowerCase();
  if (view.mode === "Board") viewName = "Board";
  else if (view.group) viewName = list ? listTitle : "By " + view.group.toLowerCase();
  else if (list) viewName = "List";
  const Icon = list ? ListTree : Table2;
  const groups = table.fields.filter((f) => !["Notes", "Preview"].includes(f.kind));
  return (
    <>
      <div className="ws-toolbar rec-tabs">
        <div
          role="tablist"
          aria-label="Tables"
          onKeyDown={(e) => {
            if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
            const count = tables.length;
            const current = tables.findIndex((t) => t.name === active);
            let next = (current + (e.key === "ArrowRight" ? 1 : -1) + count) % count;
            if (e.key === "Home") next = 0;
            if (e.key === "End") next = count - 1;
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
            m.switchTab(tables[next].name);
          }}
        >
          {tables.map((t) => (
            <button
              key={t.name}
              type="button"
              role="tab"
              aria-selected={active === t.name}
              tabIndex={active === t.name ? 0 : -1}
              onClick={() => m.switchTab(t.name)}
            >
              {t.name}
              <span>{t.rows.length}</span>
            </button>
          ))}
        </div>
        <Tool label="New table" icon={Plus} onClick={() => m.open("New table")} />
      </div>
      <div className="ws-toolbar rec-controls">
        <Menu
          label="View options"
          trigger={
            <>
              <Icon size={14} />
              {viewName}
            </>
          }
          items={[
            {
              label: "Grid",
              checked: view.mode === "Grid",
              onClick: () =>
                patch({
                  mode: "Grid",
                  group: "",
                  height: table.name === "Screens" ? 56 : 32,
                  hidden: [],
                  extraGroups: [],
                }),
            },
            {
              label: "List",
              checked: list,
              onClick: () =>
                patch({
                  mode: "List",
                  group: view.group || groups.find((f) => f.kind === "Choice")?.name || "",
                  hidden: table.fields.slice(5).map((f) => f.name),
                }),
            },
            {
              label: "Board",
              checked: view.mode === "Board",
              onClick: () => patch({ mode: "Board" }),
            },
            { label: "Reset view", onClick: () => m.action("Reset view") },
          ]}
        />
        <span className="ws-divider" />
        {list && table.name === "Screens" && (
          <Menu
            label={view.relation ? "Sub-records: " + view.relation : "Sub-records"}
            trigger={trigger(
              ListTree,
              view.relation ? "Sub-records: " + view.relation : "Sub-records",
            )}
            items={["None", "Owner", "Release", "Feedback"].map((label) => ({
              label,
              checked: label === (view.relation || "None"),
              onClick: () =>
                patch({ relation: label === "None" ? "" : label, showSub: label === "Feedback" }),
            }))}
          />
        )}
        <Fields m={m} label="Hide fields">
          {trigger(EyeOff, "Hide fields", hidden)}
        </Fields>
        <Fields m={m} label="Filter">
          {trigger(Filter, "Filter", view.filters.length)}
        </Fields>
        <Fields m={m} label="Group">
          {trigger(Group, "Group", view.group ? 1 + view.extraGroups.length : 0)}
        </Fields>
        <Fields m={m} label="Sort">
          {trigger(ArrowUpDown, "Sort", view.sort ? 1 + view.extraSorts.length : 0)}
        </Fields>
        {!list && (
          <>
            <Fields m={m} label="Colour">
              {trigger(PaintBucket, "Colour", view.color ? 1 : 0)}
            </Fields>
            <Menu
              label="Row height"
              trigger={trigger(Rows3, "Row height")}
              items={[32, 40, 56, 80].map((height, i) => ({
                label: ["Short", "Medium", "Tall", "Extra tall"][i],
                checked: height === view.height,
                onClick: () => patch({ height }),
              }))}
            />
          </>
        )}
        {m.selected.length > 0 && m.chosen.length > 0 && (
          <Button variant="ghost" onClick={() => m.open("Delete records")}>
            <Trash2 size={14} />
            Delete {m.chosen.length}
          </Button>
        )}
        <span className="ws-spacer" />
        <label className="rec-search">
          <Search size={14} />
          <input
            ref={m.searchRef}
            placeholder="Find in view"
            value={view.search}
            onChange={(e) => patch({ search: e.target.value })}
            type="search"
          />
        </label>
      </div>
    </>
  );
}
export default function Records({ slug }: { slug: string }) {
  const m = useRecords(slug);
  const { route } = useContext(Shell);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (e.key === "Escape" && m.dialog === "Record details") {
        m.open("");
        return;
      }
      if (m.dialog) return;
      if (e.key === "Insert") {
        e.preventDefault();
        m.append();
        return;
      }
      if (e.key === "F6" && m.db) {
        e.preventDefault();
        m.nav(true);
        requestAnimationFrame(() =>
          document.querySelector<HTMLInputElement>(".rec-db-objects input")?.focus(),
        );
        return;
      }
      if (!e.ctrlKey && !e.metaKey) return;
      if (e.key.toLowerCase() === "o") {
        e.preventDefault();
        m.openFile("Open base");
      }
      if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        m.action("Find");
      }
      if (e.key.toLowerCase() === "d") {
        e.preventDefault();
        m.action("Duplicate");
      }
      if (e.key === "F1" && m.db) {
        e.preventDefault();
        document.querySelector<HTMLButtonElement>(".rec-ribbon-tabs .ws-tool")?.click();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [m]);

  const title = (
    <div className="rec-title">
      {route?.name}
      <FileMenus m={m} />
    </div>
  );
  const add = (
    <Button variant="primary" onClick={() => m.append()}>
      <Plus size={15} />
      Add record
    </Button>
  );
  const exp = (
    <Button variant="primary" onClick={m.saveBase}>
      <Download size={15} />
      Export
    </Button>
  );
  return (
    <>
      <Header
        icon={Database}
        title={m.db ? undefined : title}
        subtitle={m.db ? m.state.title || "Shadcnblocks" : undefined}
        actions={m.db ? exp : add}
        undo={m.undo}
        redo={m.redo}
      />
      {m.db ? (
        <Studio m={m} />
      ) : (
        <div className="rec-app ws-column">
          <Bars m={m} />
          <div className="ws-split">
            <Views key={m.active} m={m} />
            {m.dialog === "Record details" && m.detail && (
              <RecordPanel m={m} detail={m.detail} key={m.detail.row.id} />
            )}
          </div>
        </div>
      )}
      <input
        type="file"
        accept=".csv,.tsv,.json"
        hidden
        ref={m.fileRef}
        onChange={(e) => {
          void m.importFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Dialogs m={m} key={m.dialog} />
    </>
  );
}
