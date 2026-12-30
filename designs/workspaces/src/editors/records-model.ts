import { useEffect, useMemo, useState, useRef, type KeyboardEvent } from "react";
import { download, notify, useHistory } from "../ui";
import { kinds, field, makeTable, samples, type Table, type Row, type Field } from "./records-data";

const validNames = (names: unknown) =>
  Array.isArray(names) && names.every((s) => typeof s === "string");

export const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
export function display(f: Field, value: string) {
  if (!value) return "";
  if (f.kind === "Currency" && Number.isFinite(+value)) return money.format(+value);
  if (f.kind === "Percent") return value + "%";
  if (f.kind === "Date" && !isNaN(Date.parse(value))) return dateFormat.format(new Date(value));
  if (f.kind === "Checkbox") return value === "1" ? "Yes" : "No";
  return value;
}
export function normalize(f: Field, value: string) {
  if (f.kind === "Checkbox") return /^(true|1|y|yes|checked)$/i.test(value) ? "1" : "";
  if (["Currency", "Percent", "Number", "Rating"].includes(f.kind) && value) {
    const raw = Number(value.replace(/[$,%]/g, ""));
    if (!Number.isFinite(raw)) return "";
    if (f.kind === "Rating") return String(Math.max(0, Math.min(5, Math.round(raw))));
    if (f.kind === "Percent") return String(Math.max(0, Math.min(100, raw)));
    return String(raw);
  }
  return value;
}
function plainCell(value: string) {
  return /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
}
function csvLine(values: string[]) {
  return values.map((v) => '"' + plainCell(v).replaceAll('"', '""') + '"').join(",");
}
export function parseRows(input: string) {
  const raw = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const sep = raw.split("\n", 1)[0].includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') {
      if (quoted && raw[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      row.push(value);
      value = "";
    } else if (ch === "\n" && !quoted) {
      row.push(value);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      value = "";
    } else value += ch;
  }
  if (quoted) throw Error("A quoted field is not closed.");
  if (row.length || value) rows.push([...row, value]);
  return rows;
}

type Mode = "Grid" | "List" | "Board" | "Form" | "Report" | "Design";
export interface Condition {
  id: string;
  field: string;
  op: string;
  value: string;
}
export interface View {
  mode: Mode;
  search: string;
  group: string;
  sort: string;
  descending: boolean;
  color: string;
  hidden: string[];
  height: number;
  filters: Condition[];
  any: boolean;
  showSub: boolean;
  relation: string;
  extraGroups: string[];
  extraSorts: { field: string; descending: boolean }[];
  order: string[];
  summaries: Record<string, string>;
}
const listFields: Record<string, string[]> = {
  "owner-list": ["Screen", "Status", "Release", "Effort", "Due"],
  "release-overview": ["Screen", "Category", "Status", "Owner", "Due"],
};
function setup(slug: string, t: Table): View {
  const list = t.name === "Screens" && !!listFields[slug];
  const owner = slug === "owner-list",
    tasks = t.name === "Onboarding";
  const visible = list ? listFields[slug] : t.fields.map((f) => f.name);
  let group = tasks ? "When" : "";
  if (list) group = owner ? "Owner" : "Release";
  return {
    mode: list ? "List" : "Grid",
    search: "",
    group,
    sort: list ? "Due" : "",
    descending: false,
    color: tasks ? "When" : "",
    hidden: t.fields.filter((f) => !visible.includes(f.name)).map((f) => f.name),
    height: t.name === "Screens" ? 56 : 32,
    filters: [],
    any: false,
    showSub: owner,
    relation: owner ? "Feedback" : "",
    extraGroups: [],
    extraSorts: [],
    order: visible,
    summaries: {
      "Forecast value": "Sum",
      "Signed value": "Sum",
      Probability: "Average",
      Effort: "Sum",
      Priority: t.name === "Screens" ? "Average" : "",
      Complete: "Percent filled",
    },
  };
}
function test(row: Row, filter: Condition) {
  const v = (row.values[filter.field] || (filter.value === "0" ? "0" : "")).toLowerCase(),
    x = filter.value.toLowerCase();
  if (!x && !filter.op.endsWith("empty")) return true;
  switch (filter.op) {
    case "is":
      return v === x;
    case "is not":
      return v !== x;
    case "is empty":
      return !v;
    case "is not empty":
      return !!v;
    case "at least":
      return +v >= +x;
    case "at most":
      return +v <= +x;
    case "greater than":
      return +v > +x;
    case "less than":
      return +v < +x;
    case "does not contain":
      return !v.includes(x);
    default:
      return v.includes(x);
  }
}
function filterRows(table: Table, v: View) {
  const text = v.search.trim().toLowerCase();
  const result = table.rows.filter((r) => {
    if (
      v.filters.length &&
      !(v.any ? v.filters.some((c) => test(r, c)) : v.filters.every((c) => test(r, c)))
    )
      return false;
    return (
      !text || table.fields.some((f) => display(f, r.values[f.name]).toLowerCase().includes(text))
    );
  });
  if (v.sort) {
    const rules = [{ field: v.sort, descending: v.descending }, ...v.extraSorts];
    result.sort((a, b) => {
      for (const rule of rules) {
        const x = a.values[rule.field] || "",
          y = b.values[rule.field] || "";
        const order =
          Number.isFinite(+x) && Number.isFinite(+y)
            ? +x - +y
            : x.localeCompare(y, undefined, { numeric: true });
        if (order) return rule.descending ? -order : order;
      }
      return 0;
    });
  }
  return result;
}
export function summarize(f: Field, rows: Row[], kind: string) {
  if (!kind) return "";
  const values = rows.map((row) => row.values[f.name]).filter(Boolean);
  const numbers = values.map(Number).filter(Number.isFinite);
  const sum = numbers.reduce((a, b) => a + b, 0);
  switch (kind) {
    case "Min":
      return numbers.length ? display(f, String(Math.min(...numbers))) : "";
    case "Max":
      return numbers.length ? display(f, String(Math.max(...numbers))) : "";
    case "Empty":
      return String(rows.length - values.length);
    case "Filled":
    case "Count":
      return String(values.length);
    case "Unique":
      return String(new Set(values).size);
    case "Percent filled":
      return Math.round((100 * values.length) / (rows.length || 1)) + "%";
    case "Average":
      return display(f, (sum / (numbers.length || 1)).toFixed(1));
    case "Sum":
      return display(f, String(+sum.toFixed(2)));
    default:
      return "";
  }
}

export const uid = () => crypto.randomUUID();
interface Query {
  name: string;
  source: string;
  filters: Condition[];
  any?: boolean;
  projection?: string[];
  limit?: number;
  sort?: string;
  descending?: boolean;
}
interface Model {
  title?: string;
  objects?: { name: string; source: string; kind: "Forms" | "Reports" | "Macros" }[];
  tables: Table[];
  queries: Query[];
}
export function useRecords(slug: string) {
  const db = slug === "database-studio";
  const initial = useMemo<Model>(() => ({ tables: samples(slug), queries: [] }), [slug]);
  const { state, set, undo, redo, save } = useHistory(initial);
  const { tables, queries } = state;
  const [active, activate] = useState(tables[0].name);
  useEffect(() => {
    if (!active || db || tables.some((t) => t.name === active)) return;
    activate(tables[0].name);
    open("");
    select([]);
  }, [tables, active, db]);

  const [tabs, setTabs] = useState([tables[0].name]);
  const [views, setViews] = useState<Record<string, View>>({});
  const [selected, select] = useState<string[]>([]);
  const [collapsed, fold] = useState<string[]>([]);
  const [current, setCell] = useState({ row: "", col: "" });
  const [dialog, open] = useState("");
  const [editor, edit] = useState<Field>();
  const [detail, setDetail] = useState<{ table: Table; row: Row; fresh: boolean }>();
  const [insertAt, insert] = useState<number>();
  const [objectName, object] = useState("");
  const [filePage, page] = useState(false);
  const [inputMode, chooseFile] = useState("");
  const [status, setStatus] = useState("Ready");
  const [objectNav, nav] = useState(!matchMedia("(max-width:850px)").matches);
  const [totals, showTotals] = useState(false);
  const [filterDraft, setFilterDraft] = useState<Condition[]>([]);
  const [draftAny, setDraftAny] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sources: Record<string, string> = {
    "UK Customer Accounts": "Customers",
    "Unpaid Orders": "Orders",
    "Customer Details": "Customers",
    "Product Details": "Products",
    "Customer Directory": "Customers",
    "Revenue Summary": "Revenue by Customer",
  };
  const entity = state.objects?.find((o) => o.name === active);
  const query = queries.find((q) => q.name === active);
  const source =
    entity?.source || query?.source || (Object.hasOwn(sources, active) ? sources[active] : active);
  const tableBy = (name: string) => tables.find((t) => t.name === name);
  const revenue = source === "Revenue by Customer";
  function revenueTable() {
    const orders = tableBy("Orders")?.rows || [];
    const list = tableBy("Customers")?.rows || [];
    return makeTable(
      "Revenue by Customer",
      [
        field("Company", "Text", 230),
        field("Orders", "Number"),
        field("Revenue", "Currency"),
        field("Paid", "Currency"),
      ],
      list.map((c) => {
        const matched = orders.filter((o) => o.values.Company === c.values.Company);
        const total = matched.reduce((a, r) => a + Number(r.values.Total || 0), 0);
        const paid = matched
          .filter((r) => r.values.Paid)
          .reduce((a, r) => a + Number(r.values.Total || 0), 0);
        return [c.values.Company, matched.length, total, paid];
      }),
    );
  }
  const table = revenue ? revenueTable() : tableBy(source) || tables[0];
  const preset = setup(slug, table);
  if (active === "UK Customer Accounts")
    preset.filters = [{ id: "uk", field: "Country", op: "is", value: "UK" }];
  if (active === "Unpaid Orders")
    preset.filters = [{ id: "unpaid", field: "Paid", op: "is empty", value: "" }];
  if (query) {
    preset.filters = query.filters;
    preset.any = !!query.any;
    preset.sort = query.sort || "";
    preset.descending = !!query.descending;
  }
  if (entity) preset.mode = entity.kind === "Forms" ? "Form" : "Report";

  if (["Customer Details", "Product Details"].includes(active)) preset.mode = "Form";
  if (["Customer Directory", "Revenue Summary"].includes(active)) preset.mode = "Report";
  const view = views[active] || preset;
  const list = view.mode === "List";
  const available = query?.projection
    ? query.projection.flatMap((name) => table.fields.filter((f) => f.name === name))
    : table.fields;
  const visible = (available.length ? available : table.fields).filter(
    (f, i) => !i || !view.hidden.includes(f.name),
  );
  const fields = list
    ? visible.toSorted(
        (a, b) =>
          (view.order.includes(a.name) ? view.order.indexOf(a.name) : 999) -
          (view.order.includes(b.name) ? view.order.indexOf(b.name) : 999),
      )
    : visible;
  const rows = filterRows(table, view).slice(0, query?.limit);
  const row = rows.find((r) => r.id === current.row) || rows[0];
  const column = fields.find((f) => f.name === current.col) || fields[0];
  const cells = rows.filter((r) => selected.includes(r.id));
  const chosen = cells.length ? cells : rows.filter((r) => r === row);
  function patch(p: Partial<View>) {
    setViews((v) => ({ ...v, [active]: { ...(v[active] || preset), ...p } }));
  }
  function resetDatabase(t: Table, title: string) {
    set({ tables: [t], title, queries: [] });
    setTabs([t.name]);
    switchTab(t.name);
    setViews({});
    page(false);
  }
  function switchTab(name: string, design = false) {
    const key = name === "Open Account Directory" ? "Customer Directory" : name;
    if (design) {
      const target = tableBy(key);
      if (target)
        setViews((previous) => ({
          ...previous,
          [key]: { ...(previous[key] || setup(slug, target)), mode: "Design" },
        }));
    }
    // Grouped lists are landing views. Opening a linked table returns to
    // the grid on the next visit, unless the user configured a custom view.
    if (!db && list && key !== active && !views[active]) {
      setViews((prev) => ({ ...prev, [active]: setup("roadmap-base", table) }));
    }
    activate(key);
    setTabs((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setCell({ row: "", col: "" });
    select([]);
    fold([]);
    open("");
    if (innerWidth < 850) nav(false);
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollLeft = 0;
  }
  function closeTab(name: string) {
    const left = tabs.filter((t) => t !== name);
    setTabs(left);
    if (active === name) activate(left.at(-1) || "");
  }
  function replace(t: Table) {
    set((s) => ({ ...s, tables: s.tables.map((item) => (item.name === t.name ? t : item)) }));
  }
  function update(r: Row, f: Field, value: string) {
    if (revenue) return;
    const normalized = normalize(f, value);
    if (normalized === r.values[f.name]) return;
    if (
      f.name === "ID" &&
      (!normalized || table.rows.some((line) => line.id !== r.id && line.values.ID === normalized))
    )
      return notify("Use a unique ID");
    if (
      (table.fields[0] === f && ["People", "Releases", "Screens"].includes(table.name)) ||
      (["Customers", "Products"].includes(table.name) && ["Company", "Product"].includes(f.name))
    ) {
      if (
        !normalized ||
        table.rows.some((other) => other !== r && other.values[f.name] === normalized)
      )
        return notify("Use a unique value");
      saveRecord(table, { ...r, values: { ...r.values, [f.name]: normalized } }, false);
      return;
    }
    const updated = table.rows.slice();
    updated[updated.indexOf(r)] = { ...r, values: { ...r.values, [f.name]: normalized } };
    replace({ ...table, rows: updated });
    setStatus(f.name + " updated");
  }
  function record(r?: Row, keys: Record<string, string> = {}, t = table) {
    if (revenue) return;
    const defaults: Record<string, string> = {};
    t.fields.forEach((f) => {
      defaults[f.name] = f.choices?.[0] || "";
    });
    if (db && t.fields[0].name === "ID")
      defaults.ID = String(Math.max(0, ...t.rows.map((line) => +line.values.ID || 0)) + 1);
    if (!db && t.name !== table.name) switchTab(t.name);
    const draft = r || { id: uid(), values: { ...defaults, ...keys } };
    setDetail({ table: t, row: draft, fresh: !r });
    open(r ? "Record details" : "Add record");
  }
  function saveRecord(t: Table, item: Row, finish = true) {
    const updated = t.rows.slice();
    const idx = updated.findIndex((r) => r.id === item.id);
    if (idx === -1) updated.push(item);
    else updated[idx] = item;
    const next = { ...t, rows: updated };
    const links: Record<string, string> = {
      People: "Owner",
      Releases: "Release",
      Screens: "Screen",
      Customers: "Company",
      Products: "Product",
    };
    const key = links[t.name];
    const before = t.rows[idx]?.values[key === "Owner" ? "Name" : key];
    const name = item.values[key === "Owner" ? "Name" : key];
    if (key && name && before !== name) {
      const linked = tables.map((original) => {
        if (original === t) return next;
        if (!original.fields.some((f) => f.name === key && f.choices)) return original;
        const result = structuredClone(original);
        const col = result.fields.find((f) => f.name === key);
        if (col)
          col.choices = [...new Set([...(col.choices || []).filter((v) => v !== before), name])];
        if (before)
          result.rows.forEach((r) => {
            if (r.values[key] === before) r.values[key] = name;
          });
        return result;
      });
      set({ ...state, tables: linked });
    } else replace(next);
    if (!finish) return;
    if (t.name === table.name) setCell({ row: item.id, col: t.fields[0].name });
    open("");
    notify(idx < 0 ? "Record added" : "Changes saved");
  }
  function remove(t = table, items = chosen) {
    if (revenue) return;
    replace({ ...t, rows: t.rows.filter((r) => !items.some((item) => item.id === r.id)) });
    select([]);
    setDetail(undefined);
    open("");
    notify("Removed " + items.length + " records");
  }
  function append(keys: Record<string, string> = {}) {
    if (db) {
      record(undefined, keys);
      return;
    }
    const values = Object.fromEntries(table.fields.map((f) => [f.name, keys[f.name] || ""]));
    const item = { id: uid(), values };
    replace({ ...table, rows: [...table.rows, item] });
    select([]);
    patch({ search: "", filters: [] });
    fold([]);
    open("");
    focus(item, fields[0]);
  }
  function duplicate(item: Row, t = table) {
    const duplicateRow = structuredClone(item);
    duplicateRow.id = uid();
    const name = t.fields[0].name;
    if (name === "ID")
      duplicateRow.values.ID = String(Math.max(0, ...t.rows.map((a) => +a.values.ID || 0)) + 1);
    else duplicateRow.values[name] = (duplicateRow.values[name] || "Untitled") + " copy";
    const next = structuredClone(t);
    next.rows.splice(t.rows.findIndex((x) => x.id === item.id) + 1, 0, duplicateRow);
    replace(next);
    if (t === table) {
      focus(duplicateRow, fields[0]);
      select([duplicateRow.id]);
    }
    if (dialog === "Record details") record(duplicateRow, {}, next);
  }
  function saveBase() {
    save();
    download(
      (state.title || (db ? "Shadcnblocks" : table.name)) + (db ? ".dbstudio.json" : ".base.json"),
      JSON.stringify({ version: 1, ...state, active, views }, null, 2),
      "application/json",
    );
  }
  function openFile(mode: string) {
    chooseFile(mode);
    if (fileRef.current) {
      fileRef.current.accept = mode === "Open base" ? ".json" : ".csv,.tsv,.json";
      fileRef.current.click();
    }
  }
  function restore(text: string) {
    const file = JSON.parse(text);
    if (
      !file ||
      file.version !== 1 ||
      !Array.isArray(file.tables) ||
      !file.tables.length ||
      !Array.isArray(file.queries)
    )
      throw Error("Open a saved database or base file.");
    for (const t of file.tables as Table[]) {
      if (
        typeof t.name !== "string" ||
        !Array.isArray(t.fields) ||
        !t.fields.length ||
        t.fields.some(
          (f) => !kinds.includes(f.kind) || typeof f.name !== "string" || !Number.isFinite(f.width),
        ) ||
        !Array.isArray(t.rows) ||
        t.rows.some(
          (r) =>
            !r.values ||
            typeof r.id !== "string" ||
            Object.values(r.values).some((v) => typeof v !== "string"),
        )
      )
        throw Error("Invalid table data");
    }
    if (
      file.queries.some(
        (q: Query) =>
          !q ||
          !Array.isArray(q.filters) ||
          typeof q.name !== "string" ||
          typeof q.source !== "string" ||
          (q.projection && !validNames(q.projection)),
      ) ||
      (file.objects &&
        (!Array.isArray(file.objects) ||
          file.objects.some(
            (o: { kind: string }) => !["Forms", "Reports", "Macros"].includes(o.kind),
          )))
    )
      throw Error("Invalid database objects");
    for (const v of Object.values(file.views || {}) as View[]) {
      if (
        !validNames(v.order) ||
        !validNames(v.extraGroups) ||
        !validNames(v.hidden) ||
        !Array.isArray(v.filters) ||
        !Array.isArray(v.extraSorts) ||
        !v.summaries ||
        typeof v.search !== "string"
      )
        throw Error("Invalid saved view");
    }
    const loaded: Model = {
      title: file.title,
      tables: file.tables,
      queries: file.queries,
      objects: file.objects,
    };
    const next = file.active || loaded.tables[0].name;
    set(loaded);
    setViews(file.views || {});
    setTabs([next]);
    switchTab(next);
    page(false);
    notify("Opened " + loaded.tables.length + " tables");
  }
  function request(label: string, name = table.name) {
    object(name);
    open(label);
  }
  function modifyObject(label: string, raw: string) {
    const name = raw.trim();
    const removeObject = label === "Delete table" || label === "Delete object";
    if (
      !removeObject &&
      (!name ||
        tableBy(name) ||
        queries.some((q) => q.name === name) ||
        state.objects?.some((o) => o.name === name) ||
        Object.hasOwn(sources, name))
    )
      return notify("Use a unique name");
    const next = structuredClone(state);
    const t = next.tables.find((k) => k.name === objectName);
    if (t && removeObject && tables.length === 1) return notify("Keep at least one table");
    const all = [...next.tables, ...next.queries, ...(next.objects || [])];
    const hit = all.find((k) => k.name === objectName);
    if (!hit) return;
    if (removeObject) {
      next.tables = next.tables.filter((k) => k.name !== objectName);
      next.queries = next.queries.filter((k) => k.name !== objectName && k.source !== objectName);
      next.objects = next.objects?.filter((k) => k.name !== objectName && k.source !== objectName);
    } else {
      hit.name = name;
      for (const o of [...next.queries, ...(next.objects || [])])
        if (o.source === objectName) o.source = name;
    }
    set(next);
    setTabs([next.tables[0].name]);
    setViews({});
    switchTab(removeObject ? next.tables[0].name : name);
  }
  function copy() {
    const text = chosen.map((r) => fields.map((f) => r.values[f.name] || "").join("\t")).join("\n");
    navigator.clipboard
      .writeText(text)
      .then(() => notify("Copied " + chosen.length + " records"))
      .catch(() => notify("Allow clipboard access to copy rows"));
  }
  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (row) {
        pasteRange(row, column, text);
        return;
      }
      const input = parseRows(text);
      if (!input.length || input.length > 500) return notify("Paste 1–500 rows");
      const adds = input.map((values) => ({
        id: uid(),
        values: Object.fromEntries(fields.map((f, i) => [f.name, normalize(f, values[i] || "")])),
      }));
      replace({ ...table, rows: [...table.rows, ...adds] });
      notify("Added " + adds.length + " records");
    } catch {
      notify("Paste unavailable. Try importing a CSV file.");
    }
  }
  function exportRows(json = false) {
    const name = active || table.name;
    const data = rows.map((r) => fields.map((f) => r.values[f.name] || ""));
    if (json)
      download(
        name + ".json",
        JSON.stringify(
          data.map((values) => Object.fromEntries(fields.map((f, i) => [f.name, values[i]]))),
          null,
          2,
        ),
        "application/json",
      );
    else
      download(
        name + ".csv",
        [fields.map((f) => f.name), ...data].map(csvLine).join("\r\n"),
        "text/csv;charset=utf-8",
      );
  }
  function create(name: string, fieldsIn?: Field[], data: string[][] = []) {
    if (
      !name ||
      tables.some((t) => t.name === name) ||
      queries.some((q) => q.name === name) ||
      Object.hasOwn(sources, name) ||
      name === "Revenue by Customer"
    ) {
      notify("Use a unique table name");
      return;
    }
    const newFields =
      fieldsIn ||
      (!db
        ? [field("Name", "Text", 230)]
        : [
            field(db ? "ID" : "Name", db ? "Number" : "Text", db ? 65 : 230),
            field(db ? "Name" : "Notes"),
            field("Active", "Checkbox"),
          ]);
    set({ ...state, tables: [...tables, makeTable(name, newFields, data)] });
    switchTab(name);
  }
  async function importFile(file?: File) {
    if (!file) return;
    try {
      if (inputMode === "Open base") {
        if (file.size > 4_500_000) throw Error("Choose a file below 4.5 MB");
        restore(await file.text());
        return;
      }
      if (file.size > 1_000_000) throw Error("Use a file smaller than 1 MB.");
      let input: string[][];
      if (file.name.toLowerCase().endsWith(".json")) {
        const data = JSON.parse(await file.text());
        if (
          !Array.isArray(data) ||
          !data.length ||
          !data.every((item) => item && typeof item === "object" && !Array.isArray(item))
        )
          throw Error("Import a JSON array of objects.");
        const keys = Object.keys(data[0]);
        input = [keys, ...data.map((item) => keys.map((k) => String(item[k] ?? "")))];
      } else input = parseRows(await file.text());
      const [header, ...data] = input;
      if (
        !header?.length ||
        header.some((k) => !k.trim()) ||
        new Set(header).size !== header.length ||
        header.length > 40 ||
        data.length > 500
      )
        throw Error("Use unique field names, at most 40 fields and 500 rows.");
      if (inputMode === "Append records") {
        const keys = table.fields.map((f) => header.indexOf(f.name));
        if (!keys.some((i) => i >= 0)) throw Error("Choose data with matching field names");
        const ids = new Set(table.rows.map((r) => r.values.ID));
        const extra = data.map((values, i) => {
          const recordValues = Object.fromEntries(
            table.fields.map((f, n) => [f.name, normalize(f, values[keys[n]] || "")]),
          );
          if (table.fields[0].name === "ID") {
            if (!recordValues.ID)
              recordValues.ID = String(
                Math.max(0, ...table.rows.map((r) => +r.values.ID || 0)) + i + 1,
              );
            if (ids.has(recordValues.ID)) throw Error("Use unique IDs");
            ids.add(recordValues.ID);
          }
          return { id: uid(), values: recordValues };
        });
        replace({ ...table, rows: [...table.rows, ...extra] });
        notify("Appended " + extra.length + " records");
        return;
      }
      let name = file.name.replace(/\.[^.]+$/, "");
      if (!name) name = "Imported data";
      while (tables.some((t) => t.name === name)) name += " copy";
      create(
        name,
        header.map((k) => field(k)),
        data,
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not open file");
    }
  }
  function filter(f?: Field) {
    const add = f || column;
    const blank = { id: uid(), field: add.name, op: "contains", value: "" };
    setFilterDraft(f || !view.filters.length ? [...view.filters, blank] : view.filters);
    setDraftAny(view.any);
    open("Filter");
  }
  function beginField(f?: Field) {
    edit(f);
    insert(undefined);
    open(f ? "Edit field" : "Add a field");
  }
  function toggleFold(key: string) {
    fold((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }
  function focus(r: Row, f: Field = column) {
    if (!r) return;
    setCell({ row: r.id, col: f.name });
    requestAnimationFrame(() => {
      const cell = scroll.current?.querySelector<HTMLElement>("[data-current=true]");
      cell?.focus({ preventScroll: true });
      cell?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }
  function pasteRange(r: Row, f: Field, raw: string) {
    if (revenue) return;
    const start = rows.indexOf(r),
      left = fields.indexOf(f);
    const values = raw.includes("\t") || raw.includes("\n") ? parseRows(raw) : [[raw]];
    if (!values.length || values.length > 500) return notify("Paste up to 500 rows");
    const next = structuredClone(table);
    values.forEach((line, i) => {
      const original = rows[start + i];
      const target = original
        ? next.rows[table.rows.indexOf(original)]
        : { id: uid(), values: {} as Record<string, string> };
      line.forEach((value, j) => {
        const col = fields[left + j];
        if (col) target.values[col.name] = normalize(col, value);
      });
      if (!original) next.rows.push(target);
    });
    if (
      db &&
      fields[0].name === "ID" &&
      (next.rows.some((line) => !line.values.ID) ||
        new Set(next.rows.map((line) => line.values.ID)).size !== next.rows.length)
    )
      return notify("Use unique IDs");
    replace(next);
  }
  function onKey(e: KeyboardEvent, r: Row, f: Field) {
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      focus(
        rows[
          Math.max(0, Math.min(rows.length - 1, rows.indexOf(r) + (e.key === "PageUp" ? -10 : 10)))
        ],
        f,
      );
      return;
    }
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const first = e.key === "Home";
      focus(
        e.ctrlKey ? rows[first ? 0 : rows.length - 1] : r,
        fields[first ? 0 : fields.length - 1],
      );
      return;
    }
    const move: Record<string, number[]> = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowDown: [1, 0],
      ArrowUp: [-1, 0],
    };
    if (move[e.key]) {
      e.preventDefault();
      const [y, x] = move[e.key];
      const dest = rows[rows.indexOf(r) + y],
        fieldAt = fields[fields.indexOf(f) + x];
      if (dest && fieldAt) focus(dest, fieldAt);
    }
    if ((e.metaKey || e.ctrlKey) && e.key === "c") {
      e.preventDefault();
      navigator.clipboard
        .writeText(r.values[f.name] || "")
        .catch(() => notify("Clipboard unavailable"));
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      if (selected.length) {
        open("Delete records");
        return;
      }
      update(r, f, "");
    }
    if (e.key === "Escape") {
      select([]);
      open("");
    }
  }
  function resetView() {
    patch(preset);
    select([]);
    fold([]);
  }
  function action(label: string) {
    if (db) {
      switch (label) {
        case "Filter":
          open("Filter records");
          return;
        case "Table":
          open("New table");
          return;
        case "Table design":
          patch({ mode: "Design" });
          return;
        case "Query design":
          setFilterDraft([]);
          setDraftAny(false);
          open("New query");
          return;
        case "Form":
        case "Report":
        case "Macro":
          open(label);
          return;
        case "JSON File":
        case "Import text":
          openFile("Import data");
          return;
        case "Database file":
          openFile("Open base");
          return;
        case "JSON":
          exportRows(true);
          return;
        case "Text file":
          exportRows();
          return;
        case "PDF Report":
          patch({ mode: "Report" });
          requestAnimationFrame(() => window.print());
          return;
      }
    }
    switch (label) {
      case "Save base":
      case "Export database":
        saveBase();
        break;
      case "Open base":
      case "Append records":
        openFile(label);
        break;
      case "Rename table":
      case "Delete table":
        request(label);
        break;
      case "Export view as CSV":
      case "Export":
      case "Export CSV":
        exportRows();
        break;
      case "Export JSON":
        exportRows(true);
        break;
      case "Import CSV":
      case "Import data":
        openFile(label);
        break;
      case "Undo":
        undo?.();
        break;
      case "Redo":
        redo?.();
        break;
      case "Save":
        save();
        break;
      case "Find in view":
      case "Find":
        searchRef.current?.focus();
        break;
      case "Copy":
        copy();
        break;
      case "Paste":
        void paste();
        break;
      case "Select all":
        select(rows.map((r) => r.id));
        break;
      case "New":
        record();
        break;
      case "Delete records":
      case "Delete":
        open("Delete records");
        break;
      case "Duplicate record":
      case "Duplicate":
        if (row) duplicate(row);
        break;
      case "Filter":
        filter();
        break;
      case "Remove filter":
        patch({ filters: [], search: "" });
        break;
      case "Ascending":
      case "Descending":
        patch({ sort: column.name, descending: label === "Descending" });
        break;
      case "Reset view":
      case "Refresh all":
        resetView();
        setStatus("Refreshed");
        break;
      case "Totals":
        showTotals(!totals);
        break;
      case "New field":
      case "Add a field":
        beginField();
        break;
      case "Print":
        window.print();
        break;
      case "Design":
      case "Grid":
      case "Form":
      case "Report":
      case "Board":
      case "List":
        patch({ mode: label });
        break;
      default:
        open(label);
    }
  }
  return {
    resetDatabase,
    pasteRange,
    append,
    duplicate,
    saveBase,
    openFile,
    insertAt,
    insert,
    request,
    modifyObject,
    objectName,
    filePage,
    page,
    slug,
    db,
    tables,
    table,
    tableBy,
    rows,
    fields,
    row,
    column,
    view,
    patch,
    selected,
    select,
    chosen,
    active,
    tabs,
    current,
    setCell,
    update,
    dialog,
    open,
    detail,
    record,
    saveRecord,
    remove,
    create,
    beginField,
    editor,
    replace,
    filter,
    filterDraft,
    setFilterDraft,
    draftAny,
    setDraftAny,
    switchTab,
    closeTab,
    collapsed,
    toggleFold,
    searchRef,
    scroll,
    fileRef,
    importFile,
    action,
    exportRows,
    undo,
    redo,
    status,
    totals,
    objectNav,
    nav,
    revenue,
    focus,
    onKey,
    list,
    queries,
    set,
    state,
  };
}
export type RecordsModel = ReturnType<typeof useRecords>;
