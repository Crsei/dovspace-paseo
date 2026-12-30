import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = new URL("../../packages/app/public/", import.meta.url);
const read = (name) => readFile(new URL(name, root), "utf8");
let html = await read("proposal-review.html");
const resources = [
  ["style", "style.css"],
  ["script", "samples.js"],
  ["script", "review.js"],
];
for (const [tag, name] of resources) {
  const path = "proposal-review/" + name;
  const marker =
    tag === "style"
      ? `<link rel="stylesheet" href="${path}" />`
      : `<script src="${path}"></script>`;
  const body = await read(path);
  assert(html.includes(marker) && !body.includes("</" + tag), "Check resource " + name);
  html = html.replace(marker, () => `<${tag}>\n${body}\n</${tag}>`);
}
const out = new URL("../../artifacts/proposal-review/", import.meta.url);
await mkdir(out, { recursive: true });
const file = new URL("Dovspace-proposal-review.html", out);
await writeFile(file, html);
console.log(fileURLToPath(file), Buffer.byteLength(html), "bytes");
