import { useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  ArrowLeftRight,
  ArrowUpDown,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleChevronDown,
  Expand,
  EyeOff,
  Gauge,
  Hash,
  ListChecks,
  Paperclip,
  Percent,
  Plus,
  TextAlignStart,
  Type,
} from "lucide-react";
import routes from "../routes.json";
import { Menu, Tool } from "../ui";
import { display, summarize, type RecordsModel } from "./records-model";
import { type Field, type Row } from "./records-data";

const icons = {
  Text: Type,
  Checkbox: CircleCheck,
  Choice: CircleChevronDown,
  Person: ArrowLeftRight,
  Rating: Gauge,
  Number: Hash,
  Currency: Hash,
  Date: CalendarDays,
  Link: ArrowLeftRight,
  Percent,
  Tags: ListChecks,
  Notes: TextAlignStart,
  Preview: Paperclip,
};
const palette: Record<string, string[]> = {
  green: ["Shipped", "Closed won", "Before day one", "Sheets & Datatables", "Fixed"],
  red: ["Closed lost", "High"],
  pink: ["Design & Illustration"],
  blue: ["Evaluation", "Build", "Documents & Notes", "Engineering", "Triaged", "Discord"],
  purple: ["Contract", "First month", "Design", "Client review", "Media & Motion"],
  yellow: ["Negotiation", "First day", "Medium"],
  teal: ["Qualification", "First week", "Low"],
  orange: ["Review", "Open", "3D & Materials"],
};
function tone(text: string) {
  return Object.keys(palette).find((t) => palette[t].includes(text)) || "neutral";
}
export function Chip({ value }: { value: string }) {
  return <span className={"rec-chip rec-" + tone(value)}>{value}</span>;
}
export function Person({ value }: { value: string }) {
  return (
    <span className="rec-person">
      <i>
        {value
          .split(" ")
          .map((v) => v[0])
          .join("")
          .slice(0, 2)}
      </i>
      {value}
    </span>
  );
}
export function CellValue({ f, v }: { f: Field; v: string }) {
  if (!v) return null;
  switch (f.kind) {
    case "Choice":
      return f.name === "Role" && v === "Design" ? (
        <span className="rec-chip rec-pink">{v}</span>
      ) : (
        <Chip value={v} />
      );
    case "Person":
      return <Person value={v} />;
    case "Checkbox":
      return <Check size={14} />;
    case "Link":
      return <span className="rec-link">{v}</span>;
    case "Tags":
      return (
        <>
          {[...new Set(v.split(","))].map((value) => (
            <Chip key={value} value={value} />
          ))}
        </>
      );
    case "Rating":
      return (
        <span className="rec-rating" aria-label={v + " of 5"}>
          {[1, 2, 3, 4, 5].map((n) => (
            <i key={n} className={n <= +v ? "rec-fill" : ""} />
          ))}
        </span>
      );
    case "Preview":
      return (
        <span className="rec-preview">
          {(v.startsWith("data:image/") || routes.some((r) => r.slug === v)) && (
            <img
              src={v.startsWith("data:image/") ? v : "/previews/" + v + ".webp"}
              alt=""
              loading="lazy"
              onError={(e) => (e.currentTarget.hidden = true)}
            />
          )}
        </span>
      );
    default:
      return <span>{display(f, v)}</span>;
  }
}
function GridCell({ m, r, f, index }: { m: RecordsModel; r: Row; f: Field; index: number }) {
  const [editing, edit] = useState(false);
  const [value, setValue] = useState("");
  const [typing, typed] = useState(false);
  const source = r.values[f.name] || "";
  const active = m.row === r && m.column === f;
  const choices = f.choices || (f.kind === "Rating" ? ["1", "2", "3", "4", "5"] : null);
  function begin() {
    if (m.revenue) return;
    if (f.kind === "Preview") {
      m.record(r);
      return;
    }
    if (f.kind === "Checkbox") {
      m.update(r, f, source ? "" : "1");
      return;
    }
    typed(false);
    setValue(source);
    edit(true);
  }
  function finish() {
    if (editing) m.update(r, f, value);
    edit(false);
  }
  function key(e: KeyboardEvent) {
    if (editing) {
      if (e.key === "Escape") {
        e.preventDefault();
        edit(false);
        m.focus(r, f);
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        finish();
        const target = e.key === "Tab" ? m.fields[m.fields.indexOf(f) + (e.shiftKey ? -1 : 1)] : f;
        m.focus(r, target || f);
      }
      return;
    }
    if (e.key === " " && f.kind === "Checkbox") {
      e.preventDefault();
      begin();
      return;
    }
    if (e.key === "Tab") {
      const next = m.fields[m.fields.indexOf(f) + (e.shiftKey ? -1 : 1)];
      if (next) {
        e.preventDefault();
        m.focus(r, next);
      }
      return;
    }
    if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      begin();
    } else if (
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !m.revenue &&
      f.kind !== "Checkbox"
    ) {
      e.preventDefault();
      typed(true);
      setValue(e.key);
      edit(true);
    } else m.onKey(e, r, f);
  }
  function focus() {
    m.setCell({ row: r.id, col: f.name });
  }
  function choose(v: string) {
    m.update(r, f, v);
    edit(false);
    m.focus(r, f);
  }
  const isNumeric = ["Currency", "Percent", "Number"].includes(f.kind);
  let inputType = isNumeric ? "number" : "text";
  if (f.kind === "Date") inputType = "date";
  const cellLabel = f.name + ", record " + index;
  const checkLabel = m.db ? cellLabel : f.name;
  function fill(e: PointerEvent<HTMLSpanElement>) {
    e.preventDefault();
    e.stopPropagation();
    const y = e.clientY;
    const step = m.db ? 27 : m.view.height;
    function finishFill(end: globalThis.PointerEvent) {
      const from = m.rows.indexOf(r),
        delta = Math.round((end.clientY - y) / step);
      if (!delta) return;
      const to = Math.min(m.rows.length - 1, Math.max(0, from + delta));
      const next = structuredClone(m.table);
      const mark = new Set(
        m.rows.slice(Math.min(from, to), Math.max(from, to) + 1).map((line) => line.id),
      );
      for (const line of next.rows) if (mark.has(line.id)) line.values[f.name] = source;
      m.replace(next);
    }
    document.addEventListener("pointerup", finishFill, { once: true });
  }
  const click = () => {
    focus();
    if (choices || f.kind === "Date") begin();
  };
  return (
    <div
      role="gridcell"
      data-current={active}
      aria-label={cellLabel}
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      onFocus={focus}
      onKeyDown={key}
      onClick={click}
      onPaste={(e) => {
        if (editing || m.revenue) return;
        const content = e.clipboardData.getData("text/plain");
        if (content) {
          e.preventDefault();
          m.pasteRange(r, f, content);
        }
      }}
      onDoubleClick={() => {
        if (f.kind !== "Checkbox") begin();
      }}
      className={"rec-cell" + (isNumeric ? " rec-num" : "")}
    >
      {editing && choices && (
        <select
          autoFocus
          aria-label={"Edit " + f.name}
          onClick={(e) => e.stopPropagation()}
          value={value}
          onChange={(e) => choose(e.target.value)}
          onBlur={() => edit(false)}
        >
          <option value="">None</option>
          {choices.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      )}
      {editing && !choices && (
        <input
          aria-label={"Edit " + f.name}
          type={inputType}
          step="any"
          autoFocus
          onClick={(e) => e.stopPropagation()}
          onFocus={(e) => {
            if (!typing) e.target.select();
          }}
          value={value}
          onBlur={finish}
          onChange={(e) => setValue(e.target.value)}
        />
      )}
      {!editing && f.kind === "Checkbox" && (
        <input
          className="rec-check"
          type="checkbox"
          aria-label={checkLabel}
          checked={source === "1"}
          onChange={begin}
        />
      )}
      {!editing && f.kind !== "Checkbox" && <CellValue f={f} v={source} />}
      {active && !editing && !m.db && m.fields[0] !== f && (
        <span className="rc-fill-handle" title="Drag to fill" onPointerDown={fill} />
      )}
    </div>
  );
}
function Column({ m, f }: { m: RecordsModel; f: Field }) {
  const { view, patch, db, table } = m;
  const Icon = icons[f.kind];
  const primary = table.fields[0] === f;
  function resize(e: PointerEvent<HTMLSpanElement>) {
    const origin = e.clientX;
    const target = e.currentTarget;
    const parent = target.parentElement;
    let width = f.width;
    function move(ev: globalThis.PointerEvent) {
      width = Math.max(65, Math.min(640, f.width + ev.clientX - origin));
      if (parent) parent.style.boxShadow = "inset " + (width - f.width) + "px 0 #94a3b830";
      target.style.transform = "translateX(" + (width - f.width) + "px)";
    }
    function end() {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      if (parent) parent.style.boxShadow = "";
      target.style.transform = "";
      const next = structuredClone(table);
      next.fields[table.fields.indexOf(f)].width = width;
      m.replace(next);
    }
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", end);
  }
  const label = db ? "Options for " + f.name : f.name + " options";
  const items = [
    { label: "Edit field", onClick: () => m.beginField(f), disabled: m.revenue },
    ...(!primary
      ? [
          {
            label: "Insert left",
            onClick: () => {
              m.beginField();
              m.insert(table.fields.indexOf(f));
            },
            disabled: m.revenue,
          },
        ]
      : []),
    {
      label: "Insert right",
      onClick: () => {
        m.beginField();
        m.insert(table.fields.indexOf(f) + 1);
      },
      disabled: m.revenue,
    },
    {
      label: "Sort first to last",
      onClick: () => patch({ sort: f.name, descending: false, extraSorts: [] }),
    },
    {
      label: "Sort last to first",
      onClick: () => patch({ sort: f.name, descending: true, extraSorts: [] }),
    },
    { label: "Filter by this field", onClick: () => m.filter(f) },
    { label: "Group by this field", onClick: () => patch({ group: f.name, extraGroups: [] }) },
    {
      label: "Hide field",
      onClick: () => patch({ hidden: [...view.hidden, f.name] }),
      disabled: primary,
      icon: EyeOff,
    },
    {
      label: "Delete field",
      onClick: () => {
        const next = structuredClone(table);
        next.fields.splice(table.fields.indexOf(f), 1);
        next.rows.forEach((r) => delete r.values[f.name]);
        m.replace(next);
        m.action("Reset view");
      },
      disabled: primary || m.revenue,
    },
  ];
  const sort = () => patch({ sort: f.name, descending: view.sort === f.name && !view.descending });
  return (
    <div className="rec-header" role="columnheader">
      {db && (
        <button type="button" onClick={sort}>
          {f.name}
        </button>
      )}
      <Menu
        label={label}
        trigger={
          db ? (
            <ChevronDown size={13} />
          ) : (
            <>
              <Icon size={14} />
              {f.name}
              {view.sort === f.name && <ArrowUpDown size={11} />}
            </>
          )
        }
        items={items}
      />
      {!m.revenue && <span className="rec-resize" onPointerDown={resize} />}
    </div>
  );
}
function GridRow({ m, r, index }: { m: RecordsModel; r: Row; index: number }) {
  const checked = m.selected.includes(r.id);
  const choose = () =>
    m.select(checked ? m.selected.filter((id) => id !== r.id) : [...m.selected, r.id]);
  const current = m.row === r;
  function selectRow() {
    m.focus(r);
    m.select([r.id]);
  }
  function moveTo(origin: string) {
    if (m.view.sort || !origin || origin === r.id) return;
    const rows = m.table.rows.filter((item) => item.id !== origin);
    const item = m.table.rows.find((line) => line.id === origin);
    if (!item) return;
    const changed = { ...item, values: { ...item.values } };
    if (m.view.group) changed.values[m.view.group] = r.values[m.view.group];
    rows.splice(rows.indexOf(r), 0, changed);
    m.replace({ ...m.table, rows });
  }
  return (
    <div
      className="rec-grid-line rec-record"
      role="row"
      aria-selected={checked}
      style={{ height: m.db ? 27 : m.view.height }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => moveTo(e.dataTransfer.getData("application/x-record"))}
    >
      {m.db ? (
        <button
          type="button"
          aria-label={"Select record " + index}
          className={"rec-selector " + (current ? "is-current" : "")}
          onClick={selectRow}
          onDoubleClick={() => m.record(r)}
        >
          {current && <ChevronRight size={13} fill="currentColor" />}
        </button>
      ) : (
        <div
          className="rec-selector"
          draggable={!m.view.sort && !m.revenue}
          onDragStart={(e) => e.dataTransfer.setData("application/x-record", r.id)}
        >
          {m.view.color && <i className={"rec-band rec-" + tone(r.values[m.view.color])} />}
          <span>{index}</span>
          <input
            aria-label={"Select record " + index}
            type="checkbox"
            className="rec-check"
            checked={checked}
            onChange={choose}
          />
          <Tool label={"Expand record " + index} icon={Expand} onClick={() => m.record(r)} />
        </div>
      )}
      {m.fields.map((f) => (
        <GridCell key={f.name} m={m} r={r} f={f} index={index} />
      ))}
    </div>
  );
}
export function grouped(rows: Row[], key: string, sorted = false) {
  const groups = new Map<string, Row[]>();
  rows.forEach((r) => {
    const value = r.values[key] || "";
    const section = groups.get(value) || [];
    section.push(r);
    groups.set(value, section);
  });
  const entries = Array.from(groups);
  if (sorted) entries.sort(([a], [b]) => a.localeCompare(b));
  return entries;
}
function NewLine({ m, group }: { m: RecordsModel; group: string }) {
  if (m.revenue) return null;
  const add = () => m.append(m.view.group ? { [m.view.group]: group } : {});
  if (m.db)
    return (
      <div className="rec-grid-line rec-new">
        <button type="button" aria-label="Add a record" onClick={add}>
          *
        </button>
        {m.fields.map((f) => (
          <button type="button" aria-label={"Add record with " + f.name} key={f.name} onClick={add}>
            {m.fields[0] === f ? "(New)" : ""}
          </button>
        ))}
      </div>
    );
  return (
    <button
      className="rec-add"
      type="button"
      onClick={add}
      style={{ width: m.fields[0].width + 72 }}
    >
      <Plus size={16} />
      Add record
    </button>
  );
}
function Summary({ m, f }: { m: RecordsModel; f: Field }) {
  const kind = m.view.summaries[f.name];
  const value = summarize(f, m.rows, kind);
  const options = [
    "None",
    "Filled",
    "Empty",
    "Unique",
    "Sum",
    "Average",
    "Min",
    "Max",
    "Percent filled",
  ];
  const change = (name: string) => m.patch({ summaries: { ...m.view.summaries, [f.name]: name } });
  return (
    <div>
      <Menu
        label={"Summary of " + f.name}
        trigger={
          value ? (
            <>
              {kind}
              <strong>{value}</strong>
            </>
          ) : (
            <span>Summarize</span>
          )
        }
        items={options.map((option) => ({
          label: option,
          checked: (kind || "None") === option,
          onClick: () => change(option === "None" ? "" : option),
        }))}
      />
    </div>
  );
}
function Subgroups({
  m,
  rows,
  level,
  numbers,
}: {
  m: RecordsModel;
  rows: Row[];
  level: number;
  numbers: Map<string, number>;
}) {
  const key = m.view.extraGroups[level];
  if (!key)
    return (
      <>
        {rows.map((line) => (
          <GridRow key={line.id} m={m} r={line} index={numbers.get(line.id) || 1} />
        ))}
      </>
    );
  return (
    <>
      {grouped(rows, key, true).map(([label, items]) => {
        const id = String(level) + key + label + items[0].id;
        const folded = m.collapsed.includes(id);
        const Arrow = folded ? ChevronRight : ChevronDown;
        return (
          <div className="rec-section" key={id}>
            <button
              type="button"
              className="rc-subgroup"
              style={{ paddingLeft: 28 + level * 16 }}
              onClick={() => m.toggleFold(id)}
            >
              <Arrow size={14} />
              {key} · {label || "Empty"} ({items.length})
            </button>
            {!folded && <Subgroups m={m} rows={items} level={level + 1} numbers={numbers} />}
          </div>
        );
      })}
    </>
  );
}
export function Grid({ m }: { m: RecordsModel }) {
  const { rows, fields, view, selected, table, db } = m;
  const all = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  const selectAll = () => m.select(all ? [] : rows.map((r) => r.id));
  const template = (db ? "28px " : "72px ") + fields.map((f) => f.width + "px").join(" ") + " 44px";
  const width = (db ? 28 : 72) + fields.reduce((n, f) => n + f.width, 0) + 44;
  const groups = grouped(rows, view.group);
  const col = table.fields.find((f) => f.name === view.group);
  const rowNumber = new Map(rows.map((line, i) => [line.id, i + 1]));
  const summary = m.totals || !db;
  return (
    <div className="ws-scroll rec-frame" ref={m.scroll} role="grid" aria-label={table.name}>
      <div className="rec-sheet" style={{ width, gridTemplateColumns: template }}>
        <div className="rec-grid-line rec-heading" role="row">
          {db ? (
            <button
              type="button"
              className="rec-selector"
              aria-label="Select all records"
              onClick={selectAll}
            />
          ) : (
            <label className="rec-selector">
              <input
                type="checkbox"
                aria-label="Select all records"
                className="rec-check"
                checked={all}
                onChange={selectAll}
              />
            </label>
          )}
          {fields.map((f) => (
            <Column key={f.name} m={m} f={f} />
          ))}
          {!m.revenue && <Tool label="Add a field" icon={Plus} onClick={() => m.beginField()} />}
        </div>
        <div className="rec-lines">
          {groups.map(([key, items]) => {
            const folded = !!view.group && m.collapsed.includes(key);
            const Arrow = folded ? ChevronRight : ChevronDown;
            return (
              <div className="rec-section" key={key}>
                {col && (
                  <button
                    type="button"
                    className="rec-grid-line rec-group"
                    aria-label={(folded ? "Open " : "Close ") + key}
                    onClick={() => m.toggleFold(key)}
                  >
                    <span>
                      <Arrow size={16} />
                      {col.name}
                      {key ? <CellValue f={col} v={key} /> : <i>Empty</i>}
                    </span>
                    <small>{items.length}</small>
                    {fields.slice(1).map((f) => (
                      <div key={f.name}>
                        {f.kind === "Checkbox" && summarize(f, items, "Percent filled")}
                      </div>
                    ))}
                  </button>
                )}
                {!folded && <Subgroups m={m} rows={items} level={0} numbers={rowNumber} />}
                {!folded && <NewLine m={m} group={key} />}
              </div>
            );
          })}
          {!rows.length && (
            <>
              <p className="rec-empty">No matching records</p>
              <NewLine m={m} group="" />
            </>
          )}
        </div>
        {summary && (
          <div className="rec-grid-line rec-summary">
            <span>
              {selected.length ? m.chosen.length + " selected" : rows.length + " records"}
            </span>
            {fields.slice(1).map((f) => (
              <Summary key={f.name} m={m} f={f} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
