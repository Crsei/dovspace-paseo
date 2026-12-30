import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { preview } from "vite";
import sharp from "sharp";
import { exercise } from "./checks/interactions.mjs";
import { checkDocuments } from "./checks/documents.mjs";

const routes = JSON.parse(await readFile(new URL("./src/routes.json", import.meta.url), "utf8"));
const args = process.argv.slice(2);
const named = args.filter((s) => !s.startsWith("--"));
const generate = args.includes("--previews");
const actions = args.includes("--actions");
const skipMobile = args.includes("--desktop");
const out = process.env.WS_REPORT || (actions ? "verify-output/actions" : "verify-output");
const slugs = routes.map((r) => r.slug);
assert.equal(new Set(slugs).size, 60);
for (const slug of named) assert(slugs.includes(slug), "Unknown route " + slug);
const active = named.length ? named : slugs;
const server = process.env.WS_URL
  ? null
  : await preview({
      build: { outDir: process.env.WS_DIST || "dist" },
      preview: { port: 0, host: "127.0.0.1" },
    });
const base = process.env.WS_URL || "http://127.0.0.1:" + server.httpServer.address().port;
const chrome = process.env.WS_CHROME;
const executable =
  chrome || (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const browser = await chromium.launch({
  executablePath: executable,
  args: ["--enable-unsafe-swiftshader"],
});
const report = [];
const errors = [];
let libraryPassed = null;
const sizes = { desktop: { width: 1440, height: 940 }, mobile: { width: 390, height: 844 } };
async function pageFor(mode) {
  const page = await browser.newPage({
    viewport: sizes[mode],
    reducedMotion: "reduce",
    hasTouch: mode === "mobile",
    colorScheme: mode === "mobile" ? "dark" : "light",
  });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => errors.push([page.url(), mode, error.message]));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push([page.url(), mode, message.text().slice(0, 230)]);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push([page.url(), mode, r.status(), r.url()]);
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (!["http:", "https:"].includes(url.protocol)) return route.continue();
    if (url.origin === base) {
      if (!server) return route.continue();
      return route.fetch().then((response) => route.fulfill({ response }));
    }
    errors.push([page.url(), mode, "external network", url.hostname]);
    return route.abort();
  });
  return page;
}
async function open(page, slug) {
  const path = "/workspaces" + (slug ? "/" + slug : "");
  await page.goto(base + path, { waitUntil: "domcontentloaded" });
  await page.locator("main .ws-header").waitFor({ state: "visible" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(
    () => document.querySelector("main")?.querySelectorAll("button").length >= 4,
  );
}
async function capture(page, slug, mode) {
  const started = Date.now();
  await open(page, slug);
  const main = page.locator("main");
  await page.waitForTimeout(slugs.indexOf(slug) >= 55 ? 850 : 160);
  const metrics = await main.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const nodes = Array.from(
      el.querySelectorAll("button, input, select, textarea, [contenteditable=true]"),
    );
    const visible = nodes.filter((n) => {
      const rect = n.getBoundingClientRect();
      return (
        rect.width > 1 &&
        rect.height > 1 &&
        rect.x < innerWidth &&
        rect.y < innerHeight &&
        rect.right > box.left &&
        rect.bottom > 0
      );
    });
    return {
      width: el.clientWidth,
      height: el.clientHeight,
      overflow: el.scrollWidth - el.clientWidth,
      actions: nodes.length,
      visible: visible.length,
      body: el.innerText.length,
      broken: [...el.querySelectorAll("img")].filter(
        (img) => img.complete && img.currentSrc && !img.naturalWidth,
      ).length,
      theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
    };
  });
  assert.equal(metrics.width, mode === "desktop" ? 1184 : 390);
  assert.equal(metrics.theme, mode === "desktop" ? "light" : "dark");
  assert.equal(metrics.broken, 0, "Broken images");
  assert.equal(metrics.overflow, 0, "Page overflow");
  assert(metrics.visible > 3 && metrics.body > 12, "Missing content or actions");
  await page.screenshot({ path: join(out, mode, slug + ".png"), timeout: 18000 });
  if (generate && mode === "desktop") {
    const view = await main.screenshot({ timeout: 18000 });
    await sharp(view)
      .resize({ width: 620, height: 377, fit: "cover", position: "top" })
      .webp({ quality: 86 })
      .toFile(join("public/previews", slug + ".webp"));
  }
  report.push({ slug, mode, ...metrics, ms: Date.now() - started });
}
async function smoke(mode) {
  await mkdir(join(out, mode), { recursive: true });
  const page = await pageFor(mode);
  try {
    for (const slug of active) {
      try {
        await capture(page, slug, mode);
      } catch (e) {
        console.log(slug, mode, e.message.slice(0, 135));
        errors.push([slug, mode, e.message.slice(0, 280)]);
      }
    }
  } finally {
    await page.close();
  }
}
async function navigation() {
  const p = await pageFor("desktop");
  try {
    await open(p, "");
    assert.equal(await p.locator(".site-card").count(), 60);
    await p
      .locator(".site-shot img")
      .first()
      .evaluate((img) => img.decode());
    await p.screenshot({ path: join(out, "library.png") });

    await p.getByRole("searchbox").fill("文档控制");
    assert.equal(await p.locator(".site-card").count(), 1);
    await p.getByRole("button", { name: "Star Document control" }).click();
    await p.getByRole("searchbox").fill("");
    await p.getByRole("button", { name: "Favorites", exact: true }).click();
    assert.equal(await p.locator(".site-card").count(), 1);
    await p.getByRole("button", { name: "List view", exact: true }).click();
    await p.locator(".site-card a").click();
    await p.locator(".dc-register").waitFor();
    await p.keyboard.press("Control+k");
    await p.getByRole("combobox", { name: "Find workspace" }).fill("文档编辑器");
    await p.keyboard.press("Enter");
    await p.waitForURL("**/workspaces/document-editor");
    await p.locator("main .ws-header").waitFor();
    await p.getByRole("button", { name: "Toggle theme" }).click();
    await p.getByRole("menuitemcheckbox", { name: "Dark" }).click();
    await p.waitForSelector("html.dark");
    await p.reload();
    await p.waitForSelector("html.dark .ws-header");
    await p.keyboard.press("Control+b");
    await p.locator("aside.site-nav").waitFor({ state: "hidden" });
    await p.goBack();
    await p.waitForURL("**/workspaces/document-control");
    await p.locator(".dc-register").waitFor();
    await p.setViewportSize(sizes.mobile);
    await p.getByRole("button", { name: "Toggle Sidebar" }).first().click();
    await p.getByRole("dialog").getByRole("link", { name: "All workspaces" }).click();
    await p.waitForURL("**/workspaces");
    await p.locator(".site-card").first().waitFor();
    await p.screenshot({ path: join(out, "library-mobile.png") });

    console.log(
      "Library: Chinese search, stars, list, keyboard command, theme, back, mobile drawer",
    );
  } finally {
    await p.close();
  }
}
async function runCase(name, check) {
  const p = await pageFor("desktop");
  try {
    await check(p, base);
    if (actions && name === "documents") {
      report.push(
        { slug: "knowledge-pages-2", action: "create and persist board record" },
        { slug: "document-control", action: "filter, preview, upload, undo and inspect baseline" },
        { slug: "pdf-editor", action: "import PDF, add annotation and reopen" },
      );
    }
  } catch (e) {
    errors.push([name, "interaction", e.message.slice(0, 380)]);
    await p.screenshot({ path: join(out, name + "-failure.png") });
  } finally {
    await p.close();
  }
}
try {
  await mkdir(out, { recursive: true });
  if (actions) {
    const p = await pageFor("desktop");
    try {
      for (const slug of active) {
        try {
          await open(p, slug);
          const action = await exercise(p, slug);
          if (action) report.push({ slug, action });
          if (!action && !["pdf-editor", "document-control", "knowledge-pages-2"].includes(slug))
            throw Error("Missing interaction check");
          console.log(slug, action || "see dedicated checks");
        } catch (e) {
          errors.push([slug, "interaction", e.message.slice(0, 340)]);
          await p.screenshot({ path: join(out, slug + "-failure.png") });
        }
      }
    } finally {
      await p.close();
    }
  } else if (!args.includes("--flows")) {
    if (skipMobile) await smoke("desktop");
    else await Promise.all([smoke("desktop"), smoke("mobile")]);
  }
  if (!named.length && !generate && !args.includes("--capture")) {
    try {
      await navigation();
      libraryPassed = true;
    } catch (e) {
      libraryPassed = false;
      errors.push(["Library", "interaction", e.message.slice(0, 1400)]);
    }
    await runCase("documents", checkDocuments);
  }
} finally {
  const index = server
    ? await readFile(join(process.env.WS_DIST || "dist", "index.html"), "utf8")
    : "";
  const version = index.match(/index-[\w-]+\.js/)?.[0] || base;
  await writeFile(
    join(out, "report.json"),
    JSON.stringify({ version, browser: browser.version(), libraryPassed, report, errors }, null, 2),
  );
  await browser.close();
  if (server) await server.close();
}
console.log(report.length + " route checks, " + errors.length + " errors");
if (errors.length) {
  console.log(errors.slice(0, 18));
  process.exitCode = 1;
}
