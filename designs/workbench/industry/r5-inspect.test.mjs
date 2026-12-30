import test from "node:test";
import assert from "node:assert/strict";
import { example, inspect, intervalReport, replaceKey } from "./r5-inspect.mjs";
import { documentState, editManuscript, readManuscript } from "./r5-paper.mjs";

test("label fixes are scoped to the original token and leave comments and code alone", () => {
  const extra = String.raw`
% \label{ghost} \ref{ghost}
\begin{verbatim}
\label{ignored}
\end{verbatim}
`;
  const source = example + extra;
  const result = inspect(source);
  assert.equal(result.issues.length, 1);
  assert.equal(result.equations, 9);
  const ref = result.issues[0];
  assert.deepEqual(ref.options, ["thm:interval", "eq:curve"]);
  assert.throws(() => replaceKey(source, ref, "ghost"), /键名/);
  assert.throws(() => replaceKey("\n" + source, ref, "eq:curve"), /移动/);
  const fixed = replaceKey(source, ref, "eq:curve");
  assert.equal(fixed, source.replace("eq:vertex", "eq:curve"));
  assert.deepEqual(inspect(fixed).issues, []);
});
test("citations are checked against BibTeX, including multiple keys in one command", () => {
  const source = String.raw`\label{eq:a} See \cite{a, eq:a} and \ref{c}`;
  const bib = "@article{a, title={Beta}}\n@book(c, title={Gamma})";
  const result = inspect(source, bib);
  assert.deepEqual(
    result.issues.map((x) => x.kind),
    ["文献", "引用"],
  );
  assert.equal(result.blocks[0].markup.match(/doc-ref bad/g).length, 2);
  const updated = replaceKey(source, result.issues[0], "c");
  assert(updated.includes("\\cite{a,c}"));
  const cleaned = replaceKey(updated, inspect(updated, bib).issues[0], "eq:a");
  assert.deepEqual(inspect(cleaned, bib).issues, []);
});
test("MathML is inert and invalid or unbalanced input stays diagnosable", () => {
  const source = String.raw`<iframe></iframe> <img src="x"> $x^2$ $\badcommand$
\label{id}\label{id}
\begin{equation}
\frac{x}{4
\end{proof}`;
  const result = inspect(source);
  for (const kind of ["重复", "环境", "括号", "公式"])
    assert(result.issues.some((i) => i.kind === kind));
  const preview = result.blocks.map((x) => x.markup).join("");
  assert(!/<iframe|<img/.test(preview));
  assert.match(preview, /&lt;img/);
  assert.match(preview, /<math/);
});
test("a review stays anchored when browsing other lines, and survives movement and deletion", () => {
  const s = documentState();
  const edit = (key, value = "") => editManuscript(s, key, value);
  edit("doc-raw", "first\nsecond\nthird");
  edit("note-line", "2");
  edit("doc-note", "ask");
  edit("doc-line", "1");
  assert.throws(() => edit("note-line", "3"), /未保存/);
  edit("add-note");
  assert.equal(s.notes[0].quote, "second");
  edit("doc-raw", "zero\nfirst\nsecond\nthird");
  assert.equal(s.notes[0].line, 3);
  edit("doc-raw", "zero\nfirst\nthird");
  assert(s.notes[0].detached);
  edit("open-note", "0");
  edit("doc-line", "2");
  edit("attach-note");
  edit("add-note");
  assert.equal(s.notes[0].quote, "first");
  assert.equal(s.notes[0].detached, false);
});
test("manuscript imports reject undecodable or incorrectly grouped local files", async () => {
  const load = (files) => readManuscript(files, "paper", documentState());
  const tex = new File(["a\r\nb"], "paper.tex");
  const bib = new File(["@article{x, title={Test}}"], "ref.bib");
  const data = JSON.parse((await load([bib, tex])).value);
  assert.equal(data.source, "a\nb");
  assert(data.bib.includes("@article"));
  await assert.rejects(load([tex, tex]), /一次选择/);
  await assert.rejects(load([new File([Uint8Array.of(255)], "bad.tex")]), /UTF-8/);
});
test("exact endpoint ties, open bounds, degenerate quadratics and invalid intervals", () => {
  const report = (values) => intervalReport({ ...documentState().calc, ...values });
  assert.deepEqual(report({}).max, { bound: "1/4", at: ["1/2"], attained: true });
  assert.equal(report({}).min.attained, false);
  assert.deepEqual(report({ lc: true, rc: true }).min.at, ["0", "1"]);
  assert.deepEqual(report({ lc: true }).min.at, ["0"]);
  assert.equal(report({ a: "0", b: "0", c: "-0.001" }).max.bound, "-1/1000");
  assert.equal(report({ a: "0", b: "0" }).min.attained, true);
  assert.equal(report({ a: "0", b: "-2", c: "1.5" }).min.bound, "-1/2");
  assert.equal(report({ a: "1", b: "2", c: "0", lc: true }).min.at[0], "0");
  assert.equal(report({ a: "3", b: "-1", c: "0" }).min.bound, "-1/12");
  assert.equal(report({ a: "3", b: "-1", c: "0" }).min.at[0], "1/6");
  assert(report({ left: "1", right: "1" }).error);
  assert(report({ b: "1.3456" }).error);
});
