// Spreadsheet expressions are parsed locally. Branches are deferred so unused
// arguments to IF, IFERROR and CHOOSE never evaluate broken references.
export const library: Record<string, string[]> = {
  Statistical: [
    "SUM",
    "AVERAGE",
    "MIN",
    "MAX",
    "COUNT",
    "COUNTA",
    "COUNTBLANK",
    "PRODUCT",
    "MEDIAN",
    "SUMPRODUCT",
  ],
  Math: [
    "ABS",
    "SQRT",
    "INT",
    "EXP",
    "LN",
    "LOG10",
    "SIN",
    "COS",
    "TAN",
    "SIGN",
    "PI",
    "POWER",
    "MOD",
    "ROUND",
    "ROUNDUP",
    "ROUNDDOWN",
    "TRUNC",
    "RAND",
    "RANDBETWEEN",
  ],
  Financial: ["PMT", "PV", "FV", "NPV"],
  Logical: [
    "IF",
    "IFERROR",
    "IFNA",
    "IFS",
    "ISERROR",
    "ISNA",
    "CHOOSE",
    "AND",
    "OR",
    "XOR",
    "NOT",
    "ISNUMBER",
    "ISTEXT",
    "ISBLANK",
    "ISLOGICAL",
    "N",
    "NA",
  ],
  Text: [
    "LEN",
    "LEFT",
    "RIGHT",
    "MID",
    "TRIM",
    "UPPER",
    "LOWER",
    "PROPER",
    "CONCAT",
    "CONCATENATE",
    "TEXTJOIN",
    "SUBSTITUTE",
    "FIND",
    "SEARCH",
    "VALUE",
    "REPT",
    "TEXT",
  ],
  Conditional: ["COUNTIF", "SUMIF", "AVERAGEIF", "SUMIFS", "COUNTIFS", "AVERAGEIFS"],
  Lookup: ["INDEX", "MATCH", "VLOOKUP", "XLOOKUP", "ROWS", "COLUMNS", "ROW", "COLUMN"],
  Date: ["DATE", "YEAR", "MONTH", "DAY", "TODAY", "NOW"],
};
export type Scalar = number | string | boolean;
interface Grid {
  data: Scalar[][];
  x: number;
  y: number;
}
type Value = Scalar | Grid;
type Thunk = () => Value;
const fail = (code = "#VALUE!"): never => {
  throw Error(code);
};
const grid = (v: Value): Grid => (typeof v === "object" ? v : { data: [[v]], x: 0, y: 0 });
const val = (v: Value): Scalar => (typeof v === "object" ? v.data[0][0] : v);
const text = (s: Value) => {
  const v = val(s);
  return typeof v === "boolean" ? String(v).toUpperCase() : String(v);
};
function num(s: Value) {
  const n = Number(val(s));
  return Number.isFinite(n) ? n : fail();
}
function cmp(a: Scalar, b: Scalar) {
  if (!Number.isNaN(Number(a)) && !Number.isNaN(Number(b))) return Number(a) - Number(b);
  return String(a).toLowerCase().localeCompare(String(b).toLowerCase());
}
const tests: Record<string, (n: number) => boolean> = {
  "=": (n) => n === 0,
  "<>": (n) => n !== 0,
  "<=": (n) => n <= 0,
  ">=": (n) => n >= 0,
  "<": (n) => n < 0,
  ">": (n) => n > 0,
};
function criteria(target: Scalar, query: Scalar) {
  const [, operator, needle] = /^(<=|>=|<>|[<>=])?([\s\S]*)$/.exec(String(query))!;
  if (!operator && /[*?]/.test(needle)) {
    const tokens = needle.toLowerCase().split("*");
    const subject = String(target).toLowerCase();
    let idx = 0;
    for (const [j, part] of tokens.entries()) {
      let ok = false;
      for (; idx <= subject.length - part.length; idx++) {
        if (j === 0 && idx !== 0) break;
        if (j === tokens.length - 1 && idx + part.length !== subject.length) continue;
        if ([...part].every((c, k) => c === "?" || subject[idx + k] === c)) {
          ok = true;
          break;
        }
      }
      if (!ok) return false;
      idx += part.length;
    }
    return true;
  }
  return tests[operator || "="](cmp(target, needle));
}
function aggregate(name: string, values: Scalar[]) {
  const numbers = values.filter((v): v is number => typeof v === "number");
  if (name === "COUNT") return numbers.length;
  if (name === "COUNTA") return values.filter((v) => v !== "").length;
  if (name === "COUNTBLANK") return values.filter((v) => v === "").length;
  if (name === "PRODUCT") return numbers.reduce((a, b) => a * b, 1);
  if (name === "MIN") return numbers.length ? Math.min(...numbers) : 0;
  if (name === "MAX") return numbers.length ? Math.max(...numbers) : 0;
  if (name === "MEDIAN") {
    const sorted = numbers.toSorted((a, b) => a - b);
    const half = Math.floor(numbers.length / 2);
    return numbers.length % 2 ? sorted[half] : (sorted[half] + sorted[half - 1]) / 2;
  }
  const sum = numbers.reduce((a, b) => a + b, 0);
  return name === "AVERAGE" ? (numbers.length ? sum / numbers.length : fail("#DIV/0!")) : sum;
}
function conditional(name: string, args: Value[]) {
  const count = name.startsWith("COUNT");
  const multi = name.endsWith("IFS");
  const pairs = multi ? args.slice(count ? 0 : 1) : args.slice(0, 2);
  if (!pairs.length || pairs.length % 2) return fail();
  const filters: { data: Scalar[]; criterion: Scalar }[] = [];
  for (let i = 0; i < pairs.length; i += 2)
    filters.push({ data: grid(pairs[i]).data.flat(), criterion: val(pairs[i + 1]) });
  const values = grid(multi ? args[0] : (args[2] ?? args[0])).data.flat();
  if (filters.some((f) => f.data.length !== values.length)) return fail();
  const selected = values.filter((_, idx) =>
    filters.every((f) => criteria(f.data[idx], f.criterion)),
  );
  return count ? selected.length : aggregate(name.startsWith("SUM") ? "SUM" : "AVERAGE", selected);
}
const day = 86400000;
const numeric: Record<string, (n: number) => number> = {
  ABS: Math.abs,
  SQRT: Math.sqrt,
  INT: Math.floor,
  EXP: Math.exp,
  LN: Math.log,
  LOG10: Math.log10,
  SIN: Math.sin,
  COS: Math.cos,
  TAN: Math.tan,
  SIGN: Math.sign,
};
function nearby(needle: Scalar, items: Scalar[], approx: number) {
  const exact = items.findIndex((v) => cmp(v, needle) === 0);
  if (exact >= 0 || !approx) return exact;
  let best = -1;
  items.forEach((item, index) => {
    if (
      Math.sign(cmp(item, needle)) === approx &&
      (best < 0 || Math.sign(cmp(item, items[best])) !== approx)
    )
      best = index;
  });
  return best;
}
function calculate(name: string, lazy: Thunk[], pos: number[]): Value {
  const read = (i: number) => lazy[i]?.() ?? "";
  if (name === "IF") return val(read(0)) ? read(1) : read(2);
  if (name === "CHOOSE") return read(num(read(0)));
  if (name === "IFS") {
    for (let i = 0; i < lazy.length; i += 2) if (val(read(i))) return read(i + 1);
    return fail("#N/A");
  }
  if (["IFERROR", "IFNA", "ISERROR", "ISNA"].includes(name)) {
    const test = name.startsWith("IS");
    try {
      const v = read(0);
      return test ? false : v;
    } catch (e) {
      const matched = name.endsWith("ERROR") || (e instanceof Error && e.message === "#N/A");
      if (test) return matched;
      if (matched) return read(1);
      throw e;
    }
  }
  const args = lazy.map((f) => f());
  const a = args[0] ?? "",
    v = val(a),
    s = text(a),
    t = text(args[1] ?? "");
  const n = (i = 0, fallback = 0) => (args[i] === undefined ? fallback : num(args[i]));
  const matrix = grid(a);
  const vals = args.flatMap((arg) => grid(arg).data.flat());
  if (numeric[name]) return numeric[name](n());
  if (library.Statistical.includes(name) && name !== "SUMPRODUCT") return aggregate(name, vals);
  if (library.Conditional.includes(name)) return conditional(name, args);
  switch (name) {
    case "SUMPRODUCT": {
      const columns = args.map((q) => grid(q).data.flat());
      if (!columns.length || columns.some((c) => c.length !== columns[0].length)) return fail();
      return columns[0].reduce<number>(
        (sum, _, i) => sum + columns.reduce((product, c) => product * (Number(c[i]) || 0), 1),
        0,
      );
    }
    case "NPV":
      return vals
        .slice(1)
        .reduce<number>((subtotal, q, i) => subtotal + num(q) / (1 + n()) ** (i + 1), 0);
    case "FV":
    case "PV":
    case "PMT": {
      const rate = n(),
        duration = n(1),
        factor = (1 + rate) ** duration,
        annuity = (rate ? (factor - 1) / rate : duration) * (1 + rate * n(4));
      if (name === "PMT") return -(n(2) * factor + n(3)) / annuity;
      if (name === "PV") return -(n(2) * annuity + n(3)) / factor;
      return -(n(2) * annuity + n(3) * factor);
    }
    case "PI":
      return Math.PI;
    case "POWER":
      return n() ** n(1);
    case "MOD":
      return n(1) ? n() - n(1) * Math.floor(n() / n(1)) : fail("#DIV/0!");
    case "ROUND":
    case "ROUNDUP":
    case "ROUNDDOWN":
    case "TRUNC": {
      const factor = 10 ** Math.max(-12, Math.min(12, n(1)));
      const fn = name === "ROUND" ? Math.round : name === "ROUNDUP" ? Math.ceil : Math.floor;
      const scaled = Math.abs(n()) * factor;
      // Remove the binary representation noise at decimal half-steps.
      return (Math.sign(n()) * fn(Number(scaled.toPrecision(15)))) / factor;
    }
    case "AND":
      return vals.every(Boolean);
    case "OR":
      return vals.some(Boolean);
    case "NOT":
      return !v;
    case "XOR":
      return vals.filter(Boolean).length % 2 !== 0;
    case "ISNUMBER":
      return typeof v === "number";
    case "ISTEXT":
      return typeof v === "string" && v !== "";
    case "ISBLANK":
      return v === "";
    case "ISLOGICAL":
      return typeof v === "boolean";
    case "N":
      return Number(v) || 0;
    case "NA":
      return fail("#N/A");
    case "LEN":
      return s.length;
    case "LEFT":
      return s.slice(0, n(1, 1));
    case "RIGHT":
      return s.slice(Math.max(0, s.length - n(1, 1)));
    case "MID":
      return s.slice(n(1) - 1, n(1) - 1 + n(2));
    case "TRIM":
      return s.trim().replace(/\s+/g, " ");
    case "UPPER":
      return s.toUpperCase();
    case "LOWER":
      return s.toLowerCase();
    case "PROPER":
      return s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
    case "CONCAT":
    case "CONCATENATE":
      return vals.map(text).join("");
    case "TEXTJOIN":
      return vals
        .slice(2)
        .filter((q) => !val(args[1]) || q !== "")
        .map(text)
        .join(s);
    case "SUBSTITUTE": {
      const value = text(args[2] ?? "");
      let index = 0;
      if (!t || (s.length * value.length) / Math.max(1, t.length) > 100000) return fail();
      return s.replaceAll(t, () => (!args[3] || ++index === n(3) ? value : t));
    }
    case "FIND":
    case "SEARCH": {
      const key = (z: string) => (name === "SEARCH" ? z.toLowerCase() : z);
      const index = key(t).indexOf(key(s), n(2, 1) - 1);
      return index < 0 ? fail() : index + 1;
    }
    case "VALUE":
      return num(s.replaceAll(/[,$%]/g, "")) / (s.endsWith("%") ? 100 : 1);
    case "REPT":
      return n(1) < 0 || n(1) * s.length > 32767 ? fail() : s.repeat(n(1));
    case "TEXT": {
      const places = Math.min(t.split(".")[1]?.match(/^[0#]+/)?.[0].length || 0, 16);
      return (
        (t.includes("$") ? "$" : "") +
        (n() * (t.includes("%") ? 100 : 1)).toLocaleString("en-US", {
          useGrouping: t.includes(","),
          minimumFractionDigits: places,
          maximumFractionDigits: places,
        }) +
        (t.includes("%") ? "%" : "")
      );
    }
    case "INDEX":
      return matrix.data[n(1, 1) - 1]?.[n(2, 1) - 1] ?? fail("#REF!");
    case "MATCH":
      return nearby(v, grid(args[1]).data.flat(), -n(2, 1)) + 1 || fail("#N/A");
    case "VLOOKUP": {
      const table = grid(args[1]).data;
      const row = nearby(
        v,
        table.map((r) => r[0]),
        n(3, 1) ? -1 : 0,
      );
      return table[row]?.[n(2) - 1] ?? fail("#N/A");
    }
    case "XLOOKUP": {
      const row = nearby(v, grid(args[1]).data.flat(), n(4));
      return grid(args[2]).data.flat()[row] ?? args[3] ?? fail("#N/A");
    }
    case "DATE":
      return Date.UTC(n(), n(1) - 1, n(2)) / day + 25569;
    case "TODAY":
      return Math.floor(Date.now() / day) + 25569;
    case "NOW":
      return Date.now() / day + 25569;
    case "DAY":
      return new Date((n() - 25569) * day).getUTCDate();
    case "MONTH":
      return new Date((n() - 25569) * day).getUTCMonth() + 1;
    case "YEAR":
      return new Date((n() - 25569) * day).getUTCFullYear();
    case "RAND":
      return Math.random();
    case "RANDBETWEEN":
      return Math.floor(Math.random() * (n(1) - n() + 1)) + n();
    case "ROWS":
      return matrix.data.length;
    case "COLUMNS":
      return matrix.data[0].length;
    case "ROW":
      return 1 + (typeof a === "object" ? a.y : pos[1]);
    case "COLUMN":
      return 1 + (typeof a === "object" ? a.x : pos[0]);
    default:
      return fail("#NAME?");
  }
}
function combine(op: string, left: Scalar, right: Scalar): Scalar {
  if (tests[op]) return tests[op](cmp(left, right));
  if (op === "&") return text(left) + text(right);
  const x = num(left),
    y = num(right);
  switch (op) {
    case "+":
      return x + y;
    case "-":
      return x - y;
    case "*":
      return x * y;
    case "/":
      return y ? x / y : fail("#DIV/0!");
    case "^":
      return x ** y;
    default:
      return fail("#ERROR!");
  }
}
const priority: Record<string, number> = {
  "=": 1,
  "<>": 1,
  "<=": 1,
  ">=": 1,
  "<": 1,
  ">": 1,
  "&": 2,
  "+": 3,
  "-": 3,
  "*": 4,
  "/": 4,
  "^": 5,
};
export function evaluate(
  expr: string,
  position: number[],
  resolve: (name: string, start: string, end?: string) => Grid,
) {
  const tokens =
    expr.match(
      /"(?:[^"]|"")*"|'(?:[^']|'')+'!|[a-z_][a-z_0-9.]*!|\$?[a-z_][a-z_.0-9$]*|\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+|<=|>=|<>|[^\s]/gi,
    ) ?? [];
  if (!tokens.length || tokens.length > 512) return fail("#ERROR!");
  let index = 0;
  const peek = () => tokens[index] || "";
  const take = (token: string) => {
    if (peek() !== token) return false;
    index++;
    return true;
  };
  function atom(): Thunk {
    const token = tokens[index++];
    if (!token) return fail("#ERROR!");
    if (token === "-" || token === "+") {
      const f = atom();
      return () => num(f()) * (token === "-" ? -1 : 1);
    }
    if (token === "(") {
      const f = parse(1);
      if (!take(")")) return fail("#ERROR!");
      return f;
    }
    if (token.startsWith('"')) return () => token.slice(1, -1).replaceAll('""', '"');
    if (Number.isFinite(Number(token))) return () => Number(token);
    const upper = token.toUpperCase();
    if (upper === "TRUE" || upper === "FALSE") return () => upper === "TRUE";
    if (take("(")) {
      const values: Thunk[] = [];
      if (!take(")")) {
        do {
          values.push([",", ")"].includes(peek()) ? () => "" : parse(1));
        } while (take(","));
        if (!take(")")) return fail("#ERROR!");
      }
      return () => calculate(upper, values, position);
    }
    const name = token.endsWith("!")
      ? token.slice(0, -1).replace(/^'|'$/g, "").replaceAll("''", "'")
      : "";
    const start = name ? tokens[index++] : token;
    const end = take(":") ? tokens[index++] : undefined;
    return () => resolve(name, start, end);
  }
  function parse(min: number): Thunk {
    let output = atom();
    if (take("%")) {
      const old = output;
      output = () => num(old()) / 100;
    }
    while ((priority[peek()] || 0) >= min) {
      const op = tokens[index++],
        lhs = output,
        rhs = parse(priority[op] + (op === "^" ? 0 : 1));
      output = () => combine(op, val(lhs()), val(rhs()));
    }
    return output;
  }
  const fn = parse(1);
  if (peek()) return fail("#ERROR!");
  const result = val(fn());
  if (typeof result === "number" && !Number.isFinite(result)) return fail("#NUM!");
  if (typeof result === "string" && result.length > 32767) return fail();
  return typeof result === "boolean" ? text(result) : result;
}
