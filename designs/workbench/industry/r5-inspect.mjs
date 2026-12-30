import { renderToString } from "katex";
import { html } from "./catalog.mjs";

export const example = String.raw`\documentclass[UTF8]{ctexart}
\usepackage{amsmath,amsthm}
\newtheorem{theorem}{定理}
\title{区间端点与函数极值}
\begin{document}
\maketitle
\section{连续函数的极值}
\begin{theorem}\label{thm:interval}
设 $f$ 在 $[a,b]$ 上连续，其中 $a<b$。则 $f$ 取得最大值和最小值。
\end{theorem}
\section{算例与边界}
考虑函数
\begin{equation}\label{eq:curve}
f(x)=x(1-x)=\frac{1}{4}-\left(x-\frac{1}{2}\right)^2.
\end{equation}
由定理 \ref{thm:interval}，在闭区间 $[0,1]$ 上可以取到两端的最小值。
由式 \eqref{eq:vertex} 可知，最大值在 $x=\frac12$ 处取得。
当区间换为 $(0,1)$ 时，最大值仍为 $\frac14$，下确界为零。
\end{document}
`;

function visiblePart(line) {
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "\\") {
      i++;
      continue;
    }
    if (line[i] === "%") return line.slice(0, i);
  }
  return line;
}
const clean = (text) =>
  text
    .trim()
    .replace(/\\label\s*\{[^{}]*\}/g, "")
    .replace(/\\(?:begin|end)\{(document|itemize|enumerate|abstract)\}/g, "")
    .replace(
      /\\(?:begin|end)\{(theorem|lemma|corollary|proof|definition|proposition)\}/g,
      (full, env) =>
        full.startsWith("\\end")
          ? ""
          : {
              theorem: "定理",
              lemma: "引理",
              corollary: "推论",
              proof: "证明",
              definition: "定义",
              proposition: "命题",
            }[env] + "　",
    );
const command =
  /\\(label|ref|eqref|autoref|pageref|cref|Cref|cite[pyt]?|bibitem)(?:\[[^\]]*\])?\s*\{([^{}]*)\}/g;
const dotted = (text, { labels, bibliography }) => {
  let offset = 0,
    body = "";
  for (const match of text.matchAll(command)) {
    const [token, name, k] = match;
    body += html(text.slice(offset, match.index));
    if (!["label", "bibitem"].includes(name)) {
      const pool = name.startsWith("cite") ? bibliography : labels;
      body += k
        .split(",")
        .map((raw) => {
          const key = raw.trim(),
            defined = pool.has(key);
          return `<span class="doc-ref${defined ? "" : " bad"}">${html(defined ? "[" + key + "]" : "[? " + key + "]")}</span>`;
        })
        .join(" ");
    }
    offset = match.index + token.length;
  }
  return body + html(text.slice(offset));
};
const formulae = new Map();
function typeset(input, display) {
  const id = display + " " + input;
  if (formulae.has(id)) return formulae.get(id);
  if (input.length > 6000) throw Error("公式超过 6000 个字符，请分段核对。");
  const markup = renderToString(input.trim(), {
    output: "mathml",
    displayMode: display,
    throwOnError: true,
    trust: false,
    strict: "warn",
    maxExpand: 250,
    maxSize: 18,
  });
  if (formulae.size > 220) formulae.clear();
  formulae.set(id, markup);
  return markup;
}
function checkFormula(input, display, line, result) {
  const { issues } = result;
  result.equations++;
  const expr = input
    .replace(/\\label\s*\{[^{}]*\}/g, "")
    .replace(/\\(?:eqref|ref)\s*\{[^{}]*\}/g, "(n)");
  try {
    return typeset(expr, display);
  } catch (err) {
    issues.push({
      kind: "公式",
      line,
      message: String(err.message)
        .split(" at position")[0]
        .replace(/^KaTeX parse error:\s*/, "")
        .slice(0, 156),
    });
    return '<code class="bad">' + html(input.slice(0, 255)) + "</code>";
  }
}
function typesetLine(text, line, result) {
  let offset = 0,
    body = "";
  const open = /\\\(|\\\[|(?<!\\)\$\$|(?<!\\)\$/g;
  for (;;) {
    open.lastIndex = offset;
    const start = open.exec(text);
    if (!start) break;
    const marker = start[0];
    const closing = { "\\(": "\\)", "\\[": "\\]" }[marker] ?? marker;
    body += dotted(text.slice(offset, start.index), result);
    let end = text.indexOf(closing, open.lastIndex);
    while (end >= 0 && marker[0] === "$" && text[end - 1] === "\\" && text[end - 2] !== "\\")
      end = text.indexOf(closing, end + 1);
    if (end < 0) {
      result.issues.push({ kind: "公式", line, message: "缺少结束标记 " + closing });
      return body + '<code class="bad">' + html(text.slice(start.index)) + "</code>";
    }
    const expr = text.slice(open.lastIndex, end);
    body += checkFormula(expr, marker === "\\[" || marker === "$$", line, result);
    offset = end + closing.length;
  }
  return body + dotted(text.slice(offset), result);
}

function scanKeys(text, line, { labels, bibliography, refs }, add) {
  for (const match of text.matchAll(command)) {
    const [full, kind, keys] = match;
    const citation = kind.startsWith("cite");
    const defined = kind === "bibitem" || kind === "label";
    for (const raw of keys.split(",")) {
      const key = raw.trim();
      if (!key) {
        add("键名", line, "空的 " + kind + " 键名");
        continue;
      }
      if (defined) {
        const space = kind === "label" ? labels : bibliography;
        if (space.has(key)) add("重复", line, "键名 " + key + " 已定义。");
        if (kind === "label") labels.set(key, line);
        else bibliography.add(key);
      } else {
        refs.push({ key, line, citation, kind, token: full, at: match.index });
      }
    }
  }
}
function scanPairs(text, line, { env, braces }, add) {
  for (const m of text.matchAll(/\\(begin|end)\{([^{}]+)\}/g)) {
    if (m[1] === "begin") env.push({ env: m[2], line });
    else if (env.at(-1)?.env === m[2]) env.pop();
    else add("环境", line, "未配对的 \\end{" + m[2] + "}");
  }
  for (let j = 0; j < text.length; j++) {
    if (text[j] === "\\") {
      j++;
      continue;
    }
    if (text[j] === "{") braces.push(line);
    else if (text[j] === "}" && !braces.pop()) add("括号", line, "此处多出右花括号。");
  }
  if (/\\(?:input|include|includegraphics|bibliography)\b/.test(text))
    add("外部文件", line, "此处依赖外部文件，离线预览未展开。");
}
function checkRefs(bib, { bibliography, labels, refs, issues }, add) {
  for (const m of bib.matchAll(/@\w+\s*[{(]\s*([^,\s]+)\s*,/gi)) {
    if (bibliography.has(m[1])) add("重复", 1, "参考文献 " + m[1] + " 已定义。");
    bibliography.add(m[1]);
  }
  const labelKeys = [...labels.keys()];
  const citationKeys = [...bibliography.keys()];
  for (const ref of refs) {
    const pool = ref.citation ? bibliography : labels;
    if (!pool.has(ref.key))
      issues.push({
        ...ref,
        kind: ref.citation ? "文献" : "引用",
        message: "找不到 " + ref.key,
        options: ref.citation ? citationKeys : labelKeys,
      });
    else ref.target = ref.citation ? -1 : labels.get(ref.key);
  }
}
function mathDelimiters(text) {
  const eq = /^\\begin\{(equation\*?|align\*?|gather\*?|displaymath)\}/.exec(text);
  if (eq) {
    const aligned = { align: "aligned", gather: "gathered" }[eq[1].replace("*", "")];
    return { mathStart: eq[0], end: "\\end{" + eq[1] + "}", aligned };
  }
  if (text.startsWith("\\[")) return { mathStart: "\\[", end: "\\]" };
  if (text.startsWith("$$")) return { mathStart: "$$", end: "$$" };
  return {};
}
function preview(cleaned, result, add) {
  const { toc, blocks } = result;
  const headings = new Map(toc.map((row) => [row.line, row]));
  const documentStart = cleaned.findIndex((line) => line.includes("\\begin{document}"));
  for (let i = 0; i < cleaned.length; i++) {
    if (documentStart > i) continue;
    const line = i + 1;
    const text = cleaned[i].trim();
    if (
      !text ||
      /^(\\(?:maketitle|usepackage|documentclass|newtheorem|title|date|author|newcommand))\b/.test(
        text,
      )
    )
      continue;
    const header = headings.get(line);
    if (header) {
      blocks.push({ line, markup: html(header.title), kind: "heading" });
      continue;
    }
    const { mathStart, end, aligned } = mathDelimiters(text);
    if (mathStart) {
      const chunks = [];
      let part = text.slice(mathStart.length);
      while (!part.includes(end) && i + 1 < cleaned.length) {
        chunks.push(part);
        part = cleaned[++i];
      }
      const pos = part.indexOf(end);
      if (pos < 0) add("公式", line, "缺少 " + end);
      chunks.push(pos < 0 ? part : part.slice(0, pos));
      let expr = chunks.join("\n");

      if (aligned) expr = "\\begin{" + aligned + "}" + expr + "\\end{" + aligned + "}";
      blocks.push({ line, kind: "math", markup: checkFormula(expr, true, line, result) });
      if (pos >= 0 && part.substring(pos + end.length).trim())
        blocks.push({
          line: i + 1,
          kind: "text",
          markup: typesetLine(part.substring(pos + end.length), i + 1, result),
        });
    } else {
      const stripped = clean(text).trim();
      if (stripped)
        blocks.push({ line, kind: "text", markup: typesetLine(stripped, line, result) });
    }
  }
}
export function inspect(source, bib = "") {
  const result = {
    lines: source.split("\n"),
    labels: new Map(),
    bibliography: new Set(),
    refs: [],
    issues: [],
    toc: [],
    blocks: [],
    equations: 0,
    title: "",
  };
  const { lines, issues, toc } = result;
  const cleaned = [];
  const braces = [],
    env = [];
  const add = (kind, line, message) => issues.push({ kind, line, message });
  let verbatim = false;
  for (let i = 0; i < lines.length; i++) {
    const line = i + 1;
    const text = visiblePart(lines[i]);
    if (/\\begin\{(?:verbatim\*?|lstlisting|minted)\}/.test(text)) verbatim = true;
    if (verbatim) {
      cleaned.push("");
      if (/\\end\{(?:verbatim\*?|lstlisting|minted)\}/.test(text)) verbatim = false;
      continue;
    }
    cleaned.push(text);
    if (!text.trim()) continue;
    const heading = /\\(title|section|subsection|subsubsection|chapter)\*?\{([^{}]*)\}/.exec(text);
    if (heading) {
      if (heading[1] === "title") result.title = heading[2];
      else toc.push({ line, title: heading[2] });
    }
    scanKeys(text, line, result, add);
    scanPairs(text, line, { env, braces }, add);
  }
  for (const entry of env) add("环境", entry.line, "缺少 \\end{" + entry.env + "}");
  for (const line of braces.slice(-40)) add("括号", line, "左花括号没有配对。");
  if (verbatim) add("环境", lines.length, "代码环境未闭合。");
  checkRefs(bib, result, add);
  preview(cleaned, result, add);
  issues.sort((a, b) => a.line - b.line);
  return result;
}

export function replaceKey(source, ref, key) {
  if (!ref.token || !ref.options?.includes(key)) throw Error("请选择文稿中已定义的键名。");
  const lines = source.split("\n");
  const line = lines[ref.line - 1];
  if (line.slice(ref.at, ref.at + ref.token.length) !== ref.token)
    throw Error("引用已移动，请重新检查。");
  const replacement = ref.token.replace(
    /\{([^{}]*)\}$/,
    (_, content) =>
      "{" +
      content
        .split(",")
        .map((t) => (t.trim() === ref.key ? key : t))
        .join(",") +
      "}",
  );
  lines[ref.line - 1] = line.slice(0, ref.at) + replacement + line.slice(ref.at + ref.token.length);
  return lines.join("\n");
}

// Exact rational comparisons for a quadratic over a bounded real interval.
// Decimal coefficients and endpoints are converted to integers in thousandths.
const scale = 1000n;
const toQ = (x) => BigInt(Math.round(Number(x) * Number(scale)));
function fraction(p, q = 1n) {
  if (q < 0n) {
    p = -p;
    q = -q;
  }
  let a = p < 0n ? -p : p,
    b = q;
  while (b !== 0n) [a, b] = [b, a % b];
  return { p: p / a, q: q / a };
}
const compare = (a, b) => a.p * b.q - b.p * a.q;
const print = ({ p, q }) => (q === 1n ? String(p) : p + "/" + q);
export function intervalReport(form) {
  for (const key of ["a", "b", "c", "left", "right"])
    if (!/^-?\d{1,3}(?:\.\d{1,3})?$/.test(String(form[key])))
      return { error: "请输入绝对值小于 1000 的数，最多保留三位小数。" };
  const [a, b, c, l, r] = ["a", "b", "c", "left", "right"].map((k) => toQ(form[k]));
  if (r <= l) return { error: "右端点需要大于左端点。" };
  const left = fraction(l, scale),
    right = fraction(r, scale);
  const value = ({ p, q }) => fraction(a * p * p + b * p * q + c * q * q, scale * q * q);
  const items = [
    { x: left, open: !form.lc },
    { x: right, open: !form.rc },
  ];
  if (a) {
    const vertex = fraction(-b, 2n * a);
    if (compare(vertex, left) > 0n && compare(vertex, right) < 0n)
      items.push({ x: vertex, open: false });
  } else if (!b) items.push({ x: fraction(l + r, 2n * scale), open: false });
  for (const item of items) item.y = value(item.x);
  function extremum(order) {
    const target = items.reduce((best, entry) =>
      compare(entry.y, best.y) * order > 0n ? entry : best,
    );
    const matching = items.filter((item) => compare(item.y, target.y) === 0n);
    const at = matching.filter((item) => !item.open).map((item) => print(item.x));
    return { bound: print(target.y), at, attained: at.length > 0 };
  }
  return {
    min: extremum(-1n),
    max: extremum(1n),
    points: items.map((t) => ({
      x: Number(t.x.p) / Number(t.x.q),
      y: Number(t.y.p) / Number(t.y.q),
      open: t.open,
    })),
  };
}
