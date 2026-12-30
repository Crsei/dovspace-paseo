// Run with node checks/compare/photos.mjs, pointing WORKSPACE_URL at the local preview.
import { chromium } from "playwright";
import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
const chrome = await chromium.launch(
  existsSync("/usr/bin/google-chrome") ? { channel: "chrome" } : {},
);
const p = await chrome.newPage({ viewport: { width: 1440, height: 940 } });
p.setDefaultTimeout(8000);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const click = (name) => p.getByRole("button", { name, exact: true }).first().click();
async function choose(group, name) {
  await click(group);
  await p.getByRole("menu").getByText(name).first().click();
}
async function receive(action) {
  const [file] = await Promise.all([p.waitForEvent("download"), action()]);
  const bytes = readFileSync(await file.path());
  console.log(file.suggestedFilename(), bytes.length);
  assert(bytes.length > 0);
  return bytes;
}
async function upload(group, action, name, buffer, mimeType = "application/json") {
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"), choose(group, action)]);
  await chooser.setFiles({ name, buffer, mimeType });
}
try {
  for (const slug of ["image-editor", "image-studio", "photo-development", "layer-painting"]) {
    try {
      console.log(slug);
      await p.goto((process.env.WORKSPACE_URL || "http://127.0.0.1:4176") + "/workspaces/" + slug, {
        waitUntil: "domcontentloaded",
      });
      const selector = slug === "photo-development" ? ".ph-frame canvas" : ".ph-art canvas";
      const canvas = p.locator(selector);
      const color = () =>
        canvas.evaluate((el) =>
          [...el.getContext("2d").getImageData(el.width / 2, el.height / 2, 1, 1).data].join(" "),
        );
      await p.waitForFunction((s) => {
        const el = document.querySelector(s);
        return el?.getContext("2d").getImageData(el.width / 2, el.height / 2, 1, 1).data[3] === 255;
      }, selector);
      const bounds = await canvas.boundingBox();
      if (slug === "image-editor") {
        await p.getByLabel("Transform X").fill("860");
        await click("Hide Skater");
        await click("Show Skater");
        await click("Add layer");
        await click("Duplicate layer");
        assert.equal(await p.locator(".ph-layer").count(), 12);
        await p.keyboard.press("Control+z");
        await p.locator(".ph-layer").nth(11).waitFor({ state: "detached" });
        await choose("Select", "Select all");
        await choose("Edit", "Copy merged selection");
        await choose("Edit", "Paste as new layer");
        await choose("Layer", "Add layer mask");
        await choose("Layer", "Invert layer mask");
        await choose("Filter", "Mosaic / pixelate");
        const project = await receive(() => choose("File", "Save editable project"));
        const saved = JSON.parse(project);
        assert.equal(saved.layers.length, 12);
        assert(saved.layers.some((a) => a.maskInverted && a.tune["Mosaic / pixelate"]));
        await choose("Layer", "Delete layer");
        await upload("File", "Open image or project", "image.json", project);
        await p.locator(".ph-layer").nth(11).waitFor();
      } else if (slug === "photo-development") {
        await click("Presets");
        await click("Silver halide");
        await p.waitForFunction(() => {
          const el = document.querySelector(".ph-frame canvas");
          const [r, g, b] = el
            .getContext("2d")
            .getImageData(el.width / 2, el.height / 2, 1, 1).data;
          return r === g && b === g;
        });
        await click("Next photograph");
        await click("Library");
        assert.equal(await p.locator(".ph-gallery img").count(), 8);
        await click("Develop");
        await choose("Photo", "Create virtual copy");
        await choose("Photo", "Reject photograph");
        await choose("Photo", "Rotate clockwise");
        const recipe = await receive(() => choose("File", "Save development recipe"));
        assert.equal(JSON.parse(recipe).Rotation, 90);
        await choose("Edit", "Reset to original");
        await upload("File", "Load recipe", "recipe.json", recipe);
        const catalog = JSON.parse(await receive(() => choose("File", "Back up catalog recipes")));
        assert.equal(catalog.length, 9);
        assert.equal(catalog[8].tune.Rotation, 90);
        assert.equal(catalog[8].rejected, true);
        await p
          .locator(".ph-filmstrip button")
          .first()
          .click({ modifiers: ["Shift"] });
        await choose("Edit", "Sync to selected");
        await click("Export");
        const zip = unzipSync(await receive(() => click("Export selected as ZIP")));
        assert.equal(Object.keys(zip).length, 4);
        await choose("Photo", "Remove from catalog");
      } else {
        const x = bounds.x + bounds.width / 2,
          y = bounds.y + bounds.height / 2;
        const before = await color();
        await p.mouse.move(x - 20, y - 20);
        await p.mouse.down();
        await p.mouse.move(x + 40, y + 40, { steps: 8 });
        await p.mouse.up();
        assert.notEqual(await color(), before);
        await click("Undo");
        await p.waitForFunction(
          ([s, val]) => {
            const el = document.querySelector(s);
            return (
              [...el.getContext("2d").getImageData(el.width / 2, el.height / 2, 1, 1).data].join(
                " ",
              ) === val
            );
          },
          [selector, before],
        );
        if (slug === "image-studio") {
          await choose("Filter", "Sharpen");
          await choose("View", "Grid");
          const psd = await receive(() => choose("File", "Save a Copy as PSD"));
          assert.equal(psd.subarray(0, 4).toString(), "8BPS");
          assert.equal(psd.length, 40 + 4 * psd.readUInt32BE(14) * psd.readUInt32BE(18));
          await click("Export");
          const doc = JSON.parse(await receive(() => click("Image studio document (.imgstudio)")));
          assert(doc.layers.some((l) => l.tune.Sharpen));
        } else {
          await choose("Edit", "Dry layer now");
          await choose("View", "Mirror strokes");
          await choose("View", "Show wet areas");
          await choose("Layer", "New layer");
          await choose("Edit", "Clear layer");
          await choose("Layer", "Delete layer");
        }
      }
      await click("Export");
      const png = await receive(() => click("Download PNG"));
      assert.equal(png.subarray(1, 4).toString(), "PNG");
      if (slug === "photo-development") {
        await upload("File", "Import photographs", "fixture.png", png, "image/png");
        await p.getByRole("button", { name: "Open fixture.png" }).waitFor();
      } else {
        await upload(
          "File",
          slug === "image-studio" ? "Open…" : "Open image or project",
          "fixture.png",
          png,
          "image/png",
        );
        if (slug === "layer-painting") await click("Layers");
        await p.locator(".ph-layer").filter({ hasText: "fixture.png" }).first().waitFor();
      }
      console.log(slug, "OK");
    } catch (e) {
      console.log(slug, e.message.slice(0, 460), e.stack?.split("\n").slice(-2));
      errors.push(slug + ": " + e.message.slice(0, 125));
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await chrome.close();
}
