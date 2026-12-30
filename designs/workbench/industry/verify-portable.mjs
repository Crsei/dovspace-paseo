import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { openLibrary } from "./journey.mjs";

import { out } from "./output.mjs";
const path = new URL("index-blender.html", out);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const models = JSON.parse(await readFile(new URL("blender/manifest.json", out)));
const sha256 = digest(await readFile(path));
const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
  args: ["--no-proxy-server"],
});
const results = [];
try {
  for (const width of [1260, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 590 : 695 },
      hasTouch: width === 320,
      locale: "zh-CN",
      colorScheme: width === 320 ? "dark" : "light",
      offline: true,
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) errors.push("Unexpected network request");
    });
    page.setDefaultTimeout(14000);
    await page.goto(path.href, { waitUntil: "domcontentloaded" });
    const root = page.locator("main[data-ready=yes]");
    await root.waitFor();
    const dialog = root.locator("dialog[open]");
    const activate = (target) => (width === 320 ? target.tap() : target.click());
    const openExport = () => activate(root.locator("[data-shell=export]"));
    const close = () => activate(dialog.locator("[data-shell=close]"));
    const choose = async (id) => {
      await openLibrary(root);
      await activate(root.locator(`[data-route=case][data-id="${id}"]`));
      await root.locator(".wb-current.r" + id).waitFor();
    };
    const save = async (button, name, expected) => {
      const promise = page.waitForEvent("download");
      await activate(button);
      const download = await promise;
      assert.equal(download.suggestedFilename(), name);
      assert.equal(digest(await readFile(await download.path())), expected);
      return name;
    };
    const saved = [];
    for (const id of [6, 2]) {
      if (id === 2) await choose(id);
      // Move off the presets. Downloading an example must preserve the
      // custom gripper width and time sample in the independent .py file.
      if (id === 6) await activate(root.locator('button[data-act="prev"]'));
      else await root.locator('input[data-act="width"]').fill("4370");
      await openExport();
      assert.equal(await dialog.locator("[data-project]").count(), 2);
      assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      assert.equal(await dialog.locator("details[open]").count(), 0);
      await page.screenshot({
        path: fileURLToPath(new URL(`album/${width}-portable-r${id}.png`, out)),
      });
      for (const preset of models.filter((m) => m.id === id)) {
        saved.push(
          await save(dialog.locator(`[data-project="${preset.name}"]`), preset.name, preset.sha256),
        );
      }
      const text = await dialog.locator("#output").inputValue();
      assert.match(text, id === 6 ? /scene\.frame_set\(136\)/ : /工件 43\.7 mm/);
      const download = dialog.locator("[data-shell=download]");
      saved.push(await save(download, await download.getAttribute("data-filename"), digest(text)));
      await activate(dialog.locator("[data-shell=copy]"));
      assert(await dialog.locator("#output").isVisible());
      assert(
        await dialog
          .locator("#output")
          .evaluate((el) => !el.selectionStart && el.selectionEnd === el.value.length),
      );
      await close();
      await root.locator("select[data-case]").selectOption(id === 6 ? "3" : "2");
      const discard = dialog.locator("[data-shell=confirm-reset]");
      if (await discard.isVisible()) await activate(discard);
      assert.equal(await root.locator("select[data-case]").inputValue(), id === 6 ? "3" : "2");
      await openExport();
      assert.equal(await dialog.locator("[data-project], #output").count(), 0);
      await close();
    }
    await choose(3);
    await openExport();
    assert.equal(await dialog.locator("[data-project]").count(), 0);
    assert.match(await dialog.locator("#output").inputValue(), /^ms,TP3_mV,M1,L1,J1/);
    assert.deepEqual(errors, []);
    assert.equal(saved.length, 6);
    results.push({ width, saved, checked: true });
    await page.close();
  }
  assert.equal(digest(await readFile(path)), sha256);
  await writeFile(
    new URL("portable.json", out),
    JSON.stringify({ sha256, browser: browser.version(), results }, null, 2) + "\n",
  );
  console.log("Offline projects and custom scripts verified", results.length, sha256);
} finally {
  await browser.close();
}
