import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import inspection, { specimenImages } from "./r8.mjs";
import imageHashes from "./r8-images.json" with { type: "json" };

export async function check(root) {
  for (const [key, svg] of Object.entries(specimenImages())) {
    assert.equal(createHash("sha256").update(svg).digest("hex"), imageHashes[key]);
  }
  assert.notEqual(imageHashes["P16/05"], imageHashes["P17/05"]);
  const scope = root;
  const status = root.locator("#verdict");
  const choose = (value) => root.locator("select[data-case]").selectOption(String(value));
  const click = (value) => scope.locator(`button[data-val="${value}"]`).click();
  const visible = scope.locator(".r8-list button");
  const slider = scope.locator("[data-act=threshold][type=range]");
  const count = async () => (await scope.locator(".r8-matrix b").allTextContents()).map(Number);
  assert.deepEqual(await count(), [4, 1, 1, 6]);
  assert.match(await status.innerText(), /复检 5 件/);
  const lens = scope.locator(".r8-photo");
  const image = lens.locator("svg");
  const mark = scope.locator("[data-act=overlay]");
  assert.equal(await image.locator(".r8-mark").count(), 1);
  await mark.click();
  assert.equal(await image.locator(".r8-mark").count(), 0);
  await mark.click();
  await lens.press("Enter");
  const detail = await image.getAttribute("viewBox");
  assert.match(detail, /46 46$/);
  await lens.press("ArrowLeft");
  assert.notEqual(await image.getAttribute("viewBox"), detail);
  await lens.press("Enter");
  assert.equal(await image.getAttribute("viewBox"), "0 0 120 120");
  await scope.locator("[data-act=flag]").click();
  const filter = (key) => root.locator("select[data-act=filter]").selectOption(key);
  await root.locator("[data-act=annotate]").click();
  await lens.focus();
  await lens.press("ArrowRight");
  assert.match(await image.locator(".r8-pin").getAttribute("transform"), /translate\(83 86\)/);
  await root.locator("[data-act=kind]").selectOption("4");
  await root.locator("[data-act=x]").fill("84");
  await root.locator("[data-act=x]").press("Tab");
  await filter("tagged");
  assert.equal(await visible.count(), 1);
  await root.locator("button[data-shell=export]").click();
  assert.match(await root.locator("#output").inputValue(), /复查,点蚀,84,86,放行/);
  await root.locator('dialog [data-shell="close"]').click();
  await filter("all");
  await click("50");
  assert.deepEqual(await count(), [5, 0, 2, 5]);
  assert.match(await status.innerText(), /复检 7 件/);
  await filter("changes");
  assert.equal(await visible.count(), 2);
  assert.match(await visible.nth(0).innerText(), /05 · 0\.52/);
  assert.match(await visible.nth(1).innerText(), /07 · 0\.54/);
  await click("07");
  assert.equal(await image.locator(".r8-mark").count(), 0);
  await lens.click();
  assert.match(await lens.locator("svg").getAttribute("viewBox"), /46 46$/);
  await click("fp");
  assert.equal(await visible.count(), 2);
  await filter("all");
  await slider.press("ArrowRight");
  await slider.press("ArrowRight");
  assert.equal(await slider.inputValue(), "52");
  assert.match(await visible.nth(4).innerText(), /检出/);
  await slider.press("ArrowRight");
  assert.equal(await slider.inputValue(), "53");
  assert.match(await visible.nth(4).innerText(), /漏检/);
  await click("fn");
  assert.equal(await visible.count(), 1);
  assert.equal(await visible.getAttribute("data-val"), "05");
  assert.equal(await scope.locator("[data-act=flag]").getAttribute("aria-pressed"), "true");
  const batch = inspection.init();
  inspection.act(batch, "flag");
  inspection.act(batch, "threshold", "50");
  const { text } = inspection.export(batch);
  assert.equal(text.trim().split("\n").length, 13);
  assert.match(text, /P16\/05,.*局部点蚀,0\.52,0\.50,检出,.*复查/);
  assert.equal(text.split("\n").filter((row) => row.endsWith("送复检")).length, 7);
  await choose(1);
  await root.getByRole("button", { name: "保留草稿", exact: true }).click();
  assert.equal(await root.locator("select[data-case]").inputValue(), "0");
  assert.equal(await scope.locator("[data-act=flag]").getAttribute("aria-pressed"), "true");
  await choose(1);
  await root.locator('dialog [data-shell="confirm-reset"]').click();
  assert.match(await root.locator(".wb-properties").innerText(), /已标注 11\s*\/\s*12/);
  assert.equal(
    (await count()).reduce((a, b) => a + b),
    11,
  );
  await filter("na");
  assert.equal(await visible.getAttribute("data-val"), "12");
  assert.match(await status.innerText(), /不能判断全批/);
  await choose(2);
  const stale = inspection.export(inspection.init(2)).text;
  assert.match(stale, /P17\/05,.*未核验,未配对,0\.60,待核对/);
  assert.match(await status.innerText(), /05 号跨批次.*拒绝复用真值/);
  await filter("na");
  assert.equal(await visible.getAttribute("data-val"), "05");
  assert.match(await scope.locator(".r8-inspect").innerText(), /P17/);
  assert.doesNotMatch(await visible.innerText(), /0\.52/);
  assert.match(await visible.innerText(), /未配对/);
  await root.locator('button[data-shell="evidence"]').click();
  const explanation = await root.locator("dialog").innerText();
  assert(explanation.includes(imageHashes["P17/05"].slice(0, 12)));
  assert(explanation.includes(imageHashes["P16/05"].slice(0, 12)));
  await root.locator('button[data-shell="close"]').click();
}

export async function checkBusiness(root) {
  const status = root.locator("#verdict");
  const action = (name) => root.locator(`[data-act="qa-${name}"]`).first();
  const input = root.locator(".wb-current.r8 input[data-import=parts]");
  await root.locator("[data-act=qa-mode][data-val=pixels]").click();
  await root.locator(".qa-image svg").waitFor();
  assert.match(await status.innerText(), /3 张有候选/);
  assert.equal(await root.locator("[data-region=hit]").count(), 2);
  await action("accept").click();
  await action("level").fill("180");
  await action("level").press("Tab");
  await action("run").click();
  assert.match(await status.innerText(), /已复核 1\/5 张.*漏检 1 张/);
  await root.locator("button[data-shell=undo]").click();
  assert.match(await status.innerText(), /漏检 0 张/);
  const { default: sharp } = await import("sharp");
  const makePng = async (spot) => {
    const plate = sharp({ create: { width: 128, height: 96, channels: 3, background: "#d1d1d1" } });
    if (spot)
      plate.composite([
        {
          input: Buffer.alloc(6 * 4 * 3),
          raw: { width: 6, height: 4, channels: 3 },
          top: 54,
          left: 50,
        },
      ]);
    return {
      name: spot ? "test.png" : "gold.png",
      mimeType: "image/png",
      buffer: await plate.png().toBuffer(),
    };
  };
  await input.setInputFiles([await makePng(false), await makePng(true)]);
  await root.getByText("01 · gold.png", { exact: true }).waitFor({ state: "attached" });
  await action("reference").selectOption("0");
  await action("run").click();
  const proposal = root.locator("[data-region=hit]").first();
  assert.deepEqual(
    await proposal.evaluate((el) =>
      ["x", "y", "width", "height"].map((k) => Number(el.getAttribute(k))),
    ),
    [50, 54, 6, 4],
  );
  await action("accept").click();
  await action("kind").selectOption("2");
  const svg = root.locator(".qa-image svg");
  await svg.press("ArrowRight");
  await action("note").fill("复查定位");
  await action("note").press("Tab");
  assert.match(await status.innerText(), /已复核 1\/1 张.*漏检 0 张/);
  await root.locator("button[data-shell=export]").click();
  const output = root.locator("#output");
  assert.match(await output.inputValue(), /test\.png.*人工缺陷,1,复查定位/);
  await root.locator("select[data-file-choice]").selectOption("1");
  assert.match(await output.inputValue(), /算法候选,,50,54,6,4,24,209/);
  assert.match(await output.inputValue(), /采纳候选,点蚀,51,54,6,4/);
  await root.locator("dialog button[data-shell=close]").click();
  return { images: 2, region: [50, 54, 6, 4], manualX: 51, recalculatedMiss: 1 };
}
