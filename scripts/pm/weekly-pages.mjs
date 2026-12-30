// A1: use the production entry points against disposable PM data. The execution
// board is controlled; no operator account, external provider or real CI is involved.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { projectId, taskId, criteria, publish } from "./weekly-fixture.mjs";

const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const out = path.resolve(process.env.WB_OUT ?? "artifacts/weekly-pages");
const file = (name) => path.join(out, name);
const today = new Date().toISOString();
const title = "周报导出支持跨月日期范围";
const sessions = ["input", "approval", "failed"].map((state, i) => ({
  state,
  id: "native:weekly-" + i,
  agentId: "weekly-" + i,
  agent: ["开发助手", "测试助手", "核查助手"][i],
  source: "native",
  projectId,
  taskId,
  title: ["导出范围按哪个时区计算？", "测试目录授权", "CSV 漏掉了结束日"][i],
  model: null,
  effort: null,
  branch: null,
  labels: [],
  needsMe: i === 0 ? 1 : 0,
  canRead: true,
  canSend: false,
  canLink: false,
  runId: "d5a19de4-6c1d-4453-911c-cd72d435131" + i,
  startedAt: today,
  finishedAt: i === 2 ? today : null,
}));
export async function weeklyBoard(state, roots) {
  const streams = new Set();
  let pending = true;
  const data = () => ({
    sessions: sessions.filter((s) => pending || s.state !== "input"),
    unavailable: [],
    viewerId: state.fixture.owner.id,
  });
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    const json = (v) =>
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(v));
    if (url.pathname === "/api/collaboration/task-sessions/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
      streams.add(res);
      res.once("close", () => streams.delete(res));
      res.write("event: board\ndata: " + JSON.stringify(data()) + "\n\n");
      return;
    }
    if (url.pathname === "/api/collaboration/task-sessions") return json(data());
    const detail = /^\/api\/collaboration\/task-sessions\/([^/]+)\/detail$/.exec(url.pathname);
    if (detail) {
      const session = data().sessions.find((row) => row.id === decodeURIComponent(detail[1]));
      if (
        session &&
        url.searchParams.get("workspaceId") === state.workspace &&
        url.searchParams.get("projectId") === projectId
      ) {
        const questions = [
          "导出范围按哪个时区计算？",
          "结束当天是否计入？",
          "需要核对哪份输出？",
        ].map((prompt, i) => ({ id: "weekly-" + i, prompt, options: [] }));
        const requests =
          session.state === "input"
            ? [
                {
                  id: "timezone",
                  kind: "user_input",
                  title: "跨月周报",
                  questions,
                  respondable: true,
                },
              ]
            : [];
        const messages =
          session.state === "failed"
            ? [{ role: "system", text: "页面 2 天，导出明细只有 1 天。" }]
            : [];
        return json({ session, requests, messages, runs: [], artifacts: [] });
      }
    }
    if (url.pathname === "/api/task-deliveries/signals")
      return json({
        actorId: state.fixture.owner.id,
        workspaceId: state.workspace,
        projectId: url.searchParams.get("projectId"),
        rows: [],
      });
    res.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  roots.agent = "http://127.0.0.1:" + server.address().port;
  return {
    setPending(v) {
      pending = v;
      for (const stream of streams)
        stream.write("event: board\ndata: " + JSON.stringify(data()) + "\n\n");
    },
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}

export async function view(browser, state, width) {
  const context = await browser.newContext({
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: "light",
    reducedMotion: "reduce",
    viewport: { width, height: width === 390 ? 844 : 900 },
  });
  await context.addCookies([state.cookie]);
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(65000);
  const errors = [];
  let requests = 0;
  page.on("requestfailed", (r) => {
    if (["script", "stylesheet", "document"].includes(r.resourceType()))
      console.log("resource", new URL(r.url()).pathname.split("/").at(-1), r.failure()?.errorText);
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", () => requests++);
  const root = state.origin + "/pm/" + state.workspace;
  const project = root + "/projects/" + projectId;
  const goto = async (url, embedded = false) => {
    const start = Date.now();
    await openReadPage(
      page,
      embedded
        ? state.origin +
            "/project-management?pmPath=" +
            encodeURIComponent(url.slice(state.origin.length))
        : url,
    );
    return { start, p: embedded ? page.frameLocator("iframe[data-pm-theme=paseo]").first() : page };
  };
  const record = async (key, start, p = page) => {
    const info = await p.locator("body").evaluate((b) => ({
      scroll: Math.max(0, ...Array.from(b.querySelectorAll("*"), (e) => e.scrollTop)),
      focus: b.ownerDocument.activeElement?.tagName,
      overflow:
        b.ownerDocument.documentElement.scrollWidth - b.ownerDocument.documentElement.clientWidth,
    }));
    const sample = { key, ms: Date.now() - start, requests, ...info };
    assert.ok(info.overflow <= 1, JSON.stringify(sample));
    assert.deepEqual(errors, []);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(350);
    await page.screenshot({ path: file(key + ".png"), animations: "disabled" });
    console.log(key);
    return sample;
  };
  return { context, page, goto, record, root, project, requests: () => requests };
}

export async function readPages({
  browser,
  state,
  roots,
  build,
  side,
  width,
  board,
  embedded = false,
  first,
}) {
  roots.pm = path.resolve(build);
  const { context, page, goto, record, root, project } = await view(browser, state, width);
  const samples = [];
  const shot = (label, start, p) =>
    record((embedded ? "embedded-" : "") + label + "-" + width + "-" + side, start, p).then((r) =>
      samples.push(r),
    );
  try {
    const home = await goto(root + "/home", embedded);
    await home.p
      .getByText(/导出范围按哪个时区计算/)
      .first()
      .waitFor();
    await home.p.getByText("项目进度", { exact: true }).first().waitFor();
    await page.waitForTimeout(750);
    await shot("home", home.start, home.p);
    if (!embedded && side === "after") {
      const group = page.locator("[data-home-task]");
      await group.waitFor();
      assert.equal(await group.count(), 1);
      const primary = group.getByRole("link", { name: /处理请求/ }).first();
      assert.equal(
        new URL(await primary.getAttribute("href"), project).searchParams.get("agentSession"),
        sessions[0].id,
      );
      await group.locator("summary").click();
      await page.getByText("CSV 漏掉了结束日", { exact: false }).first().waitFor();
      await shot("expanded", Date.now(), page);
      board.setPending(false);
      await page
        .getByText(/导出范围按哪个时区计算/)
        .first()
        .waitFor({ state: "hidden" });
      await page
        .getByText(/CSV 漏掉了结束日/)
        .first()
        .waitFor();
      assert.equal(await page.locator("[data-home-task]").count(), 1);
      board.setPending(true);
    }
    const task = await goto(project + "/entities/" + taskId, embedded);
    await task.p.locator(".task-detail-surface").waitFor();
    await task.p
      .getByText(/CSV 记录与页面一致/)
      .first()
      .waitFor();
    if (side === "after")
      await task.p
        .locator(embedded ? '[data-check-state="recorded"]' : '[data-check-state="conflict"]')
        .first()
        .waitFor();
    await page.waitForTimeout(800);
    await shot("detail", task.start, task.p);
    if (side === "after" && !embedded && first) {
      const link = page.locator('[data-check-state="conflict"] a').first();
      await link.click();
      const dest = new URL(page.url());
      assert.equal(dest.searchParams.get("display"), first.post);
      assert.equal(dest.searchParams.get("reviewFocus"), first.evidence);
      await page.getByText("证据冲突", { exact: true }).first().waitFor();
      await page.getByText("weekly.csv", { exact: true }).first().waitFor();
      await shot("check", task.start, page);
      await page.getByRole("button", { name: "就此版请求补测", exact: true }).click();
      const editor = page.getByLabel("需要补测什么？");
      await editor.waitFor();
      await page.waitForFunction((el) => el.value.includes("CSV"), await editor.elementHandle());
      const value = await editor.inputValue();
      assert.ok(value.includes(criteria[1]) && value.includes("2024-02-29"));
      await shot("retest", task.start, page);
      if (width === 1440) {
        await page.getByRole("button", { name: "核对请求", exact: true }).click();
        await page.getByRole("button", { name: "确认发布评论", exact: true }).click();
        await page.getByText("请求已发布。", { exact: true }).waitFor();
      }
    }
    writeFileSync(file(samples[0].key + ".json"), JSON.stringify(samples, null, 2));
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(-340));
    await page.screenshot({ path: file("debug-" + width + ".png") });
    throw e;
  } finally {
    await context.close();
  }
}

async function baseline() {
  const roots = { pm: process.env.WB_ORIGINAL, paseo: process.env.WB_PASEO };
  mkdirSync(out, { recursive: true });
  await withDatabase(pm, (create) =>
    withWorkspace(
      create,
      pm,
      roots,
      { projects: 2, tasksPerProject: process.env.WB_DRAFT ? 0 : 3 },
      async (state) => {
        const { fixture: f, workspace } = state;
        const board = await weeklyBoard(state, roots);
        const browser = await chromium.launch({ channel: "chrome" });
        try {
          if (process.env.WB_DRAFT) {
            await createWeekly({ browser, state, roots, build: process.env.WB_CURRENT });
            return;
          }
          if (process.env.WB_HIDDEN_ONLY) {
            const { measureHiddenBoard } = await import("./weekly-visibility.mjs");
            const metrics = await measureHiddenBoard(state, projectId);
            writeFileSync(file("visibility.json"), JSON.stringify(metrics, null, 2));
            return;
          }
          const edit = (id, heading, body = "") => {
            const src = path.join(f.coreRoot, workspace, "work-items", id + ".md");
            writeFileSync(
              src,
              readFileSync(src, "utf8").split("# ")[0] + "# " + heading + "\n\n" + body + "\n",
            );
          };
          edit(taskId, title, "## 验收标准\n\n" + criteria.map((t) => "- [ ] " + t).join("\n"));
          edit("TASK-003", "仅末列命中 · " + "跨月范围核对与长标题复查".repeat(6));
          const base = "/api/v1/workspaces/" + workspace;
          const revision = (await f.request(base + "/entities/" + taskId)).body.data.sourceRevision;
          if (process.env.WB_BOARD_ONLY) return await boardMetrics(browser, state);
          const first = await publish(f, browser, revision, false);
          if (process.env.WB_EDGES) return await checkEdges(browser, state, first);
          for (const width of [1440, 390])
            await readPages({
              browser,
              state,
              roots,
              build: roots.pm,
              side: "before",
              width,
              board,
            });
          if (roots.paseo)
            await readPages({
              browser,
              state,
              roots,
              build: roots.pm,
              side: "before",
              width: 1440,
              board,
              embedded: true,
            });
          const second = await publish(f, browser, revision, true);
          assert.ok(!first.passed && second.passed && first.post !== second.post);
          writeFileSync(
            file("baseline.json"),
            JSON.stringify({ first, second, revision }, null, 2),
          );
          if (process.env.WB_BOARD) await boardMetrics(browser, state);
        } finally {
          await browser.close();
          board.close();
        }
      },
    ),
  );
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await baseline();

async function boardMetrics(browser, state) {
  const metrics = { cold: [], search: [] };
  for (let run = 0; run < 5; run++) {
    const { page, context, goto, record, project, requests } = await view(browser, state, 1440);
    try {
      const { start } = await goto(project + "/issues?view=kanban");
      const card = page.locator(".card-title").filter({ hasText: "仅末列命中" }).first();
      await card.waitFor({ timeout: 65000 });
      metrics.cold.push({ ms: Date.now() - start, requests: requests() });
      if (run !== 4) continue;
      const input = page.locator('input[type="search"][aria-label="搜索任务"]:visible').first();
      await input.waitFor({ timeout: 5000 });
      const other = page.locator(".card-title").filter({ hasText: title }).first();
      for (let i = 0; i < 30; i++) {
        await input.fill("");
        await other.waitFor();
        const t = Date.now();
        await input.fill("仅末列");
        await other.waitFor({ state: "hidden" });
        await card.waitFor({ timeout: 65000 });
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
            ),
        );
        metrics.search.push(Date.now() - t);
      }
      await record("last-column", start);
      await input.fill("");
      await other.waitFor();
      const visibility = await page.evaluate(() => document.visibilityState);
      const tab = await context.newPage();
      await tab.bringToFront();
      const hidden = await page.evaluate(() => document.visibilityState);
      const from = requests();
      await tab.waitForTimeout(1000);
      metrics.secondTab = { visibility, hidden, requests: requests() - from };
      await page.bringToFront();
      await context.setOffline(true);
      await page.waitForTimeout(900);
      await record("offline", start);
      await context.setOffline(false);
    } finally {
      await context.close();
      writeFileSync(file("metrics.json"), JSON.stringify(metrics, null, 2));
    }
  }
}

export async function createWeekly({ browser, state, roots, build, width = 1440, confirm = true }) {
  roots.pm = path.resolve(build);
  const { context, page, goto, root, record } = await view(browser, state, width);
  const countTasks = async () =>
    (
      await state.fixture.request("/api/v1/workspaces/" + state.workspace + "/core/workspace")
    ).body.files.filter((x) => x.entity.entity === "work_item").length;
  const before = await countTasks();
  const events = [];
  page.on("request", (r) => {
    if (r.method() === "POST") events.push(new URL(r.url()).pathname.split("/").at(-1));
  });
  try {
    const { start } = await goto(root + "/home");
    const text = page.getByLabel("问题或想法", { exact: true });
    const draft = page.getByRole("button", { name: "整理为任务", exact: true });
    await text.waitFor();
    const question = "跨月周报为什么少一天？";
    // Disconnect after initial workspace and permission reads. Going offline
    // while the shell still resolves the session tests a different flow.
    await page
      .getByLabel("草稿项目", { exact: true })
      .locator('option[value="PRJ-001"]')
      .waitFor({ state: "attached" });
    await page.locator("button:enabled").filter({ hasText: "新建任务" }).first().waitFor();
    await text.focus();
    await context.setOffline(true);
    await text.fill(question);
    await context.setOffline(false);
    await page.reload({ waitUntil: "domcontentloaded" });
    assert.equal(await text.inputValue(), question);
    if (process.env.WB_ACCESS === "1") {
      const { resumeWeekly } = await import("./weekly-access.mjs");
      await resumeWeekly({ page, state, roots, width, root, text });
      // The only permitted account change is the explicitly saved profile.
      events.length = 0;
      assert.equal(await text.inputValue(), question);
      assert.equal(await countTasks(), before);
    }
    await draft.click();
    await page.getByTestId("new-task-title").waitFor();
    assert.ok(new URL(page.url()).pathname.endsWith("/issues/new"));
    assert.equal(await page.getByTestId("new-task-title").inputValue(), question);
    const back = page.getByRole("button", { name: "返回", exact: true }).first();
    if (await back.isVisible()) await back.click();
    else await page.goBack();
    assert.equal(await text.inputValue(), question);
    assert.equal(await countTasks(), before);
    await page.getByLabel("草稿项目", { exact: true }).selectOption(projectId);
    const input =
      title +
      "\n\n" +
      question +
      "\n\n## 验收标准\n\n" +
      criteria.map((c) => "- [ ] " + c).join("\n");
    const privateLine = "个人备忘不共享";
    await text.fill(input + "\n" + privateLine);
    await text.evaluate((el, end) => {
      el.focus();
      el.setSelectionRange(0, end);
      el.dispatchEvent(new Event("select", { bubbles: true }));
      document.dispatchEvent(new Event("selectionchange"));
    }, input.length);
    await page.getByText("仅选中片段", { exact: true }).waitFor({ timeout: 4000 });
    await record("draft-home-" + width, start);
    await draft.click();
    await page.getByTestId("new-task-title").waitFor();
    assert.ok(new URL(page.url()).pathname.endsWith("/projects/" + projectId + "/issues/new"));
    assert.equal(await page.getByTestId("new-task-title").inputValue(), title);
    assert.ok(!decodeURIComponent(page.url()).includes(question));
    await record("draft-review-" + width, start);
    assert.equal(await countTasks(), before);
    assert.ok(!events.includes("commands"));
    if (confirm) {
      await page.getByTestId("create-task-submit").click();
      await page.locator(".task-detail-surface").waitFor({ timeout: 17500 });
      assert.equal(await countTasks(), before + 1);
      const created = (
        await state.fixture.request("/api/v1/workspaces/" + state.workspace + "/core/workspace")
      ).body.files.find((x) => x.entity.entity === "work_item" && x.entity.title === title);
      assert.ok(created, "expected created task");
      assert.ok(!created.raw.includes(privateLine));
      assert.ok(created.raw.includes(criteria[1]));
      console.log("created", created.id);
      assert.equal(created.id, taskId);
    }
  } catch (e) {
    console.log("draft", (await page.locator("body").innerText()).slice(-680), events);
    await page.screenshot({ path: file("draft-error.png") });
    throw e;
  } finally {
    await context.close();
  }
}

export async function compareWeekly({ browser, state, roots, board, first, original, current }) {
  // Use fresh contexts (including new caches) but the same publication in one database.
  for (const [side, build] of [
    ["before", original],
    ["after", current],
  ]) {
    if (!build) continue;
    for (const width of [390, 1440]) {
      if (process.env.WB_QUICK && width === 390) continue;
      await readPages({ browser, state, roots, build, side, width, board, first });
    }
  }
}

export async function recheckWeekly(page, project, first, next) {
  for (const url of [
    project + "/entities/" + taskId,
    project.split("/projects/")[0] + "/entities/" + taskId,
  ]) {
    console.log("checking two v1s", url.includes("/projects/") ? "project" : "workspace");
    await openReadPage(page, url);
    const versions = page.getByRole("combobox", { name: "核对发布" }).first();
    await versions.waitFor();
    assert.equal(await versions.inputValue(), next.post + ":1");
    await page.locator("[data-check-state=recorded]").first().waitFor();
    await versions.selectOption(first.post + ":1");
    const link = page.locator("[data-check-state=conflict] a").first();
    await link.waitFor();
    const href = new URL(await link.getAttribute("href"), project);
    assert.equal(href.searchParams.get("display"), first.post);
    assert.equal(href.searchParams.get("reviewFocus"), first.evidence);
    await link.click();
    await page.getByText("历史资料 · 只读", { exact: false }).first().waitFor();
    await page.getByText("证据冲突", { exact: true }).first().waitFor();
    await page.goBack();
    await link.waitFor();
    assert.equal(await versions.inputValue(), first.post + ":1");
    assert.ok(await link.evaluate((a) => a === document.activeElement));
  }
}

// A local cold load can leave only the static boot screen when Chrome loses an
// asset connection. Retry a read once, before any form or command is issued.
export async function openReadPage(page, url) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  if (!new URL(url).pathname.startsWith("/pm/")) return;
  const boot = page.getByText("正在加载应用…", { exact: true });
  await boot.waitFor({ state: "hidden", timeout: 11000 }).catch(() => {});
  if (await boot.isVisible()) {
    console.log("retry static boot", new URL(url).pathname.split("/").at(-1));
    await page.reload({ waitUntil: "domcontentloaded" });
  }
}

// A partial read must never turn into "no evidence". Preserve a locally
// edited, unsent retest when going back through the same publication.
async function checkEdges(browser, state, first) {
  const { context, page, goto, root, project, record } = await view(browser, state, 1440);
  const output = {};
  try {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: state.origin });
    await goto(root + "/home");
    const text = page.getByLabel("问题或想法", { exact: true });
    await text.fill("跨月周报为什么少一天？");
    await page.getByLabel("草稿项目", { exact: true }).selectOption(projectId);
    await page.getByRole("button", { name: "复制并打开对话" }).click();
    const panel = page.locator('iframe[title="Agent 对话"]').first();
    await panel.waitFor({ timeout: 8000 });
    assert.equal(
      new URL(await panel.getAttribute("src"), state.origin).searchParams.get("project"),
      projectId,
    );
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      "跨月周报为什么少一天？",
    );
    output.chatClipboard = true;
    console.log("Copy question to panel");
    await goto(root + "/home");
    await page.getByRole("link", { name: "我的概览", exact: true }).click();
    await page.getByText("分配的任务", { exact: true }).first().waitFor({ timeout: 12000 });
    output.personalDashboard = true;
    const url = project + "/entities/" + taskId;
    await goto(url);
    const check = page.locator('[data-check-state="conflict"] a').first();
    await check.waitFor();
    const evidenceHref = await check.getAttribute("href");
    assert.equal(new URL(evidenceHref, state.origin).searchParams.get("display"), first.post);
    await check.click();
    const retest = page.getByRole("button", { name: "就此版请求补测" });
    await retest.click();
    const editor = page.getByLabel("需要补测什么？");
    await page.waitForFunction((el) => el.value.includes("CSV"), await editor.elementHandle());
    const draft = (await editor.inputValue()) + "\n请复测边界。";
    await editor.fill(draft);
    await page.goBack();
    await check.waitFor({ timeout: 12000 });
    assert.equal(await check.getAttribute("href"), evidenceHref);
    await check.click();
    await retest.click({ timeout: 12000 });
    await editor.waitFor();
    assert.equal(await editor.inputValue(), draft);
    output.unsentDraftRetained = true;
    console.log("Restored retest");
    await page.route(/\/entities\?.*kind=evidence/, (route) =>
      route.fulfill({
        status: 503,
        json: { error: { code: "unavailable", message: "Evidence unavailable" } },
      }),
    );
    await goto(url);
    await page.getByText("证据未读全", { exact: false }).first().waitFor({ timeout: 18000 });
    assert.equal(await page.locator("[data-check-state=conflict]").count(), 0);
    await record("partial", Date.now());
    output.incompleteRead = true;
  } catch (e) {
    console.log((await page.locator("body").innerText()).slice(-490));
    await page.screenshot({ path: file("edge-debug.png") });
    throw e;
  } finally {
    writeFileSync(file("edges.json"), JSON.stringify(output, null, 2));
    await context.close();
  }
}
