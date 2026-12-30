import {
  useEffect,
  useContext,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as KeyEvent,
} from "react";
import { Shell } from "../shell";
import { useHistory, notify, download } from "../ui";
import { blank, seed, canvasTable } from "./sheets-seed";
import {
  calculator,
  col,
  ref,
  box,
  clamp,
  point,
  parseCSV,
  csv,
  formatValue,
  rectangle,
  shift,
  seq,
  functions,
  type Book,
  type Sheet,
  type Point,
  type CellStyle,
  type Chart,
} from "./sheets-engine";

const zoomRange = (n: number) => clamp(Math.round(n), 40, 180);
const capped = (p: Point, sheet: Sheet): Point => [
  clamp(p[0], 0, sheet.cols.length - 1),
  clamp(p[1], 0, sheet.rows.length - 1),
];
export const numberStyles = [
  "Automatic",
  "General",
  "Number",
  "Currency",
  "Percent",
  "Text",
  "Integer",
  "Date",
  "Multiple",
  "Variance",
];
export const fonts = [
  "Inter",
  "Aptos",
  "Arial",
  "Georgia",
  "Courier New",
  "Verdana",
  "Times New Roman",
];
const capRows = 256,
  capCols = 40;
function rebase(value: string, at: number, dimension: number, delta: number) {
  if (!value.startsWith("=")) return value;
  return value.replace(/(?:'[^']+'!|[a-z_]\w*!)?\$?[a-z]{1,3}\$?\d+\b/gi, (a) => {
    if (a.includes("!")) return a;
    const p = point(a);
    if (p[dimension] < at) return a;
    if (p[dimension] === at && delta < 0) return "#REF!";
    p[dimension] += delta;
    return (a.startsWith("$") ? "$" : "") + col(p[0]) + (/\$\d/.test(a) ? "$" : "") + (p[1] + 1);
  });
}
function editStructure(sheet: Sheet, axis: "row" | "column", at: number, delta: number) {
  const horizontal = axis === "column";
  const sizes = horizontal ? sheet.cols : sheet.rows;
  if (delta > 0) sizes.splice(at, 0, sizes[at] ?? (horizontal ? 96 : 26));
  else sizes.splice(at, 1);
  const dim = horizontal ? 0 : 1;
  function remap<T>(values: Record<string, T>) {
    const result: Record<string, T> = {};
    for (const [a, v] of Object.entries(values)) {
      const p = point(a);
      if (delta < 0 && p[dim] === at) continue;
      if (p[dim] >= at) p[dim] += delta;
      if (p[dim] >= 0) result[ref(...p)] = v;
    }
    return result;
  }
  sheet.cells = remap(sheet.cells);
  sheet.styles = remap(sheet.styles);
  sheet.merges = remap(sheet.merges);
  for (const a of Object.keys(sheet.cells)) sheet.cells[a] = rebase(sheet.cells[a], at, dim, delta);
}
function selectionHint(t: Sheet) {
  const used = Object.keys(t.cells).map(point);
  return [Math.max(0, ...used.map((p) => p[0])), Math.max(0, ...used.map((p) => p[1]))] as Point;
}
export function useBook(slug: string) {
  const start = useMemo(() => seed(slug), [slug]);
  const h = useHistory<Book>(start);
  const shell = useContext(Shell);
  const [hiddenFormula, hideFormula] = useState(false);
  const [recalc, refresh] = useState(0);
  const [autoSave, enableAutoSave] = useState(false);
  const [replacement, setReplacement] = useState("");
  const { state: book } = h;
  const canvas = slug === "sheet-canvas",
    bench = slug === "spreadsheet-workbench",
    simple = !canvas && !bench;
  const [pageIndex, selectPage] = useState(0),
    [tableIndex, selectTable] = useState(0);
  const p = Math.min(pageIndex, book.pages.length - 1);
  const page = book.pages[p];
  const s = Math.min(tableIndex, page.tables.length - 1);
  const table = page.tables[s];
  const [anchor, setAnchor] = useState<Point>(() => (simple ? [6, 12] : canvas ? [0, 2] : [0, 0]));
  const [end, setEnd] = useState<Point>(anchor);
  const startPoint = capped(anchor, table),
    endPoint = capped(end, table);
  const [x, y] = startPoint;
  const bounds = box(startPoint, endPoint);
  const active = ref(x, y);
  const area = ref(bounds.left, bounds.top);
  const last = ref(bounds.right, bounds.bottom);
  const multiple = area !== last;
  const addresses = rectangle(area, last);
  const cells = addresses.flat();
  const raw = table.cells[active] || "";
  const style = table.styles[active] || {};
  const solve = useMemo(() => calculator(book, recalc), [book, recalc]);
  const numbers = cells
    .map((a) => solve(table, a))
    .filter((v): v is number => typeof v === "number");
  const total = numbers.reduce((a, n) => a + n, 0);
  const [zoomVal, zoomTo] = useState(simple ? 80 : 100);
  const [panel, sidebar] = useState(() => !bench && window.innerWidth > 970);
  const [panelTab, pickPanel] = useState(simple ? "AI chat" : "Cell");
  const [ribbon, toggleRibbon] = useState(true);
  const [category, chooseCategory] = useState("Home");
  const [formula, toggleFormula] = useState(false);
  const [showFormula, reveal] = useState(false);
  const [filter, filterBy] = useState("");

  const [editing, edit] = useState<"cell" | "formula" | "">("");
  const [draft, type] = useState("");
  const [dialog, present] = useState(""),
    [text, setText] = useState("");
  const [clip, copyBuffer] = useState<{ data: string; source: Point } | null>(null);
  const [brush, painter] = useState<CellStyle | null>(null);
  const [nameBox, enterName] = useState<string | null>(null);
  const [chartHeading, chartTitle] = useState("Selection");
  const [messages, chat] = useState<string[]>([]);
  const gridRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragging = useRef(false);
  const fontSize = style.size ?? (simple ? 12 : bench ? 14 : 13);
  const savedRef = useRef(h.save);
  savedRef.current = h.save;
  useEffect(() => {
    if (!autoSave || !h.dirty) return;
    const delayed = setTimeout(() => savedRef.current(), 700);
    return () => clearTimeout(delayed);
  }, [book, h.dirty, autoSave]);
  const update = (operation: (sheet: Sheet, current: typeof page, b: Book) => void) => {
    if (table.locked) {
      notify("Worksheet is read-only");
      return;
    }
    h.set((current) => {
      const next = structuredClone(current);
      const target = next.pages[p]?.tables[s];
      if (!target) return current;
      operation(target, next.pages[p], next);
      return next;
    });
  };
  const focus = (address?: string) => {
    requestAnimationFrame(() => {
      if (gridRef.current?.querySelector("td input:focus")) return;
      gridRef.current?.focus({ preventScroll: true });
      if (address)
        gridRef.current
          ?.querySelector('[data-table="' + s + '"][data-cell="' + address + '"]')
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  };
  const select = (a: Point, b: Point = a, index = s) => {
    selectTable(index);
    setAnchor(a);
    setEnd(b);
    enterName(null);
    edit("");
  };
  const choose = (index: number, loc: Point, extend = false) => {
    if (brush) {
      update((_, pg) => {
        pg.tables[index].styles[ref(...loc)] = brush;
      });
      painter(null);
    }
    if (extend && index === s) setEnd(loc);
    else select(loc, loc, index);
    focus();
  };
  const move = (dx: number, dy: number, extend = false) => {
    const [c, r] = extend ? endPoint : startPoint;
    const loc = capped([c + dx, r + dy], table);
    if (extend) setEnd(loc);
    else select(loc);
    focus(ref(...loc));
  };
  const changePage = (index: number) => {
    selectPage(index);
    select([0, 0], [0, 0], 0);
    filterBy("");
    chat([]);
    gridRef.current?.scrollTo(0, 0);
  };
  function jump(addr: string) {
    const label = Object.keys(book.names || {}).find((n) => n.toLowerCase() === addr.toLowerCase());
    if (label) return named(label);
    const [a, b = a] = addr.split(":");
    const z = point(a),
      k = point(b);
    if (
      [z, k].some(([c, r]) => c < 0 || r < 0 || c >= table.cols.length || r >= table.rows.length)
    ) {
      notify("Address is outside the worksheet");
      enterName(null);
      return;
    }
    select(z, k);
    focus(ref(...z));
  }
  function begin(mode: "cell" | "formula", value = raw) {
    edit(mode);
    type(value);
  }
  function cancel() {
    edit("");
    focus();
  }
  function write(value: string) {
    if (style.allowed && value && !style.allowed.includes(value)) {
      notify("Choose one of " + style.allowed.join(", "));
      edit("");
      return;
    }
    if (value !== raw)
      update((t) => {
        t.cells[active] = value;
      });
    edit("");
  }
  function commit() {
    if (editing) write(draft);
  }
  function editKeys(e: KeyEvent) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    }
    if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      commit();
      const step = e.shiftKey ? -1 : 1;
      move(e.key === "Tab" ? step : 0, e.key === "Enter" ? step : 0);
    }
    e.stopPropagation();
  }
  function styleCells(styles: CellStyle) {
    update((t) => {
      for (const a of cells) t.styles[a] = { ...t.styles[a], ...styles };
    });
  }
  function resize(axis: "cols" | "rows", index: number, value: number, tableNo = s) {
    if (!Number.isFinite(value)) return;
    update((_, pg) => {
      pg.tables[tableNo][axis][index] =
        axis === "cols" ? clamp(value, 24, 640) : clamp(value, 16, 240);
    });
  }
  function structure(axis: "row" | "column", delta = 1, append = false, offset = 0) {
    const size = axis === "column" ? table.cols.length : table.rows.length;
    if ((delta < 0 && size < 2) || (delta > 0 && size >= (axis === "column" ? capCols : capRows))) {
      notify("Sheet size limit reached");
      return;
    }
    const at = append ? size : (axis === "column" ? x : y) + offset;
    update((t) => editStructure(t, axis, at, delta));
  }
  function toggleMerge() {
    const n = bounds.right - bounds.left + 1;
    if (n === 1 && !table.merges[active]) {
      notify("Select adjacent cells across a row first");
      return;
    }
    update((t) => {
      for (let r = bounds.top; r <= bounds.bottom; r++) {
        const a = ref(bounds.left, r);
        if (t.merges[a]) delete t.merges[a];
        else {
          t.merges[a] = n;
          t.styles[a] = { ...t.styles[a], align: "center" };
        }
      }
    });
  }
  function border(kind: string) {
    update((t) => {
      for (const a of cells) {
        const [c, r] = point(a);
        let edge = kind;
        if (kind === "outside")
          edge = [
            c === bounds.left ? "left" : "",
            c === bounds.right ? "right" : "",
            r === bounds.top ? "top" : "",
            r === bounds.bottom ? "bottom" : "",
          ].join(" ");
        t.styles[a] = { ...t.styles[a], border: edge };
      }
    });
  }
  function clear(contents = true) {
    update((t) => {
      for (const a of cells) {
        if (contents) delete t.cells[a];
        else delete t.styles[a];
      }
    });
  }
  function copy(cut = false) {
    const data = addresses.map((row) => row.map((a) => table.cells[a] || "").join("\t")).join("\n");
    copyBuffer({ data, source: [bounds.left, bounds.top] });
    navigator.clipboard?.writeText(data).catch(() => notify("Copied inside this workbook"));
    if (cut) clear();
  }
  function insertData(data: string) {
    const textRows = parseCSV(data, "\t");
    if (textRows.length === 0) return;
    const endCol = Math.max(...textRows.map((r) => r.length)) + x - 1;
    const endRow = textRows.length + y - 1;
    if (endCol >= capCols || endRow >= capRows) {
      notify("Maximum 40 columns and 256 rows");
      return;
    }
    update((t) => {
      while (t.rows.length <= endRow) t.rows.push(24);
      while (t.cols.length <= endCol) t.cols.push(96);
      textRows.forEach((row, r) =>
        row.forEach((v, c) => {
          t.cells[ref(x + c, y + r)] =
            clip?.data === data ? shift(v, x - clip.source[0], y - clip.source[1]) : v;
        }),
      );
    });
    setEnd([endCol, endRow]);
    focus();
  }
  async function paste() {
    let contents = "";
    try {
      contents = await navigator.clipboard.readText();
    } catch {
      contents = clip?.data ?? "";
    }
    if (!contents) {
      notify("Use Ctrl or ⌘ + V to paste");
      return;
    }
    try {
      insertData(contents);
    } catch {
      notify("Invalid clipboard data");
    }
  }
  function fill() {
    update((t) => {
      for (const a of cells) {
        const [c, r] = point(a);
        t.cells[a] = shift(raw, c - x, r - y);
        t.styles[a] = style;
      }
    });
  }
  function sort(ascending: boolean) {
    const from = multiple ? bounds.top : Math.min(y, table.rows.length - 1);
    let to = multiple ? bounds.bottom : from;
    if (!multiple)
      while (
        to + 1 < table.rows.length &&
        table.cells[ref(x, to + 1)] &&
        !["Total", "Year"].includes(table.cells[ref(0, to + 1)] || table.cells[ref(1, to + 1)])
      )
        to++;
    const indexes = seq(to - from + 1).map((i) => i + from);
    indexes.sort((a, b) => {
      const v = solve(table, ref(x, a)),
        w = solve(table, ref(x, b));
      const result =
        typeof v === "number" && typeof w === "number" ? v - w : String(v).localeCompare(String(w));
      return (ascending ? 1 : -1) * result;
    });
    update((t) =>
      indexes.forEach((r, i) =>
        t.cols.forEach((_, c) => {
          const src = ref(c, r),
            dst = ref(c, from + i);
          t.cells[dst] = shift(table.cells[src] || "", 0, from + i - r);
        }),
      ),
    );
  }
  function formulaFor(name: string) {
    if (!multiple && y === 0) {
      begin("cell", "=" + name + "(");
      return;
    }
    let target = active,
      source = area + ":" + last;
    if (!multiple) {
      let first = y - 1;
      while (first > 0 && typeof solve(table, ref(x, first - 1)) === "number") first--;
      source = ref(x, first) + ":" + ref(x, y - 1);
    } else {
      if (bounds.bottom + 1 >= capRows) {
        notify("No row available for the result");
        return;
      }
      target = ref(bounds.left, bounds.bottom + 1);
    }
    update((t) => {
      if (bounds.bottom + 1 === t.rows.length && multiple) t.rows.push(26);
      t.cells[target] = "=" + name + "(" + source + ")";
    });
    select(point(target));
    focus(target);
  }
  function uniqueName(base: string) {
    const names = new Set(
      book.pages.flatMap((pg) => [pg.name].concat(pg.tables.map((t) => t.name))),
    );
    let n = 1;
    while (names.has(base + " " + n)) n++;
    return base + " " + n;
  }
  function newSheet() {
    const name = uniqueName(canvas ? "Page" : "Sheet");
    const next = canvas
      ? canvasTable(
          name,
          [
            ["Label", "Value"],
            ["Item", 1],
            ["", ""],
          ],
          [160, 120],
        )
      : blank(name);
    update((_, __, b) => {
      b.pages.push({ name, tables: [next], title: canvas ? name : undefined });
    });
    changePage(book.pages.length);
  }
  function newTable() {
    const name = uniqueName("Table");
    update((_, pg) => {
      pg.tables.push(
        canvasTable(
          name,
          [
            ["Label", "Value", "Notes"],
            ["Item", 1, ""],
            ["", "", ""],
            ["", "", ""],
          ],
          [168, 112, 140],
        ),
      );
    });
    select([0, 0], [0, 0], page.tables.length);
    pickPanel("Table");
    requestAnimationFrame(() => gridRef.current?.scrollTo(0, gridRef.current.scrollHeight));
  }
  function removeSheet() {
    if (book.pages.length === 1) {
      notify("Keep at least one sheet");
      return;
    }
    update((_, __, b) => {
      b.pages.splice(p, 1);
    });
    changePage(Math.max(0, p - 1));
  }
  function moveTable(step: number) {
    const target = s + step;
    if (!page.tables[target]) return;
    update((_, pg) => {
      pg.tables.splice(target, 0, ...pg.tables.splice(s, 1));
    });
    selectTable(target);
  }
  function addChart(kind: Chart["kind"]) {
    const region = cells.length > 1 ? area + ":" + last : active;
    if (!numbers.length) {
      notify("Select numeric cells first");
      return;
    }
    const top = table.rows.slice(0, bounds.bottom + 1).reduce((a, n) => a + n, 0) + 8;
    const left = table.cols.slice(0, bounds.left).reduce((a, n) => a + n, 0);
    update((t) =>
      t.charts.push({
        range: region,
        title: chartHeading || region,
        kind,
        left,
        top,
        width: canvas ? 320 : 420,
        height: 220,
      }),
    );
    present("");
  }
  function show(title: string, initial = "") {
    setText(initial);
    present(title);
  }
  function apply() {
    const v = text.trim();
    if (dialog === "Rename workbook" && v)
      update((_, __, b) => {
        b.name = v;
      });
    if (dialog === "Text")
      update((_, pg) => {
        pg.description = text;
      });
    if (dialog === "Data Validation")
      styleCells({
        allowed: v
          ? v
              .split(",")
              .map((n) => n.trim())
              .filter(Boolean)
          : undefined,
      });
    if (dialog === "Zoom") zoomTo(zoomRange(Number(v) || 100));
    if (dialog === "New workbook") {
      const name = "Sheet 1";
      h.set({ name: v || "Book 1", pages: [{ name, tables: [blank(name)] }] });
      changePage(0);
    }
    if (dialog === "Named ranges") {
      if (!/^[a-z_][a-z_0-9]*$/i.test(v) || point(v)[0] >= 0) {
        notify("Use a name that is not a cell reference");
        return;
      }
      update((_, __, b) => {
        b.names = {
          ...b.names,
          [v.toUpperCase()]: { sheet: table.name, range: multiple ? area + ":" + last : area },
        };
      });
    }
    if (dialog === "Find and replace" && v)
      update((t) => {
        for (const [a, old] of Object.entries(t.cells))
          if (!old.startsWith("=")) t.cells[a] = old.replaceAll(v, () => replacement);
      });
    if (dialog === "Find") {
      const entries = Object.keys(table.cells);
      const i = entries.indexOf(active);
      const a = [...entries.slice(i + 1), ...entries.slice(0, i + 1)].find((address) =>
        formatValue(solve(table, address), table.styles[address])
          .toLowerCase()
          .includes(v.toLowerCase()),
      );
      if (!a) {
        notify("No matches");
        return;
      }
      jump(a);
    }
    if (dialog === "Filter") filterBy(v);
    if (dialog === "Comment") styleCells({ comment: v });
    if (dialog === "Rename sheet") {
      if (!v || book.pages.some((pg) => pg.name === v && pg !== page)) {
        notify("Enter a unique name");
        return;
      }
      update((t, pg, b) => {
        pg.name = v;
        if (!canvas) {
          const old = t.name;
          for (const target of Object.values(b.names || {}))
            if (target.sheet === old) target.sheet = v;
          t.name = v;
          for (const q of b.pages.flatMap((e) => e.tables)) {
            for (const [addr, expr] of Object.entries(q.cells)) {
              if (expr.startsWith("="))
                q.cells[addr] = expr.replace(/('([^']+)'|[a-z_]\w*)!/gi, (match, key, quoted) =>
                  (quoted || key) === old ? "'" + v + "'!" : match,
                );
            }
          }
        }
      });
    }
    if (dialog === "Table heading")
      update((t) => {
        t.heading = v;
      });
    if (dialog === "Delete sheet") removeSheet();
    if (dialog === "Reset workbook") {
      h.reset();
      changePage(0);
    }
    present("");
  }
  function switchPanel(next = "Cell") {
    pickPanel(next);
    sidebar(true);
  }
  function ai(request: string) {
    const requestText = request.trim();
    if (!requestText) return;
    let reply =
      "Try “Explain”, “Increase by 10%”, “Sum” or “Currency”. These workbook shortcuts run on your device.";
    if (/explain|formula|value|what/i.test(request)) {
      const rawValue = formatValue(solve(table, active), style);
      reply = active + " contains " + (raw || "an empty cell") + ".";
      if (raw.startsWith("=")) reply += " The result is " + rawValue + ".";
      if (/^=SUM\(/i.test(raw)) reply += " It adds the values in " + raw.slice(5, -1) + ".";
    }
    if (/average|total|sum/i.test(request))
      reply =
        "Selection total: " +
        total.toLocaleString() +
        ". Average: " +
        (total / Math.max(1, numbers.length)).toLocaleString() +
        ".";
    if (/currency/i.test(request)) {
      styleCells({ format: "Currency" });
      reply = "Currency applied to " + cells.length + " cells.";
    }
    if (/increase|raise/i.test(request)) {
      const amount = Number(request.match(/(\d+(?:\.\d+)?)\s*%/)?.[1] || 10);
      update((t) => {
        for (const a of cells) {
          const v = solve(table, a);
          if (typeof v === "number") {
            const expr = t.cells[a];
            t.cells[a] = expr.startsWith("=")
              ? "=(" + expr.slice(1) + ")*" + (1 + amount / 100)
              : String(Number((v * (1 + amount / 100)).toFixed(8)));
          }
        }
      });
      reply = "Raised " + numbers.length + " numeric values by " + amount + "%. Undo to revert.";
    }
    chat([...messages, requestText, reply]);
  }
  async function importFile(file: File) {
    try {
      if (/\.(json|xlsx)$/i.test(file.name)) {
        const { openBook } = await import("./sheets-files");
        h.set(await openBook(file));
        changePage(0);
        notify("Workbook opened");
        return;
      }
      if (file.size > 512000) throw Error("Choose a CSV under 500 KB");
      const rows = parseCSV(
        (await file.text()).replace(/^\uFEFF/, ""),
        file.name.endsWith(".tsv") ? "\t" : ",",
      );
      if (!rows.length || rows.length > capRows || rows.some((r) => r.length > capCols))
        throw Error("Use 1–256 rows and up to 40 columns");
      const name = uniqueName(file.name.replace(/\.[^.]+$/, ""));
      const next = blank(
        name,
        Math.max(...rows.map((r) => r.length), canvas ? 2 : 16),
        Math.max(rows.length, canvas ? 3 : 36),
      );
      rows.forEach((row, r) => assignRow(row, r));
      function assignRow(row: string[], r: number) {
        row.forEach((value, c) => {
          next.cells[ref(c, r)] = value;
        });
      }
      update((_, __, b) =>
        b.pages.push({ name, tables: [next], title: canvas ? name : undefined }),
      );
      changePage(book.pages.length);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Import failed");
    }
  }
  function fillTo(endX: number, endY: number) {
    if (endX >= table.cols.length || endY >= table.rows.length) return;
    const left = Math.min(endX, bounds.left),
      right = Math.max(endX, bounds.right);
    const top = Math.min(endY, bounds.top),
      bottom = Math.max(endY, bounds.bottom);
    const width = bounds.right - bounds.left + 1,
      height = bounds.bottom - bounds.top + 1;
    update((t) => {
      for (let row = top; row <= bottom; row++) {
        for (let c = left; c <= right; c++) {
          if (c >= bounds.left && c <= bounds.right && row >= bounds.top && row <= bounds.bottom)
            continue;
          const colSource = ((((c - bounds.left) % width) + width) % width) + bounds.left;
          const rowSource = ((((row - bounds.top) % height) + height) % height) + bounds.top;
          const a = ref(colSource, rowSource),
            next = ref(c, row);
          t.cells[next] = shift(table.cells[a] || "", c - colSource, row - rowSource);
          t.styles[next] = { ...table.styles[a] };
        }
      }
    });
    select([left, top], [right, bottom]);
  }
  function fillDirection(across: boolean) {
    update((t) => {
      for (const a of cells) {
        const [c, r] = point(a);
        const from = across ? [bounds.left, r] : [c, bounds.top];
        const original = ref(from[0], from[1]);
        t.cells[a] = shift(table.cells[original] || "", c - from[0], r - from[1]);
        t.styles[a] = { ...table.styles[original] };
      }
    });
  }
  function duplicate() {
    const name = uniqueName(canvas ? table.name : page.name);
    if (canvas) {
      update((t, pg) => pg.tables.splice(s + 1, 0, { ...structuredClone(t), name, x: 0, y: 0 }));
      select([0, 0], [0, 0], s + 1);
    } else {
      update((_, pg, b) => {
        const duplicatePage = structuredClone(pg);
        duplicatePage.name = name;
        duplicatePage.tables[0].name = name;
        b.pages.splice(p + 1, 0, duplicatePage);
      });
      changePage(p + 1);
    }
  }
  function autoFit() {
    update((t) => {
      for (let c = bounds.left; c <= bounds.right; c++) {
        const widths = t.rows.map((_, r) => {
          const a = ref(c, r);
          return t.merges[a]
            ? 0
            : formatValue(solve(table, a), t.styles[a]).length * (t.styles[a]?.size ?? 14) * 0.59 +
                22;
        });
        t.cols[c] = clamp(Math.ceil(Math.max(...widths)), 52, 520);
      }
    });
  }
  function deduplicate() {
    const addressesToClear = new Set<number>();
    const seen = new Set<string>();
    const bottom = multiple ? bounds.bottom : selectionHint(table)[1];
    for (let row = bounds.top; row <= bottom; row++) {
      const key = JSON.stringify(
        seq(multiple ? bounds.right - bounds.left + 1 : table.cols.length).map((i) =>
          solve(table, ref(i + (multiple ? bounds.left : 0), row)),
        ),
      );
      if (seen.has(key)) addressesToClear.add(row);
      seen.add(key);
    }
    if (addressesToClear.size)
      update((t) => {
        for (const row of [...addressesToClear].toReversed()) editStructure(t, "row", row, -1);
      });
    notify(addressesToClear.size + " duplicate rows removed");
  }
  function named(name: string) {
    const namedRange = book.names?.[name];
    if (!namedRange) return;
    const index = book.pages.findIndex((pg) => pg.tables.some((t) => t.name === namedRange.sheet));
    if (index < 0) return notify("Source worksheet is missing");
    changePage(index);
    const [a, b = a] = namedRange.range.split(":");
    select(
      point(a),
      point(b),
      book.pages[index].tables.findIndex((t) => t.name === namedRange.sheet),
    );
    present("");
  }
  function insertFunction(name: string) {
    const expression = "=" + name + "(" + (multiple ? area + ":" + last : "") + ")";
    present("");
    begin("cell", expression);
    requestAnimationFrame(() => {
      const field = gridRef.current?.querySelector<HTMLInputElement>("td input");
      field?.focus();
      field?.setSelectionRange(expression.length - 1, expression.length - 1);
    });
  }
  function pivot() {
    const first = multiple ? bounds.top : 0,
      lastRow = multiple ? bounds.bottom : selectionHint(table)[1];
    const from = multiple ? bounds.left : 0,
      to = multiple ? bounds.right : selectionHint(table)[0];
    const totals = new Map<string, number>();
    for (let i = first + 1; i <= lastRow; i++) {
      const key = String(solve(table, ref(from, i)));
      if (!key) continue;
      totals.set(key, (totals.get(key) || 0) + (Number(solve(table, ref(to, i))) || 0));
    }
    const name = uniqueName("Pivot");
    const result = canvasTable(
      name,
      [[String(solve(table, ref(from, first))) || "Group", "Sum of " + col(to)], ...totals],
      [230, 145],
    );
    update((_, __, b) => b.pages.push({ name, tables: [result] }));
    changePage(book.pages.length);
  }
  function arrange(cmd: string) {
    const width = table.cols.reduce((a, b) => a + b, 0);
    const height = table.rows.reduce((a, b) => a + b, 0);
    const maxWidth = Math.max(0, 810 - width);
    const maxHeight = Math.max(0, 232 - height);
    update((t) => {
      if (cmd === "Align left") t.x = 0;
      if (cmd === "Align centres") t.x = maxWidth / 2;
      if (cmd === "Align right") t.x = maxWidth;
      if (cmd === "Align tops") t.y = 0;
      if (cmd === "Align middles") t.y = maxHeight / 2;
      if (cmd === "Align bottoms") t.y = maxHeight;
      const levels = page.tables.map((q) => q.level || 1);
      if (cmd === "Bring to front") t.level = Math.max(...levels) + 1;
      if (cmd === "Bring forward") t.level = (t.level || 1) + 1;
      if (cmd === "Send backward") t.level = Math.max(0, (t.level || 1) - 1);
      if (cmd === "Send to back") t.level = 0;
    });
  }
  function lockPanes(row: number, column: number) {
    update((t) => {
      t.freezeRows = row;
      t.freezeCols = column;
    });
  }
  function exportExcel() {
    void import("./sheets-files")
      .then(({ excel }) => download(book.name + ".xlsx", excel(book)))
      .catch(() => notify("Excel export failed"));
  }
  function printSheet(selection = false) {
    const container = gridRef.current?.closest(".sh-app");
    if (selection) container?.classList.add("sh-print-range");
    window.print();
    container?.classList.remove("sh-print-range");
  }
  function command(action: string) {
    const onRange = [...cells];
    const freezeCommands: Record<string, () => void> = {
      "Freeze top row": () => lockPanes(1, 0),
      "Freeze first column": () => lockPanes(0, 1),
      "Freeze at active cell": () => lockPanes(y, x),
      "Unfreeze panes": () => lockPanes(0, 0),
    };
    const actions: Record<string, () => void> = {
      ...freezeCommands,
      "New workbook": () => show("New workbook"),
      "Rename workbook": () => show("Rename workbook", book.name),
      "Open workbook": () => fileRef.current?.click(),
      "Export Excel": exportExcel,
      Download: () => show("Export workbook"),
      "Export TSV": () =>
        download(table.name + ".tsv", csv(book, table, "\t"), "text/tab-separated-values"),
      "Toggle autosave": () => {
        enableAutoSave(!autoSave);
        notify(
          autoSave ? "Automatic save off. Drafts are still retained." : "Automatic save enabled",
        );
      },
      "Duplicate worksheet": duplicate,
      Duplicate: duplicate,
      "Add row above": () => structure("row"),
      "Add row below": () => structure("row", 1, false, 1),
      "Add column before": () => structure("column"),
      "Add column after": () => structure("column", 1, false, 1),
      Text: () => show("Text", page.description || ""),
      "Chart from this table": () => {
        select(
          [Math.min(1, table.cols.length - 1), 1],
          [Math.min(1, table.cols.length - 1), Math.max(1, table.rows.length - 1)],
        );
        chartTitle(table.name);
        show("Chart");
      },
      "Bring forward": () => arrange("Bring forward"),
      "Bring to front": () => arrange("Bring to front"),
      "Send backward": () => arrange("Send backward"),
      "Send to back": () => arrange("Send to back"),
      "Align left": () => arrange("Align left"),
      "Align centres": () => arrange("Align centres"),
      "Align right": () => arrange("Align right"),
      "Align tops": () => arrange("Align tops"),
      "Align middles": () => arrange("Align middles"),
      "Align bottoms": () => arrange("Align bottoms"),
      "Auto-fit columns": autoFit,
      "Font Color": () => styleCells({ color: "#dc2626" }),
      "Fill Color": () => styleCells({ fill: "#facc15" }),
      "Remove duplicates": deduplicate,
      PivotTable: pivot,
      "Named ranges": () => show("Named ranges"),
      "Define Name": () => show("Named ranges"),
      "Find and replace": () => show("Find and replace"),
      "Data Validation": () => show("Data Validation", style.allowed?.join(", ") || ""),
      "Delete Note": () => styleCells({ comment: undefined }),
      "Fill down": () => fillDirection(false),
      "Fill right": () => fillDirection(true),
      "Increase font size": () => styleCells({ size: clamp(fontSize + 1, 6, 96) }),
      "Decrease font size": () => styleCells({ size: clamp(fontSize - 1, 6, 96) }),
      "More decimal places": () =>
        styleCells({
          decimals: clamp((style.decimals || 0) + 1, 0, 8),
          format: !style.format || style.format === "General" ? "Number" : style.format,
        }),
      "Fewer decimal places": () =>
        styleCells({
          decimals: clamp((style.decimals ?? 1) - 1, 0, 8),
          format: !style.format || style.format === "General" ? "Number" : style.format,
        }),
      "Normal style": () => clear(false),
      "Good style": () => styleCells({ fill: "#dcfce7", color: "#14532d" }),
      "Warning style": () => styleCells({ fill: "#fef3c7", color: "#92400e" }),
      "Heading style": () => styleCells({ bold: true, size: 18 }),
      "Clear all": () =>
        update((t) => {
          for (const a of onRange) {
            delete t.cells[a];
            delete t.styles[a];
            delete t.merges[a];
          }
        }),
      "Merge / unmerge": toggleMerge,
      "Merge Cells": toggleMerge,
      "Merge & Center": toggleMerge,
      "Merge Across": toggleMerge,
      "Unmerge Cells": () =>
        update((t) => {
          for (const a of cells) delete t.merges[a];
        }),
      "Toggle read-only sheet": () => {
        h.set((old) => {
          const next = structuredClone(old);
          next.pages[p].tables[s].locked = !table.locked;
          return next;
        });
        notify(table.locked ? "Editing enabled" : "Worksheet is read-only");
      },
      "Print selection": () => printSheet(true),
      Headings: () =>
        update((t) => {
          t.hideHeaders = !t.hideHeaders;
        }),
      "Formula Bar": () => hideFormula(!hiddenFormula),
      Zoom: () => show("Zoom", String(zoomVal)),
      "Renderer diagnostics": () => show("Renderer diagnostics"),
      Recalculate: () => {
        refresh((n) => n + 1);
        notify("Workbook recalculated");
      },
      "Toggle dark mode": () =>
        shell.changeTheme(document.documentElement.classList.contains("dark") ? "light" : "dark"),
      "All worksheets": () => show("All worksheets"),
      Info: () => show("Info"),
      File: () => show("File"),
      "Custom sort": () => show("Custom sort"),
      Borders: () => show("Borders"),
      "Column chart": () => addChart("bar"),
      "Bar chart": () => addChart("row"),
      "Line chart": () => addChart("line"),
      Area: () => addChart("area"),
      Pie: () => addChart("pie"),
      Scatter: () => addChart("scatter"),
      "Doughnut chart": () => addChart("doughnut"),

      Save: h.save,
      Undo: () => h.undo?.(),
      Redo: () => h.redo?.(),
      "Import CSV": () => fileRef.current?.click(),
      "Export CSV": () => download(table.name + ".csv", csv(book, table), "text/csv;charset=utf-8"),
      "Export workbook": () =>
        download(book.name + ".json", JSON.stringify(book, null, 2), "application/json"),
      Print: () => window.print(),
      "New sheet": newSheet,
      "Add table": newTable,
      "Delete sheet": () => show("Delete sheet"),
      "Rename sheet": () => show("Rename sheet", page.name),
      "Reset workbook": () => show("Reset workbook"),
      Copy: () => copy(),
      Cut: () => copy(true),
      Paste: () => void paste(),
      Fill: fill,
      Clear: () => clear(),
      "Clear formatting": () => clear(false),
      "Select all": () => select([0, 0], selectionHint(table)),
      "Format Painter": () => painter(brush ? null : style),
      Find: () => show("Find"),
      Filter: () => show("Filter", filter),
      "Clear filter": () => filterBy(""),
      "Sort ascending": () => sort(true),
      "Sort descending": () => sort(false),
      Comment: () => show("Comment", style.comment),
      Comments: () => show("Comments"),
      Chart: () => show("Chart"),
      "Insert function": () => show("Insert function"),
      "Insert row": () => structure("row"),
      "Insert column": () => structure("column"),
      "Delete row": () => structure("row", -1),
      "Delete column": () => structure("column", -1),
      Inspector: () => switchPanel(canvas ? "Cell" : "Inspector"),
      "AI chat": () => switchPanel("AI chat"),
      "Cell appearance": () => switchPanel("Inspector"),
      "Hide panel": () => sidebar(false),
      Gridlines: () =>
        update((t) => {
          t.grid = !t.grid;
        }),

      "Show formulas": () => reveal(!showFormula),
      Help: () => show("Help"),
      "Find a command": () => show("Find a command"),
      "Zoom to 100%": () => zoomTo(100),
      "Fit to width": () =>
        zoomTo(zoomRange(((gridRef.current?.clientWidth || 900) / (canvas ? 900 : 1050)) * 100)),
      "Table heading": () => show("Table heading", table.heading || ""),
      "Move up": () => moveTable(-1),
      "Move down": () => moveTable(1),
      "Remove table": () => {
        if (page.tables.length > 1) {
          update((_, pg) => pg.tables.splice(s, 1));
          select([0, 0], [0, 0], 0);
        } else notify("Keep at least one table");
      },
      "Format as Table": () =>
        update((t) => {
          for (const a of cells) {
            const row = point(a)[1];
            t.styles[a] = {
              ...t.styles[a],
              bold: row === bounds.top,
              fill: row === bounds.top ? "#176726" : "var(--hover)",
              color: row === bounds.top ? "white" : "var(--fg)",
            };
          }
        }),
      "Conditional Formatting": () => styleCells({ condition: !style.condition }),
      "Cell Styles": () => switchPanel("Inspector"),
      AutoSum: () => formulaFor("SUM"),
    };
    if (functions.includes(action)) {
      formulaFor(action);
      return;
    }
    actions[action]?.();
  }
  function keys(e: KeyEvent) {
    if (
      e.nativeEvent.isComposing ||
      (e.target as HTMLElement).closest("input,textarea,select,button")
    )
      return;
    const cmd = e.metaKey || e.ctrlKey;
    if (cmd) {
      const k = e.key.toLowerCase();
      if (!["a", "b", "i", "u", "f", "x", "c", "h", "d", "r", "p", "o", "n", "`"].includes(k))
        return;
      e.preventDefault();
      if (k === "a") command("Select all");
      if (k === "b") styleCells({ bold: !style.bold });
      if (k === "i") styleCells({ italic: !style.italic });
      if (k === "u") styleCells({ underline: !style.underline });
      if (k === "f") command("Find");
      const shortcuts: Record<string, string> = {
        h: "Find and replace",
        d: "Fill down",
        r: "Fill right",
        p: "Print",
        o: "Open workbook",
        n: "New workbook",
        "`": "Show formulas",
      };
      if (shortcuts[k]) command(shortcuts[k]);
      if (k === "x" || k === "c") copy(k === "x");
      return;
    }
    if (e.key === "F1") {
      e.preventDefault();
      show("Help");
      return;
    }
    if (e.altKey) return;
    const directions: Record<string, Point> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowRight: [1, 0],
      ArrowLeft: [-1, 0],
      Tab: [e.shiftKey ? -1 : 1, 0],
    };
    if (directions[e.key]) {
      e.preventDefault();
      move(...directions[e.key], e.shiftKey && e.key !== "Tab");
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      clear();
      return;
    }
    if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      begin("cell");
      return;
    }
    if (e.key === "Escape") {
      setEnd(startPoint);
      painter(null);
      return;
    }
    if (e.key.length === 1) {
      e.preventDefault();
      begin("cell", e.key);
    }
  }
  return {
    slug,
    canvas,
    bench,
    simple,
    book,
    page,
    table,
    solve,
    h,
    style,
    fontSize,
    p,
    s,
    x,
    y,
    area,
    last,
    active,
    raw,
    bounds,
    cells,
    multiple,
    total,
    numbers,
    select,
    choose,
    setEnd,
    focus,
    jump,
    changePage,
    zoom: zoomVal,
    zoomTo: (n: number) => zoomTo(zoomRange(n)),
    panel,
    sidebar,
    panelTab,
    pickPanel,
    ribbon,
    toggleRibbon,
    category,
    chooseCategory,
    formula,
    toggleFormula,
    showFormula,
    filter,
    filterBy,
    freeze: table.freezeRows || 0,
    hiddenFormula,
    fillTo,
    named,
    insertFunction,
    replacement,
    setReplacement,
    editing,
    draft,
    type,
    begin,
    cancel,
    commit,
    editKeys,
    dialog,
    present,
    text,
    setText,
    brush,
    nameBox,
    enterName,
    gridRef,
    fileRef,
    dragging,
    update,
    styleCells,
    resize,
    structure,
    toggleMerge,
    border,
    keys,
    apply,
    command,
    insertData,
    addChart,
    chartHeading,
    chartTitle,
    ai,
    messages,
    importFile,
    newSheet,
    newTable,
  };
}
export type Model = ReturnType<typeof useBook>;
