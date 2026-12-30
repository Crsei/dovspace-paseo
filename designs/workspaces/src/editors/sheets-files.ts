import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import {
  calculator,
  ref,
  point,
  seq,
  clamp,
  functions,
  type Book,
  type Sheet,
} from "./sheets-engine";
import { blank } from "./sheets-seed";
const xml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const pkg = "http://schemas.openxmlformats.org/package/2006/relationships";
const mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const types = ["General", "Number", "Currency", "Percent", "Text"];
const numberIds = [0, 3, 5, 10, 49];
const allowed = new Set(functions);
function worksheet(t: Sheet, solve: ReturnType<typeof calculator>) {
  const merge = Object.entries(t.merges)
    .map(([a, n]) => {
      const [x, y] = point(a);
      return '<mergeCell ref="' + a + ":" + ref(x + n - 1, y) + '"/>';
    })
    .join("");
  const cols = t.cols
    .map(
      (n, c) =>
        '<col min="' +
        (c + 1) +
        '" max="' +
        (c + 1) +
        '" width="' +
        Math.round(n / 7) +
        '" customWidth="1"/>',
    )
    .join("");
  const rows = t.rows
    .map((h, r) => {
      const cells = t.cols
        .map((_, c) => {
          const a = ref(c, r),
            raw = t.cells[a];
          if (!raw) return "";
          const result = solve(t, a);
          const style =
            Math.max(0, types.indexOf(t.styles[a]?.format || "")) +
            (t.styles[a]?.bold ? types.length : 0);
          const attr = ' r="' + a + '" s="' + style + '"';
          const expression =
            raw.startsWith("=") &&
            ![...raw.matchAll(/([\w.]+)\s*\(/g)].some((m) => !allowed.has(m[1].toUpperCase())) &&
            !/[[\]|]/.test(raw);
          if (!expression && typeof result === "string")
            return (
              "<c" +
              attr +
              ' t="inlineStr"><is><t xml:space="preserve">' +
              xml(result) +
              "</t></is></c>"
            );
          const kind = typeof result === "number" ? "n" : result.startsWith("#") ? "e" : "str";
          return (
            "<c" +
            attr +
            ' t="' +
            kind +
            '">' +
            (expression ? "<f>" + xml(raw.slice(1)) + "</f>" : "") +
            "<v>" +
            xml(String(result)) +
            "</v></c>"
          );
        })
        .join("");
      return '<row r="' + (r + 1) + '" ht="' + h * 0.75 + '" customHeight="1">' + cells + "</row>";
    })
    .join("");
  return (
    '<worksheet xmlns="' +
    ns +
    '"><cols>' +
    cols +
    "</cols><sheetData>" +
    rows +
    "</sheetData>" +
    (merge ? "<mergeCells>" + merge + "</mergeCells>" : "") +
    "</worksheet>"
  );
}
export function excel(book: Book) {
  const solve = calculator(book);
  const files: Record<string, Uint8Array> = {};
  function add(path: string, data: string) {
    files[path] = strToU8(header + data);
  }
  const tables = book.pages.flatMap((p) => p.tables);
  const names = new Set<string>();
  const entries = tables.map((t, i) => {
    const base = t.name.replace(/[\\/:*?[\]]/g, " ").slice(0, 31) || "Sheet";
    let name = base;
    for (let j = 2; names.has(name.toLowerCase()); j++) name = base.slice(0, 26) + " " + j;
    names.add(name.toLowerCase());
    add("xl/worksheets/sheet" + (i + 1) + ".xml", worksheet(t, solve));
    return '<sheet name="' + xml(name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
  });
  const defs = Object.entries(book.names || {})
    .map(
      ([key, value]) =>
        '<definedName name="' +
        xml(key) +
        '">' +
        xml("'" + value.sheet.replaceAll("'", "''") + "'!" + value.range) +
        "</definedName>",
    )
    .join("");
  add(
    "xl/workbook.xml",
    '<workbook xmlns="' +
      ns +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      entries.join("") +
      "</sheets>" +
      (defs ? "<definedNames>" + defs + "</definedNames>" : "") +
      "</workbook>",
  );
  const styles = seq(10)
    .map(
      (i) =>
        '<xf numFmtId="' +
        numberIds[i % 5] +
        '" fontId="' +
        (i >= 5 ? 1 : 0) +
        '" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>',
    )
    .join("");
  add(
    "xl/styles.xml",
    '<styleSheet xmlns="' +
      ns +
      '"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10">' +
      styles +
      '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  );
  const links = entries.map(
    (_, i) =>
      '<Relationship Id="rId' +
      (i + 1) +
      '" Type="' +
      rel +
      '/worksheet" Target="worksheets/sheet' +
      (i + 1) +
      '.xml"/>',
  );
  add(
    "xl/_rels/workbook.xml.rels",
    '<Relationships xmlns="' +
      pkg +
      '">' +
      links.join("") +
      '<Relationship Id="style" Type="' +
      rel +
      '/styles" Target="styles.xml"/></Relationships>',
  );
  add(
    "_rels/.rels",
    '<Relationships xmlns="' +
      pkg +
      '"><Relationship Id="book" Type="' +
      rel +
      '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  );
  add(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      mime +
      'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' +
      mime +
      'styles+xml"/>' +
      entries
        .map(
          (_, i) =>
            '<Override PartName="/xl/worksheets/sheet' +
            (i + 1) +
            '.xml" ContentType="' +
            mime +
            'worksheet+xml"/>',
        )
        .join("") +
      "</Types>",
  );
  return new Blob([Uint8Array.from(zipSync(files))], { type: mime + "sheet" });
}
function checkTable(t: Sheet) {
  if (
    !t.name ||
    !Array.isArray(t.rows) ||
    !t.rows.length ||
    t.rows.length > 256 ||
    !Array.isArray(t.cols) ||
    !t.cols.length ||
    t.cols.length > 40 ||
    !t.cells ||
    !t.styles ||
    !t.merges ||
    !Array.isArray(t.charts) ||
    Object.values(t.cells).some((v) => typeof v !== "string") ||
    Object.values(t.merges).some((v) => !Number.isInteger(v) || v < 1 || v > 40)
  )
    throw Error("Use a valid workbook with up to 256 rows and 40 columns.");
}
export async function openBook(file: File): Promise<Book> {
  if (file.size > 2500000) throw Error("Use a file smaller than 2.5 MB.");
  if (file.name.toLowerCase().endsWith(".json")) {
    const book: Book = JSON.parse(await file.text());
    if (!Array.isArray(book.pages) || !book.pages.length || !book.name)
      throw Error("Choose an editable workbook from this editor.");
    for (const p of book.pages) {
      if (!p.name || !p.tables?.length) throw Error("Invalid page");
      p.tables.forEach(checkTable);
    }
    return book;
  }
  let bytes = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (entry) => {
      if (
        !/^xl\/(?:_rels\/workbook\.xml\.rels|(?:styles|sharedStrings|workbook)\.xml|worksheets\/sheet\d+\.xml)$/.test(
          entry.name,
        )
      )
        return false;
      bytes += entry.originalSize;
      if (bytes > 16000000) throw Error("Expanded workbook is too large.");
      return true;
    },
  });
  function doc(key: string) {
    const source = files[key] ? strFromU8(files[key]) : "<root/>";
    if (source.includes("<!DOCTYPE")) throw Error("Invalid workbook");
    const result = new DOMParser().parseFromString(source, "application/xml");
    if (result.querySelector("parsererror")) throw Error("Unreadable workbook XML");
    return result;
  }
  const manifest = doc("xl/workbook.xml");
  const targets = Array.from(doc("xl/_rels/workbook.xml.rels").querySelectorAll("Relationship"));
  const strings = Array.from(
    doc("xl/sharedStrings.xml").querySelectorAll("si"),
    (el) => el.textContent || "",
  );
  const formats = Array.from(doc("xl/styles.xml").querySelectorAll("cellXfs > xf"), (e) => ({
    format: types[numberIds.indexOf(Number(e.getAttribute("numFmtId")))],
    bold: e.getAttribute("fontId") === "1",
  }));
  const refs = Array.from(manifest.querySelectorAll("sheets > sheet"));
  if (!refs.length || refs.length > 24) throw Error("Choose a workbook with 1 to 24 sheets.");
  const pages = refs.map((el, i) => {
    const name = el.getAttribute("name") || "Sheet " + (i + 1);
    const target = targets
      .find((link) => link.getAttribute("Id") === el.getAttribute("r:id"))
      ?.getAttribute("Target");
    const key = target?.startsWith("/") ? target.slice(1) : "xl/" + target;
    if (!files[key]) throw Error("Unsupported sheet");
    const data = doc(key);
    const t = blank(name);
    data.querySelectorAll("sheetData c").forEach((cell) => {
      const address = cell.getAttribute("r") || "";
      const [c, r] = point(address);
      if (c < 0 || c >= 40 || r >= 256) throw Error("Use up to 256 rows and 40 columns.");
      while (t.cols.length <= c) t.cols.push(96);
      while (t.rows.length <= r) t.rows.push(24);
      const v = cell.querySelector("v")?.textContent || "";
      const formula = cell.querySelector("f")?.textContent;
      const type = cell.getAttribute("t");
      t.cells[address] = formula
        ? "=" + formula
        : type === "s"
          ? strings[+v] || ""
          : type === "inlineStr"
            ? cell.querySelector("is")?.textContent || ""
            : v;
      if (cell.hasAttribute("s")) t.styles[address] = formats[Number(cell.getAttribute("s"))] || {};
    });
    data.querySelectorAll("cols col").forEach((c) => {
      const min = Number(c.getAttribute("min")) - 1,
        max = Number(c.getAttribute("max"));
      for (let j = Math.max(0, min); j < Math.min(max, t.cols.length); j++)
        t.cols[j] = clamp(Number(c.getAttribute("width")) * 7, 24, 640);
    });
    data.querySelectorAll("mergeCell").forEach((e) => {
      const [a, b] = (e.getAttribute("ref") || "").split(":");
      if (b && point(a)[1] === point(b)[1]) t.merges[a] = point(b)[0] - point(a)[0] + 1;
    });
    checkTable(t);
    return { name, tables: [t] };
  });
  const names: Book["names"] = {};
  manifest.querySelectorAll("definedName").forEach((item) => {
    const key = item.getAttribute("name")?.toUpperCase();
    const [sheet, range] = (item.textContent || "").split("!");
    if (key && range) names[key] = { sheet: sheet.replace(/^'|'$/g, ""), range };
  });
  return { name: file.name.replace(/\.xlsx$/i, ""), pages, names };
}
