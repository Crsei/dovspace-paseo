import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const folder = resolve(process.argv[2] ?? "artifacts/r121");
const source = readFileSync(join(folder, "weekly-replay.html"), "utf8");
const { isolatedDocument } = await import(
  fileURLToPath(
    new URL(
      "../../../../project-management-agent-v4/apps/web/src/features/pm/delivery/offline-app.ts",
      import.meta.url,
    ),
  )
);
const b = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
const checks = [];
try {
  for (const width of [1280, 390, 320]) {
    const page = await b.newPage({
      viewport: { width, height: 850 },
      timezoneId: "Asia/Shanghai",
      colorScheme: width === 390 ? "dark" : "light",
      offline: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setContent(isolatedDocument(source, false));
    const frame = page.frameLocator("iframe");
    assert.match(await frame.locator("body").innerText(), /自动退回/);
    assert.equal(await frame.locator("#screen span").count(), 0);
    await page.goto("about:blank");
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 140));
    });
    await page.setContent(isolatedDocument(source, true));
    const counts = async () =>
      frame.locator("article pre").evaluateAll((rows) => rows.map((r) => r.textContent));
    await frame.locator("#screen span").first().waitFor({ timeout: 6000 });
    const expected = ["first", "fixed"].map((name) =>
      readFileSync(join(folder, name + ".csv"), "utf8"),
    );
    assert.deepEqual(await counts(), expected);
    assert.equal(await frame.locator(".step").count(), 8);
    await page.screenshot({ path: join(folder, "initial-" + width + ".png") });
    await frame.locator("#one").click();
    assert.deepEqual(await counts(), ["无数据", expected[1].split("\n")[1]]);
    await frame.locator("#clear").click();
    assert.equal(await frame.locator("#screen span").count(), 3);
    await frame.locator("#restore").click();
    assert.deepEqual(await counts(), expected);
    for (const code of [0, 1, 0]) {
      await frame.locator("#mutation").click();
      assert.match(await frame.locator("#proof").innerText(), new RegExp("退出码 " + code));
    }
    await frame.locator("section details summary").click();
    await frame.locator("section details pre").last().scrollIntoViewIfNeeded();
    assert.equal(await frame.locator("body").evaluate((x) => x.scrollWidth > x.clientWidth), false);
    assert.deepEqual(errors, []);
    await page.screenshot({ path: join(folder, "history-" + width + ".png") });
    await page.close();
    checks.push({ width, first: 1, fixed: 2, clear: 3, mutation: [0, 1, 0] });
  }
  writeFileSync(
    join(folder, "browser.json"),
    JSON.stringify(
      { version: b.version(), sha256: createHash("sha256").update(source).digest("hex"), checks },
      null,
      2,
    ),
  );
  console.log("Chrome", b.version(), checks);
} finally {
  await b.close();
}
