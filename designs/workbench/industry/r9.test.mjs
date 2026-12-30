import assert from "node:assert/strict";
import {
  switchCase,
  applySample,
  edit,
  refuse,
  exported,
  restart,
  click as operate,
} from "./r4-r7-r9-flow.mjs";
import routing from "./r9.mjs";

export async function check(root) {
  await switchCase(root, 0);
  const scope = root;
  const swap = () => scope.locator("button[data-act=swap]").click();
  const choose = (value) => root.locator("select[data-case]").selectOption(String(value));
  const status = root.locator("#verdict");
  const station = (id) => scope.locator(`.r9-map button.r9-stop[data-val="${id}"]`);
  await station("A").click();
  assert.equal(await station("A").getAttribute("aria-pressed"), "true");
  assert.match(await scope.locator(".r9-inspect").first().innerText(), /A 站/);
  await station("B").click();
  assert.match(await scope.locator(".r9-inspect").first().innerText(), /B 站.*晚 5 分钟/s);
  const setValue = async (field, number) => {
    const control = scope.locator("input[data-act=" + field + "]");
    await control.fill(String(number));
    await control.press("Tab");
  };
  await setValue("drive", 40);
  await setValue("service", 30);
  assert.match(await root.locator(".r9-time").innerText(), /10:33/);
  await root.locator("button[data-shell=export]").click();
  assert.match(await root.locator("#output").inputValue(), /A,B,40,09:55,0,09:55,10:25,.*30,试算/);
  await root.locator("dialog button[data-shell=close]").click();
  await root.locator('button[data-act=order][data-val="BA"]').click();
  assert.match(await root.locator(".r9-map svg").getAttribute("aria-label"), /B 到 A 12 分钟/);
  await swap();
  await root.locator(".r9-list [data-val=B]").click();
  await root.locator("[data-act=restoreStop]").click();
  await root.locator("[data-act=restoreLeg]").click();
  const apply = scope.locator("[data-act=latest]");
  assert.match(await apply.innerText(), /08:55/);
  await apply.click();
  assert.equal(await scope.locator("#r9-start").inputValue(), "-5");
  assert.match(await status.innerText(), /09:33/);
  await scope.locator("#r9-start").selectOption("0");
  const plan = routing.init();
  routing.act(plan, "swap");
  const text = routing.export(plan).text;
  assert.match(text, /B,A,12,09:29/);
  assert.match(text, /A,仓,10,09:44/);
  await swap();
  assert.match(await scope.locator(".r9-route").innerText(), /仓 → B → A → 仓/);
  assert.match(await scope.locator(".r9-time tbody").innerText(), /09:12[\s\S]*09:29/);
  assert.match(await status.innerText(), /09:44/);
  assert.match(await scope.innerText(), /晚 6 分钟回仓/);
  assert.match(await scope.locator(".r9-map svg").getAttribute("aria-label"), /B 到 A 12 分钟/);
  await scope.locator("select[data-act=start]").selectOption("-5");
  assert.match(await scope.locator(".r9-time tbody").innerText(), /09:07\s+3 分\s+09:10/);
  await scope.locator("select[data-act=start]").selectOption("0");
  await swap();
  assert.match(await scope.locator(".r9-time tbody").innerText(), /09:10[\s\S]*09:25/);
  assert.match(await status.innerText(), /迟到 5 分钟/);
  assert.match(await scope.innerText(), /09:38/);
  await scope.locator("select[data-act=limit]").selectOption("25");
  assert.match(await status.innerText(), /均可按时服务/);
  await scope.locator("select[data-act=start]").selectOption("1");
  assert.match(await status.innerText(), /迟到 1 分钟/);
  await choose(1);
  assert.match(await status.innerText(), /缺少 B → A.*未知/);
  assert.equal(await apply.count(), 0);
  assert.match(routing.export(routing.init(1)).text, /B,A,未知,未知/);
  assert.match(await scope.locator(".r9-map svg").getAttribute("aria-label"), /B 到 A 未知/);
  assert.match(await scope.locator(".r9-time tbody").innerText(), /09:12[\s\S]*未知/);
  await swap();
  assert.match(await scope.innerText(), /09:38/);
  await choose(2);
  assert.match(await status.innerText(), /时段.*不匹配/);
  assert.equal(await apply.count(), 0);
  assert.doesNotMatch(routing.export(routing.init(2)).text, /09:38/);
  assert.doesNotMatch(await scope.locator(".r9-time tbody").innerText(), /09:/);
}

export async function checkBusiness(root) {
  await switchCase(root, 3);
  await restart(root);
  const status = root.locator("#verdict");
  assert.match(await status.innerText(), /4 站迟到.*12:32/);
  await operate(root, "optimize");
  assert.match(await root.locator(".d9-comparison").innerText(), /720.*4 → 0.*12:32 → 11:20/);
  await edit(root, "capacity", 40);
  assert.match(await root.locator(".d9-legend").innerText(), /补货/);
  await edit(root, "capacity", 15);
  assert.match(await status.innerText(), /超过单车容量/);
  assert(await root.locator("[data-act=optimize]").isDisabled());
  await edit(root, "capacity", 80);
  await applySample(root);
  await operate(root, "optimize");
  assert.match(await status.innerText(), /0 站迟到.*09:59/);
  const route = await exported(root);
  assert.match(route, /1,1,DEPOT,B,青浦,09:00,3,09:03/);
  assert.match(route, /4,1,C,DEPOT,回仓,09:49,10,09:59/);
  const legs = await exported(root, 2);
  assert.equal(legs.trim().split("\n").length, 13);
  await refuse(
    root,
    "id,x_km,y_km,earliest,latest,service_min,qty\nA,0,1,12:30,11:30,10,2",
    /时间窗无效/,
  );
  await restart(root);
  return {
    permutations: 720,
    lateBefore: 4,
    lateAfter: 0,
    return: "11:20",
    importedReturn: "09:59",
  };
}
