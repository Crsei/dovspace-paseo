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

export async function check(root) {
  await switchCase(root, 0);
  const scope = root.locator(".r7");
  const ledger = scope.locator(".r7-orders");
  const status = root.locator("#verdict");
  const choose = (value) => root.locator("select[data-case]").selectOption(String(value));
  const click = (value) => scope.locator(`button[data-val="${value}"]`).click();
  async function checkLabels() {
    const clear = await scope.locator(".r7-marker b").evaluateAll((nodes) => {
      const labels = nodes.map((n) => n.getBoundingClientRect());
      const area = nodes[0].closest(".r7-chart").getBoundingClientRect();
      return labels.every(
        (box, i) =>
          box.height < 25 &&
          box.x >= area.x &&
          box.right <= area.right &&
          box.top >= area.top &&
          box.bottom <= area.bottom &&
          !labels
            .slice(i + 1)
            .some(
              (next) =>
                box.left < next.right &&
                box.right > next.left &&
                box.top < next.bottom &&
                box.bottom > next.top,
            ),
      );
    });
    assert(clear, "Chart labels should fit in one line without overlapping.");
  }
  const units = root.locator('input[data-act="units"]');
  await units.fill("2");
  await units.press("Tab");
  assert.match(await scope.innerText(), /期末资金 1,002\.70/);
  await root.locator("[data-act=reset-cost]").click();
  await root.locator("[data-act=compare]").click();
  assert.equal(await scope.locator(".r7-marker.other").count(), 0);
  await root.locator("[data-act=compare]").click();
  await checkLabels();
  const cursor = scope.getByRole("slider", { name: "回放事件" });
  const step = scope.locator("button[data-act=advance]");
  await cursor.press("Home");
  assert.match(await status.innerText(), /期初.*1,000.00/);
  assert.doesNotMatch(await ledger.innerText(), /1\.60|0\.90/);
  await step.click();
  assert.match(await status.innerText(), /15:00.*尚未公开/);
  await step.click();
  assert.match(await status.innerText(), /15:05.*公开/);
  await step.click();
  assert.match(await ledger.innerText(), /\+1\.60/);
  await cursor.press("End");
  await click("visible");
  await cursor.press("Home");
  await step.click();
  assert.match(await status.innerText(), /15:05.*公开/);
  await step.click();
  assert.match(await status.innerText(), /06-09 09:30.*买入/);
  await cursor.press("End");
  await root.locator("[data-shell=export]").click();
  const file = await root.locator("#output").inputValue();
  assert.match(file, /01,06-08 15:05,06-09 09:30,101.00,06-09 14:50,102.00,0.40,0.60/);
  assert.match(file, /0.40,-0.90,999.70/);
  await root.locator("dialog [data-shell=close]").click();
  await checkLabels();
  assert.match(await ledger.innerText(), /\+0\.60/);
  assert.match(await ledger.innerText(), /−0\.90/);
  assert.match(await scope.innerText(), /期末资金 999\.70/);
  await click("01");
  assert.match(await scope.locator(".r7-strip").innerText(), /06-09 09:30/);
  await click("02");
  assert.match(await scope.locator(".r7-strip").innerText(), /06-10 09:30/);
  await root.locator("[data-act=fee]").press("ArrowRight");
  assert.match(await scope.innerText(), /期末资金 999\.66/);
  await root.locator("[data-act=fee]").press("ArrowLeft");
  await root.locator("[data-act=fee]").press("Home");
  await checkLabels();
  await root.locator("[data-act=fee]").press("End");
  await checkLabels();
  await root.locator("button[data-shell=reset]").click();
  await switchCase(root, 0);
  await click("01");
  await click("raw");
  assert.match(await status.innerText(), /\+0\.70.*提前 5 分钟/);
  assert.match(await scope.innerText(), /期末资金 1,000\.70/);
  assert.match(await scope.locator(".r7-strip").innerText(), /15:00[\s\S]+15:05/);
  await choose(1);
  assert.match(await status.innerText(), /缺买入成本.*未知/);
  assert.match(await scope.innerText(), /期末资金 未知/);
  assert.equal(await root.locator("[data-act=fee]").isDisabled(), true);
  await choose(2);
  assert.match(await status.innerText(), /训练段 T1.*不匹配/);
  assert.match(await scope.innerText(), /04-14 09:30/);
  assert.match(await scope.innerText(), /期末资金 未知/);
  await choose(3);
  await click("visible");
  assert.match(await status.innerText(), /缺公开时刻/);
  assert.match(await scope.innerText(), /期末资金 未知/);
}

export async function checkBusiness(root) {
  await switchCase(root, 4);
  await restart(root);
  await applySample(root);
  const status = root.locator("#verdict");
  assert.match(await status.innerText(), /9,635\.40.*待下次开盘尝试买入/);
  const csv = await exported(root);
  assert.match(csv, /2025-04-15,102,104,2025-04-14,买入,50,2\.55,1\.02/);
  assert.match(
    csv,
    /2025-04-21,99,102,2025-04-18,卖出,0,2\.48,0\.99,-557\.32,9635\.40,9635\.40,10\.43,4\.17,-364\.60/,
  );
  await root.locator(".q7-edit summary").click();
  await edit(root, "bar-open", 100);
  assert.match(await status.innerText(), /9,685\.37/);
  assert.match(await exported(root, 3), /2025-04-21,99,100/);
  await operate(root, "bar-restore");
  assert.match(await status.innerText(), /9,635\.40/);
  await operate(root, "last-day");
  assert.match(await status.innerText(), /2025-04-18.*9,588\.87/);
  assert.doesNotMatch(await exported(root), /2025-04-21/);
  await operate(root, "end");
  await edit(root, "units", 500);
  assert.match(await status.innerText(), /资金不足/);
  await edit(root, "units", 50);
  await edit(root, "commission", 0);
  await edit(root, "slippage", 0);
  assert.match(await status.innerText(), /9,650\.00/);
  await refuse(root, "date,open,close\n2025-02-15,100,105\n2025-02-15,106,99", /重复或倒序/);
  await restart(root);
  return { equity: 9635.4, fees: 10.43, slippage: 4.17, withoutCosts: 9650 };
}
