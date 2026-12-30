import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { filename } from "./catalog.mjs";
import { exercise } from "./exercise.mjs";
export async function readVersion(page, { meta, url, width, sha256, capture, scopeId }) {
  const id = meta.id;
  const host = page.locator('dialog iframe[title="' + filename(id) + '"]:visible');
  const inner = host.contentFrame().locator("iframe");
  const show = (name) => page.getByRole("button", { name, exact: true }).first();
  const start = show("信任并运行此文件"),
    stop = show("停止并重置");
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await host.waitFor();
  const ref = page.locator('[data-wb-task="' + scopeId + '"]').first();
  await ref.waitFor();
  await start.scrollIntoViewIfNeeded();
  await inner.waitFor();
  const staticFile = async () => {
    assert.equal(await host.getAttribute("sandbox"), "");
    assert.equal(await inner.getAttribute("sandbox"), "");
    const actual = await inner.getAttribute("srcdoc");
    assert.equal(createHash("sha256").update(actual).digest("hex"), sha256);
  };
  await staticFile();
  await page.waitForTimeout(250);
  await capture("before", host);
  let frame;
  for (let i = 0; i < 4; i++) {
    await start.click();
    await stop.waitFor();
    await host.contentFrame().locator('iframe[sandbox="allow-scripts"]').waitFor();
    await page.waitForTimeout(470);
    const outer = await (await host.elementHandle()).contentFrame();
    if (outer?.childFrames().length) {
      frame = host.contentFrame().frameLocator("iframe");
      break;
    }
    await stop.click();
    await start.waitFor();
    await staticFile();
  }
  assert(frame, "Chrome did not attach to nested frame");
  await frame.locator("main[data-ready=yes]").waitFor();
  await page.mouse.move(1, 1);
  await capture("running", host);
  const result = await exercise(id, frame, () => capture("action", host));
  // Verify a user change survives reading the notes and returning to the app.
  const key = {
    "TASK-071": "first-projects",
    "TASK-070": "range-all",
    "TASK-073": "access-revoke",
    "TASK-065": "first",
  }[id];
  const text = () => frame.locator("main").innerText();
  const original = await text();
  await frame.locator('[data-do="' + key + '"]').click();
  const changed = await text();
  assert.notEqual(changed, original);
  await show("说明").click();
  await page.getByText(meta.intro, { exact: false }).first().waitFor();
  const note = page
    .locator("a")
    .filter({ hasText: /原始报告|原版步骤/ })
    .first();
  await note.waitFor();
  const previous = await note.getAttribute("href");
  assert.ok(
    previous?.includes("/projects/") &&
      previous?.includes(id === "TASK-065" ? "/files?" : "version=1"),
  );
  await capture("notes");
  await show("试用").click();
  await host.waitFor();
  assert.equal(await text(), changed);
  await stop.click();
  await start.waitFor();
  await staticFile();
  return {
    ...result,
    sha256,
    width,
    static: true,
    preserved: true,
    notes: true,
    resetAfterStop: true,
  };
}
