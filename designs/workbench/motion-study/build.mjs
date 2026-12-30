import { offlineAppLimit } from "../offline-app-limit.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { build, transform } from "esbuild";
import { chromium } from "playwright";
import sharp from "sharp";
import { studio } from "./studio.mjs";
const root = new URL(".", import.meta.url);
const out = new URL("../../../artifacts/workbench-motion/", root);
await mkdir(out, { recursive: true });
const text = (name) => readFile(new URL(name, root), "utf8");
const style = await transform((await text("sheet.css")) + "\n" + (await text("studio.css")), {
  loader: "css",
  minify: true,
});
const app = await build({
  entryPoints: [fileURLToPath(new URL("app.mjs", root))],
  bundle: true,
  minify: true,
  legalComments: "none",
  charset: "utf8",
  target: "es2022",
  write: false,
});
const source = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; object-src 'none'"><title>O56 · 机器人控制板</title><style>${style.code}</style></head><body>${studio()}<script>${app.outputFiles[0].text}</script></body></html>`;

// Produce a no-script thumbnail with the same renderer as the live document.
async function preview() {
  const browser = await chromium.launch({
    channel: "chrome",
    chromiumSandbox: true,
    args: ["--no-proxy-server"],
  });
  try {
    const page = await browser.newPage({
      offline: true,
      reducedMotion: "reduce",
      viewport: { width: 1340, height: 852 },
      deviceScaleFactor: 1.25,
    });
    await page.setContent(source);
    await page.locator("[data-ready=yes]").waitFor({ timeout: 15000 });
    await page.locator("#time").fill("1.26");
    await page.locator("#time").blur();
    const bitmap = await page.screenshot();
    const encoded = await sharp(bitmap).resize({ width: 1340 }).webp({ quality: 88 }).toBuffer();
    return `<div id="preview"><img alt="机器人控制板 · 图层、三维视口与位置参数" src="data:image/webp;base64,${encoded.toString("base64")}"><p>静态预览 · 确认来源后选择「信任并运行此文件」</p></div>`;
  } finally {
    await browser.close();
  }
}
const html = source.replace("</main>", "</main>" + (await preview()));
if (Buffer.byteLength(html) > offlineAppLimit) throw Error("Exceeded Workbench limit");
const entry = {
  name: "index.html",
  bytes: Buffer.byteLength(html),
  sha256: createHash("sha256").update(html).digest("hex"),
};
await writeFile(new URL(entry.name, out), html);
await writeFile(new URL("manifest.json", out), JSON.stringify(entry, null, 2) + "\n");
console.log(entry);
