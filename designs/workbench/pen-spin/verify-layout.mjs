import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const path = new URL("../../../artifacts/workbench-pen-spin/index.html", import.meta.url);
const digest = async () =>
  createHash("sha256")
    .update(await readFile(path))
    .digest("hex");
const sha = await digest();
const output = new URL(
  "../../../.plans/pen-spin/checks/" + sha.slice(0, 12) + "/",
  import.meta.url,
);
await mkdir(output, { recursive: true });
const cpu = process.argv.includes("--cpu");
const name = cpu ? "cpu" : "webgl";
const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
  args: ["--no-proxy-server", ...(cpu ? ["--disable-webgl"] : [])],
});
const problems = [],
  reports = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    locale: "zh-CN",
    hasTouch: true,
    offline: true,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(30000);
  page.on("pageerror", (err) => {
    problems.push(err.message);
    console.log(err.message);
  });
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) problems.push("unexpected network access");
  });
  await page.goto(path.href, { waitUntil: "domcontentloaded" });
  await page.locator('body[data-ready="yes"]').waitFor();
  await page.waitForFunction(() => document.querySelector("#notice").hidden, null, {
    timeout: 90000,
  });
  const report = async (label, shot = true) => {
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
    );
    const state = await page.evaluate(() => {
      const items = [
        ...document.querySelectorAll(
          "#bar, #desk, #viewport, #panel, .panel, .seg, .timeline, .tools, .historylist, button:not(.score)",
        ),
      ]
        .filter((n) => n.getBoundingClientRect().width > 0 && n.scrollWidth > n.clientWidth + 2)
        .map((n) => [
          n.id || n.className || n.textContent.slice(0, 14),
          n.scrollWidth,
          n.clientWidth,
        ]);
      const desk = document.querySelector("#desk");
      const body = document.documentElement;
      const record = document.querySelector("#failed").getBoundingClientRect();
      return {
        width: innerWidth,
        height: innerHeight,
        overflow: body.scrollWidth - innerWidth,
        deskOverflow: desk.scrollHeight - desk.clientHeight,
        backend: document.querySelector("#surface").dataset.backend,
        failureTop: Math.round(record.top),
        items,
      };
    });
    if (state.overflow > 1 || state.items.length) problems.push({ label, state });
    if (state.width >= 590 && state.width <= 850 && state.height >= 640)
      assert(
        state.failureTop + 28 <= state.height,
        "Show the failure controls in a project reader",
      );
    reports.push({ label, ...state });
    console.log(label, JSON.stringify(state));
    if (shot)
      await page.screenshot({
        path: fileURLToPath(new URL(name + "-" + label + ".png", output)),
        fullPage: true,
        animations: "disabled",
      });
  };
  const tap = (selector) => page.locator(selector).first().tap();
  const sizes = cpu
    ? [
        [1440, 900],
        [682, 798],
        [390, 844],
        [320, 590],
      ]
    : [
        [1440, 900],
        [1920, 1080],
        [1280, 720],
        [1024, 700],
        [900, 620],
        [851, 720],
        [844, 390],
        [768, 1024],
        [716, 824],
        [682, 798],
        [635, 798],
        [600, 870],
        [590, 640],
        [589, 640],
        [390, 844],
        [375, 812],
        [360, 760],
        [320, 590],
      ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await report(String(width), [1440, 1280, 900, 768, 682, 590, 390, 320].includes(width));
    if ([1440, 390, 320].includes(width)) {
      for (const id of ["setup", "failed", "guide", "joints", "detail", "download"]) {
        await tap("#" + id);
        await page.locator("#modal[open]").waitFor();
        await report(width + "-" + id, width !== 320 || id === "failed");
        await tap("#dismiss");
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await tap("#trace");
  assert.equal(await page.locator("#trace").getAttribute("aria-pressed"), "false");
  await tap("#recent button");
  await page.waitForFunction(() => document.querySelector("#flag").textContent === "已落地");
  assert.equal(await page.locator("#turns").innerText(), "0.10");
  await report("touch-failure");
  await tap("#setup");
  await page.locator('[name="seed"]').fill("845239");
  await tap("#settings [type=submit]");
  await page.locator("#count").fill("1");
  await tap("#run");
  await page.locator("#busy").waitFor();
  await page.locator("#launch").waitFor({ timeout: 90000 });
  assert.equal(await page.locator("#failureCount").innerText(), "1");
  await report("touch-run");
  assert.equal(sha, await digest());
  await writeFile(
    new URL(name + "-layout.json", output),
    JSON.stringify({ sha, browser: browser.version(), reports, problems }, null, 2),
  );
  assert.deepEqual(problems, []);
} finally {
  await browser.close();
}
