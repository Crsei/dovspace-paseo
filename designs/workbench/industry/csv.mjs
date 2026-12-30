// UTF-8 CSV. Preserve column contents including embedded line breaks. Callers
// validate their own headers, units and domain-specific limits before replacing data.
export function parseCsv(source) {
  const text = String(source).replace(/^\uFEFF/, "");
  if (text.includes("\0")) throw Error("文件包含二进制内容，请使用 UTF-8 CSV。");
  const rows = [];
  let fields = [],
    value = "",
    quoted = false,
    closed = false,
    start = true;
  function field() {
    fields.push(value);
    start = true;
    closed = false;
    value = "";
  }
  function row() {
    field();
    rows.push(fields);
    fields = [];
  }
  const invalid = () => Error("第 " + (rows.length + 1) + " 条记录的 CSV 引号不匹配。");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ",") field();
    else if (c === "\n" || c === "\r") {
      row();
      if (c === "\r" && text[i + 1] === "\n") i++;
    } else if (closed) throw invalid();
    else if (c === '"') {
      if (!start) throw invalid();
      quoted = true;
      start = false;
    } else {
      value += c;
      start = false;
    }
  }
  if (quoted) throw invalid();
  if (fields.length || !start) row();
  return rows;
}

export function csvCell(input) {
  let text = String(input ?? "");
  if (
    typeof input === "string" &&
    /^[\s\uFEFF]*[=+\-@]/.test(text) &&
    !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text.trim())
  )
    text = "'" + text;
  return /[",\n\r]|^\s|\s$/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function csvText(rows) {
  return rows.map((cells) => cells.map(csvCell).join(",")).join("\r\n");
}
