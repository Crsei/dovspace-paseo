// Exercises only the disposable workspace created by projects-fixture.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { projectId, taskId, criteria, publish, story } from "./weekly-fixture.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const out = path.resolve(process.env.WB_OUT ?? "artifacts/workbench-tasks");
const standalone = process.env.WB_CURRENT ?? path.join(repo, "apps/web/dist");
const roots = { pm: standalone, paseo: process.env.WB_PASEO };
const cases = process.argv.slice(2);
mkdirSync(out, { recursive: true });
await withDatabase(repo, (create) =>
  withWorkspace(create, repo, roots, { projects: 2, tasksPerProject: 2 }, async (state) => {
    const { fixture: f, origin, workspace, cookie } = state;
    const file = path.join(f.coreRoot, workspace, "work-items", taskId + ".md");
    const title = "周报导出支持跨月日期范围";
    const text =
      readFileSync(file, "utf8").split("# ")[0] +
      "# " +
      title +
      "\n\n按上海时区核对周报，包含首尾两天。\n\n## 验收标准\n\n" +
      criteria.map((c) => "- [ ] " + c).join("\n") +
      "\n";
    const base = "/api/v1/workspaces/" + workspace;
    const task = async () => (await f.request(base + "/entities/" + taskId)).body.data;
    if (cases.some((mode) => mode.includes("edit"))) {
      const previous = await task();
      const target = { kind: "core", entityId: taskId };
      const history = await f.request(base + "/change-history/query", {
        method: "POST",
        body: { target, includeRelated: false },
      });
      assert.equal(history.status, 200);
      const { head: through, observationToken } = history.body;
      const ack = await f.request(base + "/change-history/acknowledge", {
        method: "POST",
        body: { target, through, observationToken },
      });
      assert.equal(ack.status, 200);
      const save = await f.request(base + "/core/files/" + taskId, {
        method: "PUT",
        body: { revision: previous.sourceRevision, raw: text },
      });
      assert.equal(save.status, 200);
    } else writeFileSync(file, text);
    const revision = (await task()).sourceRevision;
    const project = "/pm/" + workspace + "/projects/" + projectId;
    const browser = await chromium.launch({
      ...(process.env.WB_CHROMIUM
        ? { executablePath: process.env.WB_CHROMIUM }
        : { channel: "chrome" }),
      args: ["--no-proxy-server"],
    });
    try {
      const review = cases.some((mode) => mode.includes("review"));
      const observeClicks = review || cases.some((mode) => mode.includes("rail"));
      const edited = review
        ? await publish(f, browser, revision, true, {
            observeClicks,
            edit: true,
            edition: "UTC 采集",
            environment: "Chrome · UTC",
          })
        : undefined;
      const first = await publish(f, browser, revision, false, { observeClicks });
      const second = await publish(f, browser, revision, true, {
        observeClicks,
        attachments: review
          ? [{ name: "说明.txt", type: "text/plain", content: "未被第 2 条引用的说明" }]
          : [],
      });
      if (review) {
        roots.intercept = (url, _req, res) => {
          if (!url.pathname.endsWith("/collaboration/task-sessions/events")) return false;
          res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
          const board = { viewerId: f.owner.id, sessions: [], unavailable: [] };
          res.write("event: board\ndata: " + JSON.stringify(board) + "\n\n");
          return true;
        };
      }
      if (cases.some((mode) => mode.includes("rail"))) {
        roots.intercept = (url, req, res) => {
          if (!url.pathname.endsWith("/collaboration/task-sessions/events")) return false;
          res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
          res.write(
            "event: board\ndata: " +
              JSON.stringify({
                viewerId: f.owner.id,
                unavailable: [],
                sessions: [
                  {
                    id: "native:week",
                    projectId,
                    taskId,
                    source: "native",
                    title: "跨月核对会话",
                    agent: "开发助手",
                    agentId: "fixture",
                    state: "completed",
                    canRead: true,
                    canSend: false,
                    canLink: false,
                    needsMe: 0,
                    labels: [],
                    startedAt: null,
                    finishedAt: null,
                    runId: null,
                    model: null,
                    effort: null,
                    branch: null,
                  },
                ],
              }) +
              "\n\n",
          );
          return true;
        };
        const link = ({ post }) =>
          project + "/workbench?view=recent&task=" + taskId + "&display=" + post + "&version=1";
        const collection = await f.send({
          commandId: randomUUID(),
          commandType: "CreateTaskComment",
          projectId,
          targetId: "TASK-002",
          payload: {
            content: [
              "```pm-display markdown 行业工作台 · 隔离样本",
              "[首次](" + link(first) + ")",
              "[复验](" + link(second) + ")",
              "```",
            ].join("\n"),
          },
        });
        assert.equal(collection.body.status, "committed");
      }
      await story(state, first);
      const timing = [];
      for (const mode of cases.length ? cases : ["1440", "390"]) {
        const embedded = mode.startsWith("embed");
        roots.pm = embedded ? (process.env.WB_EMBEDDED ?? standalone) : standalone;
        const width = Number(mode.replace(/\D/g, ""));
        if (mode.includes("timing")) {
          await timeTask({ browser, mode, width, embedded, timing, origin, project, cookie });
          continue;
        }
        await verify({
          mode,
          signal: {
            actorId: f.owner.id,
            workspaceId: workspace,
            projectId,
            rows: [
              {
                taskId,
                projectId,
                revision,
                title,
                assignee: null,
                attention: "failure",
                ci: "failed",
                prCount: 1,
                requiredCount: 1,
                mergedCount: 0,
                eventCount: 0,
                executionId: null,
                updatedAt: new Date().toISOString(),
              },
            ],
          },
          embedded,
          width,
          browser,
          origin,
          project,
          cookie,
          first,
          second,
          edited,
          arrive: mode.includes("arrival")
            ? () =>
                f.command(
                  "CreateTaskComment",
                  {
                    content:
                      "```pm-display markdown 新发布\n新的原件，不应替换正在试用的周报。\n```",
                  },
                  { extra: { projectId, targetId: taskId } },
                )
            : undefined,
          revision,
          task,
        });
      }
      assert.equal((await task()).sourceRevision, revision);
      assert.equal(timing.filter((row) => row.error).length, 0, "Cold opening failures recorded");
    } finally {
      await browser.close();
    }
  }),
);

async function timeTask({ browser, mode, width, embedded, timing, origin, project, cookie }) {
  const candidate = roots.pm;
  const old = embedded ? process.env.WB_EMBEDDED_ORIGINAL : process.env.WB_ORIGINAL;
  assert(old, "Set the corresponding baseline directory");
  for (let i = 0; i < 5; i++)
    for (const side of i % 2 ? ["before", "after"] : ["after", "before"]) {
      roots.pm = side === "after" ? candidate : old;
      const context = await browser.newContext({
        locale: "zh-CN",
        viewport: { width, height: width === 390 ? 844 : 900 },
        hasTouch: width === 390,
        timezoneId: "Asia/Shanghai",
        reducedMotion: "reduce",
      });
      try {
        await context.addCookies([cookie]);
        await context.routeWebSocket(/:676[78]/, (ws) => ws.close());
        const page = await context.newPage();
        page.on("console", (message) => {
          if (message.type() === "error" && !message.text().startsWith("Failed to load resource"))
            console.log(mode, side, message.text().slice(0, 500));
        });
        page.on("pageerror", (error) => console.log(mode, side, error.message.slice(0, 160)));
        page.on("requestfailed", (r) => {
          if (r.resourceType() === "script")
            console.log(mode, side, new URL(r.url()).pathname, r.failure()?.errorText);
        });
        const screen = embedded ? page.frameLocator("iframe[data-pm-theme=paseo]").first() : page;
        const route = project + "/entities/" + taskId;
        let comments = 0,
          requests = 0;
        page.on("request", (r) => {
          requests++;
          if (r.method() === "GET" && new URL(r.url()).pathname.endsWith("/comments")) comments++;
        });
        const start = performance.now();
        await page.goto(
          origin + (embedded ? "/project-management?pmPath=" + encodeURIComponent(route) : route),
          { waitUntil: "commit" },
        );
        const criterion = screen
          .locator("#task-main .task-description li")
          .filter({ hasText: criteria[1] })
          .first();
        await criterion.waitFor({ timeout: 16000 }).catch(async (cause) => {
          console.log(
            "cold error",
            side,
            mode,
            (await page.locator("body").innerText()).slice(-180),
          );
          throw cause;
        });
        const visible = Math.round(performance.now() - start);
        await criterion.getByRole("checkbox").click({ trial: true });
        const ready = Math.round(performance.now() - start);
        await page.waitForTimeout(350);
        timing.push({ mode, side, visible, ready, comments, requests });
        console.log("COLD", mode, side, visible, ready, comments, requests);
        writeFileSync(path.join(out, "cold.json"), JSON.stringify(timing, null, 2));
      } catch (error) {
        timing.push({ mode, side, error: error.name });
        writeFileSync(path.join(out, "cold.json"), JSON.stringify(timing, null, 2));
      } finally {
        await context.close();
      }
    }
}

async function verify({
  mode,
  signal,
  embedded,
  width,
  browser,
  origin,
  project,
  cookie,
  first,
  second,
  edited,
  arrive,
  revision,
  task,
}) {
  const en = mode.includes("en");
  const ctx = await browser.newContext({
    viewport: { width, height: width < 500 ? 844 : 900 },
    locale: en ? "en" : "zh-CN",
    colorScheme: en ? "dark" : "light",
    reducedMotion: "reduce",
    hasTouch: width < 500,
    isMobile: mode.includes("touch"),
    deviceScaleFactor: mode.includes("touch") ? 2 : 1,
    timezoneId: "Asia/Shanghai",
  });
  await ctx.addCookies([cookie]);
  if (en)
    await ctx.addInitScript(() => {
      if (location.protocol === "http:")
        for (const key of ["pm.device-preferences.v1", "pm.display-preferences.v1"])
          localStorage.setItem(
            key,
            JSON.stringify({ locale: "en", theme: "dark", font: "inter", accent: "indigo" }),
          );
    });
  await ctx.routeWebSocket(/:676[78]/, (ws) => ws.close());
  const page = await ctx.newPage();
  page.setDefaultTimeout(8500);
  const screen = embedded ? page.frameLocator("iframe[data-pm-theme=paseo]").first() : page;
  const errors = [];
  page.on("response", (r) => {
    if (r.status() >= 400)
      console.log("HTTP", r.status(), new URL(r.url()).pathname.replace(/[a-f0-9-]{30,}/gi, ":id"));
  });
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource"))
      console.log("console", m.text().slice(0, 420));
  });
  page.on("requestfailed", (r) => {
    if (r.resourceType() === "script")
      console.log("script", new URL(r.url()).pathname, r.failure()?.errorText);
  });
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
  const go = (route) =>
    page.goto(
      origin + (embedded ? "/project-management?pmPath=" + encodeURIComponent(route) : route),
      { waitUntil: "domcontentloaded", timeout: 45000 },
    );
  const button = (zh, english) =>
    screen.getByRole("button", { name: en ? english : zh, exact: true }).first();
  const shot = async (name) => {
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(out, mode + "-" + name + ".png") });
    assert.equal(
      await screen
        .locator("body")
        .evaluate((e) => e.scrollWidth > e.ownerDocument.documentElement.clientWidth + 1),
      false,
      name,
    );
  };
  try {
    if (mode.includes("review")) {
      await checkReview({ page, screen, project, shot, first, second, edited, go, mode, arrive });
      assert.deepEqual(errors, []);
      console.log("PASS", mode);
      return;
    }
    if (mode.includes("rail")) {
      await checkRail({
        go,
        page,
        screen,
        project,
        shot,
        first,
        second,
        touch: mode.includes("touch"),
        button,
      });
      assert.deepEqual(errors, []);
      console.log("PASS", mode);
      return;
    }
    if (mode.includes("queue")) {
      await checkQueue({ signal, go, page, screen, project, shot });
      assert.deepEqual(errors, []);
      console.log("PASS", mode);
      return;
    }
    if (mode.includes("feedback")) {
      await go(project + "/workbench?task=" + taskId + "&display=" + second.post + "&version=1");
      await checkFeedback({ page, screen, button, shot, second });
      assert.deepEqual(errors, []);
      console.log("PASS", mode);
      return;
    }
    await go(project + "/entities/" + taskId);
    if (mode.includes("edit")) {
      const paragraph = screen
        .locator("#task-main .task-description li p")
        .filter({ hasText: criteria[1] })
        .first();
      await paragraph.waitFor({ timeout: 22000 });

      await paragraph.press("Enter");
      await screen.getByRole("group", { name: "Markdown 格式" }).waitFor();
      await shot("edit");
      await page.keyboard.press("Escape");
      await paragraph.waitFor();
      assert.equal((await task()).sourceRevision, revision);
      const side = screen.locator("#task-context");
      if (!(await side.isVisible())) await button("显示任务侧栏").click();
      await side.getByRole("tab", { name: "审阅" }).click();
      await side.getByTestId("changes-tab").click();
      await button("修改前").click();
      await screen.locator(".inline-change-review-endpoint").waitFor();
      await button("修改后").click();
      await screen
        .locator(".inline-change-review-endpoint")
        .filter({ hasText: criteria[1] })
        .waitFor();
      await button("标记变更").click();
      await button("下一处").click();
      await screen.locator("[data-review-current]").waitFor();
      await shot("revision");
      await button("上一处").click();
      assert.deepEqual(errors, []);
      console.log("PASS", mode);
      return;
    }
    const picker = screen.locator("#task-main select").first();
    await picker.waitFor({ timeout: 28000 });
    assert.equal(await picker.inputValue(), "");
    const evidence = screen.locator("#task-main .task-criterion-line a");
    assert.equal(await evidence.count(), 0);
    await picker.selectOption(first.post + ":1");
    await evidence.waitFor();
    assert.equal(
      await picker.evaluate(
        (e) => e.getBoundingClientRect().right <= e.ownerDocument.documentElement.clientWidth,
      ),
      true,
    );
    assert.match(await evidence.getAttribute("href"), new RegExp(first.evidence));
    await shot("task");
    await evidence.click();
    await screen
      .getByText(/2024-02-29/)
      .first()
      .waitFor({ timeout: 18000 });
    assert.match(await screen.locator("body").innerText(), /首次交付/);
    await shot("original");
    await button("两版对照", "Compare releases").click();
    const other = screen.getByLabel(/对照发布 B|Compare with B/);
    assert.equal(await other.inputValue(), "");
    await other.selectOption(second.post + ":1");
    const row = screen.getByRole("row").filter({ hasText: "2024-03-01" });
    await row.waitFor();
    assert.deepEqual(
      await row.locator("td").allTextContents(),
      en ? ["Present", "Missing", "Present", "Present"] : ["有记录", "缺失", "有记录", "有记录"],
    );
    await shot("compare");
    const mobilePanel = screen.locator('[role="dialog"]:has([data-wb-actions-panel])');
    if (await mobilePanel.isVisible()) {
      await mobilePanel
        .getByRole("button", { name: /关闭对话框|关闭弹窗|Close dialog/ })
        .first()
        .click();
      await mobilePanel.waitFor({ state: "hidden" });
    }
    await button("返回上一处", "Back to previous position").click();
    await evidence.waitFor();
    assert.equal(await picker.inputValue(), first.post + ":1");
    assert.equal(await evidence.evaluate((e) => e.ownerDocument.activeElement === e), true);
    if (!en) {
      const sidebar = screen.locator("#task-context");
      if (!(await sidebar.isVisible())) await button("显示任务侧栏").click();
      const tab = (name) => sidebar.getByRole("tab", { name, exact: true }).click();
      await sidebar.getByRole("button", { name: "开发依据", exact: true }).click();
      await screen
        .getByRole("link", { name: /跨月周报的日期约定/ })
        .first()
        .waitFor();
      await screen.getByRole("heading", { name: "明确引用本版" }).first().waitFor();
      await shot("basis");
      await page.keyboard.press("Escape");
      await tab("协作");
      await sidebar.getByText("协作与来源", { exact: true }).click();
      await shot("team");
      await sidebar.getByTestId("agent-tab").click();
      await tab("审阅");
      await sidebar.getByTestId("results-tab").click();
      await sidebar.getByTestId("changes-tab").click();
      await tab("更多");
      await sidebar.getByTestId("graph-tab").click();
      if (width < 500) await sidebar.locator(".task-relation-list button").first().waitFor();
      else await sidebar.locator(".react-flow__node").first().waitFor();
      await shot("graph");
      await tab("任务");
      if (width < 500) await page.keyboard.press("Escape");
      await picker.selectOption(second.post + ":1");
      await evidence.waitFor();
      await evidence.click();
      await button("核对全部标准").click();
      const filters = screen.getByRole("group", { name: "按核对结果筛选" });
      await filters.getByRole("button", { name: /待补证/ }).click();
      await shot("filter");
      await button("关闭面板").click();
      await button("版本与资料").click();
      await screen.getByText("同任务独立发布", { exact: false }).first().waitFor();
      await shot("versions");
    }
    assert.deepEqual(errors, []);
    console.log("PASS", mode);
  } catch (e) {
    await page.screenshot({ path: path.join(out, mode + "-error.png") });
    console.log(
      mode,
      errors,
      await screen
        .locator("body")
        .innerText({ timeout: 1300 })
        .then((s) => s.slice(-600))
        .catch(() => "no frame"),
    );
    throw e;
  } finally {
    await ctx.close();
  }
}

// Only the GitHub signal is synthetic. The task, revision and route are fixture records.
async function checkQueue({ signal, go, page, screen, project, shot }) {
  let reads = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.endsWith("/comments")) reads++;
  });
  await page.route("**/task-deliveries/signals?*", (route) => route.fulfill({ json: signal }));
  for (const layout of ["list", "kanban"]) {
    reads = 0;
    await go(project + "/issues?view=" + layout);
    if (layout === "kanban" && page.viewportSize().width < 500) {
      await screen.getByRole("tab", { name: /进行中/ }).click({ timeout: 18000 });
    }
    const link = screen.getByRole("link", { name: /查看交付 · TASK-001/ }).first();
    await link.waitFor({ timeout: 18000 });
    assert.match(await link.innerText(), /查看失败检查/);
    assert.equal(reads, 0);
    await shot(layout);
    await link.click();
    await screen.getByRole("dialog", { name: /交付核对/ }).waitFor();
    await page.keyboard.press("Escape");
    await screen.locator("#task-main").waitFor();
  }
}

async function checkRail({ go, page, screen, project, shot, first, second, touch, button }) {
  await page.addInitScript(() => {
    window.addEventListener("message", ({ data }) => {
      if (data?.type === "weekly-fixture") {
        document.documentElement.dataset.weekly = JSON.stringify(data);
      }
    });
  });
  const wb = screen.locator('[data-testid="unified-workbench"]');
  const side = screen.locator("[data-wb-actions-panel]:visible");
  const reader = wb.locator("article[data-wb-scroll]");
  const menu = async () => {
    if (!(await side.isVisible())) await button("任务与工具").click();
  };
  const dismiss = async () => {
    const sheet = screen.locator('[role="dialog"]:has([data-wb-actions-panel])');
    if (!(await sheet.count())) return;
    await sheet
      .getByRole("button", { name: /关闭|Close/ })
      .first()
      .click();
    await sheet.waitFor({ state: "hidden" });
  };
  await go(project + "/workbench?view=recent");
  const search = screen.getByPlaceholder("搜索任务、成果、文件或 Agent");
  await search.waitFor({ timeout: 30000 });
  await search.fill("首次交付");
  const result = wb.locator('[data-wb-key="release:' + first.post + ':1"]');
  await result.waitFor();
  await wb.locator('[data-wb-key="release:' + second.post + ':1"]').waitFor({ state: "detached" });
  if (touch) await result.tap();
  else await result.click();
  const app = reader.locator('iframe[title="weekly.html"][sandbox="allow-scripts"]');
  const sample = async (edition, exported = false) => {
    const data = screen.locator(
      'html[data-weekly*="' + edition + '"]' + (exported ? '[data-weekly*="2024-02-29"]' : ""),
    );
    return JSON.parse(await data.getAttribute("data-weekly", { timeout: 19000 }));
  };
  const exportRows = async (edition, expected) => {
    await app.waitFor({ timeout: 25000 });
    await page.waitForTimeout(500);
    const { point, rows, output } = await sample(edition);
    assert.equal(rows, 2);
    assert.equal(output, "");
    const box = await app.boundingBox();
    const scale = box.width / (await app.evaluate((node) => node.clientWidth));
    const x = box.x + point[0] * scale,
      y = box.y + point[1] * scale;
    assert.ok(point[0] > 0 && point[1] > 0 && x < box.x + box.width && y < box.y + box.height);
    if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    const exported = await sample(edition, true);
    assert.deepEqual(
      exported.output.split("\n").map((row) => row.split(",")[0]),
      expected,
    );
  };
  await exportRows("first", ["2024-02-29"]);
  await shot("result");
  assert.doesNotMatch(
    await wb.innerText(),
    /信任并运行|仅运行你信任|工作队列|定位任务|我的分组|提问/,
  );
  assert.doesNotMatch(
    await reader.innerText(),
    /放到我的首页|生成展示|查看本版变化|版本与资料|提出修改|核对标准|过程与证据/,
  );
  await menu();
  await side.getByRole("button", { name: "版本与资料" }).click();
  await side.getByText("关联任务", { exact: true }).first().waitFor();
  await shot("versions");
  await side.getByRole("button", { name: "关闭面板" }).click();
  await side.locator("[data-wb-key=criteria]").click();
  await side.getByText(criteria[1], { exact: true }).first().waitFor();
  await shot("criteria");
  await side.getByRole("button", { name: "关闭面板" }).click();
  await side.locator("[data-wb-key=criteria]").waitFor();
  await dismiss();
  assert.match((await sample("first")).output, /2024-02-29/);
  await button("返回上一处").click();
  await result.waitFor();
  assert.equal(await search.inputValue(), "首次交付");
  await search.fill("");
  if (await button("打开目录").isVisible()) await button("打开目录").click();
  const folder = screen.getByRole("button", { name: /行业工作台.*2/ }).first();
  if ((await folder.getAttribute("aria-expanded")) !== "true") await folder.click();
  await shot("folders");
  const chat = screen.getByRole("link", { name: "跨月核对会话" }).first();
  assert.equal(
    new URL(await chat.getAttribute("href"), "http://127.0.0.1").searchParams.get("agentSession"),
    "native:week",
  );
  const child = screen.locator('[data-wb-key^="folder:"][data-wb-key$=":' + second.post + '"]');
  if (touch) await child.tap();
  else await child.click();
  if (await screen.getByRole("button", { name: "确认切换" }).isVisible())
    await screen.getByRole("button", { name: "确认切换" }).click();
  await exportRows("second", ["2024-02-29", "2024-03-01"]);
  await menu();
  await side.getByText("生成展示", { exact: true }).first().waitFor();
  await side.getByRole("button", { name: "提出修改", exact: true }).waitFor();
  await shot("actions");
  await side.getByRole("button", { name: "提出修改", exact: true }).click();
  await side.locator("textarea").first().waitFor();
  await shot("feedback");
  await go(project + "/workbench?view=all");
  const rows = wb.locator("li[data-task]");
  await rows.last().waitFor();
  const id = await rows.last().getAttribute("data-task");
  await rows.last().getByLabel("置顶", { exact: true }).click();
  assert.equal(await rows.first().getAttribute("data-task"), id);
  await shot("tasks");
}

async function checkFeedback({ page, screen, button, shot, second }) {
  const preview = screen.locator('dialog iframe[title="weekly.html"]:visible');
  await preview.waitFor({ timeout: 30000 });
  assert.equal(await preview.getAttribute("sandbox"), "allow-scripts");
  const inner = preview.contentFrame().locator('iframe[sandbox="allow-scripts"]');
  await inner.waitFor();
  const from = inner.contentFrame().locator("#from");
  const attached = await from.waitFor({ timeout: 3000 }).then(
    () => true,
    () => false,
  );
  if (attached) await from.fill("2024-02-28");
  await shot("running");
  if (!(await button("说明").isVisible())) await button("任务与工具").click();
  await button("说明").click();
  await button("关闭面板").click();
  await button("试用").click();
  await button("重新加载应用").waitFor();
  if (attached) assert.equal(await from.inputValue(), "2024-02-28");
  console.log("INPUT_CHECK", attached ? "preserved" : "frame not attached");
  await button("核对结果").click();
  await screen.getByRole("checkbox", { name: criteria[1] }).check();
  await button("起草补测单 · 1").click();
  const input = screen.getByLabel("需要补测什么？");
  await input.waitFor();
  const value = await input.inputValue();
  assert.ok(value.includes(criteria[1]) && value.includes("2024-03-01"));
  assert.ok(!value.includes(criteria[0]));
  await button("核对请求").click();
  await button("继续编辑").click();
  await button("放弃草稿").click();
  await button("确认放弃").click();
  await screen.getByRole("button", { name: "关闭", exact: true }).last().click();
  await button("起草补测单 · 1").click();
  await button("核对请求").click();
  let sent = 0;
  let sentBody;
  await page.route("**/commands", async (route) => {
    if (!route.request().postData()?.includes("CreateTaskComment")) return route.continue();
    sent++;
    sentBody = route.request().postData();
    const res = await route.fetch();
    assert.equal(res.status(), 200);
    await route.abort("failed");
  });
  await button("确认发布评论").click();
  await button("核对原请求回执").click();
  await screen.getByText("请求已发布。", { exact: true }).waitFor();
  assert.equal(sent, 1);
  assert.ok(sentBody.includes(second.post) && sentBody.includes(second.evidence));
  await shot("receipt");
}

// Both independent publications are v1. A third release has a text-only v1 and
// an edited v2 recorded in UTC. No real project or Agent is involved.
async function checkReview({
  page,
  screen,
  project,
  shot,
  first,
  second,
  edited,
  go,
  mode,
  arrive,
}) {
  const touch = mode.includes("touch");
  const click = async (node) => (touch ? node.tap() : node.click());
  const side = screen.locator("[data-wb-actions-panel]:visible");
  const wb = screen.getByTestId("unified-workbench");
  const control = (name) => side.getByRole("button", { name, exact: true });
  const reader = wb.locator("article[data-wb-scroll]");
  const app = reader.locator('iframe[title="weekly.html"][sandbox="allow-scripts"]');
  const selectVersion = (entry, v) =>
    click(side.locator('[data-version-key="' + entry.post + ":" + v + '"]'));
  const menu = async () => {
    // A confirmed change dismisses the sheet. Wait for the previous drawer to unmount.
    if (touch) await side.waitFor({ state: "hidden" });
    if (!(await side.isVisible()))
      await click(wb.getByRole("button", { name: "任务与工具", exact: true }));
    await control("版本与资料").waitFor();
  };
  await page.addInitScript(() => {
    window.addEventListener("message", ({ data }) => {
      if (data?.type === "weekly-fixture")
        document.documentElement.dataset.weekly = JSON.stringify(data);
    });
  });
  const state = async (edition, exported = false) =>
    JSON.parse(
      await screen
        .locator(
          'html[data-weekly*="' + edition + '"]' + (exported ? '[data-weekly*="2024-02-29"]' : ""),
        )
        .getAttribute("data-weekly", { timeout: 20000 }),
    );
  const check = async (name) => {
    await shot(name);
    assert.doesNotMatch(
      await reader.innerText(),
      /版本与资料|提出修改|起草补测单|确认切换|按核对结果筛选|核对原件/,
    );
    const overflow = await side.evaluate((node) => node.scrollWidth - node.clientWidth);
    assert.ok(overflow <= 1, name + " sidebar overflow " + overflow);
  };
  let sent = 0,
    body;
  await page.route("**/commands", async (route) => {
    if (!route.request().postData()?.includes("CreateTaskComment")) return route.continue();
    sent++;
    body = route.request().postData();
    const response = await route.fetch();
    assert.equal(response.status(), 200);
    await route.abort("failed");
  });
  await go(
    project + "/workbench?view=recent&task=" + taskId + "&display=" + first.post + "&version=1",
  );
  await app.waitFor({ timeout: 40000 });
  const { point } = await state("first");
  const rect = await app.boundingBox();
  const scale = rect.width / (await app.evaluate((node) => node.clientWidth));
  const x = rect.x + scale * point[0],
    y = rect.y + scale * point[1];
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  const original = (await state("first", true)).output;
  assert.equal(original.split("\n").length, 1);
  await shot("result");
  await menu();
  await click(control("版本与资料"));
  await side.getByText("本次发布的历史", { exact: true }).waitFor();
  assert.equal(await side.locator("[data-version-key]").count(), 3);
  await check("versions");
  await selectVersion(second, 1);
  await check("guard");
  await click(control("取消"));
  assert.equal((await state("first")).output, original);
  await click(control("两版对照"));
  const selector = side.getByLabel("对照发布 B");
  assert.equal(await selector.inputValue(), "");
  await selector.selectOption(second.post + ":1");
  const date = side.getByRole("row").filter({ hasText: "2024-03-01" });
  await date.waitFor();
  assert.deepEqual(await date.locator("td").allTextContents(), [
    "有记录",
    "缺失",
    "有记录",
    "有记录",
  ]);
  await check("compare");
  await click(side.getByText("查看 CSV 原始行", { exact: true }));
  await side.getByText(/B　2024-03-01,跨月验证,6/).waitFor();
  await selector.selectOption(edited.post + ":2");
  await side.getByText(/时区不同或未记录/).waitFor();
  assert.equal(await date.count(), 0);
  await check("different-zone");
  await click(control("核对结果"));
  await side.getByText("历史版只读，按当前任务条件对照。").waitFor();
  assert.equal(await side.getByRole("checkbox").count(), 0);
  assert.equal(await control("提出修改").count(), 0);
  await click(control("版本与资料"));
  await selectVersion(edited, 2);
  await click(control("确认切换"));
  await state("second");
  await menu();
  await click(control("版本与资料"));
  await side.locator('[data-version-key="' + edited.post + ':1"]').waitFor();
  await check("history");
  await click(control("查看本版变化"));
  await side.getByText(/比较正文和可读引用/).waitFor();
  await check("changes");
  await click(control("两版对照"));
  await selector.selectOption(edited.post + ":1");
  await side.getByText(/比较正文和可读引用/).waitFor();
  await check("revision");
  await click(control("版本与资料"));
  await selectVersion(second, 1);
  await click(control("确认切换"));
  await app.waitFor();
  await menu();
  await click(control("两版对照"));
  await selector.selectOption(first.post + ":1");
  await date.waitFor();
  await click(control("提出修改"));
  const note = side.getByLabel("需要修改什么？");
  await side.getByText(/对照中的 A 版/).waitFor();
  await note.fill("修改 A 版的导出提示");
  await click(control("核对请求"));
  await click(side.getByText(/查看完整评论与来源/));
  const preview = await side.locator("[data-side-part=feedback] details pre").innerText();
  assert.ok(preview.includes(second.post) && !preview.includes(first.post));
  await click(control("继续编辑"));
  await click(control("放弃草稿"));
  await click(control("确认放弃"));
  await click(control("关闭"));
  assert.equal(await selector.inputValue(), first.post + ":1");
  await click(control("关闭面板"));
  await click(control("提出修改"));
  const message = "仅给复验版的修改意见";
  await note.fill(message);
  await click(control("版本与资料"));
  await selectVersion(first, 1);
  await click(control("取消"));
  await click(control("提出修改"));
  assert.equal(await note.inputValue(), message);
  await click(control("版本与资料"));
  await selectVersion(first, 1);
  await click(control("确认切换"));
  await state("first");
  await menu();
  assert.equal(await control("提出修改").count(), 0);
  assert.ok(!(await side.innerText()).includes(message));
  await click(control("版本与资料"));
  await selectVersion(second, 1);
  await click(control("确认切换"));
  await state("second");
  await menu();
  await click(control("提出修改"));
  assert.equal(await note.inputValue(), message);
  await check("draft");
  await click(control("放弃草稿"));
  await click(control("确认放弃"));
  await click(control("关闭"));
  assert.equal(sent, 0);
  await click(control("核对结果"));
  const filters = side.getByRole("group", { name: "按核对结果筛选" });
  await click(filters.getByRole("button", { name: /待补证/ }));
  await side.locator('[data-criterion-index="0"]').waitFor();
  await side.locator('[data-criterion-index="0"] [data-result-files]').waitFor();
  await side.getByText(/这条标准没有关联输出/).waitFor();
  await click(control("下一处"));
  await side.locator('[data-criterion-index="2"]').waitFor();
  await click(control("上一处"));
  await side.locator('[data-criterion-index="0"]').waitFor();
  await click(filters.getByRole("button", { name: /只看缺口/ }));
  await click(side.getByRole("button", { name: /CSV 记录与页面一致/ }));
  await side.locator('[data-criterion-index="1"]').waitFor();
  await side.getByRole("checkbox", { name: criteria[1] }).check();
  await check("check");
  await click(control("起草补测单 · 1"));
  const input = side.getByLabel("需要补测什么？");
  await input.waitFor();
  assert.match(await input.inputValue(), /#2/);
  assert.ok(!(await input.inputValue()).includes(criteria[0]));
  await input.fill((await input.inputValue()) + "\n请附复测截图");
  await check("feedback");
  await click(control("核对请求"));
  await click(control("继续编辑"));
  assert.equal(sent, 0);
  assert.match(await input.inputValue(), /复测截图/);
  await click(control("核对请求"));
  await check("confirm");
  await click(control("确认发布评论"));
  await click(control("核对原请求回执"));
  await side.getByText("请求已发布。", { exact: true }).waitFor();
  assert.equal(sent, 1);
  assert.ok(
    body.includes(second.post) && body.includes(second.outputId) && body.includes(second.evidence),
  );
  assert.ok(!body.includes(first.post) && !body.includes(first.evidence));
  assert.equal(second.extraFiles.length, 1);
  assert.ok(body.includes(second.buildId) && !body.includes(second.extraFiles[0]));
  assert.ok(body.includes("#2") && !body.includes(criteria[0]) && !body.includes(criteria[2]));
  await check("receipt");
  if (arrive) {
    await click(control("关闭"));
    await click(control("关闭面板"));
    const active = await app.elementHandle();
    await arrive();
    await click(wb.getByRole("button", { name: "工作台工具" }));
    await click(screen.getByRole("button", { name: "刷新资料" }));
    await side.getByText(/有更新的发布/).waitFor({ timeout: 25000 });
    assert.ok(await active.evaluate((node) => node.isConnected));
    assert.equal(await control("提出修改").count(), 0);
    await check("arrival");
  }
}
