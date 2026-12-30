// Run node checks/compare/timeline.mjs against the local preview.
import { chromium } from "playwright";
import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch(
  existsSync("/usr/bin/google-chrome") ? { channel: "chrome" } : {},
);
const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
p.setDefaultTimeout(6500);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const button = (name) => p.getByRole("button", { name, exact: true }).first();
const click = (name) => button(name).click();
const field = (name) => p.getByLabel(name, { exact: true }).first();
const popup = p.getByRole("dialog");
const choose = async (group, name) => {
  await click(group);
  await p.getByRole("menuitem", { name, exact: true }).first().click();
};
const save = async (action) => {
  const [file] = await Promise.all([p.waitForEvent("download"), action()]);
  const data = readFileSync(await file.path());
  console.log(file.suggestedFilename(), data.length);
  assert(data.length);
  return data;
};
const load = async (label, name, buffer) => {
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"), choose("File", label)]);
  await chooser.setFiles({ name, buffer, mimeType: "application/json" });
};
async function drag(node) {
  const bounds = await node.boundingBox();
  assert(bounds);
  await p.mouse.move(bounds.x + bounds.width * 0.45, bounds.y + bounds.height * 0.5);
  await p.mouse.down();
  await p.mouse.move(bounds.x + bounds.width * 0.75, bounds.y + bounds.height * 0.75, { steps: 5 });
  await p.mouse.up();
}
const local = process.env.WORKSPACE_URL || "http://127.0.0.1:4176";
const routes = {
  async "video-editing"() {
    await click("Next frame");
    await click("00:00:02:13");
    await field("Timecode").fill("00:00:03:07");
    await click("Apply");
    assert.equal(await p.locator(".tl-time").innerText(), "00:00:03:07");
    await choose("More", "Split at playhead");
    assert.equal(await p.locator(".tl-clip").count(), 14);
    await click("Undo");
    await click("Program");
    await field("Preview quality").selectOption("640");
    await click("Mute monitoring");
    await save(() => click("Save frame"));
    await p.keyboard.press("Escape");
    await click("Media");
    await field("Source playhead").press("ArrowRight");
    await click("Mark in");
    await click("Insert");
    assert.equal(await p.locator(".tl-clip").count(), 15);
    await click("Undo");
    await click("Media");
    await click("Connect");
    assert.equal(await p.locator(".tl-clip").count(), 14);
    await choose("File", "Add studio tour");
    await p.waitForFunction(() => document.querySelector("video")?.videoWidth === 960);
    await click("Play");
    await click("Pause");
  },
  async "short-form"() {
    await field("Safe area guide").selectOption("Instagram Reels");
    assert.equal(await p.locator(".tl-guide").getAttribute("data-format"), "Instagram Reels");
    await click("Transitions");
    await click("Dissolve all 6");
    await click("Next edit");
    await click("Captions");
    await field("Caption 1").fill("A new caption");
    assert.match(String(await save(() => click("Export SRT"))), /A new caption/);
    const [chooser] = await Promise.all([p.waitForEvent("filechooser"), click("Import SRT")]);
    await chooser.setFiles({
      name: "captions.srt",
      mimeType: "text/plain",
      buffer: Buffer.from("1\n00:00:01,000 --> 00:00:02,000\nImported\n"),
    });
    await p.waitForFunction(
      () => document.querySelector('[aria-label="Caption 1"]')?.value === "Imported",
    );
    await click("Text");
    await click("Hook");
  },
  async review() {
    await click("Resolve");
    assert.equal(await p.getByRole("button", { name: "Resolve", exact: true }).count(), 3);
    await field("Compare").selectOption("Wipe");
    await drag(field("Wipe position"));
    assert(+(await field("Wipe position").inputValue()) > 60);
    await click("Mark in");
    await click("Next frame");
    await click("Mark out");
    await click("Draw on the frame");
    await drag(p.locator(".tl-compare svg"));
    await p.getByPlaceholder("Leave a note on this moment").fill("Local draw check");
    await click("Comment");
    await click("V1 Assembly");
    assert.match(await p.locator(".tl-time").innerText(), /00:28:00/);
    assert(!(await p.getByText("Local draw check").count()));
    await click("V3 Final cut");
    await click("Changes");
    await click("Approve all");
    assert.match(await p.locator(".tl-replies").innerText(), /11 approved/);
    for (const option of ["Export notes (CSV)", "Export notes (TXT)", "Export markers (EDL)"])
      assert.match(String(await save(() => choose("File", option))), /Local draw check/);
    const project = await save(() => choose("File", "Save review"));
    assert(JSON.parse(project).notes.find((n) => n.body === "Local draw check").points);
    await load("Open review…", "review.json", project);
  },
  async "transcript-editor"() {
    await click("Edit Blank file pain highlight");
    await field("Note").fill("Local tag note");
    await p.keyboard.press("Escape");
    await click("New tag");
    await field("Tag name").fill("Temporary");
    await click("indigo");
    await click("Add tag");
    await click("Edit Temporary");
    await click("Delete");
    await click("Next clip");
    await p.keyboard.press("j");
    const csv = await save(() => choose("File", "Export edit decision list CSV"));
    assert.match(String(csv), /Local tag note/);
    await save(() => choose("File", "Export reel transcript TXT"));
    await click("Remove from reel");
    assert.equal(await p.locator(".tl-reel-item").count(), 7);
    await p.keyboard.press("Control+f");
    await p.getByPlaceholder("Search all").fill("pricing");
    assert(await p.locator(".tl-lines article").count());
  },
  async "colour-grading"() {
    await click("Monochrome");
    await click("Before and after");
    await drag(field("Graded frame"));
    await field("Scope 1").selectOption("Histogram");
    await choose("Edit", "Copy grade");
    await click("Next shot");
    assert.match(await p.locator(".tl-player time").innerText(), /00:05:12/);
    await choose("Edit", "Paste grade");
    assert.equal(await field("Saturation value").inputValue(), "0");
    await click("Save as a look");
    await field("Name").fill("Local look");
    await click("Save look");
    await click("Export");
    const file = await save(() =>
      popup.getByRole("button", { name: "Export", exact: true }).click(),
    );
    assert.equal(String(file).trim().split("\n").length, 17 ** 3 + 4);
    await click("Export");
    await popup.locator("select").selectOption("video/webm;codecs=vp8");
    await popup.getByRole("button", { name: "Export", exact: true }).click();
    await p.waitForFunction(() => document.querySelector("progress")?.value > 0.25);
    const webm = await save(() => click("Finish at this frame"));
    assert.equal(webm.readUInt32BE(), 0x1a45dfa3);
    const project = await save(() => choose("File", "Save grade"));
    await click("Reset this shot");
    await load("Open grade…", "grades.json", project);
    await p.waitForFunction(
      () => document.querySelector('[aria-label="Saturation value"]')?.value === "0",
    );
  },
};
try {
  for (const [slug, run] of Object.entries(routes)) {
    if (process.argv[2] && !process.argv.slice(2).includes(slug)) continue;
    console.log(slug);
    try {
      await p.goto(local + "/workspaces/" + slug, {
        waitUntil: "domcontentloaded",
        timeout: 30000,
      });
      await p.locator(".tl").first().waitFor();
      await run();
      console.log("OK");
    } catch (e) {
      console.error(e);
      errors.push(slug + " failed");
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
