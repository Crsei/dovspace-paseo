import assert from "node:assert/strict";
export async function check(root) {
  const board = root.locator(".r6");
  const act = (k, v = "") =>
    board.locator(`button[data-act="${k}"]${v ? '[data-val="' + v + '"]' : ""}`).click();
  const verdict = () => root.locator("#verdict").innerText();
  const clock = board.locator("input[data-act=time]");
  const sample = root.locator("select[data-case]");
  const model = board.locator(".me-canvas");
  assert.equal(await model.count(), 1);
  const layer = (key, id) => root.locator(`button[data-act="${key}"][data-val="${id}"]`).click();
  const selected = root.locator('.me-tree [data-act="part"][aria-pressed=true]');
  assert.equal(await selected.getAttribute("data-val"), "j2");
  await layer("fold", "tool");
  assert.equal(await root.locator('.me-tree [data-act="part"]').count(), 5);
  await layer("fold", "tool");
  await layer("visible", "j2");
  assert.equal(await root.locator(".me-layer[data-muted=true]").count(), 5);
  await layer("visible", "j2");
  await layer("part", "tool");
  const height = root.locator('input[data-act="place-z"]');
  assert.equal(await height.inputValue(), "100");
  await root.locator('[data-act="joint-tool"]').fill("80");
  assert.equal(await height.inputValue(), "80");
  assert.match(await verdict(), /试调/);
  await root.locator('[data-act="reset-part"]').click();
  assert.equal(await height.inputValue(), "100");
  await layer("space", "world");
  const x = root.locator('input[data-act="place-x"]');
  const y = root.locator('input[data-act="place-y"]');
  const heldY = await y.inputValue();
  await x.fill("170");
  await x.press("Tab");
  assert.equal(await x.inputValue(), "170");
  assert.equal(await y.inputValue(), heldY);
  await root.locator('[data-act="restore-scene"]').click();
  assert.doesNotMatch(await verdict(), /试调/);
  // Keys affect C only. Deleting them restores both the original path and
  // the ability to review the recorded sample without edited coordinates.
  await act("keys");
  await clock.fill("300");
  await root.locator('[data-act="put-key"]').click();
  await root.locator('[data-act="joint-tool"]').fill("92");
  await clock.fill("500");
  await root.locator('[data-act="joint-tool"]').fill("84");
  await clock.fill("400");
  assert(Math.abs(Number(await height.inputValue()) - 88) < 0.2);
  assert.equal(await board.locator(".rt-key").count(), 2);
  await act("config", "D");
  assert.equal(await board.locator(".rt-key").count(), 0);
  await act("config", "C");
  await root.locator('[data-shell="export"]').click();
  assert.match(
    await root.locator("#output").inputValue(),
    /for t in \[300,500\]:[\s\S]*timeline_markers/,
  );
  await root.locator("button[data-shell=close]").click();
  for (const t of ["300", "500"]) {
    await act("jump-key", t);
    assert.equal(await clock.inputValue(), t);
    await root.locator('[data-act="delete-key"]').click();
  }
  await act("keys");
  await act("peak");
  assert.doesNotMatch(await verdict(), /试调/);
  await board.locator("select[data-act=view]").selectOption("top");
  await act("view", "in");
  const zoomed = await model.evaluate((canvas) => canvas.toDataURL());
  await act("view", "fit");
  assert.notEqual(await model.evaluate((canvas) => canvas.toDataURL()), zoomed);
  await act("config", "A");
  assert.equal(await model.count(), 0);
  assert.match(await verdict(), /未提供轨迹/);
  await act("config", "D");
  await act("peak");
  assert.match(await verdict(), /D.*0\.7 mm.*1,080 ms.*缺.*联测/);
  assert.equal(await clock.inputValue(), "720");
  const exportFile = () => root.locator('[data-shell="export"]').click();
  await exportFile();
  const script = await root.locator("#output").inputValue();
  assert.match(script, /scene.frame_start, scene.frame_end = 1, 217/);
  assert.match(script, /scene\.frame_set\(145\)/);
  await root.locator("button[data-shell=close]").click();
  await act("config", "C");
  assert.equal(await clock.inputValue(), "680");
  await act("prev");
  assert.equal(await clock.inputValue(), "675");
  await act("next");
  await act("peak");
  assert.match(await verdict(), /C.*1\.6 mm.*超限/);
  assert.match(await board.innerText(), /680 ms/);
  await board.locator("details summary").click();
  assert.match(await board.innerText(), /630–730 ms/);
  await layer("part", "j1");
  assert.match(await board.locator(".me-caption").innerText(), /J1.*1\.600 mm/);
  await board.locator(".rt-xy").waitFor();
  await board.locator("details summary").click();
  await clock.press("Home");
  assert.equal(await clock.inputValue(), "0");
  const atStart = await model.evaluate((canvas) => canvas.toDataURL());
  await clock.press("End");
  assert.notEqual(await model.evaluate((canvas) => canvas.toDataURL()), atStart);
  await clock.press("Home");
  await act("play");
  await board.locator('[data-act="play"][aria-pressed="true"]').waitFor();
  await board.locator('[data-act="time"]:not([value="0"])').waitFor();
  await act("play");
  assert(Number(await clock.inputValue()) > 0);
  await sample.selectOption("1");
  assert.match(await verdict(), /缺段/);
  assert.doesNotMatch(await verdict(), /达标/);
  assert.ok(await board.locator('button[data-act="peak"]').isDisabled());
  await sample.selectOption("2");
  assert.match(await verdict(), /185 g.*205 g/);
  assert.doesNotMatch(await verdict(), /达标/);
  await sample.selectOption("3");
  assert.match(await verdict(), /坐标变换/);
  assert.equal(await board.locator(".motion-error").count(), 0);
  await exportFile();
  assert.equal(await root.locator("#output").count(), 0);
  assert.match(await root.locator("dialog").innerText(), /坐标变换/);
  await root.locator("button[data-shell=close]").click();
}

// Analytic motion test. At 100 mm/s and tau = 2 ms the steady-state
// vertical lag approaches 0.2 mm. The 50% run exceeds the 300 ms cycle,
// the last two exceed 105 mm/s, and the fastest acceptable run is 100%.
export async function checkBusiness(root) {
  const board = root.locator(".wb-current.r6");
  const file = board.locator('input[data-import="trajectory"]');
  const path = "ms,x_mm,y_mm,z_mm\n0,90,70,50\n100,90,70,60\n200,90,70,70\n";
  await file.setInputFiles({
    name: "vertical.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(path),
  });
  await board.locator(".rt-snapshot").waitFor();
  await board.locator("[data-act=lab-panel][data-val=profile]").click();
  async function set(name, value) {
    const target = board.locator('input[data-act="lab-' + name + '"]');
    await target.fill(String(value));
    await target.press("Tab");
  }
  for (const [key, value] of Object.entries({
    speed: 100,
    tau: 2,
    slow: 50,
    fast: 150,
    count: 5,
    errorLimit: 0.35,
    cycleLimit: 300,
    speedLimit: 105,
  }))
    await set(key, value);
  await board.locator("[data-act=lab-scan]").click();
  const best = board.locator("[data-act=lab-best]");
  await best.waitFor({ timeout: 35000 });
  const report = await board.locator(".rt-form").innerText();
  assert.match(report, /40% 通过/);
  assert.match(report, /100% · 200 ms/);
  assert.equal(await board.locator(".rt-summary tbody tr").count(), 5);
  await board.locator('[data-act=lab-row][data-val="0"]').click();
  assert.match(await root.locator("#verdict").innerText(), /0\.1 mm.*400 ms.*节拍超限/);
  await board.locator(".rt-issues button").first().click();
  assert.equal(await board.locator("input[data-act=time]").inputValue(), "400");
  await best.click();
  assert.match(await root.locator("#verdict").innerText(), /0\.2 mm.*200 ms.*四项满足/);
  await root.locator("button[data-shell=export]").click();
  const selector = root.locator("select[data-file-choice]"),
    output = root.locator("#output");
  assert.match(await output.inputValue(), /scene\.frame_start, scene\.frame_end = 1, 41/);
  await selector.selectOption("1");
  const rows = (await output.inputValue()).trim().split(/\r?\n/);
  assert.equal(rows.length, 42);
  assert.equal(rows.at(-1), "200,90,70,70,90,70,69.8");
  await selector.selectOption("3");
  const scan = (await output.inputValue()).trim().split(/\r?\n/);
  assert.equal(scan.length, 6);
  assert.match(scan[1], /50,2,400,0\.1,.*节拍/);
  assert.match(scan[3], /100,2,200,0\.2,.*通过/);
  await root.locator("dialog button[data-shell=close]").click();
  return { total: 5, passed: 2, peak: 0.2, fastest: 100, cycle: 200 };
}
