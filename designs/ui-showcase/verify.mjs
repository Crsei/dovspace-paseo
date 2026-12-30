import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "chrome" });
const example = new URL("../../artifacts/dovspace-ui-v3/index.html", import.meta.url);

const proof = new URL("qa/", example);
mkdirSync(proof, { recursive: true });

// Test the actual label hit area for native checkboxes. The square is just the glyph.
function inspectLayout() {
  const issues = [];
  const rect = document.querySelector(".current").getBoundingClientRect();
  if (rect.width > innerWidth + 1 || document.body.scrollWidth > innerWidth)
    issues.push("page overflow");
  for (const item of document.querySelectorAll("a[href],button,select,input")) {
    const target = item.closest("label") ?? item;
    const { width, height } = target.getBoundingClientRect();
    if (!width || !height) continue;
    if (
      width < 44 ||
      height < 44 ||
      (!item.matches("input") && item.scrollWidth > item.clientWidth + 1)
    ) {
      issues.push([target.outerHTML.slice(0, 90), width, height]);
    }
  }
  return issues;
}

// Text in these sheets and dialogs sits on opaque theme surfaces.
function minimumContrast() {
  function luminance(color) {
    const channels = color
      .match(/\d+/g)
      .slice(0, 3)
      .map((n) => Number(n) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }
  let minimum = Infinity;
  for (const item of document.querySelectorAll(".current *,dialog[open] *,.viewer *,.guide *")) {
    if (
      !item.getClientRects().length ||
      (!item.matches("input[type=text]") &&
        !Array.from(item.childNodes).some(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
        ))
    )
      continue;
    const foreground = luminance(getComputedStyle(item).color);
    let parent = item;
    while (parent && getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)")
      parent = parent.parentElement;
    if (!parent) continue;
    const background = luminance(getComputedStyle(parent).backgroundColor);
    const ratio =
      (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    if (ratio < 4.5) throw new Error(item.outerHTML.slice(0, 130) + " contrast " + ratio);
    minimum = Math.min(minimum, ratio);
  }
  return minimum;
}

async function csv(page, version, hours, count) {
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#export")]);
  assert.equal(download.suggestedFilename(), "weekly-v" + version + ".csv");
  const rows = readFileSync(await download.path(), "utf8")
    .trim()
    .split("\r\n")
    .slice(1);
  assert.equal(rows.length, count);
  assert.equal(
    rows.reduce((sum, row) => sum + Number(row.split(",")[2]), 0),
    hours,
  );
  assert.equal(
    rows.some((row) => row.startsWith("2024/03/01,")),
    version === 2,
  );
}

async function check(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    offline: true,
    reducedMotion: "reduce",
    hasTouch: width < 600,
  });
  const errors = [];
  let contrast = Infinity;
  page.setDefaultTimeout(4500);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(example.href);
  const click = (selector) => page.locator(selector).click();
  const content = (selector) => page.locator(selector).innerText();
  const next = (name) => click('[data-page="' + name + '"]');
  for (const [palette, accent] of [
    ["matcha", "#426D60"],
    ["clay", "#A05239"],
  ]) {
    await page.selectOption("#palette", palette);
    for (const name of ["projects", "bots", "paseo", "workbench"]) {
      await next(name);
      await page.waitForSelector("#" + name + ".current");
      await page.evaluate(() => document.fonts.ready);
      for (let mode = 0; mode < 2; mode++) {
        const inspect = async () => {
          assert.deepEqual(await page.evaluate(inspectLayout), []);
          contrast = Math.min(contrast, await page.evaluate(minimumContrast));
        };
        assert.equal(await content(".current .inks span:nth-child(4)"), accent);
        const screenshot = (suffix) =>
          page.screenshot({
            path: fileURLToPath(
              new URL(palette + "-" + name + "-" + width + "-" + suffix + ".png", proof),
            ),
            fullPage: true,
          });
        await inspect();
        if (!mode) await screenshot("screen");
        await click("#expand");
        await inspect();
        await click("#expand");
        await click("#specs");
        await inspect();
        await click("[data-format=HEX]");
        assert.match(await content(".palette button:first-child code"), /^#[0-9A-F]{6}$/);
        await click("[data-format=RGB]");
        assert.match(await content(".palette button:first-child code"), /^rgb/);
        if (!mode && name === "projects") await screenshot("specs");
        await page.keyboard.press("Escape");
        await click("#theme");
      }
    }
  }
  console.log("Minimum contrast " + contrast.toFixed(2));
  await page.selectOption("#palette", "matcha");
  await next("projects");
  await click(".task-list button:nth-child(2)");
  assert.equal(await content("#progress"), "2 / 3 任务");
  await page.selectOption(".filter select", "done");

  assert.equal(await page.locator(".task-list button").count(), 2);
  await page.fill("#query input", "时区");
  assert.equal(await page.locator(".task-list button").count(), 1);
  await click("[data-dialog=create]");
  await page.fill("#create input", "对比两次导出");
  await click("#create .action");
  assert.match(await content(".task-list"), /对比两次导出/);
  await click("#show-id");
  assert.match(await content(".task-list"), /TASK-004/);
  await click("#show-progress");
  assert(await page.locator("#progress").isHidden());
  await click("[data-layout=board]");
  assert.equal(await page.locator(".kanban button").count(), 4);
  await click("[data-layout=list]");
  await next("bots");
  await click("#first");
  assert.equal(await content(".total strong"), "27");
  await next("bots");
  await click("[data-person=明远]");
  assert.equal(await content("#mention"), "明远");
  await click("#recipient");
  await click("#quote");
  assert(await page.locator(".quoted").isVisible());
  await click(".quoted button");
  assert(await page.locator(".quoted").isHidden());
  assert.equal(await content("#mention"), "阿岚");
  await click("#discuss");
  await click("#compose .send");
  assert.match(await content("#sent"), /未派发/);
  await click(".sections button:nth-child(2)");
  assert.match(await content(".chat-detail"), /确认统计范围/);
  await page.keyboard.press("ArrowRight");
  await click("#diff-mode");
  assert(await page.locator(".minus").isHidden());
  await click("#diff-mode");
  assert(await page.locator(".minus").isVisible());
  await click("[data-tool=terminal]");
  assert.equal(await page.locator("[data-kind]:visible").count(), 1);
  await click(".draft .send");
  assert.match(await content("#run"), /未发送/);
  await next("workbench");
  await click('[data-version="2"]');
  await click("[data-chart=bar]");
  assert.equal(await page.locator("#plot rect").count(), 7);
  await click("[data-chart=line]");
  assert.equal(await page.locator("#plot circle").count(), 7);
  await click("#preview");
  assert.equal(await page.locator("#rows tbody tr").count(), 21);
  await page.keyboard.press("Escape");
  await csv(page, 2, 35, 21);
  await click('[data-version="1"]');
  assert.match(await content(".check"), /缺少 3 月 1 日的 8 小时/);
  await csv(page, 1, 27, 18);
  await click("#sort");
  assert.equal(await content("tbody tr:first-child label"), "测试");
  await click("tbody tr:first-child input");
  await click("#preview");
  assert.equal(await page.locator("#rows tbody tr").count(), 12);
  assert.doesNotMatch(await content("#rows tbody"), /03\/01/);
  await page.keyboard.press("Escape");
  await csv(page, 1, 23, 12);
  await click('[data-version="2"]');
  await csv(page, 2, 29, 14);
  await click("#all");
  assert.equal(await content(".total strong"), "35");
  await click("#all");
  assert.equal(await content(".total strong"), "0");
  assert.equal(await page.getAttribute("#export", "href"), null);
  await next("bots");
  // The group remembers the collaboration tab selected earlier.
  await click(".sections button:first-child");
  await click("#first");
  assert.equal(await content(".total strong"), "27");
  assert(await page.locator("#all").isChecked());
  assert(await page.getAttribute("#export", "href"));
  await click("#reset");
  await page.waitForSelector("#workbench.current");
  await next("projects");
  assert.equal(await content("#progress"), "1 / 3 任务");
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    width + " × " + height + " · 4 boards, 2 palettes, themes, controls and 4 CSV checks passed",
  );
}
try {
  await check(1440, 900);
  await check(390, 844);
  await check(320, 700);
} finally {
  await browser.close();
}
