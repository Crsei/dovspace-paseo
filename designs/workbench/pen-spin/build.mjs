import { offlineAppLimit } from "../offline-app-limit.mjs";
import { build, transform } from "esbuild";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { compact } from "./compact.mjs";
import { signature, leadIn } from "./reference.mjs";
import { staticBindings } from "./static-bindings.mjs";

const base = new URL("./", import.meta.url);
const cache = new URL("../../../.plans/pen-spin/", base);
const get = (file) => readFileSync(new URL(file, cache));
const text = (file) => get(file).toString("utf8");
const output = new URL("../../../artifacts/workbench-pen-spin/", base);
const bytes = (file) => new Uint8Array(get(file));
const sha = (b) => createHash("sha256").update(b).digest("hex");
mkdirSync(output, { recursive: true });

const params = JSON.parse(text("baked/parameters.json"));
const scene = bytes("baked/scene.bin"),
  delta = bytes("baked/delta.bin");
assert.equal(sha(scene), params.hashes[0]);
assert.equal(sha(scene.map((x, i) => x ^ delta[i])), params.hashes[1]);
const sample = JSON.parse(text("baked/sample-128.json"));
assert.equal(sample.signature, signature(), "Regenerate the sample with reference.mjs --full");
assert.equal(sample.records.length, 256);
const { layout, data } = await compact(0.1);
const sources = [
  ["Unitree · pen spin", "upstream/licenses/pen-spin.txt"],
  ["Unitree · Dex5-S", "upstream/licenses/robot.txt"],
  ["MuJoCo 3.15.0 · Google DeepMind", "upstream/licenses/mujoco.txt"],
  ["NumPy 2.2.6 · SeedSequence and Ziggurat tables", "upstream/np-license"],
  ["PCG64 · JavaScript adaptation", "upstream/np-pcg64.h"],
  ["Three.js · matrix and quaternion math", "env/three/LICENSE"],
  ["meshoptimizer · offline mesh preparation", "env/meshoptimizer/LICENSE.md"],
].map(([name, file]) => [
  name,
  file.endsWith(".h") ? text(file).split("*/")[0].slice(2) : text(file),
]);
async function bundle(script) {
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL(script, base))],
    bundle: true,
    platform: "browser",
    format: "iife",
    write: false,
    minify: true,
    legalComments: "none",
    charset: "utf8",
    target: "es2022",
    alias: {
      three: fileURLToPath(new URL("env/three/build/three.module.js", cache)),
      "@mujoco/mujoco": fileURLToPath(new URL("env/mujoco/mujoco.js", cache)),
    },
    plugins: [staticBindings],
    // No node branch or external asset resolution in a local Blob worker.
    define: { "import.meta.url": "self.location.href", process: "undefined" },
    external: ["fs", "path", "module", "url", "crypto"],
  });
  return outputFiles[0].text;
}
const entries = {
  profile: JSON.stringify({
    params,
    layout,
    records: sample.records,
    sources,
    signature: sample.signature,
  }),
  hand: data,
  lead: await leadIn(sample),
  engine: get("env/mujoco/mujoco.wasm"),
  scene,
  delta,
  worker: await bundle("worker.mjs"),
};
assert.doesNotMatch(entries.worker, /new Function\b|\beval\s*\(/);
const packed = Object.entries(entries)
  .map(([name, content]) => {
    const body = gzipSync(content, { level: 9 }).toString("base64");
    console.log(name, body.length);
    return `<script id="asset-${name}" type="application/octet-stream">${body}</script>`;
  })
  .join("\n");
const style = (
  await transform(readFileSync(new URL("workbench.css", base), "utf8"), {
    loader: "css",
    minify: true,
    charset: "utf8",
  })
).code;
const app = await bundle("app.mjs");
let html = readFileSync(new URL("shell.html", base), "utf8")
  .replace("/* STYLE */", () => style)
  .replace("<!-- DATA -->", () => packed)
  .replace("/* APP */", () => app);
// The project composer deliberately disables scripts. Its cover comes from
// this exact build and is never used to animate the live simulation.
if (process.argv.includes("--cover")) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({
    channel: "chrome",
    chromiumSandbox: true,
    args: ["--no-proxy-server"],
  });
  try {
    const page = await browser.newPage({
      offline: true,
      locale: "zh-CN",
      reducedMotion: "reduce",
      viewport: { width: 1120, height: 760 },
    });
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    await page.locator('body[data-ready="yes"]').waitFor({ timeout: 60000 });
    await page.waitForFunction(() => Number(document.querySelector("#turns").textContent) > 0);
    const image = await page.screenshot({ type: "jpeg", quality: 90, animations: "disabled" });
    const cover =
      '<noscript><img alt="转笔工作台 · 机械手与双策略对照样本" style="position:fixed;inset:0;width:100%;height:100%;object-fit:contain;background:#f7f8fa;z-index:1000" src="data:image/jpeg;base64,' +
      image.toString("base64") +
      '" /></noscript>';
    html = html.replace("<body>", () => "<body>" + cover);
  } finally {
    await browser.close();
  }
}
assert(Buffer.byteLength(html) <= offlineAppLimit, "App exceeds the PM attachment limit");
assert.doesNotMatch(html, /\/home\/nzq|\/data2-HDD|127\.0\.0\.1|<script[^>]+\ssrc\s*=|<iframe/i);
assert.equal((html.match(/<\/script>/g) || []).length, Object.keys(entries).length + 1);
writeFileSync(new URL("index.html", output), html);
console.log("index.html", Buffer.byteLength(html), sha(html));
