import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const output = new URL("../../artifacts/proposal-review/", import.meta.url);
const portable = new URL("Dovspace-proposal-review.html", output).href;
const source = new URL("../../packages/app/public/proposal-review.html", import.meta.url).href;
const web = process.env.REVIEW_URL || source;
const action = (name) => `button[data-action="${name}"]`;
const choice = (key) => `[data-key="${key}"]`;
const preview = '[data-sample="merged"]';
const view = (name) => `${action("view")}[data-value="${name}"]`;
const capture = (page, name) =>
  page.screenshot({ path: fileURLToPath(new URL(name + ".png", output)), animations: "disabled" });
const screenshotOnError = async (page) => {
  if (!page.isClosed()) await capture(page, "failure");
};

async function download(page, selector) {
  const saved = page.waitForEvent("download");
  await page.click(selector);
  const file = await saved;
  return (await readFile(await file.path(), "utf8")).replace(/^\uFEFF/, "");
}

async function desktop(page) {
  assert.equal(await page.locator(".choice").count(), 6);
  await capture(page, "canvas");
  await page.keyboard.press("Control+k");
  assert(
    await page.locator('[data-sample="0-1"] input').evaluate((el) => document.activeElement === el),
  );
  const board = page.locator("#world");
  const before = (await board.boundingBox()).x;
  await page.mouse.move(80, 115);
  await page.mouse.down();
  await page.mouse.move(160, 155, { steps: 5 });
  await page.mouse.up();
  assert.ok((await board.boundingBox()).x > before + 60);
  await page.click(".percent");
  await page.locator(choice("0-1") + " " + action("pin")).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  assert.match(await page.innerText("dialog"), /从左 50% · 从上 50%/);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".marker").count(), 0);
  await page.fill('[data-sample="original"] input', "移动");
  assert.equal(await page.locator(preview + " .project").count(), 1);
  await page.click(preview + " .project");
  await page.fill(preview + " input", "");
  assert.match(
    await page.innerText('[data-sample="original"] .project[aria-pressed=true]'),
    /移动端开发/,
  );
  await page.click(choice("0-0") + " " + action("choose"));
  assert.equal(await page.locator(preview + " kbd").count(), 0);
  assert.match(await page.innerText(".flow-refs"), /1A/);
  await page.click(choice("1-0") + " " + action("skip"));
  assert.match(await page.innerText(choice("1-0")), /已弃用/);
  await page.click(choice("1-0") + " " + action("skip"));
  await page.click(choice("2-1") + " " + action("choose"));
  assert.equal(await page.locator(preview + " .mountains").count(), 0);
  assert.match(await page.innerText(".merged"), /暂用原稿/);
  await page.click(choice("2-1") + " " + action("choose"));
  await page.click(choice("1-1") + " " + action("pin"));
  const pin = await page.locator(action("locate")).boundingBox();
  await page.mouse.click(pin.x + pin.width * 0.68, pin.y + pin.height * 0.56);
  await page.click(action("save-note"));
  assert.match(await page.innerText("dialog .error"), /请输入/);
  await page.fill("#note-text", "保留选中背景 <b>仅文本</b>");
  await page.click(action("save-note"));
  await page.click(action("save"));
  await page.locator("#status").filter({ hasText: "已保存" }).waitFor({ state: "hidden" });
  await capture(page, "annotated");
  await page.reload();
  await page.click(".marker");
  assert.match(await page.innerText("dialog"), /从左 68% · 从上 56%/);
  assert.match(await page.inputValue("#note-text"), /保留选中背景/);
  await page.keyboard.press("Escape");
  await page.click(choice("1-0") + " " + action("choose"));
  await page.click(action("notes"));
  assert.equal(await page.locator("dialog b").count(), 0);
  assert.match(await page.innerText("dialog"), /整行高亮/);
  await page.click("dialog .entry");
  await page.fill("#note-text", "更新批注");
  await page.click(action("save-note"));
  assert.match(await page.innerText("dialog"), /更新批注/);
  await page.click(action("close"));
  await page.click(action("history"));
  await page.click("dialog .entry");
  assert.match(await page.innerText("dialog pre"), /保留选中背景/);
  await page.click(action("restore"));
  assert.match(await page.innerText(".flow-refs"), /2B/);
  await page.click(action("brief"));
  await page.fill("#extra", "手机保留焦点");
  const text = await page.inputValue("#summary");
  assert.match(text, /采用 A · 简洁搜索/);
  assert.match(text, /保留选中背景/);
  assert.match(text, /手机保留焦点/);
  await page.click(action("copy"));
  await page
    .locator(".copy-state")
    .getByText(/手动复制/)
    .waitFor();
  assert.equal(await download(page, action("download")), text);
  await page.click(action("close"));
  await page.click(action("reset"));
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".marker").count(), 1);
  await page.click(action("reset"));
  await page.click(action("clear"));
  assert.equal(await page.locator(".marker").count(), 0);
  await page.click(action("history"));
  assert.equal(await page.locator("dialog .entry").count(), 2);
  await page.keyboard.press("Escape");
  const zoom = await page.innerText(".percent");
  await page.click('[data-action="zoom"][data-value="1"]');
  assert.notEqual(await page.innerText(".percent"), zoom);
  await page.click(".percent");
  assert.equal(await page.innerText(".percent"), zoom);
}

async function weekly(page) {
  await page.selectOption("#scene", "weekly");
  await page.locator("#scene").blur();
  await capture(page, "weekly");
  const outputA = choice("1-0") + " " + action("csv");
  const outputB = choice("1-1") + " " + action("csv");
  assert.equal(await download(page, outputA), "2024-02-29,设计评审,4");
  assert.equal(await download(page, outputB), "2024-02-29,设计评审,4\r\n2024-03-01,跨月验证,6");
  await page.click(preview + ' [data-value="1"]');
  assert.equal(await download(page, outputA), "");
  assert.equal(await download(page, outputB), "2024-03-01,跨月验证,6");
  await page.click(choice("1-0") + " " + action("choose"));
  assert.match(await page.innerText(preview), /缺失/);
  await page.click(action("brief"));
  assert.match(await page.inputValue("#summary"), /需修正/);
  await page.keyboard.press("Escape");
  await page.click(preview + ' [data-value="2"]');
  assert.equal((await download(page, outputB)).split("\n").length, 3);
  await page.fill(choice("0-0") + ' [data-field="start"]', "2024-03-02");
  await page.fill(choice("0-0") + ' [data-field="end"]', "2024-02-29");
  assert.equal(await page.locator(action("csv")).count(), 0);
  await page.click(choice("0-1") + ' [data-value="0"]');
  await page.click(choice("2-0") + " " + action("inspect"));
  assert.match(await page.innerText("dialog"), /工时列表/);
  await page.keyboard.press("Escape");
  await page.click(".group-1 h2 button");
  assert.equal(await page.locator(".choice").count(), 2);
  await page.click(view("board"));
  await page.selectOption("#scene", "sidebar");
  await page.click(action("history"));
  assert.equal(await page.locator("dialog .entry").count(), 2);
}

async function touch(page) {
  await capture(page, "mobile");
  await page.tap(choice("0-0") + " " + action("choose"));
  await page.fill(choice("0-1") + " input", "移动");
  assert.match(await page.innerText(".live-summary"), /移动端开发/);
  await page.tap(".progress button:last-child");
  await page.tap(choice("1-0") + " .project");
  await page.tap(choice("1-0") + " " + action("pin"));
  await page.tap(action("locate"));
  await page.fill("#note-text", "移动端意见");
  await page.tap(action("save-note"));
  await page.tap(".mobile-result " + action("inspect"));
  assert.match(await page.innerText("dialog"), /移动端开发/);
  await page.tap("dialog " + action("save"));
  await page.tap(action("brief"));
  assert.match(await page.inputValue("#summary"), /移动端意见/);
  await page.tap(action("close"));
  await page.selectOption("#scene", "weekly");
  await page.tap(choice("0-1") + ' [data-value="1"]');
  await page.tap(".progress button:last-child");
  assert.match(await page.innerText(choice("1-0")), /CSV · 0 行/);
  assert.match(await page.innerText(choice("1-1")), /CSV · 1 行/);
  await capture(page, "mobile-weekly");
  await page.tap(view("board"));
  await page.tap('[data-action="zoom"][data-value="1"]');
  await page.tap(view("pairs"));
  await page.selectOption("#scene", "sidebar");
  await page.tap(action("notes"));
  await page.tap("dialog .entry");
  await page.tap(action("delete-note"));
  await page.tap(action("delete-note"));
  assert.match(await page.innerText("dialog"), /全部批注 · 0/);
}

async function checkLayout(page) {
  const clipped = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        ".bar, .reading, .pair, .choice, .app-panel, button, .actions, .steps",
      ),
    ]
      .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
      .map((el) => el.className),
  );
  assert.deepEqual(clipped, []);
  assert.equal(
    await page.evaluate(() => innerWidth === document.documentElement.scrollWidth),
    true,
  );
}

async function check(browser, width, height, url, test, colorScheme = "light") {
  const mobile = width < 1024;
  const page = await browser.newPage({
    viewport: { width, height },
    colorScheme,
    isMobile: mobile,
    hasTouch: mobile,
    locale: "zh-CN",
    reducedMotion: "reduce",
    offline: url.startsWith("file:"),
  });
  page.setDefaultTimeout(5500);
  const errors = [],
    network = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (
      r.url().startsWith("http") &&
      (!url.startsWith("http") ||
        new URL(r.url()).origin !== new URL(url).origin ||
        !new URL(r.url()).pathname.startsWith("/proposal-review"))
    )
      network.push(r.url());
  });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 18000 });
    await page.locator(".choice").first().waitFor();
    await checkLayout(page);
    if (test) await test(page);
    else {
      await page.click(".steps button:last-child");
      await checkLayout(page);
      await page.selectOption("#scene", "weekly");
      await checkLayout(page);
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(network, []);
    console.log("OK", width, height, colorScheme, url.split("/").at(-1));
  } catch (error) {
    await screenshotOnError(page);
    throw error;
  } finally {
    await page.close();
  }
}
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  console.log("Chrome", browser.version());
  await check(browser, 1440, 900, web, async (page) => {
    await desktop(page);
    await weekly(page);
  });
  await check(browser, 390, 844, portable, touch);
  await check(browser, 1366, 768, portable, async (page) => capture(page, "dark"), "dark");
  for (const [w, h] of [
    [320, 670],
    [375, 812],
    [768, 1024],
    [844, 390],
    [1024, 768],
  ])
    await check(browser, w, h, portable);
} finally {
  await browser.close();
}
