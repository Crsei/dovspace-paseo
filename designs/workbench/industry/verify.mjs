import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { chromium } from "playwright";
import { ids, filename } from "./catalog.mjs";

import { out } from "./output.mjs";
const selected = process.argv.slice(2).map(Number);
const all = selected.length ? selected : ids;
const shots = new URL("checks/", out);
await mkdir(shots, { recursive: true });
const exported = new URL("exports/", out);
await mkdir(exported, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
  args: ["--no-proxy-server"],
});
async function dismissDialog(page, root) {
  if (await root.locator("dialog[open]").count()) await page.keyboard.press("Escape");
}
async function resetCase(root) {
  await root.locator('button[data-shell="reset"]').click();
  const prompt = root.locator("dialog[open] [data-shell=confirm-reset]");
  if (await prompt.count()) await prompt.click();
}
async function verifyExport(page, root, id, width) {
  const { default: model } = await import(`./r${id}.mjs`);
  const file = model.export(model.init(0));
  if ((await root.locator("select[data-case]").inputValue()) !== "0")
    await root.locator("select[data-case]").selectOption("0");
  await root.locator("button[data-shell=export]").click();
  assert(file.name && file.text && file.help);
  assert.equal(
    await root.locator("textarea#output").inputValue(),
    file.text.replaceAll("\r\n", "\n"),
  );
  const pending = page.waitForEvent("download");
  await root.locator("button[data-shell=download]").click();
  const download = await pending;
  assert.equal(download.suggestedFilename(), file.name);
  const contents = await readFile(await download.path());
  assert.equal(contents.toString(), file.text);
  if (width === 666) await writeFile(new URL(file.name, exported), contents);
  await dismissDialog(page, root);
  return { file, contents };
}
const results = [];
try {
  for (const width of [666, 320, 1152]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 590 : 832 },
      locale: "zh-CN",
      hasTouch: width === 320,
      colorScheme: width === 1152 ? "dark" : "light",
    });
    page.setDefaultTimeout(20000);
    const errors = [];
    await page.route("**/*", (route) => {
      if (/^(file:|blob:|data:)/.test(route.request().url())) return route.continue();
      errors.push("External request: " + route.request().url().slice(0, 72));
      return route.abort();
    });
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    const root = page.locator(".case-shell");
    for (const id of all) {
      const path = new URL(filename(id), out);
      const key = `r${id}-${width}`;
      const shot = (step) =>
        page.screenshot({
          path: fileURLToPath(new URL(`${key}-${step}.png`, shots)),
          fullPage: true,
          animations: "disabled",
        });
      const hash = async () =>
        createHash("sha256")
          .update(await readFile(path))
          .digest("hex");
      const sha256 = await hash();
      try {
        await page.goto(path.href, { timeout: 60000, waitUntil: "domcontentloaded" });
        await page.locator("main[data-ready=yes]").waitFor();
        const fits = async () =>
          assert(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            key + " overflow",
          );
        await fits();
        await shot("open");
        const { file, contents } = await verifyExport(page, root, id, width);
        const { check } = await import(`./r${id}.test.mjs`);
        await check(root);
        await dismissDialog(page, root);
        await fits();
        await resetCase(root);
        await root.locator('button[data-shell="evidence"]').first().click();
        await root.locator("dialog[open]").waitFor();
        assert((await root.locator("dialog").innerText()).length > 20);
        await page.keyboard.press("Escape");
        await root.locator('button[data-shell="handoff"]').first().click();
        const draft = root.locator("textarea#handoff");
        const init = await draft.inputValue();
        assert(init.length > 20);
        await draft.fill(init + " 复核位置");
        await page.keyboard.press("Escape");
        await root.locator('button[data-shell="handoff"]').first().click();
        assert.equal(await draft.inputValue(), init + " 复核位置");
        await root.locator('[data-shell="regenerate"]').click();
        assert.equal(await draft.inputValue(), init);
        await page.keyboard.press("Escape");
        await root.locator('button[data-shell="use"]').click();
        assert((await root.locator("textarea#brief").inputValue()).length > 60);
        await page.keyboard.press("Escape");
        assert.deepEqual(errors, []);
        assert.equal(sha256, await hash());
        results.push({
          id,
          width,
          sha256,
          actions: true,
          drawers: true,
          export: file.name,
          exportHash: createHash("sha256").update(contents).digest("hex"),
        });
        console.log("OK", key);
      } catch (error) {
        await shot("fail").catch(() => {});
        console.error(key, (await page.locator("body").innerText()).slice(0, 700), errors);
        throw error;
      }
    }
    await page.close();
  }
  const name = selected.length ? `partial-${all.join("-")}.json` : "standalone.json";
  await writeFile(
    new URL(name, out),
    JSON.stringify({ browser: browser.version(), results }, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
