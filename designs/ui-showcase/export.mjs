import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";
import { zipSync } from "fflate";
import { output } from "./build.mjs";

const path = (file) => fileURLToPath(new URL(file, output));
async function renderBoard(board, index, alternate, palette) {
  const dark = (index === 2) !== alternate;
  if (dark !== (await board.evaluate((el) => el.classList.contains("dark")))) {
    // Use the same action that refreshes the displayed HEX codes in the viewer.
    await board.evaluate((el) => {
      document.querySelector('[data-page="' + el.id + '"]').click();
      document.querySelector("#theme").click();
    });
  }
  const mode = await board.evaluate((el) => (el.classList.contains("dark") ? "dark" : "light"));
  const file = `${palette}-0${index + 1}-${await board.getAttribute("id")}-${mode}.png`;
  const overflow = await board.evaluate((el) =>
    [el, ...el.querySelectorAll("section,.line,.week,.task-list,code,button,td,footer")]
      .filter(
        (item) =>
          item.scrollWidth > item.clientWidth + 1 || item.scrollHeight > item.clientHeight + 1,
      )
      .map((item) => [
        item.tagName,
        item.className,
        item.scrollWidth - item.clientWidth,
        item.scrollHeight - item.clientHeight,
      ]),
  );
  const inks = await board.evaluate((el) =>
    Array.from(el.querySelectorAll(".inks span"), (chip) => [
      getComputedStyle(chip).getPropertyValue("--ink").trim().toUpperCase(),
      chip.textContent,
    ]),
  );
  assert.equal(inks.length, 5);
  for (const [color, label] of inks) assert.equal(color, label, file);
  assert.deepEqual(overflow, [], file + " has overflowing controls");
  const bytes = await board.screenshot({ path: path(file), animations: "disabled" });
  const meta = await sharp(bytes).metadata();
  assert.deepEqual([meta.width, meta.height], [1800, 2250]);
  return file;
}
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 900, height: 1125 },
    deviceScaleFactor: 2,
    offline: true,
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.emulateMedia({ media: "print" });
  await page.goto(new URL("index.html", output).href);
  await page.evaluate(() => document.fonts.ready);
  const boards = page.locator(".board");
  assert.equal(await boards.count(), 4);
  assert.deepEqual(errors, []);
  const files = ["index.html"];
  for (const palette of ["matcha", "clay"]) {
    await page.evaluate((name) => {
      const select = document.querySelector("#palette");
      select.value = name;
      select.dispatchEvent(new Event("change"));
    }, palette);
    const defaults = [];
    const alternates = [];
    for (const [alternate, images] of [
      [false, defaults],
      [true, alternates],
    ]) {
      for (const [index, board] of (await boards.all()).entries()) {
        const file = await renderBoard(board, index, alternate, palette);
        images.push(file);
        console.log(file);
      }
    }
    files.push(...defaults, ...alternates);
    assert.deepEqual(errors, []);
    const pages = await Promise.all(
      defaults.map(async (name, i) => ({
        input: await sharp(path(name)).resize(900).png().toBuffer(),
        left: (i % 2) * 900,
        top: Math.floor(i / 2) * 1125,
      })),
    );
    const overview = palette + "-overview.png";
    await sharp({ create: { width: 1800, height: 2250, channels: 3, background: "white" } })
      .composite(pages)
      .png()
      .toFile(path(overview));
    files.push(overview);
  }
  const zip = Object.fromEntries(files.map((name) => [name, readFileSync(path(name))]));
  writeFileSync(path("dovspace-ui-v3.zip"), zipSync(zip, { level: 3 }));
} finally {
  await browser.close();
}
