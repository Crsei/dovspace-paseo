// Run the workspace document collection against a disposable PM API, worker and
// database. Only built Web assets come from the checkout.
import assert from "node:assert/strict";
import { accessSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";

const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const web = path.resolve(process.env.PM_DOCUMENTS_WEB ?? path.join(pm, "apps/web/dist"));
accessSync(path.join(web, "index.html"));
const out = path.resolve(process.env.PM_DOCUMENTS_OUT ?? "artifacts/pm-documents");
const { createLocalProjectFixture } = await import(path.join(pm, "tests/local-project-fixture.ts"));
const { configureDocumentSources } = await import(
  path.join(pm, "tests/document-sources-fixture.ts")
);
mkdirSync(out, { recursive: true });

async function seed({ fixture, workspace }) {
  const docs = path.join(fixture.coreRoot, workspace, "docs");
  mkdirSync(docs, { recursive: true });
  for (let i = 1; i <= 40; i++) {
    const id = "DOC-" + String(i).padStart(3, "0");
    const title = i === 1 ? "跨月导出的核对步骤" : "周报字段对照 " + i;
    const content = i === 1 ? "最初只导出开始日。" : "按日期核对项目和工时。";
    writeFileSync(
      path.join(docs, id + ".md"),
      [
        "---",
        "schema: pm/v1",
        "id: " + id,
        "entity: document",
        "project: PRJ-001",
        ...(i === 1 ? ["related_to: [TASK-001]"] : []),
        "---",
        "# " + title,
        "",
        content,
        "",
      ].join("\n"),
      { flag: "wx" },
    );
  }
  const api = "/api/v1/workspaces/" + workspace;
  const file = api + "/core/files/DOC-001";
  const versions = async () => {
    const reply = await fixture.request(api + "/change-history/query", {
      method: "POST",
      body: { target: { kind: "core", entityId: "DOC-001" }, includeRelated: false },
    });
    assert.equal(reply.status, 200);
    return reply.body;
  };
  let current = (await fixture.request(file)).body;
  assert(current.revision);
  // Let the initial filesystem observation finish before making two manual edits.
  for (
    let i = 0;
    !(await versions()).items.some((v) => v.afterRevision === current.revision);
    i++
  ) {
    assert(i < 100, "Missing initial snapshot");
    await delay(300);
  }
  for (const [before, after] of [
    ["最初只导出开始日。", "暂不计入最后一天。"],
    ["暂不计入最后一天。", "结束日按上海时区计算，包含 3 月 1 日。"],
  ]) {
    const raw = current.raw.replace(before, after);
    assert.notEqual(raw, current.raw);
    const saved = await fixture.request(file, {
      method: "PUT",
      body: { revision: current.revision, raw },
    });
    assert.equal(saved.status, 200);
    current = saved.body;
  }
  const directories = ["产品规范", "测试记录"].map((name) => {
    const root = path.join(fixture.parents[0], name);
    mkdirSync(path.join(root, "导出"), { recursive: true });
    writeFileSync(path.join(root, "导出", "核对步骤.md"), "# " + name + "\n\n" + name + "的正文。");
    return root;
  });
  await configureDocumentSources(fixture, "PRJ-001", directories, 0);
  await configureDocumentSources(fixture, "PRJ-002", [directories[1]], 0);
  return versions;
}

async function verifyInspector({ page, root, inspector, screenshot, content, history }) {
  const cards = root.getByRole("button", { name: "卡片视图" });
  const list = root.getByRole("button", { name: "列表视图" });
  const order = () =>
    root.locator("[data-doc-key]").evaluateAll((items) => items.map((el) => el.dataset.docKey));
  const keys = await order();
  await cards.click();
  await root.locator(".dc-card").first().waitFor();
  assert.deepEqual(await order(), keys);
  assert.equal(content.length, 0);
  assert.equal(history.length, 0);
  const first = root.locator('[data-doc-key="native:DOC-001"]');
  assert((await first.innerText()).includes("包含 3 月 1 日"));
  await screenshot("cards");
  await first.locator(".dc-eye").click();
  await inspector.getByRole("button", { name: "版本历史" }).click();
  const entries = inspector.locator(".dc-version");
  await entries.nth(1).waitFor();
  await inspector.getByRole("button", { name: "比较版本" }).click();
  await entries.first().click();
  await entries.nth(1).click();
  await inspector.locator(".dc-history-tools .primary-button").click();
  const comparison = page.locator(".dc-comparison");
  await comparison.locator(".change-history-comparison").waitFor();
  const compared = await comparison.innerText();
  assert(compared.includes("暂不计入最后一天") && compared.includes("包含 3 月 1 日"));
  await screenshot("comparison");
  await page.keyboard.press("Escape");
  await comparison.waitFor({ state: "hidden" });
  await inspector.getByRole("button", { name: "关联任务" }).click();
  const task = inspector.locator("[data-related-task=TASK-001]");
  await task.click();
  await page.waitForURL(/entities\/TASK-001/);
  await page.goBack();
  await task.waitFor();
  await screenshot("linked");
  await inspector.locator(".dc-close").click();
  await list.click();
  await root.locator(".dc-table").waitFor();
  // Native rows may be visible while authorized external folders are still loading.
  await root
    .locator("tr[data-doc-key]")
    .nth(keys.length - 1)
    .waitFor();
  assert.deepEqual(await order(), keys);
  assert(!history.some((url) => url.endsWith("/acknowledge")));
}

async function verify(browser, state, width) {
  const phone = width === 390;
  const context = await browser.newContext({
    viewport: { width, height: phone ? 844 : 900 },
    isMobile: phone,
    hasTouch: phone,
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  try {
    await context.addCookies([state.cookie]);
    const page = await context.newPage();
    const errors = [];
    const content = [];
    const history = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.includes("/change-history/")) history.push(url.pathname);
      if (/\/document-sources\/[^/]+\/content$/.test(url.pathname)) content.push(url.pathname);
    });
    const root = page.locator("[data-testid=document-collection]");
    const search = root.getByRole("searchbox");
    const row = (name) => root.locator("tr[data-doc-key]").filter({ hasText: name }).first();
    const inspector = root.locator(".dc-inspector");
    const screenshot = async (name) => {
      assert(
        await root.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.screenshot({ path: path.join(out, name + "-" + width + ".png") });
    };
    await page.goto(state.origin + "/pm/" + state.workspace + "/documents?project=PRJ-001", {
      waitUntil: "domcontentloaded",
    });
    await row("核对步骤.md").waitFor();
    await screenshot("list");
    await verifyInspector({ page, root, inspector, screenshot, content, history });
    await search.fill("结束日");
    await root.locator("tr[data-doc-key]").nth(1).waitFor({ state: "detached" });
    await row("DOC-001").locator(".dc-eye").click();
    await inspector.getByText(/包含 3 月 1 日/).waitFor();
    assert.equal(content.length, 0);
    await screenshot("search");
    await page.keyboard.press("Escape");
    await inspector.waitFor({ state: "hidden" });
    await search.fill("");
    await row("测试记录").waitFor();
    const button = row("测试记录").locator(".dc-eye");
    await button.scrollIntoViewIfNeeded();
    const offset = () => root.locator(".dc-scroll").evaluate((el) => el.scrollTop);
    const before = await offset();
    assert(before > 0);
    await button.click();
    await inspector.getByText("测试记录的正文。").waitFor();
    assert.equal(content.length, 1);
    await screenshot("preview");
    await inspector.getByRole("button", { name: "打开原文" }).click();
    await page.waitForURL(/externalSourceId=/);
    await page.locator(".document-workbench-toolbar button").first().click();
    await inspector.getByText("测试记录的正文。").waitFor();
    await inspector.locator(".dc-close").click();
    await button.waitFor({ state: "visible" });
    assert(await button.evaluate((el) => el === document.activeElement));
    assert(Math.abs((await offset()) - before) < 4);
    await screenshot("return");
    assert.deepEqual(errors, []);
    console.log("Documents OK", width, "scroll", before, await offset());
  } finally {
    await context.close();
  }
}

await withDatabase(pm, () =>
  withWorkspace(
    createLocalProjectFixture,
    pm,
    { pm: web, agentWeb: web },
    { projects: 2, tasksPerProject: 1 },
    async (state) => {
      const versions = await seed(state);
      const reviewed = (await versions()).reviewedThrough;
      const browser = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
      try {
        for (const width of [1440, 390]) await verify(browser, state, width);
        assert.equal((await versions()).reviewedThrough, reviewed);
      } finally {
        await browser.close();
      }
    },
  ),
);
