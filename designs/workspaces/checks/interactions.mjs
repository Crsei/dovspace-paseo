import { unzipSync, strFromU8 } from "fflate";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function exercise(p, slug) {
  const main = p.locator("main");
  const button = (name) => main.getByRole("button", { name, exact: true }).first();
  const click = (name) => button(name).click();
  const input = (name) => main.getByLabel(name, { exact: true }).first();
  const dialog = p.getByRole("dialog");
  const article = main.locator(".wr-article");
  const cell = (a) => main.locator('[data-table="0"] [data-cell="' + a + '"]');
  async function editCell(a, value) {
    await cell(a).dblclick();
    await input("Editing " + a).fill(value);
    await p.keyboard.press("Enter");
  }
  switch (slug) {
    case "docs-home": {
      await click("New doc");
      await input("Document title").fill("Release guide");
      await input("Owner").selectOption("Sam");
      await input("Document body").fill("Test note for this release");
      await click("Publish");
      await click("Close doc");
      await p.reload();
      await main.locator(".df-recent").getByText("Release guide", { exact: false }).first().click();
      assert.equal(await input("Document body").inputValue(), "Test note for this release");
      return "create and reopen document";
    }
    case "team-goals":
      await input("Goal status").selectOption("At risk · 0.4");
      await click("Risks");
      await click("Post update");
      await dialog.getByRole("textbox").fill("Inspect review times");
      await dialog.getByRole("button", { name: "Post update" }).click();
      await main.getByText("Inspect review times", { exact: true }).waitFor();
      return "update goal and post a risk";
    case "release-timeline":
      await main.getByPlaceholder("Find issues").fill("ADM-216");
      assert.equal(await main.locator(".pl-block").count(), 1);
      await input("Assignee").selectOption("You");
      await main.getByRole("switch").click();
      await main.getByPlaceholder("Add a subtask").fill("Review release notes");
      await p.keyboard.press("Enter");
      await main.getByText("Review release notes", { exact: true }).first().waitFor();
      return "filter issues, assign and add subtask";
    case "image-editor":
    case "image-studio":
    case "layer-painting":
    case "photo-development": {
      if (slug === "image-editor") {
        await click("Hide Skater");
        await button("Show Skater").waitFor();
      }
      if (slug === "photo-development") {
        await click("Presets");
        await click("Silver halide");
        await click("Library");
        assert.equal(await main.locator(".ph-gallery img").count(), 8);
        await click("Develop");
      }
      await click("Export");
      const event = p.waitForEvent("download");
      await dialog.getByText("Download PNG").click();
      const file = await event;
      const png = await readFile(await file.path());
      assert(png.length > 4096);
      assert.equal(png.subarray(1, 4).toString(), "PNG");
      return "export PNG and verify signature";
    }
    case "illustration-studio":
    case "vector-design":
    case "whiteboard":
    case "drawing-boards": {
      const zoom = main.locator('button[title="Reset zoom"]').first();
      const old = await zoom.innerText();
      await click("Zoom in");
      assert.notEqual(await zoom.innerText(), old);
      if (slug === "drawing-boards") {
        await click("New board");
        await dialog.getByRole("textbox").first().fill("Release review");
        await dialog.locator(".ws-primary").click();
        await main.getByText("Release review").first().waitFor();
      }
      return "zoom board";
    }
    case "garment-design": {
      await click("Colour");
      await main.getByRole("button", { name: /Sage/ }).first().click();
      const event = p.waitForEvent("download");
      await click("Export tech pack");
      const file = await event;
      assert((await readFile(await file.path())).length > 100);
      return "recolor and export tech pack";
    }
    case "design-studio":
    case "interface-design":
      await click("Present");
      await main.locator(".ds-present").waitFor();
      return "open presentation preview";
    case "editorial-layout":
      await click("Next spread");
      assert(await button("Previous spread").isEnabled());
      return "move to next spread";
    case "social-design":
      await click("Open personal notes");
      await dialog.getByRole("textbox").fill("Use a square crop");
      await dialog.locator(".ws-primary").click();
      return "edit design notes";
    case "website-editing": {
      await click("Split");
      const field = input("Website source");
      const content = await field.inputValue();
      await field.fill(content.replace(/<h1>[^<]+/, "<h1>Studio demo"));
      const frame = main.frameLocator("iframe");
      await frame.getByText("Studio demo", { exact: false }).first().waitFor();
      await click("Preview");
      await click("Export website");
      const event = p.waitForEvent("download");
      await dialog.getByText(/Export all pages/).click();
      const file = await event;
      const pages = unzipSync(await readFile(await file.path()));
      assert.equal(Object.keys(pages).filter((k) => k.endsWith(".html")).length, 4);
      assert.match(strFromU8(pages["index.html"]), /Studio demo/);
      return "edit HTML, verify preview and export four-page ZIP";
    }
    case "presentation":
    case "slide-studio": {
      await click("Select slide 2");
      assert.equal(await button("Select slide 2").getAttribute("aria-pressed"), "true");
      await click("Present");
      const player = p.locator(".sl-player");
      await player.waitFor();
      await player.getByRole("button", { name: "Next slide", exact: true }).click();
      await p.keyboard.press("Escape");
      await player.waitFor({ state: "hidden" });
      return "choose slide, present, advance and exit";
    }
    case "video-editing": {
      const clips = main.locator(".tl-clip");
      const count = await clips.count();
      await click("File");
      await p.getByRole("menuitem", { name: "Add studio tour" }).click();
      assert.equal(await clips.count(), count + 1);
      await main.locator('video[src*="studio.webm"]').first().waitFor({ state: "attached" });
      await p.waitForFunction(
        () => document.querySelector('video[src*="studio.webm"]')?.videoWidth === 960,
      );
      return "add and decode Studio tour";
    }
    case "short-form": {
      await input("Caption 1").fill("Launch today");
      const event = p.waitForEvent("download");
      await click("Export SRT");
      const file = await event;
      const text = await readFile(await file.path(), "utf8");
      assert.match(text, /Launch today/);
      assert.match(text, /00:00:/);
      return "edit caption and read SRT";
    }
    case "transcript-editor": {
      const remove = main.getByRole("button", { name: "Remove from reel", exact: true });
      const reel = main.locator(".tl-reel-item");
      const before = await reel.count();
      await remove.last().click();
      assert.equal(await reel.count(), before - 1);
      return "remove transcript from reel";
    }
    case "review": {
      const buttons = main.getByRole("button", { name: "Resolve", exact: true });
      const before = await buttons.count();
      await buttons.first().click();
      assert.equal(await buttons.count(), before - 1);
      await input("Compare").selectOption({ index: 1 });
      return "resolve a comment and compare versions";
    }
    case "colour-grading": {
      await click("Monochrome");
      const compare = button("Before and after");
      const before = await compare.getAttribute("aria-pressed");
      await compare.click();
      assert.notEqual(await compare.getAttribute("aria-pressed"), before);
      return "apply look and open comparison";
    }
    case "audio-editing": {
      const mute = button("Mute Narration");
      const initial = await mute.getAttribute("aria-pressed");
      await mute.click();
      assert.notEqual(await mute.getAttribute("aria-pressed"), initial);
      return "toggle narration channel";
    }
    case "mastering":
      await click("Next track");
      await click("Release");
      await main.locator(".au-release").waitFor();
      return "change track and inspect release";
    case "music-studio":
      await click("Notes");
      await main.locator(".au-piano").waitFor();
      return "open piano roll";
    case "recording-studio":
      await click("New scene");
      await dialog.getByRole("textbox").first().fill("Desktop walkthrough");
      await dialog.getByRole("button", { name: "Create scene" }).click();
      await main.getByText("Desktop walkthrough", { exact: false }).first().waitFor();
      return "create recording scene";
    case "word-processor":
      await click("Resolve comment");
      await click("Review");
      await click("Accept changes");
      assert.equal(await article.locator("del,ins").count(), 0);
      return "resolve and accept";
    case "document-editor":
      await click("New document");
      await p.keyboard.type("Doc test");
      assert.match(await article.innerText(), /Doc test/);
      await click("Publish");
      return "new draft and publish";
    case "document-editing": {
      const heading = article.locator("h1").first();
      const old = await heading.innerText();
      await click("Use a stronger headline");
      await click("Apply");
      assert.notEqual(await heading.innerText(), old);
      return "apply headline suggestion";
    }
    case "collaborative-document":
      await click("Save version");
      assert.equal(await main.locator(".wr-team .wr-version-row").count(), 3);
      return "create version";
    case "wiki-editor":
      await click("Rolling back");
      await click("New page in Support");
      assert(!/Rolling back/.test(await article.innerText()));
      return "jump to section and create page";
    case "notebook":
    case "minimal-notebook":
    case "knowledge-pages":
    case "knowledge-pages-3":
    case "linked-notes": {
      const linked = slug === "linked-notes";
      if (linked) await click("New note");
      const title = input(linked ? "Note title" : "Page title");
      await title.fill(slug + " example");
      await title.blur();
      await p.reload();
      assert.equal(await title.inputValue(), slug + " example");
      return "edit title and reload";
    }
    case "contract-redlines":
      await click("Accept");
      await main.getByText("10 open changes").waitFor();
      await click("Undo");
      await main.getByText("11 open changes").waitFor();
      return "accept and undo redline";
    case "agreement-preparation":
      await click("Add signature field");
      await main
        .locator(".lg-stack .lg-page")
        .first()
        .click({ position: { x: 225, y: 302 } });
      await main.getByText(/21 fields across 4 pages/).waitFor();
      return "place signature field";
    case "pdf-workbench":
      await click("Text");
      await main
        .locator(".lg-stack .lg-page")
        .first()
        .click({ position: { x: 120, y: 102 } });
      await dialog.locator("textarea").fill("New annotation");
      await dialog.getByRole("button", { name: "Apply" }).click();
      await main.locator(".lg-stack").getByText("New annotation").first().waitFor();
      return "add text annotation";
    case "spreadsheet":
      await editCell("D13", "120000");
      assert.equal(await cell("G13").innerText(), "$404,000");
      await click("Undo");
      assert.equal(await cell("G13").innerText(), "$408,000");
      await editCell("A5", "=IF(1>0,SUM(2,3),8)");
      assert.equal(await cell("A5").innerText(), "5");
      return "formula and undo";
    case "spreadsheet-workbench":
      await click("Assumptions");
      await editCell("B2", "250");
      await click("Revenue");
      assert.equal(await cell("C5").innerText(), "$350,000");
      return "cross-sheet calculation";
    case "sheet-canvas":
      await click("Add table");
      assert.equal(await main.locator(".sh-grid-wrap").count(), 4);
      return "create table";
    case "database-studio":
      await click("UK Customer Accounts");
      assert.equal(await main.locator(".rec-record").count(), 4);
      return "filter customer accounts";
    case "release-overview":
    case "owner-list":
      await click("Document editor");
      await dialog.getByLabel("Screen", { exact: true }).fill("Editor test");
      await dialog.getByRole("button", { name: "Save changes" }).click();
      await button("Editor test").waitFor();
      return "modify a grouped record";
    case "onboarding-tracker":
      await main.getByLabel("Complete", { exact: true }).last().check();
      assert.match(await main.locator(".rec-summary").innerText(), /50%/);
      return "calculate completion";
    case "sales-pipeline":
    case "roadmap-base":
      await main.locator(".rec-record .rec-cell").first().dblclick();
      await p.keyboard.press("Control+a");
      await p.keyboard.type("New demo");
      await p.keyboard.press("Enter");
      await p.reload();
      await main.getByText("New demo").first().waitFor();
      return "edit grid and reload";
    case "motion-design":
    case "vector-animation": {
      await click("Next frame");
      const frame = +(await input("Current frame").inputValue());
      assert.equal(frame, slug === "motion-design" ? 73 : 55);
      const count = await main.locator(".an-bar").count();
      await click("Duplicate layer");
      assert.equal(await main.locator(".an-bar").count(), count + 1);
      await click("Create tween");
      await click("Export");
      const completed = p.waitForEvent("download");
      await dialog.getByText("Export animation", { exact: false }).click();
      const file = await completed;
      const svg = await readFile(await file.path(), "utf8");
      assert.match(svg, /animateTransform/);
      return "animate duplicate and export SVG";
    }
    case "3d-modeling": {
      const items = main.locator(".sc-object");
      const count = await items.count();
      await main.getByText("Duplicate", { exact: true }).first().click();
      assert.equal(await items.count(), count + 1);
      return "duplicate camera part";
    }
    case "3d-editor":
    case "radial-scene":
      await click("Play animation");
      await button("Pause").waitFor();
      await p.waitForTimeout(350);
      await click("Pause");
      await button("Play animation").waitFor();
      return "start and pause animation";
    case "game-scene":
      await main
        .locator(".ws-header-actions")
        .getByRole("button", { name: "Play", exact: true })
        .click();
      await main.locator(".sc-score").waitFor();
      await p.keyboard.press("w");
      return "enter play mode";
    case "terrain-editor": {
      const nodes = main.locator(".sc-nodes button");
      const count = await nodes.count();
      await main
        .getByRole("button", { name: /Volcano/ })
        .first()
        .click();
      assert.equal(await nodes.count(), count + 1);
      return "add terrain node";
    }
    default:
      return "";
  }
}
