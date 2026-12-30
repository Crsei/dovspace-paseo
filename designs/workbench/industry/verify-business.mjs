// Real work from a blank browser profile: run each business flow, save a
// named edit and reopen the exact same bytes with the network disconnected.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { out } from "./output.mjs";
import { ids, filename } from "./catalog.mjs";
import { openLibrary } from "./journey.mjs";
import { offlineAppLimit } from "../offline-app-limit.mjs";

const directory = new URL("business/", out);
const album = process.argv.includes("--album");
const chosen = process.argv
  .slice(2)
  .map(Number)
  .filter((n) => ids.includes(n));
const order = chosen.length ? chosen : ids;
const digest = (data) => createHash("sha256").update(data).digest("hex");
const set = (process.env.WB_WIDTHS || "1366,390").split(",").map(Number);
const prefix = album ? "album" : "single";
const checks = [];
const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
  args: ["--no-proxy-server", "--site-per-process"],
});
await mkdir(directory, { recursive: true });
async function exercise(page, id, width) {
  const root = page.locator("main[data-ready=yes] .case-shell");
  const target = new URL(filename(album ? 0 : id), out);
  const sha256 = digest(await readFile(target));
  const shot = (label) =>
    page.screenshot({
      path: fileURLToPath(new URL(`${prefix}-${width}-${id}-${label}.png`, directory)),
      animations: "disabled",
    });
  const ui = (button) => root.locator(`button[data-shell="${button}"]`).first();
  const action = async (button) => ui(button).click();
  const go = async () => {
    await page.goto(target.href, { waitUntil: "domcontentloaded", timeout: 65000 });
    await root.waitFor();
  };
  const facts = () => root.locator(".wb-readings tbody").innerText();
  const fits = async () =>
    assert(
      await root.evaluate((el) => el.ownerDocument.documentElement.scrollWidth <= innerWidth + 1),
      "overflow " + id,
    );
  try {
    if (!album || id === order[0]) await go();
    if (album) {
      await openLibrary(root);
      await root.locator(`button[data-route=case][data-id="${id}"]`).click();
    }
    await root.locator(".wb-current.r" + id).waitFor();
    await fits();
    await shot("before");
    const { checkBusiness } = await import("./r" + id + ".test.mjs");
    const details = await checkBusiness(root);
    await root.locator("dialog[open]").waitFor({ state: "hidden" });
    await fits();
    await shot("result");
    const summary = await facts();
    const marker = "R" + id + " 保存与回读";
    await action("handoff");
    const editor = root.locator("#handoff");
    await editor.fill((await editor.inputValue()) + "\n" + marker);
    await action("close");
    await action("save");
    await root.locator("#checkpoint").fill("R" + id + " 节点");
    await action("keep");
    await root
      .locator("#versions")
      .getByText("R" + id + " 节点", { exact: false })
      .waitFor();
    await action("close");
    await action("export");
    assert((await root.locator("#output").count()) || (await root.locator(".wb-binary").count()));
    const [download] = await Promise.all([page.waitForEvent("download"), action("download")]);
    const data = await readFile(await download.path());
    assert(data.length > 0 && data.length <= offlineAppLimit);
    await action("close");
    await page.reload({ waitUntil: "domcontentloaded" });
    await root.locator(".wb-current.r" + id).waitFor();
    assert.equal(await facts(), summary);
    await action("save");
    assert.match(await root.locator("#versions").innerText(), new RegExp("R" + id + " 节点"));
    await action("close");
    await action("handoff");
    assert((await editor.inputValue()).includes(marker));
    await action("close");
    assert.equal(sha256, digest(await readFile(target)));
    checks.push({
      id,
      width,
      sha256,
      exported: download.suggestedFilename(),
      bytes: data.length,
      digest: digest(data),
      restored: true,
      details,
    });
    console.log("BUSINESS_OK", prefix, id, width, data.length, sha256.slice(0, 10));
  } catch (error) {
    await shot("error").catch(() => {});
    console.log(
      "Case",
      id,
      width,
      "verdict",
      await root
        .locator("#verdict")
        .innerText({ timeout: 1000 })
        .catch(() => "-"),
    );
    throw error;
  }
}
try {
  for (const width of set) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 900 },
      offline: true,
      locale: "zh-CN",
      reducedMotion: "reduce",
      colorScheme: width >= 1000 ? "light" : "dark",
      hasTouch: width <= 390,
    });
    page.setDefaultTimeout(35000);
    const errors = [];
    page.on("pageerror", (e) => {
      console.error(e.stack?.slice(0, 200));
      errors.push(e.message);
    });
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push("external request");
    });
    for (const n of order) await exercise(page, n, width);
    if (album) {
      const root = page.locator("main[data-ready=yes] .case-shell");
      for (const id of order.toReversed()) {
        await openLibrary(root);
        await root.locator(`button[data-route=case][data-id="${id}"]`).click();
        await root.locator("button[data-shell=save]").click();
        assert((await root.locator("#versions").innerText()).includes("R" + id + " 节点"));
        await root.locator("button[data-shell=close]").click();
      }
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  const name = [prefix, set.join("-"), chosen.join("-") || "all"].join("-");
  await writeFile(
    new URL(name + ".json", directory),
    JSON.stringify({ browser: browser.version(), checks }, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
