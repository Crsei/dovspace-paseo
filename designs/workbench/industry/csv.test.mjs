import { test } from "node:test";
import assert from "node:assert/strict";
import { csvText, parseCsv } from "./csv.mjs";

test("CSV preserves CRLF, literal quotes, BOM, empty cells and text", () => {
  const rows = [
    ["a", "b", "c"],
    ["你好", '引用 "文本"\r\n多行', ""],
    ["  ", "a,b", "-1.25"],
  ];
  assert.deepEqual(parseCsv("\uFEFF" + csvText(rows) + "\r\n"), rows);
  assert.deepEqual(parseCsv("a,\rb,c\r"), [
    ["a", ""],
    ["b", "c"],
  ]);
  assert.deepEqual(parseCsv('""'), [[""]]);
  assert.deepEqual(parseCsv(""), []);
  for (const str of ['"a', 'a"b', '"a"x', "a\0b"]) assert.throws(() => parseCsv(str));
});
test("CSV text does not start spreadsheet formulas and numbers remain numeric", () => {
  assert.deepEqual(parseCsv(csvText([["=2+2", "-1e-3", "+2", -1, "\t@cmd", "+SUM(3)"]])), [
    ["'=2+2", "-1e-3", "+2", "-1", "'\t@cmd", "'+SUM(3)"],
  ]);
});
