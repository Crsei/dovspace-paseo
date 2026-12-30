import assert from "node:assert/strict";
export async function check(root) {
  const board = root.locator(".r2");
  const work = async (key, value) =>
    root.locator(`button[data-act="${key}"][data-val="${value}"]`).click();
  const verdict = () => root.locator("#verdict").innerText();
  const sample = root.locator("select[data-case]");
  const model = board.locator(".me-canvas");
  assert.equal(await model.count(), 1);
  const frame = () => model.evaluate((canvas) => canvas.toDataURL());
  const initial = await frame();
  await model.press("ArrowRight");
  assert.notEqual(await frame(), initial);
  await work("view", "fit");
  await work("visible", "rail");
  assert.equal(await root.locator(".me-layer[data-muted=true]").count(), 3);
  assert.notEqual(await frame(), initial);
  await work("visible", "left");
  assert.equal(await root.locator(".me-layer[data-muted=true]").count(), 0);
  await work("part", "rail");
  const place = root.locator("input[data-act=place-z]");
  await place.fill("10");
  await place.press("Tab");
  await work("part", "right");
  assert.equal(await place.inputValue(), "0");
  await work("space", "world");
  assert.equal(await place.inputValue(), "10");
  await work("paint", "3");
  await work("visible", "piece");
  await root.locator('[data-shell="export"]').click();
  assert.match(
    await root.locator("#output").inputValue(),
    /含场景编辑[\s\S]*pivots\[3\]\.children/,
  );
  await root.locator("button[data-shell=close]").click();
  await root.locator('[data-act="restore-scene"]').click();
  assert.equal(await place.inputValue(), "0");
  assert.equal(await frame(), initial);
  await work("explode", "");
  assert.match(await board.innerText(), /分解示意/);
  await work("explode", "");
  await work("config", "B");
  await work("mode", "worst");
  assert.match(await verdict(), /G2.*0\.6 mm.*达标/);
  assert.match(await board.innerText(), /205 g/);
  const exportFile = () => root.locator('[data-shell="export"]').click();
  await exportFile();
  const script = await root.locator("#output").inputValue();
  assert.match(script, /G2 装配位，开口 45\.8 mm，工件 44\.2 mm/);
  assert.match(script, /bpy\.data\.scenes\.new\("Gripper-G2-worst"\)/);
  await root.locator("button[data-shell=close]").click();
  await work("part", "left");
  assert.match(await board.innerText(), /G2-L/);
  await work("part", "right");
  assert.match(await board.innerText(), /G2-R/);
  await root.locator("input[data-act=width]").press("End");
  assert.match(await verdict(), /干涉/);
  await root.locator("input[data-act=width]").fill("4400");
  await work("config", "A");
  await work("mode", "nom");
  assert.match(await verdict(), /G1.*名义.*0\.6 mm/);
  await work("mode", "worst");
  assert.match(await verdict(), /G1.*0\.2 mm.*不足/);
  assert.doesNotMatch(await verdict(), /穿透|干涉/);
  await root.locator('button[data-act="clear"]').click();
  assert.match(await verdict(), /缺少偏心/);
  assert.doesNotMatch(await verdict(), /达标/);
  await sample.selectOption("1");
  assert.match(await verdict(), /缺少偏心/);
  await board.locator('button[data-act="restore"]').click();
  assert.match(await verdict(), /0\.6 mm/);
  await sample.selectOption("2");
  assert.match(await verdict(), /G2.*G1.*图纸不符/);
  assert.doesNotMatch(await verdict(), /达标/);
  assert.equal(await model.count(), 0);
  await exportFile();
  assert.equal(await root.locator("#output").count(), 0);
  assert.match(await root.locator("dialog").innerText(), /FG-G2 修订/);
  await root.locator("button[data-shell=close]").click();
}

// Independent sample from a local parts list. Last two widths differ by 0.01 mm.
export async function checkBusiness(root) {
  const input =
    "part,width_mm,tol_mm,offset_mm,min_gap_mm\nB01,43,0.2,0.2,0.5\nB02,44.2,0.2,0.2,0.5\nB03,44.21,0.2,0.2,0.5\n";
  const board = root.locator(".wb-current.r2");
  const transfer = board.locator('input[data-import="parts"]');
  if (!(await transfer.count()))
    await board.locator("[data-act=fit-panel][data-val=import]").click();
  await transfer.setInputFiles({
    name: "parts.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(input),
  });
  await board.locator(".gr-table").waitFor();
  assert.match(await board.innerText(), /2 \/ 3 件满足尺寸/);
  const select = async (i) => board.locator('[data-act=lot-row][data-val="' + i + '"]').click();
  await board.locator("[data-act=lot-only]").click();
  assert.equal(await board.locator(".gr-table tbody tr").count(), 1);
  await select(2);
  assert.match(await board.locator(".gr-fit").innerText(), /0\.495 mm/);
  assert.match(await board.locator(".gr-fit").innerText(), /两档均不足/);
  await board.locator("[data-act=lot-only]").click();
  await select(1);
  await board.locator('[data-act=fit-jaw][data-val="B"]').click();
  assert.match(await root.locator("#verdict").innerText(), /G2.*0\.5 mm.*达标/);
  await root.locator("[data-act=part][data-val=right]").click();
  const x = root.locator("input[data-act=place-x]");
  await x.fill("22");
  await x.press("Tab");
  assert.match(await root.locator("#verdict").innerText(), /干涉.*右 -0\.4 mm/);
  await root.locator("button[data-act=reset-part]").click();
  await root.locator("button[data-shell=export]").click();
  const file = root.locator("select[data-file-choice]");
  await file.selectOption("1");
  const output = root.locator("#output");
  const csv = await output.inputValue();
  assert.equal(csv.trim().split(/\r?\n/).length, 4);
  assert.match(csv, /B02,.*0\.5,.*G2,205/);
  assert.match(csv, /B03,.*0\.495,.*不匹配/);
  await file.selectOption("3");
  assert.match(await output.inputValue(), /[$]INSUNITS\n70\n4[\s\S]*AcDbLine/);
  await root.locator("dialog button[data-shell=close]").click();
  return { rows: 3, matched: 2, clearance: 0.495, interference: -0.4 };
}
