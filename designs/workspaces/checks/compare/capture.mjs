import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.env.WS_COMPARE || "verify-output/compare";
const pages = JSON.parse(await readFile(new URL("../../src/routes.json", import.meta.url), "utf8"));
const desktop = process.argv.includes("--desktop");
const names = process.argv.slice(2).filter((s) => !s.startsWith("--"));
const queue = pages.filter((p) => !names.length || names.includes(p.slug));
const out = join(root, desktop ? "desktop" : "mobile");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.WS_CHROME ||
    (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined),
  args: ["--enable-unsafe-swiftshader", "--mute-audio"],
  ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
});
async function worker() {
  const context = await browser.newContext({
    viewport: desktop ? { width: 1440, height: 940 } : { width: 390, height: 844 },
    colorScheme: desktop ? "light" : "dark",
    hasTouch: !desktop,
    permissions: [],
  });
  await context.route(/\.(?:mp3|wav|m4a|ogg|aac|flac)(?:\?|$)/i, (route) => route.abort());
  while (queue.length) {
    const p = await context.newPage();
    const { slug } = queue.shift();
    const info = { slug, at: new Date().toISOString() };
    try {
      const r = await p.goto("https://shadcnblocks-admin.vercel.app/workspaces/" + slug, {
        waitUntil: "domcontentloaded",
        timeout: 45000,
      });
      info.http = r.status();
      if (!r.ok()) throw Error("HTTP " + r.status());
      await p.waitForFunction(() => document.querySelectorAll("main button").length >= 8, null, {
        timeout: 40000,
      });
      await p
        .waitForFunction(
          () =>
            !document.querySelector('#ai-workspace-content [inert][data-ready="false"]') &&
            !document.body.innerText.includes("Loading media…"),
          null,
          { timeout: 18000 },
        )
        .catch(() => {});
      if (slug === "agreement-preparation")
        await p
          .waitForFunction(() => !document.querySelector("[data-agreement-busy=true]"), null, {
            timeout: 45000,
          })
          .catch(() => {});
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(desktop ? 6200 : 6800);
      await p.waitForFunction(
        () =>
          document.querySelectorAll("main button").length >= 8 &&
          !document.querySelector('#ai-workspace-content [inert][data-ready="false"]'),
        null,
        { timeout: 36000 },
      );
      await p.waitForTimeout(slug === "agreement-preparation" ? 5200 : 2300);
      info.metrics = await p.evaluate(() => ({
        width: document.body.scrollWidth,
        controls: document.querySelectorAll("main button").length,
        dark: document.documentElement.classList.contains("dark"),
        pending: !!document.querySelector('#ai-workspace-content [inert][data-ready="false"]'),
      }));
      await p.screenshot({ path: join(out, slug + ".png"), timeout: 15000 });
      console.log(slug, info.metrics);
    } catch (e) {
      info.error = e.message.slice(0, 120);
      console.log(slug, info.error);
    }
    await writeFile(join(out, slug + ".json"), JSON.stringify(info));
    await p.close();
  }
  await context.close();
}
try {
  await Promise.all(Array.from({ length: Number(process.env.JOBS || 2) }, worker));
} finally {
  await browser.close();
}
