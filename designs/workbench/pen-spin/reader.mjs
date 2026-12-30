import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { offlineAppLimit } from "../offline-app-limit.mjs";
import { waitForReader } from "../industry/reader.mjs";

export const filename = "dex5s-pen-spin.html";
export const headline = "转笔仿真工作台 · Unitree Dex5-S";
export const sha = (data) => createHash("sha256").update(data).digest("hex");

export async function reader(screen, digest, url) {
  const host = screen
    .locator(`dialog iframe[title="${filename}"][sandbox="allow-scripts"]:visible`)
    .first();
  await waitForReader(screen, host);
  const owner = await (await host.elementHandle()).ownerFrame();
  for (let attempt = 1; attempt <= 4; attempt++) {
    const nested = host.contentFrame().locator('iframe[sandbox="allow-scripts"]');
    await nested.waitFor();
    // Check what the host actually loaded, before touching controls.
    const actual = await nested.evaluate(async (element) => {
      const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(element.srcdoc));
      return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, "0")).join("");
    });
    assert.equal(actual, digest);
    for (let i = 0; i < 8; i++) {
      const frame = await (await nested.elementHandle()).contentFrame();
      if (frame && !frame.isDetached() && frame.url() === "about:srcdoc") {
        await frame.locator("body[data-ready=yes]").waitFor({ state: "attached", timeout: 60000 });
        const initial = await frame.evaluate(() => {
          let isolated = false;
          try {
            void parent.parent.document;
          } catch {
            isolated = true;
          }
          return {
            origin: window.origin,
            isolated,
            backend: document.getElementById("surface").dataset.backend,
            width: innerWidth,
            height: innerHeight,
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        assert.equal(initial.origin, "null");
        assert.ok(initial.isolated && initial.overflow <= 1);
        assert.match(await frame.locator("#summary").innerText(), /111 \/ 128[\s\S]*108 \/ 128/);
        console.log("Reader", JSON.stringify(initial), "attempt", attempt);
        return { frame, host, initial };
      }
      await owner.page().waitForTimeout(300);
    }
    // A rendered opaque child can be missing from Chrome's debugging targets.
    // Reconnect only before entering any data.
    assert.equal(new URL(owner.url()).origin, new URL(url).origin);
    if (!owner.parentFrame()) await owner.goto("about:blank");
    await owner.goto(url, { waitUntil: "domcontentloaded" });
    await host.waitFor();
  }
  throw Error("Missing browser frame");
}

export async function compare(frame) {
  const click = (selector) => frame.locator(selector).first().click();
  await click("#setup");
  await frame.locator("[name=seed]").fill("845241");
  await click("#settings [type=submit]");
  await frame.locator("#modal").waitFor({ state: "hidden" });
  await frame.locator("#count").fill("1");
  await frame.locator("#pair").check();
  assert.match(await frame.locator("#rangeLabel").innerText(), /2 次/);
  await click("#run");
  await frame.locator("#busy").waitFor();
  await click("#pauseBatch");
  await frame.waitForFunction(() =>
    document.getElementById("worktext").textContent.includes("已暂停"),
  );
  await click("#pauseBatch");
  await frame.waitForFunction(() => !document.getElementById("launch").hidden, null, {
    timeout: 180000,
  });
  const stats = await frame.locator("#summary").innerText();
  assert.match(stats, /0 \/ 1[\s\S]*1 \/ 1/);
  assert.equal(await frame.locator("#failureCount").innerText(), "1");
  console.log("Real pair", stats.replaceAll("\n", " "));
  return stats;
}

export async function saveResult(screen, frame, kind) {
  const page = frame.page();
  const prompt = screen.getByRole("dialog", { name: /保存应用导出文件|Save app export/ });
  await frame.locator(`[data-panel="${kind}"]`).click();
  await prompt.waitFor({ timeout: 15000 });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    prompt.getByRole("button", { name: /保存文件|Save file/ }).click(),
  ]);
  await prompt.waitFor({ state: "hidden" });
  const bytes = await readFile(await download.path());
  assert.ok(bytes.length > 0 && bytes.length <= offlineAppLimit);
  console.log("Saved", download.suggestedFilename(), bytes.length, sha(bytes).slice(0, 12));
  return bytes.toString("utf8").replace(/^\ufeff/, "");
}

export async function checkPair(screen, frame) {
  await frame.locator("#download").click();
  const { batch } = JSON.parse(await saveResult(screen, frame, "json"));
  assert.equal(batch.seed, 845241);
  assert.equal(batch.records.length, 2);
  const a = batch.records.find((row) => row.mode === "base");
  const b = batch.records.find((row) => row.mode === "early");
  assert.deepEqual(a.center, b.center);
  assert.deepEqual(a.eye, b.eye);
  assert(!a.passed && b.passed);
  assert.equal(a.first, 55);
  assert.equal(a.floor, 103);
  assert.equal(b.turns.toFixed(2), "30.72");
  const csv = (await saveResult(screen, frame, "summary")).trim().split(/\r?\n/);
  assert.equal(csv.length, 3);
  await frame.locator("#dismiss").click();
  await frame.locator("#failed").click();
  const detail = frame.locator("[data-detail]").first();
  assert.match(await detail.innerText(), /845241/);
  await detail.click();
  const text = await frame.locator("#panel").innerText();
  assert.match(text, /0\.515/);
  console.log("Failure time", a.floor * 0.005, "turns", b.turns.toFixed(2));
  return { floor: a.floor * 0.005, turns: b.turns, firstContact: a.first * 0.005 };
}
