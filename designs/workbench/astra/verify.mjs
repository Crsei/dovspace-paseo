import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { out, read, chrome, hash } from "./capture.mjs";
import { exercise } from "./exercise.mjs";
import { name } from "./publication.mjs";

const url = new URL(name, out);
const b = await chrome();
const proof = { browser: b.version(), sha256: hash(read(url)), results: [] };
try {
  for (const width of [1440, 390, 320, 900]) {
    const touch = width < 400;
    const colorScheme = width === 320 || width === 900 ? "dark" : "light";
    const page = await b.newPage({
      viewport: { width, height: touch ? 844 : 900 },
      locale: "zh-CN",
      hasTouch: touch,
      offline: true,
      colorScheme,
      reducedMotion: touch ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    page.on("request", (req) => {
      if (!["file:", "data:"].includes(new URL(req.url()).protocol)) errors.push("network");
    });
    const shot = async (label) => {
      await page.mouse.move(0, 0);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: new URL(`${width}-${label}.png`, out).pathname,
        fullPage: true,
        animations: "disabled",
      });
    };
    try {
      await page.goto(url.href);
      const saved = await exercise(page, shot, touch);
      await page.reload();
      await page.locator('[data-act="history"]').click();
      assert.equal(await page.locator(".log article").count(), 8);
      await page.locator('[data-act="transfer"]').click();
      await page.locator("#portable").fill(saved);
      await page.locator('[data-act="restore"]').click();
      assert.equal(await page.locator(".log article").count(), 2);
      assert.deepEqual(errors, []);
      proof.results.push({ width, colorScheme, touch, reviewRestore: 2, offline: true });
      console.log("Passed", width);
    } catch (e) {
      await shot("failed");
      throw e;
    } finally {
      await page.close();
    }
  }
  writeFileSync(new URL("browser.json", out), JSON.stringify(proof, null, 2) + "\n");
} finally {
  await b.close();
}
