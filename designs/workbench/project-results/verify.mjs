import assert from "node:assert/strict";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { catalog, filename } from "./catalog.mjs";
import { exercise } from "./exercise.mjs";
const out = new URL("../../../artifacts/workbench-project-results/", import.meta.url);
const dir = new URL("screens/", out);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
  args: ["--no-proxy-server"],
});
const proof = {
  browser: browser.version(),
  build: JSON.parse(readFileSync(new URL("build.json", out))),
  tests: [],
};
try {
  for (const width of [920, 326, 640]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 920 ? 825 : 620 },
      colorScheme: width === 640 ? "dark" : "light",
      hasTouch: width === 326,
      locale: "zh-CN",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (req) => {
      if (!req.url().startsWith("file:")) errors.push("non-local request");
    });
    page.setDefaultTimeout(7500);
    for (const { id } of catalog) {
      const shot = async (state) =>
        page.screenshot({
          path: new URL(id + "-" + width + "-" + state + ".png", dir).pathname,
          fullPage: true,
        });
      await page.goto(new URL(filename(id), out).href);
      await shot("start");
      const result = await exercise(id, page, () => shot("action"), width === 920);
      assert.deepEqual(errors, []);
      console.log(id, width, "verified");
      proof.tests.push(result);
    }
    await page.close();
  }
  writeFileSync(new URL("standalone.json", out), JSON.stringify(proof, null, 2) + "\n");
} finally {
  await browser.close();
}
