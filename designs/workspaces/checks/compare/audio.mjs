// Run against the local showcase. Only synthetic samples and the example canvas are used.
import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const origin = new URL(process.env.WS_URL || "http://127.0.0.1:4176");
if (!["localhost", "127.0.0.1"].includes(origin.hostname)) throw Error("Use the local demo");
const errors = [];
const b = await chromium.launch({
  channel: fs.existsSync("/usr/bin/google-chrome") ? "chrome" : undefined,
  args: ["--mute-audio"],
});
try {
  for (const slug of process.argv.slice(2).length
    ? process.argv.slice(2)
    : ["audio-editing", "music-studio", "mastering", "recording-studio"]) {
    const p = await b.newPage({ viewport: { width: 1440, height: 940 }, reducedMotion: "reduce" });
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.addInitScript(() => {
      for (const name of ["getUserMedia", "getDisplayMedia"])
        navigator.mediaDevices[name] = () => Promise.reject(Error("forbidden"));
    });
    const btn = (name) => p.getByRole("button", { name, exact: true }).last(),
      click = (name) => btn(name).click(),
      press = (k) => p.keyboard.press(k),
      label = (name) => p.getByLabel(name, { exact: true }).last(),
      menu = async (name, txt) => {
        await btn(name).first().click();
        await p.getByText(txt, { exact: true }).last().click();
      },
      down = async (fn) => {
        const pending = p.waitForEvent("download", { timeout: 20000 });
        await fn();
        const f = await pending;
        console.log("download", f.suggestedFilename());
        return fs.readFileSync(await f.path());
      };
    const drag = async (l, dx, dy) => {
      const { x, y, width, height } = await l.boundingBox();
      await p.mouse.move(x + width / 2, y + height / 2);
      await p.mouse.down();
      await p.mouse.move(x + width / 2 + dx, y + height / 2 + dy, { steps: 8 });
      await p.mouse.up();
    };
    const snap = async (name) => {
      if (process.env.WS_AUDIO_SNAPSHOTS)
        await p.screenshot({
          path: process.env.WS_AUDIO_SNAPSHOTS + "/audio-local-" + name + ".png",
        });
    };
    try {
      await p.goto(origin.origin + "/workspaces/" + slug, { waitUntil: "domcontentloaded" });
      await p.locator(".au-app").waitFor({ timeout: 18000 });
      await p.waitForTimeout(300);
      await snap(slug);
      if (slug === "audio-editing") {
        await click("Inspector");
        await p.locator(".au-file").nth(6).click();
        assert.equal(await label("Clip name").inputValue(), "Whoosh");
        await drag(btn("Pieces on Narration, starts at 00:08.300"), 74, 72);
        assert.equal(await label("Track name").inputValue(), "Customer");
        await press("Delete");
        assert.equal(await p.locator(".au-clip").count(), 22);
        await press("Control+z");
        assert.equal(await p.locator(".au-clip").count(), 23);
        await click("AI chat");
        await click("Raise track by 2 dB");
        await click("Apply edit");
        await click("Inspector");
        assert.equal(await label("Gain (dB)").inputValue(), "2");
        await label("Start (sec)").fill("12.8");
        await press("Tab");
        await menu("Clip actions", "Duplicate clip");
        assert.equal(await p.locator(".au-clip").count(), 24);
        await click("Play");
        await p.waitForFunction(
          () => document.querySelector(".au-transport code")?.textContent !== "00:00.000",
        );
        await click("Pause");
        console.log("play", await p.locator(".au-transport code").innerText());
        await snap("inspector");
      }
      if (slug === "music-studio") {
        await click("Notes");
        await snap("piano");
        await click("Zoom in");
        await click("Zoom out");
        await click("Duplicate clip");
        assert.equal(await p.locator(".au-velocity input").count(), 31);
        const note = p.locator(".au-note-row button[aria-pressed]").first();
        await drag(note, 24, 14);
        await label("Velocity 1").focus();
        await press("ArrowUp");
        assert.equal(await label("Velocity 1").inputValue(), "83");
        await p
          .locator(".au-note-row button:first-child")
          .nth(4)
          .click({ position: { x: 80, y: 8 } });
        assert.equal(await p.locator(".au-velocity input").count(), 32);
        await click("Quantize to sixteenths");
        await click("Up a semitone");
        await click("Down a semitone");
        await click("Mixer");
        await click("Loop this break");
        await click("Delete clip");
        await press("Control+z");
        await label("Instrument").selectOption("Upright piano");
        await label("Key").selectOption("E♭ minor");
      }
      if (slug === "mastering") {
        await drag(btn("Low mid band"), 19, -40);
        console.log("EQ", await label("Low mid Gain").inputValue());
        assert.ok(+(await label("Low mid Gain").inputValue()) > 0);
        await label("Destination").selectOption("Film and TV, -27 LUFS");
        await click("Reach -27.0 LUFS");
        await menu("Edit", "Copy this chain to every track");
        await click("Next track");
        await click("Release");
        await click("Master");
        let cue = await down(() => menu("File", "Export cue sheet"));
        assert.match(cue.toString(), /TRACK 05 AUDIO/);
        let pq = await down(() => menu("File", "Export PQ sheet"));
        assert.match(pq.toString(), /Bossa Antigua/);
        await menu("File", "Export track as 24-bit WAV");
        await p.locator("select").last().selectOption("22050");
        let wav = await down(() => click("Download WAV"));
        assert.equal(wav.readUInt16LE(34), 24);
        assert.equal(wav.readUInt32LE(40), wav.length - 44);
      }
      if (slug === "recording-studio") {
        await press("?");
        await p.getByRole("dialog").waitFor();
        await press("Escape");
        await press("s");
        await press("PageDown");
        await click("Take");
        await p.waitForTimeout(380);
        await snap("preview");
        await press("s");
        await click("Add source");
        await click("Badge");
        await label("Text").fill("LIVE");
        await press("Tab");
        await press("Control+d");
        await press("Delete");
        await press("Control+z");
        await click("Session");
        await click("Output settings");
        await p.getByRole("dialog").locator("select").first().selectOption("480");
        await click("Apply");
        await click("New scene");
        await p.getByPlaceholder("Name").fill("Desktop walkthrough");
        await click("Create scene");
        await click("Record");
        await p.waitForTimeout(350);
        await click("Pause");
        await p.waitForTimeout(150);
        await click("Resume");
        await p.waitForTimeout(400);
        await click("Stop recording");
        await p.locator(".au-take").waitFor();
        let rec = await down(() => click("Download take"));
        assert.ok(rec.length > 50);
        let file = await down(() => click("Save show"));
        assert.equal(JSON.parse(file).scenes.length, 7);
        await p
          .locator('input[accept*="json"]')
          .setInputFiles({ name: "test.json", mimeType: "application/json", buffer: file });
      }
      await p.setViewportSize({ width: 390, height: 844 });
      await p.reload();
      await p.locator(".au-app").waitFor();
      assert.ok(await p.locator("main").evaluate((e) => e.clientWidth === e.scrollWidth));
      console.log("OK", slug);
    } catch (e) {
      await snap("fail-" + slug);
      throw e;
    } finally {
      await p.close();
    }
  }
} finally {
  await b.close();
}
assert.deepEqual(errors, []);
