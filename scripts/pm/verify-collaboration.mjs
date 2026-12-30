// Disposable PM + same-origin static bundles. Only the Agent board and CI
// projection are fixtures. Never connect a browser to an operator account.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { projectId, taskId, target, criteria, publish, story } from "./weekly-fixture.mjs";

const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const out = path.resolve(process.env.WB_OUT ?? "artifacts/wb-p1");
const roots = { pm: "", paseo: "", agent: "" };
const models = JSON.parse(
  readFileSync(
    process.env.WB_MODELS ??
      new URL("../../docs/qa-evidence/workbench-p1/models.json", import.meta.url),
    "utf8",
  ),
);
const cases = (process.env.WB_CASES ?? "queue,alerts,background,assignment,checks,phone").split(
  ",",
);
const builds = [
  ["before", process.env.WB_ORIGINAL],
  ["after", process.env.WB_CURRENT],
].filter(([, dir]) => dir);
assert.ok(builds.length);
mkdirSync(out, { recursive: true });
const at = "2026-12-24T00:00:00.000Z";
const sessions = ["input", "approval", "failed"].map((state, i) => ({
  state,
  id: "native:run-" + i,
  agentId: "dev-" + i,
  agent: ["开发助手", "测试助手", "评审助手"][i],
  source: "native",
  projectId,
  taskId,
  title: ["跨月周报 · 选择时区", "导出目录授权", "漏日检查"][i],
  model: null,
  effort: null,
  branch: null,
  labels: [],
  needsMe: i === 0 ? 1 : 0,
  canRead: true,
  canSend: false,
  canLink: false,
  runId: randomUUID(),
  startedAt: at,
  finishedAt: i === 2 ? at : null,
}));
const controls = { sessions, actorId: "", revision: "", workspaceId: "", clients: new Set() };
function board() {
  return { sessions: controls.sessions, unavailable: [], viewerId: controls.actorId };
}
const agent = createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  if (url.pathname === "/api/collaboration/task-sessions/events") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
    controls.clients.add(res);
    res.once("close", () => controls.clients.delete(res));
    res.write("event: board\ndata: " + JSON.stringify(board()) + "\n\n");
    return;
  }
  const send = (value) =>
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(value));
  if (url.pathname === "/api/collaboration/task-sessions") return send(board());
  if (url.pathname === "/api/task-deliveries/signals")
    return send({
      actorId: controls.actorId,
      workspaceId: controls.workspaceId,
      projectId: url.searchParams.get("projectId"),
      rows: [
        {
          projectId,
          taskId,
          revision: controls.revision,
          title: "周报导出",
          assignee: null,
          attention: "failure",
          ci: "failed",
          prCount: 2,
          requiredCount: 1,
          mergedCount: 0,
          eventCount: 1,
          executionId: null,
          updatedAt: at,
        },
      ],
    });
  res.writeHead(404).end();
});
async function prepare({ fixture: f, workspace, origin }, browser) {
  const file = path.join(f.coreRoot, workspace, "work-items", taskId + ".md");
  writeFileSync(
    file,
    readFileSync(file, "utf8").split("# ")[0] +
      "# 周报导出支持跨月日期范围\n\n切换月份后，用户下载的周报少了一天。\n\n## 验收标准\n\n" +
      criteria.map((text) => "- [ ] " + text).join("\n") +
      "\n",
  );
  const base = "/api/v1/workspaces/" + workspace;
  const task = (await f.request(base + "/entities/" + taskId)).body;
  const revision = task.data.sourceRevision;
  Object.assign(controls, { workspaceId: workspace, actorId: f.owner.id, revision });
  const doc = await publish(f, browser, revision, false, { models, out });
  const note = await story({ fixture: f, workspace }, doc);
  const projectRecord = (await f.request(base + "/core/files/" + projectId)).body;
  const change = async (body) => {
    const res = await f.request(base + "/projects/" + projectId + "/product-changes", {
      method: "POST",
      body: { commandId: randomUUID(), ...body },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body.error));
    return res.body;
  };
  const draft = {
    title: "跨月日期范围",
    reason: "每周末的记录也需要纳入统计。",
    request: "结束日当晚的记录没有进入导出的周报。",
    kind: "proposal",
    fromChangeId: null,
    sourceId: projectId,
    sourceRevision: projectRecord.revision,
    editSource: true,
    before: projectRecord.entity.body,
    after: projectRecord.entity.body + "\\n\\n包含结束日",
    choice: 0,
    plans: ["排除结束日", "包含结束日"].map((name, i) => ({
      name,
      summary: i ? "按上海时区核对首尾两天的原始记录。" : "只导出结束日前的记录。",
      acceptance: "页面与下载明细一致。",
      risks: "",
      preview: "",
    })),
    impacts: [
      {
        taskId,
        title: task.data.title,
        revision,
        status: "in_progress",
        phase: "running",
        action: "update",
        instruction: "导出范围包含当天。",
        confidence: "direct",
        path: [projectId, taskId],
        reason: "日期约定",
      },
    ],
    displays: [{ taskId, commentId: doc.post, version: 1 }],
    gaps: ["其他时区的导出应沿用哪一天？"],
  };
  const proposal = await change({ action: "propose", draft });
  await change({
    action: "decide",
    approve: true,
    choice: 1,
    changeId: proposal.id,
    version: 1,
    note: "保留完整的最后一天。",
  });
  const project = origin + "/pm/" + workspace + "/projects/" + projectId;
  const link = project + "/workbench?task=" + taskId + "&display=" + doc.post + "&version=1";
  const { emptyKnowledgeDraft } = await import(
    pathToFileURL(pm + "packages/agent-contracts/src/project-knowledge.ts")
  );
  const knowledge = async (body) =>
    (await f.request(base + "/projects/" + projectId + "/knowledge", { method: "POST", body }))
      .body;
  const save = async (kind, title, body, status = "active") => {
    const entryDraft = {
      ...emptyKnowledgeDraft(),
      title,
      kind,
      body,
      status,
      references: ["task:" + taskId],
      policy: kind === "rule" ? "required" : "recommend",
    };
    const result = await knowledge({
      action: "save",
      operationId: randomUUID(),
      id: null,
      version: 0,
      sourceRevision: null,
      draft: entryDraft,
    });
    assert.ok(result.entries, JSON.stringify(result.error));
    return result.entries.find((x) => x.title === title);
  };
  const rule = await save("rule", "日期边界验证", "按上海时区验证跨月日期，核对导出的 CSV。");
  await save("decision", "结束日应计入周报", "导出区间使用工作区时区，包含起止两天。");
  await save("spec", "周报汇总方案", "仅为草案，请勿附带。", "draft");
  const basis = {
    taskId,
    revision,
    role: "",
    stage: "development",
    provider: "",
    paths: [],
    include: [],
    exclude: [],
  };
  const { plan } = await knowledge({ action: "context", basis });
  const previous = await knowledge({
    action: "deliver",
    basis,
    sessionId: "weekly-test",
    fingerprint: plan.fingerprint,
    operationId: randomUUID(),
  });
  assert.ok(previous.operationId);
  const revised = await knowledge({
    action: "save",
    id: rule.id,
    version: rule.version,
    sourceRevision: rule.sourceRevision,
    operationId: randomUUID(),
    draft: {
      ...emptyKnowledgeDraft(),
      title: rule.title,
      kind: "rule",
      body: "核对 CSV 是否包含结束日，排除次日。",
      policy: "required",
      status: "active",
      references: ["task:" + taskId],
    },
  });
  assert.ok(
    revised.entries?.some((item) => item.id === rule.id && item.version === 2),
    JSON.stringify(revised.error),
  );
  const { personalMentionToken } = await import(
    pathToFileURL(pm + "packages/pm-markdown/mentions.ts")
  );
  const user = await f.member("复核员");
  const access = await f.command("SetWorkspaceMember", {
    userId: user.user.id,
    capabilities: ["domain.read", "planning.edit", "intent.propose"],
    projectIds: [projectId],
  });
  const content =
    personalMentionToken(f.owner.id, "周报负责人") +
    " 请核对结束日。 [查看交付](" +
    link.slice(origin.length) +
    "&section=requirements&block=gaps)";
  const notice = await f.command(
    "CreateTaskComment",
    { content },
    { extra: target, cookie: user.cookie },
  );
  return {
    origin,
    workspace,
    project,
    doc,
    note,
    link,
    revision,
    knowledge,
    rule,
    notice,
    access,
    f,
    user,
  };
}
async function resume(env, p, side, shot) {
  const { workspace, origin, doc } = env;
  await p.goto(origin + "/pm/" + workspace + "/notifications");
  await p.getByRole("button").filter({ hasText: taskId }).first().click();
  await p
    .getByRole("button", { name: /在任务中看原评论|原任务|打开关联对象/ })
    .first()
    .waitFor();
  const edition = p.getByRole("link", { name: /核对指定版本/ });
  if (side === "after") await edition.waitFor();
  await shot("notification");
  if (side === "after") await edition.click();
  else await p.goto(env.link + "&section=requirements&block=gaps&reviewFocus=first");
  await p.getByText("历史资料 · 只读").first().waitFor();
  assert.equal(new URL(p.url()).searchParams.get("display"), doc.post);
  if (side === "after") {
    await p
      .getByText(/weekly-test \/ weekly-checker/)
      .first()
      .waitFor();
    assert.equal(await p.getByRole("button", { name: "就此版请求补测" }).count(), 1);
  }
  await shot("phone");
  if (side !== "after" || p.viewportSize().width !== 390) return;
  await p.getByRole("button", { name: "就此版请求补测" }).click();
  const draft = p.getByLabel("需要补测什么？");
  await draft.waitFor();
  await p.waitForFunction((field) => field.value.includes("CSV"), await draft.elementHandle());
  assert.match(await draft.inputValue(), /CSV/);
  await shot("phone-draft");
  await p.getByRole("button", { name: "核对请求", exact: true }).click();
  await p.getByRole("button", { name: "确认发布评论", exact: true }).click();
  await p.getByText("请求已发布。", { exact: true }).waitFor();
  const anchor = p.locator('[data-review-link*="reviewReply="]').first();
  const href = await anchor.getAttribute("data-review-link");
  const params = new URL(href).searchParams;
  assert.equal(params.get("display"), doc.post);
  assert.equal(params.get("version"), "1");
  assert.equal(params.get("reviewFocus"), doc.evidence);
  const id = params.get("reviewReply");
  assert.notEqual(id, env.notice.id);
  const reply = (
    await env.f.request(
      "/api/v1/workspaces/" + workspace + "/tasks/" + taskId + "/comments?projectId=" + projectId,
    )
  ).body.items.find((comment) => comment.id === id);
  assert.ok(reply.content.includes(doc.post) && reply.content.includes("补测请求"));
  const desktop = await env.browser.newContext({
    locale: "zh-CN",
    viewport: { width: 1440, height: 900 },
  });
  try {
    await desktop.addCookies([env.cookie]);
    const second = await desktop.newPage();
    await second.goto(href);
    const back = second.getByRole("link", { name: "回到原评论" });
    await back.waitFor();
    assert.ok((await back.getAttribute("href")).endsWith("#comment-" + id));
    await second.getByText("实施自述与复核结果冲突", { exact: true }).waitFor();
    await second.screenshot({ path: path.join(out, "resumed.png"), animations: "disabled" });
    await back.click();
    await second.waitForURL((url) => url.hash === "#comment-" + id);
    await second
      .getByText(/请附上复测后的输出文件/)
      .first()
      .waitFor();
    writeFileSync(
      path.join(out, "handoff.json"),
      JSON.stringify(
        { taskId, display: doc.post, version: 1, focus: doc.evidence, reply: id },
        null,
        2,
      ) + "\n",
    );
    console.log("Phone to desktop", doc.post, doc.evidence, id);
    await checkRevoked(env, href);
  } finally {
    await desktop.close();
  }
}

async function checkRevoked({ f, user, browser, cookie, workspace, access }, href) {
  const route =
    "/api/v1/workspaces/" + workspace + "/tasks/" + taskId + "/comments?projectId=" + projectId;
  const read = () => f.request(route, { cookie: user.cookie });
  assert.equal((await read()).status, 200);
  await f.command(
    "SetWorkspaceMember",
    {
      userId: user.user.id,
      capabilities: ["domain.read"],
      projectIds: ["PRJ-002"],
    },
    { extra: { expectedVersions: { [user.user.id]: access.version } } },
  );
  const denied = await read();
  assert.ok([403, 404].includes(denied.status), "revocation returned " + denied.status);
  const fresh = await browser.newContext({
    locale: "zh-CN",
    viewport: { width: 390, height: 844 },
  });
  try {
    const [name, value] = user.cookie.split("=");
    await fresh.addCookies([{ ...cookie, name, value }]);
    const page = await fresh.newPage();
    await page.goto(href);
    await page.getByText("项目不存在或不可访问", { exact: false }).first().waitFor();
    await page.screenshot({ path: path.join(out, "revoked.png"), animations: "disabled" });
    const body = await page.locator("body").innerText();
    assert.doesNotMatch(
      body,
      /首次交付|weekly-checker|核对结束日|补测请求|weekly.csv|复测后的输出文件/,
    );
    assert.ok(body.trim().length > 0);
    console.log("Revoked reader", denied.status);
  } finally {
    await fresh.close();
  }
}

async function exercise(env, p, name, side, shot) {
  const { project, origin, workspace, link, doc } = env;
  const button = (text) => p.getByRole("button", { name: text, exact: true }).first();
  const see = (text) => p.getByText(text, { exact: false }).first().waitFor();
  if (name === "phone") return resume(env, p, side, shot);
  if (name === "queue") {
    await p.goto(project + "/workbench?view=all");
    await p.locator('li[data-task="TASK-001"]').first().waitFor();
  } else if (name === "alerts") {
    await p.goto(
      origin + "/pm/" + workspace + "/notifications?section=delivery&project=" + projectId,
    );
    await p.locator('[data-delivery-task="TASK-001"]').waitFor();
  } else if (name === "background") {
    await p.goto(link);
    await button("产品背景").click();
    await p.locator('[data-wb-key^="background:"]').first().waitFor();
  } else if (name === "assignment") {
    await p.goto(project + "/entities/" + taskId + "?panel=agent%3A" + taskId);
    await see("已保存的描述");
    if (side === "after") {
      await see("上次交接后");
      assert.equal(await p.getByText("仅为草案，请勿附带。").count(), 0);
      await see("v1 → v2");
      const panel = p.getByRole("dialog").last();
      assert.ok(await panel.getByRole("link", { name: "在 Paseo 中打开" }).count());
    }
  } else if (name === "checks") {
    await p.goto(link + "&section=requirements&block=gaps");
    await p.locator("dialog").getByText(criteria[1]).first().waitFor();
  } else throw Error("unknown page " + name);
  if (name === "checks" && side === "after") await see("实施自述与复核结果冲突");
  await shot(name);
  if (name === "assignment" && side === "after") {
    await p.context().setOffline(true);
    await p.getByRole("link", { name: "在 Paseo 中打开" }).waitFor({ state: "hidden" });
    assert.ok(await button("在 Paseo 中打开").isDisabled());
    await p.context().setOffline(false);
    await p.waitForFunction(() => navigator.onLine);
    const knowledgePath = "**/projects/" + projectId + "/knowledge";
    await p.route(knowledgePath, (route) =>
      route.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "permission_denied" } }),
      }),
    );
    await button("刷新已保存的上下文").click();
    await p
      .getByText(/无法核对来源|权限/)
      .first()
      .waitFor();
    await p.waitForTimeout(400);
    assert.equal(await p.getByRole("link", { name: "在 Paseo 中打开" }).count(), 0);
    await p.unroute(knowledgePath);
  }
  if (side === "after" && name === "background") {
    const panel = p.getByText("已采纳的决定", { exact: true }).locator("..");
    await panel.getByText("包含结束日", { exact: true }).waitFor();
    assert.equal(await panel.getByText("排除结束日", { exact: true }).count(), 0);
    await panel.getByText(/weekly.html → weekly.csv/).waitFor();
    await panel.getByText(/核对本版测试/).click();
    await p.waitForURL(
      (u) =>
        u.searchParams.get("section") === "tests" && u.searchParams.get("display") === doc.post,
    );
  }
  if (side === "after" && (name === "queue" || name === "alerts")) {
    const group = p.locator(
      name === "queue" ? 'li[data-task="TASK-001"]' : 'li:has([data-delivery-task="TASK-001"])',
    );
    assert.equal(await group.count(), 1);
    const trigger = group.getByRole("button", { name: /待我处理/ });
    await trigger.click();
    assert.equal(await group.getByRole("link", { name: /处理请求/ }).count(), 2);
    const href = await group
      .getByRole("link", { name: /处理请求.*选择时区/ })
      .first()
      .getAttribute("href");
    assert.equal(new URL(href, origin).searchParams.get("agentSession"), "native:run-0");
    await shot(name + "-open");
    await button("暂缓 1 小时").click();
    await button("恢复提醒").waitFor();
    const send = (rows) => {
      controls.sessions = rows;
      for (const res of controls.clients)
        res.write("event: board\ndata: " + JSON.stringify(board()) + "\n\n");
    };
    send(sessions.slice(1));
    await button("暂缓 1 小时").waitFor();
    await group.getByRole("button", { name: /待跟进/ }).click();
    assert.equal(await group.getByRole("link", { name: /打开并重试/ }).count(), 1);
    assert.equal(await group.getByRole("link", { name: /处理请求/ }).count(), 1);
    send(sessions);
    await button("恢复提醒").click();
    await trigger.waitFor();
  }
}
async function capture(env, state, browser, side, build, width, pages) {
  roots.pm = path.resolve(build);
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
    colorScheme: "light",
  });
  await context.addCookies([state.cookie]);
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.setDefaultNavigationTimeout(40000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const shot = async (name) => {
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(550);
    const entry = await page
      .locator('script[type=module][src*="assets/index-"]')
      .first()
      .getAttribute("src");
    assert.ok(entry && readFileSync(path.join(roots.pm, "index.html"), "utf8").includes(entry));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const key = `${name}-${width}-${side}`;
    await page.screenshot({ path: path.join(out, key + ".png"), animations: "disabled" });
    console.log(key);
  };
  try {
    for (const name of pages) await exercise(env, page, name, side, shot);
    assert.deepEqual(errors, []);
  } catch (error) {
    console.log("Browser", (await page.locator("body").innerText()).slice(-820), errors);
    await page.screenshot({ path: path.join(out, "error.png") });
    throw error;
  } finally {
    await context.close();
  }
}
agent.listen(0, "127.0.0.1");
await once(agent, "listening");
roots.agent = "http://127.0.0.1:" + agent.address().port;
try {
  await withDatabase(pm, (create) =>
    withWorkspace(create, pm, roots, { projects: 2, tasksPerProject: 2 }, async (state) => {
      const browser = await chromium.launch({ channel: "chrome" });
      try {
        const env = await prepare(state, browser);
        Object.assign(env, { browser, cookie: state.cookie });
        async function compare(pages) {
          if (!pages.length) return;
          for (const [side, build] of builds)
            for (const width of [1440, 390])
              await capture(env, state, browser, side, build, width, pages);
        }
        await compare(cases.filter((name) => name !== "phone"));
        if (cases.includes("checks") || cases.includes("phone")) {
          const fixed = await publish(state.fixture, browser, env.revision, true, { models, out });
          assert.notEqual(fixed.post, env.doc.post);
          assert.equal(fixed.passed, true);
        }
        if (cases.includes("phone")) await compare(["phone"]);
      } finally {
        await browser.close();
      }
    }),
  );
} finally {
  agent.close();
  agent.closeAllConnections();
}
