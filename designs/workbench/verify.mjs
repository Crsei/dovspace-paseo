import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { recipes, recommend, materials, revision, runTests } from "./model.mjs";
const out = fileURLToPath(new URL("../../artifacts/workbench-demo/", import.meta.url));
const expectText = async (locator, expected) =>
  assert.ok(
    (await locator.textContent()).includes(expected),
    expected + " missing in " + (await locator.textContent()).slice(0, 120),
  );
export async function exercise(frame, width, prefix, embedded = false) {
  const el = (selector) => frame.locator(selector);
  const ctl = (key, value) =>
    el('[data-do="' + key + '"]' + (value === undefined ? "" : '[data-val="' + value + '"]'));
  const click = (...args) => ctl(...args).click();
  const select = (key, value) => el('[data-field="' + key + '"]').selectOption(value);
  const check = async (name) => {
    const extra = await el("body").evaluate(
      (body) => body.scrollWidth - body.ownerDocument.documentElement.clientWidth,
    );
    assert.ok(extra <= 1, `${width} ${name} overflow ${extra}`);
    if (!embedded) await frame.screenshot({ path: prefix + name + "-" + width + ".png" });
  };
  const visit = async (id) => {
    if (!(await el("aside").isVisible())) await el("header .mobile").click();
    await el('nav [data-val="' + id + '"]').click();
    await expectText(el("header b"), recipes.find((r) => r.id === id).name);
  };
  await check("weekly");
  const chartTop = await el(".hero").evaluate((node) => node.getBoundingClientRect().top);
  const labels = await el(".stem b").evaluateAll((nodes) =>
    nodes.map((n) => n.getBoundingClientRect().top),
  );
  assert.ok(Math.min(...labels) > chartTop, "A chart label is clipped");
  await click("version", 1);
  await expectText(el(".resultline"), "漏掉");
  assert.equal(await el(".table>div").count(), 12);
  await check("v1");
  await click("retest");
  await click("run");
  await expectText(el(".outcome"), "2 失败");
  await click("check", 1);
  await expectText(el(".inset"), "0 条");
  await check("tests");
  await click("fix");
  await expectText(el(".outcome"), "5 通过");
  await el('.inset [data-do="visit"][data-val="weekly"]').click();
  await click("day", "2026-03-01");
  assert.equal(await el(".table>div").count(), 2);
  await select("start", "2026-03-01");
  await click("tab", "notes");
  await expectText(el(".supplement"), "CSV");
  await click("tab", "proof");
  await expectText(el(".supplement"), "上海日期");
  await el('.supplement [data-do="tab"][data-val="use"]').click();
  assert.equal(await el("[data-field=start]").inputValue(), "2026-03-01");
  await select("end", "2026-02-28");
  await expectText(el(".warning"), "早于");
  assert.ok(await ctl("csv").isDisabled());
  await select("end", "2026-03-01");
  await click("csv");
  assert.equal((await el(".csv textarea").inputValue()).split("\n").length, 3);
  if (!embedded) {
    const download = frame.waitForEvent("download");
    await el(".csv a").click();
    const file = await download;
    const body = readFileSync(await file.path(), "utf8");
    assert.ok(body.includes("2026-03-01,测试,独立复测,2"));
    assert.ok(!body.includes("2026-02-28"));
  } else assert.equal(await el(".csv a").count(), 0);
  await visit("compare");
  for (const i of [0, 1]) {
    await click("screen", i);
    await el(".phone img")
      .first()
      .evaluate((img) => img.decode());
    assert.deepEqual(
      await el(".phone img")
        .first()
        .evaluate((img) => [img.naturalWidth, img.naturalHeight]),
      [788, 844],
    );
    await click("split", 100);
    await el(".compare-controls input").press("ArrowLeft");
    assert.equal(await el(".phone input").inputValue(), "99");
    await click("split", 0);
    assert.equal(await el(".phone input").inputValue(), "0");
  }
  await click("screen", 0);
  await check("compare");
  await visit("perf");
  await expectText(el(".impact"), "5345.5");
  await expectText(el(".impact"), "2917.5");
  await check("perf");
  await click("mode", "paseo");
  await expectText(el(".impact"), "4714.5");
  await click("size", "small");
  await expectText(el(".impact"), "3764");
  await click("layout", "table");
  await expectText(el(".sub h2"), "表格");
  await visit("data");
  await click("period", "03");
  await click("team", "测试");
  await expectText(el(".ring"), "2 h");
  assert.equal(await el(".table>div").count(), 1);
  await check("data");
  await visit("api");
  for (const [i, status] of [200, 422, 400, 200].entries()) {
    await click("preset", i);
    await click("request");
    const result = JSON.parse(await el("pre").textContent());
    assert.equal(result.status, status);
    if (i === 3) assert.equal(result.count, 0);
  }
  await check("api");
  await visit("agents");
  await el(".hop").nth(2).click();
  await expectText(el(".inset"), "12 条");
  await check("agents");
  await click("eventTest", 1);
  await expectText(el(".outcome"), "待测");
  await visit("graph");
  await click("node", 3);
  await expectText(el(".inset"), "ResultReader");
  assert.equal(await el(".neighbor").count(), 3);
  await check("graph");
  await click("generate");
  await el("[data-field=prompt]").fill("对比性能和截图");
  await expectText(el("#suggestion"), "多种");
  await el("[data-field=prompt]").fill("复测结束日");
  await expectText(el("#suggestion"), "运行用例");
  await select("type", "data");
  await expectText(el("#suggestion"), "不一致");
  await click("example", "perf");
  await el("[data-material]").first().uncheck();
  assert.ok(await ctl("apply").isDisabled());
  await el("[data-material]").first().check();
  await el("[data-field=stale]").check();
  await expectText(el(".warning"), "修订不符");
  assert.ok(await ctl("apply").isDisabled());
  await el("[data-field=stale]").uncheck();
  await check("generator");
  await click("apply");
  await expectText(el(".notice"), "性能优化");
  await expectText(el("h1"), "首条可操作时间");
  await click("generate");
  await click("example", "data");
  await el("[data-field=inputRows]").fill("02-31,设计,0");
  assert.ok(await ctl("apply").isDisabled());
  await el("[data-field=inputRows]").fill("03-01,设计,7\n03-01,测试,4");
  await click("apply");
  await expectText(el(".ring"), "11 h");
  await click("period", "02");
  await expectText(el(".empty"), "没有工时记录");
  console.log(embedded ? "embedded" : "standalone", width, "all 8 views + rule generator passed");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const inputs = materials.map((name) => ({ name, revision, available: true }));
  for (const recipe of recipes) {
    const input = { inputs, text: recipe.example };
    assert.equal(recommend(input).recipe, recipe);
    assert.equal(recommend(input).ready, true);
    assert.equal(recommend({ ...input, target: "different" }).ready, false);
    for (const missing of recipe.needs) {
      const partial = recommend({ ...input, inputs: inputs.filter((v) => v.name !== missing) });
      assert.deepEqual(partial.missing, [missing]);
      assert.equal(partial.ready, false);
    }
  }
  assert.equal(recommend({ text: "未知", inputs }).recipe, undefined);
  assert.equal(runTests(1).filter((t) => !t.passed).length, 2);
  assert.ok(runTests(2).every((t) => t.passed));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    args: ["--no-sandbox"],
  });
  try {
    for (const [width, height, colorScheme] of [
      [1440, 900, "light"],
      [390, 844, "light"],
      [320, 490, "dark"],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        locale: "zh-CN",
        colorScheme,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (req) => {
        if (/^https?:/.test(req.url())) errors.push("Unexpected HTTP request");
      });
      page.setDefaultTimeout(5000);
      await page.goto(
        new URL("../../artifacts/workbench-demo/workbench.html", import.meta.url).href,
      );
      await exercise(page, width, out);
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log("Browser", browser.version());
  } finally {
    await browser.close();
  }
}
