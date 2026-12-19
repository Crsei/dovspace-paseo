import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import serializeViewport from "./serialize.cjs";

const [cdpEndpoint, name, ...extra] = process.argv.slice(2);
if (!cdpEndpoint || !name || !/^[a-z][a-z0-9-]*$/.test(name) || extra.length) {
  throw new Error("Usage: node capture/snapshot.mjs <CDP endpoint> <scene-name>");
}
const output = fileURLToPath(new URL("../../../.dev/better-paseo-task-captures/", import.meta.url));
const browser = await chromium.connectOverCDP(cdpEndpoint);
try {
  const tabs = browser
    .contexts()
    .flatMap((context) => context.pages())
    .filter((page) => {
      const url = new URL(page.url());
      return (
        ["localhost", "127.0.0.1"].includes(url.hostname) &&
        url.pathname.endsWith("/plugin/better-paseo/surface/tasks")
      );
    });
  if (tabs.length !== 1)
    throw new Error("Open exactly one local Better Paseo Tasks tab in the CDP browser");
  const [page] = tabs;
  await page.locator('[data-testid="task-card-title"]').first().waitFor({ state: "visible" });
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const { html, diagnostics } = await page.evaluate(serializeViewport);
  await mkdir(output, { recursive: true });
  await writeFile(join(output, `${name}.html`), html);
  await page.screenshot({ path: join(output, `${name}.png`), scale: "css" });
  console.log(JSON.stringify({ output, ...diagnostics }, null, 2));
} finally {
  await browser.close();
}
