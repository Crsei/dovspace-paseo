import assert from "node:assert/strict";
const labels = async (f, selector) => f.locator(selector).allTextContents();
function controls(f) {
  const control = (k) => f.locator('[data-do="' + k + '"]');
  const press = (k) => control(k).click({ timeout: 5500 });
  return { press, control };
}
async function dates(f, shot) {
  const { press, control } = controls(f);
  const states = () => labels(f, ".sample em");
  assert.deepEqual(await states(), ["排除", "纳入", "纳入", "排除"]);
  assert.match(await f.locator(".band").innerText(), /4\/4/);
  await press("first");
  assert.deepEqual(await states(), ["排除", "纳入", "排除", "排除"]);
  await press("last");
  assert.deepEqual(await states(), ["排除", "排除", "纳入", "排除"]);
  await press("zone-UTC");
  assert.deepEqual(await states(), ["排除", "排除", "纳入", "纳入"]);
  await press("source");
  assert.match(await f.locator(".inset").innerText(), /原报告/);
  await shot();
  await control("from").fill("2026-03-02");
  assert.equal(await f.locator("[role=alert]").count(), 1);
  assert.deepEqual(await states(), Array(4).fill("—"));
  await press("both");
  return "上海含两日，单日与 UTC 结果、反向范围、原件对照";
}
async function scope(f, shot) {
  const { press } = controls(f);
  const counts = () => labels(f, ".band b");
  assert.deepEqual(await counts(), ["3", "1", "1", "0"]);
  await press("detail");
  assert.match(await f.locator(".signal").innerText(), /归档项目的 2 条/);
  await press("outage");
  assert.doesNotMatch(await f.locator(".signal").innerText(), /不可用/);
  await press("range-all");
  await press("mode-active");
  assert.deepEqual(await counts(), ["3", "1", "2", "1"]);
  assert.match(await f.locator(".signal").innerText(), /来源暂时不可用/);
  await shot();
  await press("outage");
  assert.deepEqual(await counts(), ["5", "2", "2", "1"]);
  assert.equal(await f.locator(".session").count(), 5);
  await press("range-here");
  await press("mode-clear");
  assert.deepEqual(await counts(), ["3", "1", "1", "0"]);
  return "当前与全部范围、档案与受限记录、离线来源和恢复";
}
async function layout(f, shot, drag) {
  const { press, control } = controls(f);
  const order = () =>
    f.locator("[data-tile]").evaluateAll((tiles) => tiles.map((t) => t.dataset.tile));
  const initial = await order();
  assert.equal(initial.length, 7);
  if (drag) {
    await f
      .locator('[data-tile="projects"]')
      .dragTo(f.locator('[data-tile="inbox"]'), { timeout: 6000 });
    assert.equal((await order())[0], "projects");
    await press("cancel");
  }
  await press("up-projects");
  assert.equal((await order())[1], "projects");
  await press("first-projects");
  await press("hide-tasks");
  assert.equal((await order()).length, 6);
  await control("width-inbox").selectOption("7");
  assert.equal(await control("width-sessions").inputValue(), "5");
  await press("apply");
  assert.equal((await order())[0], "projects");
  await shot();
  await press("add-tasks");
  await press("reload");
  assert.equal((await order()).length, 6);
  await press("default");
  assert.deepEqual(await order(), initial);
  await press("cancel");
  assert.equal((await order())[0], "projects");
  await press("undo");
  assert.deepEqual(await order(), initial);
  return "排序、置顶、隐藏与添加、宽度互补、应用、重载、取消、撤销";
}
async function pins(f, shot) {
  const { press } = controls(f);
  const heads = () => labels(f, ".pin-head em");
  assert.deepEqual(await heads(), ["v1", "v2"]);
  const steps = () => labels(f, ".step strong");
  assert.deepEqual(await steps(), ["对照导出日期", "核对 3 月 1 日"]);
  await press("step-latest-2");
  assert.deepEqual(await steps(), ["对照导出日期", "对照导出日期"]);
  await press("head-1");
  assert.deepEqual(await heads(), ["v1", "v1"]);
  await press("head-2");
  await press("access-missing");
  assert.deepEqual(await heads(), ["不可用", "v2"]);
  await shot();
  for (const action of ["access-revoke", "access-remove"]) {
    await press(action);
    assert.deepEqual(await heads(), ["不可用", "不可用"]);
    assert.deepEqual(await steps(), []);
    assert.equal(await f.locator(".pin-card h2").count(), 0);
  }
  await press("access-read");
  await press("other");
  assert.deepEqual(await heads(), ["v1", "v2"]);
  return "同名隔离、两级版本、独立步进、历史缺失、撤权和删除";
}
export async function exercise(id, f, shot = async () => {}, drag = false) {
  await f.locator('main[data-ready="yes"]').waitFor({ timeout: 9000 });
  const first = await f.locator("main").innerText();
  const note = await { "TASK-065": dates, "TASK-070": scope, "TASK-071": layout, "TASK-073": pins }[
    id
  ](f, shot, drag);
  await controls(f).press("reset");
  assert.equal(await f.locator("main").innerText(), first);
  const dims = await f.locator("body").evaluate((b) => [b.clientWidth, b.scrollWidth]);
  assert.equal(dims[0], dims[1]);
  return { id, note, innerWidth: dims[0], reset: true };
}
