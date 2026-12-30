// Run with the standalone demo server on WS_URL (defaults to localhost:4176).
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import { unzipSync, strFromU8 } from "fflate";

const browser = await chromium.launch(
  fs.existsSync("/usr/bin/google-chrome") ? { channel: "chrome" } : {},
);
const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(9000);
const by = (name) => p.getByRole("button", { name, exact: true }).first();
const click = (name) => by(name).click();
const menu = (name) => p.getByRole("menuitem", { name, exact: true }).click();
const article = p.locator(".wr-article"),
  dialog = p.getByRole("dialog");
const slugs = process.argv.slice(2);
try {
  for (const slug of slugs.length
    ? slugs
    : [
        "word-processor",
        "document-editor",
        "collaborative-document",
        "wiki-editor",
        "document-editing",
      ]) {
    await p.goto((process.env.WS_URL || "http://127.0.0.1:4176") + "/workspaces/" + slug, {
      waitUntil: "domcontentloaded",
    });
    await article.waitFor({ timeout: 13000 });
    await p.evaluate(() => document.fonts.ready);

    if (slug === "word-processor") {
      await click("Review");
      await click("Reviewing Pane");
      assert.equal(await p.locator(".wr-change-list article").count(), 5);
      await click("Accept");
      assert.equal(await p.locator(".wr-change-list article").count(), 4);
      await click("Accept changes");
      assert.equal(await p.locator(".wr-change-list article").count(), 0);
      await click("View");
      await click("Navigation Pane");
      await p.getByLabel("Search document").fill("launch");
      await click("Next result");
      assert.equal((await p.evaluate(() => getSelection().toString())).toLowerCase(), "launch");
      await click("Home");
      await click("Replace");
      await dialog.getByLabel("Find what").fill("launch");
      await dialog.getByLabel("Replace with").fill("rollout");
      await click("Replace all");
      assert.ok((await article.innerText()).includes("rollout"));
      await click("Close");
      const download = p.waitForEvent("download");
      await click("Export");
      const d = await download,
        path = await d.path();
      assert(d.suggestedFilename().endsWith(".docx"));
      assert(strFromU8(unzipSync(fs.readFileSync(path))["word/document.xml"]).includes("rollout"));
      await p
        .locator("input[type=file]")
        .first()
        .setInputFiles({
          name: "new.docx",
          buffer: fs.readFileSync(path),
          mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        });
      await p.locator(".wr-name").filter({ visible: true }).waitFor();
      await p.waitForFunction(() => document.querySelector(".wr-name")?.value === "new");
      assert.ok((await article.innerText()).includes("rollout"));
      assert((await article.locator("table").count()) >= 1);
    } else if (slug === "document-editor") {
      await click("New document");
      assert.equal((await article.innerText()).trim(), "");
      await p.keyboard.type("Sample draft");
      assert.ok((await article.innerText()).includes("Sample draft"));
      await click("Publish");
      await by("Published").waitFor();
      await article.click();
      await click("Table");
      await article.locator("table").waitFor();
      await article.locator("td").first().click();
      await p.keyboard.press("Tab");
      await click("Add row below");
      assert.equal(await article.locator("tr").count(), 4);
      await click("Add column after");
      assert.equal(await article.locator("tr").first().locator("th,td").count(), 4);
      await click("Delete row");
      await click("Delete column");
      await click("Delete table");
      assert.equal(await article.locator("table").count(), 0);
      await article.locator("p").first().dblclick();
      await click("Link");
      await dialog.getByLabel("Link address").fill("https://example.org");
      await click("Insert");
      assert((await article.locator("a").count()) > 0);
    } else if (slug === "collaborative-document") {
      await click("Go offline");
      await article.locator("h1").click();
      await p.keyboard.type("Alpha");
      await click("Save version");
      assert.equal(await p.locator(".wr-version-row").count(), 3);
      await p.getByRole("button", { name: "Restore", exact: true }).last().click();
      assert.equal(await p.locator(".wr-version-row").count(), 4);
      assert.equal(await article.locator("table").count(), 0);
      await click("Reconnect");
      await click("People");
      await click("Go to Maya Chen");
    } else if (slug === "wiki-editor") {
      const count = await article.locator("p").count();
      await article.locator("p").first().hover();
      await click("Block actions, or drag to move");
      await menu("Duplicate");
      assert.equal(await article.locator("p").count(), count + 1);
      await article.locator("p").first().dblclick();
      await click("Bold");
      await click("New page in Support");
      await p.keyboard.type("Sample guide");
      await p.getByText("Sample guide", { exact: true }).first().waitFor();
    } else {
      await click("Use a stronger headline");
      await click("Apply");
      await click("Insert");
      await click("Table");
      await article.locator("td").first().click();
      await click("Add row");
      await click("Draw");
      await click("Pen");
      const r = await p.locator(".wr-ink").boundingBox();
      await p.mouse.move(r.x + 80, r.y + 115);
      await p.mouse.down();
      await p.mouse.move(r.x + 170, r.y + 140, { steps: 8 });
      await p.mouse.up();
      assert.equal(await p.locator(".wr-ink path").count(), 1);
      await click("Home");
      await click("Find");
      await p.getByLabel("Find in document").fill("launch");
      await click("Next result");
      await click("Comments");
      await click("Insights");
      await p.getByText("Insights", { exact: true }).last().waitFor();
      await click("Export");
      const d = p.waitForEvent("download");
      await dialog.getByText(/Editable document/).click();
      const file = await (await d).path();
      assert.equal(JSON.parse(fs.readFileSync(file)).ink.length, 1);
    }
    console.log(slug + " interaction checks passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
