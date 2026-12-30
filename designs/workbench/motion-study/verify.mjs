import { offlineAppLimit } from "../offline-app-limit.mjs";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
import sharp from "sharp";
import { timeline } from "./director.mjs";

const out = new URL("../../../artifacts/workbench-motion/", import.meta.url);
const pageURL = new URL("index.html", out);
const html = await readFile(pageURL, "utf8");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const manifest = JSON.parse(await readFile(new URL("manifest.json", out), "utf8"));
assert.equal(digest(html), manifest.sha256);
assert.equal(Buffer.byteLength(html), manifest.bytes);
assert(manifest.bytes <= offlineAppLimit);
assert.doesNotMatch(html, /https?:\/\/|<script[^>]*src=|\/home\/|\/data2-HDD|\/tmp\//);
const results = [];
const errors = [];
const filename = (name) => fileURLToPath(new URL(name, out));
function browserWindow(browser, width, height, touch = false) {
  return browser.newPage({
    viewport: { width, height },
    offline: true,
    reducedMotion: "reduce",
    hasTouch: touch,
    locale: "zh-CN",
  });
}
function instrument(page) {
  page.setDefaultTimeout(14000);
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("request", (req) => {
    if (req.isNavigationRequest() && req.url().startsWith("https://reader.invalid/")) return;
    if (/^https?:/.test(req.url())) errors.push("External request");
  });
}
const action = (key) => `button[data-action="${key}"]`;
const eye = (i) => `[data-eye="${i}"]`;
const layer = (i) => `#layers [data-focus="${i}"]`;
const xy = (i) => `input[data-axis="${i}"]`;
const boardHash = async (root) => digest(await root.locator("#pcb").evaluate((c) => c.toDataURL()));
async function prepared(root) {
  const workspace = root.locator("#workspace[data-ready=yes]");
  await workspace.waitFor();
  assert.equal(await root.locator(".layer").count(), 20);
  assert.equal(await root.locator(".repo").count(), 20);
  assert.equal(await root.locator("#preview").isVisible(), false);
  assert(
    await workspace.evaluate((node) => {
      const transport = node.querySelector("#transport");
      return (
        transport.scrollWidth <= transport.clientWidth + 1 && node.clientHeight <= innerHeight + 1
      );
    }),
  );
  return workspace.getAttribute("data-engine");
}
async function timelineCheck(page) {
  for (const time of [0, 0.95, 2.78, 4.5, 5.9, 7.63, 9.24, 11, 12.16, 14, 15.6, 17.96, 20]) {
    await page.locator("#time").fill(String(time));
    const state = timeline(time);
    assert.equal(await page.locator("#count").innerText(), state.count + " of 20 linked");
    assert.equal(
      await page.locator("#step").innerText(),
      state.n === 5 ? "FEEDBACK" : "STAGE " + (state.n + 1) + " OF 5",
    );
    if (time === 17.96) assert.equal(await page.locator("#test-text").textContent(), "PASS");
    if (state.macro === 1) assert((await page.locator("#shot").innerText()).includes("·"));
  }
  await page.locator("#time").fill("0");
}
async function desktop(browser, fallback) {
  const page = await browserWindow(browser, 1440, 900);
  instrument(page);
  await page.goto(pageURL.href);
  const kind = await prepared(page);
  if (fallback) assert.equal(kind, "Canvas 2D");
  const press = (sel) => page.locator(sel).click();
  await timelineCheck(page);
  const canvas = page.locator("#pcb");
  const rect = await canvas.boundingBox();
  await canvas.click({ position: { x: rect.width * 0.484, y: rect.height * 0.51 } });
  assert.equal(await page.locator("#part-id").innerText(), "U20");
  const before = await boardHash(page);
  await press(eye(20));
  assert.notEqual(await boardHash(page), before);
  await press(eye(20));
  assert.equal(await boardHash(page), before);
  await press("#isolate");
  assert.equal(await page.locator("#visible-count").innerText(), "1 / 20 可见");
  await press("#isolate");
  assert.equal(await boardHash(page), before);
  await press(layer(2));
  const number = page.locator(xy(0));
  assert.equal(await number.inputValue(), "34");
  await number.fill("32.5");
  await number.press("Enter");
  await press(action("undo"));
  assert.equal(await number.inputValue(), "34");
  await press(action("redo"));
  assert.equal(await number.inputValue(), "32.5");
  await press(action("center"));
  assert(Number(await page.locator("#scale").inputValue()) >= 2);
  await press("#exploded");
  assert.equal(await page.locator("#amount").inputValue(), "100");
  await canvas.press("ArrowLeft");
  const angle = await page.locator("#orbit").inputValue();
  await page.mouse.move(rect.x + rect.width * 0.6, rect.y + rect.height * 0.53);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.35, rect.y + rect.height * 0.6, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await page.locator("#orbit").inputValue(), angle);
  await page.mouse.wheel(0, -100);
  await page.waitForFunction(() => Number(document.querySelector("#scale").value) > 0.84);
  const changed = await boardHash(page);
  const download = page.waitForEvent("download");
  await press(action("save"));
  const file = await download;
  assert.equal(file.suggestedFilename(), "O56-controller.json");
  await press(action("reset"));
  await page.locator("#file").setInputFiles(await file.path());
  await page.locator("#status").filter({ hasText: "场景已打开" }).waitFor();
  assert.equal(await boardHash(page), changed);
  await press(action("reset"));
  await press(".chapters [data-stage='0']");
  await page.mouse.move(3, 3);
  await page.locator("#status").waitFor({ state: "hidden" });
  await page.screenshot({ path: filename(fallback ? "software.png" : "editor.png") });
  await press(".chapters [data-stage='2']");
  await press(".repo[data-focus='10']");
  assert.equal(await page.locator("#part-id").innerText(), "U10");
  await press("#transport " + action("expand"));
  assert.equal(await page.locator("#workspace").getAttribute("data-display"), "clean");
  await page.keyboard.press("Escape");
  await press(action("play"));
  await page.waitForFunction(() => Number(document.querySelector("#time").value) > 8);
  await press(action("play"));
  const raw = await page.locator("#elapsed").innerText();
  assert(Number(raw) > 8);
  await page.close();
  results.push({
    kind,
    desktop: true,
    checks: "timeline, pick, hide, isolate, undo, orbit, scale, save and open, replay",
  });
  console.log("Desktop", kind, "passed");
}
function escaped(src) {
  return src
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
// Reproduce the two independent opaque origins and the host's CSP. Do not
// allow downloads, same-origin access, popups or a network in these tests.
function nested(active, width, height, scale = 1) {
  const sandbox = active ? "allow-scripts" : "";
  const csp = `default-src 'none';style-src 'unsafe-inline';script-src ${active ? "'unsafe-inline'" : "'none'"};img-src data:;base-uri 'none';frame-src 'none';object-src 'none';worker-src 'none';form-action 'none'`;
  const inner = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${csp}"><body style="margin:0"><iframe style="height:100vh;width:100%;border:0" sandbox="${sandbox}" srcdoc="${escaped(html)}"></iframe>`;
  const body = `<!doctype html><body style="margin:0"><div style="zoom:${scale}"><iframe style="display:block;height:${height}px;width:${width}px;border:0" sandbox="${sandbox}"></iframe></div>`;
  return { body, inner };
}
async function renderFrame(page, root, outer, inner, srcdoc) {
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.goto("https://reader.invalid/run");
    await outer.evaluate((node, source) => {
      node.srcdoc = source;
    }, srcdoc);
    assert.equal(await outer.getAttribute("sandbox"), "allow-scripts");
    assert.equal(await inner.getAttribute("sandbox"), "allow-scripts");
    assert.equal(digest(await inner.getAttribute("srcdoc")), manifest.sha256);
    try {
      await root.locator("body").waitFor({ state: "attached", timeout: 5000 });
      return { kind: await prepared(root), reopened: attempt };
    } catch (error) {
      // Reopen only if Chromium detached the inner frame while replacing the
      // static version. Do not mask a JavaScript or rendering failure.
      const attached = await root
        .locator("body")
        .evaluate(() => true, undefined, { timeout: 1800 })
        .catch(() => false);
      if (attached || errors.length || attempt === 2) throw error;
      console.log("Detached inner Chromium frame with matching srcdoc, reopening");
      await page.goto("about:blank");
    }
  }
}
async function reader(browser, width, height, scale, touch) {
  const screen = scale < 1 ? 390 : width;
  const page = await browserWindow(browser, screen, scale < 1 ? 844 : height, touch);
  instrument(page);
  const root = page.frameLocator("iframe").frameLocator("iframe");
  const preview = nested(false, width, height, scale),
    live = nested(true, width, height, scale);
  // An intercepted, never-networked document gives the two opaque frames
  // an ordinary top-level origin just like the PM reader.
  await page.route("https://reader.invalid/*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html; charset=utf-8",
      body: route.request().url().endsWith("/run") ? live.body : preview.body,
    }),
  );
  await page.goto("https://reader.invalid/cover");
  // A no-script nested srcdoc may not have an execution context for
  // Playwright. Check the exact document, sandbox flags and actual pixels.
  const outer = page.locator("iframe");
  await outer.evaluate((node, source) => {
    node.srcdoc = source;
  }, preview.inner);
  const inner = outer.contentFrame().locator("iframe");
  assert.equal(await outer.getAttribute("sandbox"), "");
  assert.equal(await inner.getAttribute("sandbox"), "");
  assert.equal(digest(await inner.getAttribute("srcdoc")), manifest.sha256);
  assert.match(html, /id="preview"><img [^>]+src="data:image\/webp;base64,/);
  const deadline = Date.now() + 5000;
  let ready = false;
  do {
    const cover = await outer.screenshot(width === 896 ? { path: filename("preview.png") } : {});
    const stats = await sharp(cover).stats();
    ready = stats.channels[1].stdev > 20;
  } while (!ready && Date.now() < deadline);
  assert(ready, "Blank preview");
  const { kind, reopened } = await renderFrame(page, root, outer, inner, live.inner);
  const press = async (selector) => {
    const control = root.locator(selector);
    if (!touch) return control.click();
    if (scale === 1) return control.tap();
    await control.waitFor();
    const local = await control.evaluate((el) => {
      el.scrollIntoView({ block: "nearest" });
      const box = el.getBoundingClientRect();
      return [(box.left + box.width / 2) / innerWidth, (box.top + box.height / 2) / innerHeight];
    });
    const frame = await outer.boundingBox();
    await page.touchscreen.tap(frame.x + local[0] * frame.width, frame.y + local[1] * frame.height);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
  };
  const narrow = width < 980;
  if (narrow) await press(action("layers"));
  await press(layer(10));
  await press(eye(1));
  assert.equal(await root.locator("#visible-count").innerText(), "19 / 20 可见");
  if (narrow) {
    await press("#layers " + action("close"));
    await press(action("prop"));
  }
  assert.equal(await root.locator("#part-id").innerText(), "U10");
  const number = root.locator(xy(1));
  await number.fill("-25.5");
  await number.press("Enter");
  await press("#exploded");
  await press(action("save"));
  await root.locator("#exchange[open]").waitFor();
  const text = await root.locator("#serialized").inputValue();
  const data = JSON.parse(text);
  assert.equal(data.offsets[10][1], 8.5);
  assert.deepEqual(data.hidden, [1]);
  await press("#exchange " + action("close"));
  await press(action("reset"));
  await press(action("load"));
  await root.locator("#serialized").fill(text);
  await press("#confirm-file");
  await root.locator("#status").filter({ hasText: "场景已打开" }).waitFor();
  assert.equal(await number.inputValue(), "-25.5");
  if (narrow) await press("#properties " + action("close"));
  const cropped = await root.locator("#viewer").getAttribute("data-crop");
  await press(action("view"));
  assert.notEqual(await root.locator("#viewer").getAttribute("data-crop"), cropped);
  await page.close();
  results.push({
    kind,
    width,
    height,
    scale,
    touch,
    doubleSandbox: true,
    reopened,
    checks: "static, run, layers, properties, visibility, JSON, view",
  });
  console.log("Double sandbox", width, scale, "passed");
}
async function verify(fallback) {
  const browser = await chromium.launch({
    channel: "chrome",
    chromiumSandbox: true,
    args: ["--no-proxy-server", ...(fallback ? ["--disable-webgl"] : [])],
  });
  try {
    await desktop(browser, fallback);
    if (!fallback)
      for (const args of [
        [1440, 900, 1, false],
        [896, 459, 1, false],
        [390, 844, 1, true],
        [320, 590, 1, true],
        [829, 800, 390 / 1120, true],
      ])
        await reader(browser, ...args);
    assert.deepEqual(errors, []);
    return browser.version();
  } finally {
    await browser.close();
  }
}
const version = await verify(false);
await verify(true);
assert.equal(digest(await readFile(pageURL)), manifest.sha256);
await writeFile(
  new URL("verification.json", out),
  JSON.stringify({ sha256: manifest.sha256, version, results, errors }, null, 2) + "\n",
);
