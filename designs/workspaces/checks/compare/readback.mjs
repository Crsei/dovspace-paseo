import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const directory = process.env.WS_REPORT || "verify-output/parity";
const routes = JSON.parse(await readFile("src/routes.json", "utf8"));
const proof = JSON.parse(await readFile(join(directory, "summary.json"), "utf8"));
const browser = await chromium.launch({
  executablePath:
    process.env.WS_CHROME ||
    (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined),
});
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await p.goto(pathToFileURL(join(directory, "index.html")).href);
  await p.locator("#pages button").first().waitFor();
  assert.equal(await p.locator("#pages button").count(), routes.length);
  assert.equal(proof.rendered, 2 * routes.length);
  assert.equal(proof.flows, routes.length);
  assert.equal(proof.errors, 0);
  const count = await p.evaluate(async () => {
    let decoded = 0;
    for (const image of document.images) await image.decode();
    for (const row of data) {
      for (const key of Object.keys(row.screens)) {
        const img = new Image();
        img.src = key + "/" + row.slug + ".webp";
        await img.decode();
        const mobile = key.includes("mobile");
        if (
          img.naturalWidth !== (mobile ? 390 : 1440) ||
          img.naturalHeight !== (mobile ? 844 : 940)
        )
          throw Error(img.src + " " + img.naturalWidth + "x" + img.naturalHeight);
        decoded++;
      }
    }
    return decoded;
  });
  assert.equal(count, 5 * routes.length);
  await p.locator("#find").fill("document-control");
  await p.locator("#pages button").click();
  await p.waitForFunction(
    () =>
      location.hash === "#document-control" &&
      document.getElementById("name").innerText === "Document control",
  );
  const mode = (name) => p.getByRole("button", { name, exact: true }).click();
  await mode("修复前后");
  await p
    .locator("#views img")
    .first()
    .evaluate((e) => e.decode());
  assert.match(await p.locator("#views img").first().getAttribute("src"), /before/);
  await mode("滑动对照");
  const slider = p.getByRole("slider");
  await slider.press("ArrowRight");
  assert.equal(await slider.inputValue(), "51");
  assert.match(await p.locator(".slide img").last().getAttribute("style"), /51%/);
  await p.locator("#metrics button").first().click();
  await p.locator("#state").selectOption("missing");
  assert.equal(await p.locator("#rows .pass").count(), 0);
  await p.locator("#metrics button").last().click();
  await p.locator("#state").selectOption("hit");
  await p.locator("#filter").fill("Upload");
  assert((await p.locator("#rows .pass").count()) > 0);
  await p.locator("#filter").fill("");
  await p.locator("#find").fill("");
  await p.locator("#state").selectOption("");
  await mode("原站与复刻版");
  await p.screenshot({ path: "verify-output/comparison.png" });
  await p.locator("summary").click();
  assert.equal(await p.locator("#totals tr").count(), 3);
  assert.match(
    await p.locator("#totals tr").last().innerText(),
    new RegExp(String(proof.totals.after.triggered)),
  );
  await p.locator("summary").click();
  if (proof.totals.after.unresolved) {
    await p.locator("#next").click();
    await p.locator("#rows .pending").first().waitFor();
    assert.equal(await p.locator("#state").inputValue(), "missing");
    assert.equal(await p.locator("#rows .pass").count(), 0);
    await p.locator("#state").selectOption("");
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await mode("手机暗色");
  await p.locator("#mobile-nav").selectOption("image-editor");
  await p.locator("#name").filter({ hasText: "Image editor" }).waitFor();
  await p
    .locator("#views img")
    .first()
    .evaluate((e) => e.decode());
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
  if (process.env.WS_URL) {
    const base = new URL(process.env.WS_URL);
    if (base.hostname !== "127.0.0.1" && base.hostname !== "localhost")
      throw Error("Expected local report");
    await p.setViewportSize({ width: 1440, height: 940 });
    await p.goto(new URL("/compare/#spreadsheet", base).href);
    await p
      .locator("#views img")
      .first()
      .evaluate((e) => e.decode());
    assert.equal(await p.locator("#name").innerText(), "Sheets");
    assert.equal((await p.request.get(new URL("/compare/controls.csv", base).href)).status(), 200);
    assert.equal((await p.request.get(new URL("/compare/summary.json", base).href)).status(), 200);
    await p.goto(new URL("/workspaces", base).href);
    await p.locator(".site-card").first().waitFor();
    assert.equal(await p.locator(".site-card").count(), 60);
    assert.match(
      await p.locator("script[type=module]").first().getAttribute("src"),
      new RegExp(proof.version),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    count,
    "images decoded. Desktop, overlay, filtering, mobile, deep links and clean console passed.",
  );
} finally {
  await browser.close();
}
