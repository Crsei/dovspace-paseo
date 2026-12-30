import assert from "node:assert/strict";

export async function check(root) {
  if ((await root.locator("select[data-case]").inputValue()) !== "0")
    await root.locator("select[data-case]").selectOption("0");
  const board = root.locator(".wb-grid");
  const detail = board.locator(".trace");
  const verdict = root.locator("#verdict");
  const scenario = root.locator("select[data-case]");
  const file = board.locator('button[data-act="file"][data-val="1"]');
  const install = board.locator('button[data-act="stage"][data-val="3"]');
  const pin = root.getByRole("button", { name: "固定对照", exact: true });
  const pane = (id) => board.locator(`button[data-act="pane"][data-val="${id}"]`);
  const error = detail.locator('button[data-act="locate"]');
  assert.equal(await error.count(), 1);
  await root.locator('[data-act="package"]').check();
  await root.locator('[data-act="quantity"]').fill("35");
  await root.locator('[data-act="quantity"]').press("Tab");
  assert.match(await board.locator(".r1-plan").innerText(), /35 项完成/);
  await root.locator("button[data-shell=export]").click();
  assert.match(
    await root.locator("#output").inputValue(),
    /report-B\.tar report\.mjs templates\/zh\.json[\s\S]*node report\.mjs 35/,
  );
  await root.locator('button[data-shell="close"]').click();
  await root.locator('[data-act="defaults"]').click();
  await error.click();
  assert.equal(await file.getAttribute("aria-pressed"), "true");
  await pane("diff").click();
  assert.match(await detail.innerText(), /report\.mjs.*未变.*\+.*templates\/zh\.json.*43 B/s);
  await pane("source").click();
  assert.match(await detail.innerText(), /zh\.json.*"name":"巡检报告".*"unit":"项完成"/s);
  await board.locator('button[data-act="file"][data-val="0"]').click();
  await pane("source").click();
  assert.match(await detail.innerText(), /report\.ts.*const path = "templates\/zh\.json"/s);
  await board.locator('button[data-act="stage"][data-val="0"]').click();
  await pane("source").click();
  await file.click();
  assert.match(await detail.innerText(), /"name":"巡检报告"/);
  await pane("log").click();
  assert.match(await detail.innerText(), /打包规则 · templates\/zh\.json.*ENOENT/s);
  await pin.click();

  await board.locator('button[data-act="build"][data-val="1"]').click();
  await install.click();
  assert.match(await file.innerText(), /templates\/zh\.json.*43 B/s);
  assert.match(await detail.innerText(), /report-B.tar.*node report.mjs 12.*巡检报告 · 12 项完成/s);
  assert.match(await verdict.innerText(), /B.*输出一致/);
  await root.locator('button[data-shell="export"]').click();
  assert.match(
    await root.locator("#output").inputValue(),
    /mktemp -d.*report-B\.tar report\.mjs templates\/zh\.json.*sha256sum -c -.*tar -xf \.\.\/report-B\.tar.*node report\.mjs 12/s,
  );
  await root.locator("dialog button[data-shell=close]").click();
  const facts = root.getByRole("table", { name: "关键读数" });
  assert.match(await facts.innerText(), /包内文件\s+1\/2\s+2\/2/);
  assert.match(await facts.innerText(), /运行退出码\s+1\s+0/);

  await board.locator('button[data-act="build"][data-val="0"]').click();
  await board.locator('button[data-act="stage"][data-val="2"]').click();
  assert.match(await detail.innerText(), /report-A.tar report.mjs/);
  assert.match(await verdict.innerText(), /A.*退回/);
  await install.click();
  assert.match(await detail.innerText(), /退出 1.*ENOENT templates\/zh\.json/s);
  await file.click();
  assert.match(await detail.innerText(), /打包规则.*ENOENT templates\/zh\.json.*未列入/s);

  await scenario.selectOption("1");
  assert.equal(await pin.count(), 1);
  assert.match(await facts.innerText(), /运行退出码\s+缺记录/);
  assert.match(await file.innerText(), /43 B/);
  assert.match(await verdict.innerText(), /B.*未验证独立运行/);
  assert.doesNotMatch(await detail.innerText(), /巡检报告 · 12 项完成/);

  await scenario.selectOption("2");
  assert.match(await verdict.innerText(), /摘要不符/);
  assert.match(await detail.innerText(), /59d595c7.*9ceab563.*ENOENT templates\/zh\.json/s);
  assert.doesNotMatch(await detail.innerText(), /巡检报告 · 12 项完成/);
}

export async function checkBusiness(root) {
  const click = (name) =>
    root
      .locator('[data-act="' + name + '"]')
      .first()
      .click();
  const verdict = root.locator("#verdict");
  await click("run-build");
  await root.locator("[data-act=fix-build]").waitFor({ timeout: 60000 });
  assert.match(await root.locator(".project-results").innerText(), /ENOENT/);
  assert.match(
    await root.locator(".wb-readings").innerText(),
    /仓内通过\s+3 \/ 3[\s\S]*包内通过\s+1 \/ 3/,
  );
  await click("fix-build");
  await verdict.filter({ hasText: "用例全部通过" }).waitFor();
  assert.match(await root.locator(".wb-readings").innerText(), /包内通过\s+3 \/ 3/);
  const report = async () => {
    await root.locator("[data-shell=export]").click();
    const result = JSON.parse(await root.locator("textarea#output").inputValue());
    await root.locator("button[data-shell=close]").click();
    return result;
  };
  const result = await report();
  assert.match(result.archive, /^[0-9a-f]{64}$/);
  assert.deepEqual(
    result.manifest.map((f) => f.path),
    ["report.cjs", "templates/zh.json"],
  );
  // The local project is supplied at test time, so a prerecorded build cannot pass.
  await root.locator('input[data-import="files"]').setInputFiles([
    {
      name: "index.ts",
      mimeType: "text/plain",
      buffer: Buffer.from(
        'import {subtotal} from "./math"; console.log(subtotal(+process.argv[2]));',
      ),
    },
    {
      name: "math.ts",
      mimeType: "text/plain",
      buffer: Buffer.from("export const subtotal = (x:number)=> x*19;"),
    },
  ]);
  await root.locator(".project-path code").filter({ hasText: "index.ts" }).waitFor();
  await root.locator("button[data-act=project-tab][data-val=tests]").first().click();
  const out = root.locator("input[data-act=test-0-out]");
  await out.fill("228");
  await out.press("Tab");
  await click("run-build");
  await verdict.filter({ hasText: "用例全部通过" }).waitFor();
  const own = await report();
  assert.equal(own.packageTests[0].actual.out, "228");
  assert.notEqual(own.archive, result.archive);
  return { initial: result.archive, output: own.packageTests[0].actual.out };
}
