import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
import { ids, filename } from "./catalog.mjs";
import { journey, openLibrary } from "./journey.mjs";
import { out } from "./output.mjs";
const path = new URL(filename(0), out);
const digest = async () =>
  createHash("sha256")
    .update(await readFile(path))
    .digest("hex");
const sha256 = await digest();
const shots = new URL("album/", out);
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
  args: ["--no-proxy-server"],
});
async function searchAndReturn(page, root) {
  const search = root.getByRole("searchbox", { name: "搜索案例" });
  await page.keyboard.press("/");
  assert(await search.evaluate((el) => el === document.activeElement));
  await search.fill("没有这项工作");
  assert.equal(await root.locator("[data-route=case]").count(), 0);
  await root.getByRole("button", { name: "清空搜索" }).click();
  assert.equal(await root.locator("[data-route=case]").count(), ids.length);
  await search.fill("R1");
  assert.equal(await root.locator("[data-route=case]").count(), 1);
  await search.fill("机器人");
  const entry = root.locator('[data-route=case][data-id="6"]');
  assert.equal(await root.locator("[data-route=case]").count(), 1);
  await search.press("Enter");
  await root.locator(".wb-current.r6").waitFor();
  if (await root.locator(".wb-library").isVisible()) {
    await root.locator("[data-shell=menu]").click();
    assert(!(await root.locator(".wb-library").isVisible()));
  }
  await openLibrary(root);
  assert.equal(await search.inputValue(), "机器人");
  assert(await entry.evaluate((el) => el === document.activeElement));
  await search.press("Escape");
  assert.equal(await root.locator("[data-route=case]").count(), ids.length);
  await search.fill("Blender");
  assert.deepEqual(
    await root.locator("[data-route=case]").evaluateAll((els) => els.map((el) => el.dataset.id)),
    ["2", "6"],
  );
  await search.press("Escape");
}
async function checkPanels(page, root) {
  const menu = root.locator("[data-shell=menu]");
  const panel = root.locator("[data-shell=panel]");
  const canvas = root.locator("canvas.me-canvas");
  const visibleWidth = async () => (await canvas.boundingBox()).width;
  if (await panel.isVisible()) {
    const before = await visibleWidth();
    await panel.click();
    assert.equal(await panel.getAttribute("aria-expanded"), "false");
    assert((await visibleWidth()) > before);
    await panel.click();
    assert.equal(await visibleWidth(), before);
  } else if (!(await root.locator(".wb-library").isVisible())) {
    await menu.click();
    assert.equal(await root.locator(".wb-desk").getAttribute("inert"), "");
    await page.keyboard.press("Escape");
    assert(await menu.evaluate((el) => el === document.activeElement));
  }
  await root.locator("[data-shell=sun]").click();
  const theme = await page.locator("html").getAttribute("data-theme");
  await root.locator("[data-shell=sun]").click();
  assert.notEqual(await page.locator("html").getAttribute("data-theme"), theme);
}
async function exerciseCase(page, root, id, width, fit) {
  await root.locator(`button[data-route="case"][data-id="${id}"]`).click();
  await root.locator(`.wb-current.r${id}`).waitFor();
  await root.locator('button[data-shell="reset"]').click();
  await fit(`R${id}`);
  if (width === 650 || width === 320) {
    if ((await root.locator("select[data-case]").inputValue()) !== "0")
      await root.locator("select[data-case]").selectOption("0");
    const { check } = await import(`./r${id}.test.mjs`);
    await check(root);
    if (await root.locator("dialog[open]").count()) await page.keyboard.press("Escape");
    await fit(`R${id} material`);
  } else {
    await root.locator("select[data-case]").selectOption("1");
  }
  assert((await root.locator("#verdict").innerText()).length > 5);
  await openLibrary(root);
}
const results = [];
try {
  for (const width of [650, 320, 390, 1152]) {
    const page = await browser.newPage({
      viewport: { width, height: width <= 390 ? 630 : 820 },
      locale: "zh-CN",
      hasTouch: width <= 390,
      colorScheme: width === 1152 ? "dark" : "light",
    });
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    page.setDefaultTimeout(20000);
    const snap = (key) =>
      page.screenshot({
        path: fileURLToPath(new URL(`${width}-${key}.png`, shots)),
        fullPage: true,
        animations: "disabled",
      });
    await page.route("**/*", (route) => {
      if (route.request().url().startsWith("file:")) return route.continue();
      errors.push("Unexpected network access");
      return route.abort();
    });
    try {
      await page.goto(path.href, { timeout: 60000, waitUntil: "domcontentloaded" });
      await page.locator("main[data-ready=yes]").waitFor();
      const root = page.locator(".case-shell");
      await root.locator(".wb-current.r6 .me-canvas").waitFor();
      assert.equal(await root.locator(".wb-entry[aria-current=page]").getAttribute("data-id"), "6");
      await snap("home");
      await checkPanels(page, root);
      await searchAndReturn(page, root);
      await root.locator('button[data-route="case"][data-id="2"]').click();
      await root.locator("select[data-case]").selectOption("1");
      await openLibrary(root);
      const fit = async (key) =>
        assert(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          key + " horizontal overflow",
        );
      await fit("home");
      await journey(root, snap);
      await fit("review");
      await openLibrary(root);
      await root.locator('button[data-route="case"][data-id="2"]').click();
      assert.equal(await root.locator("select[data-case]").inputValue(), "1");
      await openLibrary(root);
      const tested = [];
      for (const id of ids) {
        await exerciseCase(page, root, id, width, fit);
        tested.push(id);
      }
      await root.locator('[data-route="action"]').click();
      assert.equal(await root.locator(".wb-cards .wb-group").count(), 4);
      await snap("actions");
      assert.equal(await root.locator("[data-route=case]").count(), 10);
      await root.locator('[data-route=case][data-id="1"]').click();
      assert.notEqual(await root.locator("[data-case]").inputValue(), "0");
      await root.locator('[data-shell="reset"]').click();
      assert.equal(await root.locator("[data-case]").inputValue(), "3");
      assert.deepEqual(errors, []);
      assert.equal(sha256, await digest());
      console.log("Verified collection", width, tested.length);
      results.push({ width, tested, station: true, actionGroups: 4, retained: true });
    } catch (e) {
      await snap("failure").catch(() => {});
      throw e;
    } finally {
      await page.close();
    }
  }
  await writeFile(
    new URL("album.json", out),
    JSON.stringify({ sha256, browser: browser.version(), results }, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
