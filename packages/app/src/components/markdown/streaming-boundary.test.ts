import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createStreamingBoundary, splitStreamingMarkdown, webFencePrefix } from "./streaming";

it("agrees with the full parser at every new completed line in mixed Markdown", () => {
  const fixture = readFileSync(new URL("./streaming.fixture.md", import.meta.url), "utf8");
  const read = createStreamingBoundary();
  let lines = "";
  for (const line of fixture.match(/.*\n/g) ?? []) {
    lines += line;
    const expected = splitStreamingMarkdown(lines, true).head.length;
    expect(read(lines)).toBe(expected);
    expect(read(lines)).toBe(expected);
  }
  expect(read(lines)).toBeGreaterThan(1000);
});

it("invalidates stable blocks when a stream rewinds or is replaced", () => {
  const read = createStreamingBoundary();
  for (const body of [
    "Title\n\nbody\n",
    "Title\n\nbody\n\nmore\n",
    "Title\n",
    "Title\n---\n",
    "[link]\n\n[link]: /path\n",
    "",
    "a\n\n1. b\n",
    "a\n\n1. b\n   continuation\n",
    "a\n\n    indented\n\n# C\n",
  ]) {
    expect(read(body)).toBe(splitStreamingMarkdown(body, true).head.length);
  }
});

it("reuses the complete opener while a large web diff grows and keeps document dependencies together", () => {
  const read = createStreamingBoundary();
  const prose = "Long report. ".repeat(50) + "\n\n";
  const opener = prose + "```diff\n";
  for (const suffix of ["-old", "-old\n+new\n", "-old\n+new\n```\nDone."]) {
    expect(webFencePrefix(opener + suffix)).toBe(opener);
    expect(read(webFencePrefix(opener + suffix))).toBe(prose.length);
  }
  expect(read(webFencePrefix("[ref] " + opener + "+new"))).toBe(0);
  expect(webFencePrefix("short\n\n```ts\na")).toBe("");
  expect(webFencePrefix(prose + "```par")).toBe("");
});
