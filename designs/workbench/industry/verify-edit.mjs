// Exercise the editor as a reusable document, including a fresh page load.
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { openLibrary } from "./journey.mjs";

import { out } from "./output.mjs";
const shots = new URL("editing/", out);
await mkdir(shots, { recursive: true });
const hash = async (url) =>
  createHash("sha256")
    .update(await readFile(url))
    .digest("hex");
const album = new URL("index.html", out);
const expected = await hash(album);
const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
  args: ["--no-proxy-server"],
});
const context = await browser.newContext({
  offline: true,
  viewport: { width: 1360, height: 764 },
  locale: "zh-CN",
});
const errors = [];
context.on("weberror", (e) => errors.push(e.error().message));
const scriptTrap = "试算 </script> <b> 原稿 & '稿' ";
const rows = [];
const actions = [
  [6, "place-x", "160"],
  [2, "place-y", "18"],
  [3, "sample-b", "424"],
  [1, "quantity", "28"],
  [4, "budget", "575"],
  [5, "heading", scriptTrap.trim()],
  [7, "units", "5"],
  [8, "level", "0.55"],
  [9, "service", "14"],
  [10, "y", "1450"],
];
const click = (root, tool) => root.locator(`button[data-shell="${tool}"]`).click();
async function check(page, root, id, key, value) {
  if ([1, 5].includes(id)) await root.locator("select[data-case]").selectOption("0");
  const field = root.locator(`input[data-act="${key}"]`);
  const original = await field.inputValue();
  assert.notEqual(original, value);
  const edit = async (v) => {
    await field.fill(v);
    await field.press("Tab");
    assert.equal(await field.inputValue(), v);
  };
  const displayed = (parent) =>
    id === 10
      ? parent.locator(".r10-canvas").innerHTML()
      : parent.locator(".wb-current").textContent();
  const before = await displayed(root);
  await edit(value);
  await click(root, "undo");
  assert.equal(await field.inputValue(), original);
  await click(root, "redo");
  assert.equal(await field.inputValue(), value);
  if (id === 6) {
    await root.locator('[data-act="visible"][data-val="station"]').click();
    await root.locator('[data-act="paint"][data-val="3"]').click();
  }
  await click(root, "save");
  await root.locator("#checkpoint").fill("第一版 <em>1</em>");
  await click(root, "keep");
  assert.equal(await root.locator("#versions em").count(), 0);
  await click(root, "close");
  await edit(original);
  await click(root, "save");
  await click(root, "restore");
  assert.equal(await field.inputValue(), value);
  const result = await displayed(root);
  if ([1, 5, 6, 7, 8, 9, 10].includes(id)) assert.notEqual(result, before);
  await click(root, "save");
  const pending = page.waitForEvent("download");
  await click(root, "fork");
  const download = await pending;
  const path = new URL(`resume-${id}.html`, shots);
  await download.saveAs(fileURLToPath(path));
  await click(root, "close");
  const fresh = await context.newPage();
  try {
    await fresh.goto(path.href);
    const loaded = fresh.locator("main[data-ready=yes] .case-shell");
    await loaded.locator(".wb-current.r" + id).waitFor();
    assert.equal(await loaded.locator(`input[data-act="${key}"]`).inputValue(), value);
    assert.equal(await displayed(loaded), result);
    if (id === 6) {
      assert.equal(
        await loaded.locator("[data-act=visible][data-val=station]").getAttribute("aria-pressed"),
        "false",
      );
      assert.equal(
        await loaded.locator('[data-act=paint][data-val="3"]').getAttribute("aria-pressed"),
        "true",
      );
    }
    if (id === 5) assert.equal(await loaded.locator(".paper h2 b").count(), 0);
    await click(loaded, "export");
    assert((await loaded.locator("#output").inputValue()).length > 30);
    await click(loaded, "close");
    await click(loaded, "save");
    const next = fresh.waitForEvent("download");
    await click(loaded, "fork");
    const again = await readFile(await (await next).path(), "utf8");
    assert.equal(again.match(/id="wb-resume"/g)?.length, 1);
    const size = (await readFile(path)).length;
    assert(Math.abs(Buffer.byteLength(again) - size) < 500);
    rows.push({ id, key, history: true, restored: true, copySha: await hash(path) });
    console.log(id, key, "undo redo save restore reopen");
  } finally {
    await fresh.close();
  }
}
try {
  const page = await context.newPage();
  context.setDefaultTimeout(10000);
  await page.goto(album.href);
  const root = page.locator("main[data-ready=yes] .case-shell");
  for (const [id, key, value] of actions) {
    if (id !== 6) {
      await openLibrary(root);
      await root.locator(`[data-route=case][data-id="${id}"]`).click();
    }
    await root.locator(".wb-current.r" + id).waitFor();
    assert(!(await root.locator(".wb-library").isVisible()));
    await page.screenshot({
      path: fileURLToPath(new URL(`r${id}.png`, shots)),
      animations: "disabled",
    });
    await check(page, root, id, key, value);
  }
  assert.deepEqual(errors, []);
  assert.equal(await hash(album), expected);
  await writeFile(
    new URL("editing.json", out),
    JSON.stringify({ browser: browser.version(), sha256: expected, rows }, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
