import { evaluate, library } from "./sheets-formulas";
export interface CellStyle {
  format?: string;
  decimals?: number;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  underline?: boolean;
  wrap?: boolean;
  align?: "left" | "center" | "right";
  vertical?: "top" | "middle" | "bottom";
  indent?: number;
  size?: number;
  font?: string;
  fill?: string;
  color?: string;
  border?: string;
  comment?: string;
  condition?: boolean;
  allowed?: string[];
}
export type Point = [number, number];
export interface Chart {
  title: string;
  subtitle?: string;
  range: string;
  labels?: string;
  kind: "bar" | "row" | "combo" | "pair" | "line" | "area" | "pie" | "scatter" | "doughnut";
  other?: string;
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface Sheet {
  name: string;
  cells: Record<string, string>;
  styles: Record<string, CellStyle>;
  cols: number[];
  rows: number[];
  merges: Record<string, number>;
  charts: Chart[];
  heading?: string;
  note?: string;
  grid: boolean;
  locked?: boolean;
  theme?: string;
  banded?: boolean;
  heads?: number;
  sides?: number;
  foot?: number;
  x?: number;
  y?: number;
  level?: number;
  hideHeaders?: boolean;
  freezeRows?: number;
  freezeCols?: number;
}
export interface Page {
  name: string;
  tables: Sheet[];
  title?: string;
  intro?: string;
  description?: string;
}
export interface Book {
  name: string;
  pages: Page[];
  names?: Record<string, { sheet: string; range: string }>;
}
export const seq = (count: number) => Array.from({ length: count }, (_, i) => i);
export const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n));
export function col(c: number): string {
  return c < 26 ? String.fromCharCode(65 + c) : col(Math.floor(c / 26) - 1) + col(c % 26);
}
export const ref = (c: number, r: number) => col(c) + (r + 1);
export function point(addr: string): Point {
  const m = /^\$?([A-Z]{1,3})\$?([1-9][0-9]{0,4})$/i.exec(addr.trim());
  if (!m) return [-1, -1];
  return [
    [...m[1].toUpperCase()].reduce((s, v) => s * 26 + v.charCodeAt(0) - 64, 0) - 1,
    Number(m[2]) - 1,
  ];
}
export function box([c, r]: Point, [x, y]: Point) {
  return {
    left: Math.min(c, x),
    top: Math.min(r, y),
    right: Math.max(c, x),
    bottom: Math.max(r, y),
  };
}
export function rectangle(start: string, end = start) {
  const { left, right, top, bottom } = box(point(start), point(end));
  if (
    left < 0 ||
    top < 0 ||
    right >= 100 ||
    bottom >= 1000 ||
    (right - left + 1) * (bottom - top + 1) > 12000
  )
    throw Error("#REF!");
  return seq(bottom - top + 1).map((y) => seq(right - left + 1).map((x) => ref(left + x, top + y)));
}
export function range(source: string) {
  const [a, b] = source.split(":");
  return rectangle(a, b).flat();
}
export const functions = Object.values(library).flat();
type Result = number | string;
export function calculator(book: Book, _revision = 0) {
  const cache = new Map<Sheet, Map<string, Result>>();
  const tables = book.pages.flatMap((p) => p.tables);
  function solve(sheet: Sheet, addr: string, depth = 0): Result {
    if (depth > 100) return "#CYCLE!";
    const raw = sheet.cells[addr];
    if (!raw) return "";
    if (!raw.startsWith("=")) {
      const n = raw.trim().replaceAll(/[,$]/g, "");
      if (n && Number.isFinite(Number(n))) return Number(n);
      if (n.endsWith("%") && Number.isFinite(Number(n.slice(0, -1))))
        return Number(n.slice(0, -1)) / 100;
      return raw;
    }
    if (!cache.has(sheet)) cache.set(sheet, new Map());
    const values = cache.get(sheet)!;
    const prior = values.get(addr);
    if (prior !== undefined) return prior;
    values.set(addr, "#CYCLE!");
    try {
      const result = evaluate(raw.slice(1), point(addr), (name, first, last) => {
        const named =
          book.names?.[
            Object.keys(book.names || {}).find(
              (key) => key.toLowerCase() === first?.toLowerCase(),
            ) || ""
          ];
        const [start, end] = named ? named.range.split(":") : [first, last];
        const target = named?.sheet || name;
        const source = target
          ? tables.find((t) => t.name.toLowerCase() === target.toLowerCase())
          : sheet;
        if (!source || !start) throw Error("#REF!");
        const [x, y] = point(start);
        if (x < 0) throw Error("#NAME?");
        const data = rectangle(start, end).map((row) =>
          row.map((cell) => {
            const [c, r] = point(cell);
            if (c >= source.cols.length || r >= source.rows.length) throw Error("#REF!");
            const value = solve(source, cell, depth + 1);
            if (
              typeof value === "string" &&
              value.startsWith("#") &&
              source.cells[cell]?.startsWith("=")
            )
              throw Error(value);
            return value;
          }),
        );
        return { x, y, data };
      });
      values.set(addr, result);
      return result;
    } catch (error) {
      const message =
        error instanceof Error && error.message.startsWith("#") ? error.message : "#ERROR!";
      values.set(addr, message);
      return message;
    }
  }
  return solve;
}
export function formatValue(value: Result, style: CellStyle = {}) {
  if (typeof value !== "number") return value;
  const f = style.format;
  const decimals = style.decimals ?? (f === "Percent" ? 1 : 0);
  if (!f || f === "General" || f === "Automatic") return String(Number(value.toFixed(8)));
  if (f === "Text") return String(value);
  if (f === "Integer") return String(Math.round(value));
  if (f === "Date")
    return new Date((value - 25569) * 86400000).toLocaleDateString("en-US", { timeZone: "UTC" });

  const n = f === "Percent" ? Math.abs(value) * 100 : Math.abs(value);
  const unit = f === "Currency" || f === "Variance" ? "$" : "";
  const suffix = f === "Percent" ? "%" : f === "Multiple" ? "x" : "";
  const sign = value < 0 ? "-" : f === "Variance" ? "+" : "";
  return (
    sign +
    unit +
    n.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }) +
    suffix
  );
}
export function shift(value: string, dx: number, dy: number) {
  if (!value.startsWith("=")) return value;
  return value.replace(
    /(\$?)([a-z]{1,3})(\$?)(\d+)\b/gi,
    (_, cx: string, x: string, ry: string, y: string) => {
      const [c, r] = point(x + y);
      const colIndex = c + (cx ? 0 : dx),
        rowIndex = r + (ry ? 0 : dy);
      if (colIndex < 0 || rowIndex < 0) return "#REF!";
      return cx + col(colIndex) + ry + (rowIndex + 1);
    },
  );
}

export function parseCSV(text: string, delimiter = ",") {
  const data: string[][] = [[]];
  let v = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        v += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (ch === delimiter || ch === "\n" || ch === "\r")) {
      data[data.length - 1].push(v);
      v = "";
      if (ch !== delimiter) {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        data.push([]);
      }
    } else v += ch;
  }
  if (quoted) throw Error("Unclosed quoted field");
  if (v || data.at(-1)?.length) data[data.length - 1].push(v);
  else data.pop();
  return data;
}
export function csv(book: Book, sheet: Sheet, delimiter = ",") {
  const solve = calculator(book);
  const used = Object.keys(sheet.cells)
    .filter((a) => sheet.cells[a])
    .map(point);
  const width = Math.max(0, ...used.map((p) => p[0])) + 1;
  const height = Math.max(0, ...used.map((p) => p[1])) + 1;
  return seq(height)
    .map((y) =>
      seq(width)
        .map((x) => {
          const value = solve(sheet, ref(x, y));
          const safe =
            typeof value === "string" && /^\s*[=+@-]/.test(value) ? "'" + value : String(value);
          return '"' + safe.replaceAll('"', '""') + '"';
        })
        .join(delimiter),
    )
    .join("\r\n");
}
