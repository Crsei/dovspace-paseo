import { chromium } from "playwright";
import fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
const url = new URL(process.env.WS_URL || "http://127.0.0.1:4176");
if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw Error("Use the local demo");
const root = fs.mkdtempSync(join(tmpdir(), "drawing-audit-")) + "/";
console.log("Drawing evidence", root);
const b = await chromium.launch({
  ...(fs.existsSync("/usr/bin/google-chrome") ? { channel: "chrome" } : {}),
  args: ["--enable-unsafe-swiftshader"],
});
const queue = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["illustration-studio", "vector-design", "whiteboard", "drawing-boards", "garment-design"];
async function run() {
  while (queue.length) {
    const slug = queue.shift();
    const p = await b.newPage({ viewport: { width: 1440, height: 940 }, reducedMotion: "reduce" });
    p.on("dialog", (d) => d.dismiss());
    p.on("pageerror", (e) => {
      process.exitCode = 1;
      console.log("PAGEERROR", slug, e.message);
    });
    p.setDefaultTimeout(16000);
    const log = (...msg) => console.log(slug, ...msg);
    const click = (name) => p.getByRole("button", { name, exact: true }).first().click();
    const menu = async (name, item) => {
      await click(name);
      await p.locator(".ws-menu button").filter({ hasText: item }).first().click();
    };
    const dl = async (act) => {
      const [d] = await Promise.all([p.waitForEvent("download", { timeout: 15000 }), act()]);
      const file = root + slug + "-" + d.suggestedFilename();
      await d.saveAs(file);
      log("download", file, fs.statSync(file).size);
      return file;
    };
    const drag = async (x, y, dx, dy) => {
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x + dx, y + dy, { steps: 5 });
      await p.mouse.up();
    };
    try {
      await p.goto(url.origin + "/workspaces/" + slug, {
        waitUntil: "domcontentloaded",
        timeout: 60000,
      });
      await p.waitForSelector(".dw-app,.dw-garment", { timeout: 25000 });
      await p.waitForTimeout(500);
      await p.screenshot({ path: root + slug + "-new.png" });
      if (slug === "garment-design") {
        await drag(444, 444, 100, 0);
        await click("Back");
        await click("Front");
        await click("Fabric");
        await p.getByRole("button", { name: /Waffle knit/ }).click();
        await click("Colour");
        await click("Sage");
        await click("Fit");
        await click("Boxy");
        const chest = p.getByRole("spinbutton", { name: "Chest width" });
        await chest.fill("78");
        await chest.press("Enter");
        await click("Pattern");
        await p.getByRole("button", { name: "Select Sleeve" }).first().click();
        assert.equal(await p.getByLabel("Pattern piece").inputValue(), "Sleeve");
        await p.screenshot({ path: root + "pattern.png" });
        await click("Tech pack");
        await dl(() => click("Export tech pack"));
        for (const title of [
          "Export pattern",
          "Export size spec",
          "Export materials",
          "3D garment (GLB)",
          "3D garment (OBJ)",
        ]) {
          const file = await dl(() => menu("File", title));
          if (title.includes("GLB"))
            assert.equal(fs.readFileSync(file).subarray(0, 4).toString(), "glTF");
        }
      } else {
        const nodes = p.locator(".dw-canvas [data-piece]"),
          initial = await nodes.count();
        if (slug === "illustration-studio") {
          await click("Add stop");
          await click("Reverse gradient");
          await p.getByLabel("Stop 2 location").fill("23");
          await p.getByLabel("Stop 2 opacity").fill("49");
          await menu("More Rectangle tools", "Ellipse");
        } else await click(slug === "whiteboard" ? "Shape" : "Rectangle");
        const box = await p.locator(".dw-canvas").boundingBox();
        await drag(box.x + box.width * 0.38, box.y + box.height * 0.51, 90, 70);
        assert.equal(await nodes.count(), initial + 1);
        const resize = await p.locator('[data-resize="0,0"]').first().boundingBox();
        await drag(resize.x + 3, resize.y + 3, -17, -15);
        await p.keyboard.press("Control+c");
        await p.keyboard.press("Control+v");
        assert.equal(await nodes.count(), initial + 2);
        log("drag resize copy paste", initial, await nodes.count());
        if (slug === "illustration-studio") {
          const svg = await dl(() => menu("Export", "Selection as SVG"));
          assert.equal(fs.readFileSync(svg, "utf8").match(/data-piece=/g).length, 1);
          await dl(() => menu("Export", "Artboard as PNG"));
          const json = await dl(() => menu("File", "Document ("));
          await menu("File", "New");
          assert.equal(await nodes.count(), 1);
          await p.locator(".dw-app input[type=file]").setInputFiles(json);
          await nodes.nth(initial + 1).waitFor({ state: "attached" });
          assert.equal(await nodes.count(), initial + 2);
        } else if (slug === "whiteboard") {
          await click("Vote");
          await nodes.last().click();
          await click("Note");
          await p.mouse.click(622, 500);
          await p.locator(".dw-dialog textarea").fill("Verified note");
          await click("Apply");
          const saved = await dl(() => click("Save board"));
          await p.locator(".dw-app input[type=file]").setInputFiles(saved);
          await nodes.nth(initial + 2).waitFor({ state: "attached" });
          assert.equal(await nodes.count(), initial + 3);
          await dl(() => menu("File", "Export SVG"));
        } else if (slug === "vector-design") {
          await click("Layers panel");
          await p.getByPlaceholder("Find layer").fill("Rectangle");
          await p
            .locator(".dw-layer button")
            .filter({ hasText: "Rectangle" })
            .nth(1)
            .click({ modifiers: ["Shift"] });
          await click("Pathfinder settings");
          await click("Intersect");
          assert.equal(await nodes.count(), initial + 1);
          await click("Export");
          const svg = await dl(() => click("Export artwork"));
          assert(fs.readFileSync(svg, "utf8").includes("<metadata>"));
          await menu("File", "New");
          const chooser = p.waitForEvent("filechooser");
          await menu("File", "Open");
          await (await chooser).setFiles(svg);
          await nodes.nth(initial).waitFor({ state: "attached" });
          assert.equal(await nodes.count(), initial + 1);
        } else {
          await click("Version history");
          await click("Save current version");
          await p.keyboard.press("Escape");
          const file = await dl(() => menu("Board file", ".excalidraw file"));
          assert.equal(JSON.parse(fs.readFileSync(file)).elements.length, initial + 2);
          await click("New board");
          await p.locator(".dw-dialog input").fill("Reopen check");
          await click("Apply");
          await p.locator(".dw-app input[type=file]").setInputFiles(file);
          await nodes.nth(initial + 1).waitFor({ state: "attached" });
          assert.equal(await nodes.count(), initial + 2);
          await menu("Canvas actions", "Background");
          await p.locator(".dw-dialog button").nth(1).click();
          await dl(() => menu("Board file", "SVG image"));
        }
      }
      log("PASS");
    } catch (e) {
      process.exitCode = 1;
      log("FAIL", e.stack);
      await p.screenshot({ path: root + slug + "-err.png", timeout: 3000 }).catch(() => {});
    }
    await p.close();
  }
}
await Promise.all([run(), run(), run()]);
await b.close();
