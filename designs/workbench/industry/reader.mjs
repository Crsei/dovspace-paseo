import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { description } from "./publication.mjs";
import { journey } from "./journey.mjs";

const digest = (content) => createHash("sha256").update(content).digest("hex");
const action = (page, name) => page.getByRole("button", { name, exact: true }).first();

export async function inspectCover(host, hash, live = false) {
  await host.waitFor();
  assert.equal(await host.getAttribute("sandbox"), live ? "allow-scripts" : "");
  const inner = host.contentFrame().locator("iframe");
  await inner.waitFor();
  assert.equal(await inner.getAttribute("sandbox"), live ? "allow-scripts" : "");
  // The static inner frame has no scripting context in some Chrome builds.
  // Verify its exact bytes, inert sandbox and useful authored markup directly.
  const source = await inner.getAttribute("srcdoc");
  assert.equal(digest(source), hash);
  assert.match(source, /<main [^>]*><div class="case-shell">/);
  assert.match(source, /静态(?:首帧|预览)/);
  assert.match(source, /<h1>[^<]+<\/h1>/);
  assert.doesNotMatch(source.split("<script")[0], /<main[^>]*data-ready/);
}

export async function openPreview(host, hash, url) {
  // Only retry a missing browser target, before any inputs. A rendered
  // srcdoc may temporarily have no Playwright frame in Chromium.
  const attempts = 5;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    assert.equal(await host.getAttribute("sandbox"), "allow-scripts");
    const inner = host.contentFrame().locator('iframe[sandbox="allow-scripts"]');
    await inner.waitFor();
    assert.equal(digest(await inner.getAttribute("srcdoc")), hash);
    const owner = await (await host.elementHandle()).ownerFrame();
    for (let probe = 0; probe < 5; probe++) {
      const frame = await (await inner.elementHandle()).contentFrame();
      if (frame && !frame.isDetached()) {
        await frame.locator("main[data-ready=yes]").waitFor({ timeout: 16000 });
        return frame.locator(".case-shell");
      }
      await owner.page().waitForTimeout(180);
    }
    console.log("No browser target for inner document", attempt);
    if (attempt === attempts) break;
    // Reopen only the frame that owns PM. Leave the Paseo host in place.
    assert.equal(new URL(url).origin, new URL(owner.url()).origin);
    if (!owner.parentFrame()) await owner.goto("about:blank");
    await owner.goto(url, { waitUntil: "domcontentloaded" });
    await waitForReader(owner, host);
  }
  throw Error("Interactive file did not open.");
}

async function testFile(root, id, keyboard) {
  // Cover both keyboard navigation and pointer input inside the nested reader.
  const activate = async (button) => {
    await button.waitFor();
    if (keyboard) await button.press("Enter");
    else await button.click();
  };
  const target = id || 6;
  const { default: model } = await import(`./r${target}.mjs`);
  if ((await root.locator("select[data-case]").inputValue()) !== "0")
    await root.locator("select[data-case]").selectOption("0");
  await activate(root.locator('button[data-shell="export"]'));
  const fileText = root.locator("textarea#output");
  assert.equal(
    await fileText.inputValue(),
    model.export(model.init(0)).text.replaceAll("\r\n", "\n"),
  );
  assert.equal(await root.locator("[data-shell=download]").count(), 1);
  await activate(root.locator("dialog [data-shell=copy]"));
  await root
    .locator(".wb-feedback")
    .filter({ hasText: /已选中|已复制/ })
    .waitFor();
  assert(
    await fileText.evaluate((el) => el.selectionStart === 0 && el.selectionEnd === el.value.length),
  );
  await activate(root.locator("dialog [data-shell=close]"));
  if (!id) {
    const visible = root.locator('button[data-act="visible"][data-val="station"]');
    await activate(visible);
    assert.equal(await visible.getAttribute("aria-pressed"), "false");
    await activate(root.locator("button[data-shell=save]"));
    await activate(root.locator("dialog button[data-shell=fork]"));
    const saved = await root.locator("dialog textarea").inputValue();
    assert.match(saved, /^<!doctype html>/);
    assert.match(saved, /id="wb-resume"/);
    assert.match(saved, /"hidden":\{"station":true\}/);
    assert(!saved.includes("pm-attachment:"));
    await activate(root.locator("dialog button[data-shell=close]"));
    await activate(root.locator("button[data-shell=undo]"));
    assert.equal(await visible.getAttribute("aria-pressed"), "true");
    await journey(root, undefined, activate);
    return;
  }
  const { check } = await import(`./r${id}.test.mjs`);
  await check(root);
  if (await root.locator("dialog[open]").count())
    await root.locator("button[data-shell=close]").click();
  const scenario = root.locator("select[data-case]");
  await scenario.selectOption("1");
  const text = await root.locator("#verdict").innerText();
  assert(text.length > 6);
  const open = (name) => root.locator(`button[data-shell="${name}"]`).first().click();
  await open("evidence");
  assert((await root.locator("dialog").innerText()).length > 18);
  await open("close");
  await open("handoff");
  const note = root.locator("textarea#handoff");
  const original = await note.inputValue();
  assert(original.length > 20);
  await note.fill(original + " 核对工况");
  await open("close");
  await open("handoff");
  assert.equal(await note.inputValue(), original + " 核对工况");
  await open("close");
  assert.equal(await root.locator("#verdict").innerText(), text);
}

// The heading and line breaks change when the reader expands. Compare the
// document and live control values independently of the current CSS layout.
function sessionState(root) {
  return root.evaluate((el) => ({
    text: el.textContent,
    inputs: Array.from(el.querySelectorAll("input,select,textarea"), (field) => [
      field.value,
      field.checked ?? null,
    ]),
    toggles: Array.from(el.querySelectorAll("[aria-pressed]"), (b) =>
      b.getAttribute("aria-pressed"),
    ),
    disclosures: Array.from(el.querySelectorAll("details"), (d) => d.open),
  }));
}

// Both actions below belong to the read-only PM loading error screens.
// Neither resubmits a delivery nor restarts a running interactive document.
export async function waitForReader(page, ready) {
  const reload = page.locator("main.route-feedback button").filter({ hasText: "重新加载并重试" });
  const reread = page
    .getByRole("button", { name: "重新读取", exact: true, disabled: false })
    .first();
  let retries = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    await ready.or(reload).or(reread).first().waitFor();
    if (await ready.isVisible()) return retries;
    if (await reload.isVisible()) await reload.click();
    else if (
      (await reread.isVisible()) &&
      (await page.getByText("无法读取完整交付记录", { exact: true }).first().isVisible())
    )
      await reread.click();
    else break;
    retries++;
    console.log("Reopened read-only PM view after a loading error");
  }
  await ready.waitFor();
  return retries;
}

export async function readRelease(
  page,
  { entry, url, task, width, capture, checkDownloads, keyboard = false, openGallery = false },
) {
  const { id, sha256, name } = entry;
  const host = page.locator(`dialog iframe[title="${name}"]:visible`);
  if (openGallery) {
    const query = new URL(url).searchParams;
    const item = page.locator(
      `[data-wb-key="release:${query.get("display")}:${query.get("version")}"]`,
    );
    assert((await item.innerText()).includes(entry.headline));
    const thumbnail = item.locator("xpath=ancestor::article[1]").locator("iframe").first();
    await item.scrollIntoViewIfNeeded();
    await inspectCover(thumbnail, sha256);
    await capture("cover", thumbnail);
    await item.click();
  } else {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  }
  const retries = await waitForReader(page, host);
  assert.equal(new URL(url).searchParams.get("task"), task);
  const root = await openPreview(host, sha256, url);
  const fits = () =>
    root.evaluate((el) => ({
      fit: el.ownerDocument.documentElement.scrollWidth <= innerWidth + 1,
      width: innerWidth,
    }));
  const surface = await fits();
  assert(surface.fit);
  await capture("running", host);
  // After checking the fitted view, use PM's own zoom control for the
  // detailed pointer checks. A small screen might host a desktop canvas.
  const scale = action(page, "原始大小");
  const fitted =
    !keyboard &&
    width === 390 &&
    (await scale.isVisible()) &&
    (await scale.innerText()).trim() !== "100%";
  if (fitted) {
    await scale.click();
    await scale.filter({ hasText: "100%" }).waitFor();
  }
  await testFile(root, id, keyboard);
  assert((await fits()).fit);
  // The close event removes the transient form after dialog.close() returns.
  // Compare stable values, then reopen the draft to check its actual contents.
  await root.locator("dialog.wb-dialog:not([open]):empty").waitFor({ state: "attached" });
  const changed = await sessionState(root);
  await action(page, "全屏查看").click();
  await action(page, "退出全屏").waitFor();
  assert.deepEqual(await sessionState(root), changed);
  assert((await fits()).fit);
  await capture("full", host);
  await action(page, "退出全屏").click();
  const openedTools = !(await action(page, "说明").isVisible());
  if (openedTools) await action(page, "任务与工具").click();
  await action(page, "说明").click();
  await page.getByText(description(entry), { exact: false }).first().waitFor();
  const downloads = await checkDownloads?.();
  await action(page, "关闭面板").click();
  if (openedTools) {
    const sheet = page.locator('[role="dialog"]:has([data-wb-actions-panel])');
    if (await sheet.isVisible())
      await sheet
        .getByRole("button", { name: /关闭/ })
        .first()
        .click();
    else if (await action(page, "收起右侧栏").isVisible()) await action(page, "收起右侧栏").click();
    await action(page, "任务与工具").waitFor();
  }
  await host.waitFor();
  assert.deepEqual(await sessionState(root), changed);
  if (id) {
    await root.locator("button[data-shell=handoff]").first().click();
    assert.match(await root.locator("textarea#handoff").inputValue(), / 核对工况$/);
    await root.locator("button[data-shell=close]").click();
  }
  assert.equal(await host.getAttribute("sandbox"), "allow-scripts");
  if (fitted) await action(page, "适宽").click();
  return {
    id,
    sha256,
    width,
    inner: surface.width,
    retries,
    static: openGallery,
    automatic: true,
    actions: true,
    preserved: true,
    fullscreen: true,

    downloads,
    keyboard,
    fitted,
  };
}
