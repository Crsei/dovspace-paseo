import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import { unzipSync, strFromU8 } from "fflate";

const origin = new URL(process.env.WS_URL || "http://127.0.0.1:4176");
if (!["localhost", "127.0.0.1"].includes(origin.hostname)) throw Error("Use the local showcase");
const browser = await chromium.launch({
  channel: fs.existsSync("/usr/bin/google-chrome") ? "chrome" : undefined,
});
try {
  for (const slug of ["presentation", "slide-studio"]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 940 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin.origin + "/workspaces/" + slug, { waitUntil: "domcontentloaded" });
    const button = (name) => page.getByRole("button", { name, exact: true }).first();
    const click = (name) => button(name).click();
    const menu = (name) => page.getByRole("menuitem", { name, exact: true }).click();
    const choose = async (name, option) => {
      await click(name);
      await menu(option);
    };
    const title = page.locator(".sl-paper");
    const studio = slug === "slide-studio";
    const length = studio ? 13 : 6;
    await title.waitFor();
    for (let i = 1; i <= length; i++) {
      const thumb = button("Select slide " + i);
      await thumb.click();
      assert.equal(await thumb.getAttribute("aria-pressed"), "true");
    }
    await click("Select slide 1");
    if (studio) {
      await click("File");
      await click("Back");
      await click("Insert");
      await click("Table");
      await click("3 by 4 table");
      assert.match(await title.innerText(), /Col 3/);
      for (const option of ["Column", "Bar", "Line", "Area", "Pie", "Doughnut"]) {
        await choose("Chart", option);
        assert.match(await title.innerText(), /Licences sold/);
        await page.keyboard.press("Delete");
      }
      await choose("Shapes", "Star");
      await click("Home");
      await choose("Arrange", "Rotate Right 90°");
      assert.match(await title.locator(".sl-node").last().getAttribute("transform"), /rotate\(90/);
      await click("Animations");
      await click("Fly In");
      await click("Preview");
      await title.locator('[data-effect="Fly In"]').waitFor({ state: "attached" });
      await click("Transitions");
      await click("Split");
      await click("Apply To All");
      await click("Slide Show");
      await click("Presenter View");
      await page.locator(".sl-presenter aside").waitFor();
      await click("Black Screen");
      await page.locator(".sl-black").waitFor();
      await click("Black Screen");
      await click("End Slide Show");
    } else {
      await click("Tighten the headline");
      await click("Discard");
      await page.getByLabel("Ask about this slide").fill('Use "New title"');
      await click("Send message");
      await click("Keep changes");
      assert.match(await title.innerText(), /New title/);
      await choose("Presentation tools", "Insert");
      await menu("Text box");
      await page.getByLabel("Object text").fill("Editable");
      await click("Align Center");
      assert.match(await title.innerText(), /Editable/);
      await choose("Presentation tools", "Design");
      await menu("Warm gray background");
      assert.equal(await title.locator("rect").first().getAttribute("fill"), "#e7e5e4");
    }
    const [file] = await Promise.all([
      page.waitForEvent("download", { timeout: 60000 }),
      choose("Export", "PowerPoint (.pptx)"),
    ]);
    const buffer = fs.readFileSync(await file.path());
    const archive = unzipSync(buffer);
    const model = JSON.parse(strFromU8(archive["workspace.deck.json"]));
    assert.equal(model.slides.length, length);
    for (let i = 1; i <= length; i++) {
      assert.ok(archive["ppt/slides/slide" + i + ".xml"]);
      assert.ok(archive["ppt/notesSlides/slide" + i + ".xml"]);
      assert.equal(strFromU8(archive["ppt/media/slide" + i + ".png"].subarray(1, 4)), "PNG");
    }
    await click("Select slide 2");
    await page.locator('input[accept*=".pptx"]').setInputFiles({
      name: file.suggestedFilename(),
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      buffer,
    });
    await page
      .locator('.sl-thumb button[aria-pressed=true][aria-label="Select slide 1"]')
      .waitFor();
    assert.match(await title.innerText(), studio ? /Col 3/ : /Editable/);
    await click("Present");
    await click("Next slide");
    await click("Previous slide");
    await page.keyboard.press("Escape");
    await page.locator(".sl-player").waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
    console.log(slug, length, "slides, editing, PPTX round trip and playback passed");
    await page.close();
  }
} finally {
  await browser.close();
}
