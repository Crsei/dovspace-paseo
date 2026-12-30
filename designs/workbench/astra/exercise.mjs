import assert from "node:assert/strict";

export async function exercise(app, shot, touch = false, scaledTap) {
  const act = (id) =>
    app.locator((id.startsWith("step:") ? ".timeline " : "") + '[data-act="' + id + '"]');
  const activate = async (b) => {
    if (scaledTap) await scaledTap(b);
    else if (touch) await b.tap();
    else await b.click();
  };
  const click = (id) => activate(act(id));
  const text = (sel) => app.locator(sel).innerText();
  const open = async (id) => {
    await click(id);
    assert.equal(await act(id).getAttribute("aria-pressed"), "true");
  };
  const sum = () => text("[data-sum]");
  const score = () => text("[data-score]");
  async function fits(stage) {
    const issues = await app.locator("body").evaluate((body) => {
      const overflow = [
        ...body.querySelectorAll(
          ".restaurant,.split,.dish,.switch,.gamebar,.log article,.work,.journal,header",
        ),
      ].filter((e) => e.scrollWidth > e.clientWidth + 1);
      if (body.scrollWidth > innerWidth + 1) overflow.push(body);
      return overflow.map((x) => [x.className, x.scrollWidth, x.clientWidth]);
    });
    assert.deepEqual(issues, [], stage);
  }
  await app.locator("#app[data-ready=yes]").waitFor();
  assert.equal(await sum(), "¥82.00");
  await fits("initial");
  await shot("bill");
  await open("step:0");
  assert.equal(await sum(), "¥81.99");
  await open("step:1");
  assert.equal(await sum(), "¥82.01");
  await click("person:0:2");
  assert.equal(await sum(), "¥82.00");
  await open("step:2");
  const price = app.getByLabel("金额 1");
  await price.fill("0.01");
  assert.equal(await sum(), "¥44.01");
  await click("person:0:2");
  await click("person:0:1");
  await click("person:0:0");
  assert.match(await text(".split"), /请检查第 1/);
  await click("person:0:0");
  await click("b-add");
  await app.getByLabel("菜名 4").fill("杨枝甘露");
  await app.getByLabel("金额 4").fill("2.99");
  assert.equal(await sum(), "¥47.00");
  await click("remove:3");
  await activate(app.locator(".settle summary"));
  assert.match(await text(".settle"), /0.01/);
  await open("tab:compare");
  for (const width of [1440, 390]) {
    await open("width:" + width);
    const images = app.locator(".photos img");
    const src = await images.evaluateAll(async (list) =>
      Promise.all(
        list.map(async (el) => {
          await el.decode();
          return [el.naturalWidth, el.src];
        }),
      ),
    );
    assert.equal(src.length, 2);
    assert.notEqual(src[0][1], src[1][1]);
    assert.equal(src[0][0], width === 1440 ? 860 : 390);
    await fits("compare");
    await shot("compare-" + width);
    await click("zoom:3");
    assert.equal(await images.count(), 1);
    await click("zoom:3");
  }
  await open("tab:live");
  assert.equal(await sum(), "¥44.01");
  await click("b-reset");
  await open("flow:1");
  await fits("game");
  await shot("game");
  await click("fire");
  assert.equal(await score(), "0 星");
  await click("rotate:0");
  await click("rotate:1");
  await click("fire");
  await click("fire");
  assert.equal(await score(), "1 星");
  await click("level");
  for (const n of [0, 1, 2]) await click("rotate:" + n);
  await click("fire");
  assert.match(await text(".pad"), /两关全部点亮/);
  assert.equal(await score(), "2 星");
  await shot("won");
  await click("restart");
  assert.equal(await score(), "0 星");
  await open("step:0");
  if (touch) await click("rotate:0");
  else await act("rotate:0").press("Enter");
  await click("fire");
  assert.equal(await score(), "1 星");
  await open("step:1");
  await click("fire");
  await click("fire");
  assert.equal(await score(), "2 星");
  await open("tab:tests");
  assert.match(await text(".checks"), /实际\s*2 星/);
  await click("run");
  assert.match(await text(".checks"), /追加 1 次/);
  await shot("tests");
  await open("step:2");
  await open("practice");
  await click("fire");
  await click("fire");
  assert.equal(await score(), "1 星");
  await open("flow:2");
  assert.equal(await app.locator(".timeline button").count(), 6);
  assert.equal(await app.locator(".outputs code").count(), 3);
  await open("mutation:1");
  assert.match(await text(".casefile"), /退出 1 · 3\/5/);
  await fits("history");
  await shot("csv");
  await open("step:1");
  assert.equal(await act("tab:tests").count(), 0);
  await open("step:2");
  await open("tab:tests");
  assert.equal(await app.locator(".checkline>.red").count(), 2);
  await open("step:4");
  await open("tab:tests");
  assert.equal(await app.locator(".checkline>.green").count(), 5);
  await click("history");
  assert.equal(await app.locator(".log article").count(), 9);
  await open("filter:退回");
  assert.equal(await app.locator(".log article").count(), 4);
  await open("group:金额分摊");
  assert.equal(await app.locator(".log article").count(), 2);
  await activate(app.locator(".log summary").last());
  await fits("log");
  await shot("reviews");
  await click("replay:0:1");
  assert.equal(await sum(), "¥82.01");
  await click("fixed");
  assert.equal(await sum(), "¥82.00");
  await click("leave");
  await click("history");
  await click("replay:1:1");
  assert.equal(await score(), "2 星");
  await click("fixed");
  assert.equal(await score(), "1 星");
  await click("leave");
  await click("history");
  await click("replay:2:2");
  await click("fixed");
  assert.match(await text(".casefile"), /退出 0/);
  await click("leave");
  await click("history");
  await click("goto:0:1");
  // Local trial changes survive navigating away and back.
  assert.equal(await sum(), "¥82.00");
  await click("b-reset");
  assert.equal(await sum(), "¥82.01");
  await click("review");
  await click("save");
  assert.match(await text("#notice"), /填写/);
  await app.locator("#reason").fill("三人分 38 元，多收 1 分。<b>原文</b>");
  await click("save");
  await click("history");
  assert.match(await act("group:金额分摊").innerText(), /3 次/);
  await open("filter:本地");
  assert.equal(await app.locator(".log article").count(), 2);
  assert.match(await text(".log"), /<b>原文<\/b>/);
  await click("transfer");
  const port = app.locator("#portable");
  const saved = await port.inputValue();
  await port.fill("{");
  await click("restore");
  assert.match(await text("#notice"), /无法合并/);
  await port.fill(saved);
  await click("restore");
  assert.match(await text("#notice"), /新增 0/);
  await fits("journal");
  return saved;
}
