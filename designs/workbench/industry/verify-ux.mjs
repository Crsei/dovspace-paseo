// Browser-level checks for the catalogue and its ten interactive chapters.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { ids, filename } from "./catalog.mjs";
import { openLibrary } from "./journey.mjs";

import { out } from "./output.mjs";
const album = new URL("index.html", out);
const digest = async () =>
  createHash("sha256")
    .update(await readFile(album))
    .digest("hex");
const sizes = [
  [320, 590],
  [359, 590],
  [375, 812],
  [390, 844],
  [516, 700],
  [650, 612],
  [682, 738],
  [768, 1024],
  [844, 390],
  [855, 459],
  [1024, 768],
  [1260, 695],
  [1280, 820],
  [1440, 900],
  [1850, 612],
];
const actions = {
  1: ["build", "1"],
  2: ["config", "B"],
  3: ["config", "C"],
  4: ["pick", "8"],
  5: ["edition", "1"],
  6: ["config", "D"],
  7: ["rule", "visible"],
  8: ["threshold", "50"],
  9: ["swap"],
  10: ["peak", "800"],
};
const output = { sha256: await digest(), results: [] };
const shotDir = new URL("usability/", out);
await mkdir(shotDir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
  args: ["--no-proxy-server"],
});
output.browser = browser.version();

async function verifyCovers() {
  const covers = [];
  const page = await browser.newPage({ javaScriptEnabled: false, locale: "zh-CN" });
  for (const width of [359, 1260]) {
    await page.setViewportSize({ width, height: 695 });
    for (const id of [0, ...ids]) {
      const url = new URL(filename(id), out);
      await page.goto(url.href);
      assert.equal(await page.locator("main[data-ready]").count(), 0);
      assert.equal(await page.locator(".wb-current[inert]").count(), 1);
      const rect = await page.locator(".wb-current").boundingBox();
      assert(rect.width > width / 2 && rect.y < 220, "First action missing from cover " + id);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      if ([0, 2, 6].includes(id)) {
        assert(await page.locator("img.me-canvas").evaluate((el) => el.naturalWidth > 0));
        await page.screenshot({
          path: fileURLToPath(new URL(`cover-${width}-${id}.png`, shotDir)),
        });
      }
      covers.push({
        id,
        width,
        sha256: createHash("sha256")
          .update(await readFile(url))
          .digest("hex"),
      });
    }
  }
  await page.close();
  return covers;
}

// Sample rendered text on flat fills. Gradients, diagram labels and image
// content need separate visual inspection. Use Canvas to resolve color-mix.
function inspect(width) {
  const problems = [];
  const root = document.documentElement;
  if (root.scrollWidth > width + 1) problems.push("page wider than viewport");
  if (document.querySelector(".wb-library")?.clientWidth) problems.push("catalogue still open");
  function checkPanels() {
    if (document.querySelector(".wb-current")) {
      const surface = document.querySelector(".wb-current").getBoundingClientRect();
      if (surface.top > innerHeight / 2 || surface.width < innerWidth * 0.46)
        problems.push("working area not visible");
      for (const name of [".wb-layers", ".wb-properties"]) {
        const el = document.querySelector(name);
        if (!el.querySelector("input,button,select,textarea"))
          problems.push(name + " has no tools");
        const rect = el.getBoundingClientRect();
        if (width >= 650 && rect.top > innerHeight / 2) problems.push(name + " below fold");
        if (name === ".wb-layers" && width >= 516 && rect.right > surface.left + 1)
          problems.push("object panel is not on the left");
        if (name === ".wb-properties" && width >= 650 && rect.left < surface.right - 1)
          problems.push("properties panel is not on the right");
        if (el.scrollWidth > el.clientWidth + 2)
          problems.push(name + " overflows " + el.scrollWidth + "/" + el.clientWidth);
      }
    }
  }
  checkPanels();
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  function luminance() {
    const channels = Array.from(ctx.getImageData(0, 0, 1, 1).data)
      .slice(0, 3)
      .map((value) => {
        const c = value / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  }
  function paint(value) {
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
  }
  let lowest = Infinity,
    sampleCount = 0;
  for (const el of document.querySelectorAll(
    "h1,.wb-layers h3,.wb-layers label,.wb-layers button,.wb-properties h3,.wb-properties label,.wb-properties button,.wb-entry,.wb-entry small,.wb-brand b,.wb-top b,.wb-top button,.wb-title,.wb-material span,.wb-intro p, .wb-actions button,.wb-readings th,.wb-readings td,.wb-verdict>* , .wb-origin>*,.wb-lock,.wb-tabs button,.wb-segment button,.wb-state,.wb-fact,.wb-footer span,.wb-current .sub,.wb-current .bad,.wb-current .good,.wb-current button.primary,.wb-current button[aria-pressed=true]",
  )) {
    if (!el.clientWidth || !el.innerText?.trim() || el.disabled) continue;
    const chain = [];
    for (let node = el; node; node = node.parentElement) chain.unshift(getComputedStyle(node));
    if (chain.some((s) => s.backgroundImage !== "none" || Number(s.opacity) !== 1)) continue;
    ctx.clearRect(0, 0, 1, 1);
    for (const style of chain) paint(style.backgroundColor);
    const bg = luminance();
    paint(chain.at(-1).color);
    const fg = luminance();
    const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    sampleCount++;
    lowest = Math.min(ratio, lowest);
    if (ratio < 4.5) problems.push(`contrast ${ratio.toFixed(2)} ${el.innerText.slice(0, 25)}`);
  }
  function targets() {
    for (const b of document.querySelectorAll("button,select,input:not([type=checkbox])")) {
      if (!b.clientWidth || b.disabled) continue;
      const r = b.getBoundingClientRect();
      const edge = Math.min(r.width, r.height);
      const name = b.getAttribute("aria-label") || b.innerText || b.labels?.[0]?.innerText;
      if (!name) problems.push("unnamed control " + b.outerHTML.slice(0, 100));
      if (edge < 24) problems.push("target under 24px " + name);
      if (width <= 390 && b.matches("button,select") && r.height < 43.9)
        problems.push(`touch height ${r.height} ${name}`);
      if (b.scrollWidth > b.clientWidth + 2 && !b.matches("input,select"))
        problems.push("clipped label " + name);
    }
  }
  targets();

  return { lowest, sampleCount, problems };
}

async function exercise(page, id, touch, screenshot) {
  const shell = page.locator(".case-shell");
  async function activate(el) {
    if (touch) await el.tap();
    else {
      await el.focus();
      await page.keyboard.press("Enter");
    }
  }
  const readings = shell.getByRole("table", { name: "关键读数" });
  const column = (selector) =>
    readings.locator("tbody tr td:" + selector + "-of-type").allInnerTexts();
  // Verify the original record comparisons independently of the new
  // business flows covered by verify-business.mjs.
  if ((await shell.locator("select[data-case]").inputValue()) !== "0")
    await shell.locator("select[data-case]").selectOption("0");
  const initial = await column("last");
  assert(initial.length >= 3);
  await activate(shell.getByRole("button", { name: "固定对照", exact: true }));
  const [key, val] = actions[id];
  await activate(shell.locator(`button[data-act="${key}"]${val ? `[data-val="${val}"]` : ""}`));
  assert.deepEqual(await column("first"), initial);
  assert.notDeepEqual(await column("last"), initial);
  assert((await readings.locator("[data-changed]").count()) > 0);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (screenshot) await screenshot(id);
  const evidence = shell.getByRole("button", { name: "查依据", exact: true });
  await activate(evidence);
  await page.getByRole("dialog").waitFor();
  if (touch) await shell.locator("dialog button[data-shell=close]").tap();
  else {
    await page.keyboard.press("Escape");
    assert(
      await evidence.evaluate((el) => document.activeElement === el),
      "lost modal return focus",
    );
  }
  if (id === 1) {
    const handoff = shell.locator("[data-shell=handoff]");
    const note = shell.locator("textarea#handoff");
    await activate(handoff);
    assert.match(await note.inputValue(), /包内文件.*1\/2.*2\/2/);
    const edited = (await note.inputValue()) + " 复验备注";
    await note.fill(edited);
    await page.keyboard.press("Escape");
    const reset = shell.locator("[data-shell=reset]");
    await activate(reset);
    await activate(shell.getByRole("button", { name: "保留草稿" }));
    await activate(handoff);
    assert.equal(await note.inputValue(), edited);
    await page.keyboard.press("Escape");
    await activate(reset);
    await activate(shell.getByRole("button", { name: "清空并重置" }));
    await activate(handoff);
    assert.doesNotMatch(await note.inputValue(), /复验备注/);
    await page.keyboard.press("Escape");
  }
  await shell.locator("select[data-case]").selectOption("1");
  if (id === 10) await activate(shell.locator("[data-shell=confirm-reset]"));
  assert.equal(await readings.getByText("固定值", { exact: true }).count(), 0);
  await activate(shell.locator("[data-shell=reset]"));
}
async function checkTheme(page, width, height, touch, theme, errors) {
  let inputMode = null;
  if (width === 375 && theme === "dark") inputMode = "touch";
  if (width === 1280 && theme === "light") inputMode = "keyboard";
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.goto(album.href, { timeout: 60000, waitUntil: "domcontentloaded" });
  await page.locator("main[data-ready=yes]").waitFor();
  const root = page.locator(".case-shell");
  const shot = (id) =>
    page.screenshot({
      path: fileURLToPath(new URL(`${width}-${theme}-${id}.png`, shotDir)),
      fullPage: true,
      animations: "disabled",
    });
  const checks = [];
  for (const id of [0, ...ids]) {
    await openLibrary(root);
    const entry = root.locator(id ? `[data-route=case][data-id="${id}"]` : "[data-route=joint]");
    if (touch) await entry.tap();
    else await entry.click();
    await root.locator(id ? ".wb-current.r" + id : ".wb-review").waitFor();
    const result = await page.evaluate(inspect, width);
    if (result.problems.length) console.error(width, theme, id, result.problems.slice(0, 4));
    checks.push({ id, ...result });
    if (id && inputMode) {
      await exercise(page, id, touch, shot);
    }
  }
  assert.deepEqual(errors, []);
  output.results.push({ width, height, theme, checks, actions: inputMode });
}
try {
  output.covers = await verifyCovers();
  for (const [width, height] of sizes) {
    const touch = width <= 390 || width === 768 || width === 844;
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      locale: "zh-CN",
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) => {
      if (route.request().url().startsWith("file:")) return route.continue();
      errors.push("Network request from offline file");
      return route.abort();
    });
    for (const theme of ["light", "dark"]) {
      await checkTheme(page, width, height, touch, theme, errors);
    }
    await page.close();
    console.log("Checked", width, height);
  }
  assert.equal(await digest(), output.sha256);
  await writeFile(new URL("usability.json", out), JSON.stringify(output, null, 2) + "\n");
  const issues = output.results.flatMap((row) => row.checks.flatMap((c) => c.problems));
  assert.equal(issues.length, 0, `${issues.length} display issues, see usability.json`);
} finally {
  await browser.close();
}
