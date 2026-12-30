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
  const board = root.locator(".wb-grid");
  const pick = (key, value) =>
    board.locator(`button[data-act="${key}"][data-val="${value}"]`).click();
  const first = board.locator(".race").first();
  const print = board.locator(".inspect");
  const verdict = root.locator("#verdict");
  const scenario = root.locator("select[data-case]");
  await pick("bulk", "3");
  assert.match(await board.locator(".wb-properties").innerText(), /超出/);
  await pick("bulk", "1");
  assert.match(await board.locator(".wb-properties").innerText(), /剩余/);
  await pick("order", "time");
  assert.equal(await board.locator(".race").count(), 9);
  assert.match(await first.innerText(), /input_09.*323\.676.*3\.08×/s);
  await first.click();
  assert.match(await print.innerText(), /996\.086.*323\.676.*3\.08×/s);
  assert.match(await verdict.innerText(), /input_09.*采样/);
  await first.press("ArrowDown");
  assert.match(await print.innerText(), /input_07.*314\.490/s);

  await pick("pick", "0");
  await print.locator('input[data-act="count"]').press("ArrowRight");
  assert.match(await first.innerText(), /input_01.*369\.580/s);
  assert.match(await print.innerText(), /占比.*15\.04%/s);
  await print.locator('input[data-act="count"]').press("ArrowLeft");

  const filter = board.getByRole("combobox", { name: "筛选输入族" });
  await filter.selectOption("阵列乘法器");
  assert.equal(await board.locator(".race").count(), 3);
  assert.match(await first.innerText(), /input_06.*267\.978/s);
  assert.match(await verdict.innerText(), /input_06.*采样/);
  await root.locator('button[data-shell="export"]').click();
  const csv = (await root.locator("#output").inputValue()).trim().split("\n");
  assert.equal(csv.length, 4);
  assert.match(csv[1], /input_06,阵列乘法器,955\.369,267\.978,3\.57.*优先采样/);
  await root.locator("dialog button[data-shell=close]").click();
  await filter.selectOption("");
  await pick("order", "family");
  await board.locator('button[data-act="target"]').click();
  assert.match(await print.innerText(), /input_09.*3\.08×/s);

  await pick("order", "ratio");
  assert.match(await first.innerText(), /input_02.*12\.70×/s);
  await first.click();
  await board.locator('button[data-act="flip"]').click();
  assert.match(await print.innerText(), /输出位.*17.*不一致/s);
  assert.match(await verdict.innerText(), /input_02.*逐位/);
  assert.doesNotMatch(
    await board.locator('button[data-act="pick"][data-val="1"]').innerText(),
    /12\.70/,
  );
  await board.locator('button[data-act="flip"]').click();
  assert.match(await first.innerText(), /input_02.*12\.70×/s);

  await scenario.selectOption("1");
  await board.locator(".r4 details summary").click();
  assert.match(await board.locator(".r4 details").innerText(), /原始轮次.*P95.*火焰图/s);
  assert.match(await verdict.innerText(), /缺少.*采样/);

  await scenario.selectOption("2");
  assert.match(await verdict.innerText(), /硬件.*不可比/);
  assert.equal(await board.locator('button[data-val="ratio"]').isDisabled(), true);
  assert.doesNotMatch(await board.locator(".races").innerText(), /\d+\.\d+×/);
  assert.match(await print.innerText(), /异机/);
}

export async function checkBusiness(root) {
  await switchCase(root, 3);
  await restart(root);
  const report = root.locator(".wb-readings");
  assert.match(await root.locator("#verdict").innerText(), /库存查询.*207\.559/);
  await edit(root, "budget", 575);
  assert.match(await report.innerText(), /超出/);
  await applySample(root);
  assert.match(await root.locator("#verdict").innerText(), /推送.*1 次失败/);
  await operate(root, "failures");
  assert.match(await root.locator(".p4-detail").innerText(), /失败 · 504/);
  assert.match(await exported(root, 2), /7,推送,v2,cpu-a,251,504,0/);
  await root.locator("button[data-act=pick][data-val='0']").click();
  assert.match(await report.innerText(), /检索.*59 ms.*2\.20×/s);
  const csv = await exported(root);
  assert.match(csv, /检索,2,0,0,0,50,59,60,100,110,119,2\.2/);
  await operate(root, "exclude");
  assert.match(await report.innerText(), /存在排除/);
  await operate(root, "undo-exclude");
  await refuse(root, "operation,duration_ms\nsearch,-7", /duration_ms/);
  await operate(root, "bench");
  await root.locator(".op-data").filter({ hasText: "浏览器实测" }).waitFor({ timeout: 75000 });
  const raw = await exported(root, 1);
  const rows = raw.trim().split("\n").slice(1);
  assert.equal(rows.length, 30);
  assert(rows.every((line) => line.endsWith("PASS,0")));
  assert(rows.some((line) => Number(line.split(",")[3]) > 0));
  await restart(root);
  return { median: 50, p95: 59, speedup: 2.2, measured: rows.length };
}
