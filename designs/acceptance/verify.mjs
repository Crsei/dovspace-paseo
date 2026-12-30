import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const index = new URL("../../docs/qa-evidence/acceptance/index.html", import.meta.url);
const out = new URL("../../artifacts/acceptance/", import.meta.url);
const sha256 = createHash("sha256")
  .update(await readFile(index))
  .digest("hex");
const executablePath =
  process.env.CHROME_PATH ||
  [chromium.executablePath(), "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) =>
    existsSync(p),
  );
const errors = [];
const requests = [];
const run = [];
const pictures = [];
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath });
async function capture(page, name) {
  const file = new URL(name + ".png", out);
  await page.screenshot({ path: fileURLToPath(file), fullPage: true, animations: "disabled" });
  pictures.push({
    name,
    sha256: createHash("sha256")
      .update(await readFile(file))
      .digest("hex"),
  });
}
async function open(width, hash = "", theme = "light") {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    hasTouch: width <= 430,
    colorScheme: theme,
    locale: "zh-CN",
    reducedMotion: "reduce",
  });
  await context.route(/^https?:/, (r) => {
    requests.push(r.request().url());
    return r.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(4500);
  await page.goto(index.href + hash);
  const root = page.locator("#da-review");
  const act = (key, value) =>
    root.locator(`[data-act="${key}"][data-key="${value}"]:visible`).first();
  const field = (name) => root.locator(`[data-field="${name}"]`);
  const click = (key, value) => act(key, value).click();
  const has = async (selector, expected) => {
    const element = root.locator(selector).first();
    assert(await element.isVisible(), selector);
    assert.match(await element.innerText(), expected);
  };
  await root.locator(".da-detail h3").waitFor();
  return { context, page, root, field, click, has };
}
async function geometry(root) {
  const bad = await root.evaluate((view) =>
    [
      ...view.querySelectorAll(
        ".da-frame,.da-clickable,.da-project-info,.da-detail,.da-coverage,.da-title,.da-entry,.da-table,.da-header,.da-select,.da-summary,.da-trial-head,.da-raw pre,.da-local,button,table,textarea,.da-nav,.da-matrix,.da-run",
      ),
    ]
      .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
      .map((el) => [el.tagName, el.className, el.scrollWidth - el.clientWidth]),
  );
  assert.deepEqual(bad, []);
  assert(
    await root.evaluate(
      (el) =>
        document.documentElement.scrollWidth <= window.innerWidth &&
        el.scrollWidth <= el.clientWidth + 1,
    ),
  );
}

async function projectReview(ui) {
  const { root, has, field, click, page } = ui;
  await has(".da-figure", /57\s*\/ 64/);
  await has(".da-detail", /未签核/);
  await click("view", "coverage");
  await has(".da-coverage", /92 项有操作/);
  await capture(page, "coverage");
  await root.locator(".da-coverage [data-key=open]").click();
  await click("feature", "R7.3");
  await has(".da-detail", /integration_authentication_required/);
  await click("jump", "R10.2");
  await has(".da-detail", /R10.2/);
  await click("back", "");
  await has(".da-detail", /R7.3/);
  await click("filter", "block");
  assert.equal(await root.locator(".da-entry").count(), 4);
  await click("filter", "part");
  assert.equal(await root.locator(".da-entry").count(), 3);
  await field("filter").selectOption("missing");
  await click("page", 1);
  await click("page", -1);
  await field("filter").selectOption("R3");
  await click("page", 1);
  await has(".da-detail", /R3.7/);
  await has(".da-detail", /未纳入/);
  await click("view", "proof");
  assert.equal(await root.locator(".da-raw").count(), 0);
  const counts = await root.evaluate((el) => {
    const select = (name, value) => {
      const target = el.querySelector('select[data-field="' + name + '"]');
      target.value = value;
      target.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const items = new Set();
    let original = 0;
    for (const group of ["main", "missing"]) {
      select("filter", group);
      const ids = Array.from(
        el.querySelectorAll('select[data-field="feature"] option'),
        (opt) => opt.value,
      );
      for (const id of ids) {
        select("feature", id);
        const verify = () => {
          if (!el.querySelector(".da-id").innerText.includes(id)) throw new Error("Wrong ID " + id);
        };
        verify();
        el.querySelector('[data-key="audit"]').click();
        if (el.querySelectorAll(".da-matrix>div").length !== 8)
          throw new Error("Missing dimensions " + id);
        el.querySelector('[data-key="proof"]').click();
        verify();
        if (el.querySelectorAll(".da-record").length === 2) original++;
        items.add(id);
      }
    }
    return { checked: items.size, original };
  });
  assert.deepEqual(counts, { checked: 92, original: 64 });
  return counts;
}
async function taskReview(ui) {
  const { root, page, has, click, field } = ui;
  await click("scope", "task");
  await has(".da-detail", /10 小时/);
  assert.equal(await root.locator(".da-checks .da-fail").count(), 2);
  await click("view", "proof");
  assert.equal(await root.locator(".da-runs>div").count(), 6);
  await has(".da-detail", /91.491 秒/);
  await has(".da-detail", /费用未知/);
  for (const value of ["trial", "pilot"]) {
    await field("task").selectOption(value);
    await click("view", "audit");
    for (let i = 0; i < 4; i++) {
      await click("criterion", i);
      await has(".da-id", new RegExp("第 " + (i + 1) + " 条"));
      assert.equal(await root.locator(".da-matrix>div").count(), 8);
    }
    await click("view", "proof");
    const count = await root.locator(".da-runs>div").count();
    assert.equal(count, value === "pilot" ? 6 : 0);
    if (value === "trial") await has(".da-detail", /TASK-001-AC-4/);
  }
  await click("criterion", 1);
  await click("view", "result");
  await capture(page, "task");
  await click("criterion", 3);
  await click("work", "pilot");
  await click("task", "pilot");
  await has(".da-id", /第 4 条/);
}
async function workReview(ui) {
  const { root, has, click, field, page } = ui;
  await click("work", "pilot");
  await has(".da-local", /漏行/);
  await capture(page, "workbench");
  await click("period", "single");
  await has("tfoot", /0 小时\s+6 小时/);
  await has(".da-notice", /本地试算/);
  await click("period", "all");
  await has("tfoot", /12 小时\s+12 小时\s+12 小时/);
  await field("useRun").uncheck();
  await has(".da-side-note", /4 \/ 8/);
  await has(".da-matrix", /缺少对应/);
  await field("useTask").uncheck();
  await has(".da-side-note", /2 \/ 8/);
  await click("view", "proof");
  assert.equal(await root.locator(".da-runs>div").count(), 0);
  for (const [key, prefix] of [
    ["initial", "55587ba2"],
    ["fixed", "713d227c"],
  ]) {
    await field("work").selectOption(key);
    await has(".da-detail", new RegExp(prefix));
    await click("view", "proof");
    assert.equal(await root.locator(".da-raw[open]").count(), 2);
    const csv = await root.locator(".da-raw pre").first().textContent();
    assert.equal(csv.includes("2024-03-01"), key === "fixed");
  }
}
async function previousReview(ui) {
  const { root, click, page, has } = ui;
  await click("scope", "checks");
  await has(".da-roll", /2 组未通过/);
  assert.equal(await root.locator(".da-check-list .da-entry").count(), 9);
  await capture(page, "checks");
  await click("selection", "lint");
  await has(".da-detail", /50 处错误/);
  await click("selection", "guide");
  await has(".da-detail", /3|三个入口/);
  await click("selection", "bots");
  await has(".da-detail", /missingCost/);
  await has(".da-detail", /G03/);
  await page.goto(index.href + "#task");
  await has(".da-title", /周报导出/);
  await page.goto(index.href + "#workbench");
  await has(".da-title", /核对交付材料/);
}
async function pastedReview(ui) {
  const { root, click, has } = ui;
  await click("scope", "task");
  await click("view", "paste");
  const panel = root.locator("[data-note=task]");
  await click("analyse", "");
  await has("#da-edit-notice", /先填写/);
  await click("example", "");
  await has(".da-detail h3", /7 个维度/);
  await click("clearDraft", "");
  await panel.fill(
    "## 目标\n检查单据 <b>只读</b>\n## 验收标准\n- [ ] 打开单据 → 显示一行\n证据：未知",
  );
  await click("analyse", "");
  await has(".da-detail h3", /3 个维度/);
  await has(".da-matrix", /<b>只读<\/b>/);
  await root.locator("[data-note=work]").fill("复验：尚需核对原件");
  await has(".da-detail h3", /等待重新检查/);
  await click("clearDraft", "");
  assert.equal(await panel.inputValue(), "");
  await click("leave", "");
}
async function checkLayout(width, theme) {
  const ui = await open(width, "#checks", theme);
  const { page, root, has, click, field } = ui;
  await has(".da-roll", /9 组检查/);
  for (const scope of ["project", "task", "work", "checks"]) {
    await click("scope", scope);
    await geometry(root);
    if (scope === "project") {
      if ([390, 1440].includes(width)) await capture(page, "project-" + width);
      await click("view", "coverage");
      await geometry(root);
      await click("view", "result");
    }
    if (scope === "checks") {
      if (await field("selection").isVisible()) await field("selection").selectOption("lint");
      else await click("selection", "lint");
      await has(".da-detail", /50 处错误/);
      await geometry(root);
      continue;
    }
    for (const view of ["audit", "proof", "result"]) {
      await click("view", view);
      await geometry(root);
    }
    if (scope === "work") {
      await click("view", "paste");
      await click("example", "");
      await geometry(root);
      await page.keyboard.press("Escape");
    }
  }
  if (await field("selection").isVisible()) {
    await click("scope", "project");
    await field("filter").selectOption("block");
    await field("feature").selectOption("R7.3");
    await has(".da-detail", /R7.3/);
  }
  run.push({ width, theme });
  await ui.context.close();
}
try {
  const ui = await open(1200);
  const project = await projectReview(ui);
  await taskReview(ui);
  await workReview(ui);
  await previousReview(ui);
  await pastedReview(ui);
  await ui.context.close();
  for (const [width, scheme] of [
    [1440, "light"],
    [1024, "dark"],
    [736, "light"],
    [390, "light"],
    [320, "dark"],
  ]) {
    await checkLayout(width, scheme);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  const result = {
    sha256,
    browser: browser.version(),
    checkedAt: new Date().toISOString(),
    project,
    tasks: 2,
    workbenchSources: 3,
    previousChecks: 9,
    paste: "example, missing, literal text, clear",
    layouts: run,
    requests: requests.length,
    errors: errors.length,
    pictures,
  };
  await writeFile(new URL("checks.json", out), JSON.stringify(result, null, 2) + "\n");
  console.log("Offline acceptance preview passed", sha256, project, run);
} finally {
  await browser.close();
}
