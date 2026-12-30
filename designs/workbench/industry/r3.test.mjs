import assert from "node:assert/strict";
export async function check(root) {
  const board = root.locator(".r3");
  const act = (k, v = "") =>
    board.locator(`button[data-act="${k}"]${v ? '[data-val="' + v + '"]' : ""}`).click();
  const verdict = () => root.locator("#verdict").innerText();
  const sample = root.locator("select[data-case]");
  await act("low");
  assert.match(await board.innerText(), /420 ms.*2\.94 V/);
  await act("mark");
  await act("first");
  assert.match(await board.innerText(), /Δt 1 ms.*ΔV \+40 mV/);
  await act("probe", "lamp");
  assert.match(await board.innerText(), /照明门控.*高/);
  await act("zoom");
  assert.equal(await board.locator(".sc-stage").getAttribute("data-span"), "16");
  await act("zoom");
  await act("mark");
  const exported = async () => {
    await root.locator("[data-shell=export]").click();
    const text = await root.locator("#output").inputValue();
    await root.locator("dialog [data-shell=close]").click();
    return text;
  };
  const switcher = root.getByLabel("显示TP3");
  await switcher.uncheck();
  assert.equal(await board.locator('[data-signal="rail"]').count(), 0);
  await switcher.check();
  const input = async (key, v) => {
    const target = root.locator(`input[data-act="${key}"]`);
    await target.fill(v);
    await target.press("Tab");
  };
  await input("trigger", "3220");
  await root.locator("[data-act=find]").click();
  assert.match(await board.innerText(), /417 ms/);
  await input("sample-b", "425");
  await root.locator("[data-act=clip]").check();
  assert.equal((await exported()).trim().split("\n").length, 10);
  await root.locator("[data-act=clip]").uncheck();
  await input("sample-b", "");
  await input("trigger", "3000");
  const csv = await exported();
  assert.match(csv, /420,2940,1,1,1/);
  assert.equal(csv.trim().split("\n").length, 50);
  await act("config", "C");
  await act("low");
  assert.match(await board.innerText(), /428 ms.*3\.14 V/);
  assert.match(await verdict(), /3\.14 V.*达标/);
  assert.match(await board.innerText(), /后移 8 ms/);
  assert.equal(await board.locator("[data-overlay]").count(), 1);
  await act("config", "B");
  await act("steady");
  assert.match(await board.innerText(), /400 ms.*3\.30 V/);
  await act("first");
  assert.match(await board.innerText(), /419 ms.*2\.98 V/);
  assert.match(await verdict(), /2\.94 V.*越限/);
  await sample.selectOption("1");
  assert.match(await verdict(), /触发基准/);
  assert.equal(await board.locator("[data-overlay]").count(), 0);
  await sample.selectOption("2");
  assert.match(await verdict(), /板卡版本/);
  assert.equal(await board.locator("[data-overlay]").count(), 0);
  await sample.selectOption("0");
  await act("config", "D");
  await act("reference");
  assert.match(await verdict(), /D.*缺少.*T1/);
  assert.match(await board.innerText(), /仅供参照/);
  assert.doesNotMatch(await verdict(), /达标|3\.14/);
  await act("supplement");
  assert.match(await verdict(), /D.*补采.*3\.08 V/);
  await act("supplement");
  assert.match(await verdict(), /D.*缺少/);
  await sample.selectOption("4");
  const field = board.getByRole("textbox", { name: "波形 CSV" });
  await field.fill(csv.replace("420,2940", "419,2940"));
  await act("load");
  assert.match(await board.innerText(), /第 22 行/);
  await field.fill(csv.replace("420,2940", "420,2890"));
  await act("load");
  assert.match(await verdict(), /本地.*2\.89 V/);
  assert.match(await exported(), /420,2890,1,1,1/);
  await sample.selectOption("0");
  await root.locator("[data-shell=confirm-reset]").click();
  assert.match(await verdict(), /2\.94 V/);
}

// A quarter-millisecond capture with two low intervals, one truncated
// event at EOF, and one exposure sample outside the illumination pulse.
export async function checkBusiness(root) {
  const wave =
    "time_us,TP3_V,M1,L1,J1\n0,3.3,0,0,0\n250,3,1,0,0\n500,2.875,1,1,1\n750,2.91,1,1,1\n1000,3.1,0,0,1\n1250,3.2,0,0,0\n1500,2.7,0,0,0\n";
  const board = root.locator(".wb-current.r3");
  await board
    .locator("input[data-import=scope]")
    .setInputFiles({ name: "scope.csv", mimeType: "text/csv", buffer: Buffer.from(wave) });
  await board.getByText("7 点 · 0–1.5 ms").waitFor();
  const width = board.locator('input[data-act="min-width"]');
  if ((await width.inputValue()) !== "1") {
    await width.fill("1");
    await width.press("Tab");
  }
  assert.match(await board.innerText(), /低电压 2 段/);
  assert.match(await board.innerText(), /曝光缺照明 1 段/);
  assert.match(await board.innerText(), /2 \/ 3 点有照明/);
  await board.locator('[data-act=event][data-val="1"]').click();
  assert.match(await board.locator(".sc-read").innerText(), /1 ms.*3\.10 V/);
  const mark = root.locator("[data-act=sample-b]");
  await mark.fill("0.5");
  await mark.press("Tab");
  assert.match(await board.innerText(), /双游标间 · 3 点/);
  assert.match(await board.innerText(), /Δt 0\.5 ms.*\+225 mV/);
  await root.locator("button[data-shell=export]").click();
  const output = root.locator("#output");
  assert.match(await output.inputValue(), /0\.5,2875,1,1,1/);
  const file = root.locator("select[data-file-choice]");
  await file.selectOption("1");
  assert.match(await output.inputValue(), /DARK_EXPOSURE,,1,1\.25,1,0\.25,3100,1,0/);
  assert.match(await output.inputValue(), /TP3_LOW,3000,1\.5,,1,0,2700,1\.5,1/);
  await file.selectOption("2");
  assert.match(await output.inputValue(), /0\.5,1,3,2875,3100/);
  await root.locator("dialog button[data-shell=close]").click();
  await width.fill("2");
  await width.press("Tab");
  assert.equal(await board.locator('button[data-act="event"]').count(), 1);
  return { samples: 7, interval: 0.25, voltageEvents: 2, darkExposures: 1, span: 225 };
}
