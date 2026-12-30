import assert from "node:assert/strict";
import review from "./r10.mjs";

export async function check(root) {
  const scope = root;
  const status = root.locator("#verdict");
  const choose = (value) => root.locator("select[data-case]").selectOption(String(value));
  const click = (value) => scope.locator(`button[data-val="${value}"]`).click();
  const capture = () => scope.locator(".r10-canvas").innerHTML();
  const base = review.init();
  const track = () => review.export(base).text;
  assert.match(track(), /00:00:01,875 --> 00:00:02,167/);
  assert.match(track(), /越界.*20 px/);
  review.act(base, "peak", "800");
  assert.match(track(), /96 帧无越界/);
  review.act(base, "rhythm", "2");
  review.act(base, "mark");
  assert.match(track(), /入场再慢一些/);
  review.act(base, "peak", "820");
  assert.doesNotMatch(track(), /入场再慢一些/);
  assert.match(review.view(base).handoff, /标记.*800.*入场再慢一些/);
  assert.doesNotMatch(review.export(review.init(1)).text, /96 帧无越界/);
  assert.match(review.export(review.init(2)).text, /画幅不一致/);
  const eye = (id) => scope.locator(`[data-act=eye][data-val="${id}"]`);
  const layer = (id) => scope.locator(`[data-act=layer][data-val="${id}"]`);
  const field = (id) => scope.locator(`input[data-act="${id}"]`);
  const edit = async (id, value) => {
    await field(id).fill(value);
    await field(id).press("Tab");
  };
  const reset = () => scope.locator("[data-act=resetLayer]").click();
  await eye("timer").click();
  assert.doesNotMatch(await capture(), /r10-brass/);
  await eye("timer").click();
  await layer("timer").click();
  await edit("x", "629");
  assert.match(await capture(), /translate\(629 883\)/);
  await scope.locator(".r10-canvas").press("ArrowLeft");
  assert.equal(await field("x").inputValue(), "628");
  const format = scope.locator("select[data-act=format]");
  await format.selectOption("svg");
  await root.locator("[data-shell=export]").click();
  const frameSvg = await root.locator("#output").inputValue();
  assert.match(frameSvg, /translate\(628 883\)/);
  assert.doesNotMatch(frameSvg, /data-object|stroke-dasharray="22 17"/);
  await root.locator('button[data-shell="close"]').click();
  await format.selectOption("srt");
  await reset();
  await layer("caption").click();
  await edit("text", "<测&>");
  assert.match(await capture(), /&lt;测&amp;&gt;/);
  await edit("y", "1115");
  assert.match(await capture(), /translate\(820 1115\)/);
  await reset();
  await click("wide");
  assert.match(await scope.locator(".r10-right").innerText(), /横版原图层 · 仅作参考/);
  assert.match(await scope.innerText(), /竖版 · F45–F51/);
  const landscape = await capture();
  await click("tall");
  await click("800");
  assert.match(await status.innerText(), /96 帧无越界/);
  assert.match(await scope.locator(".r10-bounds").innerText(), /右 1000/);
  assert.match(await scope.innerText(), /原批注.*F45–F51/);
  await scope.locator("[data-act=rhythm]").selectOption("3");
  const marker = scope.locator("button[data-act=mark]");
  await marker.click();
  await root.locator('[data-shell="reset"]').click();
  await root.getByRole("button", { name: "保留草稿", exact: true }).click();
  assert.equal(await marker.getAttribute("aria-pressed"), "true");
  await click("next");
  assert.equal(await scope.locator("[data-act=frame]").inputValue(), "49");
  await scope.locator("[data-act=seek]").selectOption({ index: 1 });
  assert.equal(await scope.locator("[data-act=frame]").inputValue(), "48");
  await root.locator('[data-shell="handoff"]').first().click();
  const handoff = await root.locator("#handoff").inputValue();
  assert.match(handoff, /96 帧无越界/);
  assert.match(handoff, /增加字幕停留/);
  assert.match(handoff, /标记.*竖版 F48.*增加字幕停留/);
  await root.locator('[data-shell="close"]').click();
  await marker.click();
  assert.equal(await scope.locator("[data-act=seek] option").count(), 1);
  await click("wide");
  assert.equal(await capture(), landscape);
  await click("tall");
  await click("820");
  assert.match(await status.innerText(), /F45–F51.*7 帧越界.*20 px/);
  await scope.locator("[data-act=jump]").click();
  const frame = scope.locator("[data-act=frame]");
  assert.equal(await frame.inputValue(), "45");
  await click("prev");
  assert.match(await scope.innerText(), /恰好压线/);
  for (let i = 45; i <= 52; i++) {
    await click("next");
    assert.equal(await frame.inputValue(), String(i));
    const over = 20 - 5 * Math.abs(48 - i);
    assert.match(
      await scope.locator(".r10-right").innerText(),
      over ? new RegExp("超出 " + over + " px") : /恰好压线/,
    );
  }
  const play = scope.locator("[data-act=play]");
  await play.click();
  await scope.locator('[data-act=frame]:not([value="52"])').waitFor();
  await play.click();
  assert(+(await frame.inputValue()) > 52);
  await choose(1);
  assert.match(await status.innerText(), /中间 94 帧未核验/);
  assert.equal(await play.count(), 0);
  assert.equal(await marker.count(), 0);
  await click("95");
  assert.match(await scope.locator(".r10-canvas svg").getAttribute("aria-label"), /F95/);
  await choose(2);
  assert.match(await status.innerText(), /画幅不一致/);
  assert.equal(await scope.locator("[data-act=peak]").count(), 0);
  assert.match(await scope.locator(".r10-canvas svg").getAttribute("aria-label"), /横版/);
}

export async function checkBusiness(root) {
  const status = root.locator("#verdict");
  const action = (name) => root.locator(`[data-act="cut-${name}"]`).first();
  await root.locator("[data-act=cut-mode][data-val=subtitles]").click();
  await root.locator(".cut-monitor").waitFor();
  assert.match(await status.innerText(), /4 段字幕，1 段重叠，1 段越过片尾/);
  const issues = root.locator(".cut-issues");
  assert.match(await issues.innerText(), /重叠 240 ms/);
  assert.match(await issues.innerText(), /超片尾 170 ms/);
  await action("trim").click();
  assert.match(await status.innerText(), /0 段重叠，0 段越过片尾/);
  await root.locator("button[data-shell=undo]").click();
  assert.match(await status.innerText(), /1 段重叠，1 段越过片尾/);
  const source =
    "WEBVTT\n\n00:00.320 --> 00:01.440\n对齐画面\n\n00:01.320 --> 00:02.980\n保留字幕\n";
  const file = root.locator(".wb-current.r10 input[data-import=captions]");
  await file.setInputFiles({ name: "edit.vtt", mimeType: "text/vtt", buffer: Buffer.from(source) });
  await root.getByText("edit.vtt", { exact: true }).filter({ visible: true }).first().waitFor();
  assert.match(await status.innerText(), /2 段字幕，1 段重叠/);
  await action("trim").click();
  await action("rate").selectOption("25");
  await root.locator('[data-act=cut-step][data-val="1"]').click();
  assert.equal(await action("pos").inputValue(), "360");
  await action("offset").fill("-650");
  await action("offset").press("Tab");
  await action("offset-all").click();
  assert.match(await root.locator(".cut-view").innerText(), /平移后有字幕越出时间范围/);
  await action("offset").fill("50");
  await action("offset").press("Tab");
  await action("offset-all").click();
  await action("text").fill("在工作台校时");
  await action("text").press("Tab");
  await root.locator("button[data-shell=export]").click();
  const output = root.locator("#output");
  assert.match(await output.inputValue(), /00:00:00,370 --> 00:00:01,370\s*在工作台校时/);
  await root.locator("select[data-file-choice]").selectOption("1");
  assert.match(await output.inputValue(), /^WEBVTT[\s\S]*00:00:01\.370 --> 00:00:03\.030/);
  await root.locator("select[data-file-choice]").selectOption("2");
  assert.match(await output.inputValue(), /00:00:00\.370,00:00:01\.370,1000/);
  await root.locator("dialog button[data-shell=close]").click();
  return {
    rows: 2,
    correctedOverlapMs: 120,
    cutInMs: 370,
    frameStepMs: 40,
    formats: ["srt", "vtt", "csv"],
  };
}
