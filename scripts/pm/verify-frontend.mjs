// Reproduce A6–A8 against disposable PM data and local production bundles.
// Only the Agent service is simulated. A test cannot submit to a real host.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { checkJourney } from "./frontend-journey.mjs";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";

const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const out = path.resolve(process.env.WB_OUT ?? "artifacts/frontend-a1-15");
const { WB_CURRENT, WB_PASEO } = process.env;
assert.ok(
  WB_CURRENT && WB_PASEO,
  "Set WB_CURRENT and WB_PASEO to local PM and Expo export directories.",
);
mkdirSync(out, { recursive: true });

const session = {
  state: "input",
  id: "native:weekly",
  source: "native",
  agentId: "weekly",
  agent: "开发助手",
  projectId: "PRJ-001",
  taskId: "TASK-001",
  title: "跨月周报 · 确认导出范围和时区",
  model: null,
  effort: null,
  branch: null,
  labels: [],
  canRead: true,
  canSend: false,
  canLink: false,
  runId: "run-1",
  startedAt: new Date().toISOString(),
  finishedAt: null,
  needsMe: 1,
};
const question = {
  id: "confirm",
  kind: "user_input",
  itemId: "item1",
  respondable: true,
  title: "请核对导出设置",
  questions: ["导出日期使用哪个时区？", "包含截止日吗？", "是否包含工时？"].map((prompt, i) => ({
    id: "q" + i,
    prompt,
    options: [
      { id: "yes", label: i === 0 ? "上海时间" : "是" },
      { id: "no", label: i === 0 ? "UTC" : "否" },
    ],
  })),
};
const detail = {
  session,
  messages: [
    { role: "user", id: "u", text: "检查跨月导出。" },
    { role: "assistant", id: "a", text: "发现旧版会漏掉 3 月 1 日。请确认日期口径。" },
  ],
  requests: [question],
  runs: [1, 2].map((version) => ({
    id: "run-" + version,
    title: "执行 " + version,
    state: version === 1 ? "failed" : "ended",
    startedAt: null,
    finishedAt: null,
    taskRevision: "revision-" + version,
    publications: [{ commentId: "review-" + version, version }],
  })),
  artifacts: [
    {
      id: "a1",
      label: "report.md",
      text: "# 跨月核对\n\n| 版本 | 天数 |\n| --- | --- |\n| 旧版 | 1 |\n| 新版 | 2 |\n\n![外部图片](https://example.invalid/blocked.png)",
    },
    {
      id: "a2",
      label: "diff",
      text: "- day < end\n+ day <= end",
      terminal: { runId: "run-1", sequence: 1, status: "completed" },
    },
  ],
};

function mockAgent() {
  const posts = [],
    boards = new Set();
  const board = { sessions: [], unavailable: [], viewerId: "" };
  const details = new Set();
  const signals = [];
  const publish = (sessions) => {
    board.sessions = sessions;
    for (const res of boards) res.write("event: board\ndata: " + JSON.stringify(board) + "\n\n");
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const send = (value) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(value));
    };
    if (url.pathname.endsWith("/events")) {
      const isBoard = url.pathname.endsWith("/task-sessions/events");
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
      if (isBoard) {
        boards.add(res);
        res.on("close", () => boards.delete(res));
      }
      if (!isBoard) {
        details.add(res);
        res.once("close", () => details.delete(res));
      }
      res.write(
        "event: " +
          (isBoard ? "board" : "detail") +
          "\ndata: " +
          JSON.stringify(isBoard ? board : detail) +
          "\n\n",
      );
      return;
    }
    if (url.pathname.endsWith("/commands")) {
      let body = "";
      for await (const chunk of req) body += chunk;
      const post = JSON.parse(body);
      posts.push(post);
      return send({ messageId: post.messageId, status: "accepted" });
    }
    if (url.pathname.endsWith("/detail")) return send(detail);
    send(
      url.pathname.includes("task-deliveries")
        ? {
            actorId: board.viewerId,
            workspaceId: url.searchParams.get("workspaceId"),
            projectId: url.searchParams.get("projectId"),
            rows: signals,
          }
        : board,
    );
  });
  return { server, board, posts, publish, signals, boards, details };
}

const screenshot = (page, name) =>
  page.screenshot({ path: path.join(out, name + ".png"), animations: "disabled" });
// The development machine sometimes stalls on the cold module preload.
// Only retry while the static PM loader is visible, before any interaction.
async function startPm(page) {
  const loader = page.locator("#dovspace-boot");
  try {
    await loader.waitFor({ state: "hidden", timeout: 18000 });
    return 0;
  } catch (error) {
    if (!(await loader.isVisible())) throw error;
    await page.reload({ waitUntil: "domcontentloaded" });
    await loader.waitFor({ state: "hidden" });
    return 1;
  }
}
async function checkBoard(page, f, embedded, width) {
  const mode = embedded ? "host" : "pm";
  const route = "/pm/" + f.workspace + "/projects/PRJ-001/issues?view=kanban";
  await page.goto(
    f.origin + (embedded ? "/project-management?pmPath=" + encodeURIComponent(route) : route),
    { waitUntil: "domcontentloaded" },
  );
  const view = embedded ? page.frameLocator("iframe[data-pm-theme=paseo]") : page;
  const input = view.locator(".task-search input:visible").first();
  const empty = view.locator('button[aria-label="显示空列"]');
  const first = view.locator('[data-board-card="TASK-002"]').first();
  const card = view.locator('[data-board-card="TASK-001"]').first();
  let retries = embedded ? 0 : await startPm(page);
  if (embedded) {
    // Only reload a failed frame during startup, before any user action.
    const failed = page.getByText("Could not load Project Management.", { exact: true });
    if (
      await Promise.race([first.waitFor().then(() => false), failed.waitFor().then(() => true)])
    ) {
      retries++;
      await page.getByText("重新加载", { exact: true }).click();
    }
  }
  await first.waitFor();
  const layout = view.getByRole("button", { name: /看板显示/ });
  if (await layout.count()) await layout.first().click();
  await view.locator('button[aria-label="全部已完成"]').evaluate((button) => button.click());
  const widths = [];
  for (const show of [true, false]) {
    if (((await empty.getAttribute("aria-pressed")) === "true") !== show)
      await empty.evaluate((button) => button.click());
    const rail = view.locator(".kanban-board").first();
    const scroll = await rail.evaluate((el) => el.scrollLeft);
    await input.fill("无匹配xyz");
    await first.waitFor({ state: "detached" });
    await input.fill("跨月周报");
    await card.waitFor();
    const pixels = await card.evaluate(async (el) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const r = el.getBoundingClientRect();
      let visible = 0;
      for (let x = Math.round(r.left); x < r.right; x++)
        if (el.contains(document.elementFromPoint(x, r.top + 20))) visible++;
      return [Math.round(r.width), visible];
    });
    assert.ok(pixels[1] > 0 && Math.abs(pixels[0] - pixels[1]) <= 1, JSON.stringify(pixels));
    assert.ok(await input.evaluate((el) => el === document.activeElement));
    if (show) await screenshot(page, mode + width + "-found");
    widths.push(pixels);
    await input.press("Escape");
    await first.waitFor();
    assert.equal(await rail.evaluate((el) => el.scrollLeft), scroll);
  }
  await view.locator('button[aria-label="24h"]').evaluate((button) => button.click());
  await input.fill("跨月周报");
  await view.getByText("匹配的任务在完成时间窗口外", { exact: true }).waitFor({ timeout: 6000 });
  await view.getByText("不限完成时间", { exact: true }).click();
  await card.waitFor();
  assert.equal(await input.inputValue(), "跨月周报");
  return { mode, width, widths, retries };
}

async function checkSession(page, f, agent, width) {
  agent.publish([session]);
  const n = agent.posts.length;
  const route =
    "/pm/" +
    f.workspace +
    "/projects/PRJ-001/entities/TASK-001?panel=agent%3ATASK-001&agentSession=native%3Aweekly&sessionTab=conversation";
  await page.goto(f.origin + route, { waitUntil: "domcontentloaded" });
  const retries = await startPm(page);
  const form = page.locator(".tsd-request").first();
  const toggle = page.locator(".task-execution-toggle").first();
  await page.locator(".task-execution-toggle,.tsd").first().waitFor();
  if (
    !(await page.locator(".tsd").count()) &&
    (await toggle.getAttribute("aria-expanded")) !== "true"
  ) {
    await toggle.click();
    await page.locator(".tw-session-main").first().click();
  }
  await form.waitFor();
  const links = await page
    .locator(".tsd .ts-evidence a")
    .evaluateAll((items) => items.map((el) => el.href));
  assert.deepEqual(
    links.map((href) => {
      const params = new URL(href).searchParams;
      return [params.get("task"), params.get("display"), params.get("version")];
    }),
    detail.runs.map((run) => [
      session.taskId,
      run.publications[0].commentId,
      String(run.publications[0].version),
    ]),
  );
  const answer = form.locator("input").first();
  await answer.check();
  await screenshot(page, "request" + width);
  await page.locator(".ts-outputs summary").click();
  const trigger = page.locator(".ts-outputs").getByRole("button", { name: /report.md/ });
  await trigger.click();
  const heading = page.getByRole("heading", { name: "跨月核对" });
  await heading.waitFor();
  await screenshot(page, "preview" + width);
  await page.keyboard.press("Escape");
  await heading.waitFor({ state: "hidden" });
  await page.waitForFunction((el) => el === document.activeElement, await trigger.elementHandle(), {
    timeout: 3000,
  });
  assert.ok(await trigger.evaluate((el) => el === document.activeElement));
  assert.ok(await answer.isChecked());
  await form.getByText("清空回答", { exact: true }).click();
  assert.ok(!(await answer.isChecked()));
  for (let i = 0; i < 3; i++) {
    await answer.check();
    if (i < 2) await form.getByText("下一题", { exact: true }).click();
  }
  await form.getByText("问题 1").first().click();
  assert.ok(await answer.isChecked());
  await form.getByText("问题 3").first().click();
  const submit = form.getByText("提交回答", { exact: true });
  agent.publish([{ ...session, runId: "other-run" }]);
  await form.locator('button[type="submit"]:disabled').waitFor();
  assert.equal(agent.posts.length, n);
  agent.publish([session]);
  await form.locator('button[type="submit"]:enabled').waitFor();
  await submit.evaluate((button) => {
    button.click();
    button.click();
  });
  await form.getByText("响应已受理。", { exact: true }).waitFor();
  assert.equal(agent.posts.length, n + 1);
  assert.equal(agent.posts[n].expectedRunId, session.runId);
  assert.deepEqual(agent.posts[n].response.answers, { q0: "yes", q1: "yes", q2: "yes" });
  return { mode: "session", width, posts: agent.posts.length - n, retries };
}

async function runCases(f, agent) {
  agent.board.viewerId = f.fixture.owner.id;
  const file = path.join(f.fixture.coreRoot, f.workspace, "work-items/TASK-001.md");
  writeFileSync(
    file,
    readFileSync(file, "utf8")
      .replace("status: in_progress", 'status: done\nx-pm-updated-at: "2024-03-01T00:00:00.000Z"')
      .replace(
        /# .+/,
        "# 跨月周报 · 核对导出结果与截止日，验证多语言长标题的布局与键盘操作 / Weekly report — verify the inclusive end date",
      ),
  );
  const results = [];
  for (const mode of (process.env.WB_CASES ?? "host,pm,session,journey").split(","))
    for (const width of process.env.WB_WIDTH ? [Number(process.env.WB_WIDTH)] : [1440, 390]) {
      agent.publish([]);
      const browser = await chromium.launch({
        channel: "chrome",
        args: ["--host-resolver-rules=MAP example.invalid ~NOTFOUND"],
      });
      const context = await browser.newContext({
        locale: "zh-CN",
        viewport: { width, height: width === 390 ? 844 : 930 },
        reducedMotion: "reduce",
      });
      try {
        await context.addCookies([f.cookie]);
        await context.addInitScript(() => {
          if (window !== window.top) return;
          localStorage.setItem("@paseo:e2e", "1");
          localStorage.setItem(
            "@paseo:onboarding",
            JSON.stringify({ completedAt: new Date(0).toISOString() }),
          );
        });
        await context.routeWebSocket(/:676[78]/, (ws) => ws.close());
        const errors = [];
        context.on("request", (request) => {
          if (new URL(request.url()).hostname === "example.invalid") errors.push("external media");
        });
        const page = await context.newPage();
        page.setDefaultTimeout(60000);
        page.on("pageerror", (error) => errors.push(error.message));
        if (process.env.WB_DEBUG) {
          page.on("console", (message) => {
            if (message.type() === "error") console.log("browser", message.text().slice(0, 390));
          });
          page.on("requestfailed", (request) =>
            console.log("failed", new URL(request.url()).pathname, request.failure()?.errorText),
          );
        }
        let result;
        if (mode === "journey")
          result = await checkJourney({
            page,
            f,
            agent,
            width,
            session,
            detail,
            startPm,
            screenshot,
            roots,
          });
        else if (mode === "session") result = await checkSession(page, f, agent, width);
        else result = await checkBoard(page, f, mode === "host", width);
        assert.deepEqual(errors, []);
        results.push(result);
        console.log(result);
      } catch (error) {
        const page = context.pages()[0];
        if (page) {
          console.log((await page.locator("body").innerText()).slice(0, 950));
          await screenshot(page, "failure-" + mode + width);
        }
        throw error;
      } finally {
        await context.close();
        await browser.close();
      }
    }
  writeFileSync(path.join(out, "results.json"), JSON.stringify(results, null, 2) + "\n");
}

const agent = mockAgent();
agent.server.listen(0, "127.0.0.1");
await once(agent.server, "listening");
const roots = {
  pm: path.resolve(WB_CURRENT),
  paseo: path.resolve(WB_PASEO),
  agent: "http://127.0.0.1:" + agent.server.address().port,
};
try {
  await withDatabase(pm, (create) =>
    withWorkspace(create, pm, roots, { projects: 1, tasksPerProject: 20 }, (f) =>
      runCases(f, agent),
    ),
  );
} finally {
  agent.server.close();
  agent.server.closeAllConnections();
}
