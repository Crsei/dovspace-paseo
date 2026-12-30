// All writes, accounts, and publications in this check belong to the disposable PM fixture.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { projectId, taskId, criteria, publish } from "./weekly-fixture.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const out = path.resolve(process.env.ACCEPTANCE_OUT ?? "artifacts/acceptance");
const roots = {
  pm: path.resolve(process.env.ACCEPTANCE_WEB ?? path.join(repo, "apps/web/dist")),
  paseo: process.env.ACCEPTANCE_PASEO ? path.resolve(process.env.ACCEPTANCE_PASEO) : undefined,
};
mkdirSync(out, { recursive: true });
const report = [];
function checked(label) {
  console.log(label);
  report.push(label);
}

// The PM records, files, output comparison and test exits are real. Stand in
// for an external Agent board only, without starting or contacting a provider.
function sessionFixture(f, revision) {
  const session = {
    id: "native:acceptance",
    projectId,
    taskId,
    source: "native",
    sourceRef: "c".repeat(32),
    title: "跨月核对会话",
    agent: "开发助手",
    agentId: "fixture",
    state: "ended",
    canRead: true,
    canSend: false,
    canLink: false,
    needsMe: 0,
    labels: [],
    model: null,
    effort: null,
    branch: null,
    startedAt: null,
    finishedAt: null,
    runId: "fixture-run",
  };
  const board = { viewerId: f.owner.id, unavailable: [], sessions: [session] };
  const detail = {
    session,
    requests: [],
    messages: [{ id: "e".repeat(32), role: "assistant", text: "对照日期列" }],
    runs: [
      {
        id: session.runId,
        title: "核对交付",
        state: "ended",
        taskRevision: revision,
        ref: "d".repeat(32),
        startedAt: "2026-02-13T18:02:00.000Z",
        finishedAt: "2026-02-13T18:02:14.000Z",
      },
    ],
    artifacts: [
      {
        id: "a".repeat(32),
        label: "检查输出",
        text: "restricted fixture text",
        terminal: { runId: session.runId, sequence: 1, status: "completed", exitCode: 12 },
      },
    ],
  };
  roots.intercept = (url, req, res) => {
    if (req.method !== "GET" || !url.pathname.startsWith("/pm-api/agent/api/")) return false;
    const event = url.pathname.endsWith("/events");
    const type = url.pathname.includes("/task-sessions/native") ? "detail" : "board";
    let json = { items: [] };
    if (url.pathname.includes("/task-sessions")) {
      json = board;
      if (type === "detail") {
        // Normal task conversation frames omit the opaque navigation key.
        json = url.searchParams.has("sourceRef")
          ? detail
          : { ...detail, session: { ...session, sourceRef: undefined } };
      }
    } else if (url.pathname.endsWith("/signals"))
      json = {
        actorId: f.owner.id,
        workspaceId: f.workspaceId,
        projectId: url.searchParams.get("projectId"),
        rows: [],
      };
    if (event) {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
      res.write("event: " + type + "\ndata: " + JSON.stringify(json) + "\n\n");
    } else res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(json));
    return true;
  };
  return { session, board };
}

async function exerciseEmbedded(browser, { origin, cookie }, project, post) {
  const context = await browser.newContext({
    viewport: { width: 1560, height: 960 },
    locale: "zh-CN",
    reducedMotion: "reduce",
  });
  await context.addCookies([cookie]);
  await context.routeWebSocket(/:676[78]/, (socket) => socket.close());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
  const screen = page.frameLocator("iframe[data-pm-theme=paseo]").first();
  try {
    const pathToResult =
      project +
      "/acceptance?view=workbench&task=" +
      taskId +
      "&display=" +
      post.post +
      "&version=2&panel=records";
    await page.goto(origin + "/project-management?pmPath=" + encodeURIComponent(pathToResult), {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    const record = screen.locator('[data-observation="' + post.evidence + '"]');
    await record.waitFor({ timeout: 60000 });
    const active = screen.locator('[data-acceptance-task="' + taskId + '"]');
    assert.equal(await active.getAttribute("data-edition"), post.post);
    assert.equal(await active.getAttribute("data-version"), "2");
    await active.getByRole("link", { name: "打开任务", exact: true }).click();
    await screen
      .locator('[data-testid="task-detail-surface"] [data-pm-acceptance-link]')
      .first()
      .click();
    await active.getByText("直接下游").waitFor();
    await page.screenshot({ path: path.join(out, "embedded.png"), animations: "disabled" });
    assert.deepEqual(errors, []);
    checked("Paseo project-management container, pinned edition, task and return");
  } catch (error) {
    console.error("embedded", errors, (await page.locator("body").innerText()).slice(0, 200));
    await page.screenshot({ path: path.join(out, "embedded-failure.png"), animations: "disabled" });
    throw error;
  } finally {
    await context.close();
  }
}

async function exercise(state) {
  const { fixture: f, workspace, origin, cookie } = state;
  const file = (id) => path.join(f.coreRoot, workspace, "work-items", id + ".md");
  const read = (id) => readFileSync(file(id), "utf8");
  const text =
    read(taskId).split("# ")[0] +
    "# 周报导出支持跨月日期范围\n\n项目成员导出一份包含区间首尾两天的周报。\n\n## 验收标准\n\n" +
    criteria.map((c) => "- [ ] " + c).join("\n") +
    "\n";
  writeFileSync(file(taskId), text);
  for (const [id, upstream] of [
    ["TASK-002", taskId],
    ["TASK-003", "TASK-002"],
  ]) {
    writeFileSync(file(id), read(id).replace("\nkind:", `\nblocked_by: [${upstream}]\nkind:`));
  }
  const base = "/api/v1/workspaces/" + workspace;
  const data = async (id) => (await f.request(base + "/entities/" + id)).body.data;
  const revision = (await data(taskId)).sourceRevision;
  assert.equal((await data("TASK-002")).blocked_by[0], taskId);
  const { session } = sessionFixture(f, revision);
  const browser = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
  const project = "/pm/" + workspace + "/projects/" + projectId;
  const url = origin + project + "/acceptance";
  const ctx = await browser.newContext({
    locale: "zh-CN",
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  const errors = [];
  const shot = (name) =>
    page.screenshot({ path: path.join(out, name + ".png"), animations: "disabled" });
  const direct = (suffix = "") => page.goto(url + suffix, { waitUntil: "domcontentloaded" });
  const root = page.locator('[data-pm-page="project-acceptance"]');
  const detail = page.locator('[data-acceptance-task="TASK-001"]');
  const section = (name) => detail.getByRole("link", { name, exact: true }).first().click();
  const go = async (p) => {
    await page.goto(origin + project + p, { waitUntil: "domcontentloaded" });
  };
  const noOverflow = async () => {
    const widths = await root.evaluate((el) =>
      [el, document.documentElement, el.querySelector("article")].map(
        (v) => v.scrollWidth - v.clientWidth,
      ),
    );
    assert(
      widths.every((w) => w <= 1),
      JSON.stringify(widths),
    );
  };
  const options = {
    out,
    models: {
      dev: { model: "fixture-a", claim: "pass" },
      qa: { model: "fixture-b", expected: ["2024-02-29", "2024-03-01"] },
    },
  };
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("pageerror", e.message);
  });
  page.setDefaultTimeout(30000);
  await ctx.addCookies([cookie]);
  try {
    const first = await publish(f, browser, revision, false, options);
    assert.equal(first.passed, false);
    await go("/overview");
    const header = page.locator("[data-pm-project-workspace] > header");
    const tabs = header.locator("a[href]").filter({ visible: true });
    await header.locator('a[href$="/acceptance"]').first().waitFor();
    const hrefs = await tabs.evaluateAll((xs) => xs.map((x) => x.pathname));
    assert.equal(hrefs[hrefs.indexOf(project + "/overview") + 1], project + "/acceptance");
    await header.locator('a[href$="/acceptance"]').first().click();
    await detail.waitFor();
    await section("实测依据");
    await detail.locator('[data-observation="' + first.evidence + '"]').waitFor();
    await detail
      .getByText(/exit 1\b/)
      .first()
      .waitFor();
    await detail.getByText(/exit 12/).waitFor();
    assert(!(await root.innerText()).includes("restricted fixture text"));
    await noOverflow();
    await shot("first");
    checked(
      "overview adjacency, actual failed CSV and run, isolated Agent exit without transcript",
    );
    const second = await publish(f, browser, revision, true, { ...options, edit: true });
    assert.equal(second.passed, true);
    const next = detail.locator('[data-observation="' + second.evidence + '"]');
    await next.waitFor({ timeout: 100000 });
    assert.equal(await detail.locator("[data-observation]").count(), 2);
    checked("background update includes the new delivery without paste or manual refresh");
    await root.getByRole("button", { name: /实测记录/ }).click();
    await page.getByRole("dialog").getByRole("link").first().click();
    await next.waitFor();
    await detail.locator("[data-acceptance-agent]").click();
    await page.getByText("对照日期列", { exact: true }).first().waitFor();
    assert.equal(new URL(page.url()).searchParams.get("agentSession"), session.id);
    await page.locator(".tsd [data-pm-acceptance-link]").first().click();
    await detail.getByText(/exit 12/).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("source"), session.sourceRef);
    checked("evidence sheet and linked session round trip");
    await section("打开任务");
    await page
      .locator('[data-testid="task-detail-surface"] [data-pm-acceptance-link]')
      .first()
      .click();
    await detail.getByText("直接下游").waitFor();
    await detail.getByText("间接下游").waitFor();
    await detail.getByText(/同一标准复测/).waitFor();
    await shot("impact");
    await section("八维核对");
    await detail.locator("dt").nth(7).waitFor();
    assert.equal(await detail.locator("dt").count(), 8);
    checked("task round trip, eight dimensions and directed downstream impact");
    await section("实测依据");
    await detail
      .getByRole("link", { name: /跨月周报.*复验版.*v2/ })
      .first()
      .click();
    await page.locator('[data-version="2"][data-acceptance-task]').waitFor();
    await next.waitFor();
    assert.equal(await detail.locator("[data-observation]").count(), 1);
    await detail.getByText("独立复验", { exact: true }).waitFor();
    await detail.getByRole("button", { name: /weekly.csv/ }).click();
    await page
      .getByRole("dialog")
      .getByText(/2024-03-01/)
      .first()
      .waitFor();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /关闭|Close/ })
      .last()
      .click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await section("变化与影响");
    await detail.getByText("采集说明", { exact: true }).waitFor();
    await detail.getByLabel("选择成果版本").selectOption("1");
    await page.locator('[data-version="1"][data-acceptance-task]').waitFor();
    await section("实测依据");
    await detail.getByText("此版本未引用实测证据。").waitFor();
    assert.equal(await detail.locator("[data-observation]").count(), 0);
    await detail.getByLabel("选择成果版本").selectOption("2");
    await next.waitFor();
    checked("fixed run, exact CSV original and previous revision isolation");
    await section("在工作台查看");
    await page
      .locator('[data-testid="unified-workbench"] [data-pm-acceptance-link]')
      .first()
      .waitFor({ state: "attached" });
    const back = page
      .locator('[data-testid="unified-workbench"] [data-pm-acceptance-link]')
      .first();
    assert.equal(
      new URL(await back.getAttribute("href"), origin).searchParams.get("display"),
      second.post,
    );
    await back.click();
    await page.locator('[data-version="2"][data-acceptance-task]').waitFor();
    await page.reload();
    await detail.getByText(/所选版本/).waitFor();
    checked("pinned Workbench round trip and hard reload");
    await page.setViewportSize({ width: 390, height: 844 });
    await root.waitFor();
    await noOverflow();
    await section("八维核对");
    await detail.locator("dt").nth(7).waitFor();
    await noOverflow();
    await shot("mobile");
    await page.setViewportSize({ width: 1440, height: 960 });
    await direct(
      "?view=workbench&task=TASK-001&display=" + first.post + "&version=1&panel=records",
    );
    await detail.locator('[data-observation="' + first.evidence + '"]').waitFor();
    assert.equal(await next.count(), 0);
    await detail.getByText("自报与运行结果冲突").waitFor();
    checked("earlier failure and conflicting claim preserved");
    const original = detail.locator('[data-original-app="' + first.buildId + '"]');
    await original.click();
    const app = page.locator('iframe[title="weekly.html"][sandbox="allow-scripts"]').first();
    await app.waitFor();
    assert.equal(new URL(page.url()).searchParams.get("basis"), "artifact:" + first.buildId);
    await page
      .locator('[data-testid="unified-workbench"] [data-pm-acceptance-link]')
      .first()
      .click();
    await page.locator('[data-edition="artifact:' + first.buildId + '"]').waitFor();
    checked(
      "exact HTML original in Workbench and return to artifact, independent of sibling posts",
    );
    await direct("?view=workbench&task=TASK-001&display=" + second.post + "&version=999");
    await root.getByText(/指定版本无法核对/).waitFor();
    assert.equal(await root.locator("[data-observation]").count(), 0);
    await direct("?task=TASK-004");
    await root.getByText(/这条记录不可用/).waitFor();
    assert.equal(await root.locator("[data-acceptance-task]").count(), 0);
    checked("390px, nonexistent edition and foreign task are handled");
    assert.deepEqual(errors, []);
    if (roots.paseo) await exerciseEmbedded(browser, state, project, second);
    writeFileSync(
      path.join(out, "acceptance.json"),
      JSON.stringify({ checked: report, errors }, null, 2) + "\n",
    );
  } catch (error) {
    console.error(
      "fixture step",
      report.length,
      new URL(page.url()).pathname.split("/").slice(-2).join("/"),
    );
    console.error((await page.locator("body").innerText()).slice(-1100));
    await shot("failure");
    throw error;
  } finally {
    await browser.close();
  }
}

await withDatabase(repo, (create) =>
  withWorkspace(create, repo, roots, { projects: 2, tasksPerProject: 3 }, exercise),
);
