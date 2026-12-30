import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { bill, sample } from "./bill.mjs";
export const out = new URL("../../../artifacts/workbench-astra/", import.meta.url);
export const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
export const hash = (data) => createHash("sha256").update(data).digest("hex");
export const css = read("base.css") + read("cases.css");
const captureKey = hash(
  css + [0, 1, 2, 3].map((v) => bill(sample(), v)).join("") + read("capture.mjs"),
);
export const chrome = () =>
  chromium.launch({ channel: "chrome", chromiumSandbox: true, args: ["--no-proxy-server"] });
export function snapshots() {
  const data = JSON.parse(read(new URL("shots.json", out)));
  assert.equal(data.key, captureKey, "Recapture the changed receipt in Chrome");
  return data;
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  mkdirSync(out, { recursive: true });
  const browser = await chrome();
  try {
    const data = { key: captureKey, browser: browser.version(), frames: {} };
    for (const width of [390, 1440]) {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
        locale: "zh-CN",
        colorScheme: "light",
        offline: true,
        deviceScaleFactor: 1,
      });
      const client = await page.context().newCDPSession(page);
      data.frames[width] = [];
      for (const round of [0, 1, 2, 3]) {
        await page.setContent(
          `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>${css}</style><main style="max-width:860px;margin:auto;container-type:inline-size">${bill(sample(), round)}</main></html>`,
        );
        await page.evaluate(() => document.fonts.ready);
        const clip = await page.locator("main").boundingBox();
        assert(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
        const { data: frame } = await client.send("Page.captureScreenshot", {
          format: "webp",
          quality: 81,
          captureBeyondViewport: true,
          clip: { ...clip, scale: 1 },
        });
        const bytes = Buffer.from(frame, "base64");
        writeFileSync(new URL(`${width}-r${round}.webp`, out), bytes);
        console.log(width, round, clip.width, clip.height, bytes.length);
        data.frames[width].push("data:image/webp;base64," + frame);
      }
      await page.close();
    }
    writeFileSync(new URL("shots.json", out), JSON.stringify(data));
  } finally {
    await browser.close();
  }
}
