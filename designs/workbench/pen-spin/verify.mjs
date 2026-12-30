import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { pythonPolicy } from "./python.mjs";
const src = new URL("../../../artifacts/workbench-pen-spin/index.html", import.meta.url);
const digest = async () =>
  createHash("sha256")
    .update(await readFile(src))
    .digest("hex");
const sha = await digest();
const evidence = new URL(
  "../../../.plans/pen-spin/checks/" + sha.slice(0, 12) + "/",
  import.meta.url,
);
await mkdir(evidence, { recursive: true });
const failures = [];
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  chromiumSandbox: true,
  args: ["--no-proxy-server", ...(process.argv.includes("--cpu") ? ["--disable-webgl"] : [])],
});
const results = { sha, version: browser.version(), actions: [] };
function checked(step, data = true) {
  results.actions.push({ step, data });
  console.log("OK", step, JSON.stringify(data).slice(0, 135));
}
async function open(width, height, touch = false, reduce = true) {
  const page = await browser.newPage({
    viewport: { width, height },
    locale: "zh-CN",
    offline: true,
    hasTouch: touch,
    deviceScaleFactor: 1,
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
  page.on("request", (req) => {
    if (!/^(file:|blob:|data:)/.test(req.url())) failures.push("unexpected network request");
  });
  page.on("pageerror", (e) => {
    failures.push(e.message);
    console.error(e.stack?.slice(0, 190));
  });
  page.on("console", (m) => {
    if (m.type() === "error") {
      failures.push(m.text().slice(0, 155));
      console.error(failures.at(-1));
    }
  });
  page.setDefaultTimeout(25000);
  const t = Date.now();
  await page.goto(src.href, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator('body[data-ready="yes"]').waitFor();
  await page.waitForFunction(() => document.querySelector("#turns").textContent !== "—");
  checked("offline-boot-" + width, {
    ms: Date.now() - t,
    display: await page.locator("#surface").getAttribute("data-backend"),
  });
  return page;
}
async function snapshot(page, label) {
  await page.screenshot({
    path: fileURLToPath(new URL(label + ".png", evidence)),
    fullPage: true,
    animations: "disabled",
  });
}
async function save(page, selector) {
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator(selector).click()]);
  const buffer = await readFile(await file.path());
  await writeFile(
    new URL(results.actions.length + "-" + file.suggestedFilename(), evidence),
    buffer,
  );
  checked("download-" + file.suggestedFilename(), buffer.length);
  return buffer.toString("utf8").replace(/^\uFEFF/, "");
}
async function exportedController(page, mode) {
  const profile = JSON.parse(
    await readFile(
      new URL("../../../.plans/pen-spin/baked/parameters.json", import.meta.url),
      "utf8",
    ),
  );
  const expected = pythonPolicy(mode, profile.programs);
  const actual = await save(page, "[data-panel=python]");
  assert.equal(actual, expected);
  await writeFile(new URL("verified-" + mode + ".py", evidence), expected);
}
async function waitForSolve(page) {
  await page.waitForFunction(() => document.querySelector("#notice").hidden, null, {
    timeout: 110000,
  });
}
async function batchDone(page) {
  await page.waitForFunction(() => !document.querySelector("#launch").hidden, null, {
    timeout: 195000,
  });
  assert.doesNotMatch(await page.locator("#notice").textContent(), /中断/);
}
async function controls(page) {
  const click = (sel) => page.locator(sel).first().click();
  const get = (sel) => page.locator(sel).first().innerText();
  const scrub = page.locator("#scrub");
  assert.equal(await get("#seed"), "#845241");
  assert.match(await get("#summary"), /111 \/ 128[\s\S]*108 \/ 128/);
  await snapshot(page, "start");
  await waitForSolve(page);
  await scrub.press("End");
  await page.getByText("30.72", { exact: true }).waitFor();
  assert.equal(await get("#flag"), "通过");
  checked("phase-sample-pass", await get("#turns"));
  await click("#download");
  await exportedController(page, "early");
  await click("#source summary");
  assert.match(await get("#source pre"), /TICK_OFFSET = -2/);
  const full = (await save(page, "[data-panel=motion]")).trim().split("\r\n");
  assert.equal(full.length, 12002);
  assert(full.at(-1).startsWith("12000,60.000,845241,early,"));
  await click("#dismiss");
  await scrub.fill("342");
  await page.waitForFunction(() => document.querySelector("#clock").textContent === "00:01");
  await snapshot(page, "paused");
  await click("#nextStep");
  await page.waitForFunction(() => document.querySelector("#scrub").value === "343");
  await click("#prev");
  await page.waitForFunction(() => document.querySelector("#scrub").value === "342");
  await click("#joints");
  assert.equal(await page.locator(".joint-table >div").count(), 23);
  assert.equal(await page.locator(".poses button").count(), 8);
  await snapshot(page, "joints");
  await click(".poses button");
  await page.locator("#modal").waitFor({ state: "hidden" });
  await page.waitForFunction(() => document.querySelector("#scrub").value !== "342");
  await click("#hull");
  await click("#trace");
  await click("#camera");
  await click("[data-view=top]");
  await click("#expandView");
  await page.locator("#viewport.wide").waitFor();
  await snapshot(page, "hulls");
  await page.keyboard.press("Escape");
  await click("#fit");
  await click("#trace");
  await click("#hull");
  checked("joint-and-view");
  await click("#failed");
  assert.match(await get("#bands"), /8 \/ 46/);
  await click("[data-bin='0']");
  assert.equal(await page.locator(".record").count(), 8);
  await page.selectOption("#variable", "yaw");
  await page.selectOption("#strategy", "early");
  assert.match(await get("#bands"), /8 \/ 27/);
  await click("[data-bin='3']");
  assert.equal(await page.locator(".record").count(), 2);
  await click("#clearBin");
  assert.match(await get("#pages"), /37 条/);
  checked("failure-rates-by-condition");
  await page.locator("#search").fill("845241");
  assert.equal(await page.locator(".record").count(), 1);
  await click("[data-detail]");
  const detail = await get("#panel");
  for (const value of ["0.275", "0.380", "0.515", "50.84", "0.1048"])
    assert(detail.includes(value), value);
  await snapshot(page, "miss-details");
  await click("[data-mark='103']");
  await page.waitForFunction(() => document.querySelector("#clock").title.includes("0.515"));
  assert.equal(await get("#flag"), "已落地");
  await waitForSolve(page);
  await click("#restart");
  await page.waitForFunction(
    () => document.querySelector("#toggle").getAttribute("aria-label") === "播放",
  );
  assert.equal(await get("#turns"), "0.10");
  assert.equal(await get("#flag"), "已落地");
  checked("failure-event-replay");
  await snapshot(page, "failed-replay");
  await click("#download");
  await exportedController(page, "base");
  const trajectory = (await save(page, "[data-panel=motion]")).trim().split("\r\n");
  assert.equal(trajectory.length, 105);
  assert(trajectory[1].startsWith("0,0.000,845241,base,0,"));
  assert(trajectory.at(-1).startsWith("103,0.515,845241,base,"));
  assert.equal(trajectory[0].split(",").length, 59);
  const rows = (await save(page, "[data-panel=summary]")).trim().split("\r\n");
  assert.equal(rows.length, 257);
  await click("#dismiss");
  await click("#choose");
  await page.selectOption("#filter", "changed");
  assert.match(await get("#pages"), /54 条/);
  await page.selectOption("#filter", "saved");
  assert.match(await get("#pages"), /24 条/);
  await page.selectOption("#filter", "added");
  assert.match(await get("#pages"), /30 条/);
  await snapshot(page, "filter");
  await click("#dismiss");
  checked("paired-filters");
  await click("#guide");
  await click("[data-panel=baseline]");
  await waitForSolve(page);
  assert.equal(await get("#seed"), "#845230");
  await scrub.press("End");
  await page.getByText("30.74", { exact: true }).waitFor();
  assert.equal(await get("#flag"), "通过");
  checked("original-policy-success");
  await click("#guide");
  await click("[data-panel=example]");
  assert.equal(await get("#seed"), "#845241");
}
async function batches(page) {
  const click = (sel) => page.locator(sel).first().click();
  const get = (sel) => page.locator(sel).first().innerText();
  const fill = (sel, v) => page.locator(sel).fill(String(v));
  await click("#setup");
  await fill("[name=seed]", 845241);
  await snapshot(page, "config");
  await click("#settings [type=submit]");
  await click("#more");
  await click("#reduce");
  for (const n of [0, 1025, 2.5]) {
    await fill("#count", n);
    assert(await page.locator("#run").isDisabled());
  }
  await fill("#count", 1);
  await page.check("#pair");
  assert.match(await get("#rangeLabel"), /2 次/);
  await click("#run");
  await click("#pauseBatch");
  await page.waitForFunction(() =>
    document.querySelector("#worktext").textContent.includes("已暂停"),
  );
  await snapshot(page, "paused-batch");
  await click("#pauseBatch");
  await batchDone(page);
  assert.equal(await get("#failureCount"), "1");
  assert.match(await get("#summary"), /0 \/ 1[\s\S]*1 \/ 1/);
  checked("real-paired-run", await get("#summary"));
  await click("#download");
  const data = JSON.parse(await save(page, "[data-panel=json]"));
  const records = data.batch.records;
  assert.equal(records.length, 2);
  const a = records.find((r) => r.mode === "base"),
    b = records.find((r) => r.mode === "early");
  assert.deepEqual(a.center, b.center);
  assert.deepEqual(a.eye, b.eye);
  assert.equal(a.floor, 103);
  assert.equal(a.first, 55);
  assert(!a.passed && b.passed);
  assert.equal(b.turns.toFixed(2), "30.72");
  await click("#dismiss");
  await click("#recent button");
  await click("#detail");
  await click('[data-panel="repeat"]');
  await batchDone(page);
  assert.match(await get("#summary"), /0 \/ 1/);
  assert.equal(await get("#failureCount"), "1");
  checked("exact-seed-repeat");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("body[data-ready=yes]").waitFor();
  await click("#sessions");
  await snapshot(page, "history");
  assert.equal(await page.locator(".historyrow").count(), 3);
  await click("[data-batch='2']");
  assert.equal(await get("#failureCount"), "1");
  checked("saved-history");
  await fill("#count", 8);
  await click("#run");
  await click("#stopBatch");
  await page.locator("#launch").waitFor();
  assert.match(await get("#summary"), /0 \/ 0/);
  assert(!/NaN|Infinity/.test(await get("body")));
  checked("stop-without-counting");
  await click("#setup");
  await page.selectOption("[name=mm]", "17.6");
  await fill("[name=height]", 45);
  await fill("[name=yaw]", 40);
  await fill("[name=pitch]", -3);
  await page.selectOption("[name=push]", "3.5");
  await click("#settings [type=submit]");
  await click("#modes [data-mode=thick]");
  await fill("#count", 1);
  await click("#run");
  await batchDone(page);
  await click("#download");
  await exportedController(page, "thick");
  const custom = JSON.parse(await save(page, "[data-panel=json]")).batch.records;
  assert.equal(custom.length, 1);
  const r = custom[0];
  assert.deepEqual(
    [r.mm, r.mode, r.push, r.initialYaw, r.initialPitch, r.center[2]],
    [17.6, "thick", 3.5, 40, -3, 0.45],
  );
  assert(!r.warning);
  checked("thick-custom-impulse", { result: r.reason, time: r.floor, turns: r.turns });
}
try {
  const page = await open(1440, 900);
  try {
    await controls(page);
    await batches(page);
  } catch (error) {
    await snapshot(page, "error");
    console.error((await page.locator("body").innerText()).slice(0, 750));
    throw error;
  }
  assert.deepEqual(failures, []);
  assert.equal(await digest(), sha);
  await writeFile(new URL("actions.json", evidence), JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
