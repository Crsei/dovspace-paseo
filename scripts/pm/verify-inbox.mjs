// Run with Node 24 and tsx. The PM origin, database, worker and accounts are disposable.
// The Agent board and CI signal below are local examples. No provider or forge is contacted.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const {
  PM_FLOW_WEB: web,
  PM_FLOW_EVIDENCE: out,
  WB_PASEO: host,
  INBOX_EMBED: embed,
  INBOX_BEFORE: before,
  INBOX_BEFORE_EMBED: oldEmbed,
} = process.env;
assert(web && out, "Set PM_FLOW_WEB and PM_FLOW_EVIDENCE to a local build and evidence directory");
await mkdir(out, { recursive: true });
const taskId = "TASK-001",
  projectId = "PRJ-001";
const question = "2 月 28 日到 3 月 1 日，按哪个时区导出？";
const answer = "按上海时区，包含 3 月 1 日。";
const checks = [],
  timings = [],
  previewComparison = [];
const ok = (name) => {
  checks.push(name);
  console.log("PASS", name);
};
async function until(check) {
  for (let i = 0; i < 60; i++) {
    if (await check()) return;
    await delay(250);
  }
  throw Error("Timed out: " + check.toString().slice(0, 160));
}
let board, signal;
const roots = {
  pm: web,
  paseo: host || web,
  intercept(url, req, res) {
    const route = url.pathname;
    if (!route.startsWith("/pm-api/agent/api/")) return false;
    assert.equal(req.method, "GET");
    if (route.endsWith("/events")) {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
      if (route.endsWith("/task-sessions/events"))
        res.write("event: board\ndata: " + JSON.stringify(board) + "\n\n");
      return true;
    }
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify(
        route.includes("task-deliveries")
          ? {
              actorId: board.viewerId,
              workspaceId: url.searchParams.get("workspaceId"),
              projectId: url.searchParams.get("projectId"),
              rows: [signal],
            }
          : {
              ...board,
              sessions: board.sessions.filter(
                (s) =>
                  !url.searchParams.has("projectId") ||
                  s.projectId === url.searchParams.get("projectId"),
              ),
            },
      ),
    );
    return true;
  },
};

async function run(browser, { fixture: f, origin, workspace }) {
  const { personalMentionToken } = await import(
    pathToFileURL(path.join(repo, "packages/pm-markdown/mentions.ts"))
  );
  const { user, cookie } = await f.member("周报测试员");
  const access = await f.command("SetWorkspaceMember", {
    userId: user.id,
    capabilities: ["domain.read", "intent.propose", "directory.read"],
    projectIds: [projectId, "PRJ-002"],
  });
  const base = "/api/v1/workspaces/" + workspace;
  const api = async (part) => {
    const result = await f.request(base + part, { cookie });
    assert.equal(result.status, 200);
    return result.body;
  };
  const file = (await api("/core/workspace")).files.find((entry) => entry.id === taskId);
  board = {
    viewerId: user.id,
    unavailable: [],
    sessions: [
      {
        state: "input",
        id: "native:weekly",
        source: "native",
        agentId: "weekly",
        agent: "测试助手",
        projectId,
        taskId,
        title: "跨月导出 · 等待确认",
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
      },
    ],
  };
  signal = {
    projectId,
    taskId,
    title: file.entity.title,
    revision: file.revision,
    assignee: user.id,
    prCount: 1,
    requiredCount: 1,
    mergedCount: 0,
    ci: "failed",
    attention: "failure",
    eventCount: 1,
    updatedAt: new Date().toISOString(),
    executionId: null,
  };
  const mention = personalMentionToken(user.id, user.name) + " ";
  const ask = (text, id = taskId) =>
    f.command(
      "CreateTaskComment",
      { content: mention + text },
      { extra: { targetId: id, projectId } },
    );
  const first = await ask("结束日也要算进去。");
  const second = await ask(question + "\n\n请确认页面和 **CSV** 是否使用同一个时区。");
  const comments = async () =>
    (await api("/tasks/" + taskId + "/comments?projectId=" + projectId)).items;
  const inbox = async () => (await api("/notification-inbox?origin=routed")).items;
  const unread = async () =>
    (await inbox()).filter((n) => !n.state.readAt && !n.state.archivedAt).length;
  await until(async () => (await unread()) === 2);
  const events = await inbox();
  const eventId = (c) => events.find((item) => item.target?.commentId === c.id).event.eventId;
  const row = (c) => '[data-notification-id="' + eventId(c) + '"]';
  const inboxUrl = "/pm/" + workspace + "/notifications";
  const draft = "[data-inbox-reply] textarea";
  const errors = [];
  const builds = {
    pm: { before, after: web },
    embed: { before: oldEmbed || before, after: embed || web },
  };
  async function open(width = 1440, mode = "pm", old = false, english = false) {
    const embedded = mode === "embed";
    roots.pm = builds[mode][old ? "before" : "after"];
    const context = await browser.newContext({
      viewport: { width, height: { 390: 844, 1024: 768, 1440: 900 }[width] },
      colorScheme: english ? "dark" : "light",
      reducedMotion: "reduce",
      locale: english ? "en-US" : "zh-CN",
      timezoneId: "Asia/Shanghai",
      hasTouch: width === 390,
    });
    if (english)
      await context.addInitScript(() =>
        localStorage.setItem(
          "pm.device-preferences.v1",
          JSON.stringify({
            locale: "en",
            theme: "dark",
            font: "inter",
            accent: "indigo",
            palette: "default",
          }),
        ),
      );
    const [name, value] = cookie.split("=");
    await context.addCookies([{ name, value, url: origin, httpOnly: true, sameSite: "Strict" }]);
    await context.addInitScript(() => {
      if (window !== window.top) return;
      localStorage.setItem("@paseo:e2e", "1");
      localStorage.setItem(
        "@paseo:onboarding",
        JSON.stringify({ completedAt: new Date(0).toISOString() }),
      );
    });
    await context.routeWebSocket(/:676[78]/, (ws) => ws.close());
    const page = await context.newPage();
    page.setDefaultTimeout(45000);
    page.on("requestfailed", (request) => {
      if (["document", "script", "stylesheet"].includes(request.resourceType())) {
        console.error(
          "Resource",
          path.basename(new URL(request.url()).pathname),
          request.failure()?.errorText,
        );
      }
    });
    page.on("console", (message) => {
      if (message.type() === "error") console.error("Page", message.text().slice(0, 160));
    });
    page.on("pageerror", (error) => {
      console.error(error.message.slice(0, 200));
      errors.push(error.message);
    });
    const requests = [];
    page.on("request", (r) => requests.push(new URL(r.url()).pathname));
    const start = Date.now();
    const url =
      origin + (embedded ? "/project-management?pmPath=" + encodeURIComponent(inboxUrl) : inboxUrl);
    await page.goto(url, { waitUntil: "domcontentloaded" });
    const p = embedded ? page.frameLocator("iframe[data-pm-theme=paseo]").first() : page;
    const shot = async (label) => {
      await delay(260);
      await page.screenshot({ path: path.join(out, label + ".png") });
    };
    try {
      await p.locator(row(second)).waitFor();
      const visible = Date.now();
      const reads = () => requests.filter((r) => r.endsWith("/comments")).length;
      assert.equal(reads(), 0);
      await p.locator(row(second)).click();
      await p.locator("[data-inbox-detail]").waitFor();
      if (!old) await p.locator(draft).waitFor();
      const ms = Date.now() - visible;
      await delay(320);
      const label = mode + "-" + width + (old ? "-before" : "-after") + (english ? "-en-dark" : "");
      const overflow = await p.locator("body").evaluate((el) => el.scrollWidth - el.clientWidth);
      assert(overflow <= 1, label + " horizontal overflow " + overflow);
      if (!timings.some((s) => s.label === label))
        timings.push({
          label,
          firstListMs: visible - start,
          detailMs: ms,
          commentRequests: reads(),
          requests: requests.length,
          overflow,
        });
      await shot(label);
      ok(label);
      return { page, p, context, shot, reads };
    } catch (e) {
      await shot("failed-" + mode);
      console.error(
        (
          await p
            .locator("body")
            .innerText({ timeout: 2000 })
            .catch(() => "frame unavailable")
        ).slice(-600),
      );
      throw e;
    }
  }
  if (process.env.INBOX_MATRIX) {
    for (const old of before ? [true, false] : [false])
      for (const mode of host ? ["pm", "embed"] : ["pm"])
        for (const w of [1440, 1024, 390]) {
          const { context } = await open(w, mode, old);
          await context.close();
        }
  }
  if (process.env.INBOX_MATRIX) {
    const en = await open(1440, "pm", false, true);
    await en.p.getByRole("button", { name: "Post comment", exact: true }).waitFor();
    await en.p.locator("html").evaluate((el) => {
      el.style.fontSize = "20px";
    });
    await en.shot("english-zoom");
    assert(await en.p.locator("body").evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await en.context.close();
  }
  const { page, p, context, shot, reads } = await open();
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const detail = p.locator("[data-inbox-detail]");
  const input = p.locator(draft);
  try {
    await detail.getByText(question, { exact: false }).first().waitFor();
    assert.equal(await unread(), 2);
    const seek = async (name, locator) => {
      const started = Date.now(),
        count = reads();
      let mistakes = 0;
      const candidates = await locator.all();
      for (const candidate of candidates) {
        await candidate.click();
        await input.waitFor();
        if (
          (await detail
            .locator("[data-inbox-comment]")
            .first()
            .getAttribute("data-inbox-comment")) === first.id
        )
          break;
        mistakes++;
      }
      assert.equal(
        await detail.locator("[data-inbox-comment]").first().getAttribute("data-inbox-comment"),
        first.id,
      );
      previewComparison.push({
        name,
        ms: Date.now() - started,
        candidates: candidates.length,
        wrongSelections: mistakes,
        extraCommentRequests: reads() - count,
      });
      await p.locator(row(second)).click();
    };
    // A scripted scan in list order, not a human reading-time study.
    const list = p.locator("[data-notification-id]");
    await p.locator(row(first)).getByText("结束日也要算进去。").waitFor();
    await seek("task-and-reason", list.filter({ hasText: taskId }));
    await seek("authorized-excerpt", list.filter({ hasText: "结束日也要算进去。" }));
    await input.fill(answer);
    await p.locator(row(first)).click();
    assert.equal(await input.inputValue(), "");
    await input.fill("另一条评论的草稿");
    await p.locator(row(second)).click();
    assert.equal(await input.inputValue(), answer);
    await page.reload();
    await p.locator(row(second)).click();
    assert.equal(await input.inputValue(), answer);
    ok("switch, refresh and restore two source drafts");
    await button("上下文").click();
    const panel = p.locator("[data-inbox-context]");
    await panel.waitFor();
    await shot("context");
    await panel
      .getByText(/CI 失败/)
      .first()
      .waitFor();
    await panel
      .getByText(/跨月导出 · 等待确认/)
      .first()
      .waitFor();
    const sourceLinks = await panel.locator("a").evaluateAll((links) => links.map((a) => a.href));
    assert(sourceLinks.some((href) => new URL(href).searchParams.get("panel") === "delivery"));
    assert(
      sourceLinks.some(
        (href) => new URL(href).searchParams.get("agentSession") === "native:weekly",
      ),
    );
    await panel.getByText("暂缓 1 小时").click();
    await panel.getByText("恢复提醒").click();
    assert.equal(await unread(), 2);
    await button("关闭上下文").click();
    ok("task-specific session and CI context, snooze/restore independent from unread");
    await button("展开阅读").click();
    assert.equal(await input.inputValue(), answer);
    await button("返回列表").click();
    await button("显示选项").click();
    const savedLayout = page.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.request().postData()?.includes("inbox4") &&
        response.ok(),
    );
    await p.getByText("集合", { exact: true }).first().click();
    await button("返回列表").click();
    await savedLayout;
    await page.reload();
    await p.locator('[data-pm-page="pm-inbox-4"]').waitFor();
    ok("personal collection preference survives reload");
    await p.getByLabel("按项目筛选").selectOption(projectId);
    await shot("collection");
    await p.locator(row(second)).click();
    assert.equal(await input.inputValue(), answer);
    await shot("reading");
    await button("显示选项").click();
    await p.getByText("分栏", { exact: true }).first().click();
    await p.locator(row(first)).waitFor();
    ok("expand, collection, project filter and back");
    await button("发布评论").evaluate((el) => {
      el.click();
      el.click();
    });
    await until(async () => (await comments()).some((c) => c.content === answer));
    await detail.getByText(answer, { exact: true }).first().waitFor();
    const sent = (await comments()).filter((c) => c.content === answer);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].authorId, user.id);
    assert.equal(await unread(), 2);
    await shot("posted");
    ok("double submit, exactly one persisted task comment; opening and replying leave two unread");
    await button("仅未读").click();
    await p.locator(row(second)).press("m");
    await until(async () => (await unread()) === 1);
    await p.locator(row(first)).press("e");
    await until(async () => (await unread()) === 0);
    await p
      .getByRole("button", { name: /^撤销/ })
      .first()
      .click();
    await until(async () => (await unread()) === 1);
    await p.locator(row(first)).waitFor();
    ok("unread 2→1→0→1, archive and undo");
    await button("仅未读").click();
    await p.locator(row(second)).click();
    await input.fill("只存在收件箱的草稿");
    await button("预览").click();
    await p.getByText("只存在收件箱的草稿", { exact: true }).last().waitFor();
    await button("预览").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await button("返回列表").click();
    await p.getByLabel("搜索通知").fill(taskId);
    await p.locator(row(second)).click();
    await button("上下文").click();
    await panel.waitFor();
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "hidden" });
    await shot("mobile-compose");
    await input.press("End");
    await input.pressSequentially("meo");
    assert.equal(await input.inputValue(), "只存在收件箱的草稿meo");
    await page.setViewportSize({ width: 390, height: 490 });
    await input.focus();
    await delay(250);
    const postBox = await button("发布评论").boundingBox();
    assert(postBox && postBox.y + postBox.height <= 490);
    await shot("mobile-short");
    await page.setViewportSize({ width: 390, height: 844 });
    await button("原任务").click();
    await p.locator('[id="comment-' + second.id + '"]').waitFor();
    await page.goBack();
    await input.waitFor();
    assert.equal(await input.inputValue(), "只存在收件箱的草稿meo");
    await button("返回列表").click();
    assert.equal(await p.getByLabel("搜索通知").inputValue(), taskId);
    await until(() =>
      p.locator(row(second)).evaluate((el) => el === el.ownerDocument.activeElement),
    );
    await shot("mobile-list");
    ok("mobile drawer, editor shortcuts, source comment, return focus, filter and draft");
    await page.setViewportSize({ width: 1440, height: 900 });
    await p.locator(row(first)).click();
    await input.fill("草稿冲突演练");
    await f.command(
      "UpdateTaskComment",
      { commentId: first.id, content: mention + "结束日必须包含，按上海时间。" },
      { extra: { targetId: taskId, projectId, expectedVersions: { [first.id]: first.version } } },
    );
    // The live event may arrive before the click, or the preflight may detect the edit first.
    if (await button("发布评论").isEnabled())
      await button("发布评论")
        .click({ timeout: 1200 })
        .catch(() => {});
    await p.getByText("保留原稿并采用当前版本基线").waitFor();
    assert.equal(await input.inputValue(), "草稿冲突演练");
    assert(!(await comments()).some((c) => c.content === "草稿冲突演练"));
    await shot("changed");
    await p.getByText("保留原稿并采用当前版本基线").click();
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (k.includes('["comments",')) throw new DOMException("Quota", "QuotaExceededError");
        return set.call(this, k, v);
      };
    });
    await input.fill("备份失败，禁止发送");
    await button("发布评论").click();
    await p.getByText(/草稿备份失败，未发送评论/).waitFor();
    assert(!(await comments()).some((c) => c.content === "备份失败，禁止发送"));
    ok("changed source blocks stale response; failed draft backup sends nothing");
    await page.reload();
    await p.locator(row(second)).click();
    await input.fill("回执恢复测试");
    let dropped = 0;
    await page.route("**/commands", async (route) => {
      if (route.request().postDataJSON()?.commandType !== "CreateTaskComment")
        return route.continue();
      dropped++;
      const response = await route.fetch();
      assert.equal(response.status(), 200);
      await route.abort("failed");
    });
    await button("发布评论").click();
    await p.getByText("核对原评论命令").waitFor();
    await p.getByText("核对原评论命令").click();
    await button("清理已提交原稿").waitFor();
    assert.equal(dropped, 1);
    assert.equal((await comments()).filter((c) => c.content === "回执恢复测试").length, 1);
    await button("清理已提交原稿").click();
    await page.unroute("**/commands");
    ok("lost response reconciled from one original command");
    const other = await ask("另一项任务的提问", "TASK-003");
    const findEvent = async (comment) =>
      (await inbox()).find((n) => n.target?.commentId === comment.id);
    await until(() => findEvent(other));
    const otherRow = '[data-notification-id="' + (await findEvent(other)).event.eventId + '"]';
    await page.reload();
    await p.locator(otherRow).waitFor();
    let resume;
    const blocked = new Promise((resolve) => {
      resume = resolve;
    });
    const slow = "**/tasks/TASK-003/comments?*";
    await page.route(slow, async (route) => {
      const response = await route.fetch();
      await blocked;
      await route.fulfill({ response }).catch(() => {});
    });
    await p.locator(otherRow).click();
    await p.locator(row(second)).click();
    await detail.getByText(question, { exact: false }).first().waitFor();
    resume();
    await delay(320);
    assert(!(await detail.innerText()).includes("另一项任务的提问"));
    await page.unroute(slow);
    ok("late source cannot overwrite selected comment");
    const edit = await comments();
    const current = edit.find((c) => c.id === first.id);
    await f.command(
      "DeleteTaskComment",
      { commentId: first.id },
      { extra: { targetId: taskId, projectId, expectedVersions: { [first.id]: current.version } } },
    );
    await page.reload();
    await p.locator(row(first)).click();
    await detail.getByText(/原评论已隐藏/).waitFor();
    assert.equal(await input.count(), 0);
    assert(!(await p.locator("body").innerText()).includes("结束日必须包含"));
    ok("hidden comment removes its preview and composer");
    const publish = (body) =>
      f.command(
        "CreateTaskComment",
        { content: ["```pm-display markdown 周报", body, "```"].join("\n") },
        { extra: { targetId: taskId, projectId } },
      );
    const original = await publish("第一份发布");
    const latest = await publish("第二份发布");
    const pinLink = origin + "/pm/" + workspace + "/projects/" + projectId + "/workbench";
    const ref = new URL(pinLink);
    ref.search = new URLSearchParams({
      task: taskId,
      display: original.id,
      version: "1",
      section: "requirements",
      block: "gaps",
    });
    const citation = await ask("[核对首版](" + ref.pathname + ref.search + ")");
    await until(() => findEvent(citation));
    await page.reload();
    await p
      .locator('[data-notification-id="' + (await findEvent(citation)).event.eventId + '"]')
      .click();
    const link = p.getByRole("link", { name: /核对指定版本/ });
    await link.waitFor();
    const pin = new URL(await link.getAttribute("href"), origin);
    assert.equal(pin.searchParams.get("display"), original.id);
    assert.notEqual(pin.searchParams.get("display"), latest.id);
    assert.equal(pin.searchParams.get("version"), "1");
    await shot("version");
    await link.click();
    await page.waitForURL((url) => url.searchParams.get("display") === original.id);
    await page.getByText("历史资料 · 只读").first().waitFor();
    await shot("original-release");
    await page.goBack();
    await link.waitFor();
    ok("two v1 releases: exact original link");
    await p.locator(otherRow).press("e");
    await until(async () => !!(await findEvent(other))?.state.archivedAt);
    const archived = await findEvent(other);
    const undo = p.getByRole("button", { name: "撤销", exact: true }).first();
    await undo.waitFor();
    const id = archived.event.eventId;
    // Another client changes the same notification before this tab tries to undo.
    await f.command(
      "SetNotificationRead",
      { read: true },
      {
        cookie,
        extra: { targetId: id, expectedVersions: { [id]: archived.state.version } },
      },
    );
    const newer = await findEvent(other);
    await undo.click();
    await p.getByText(/部分更改未保存/).waitFor();
    assert.deepEqual((await findEvent(other)).state, newer.state);
    ok("a stale undo cannot overwrite another client's newer read state");
    const updateMembership = (projectIds, version) =>
      f.command(
        "SetWorkspaceMember",
        { userId: user.id, capabilities: ["domain.read"], projectIds },
        { extra: { expectedVersions: { [user.id]: version } } },
      );
    const last = await updateMembership([projectId, "PRJ-002"], access.version);
    await page.reload();
    await p.locator(row(second)).click();
    await detail.getByText(/当前任务只读/).waitFor();
    assert.equal(await input.count(), 0);
    await updateMembership(["PRJ-002"], last.version);
    await page.reload();
    await p.getByText("个人收件箱", { exact: true }).first().waitFor();
    assert.equal(await detail.count(), 0);
    assert(!(await p.locator("body").innerText()).includes(question));
    ok("read-only and revoked project clear reply and source");
    assert.equal(errors.length, 0);
    console.log("Task comment reads including command and reload", reads());
  } catch (error) {
    await shot("failure");
    console.error((await p.locator("body").innerText()).slice(-1050));
    throw error;
  } finally {
    await context.close();
  }
  await writeFile(
    path.join(out, "checks.json"),
    JSON.stringify(
      { browser: browser.version(), checks, timings, previewComparison, errors },
      null,
      2,
    ),
  );
}

await withDatabase(repo, (create) =>
  withWorkspace(create, repo, roots, { projects: 2, tasksPerProject: 3 }, async (state) => {
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      await run(browser, state);
    } finally {
      await browser.close();
    }
  }),
);
