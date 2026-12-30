// Run with Node 24 and tsx. The fixture owns the database, PM API, worker and loopback Web origin.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { chromium } from "playwright";
import {
  PmClient,
  PmCommandOutcomeUnknownError,
} from "../../packages/pm-integration/src/client.ts";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const pm = (relative) => import(pathToFileURL(path.join(repo, relative)));
const work = fileURLToPath(new URL("./work.mjs", import.meta.url));
const web = path.resolve(process.env.PM_FLOW_WEB ?? path.join(repo, "apps/web/dist"));
// Both paths point at the isolated build. No live Paseo or PM session is used.
const roots = { pm: web, paseo: web };
const evidence = process.env.PM_FLOW_EVIDENCE;
const taskId = "TASK-007";
const projectId = "PRJ-004";
const taskTarget = { projectId, taskId };
const knowledge = "/projects/" + projectId + "/knowledge";
const other = "PRJ-005";
const title = "周报导出支持跨月日期范围";
const criterion = "2 月 28 日和 3 月 1 日的记录各出现一次。";
const constraint = "先确认项目时区，保留既有导出格式。";
const rule = "按上海时区计算，起止日期都计入周报";
const answer = "确认采用 Asia/Shanghai，包含 3 月 1 日。";
const first = "首版漏掉 3 月 1 日，退回修改";
const second = "第二版已补入 3 月 1 日，等待人工验收";
const display = (text) => ["```pm-display markdown 跨月周报", text, "```"].join("\n");

async function privateCli(home, origin, workspaceId, user, token) {
  // Never inherit a developer's environment, session directory or operation journal.
  const dir = path.join(home, ".pm-cli-sessions", "dovspace-paseo");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const save = async (name, value) => {
    const file = path.join(dir, name + ".json");
    await writeFile(file, JSON.stringify(value), { mode: 0o600, flag: "wx" });
    return file;
  };
  await save("work", { origin, actorId: user.id, email: user.email, workspaceId, projectId });
  await save(createHash("sha256").update(origin).digest("hex"), {
    version: 1,
    origin,
    token,
    expiresAt: new Date(Date.now() + 900000).toISOString(),
  });
  const cli = async (...args) => {
    const { stdout } = await promisify(execFile)(process.execPath, [work, ...args], {
      env: {
        PATH: process.env.PATH,
        HOME: home,
        LANG: "C.UTF-8",
        NODE_COMPILE_CACHE: path.join(home, "cache"),
      },
      timeout: 45000,
      maxBuffer: 4096 * 1024,
    });
    return JSON.parse(stdout);
  };
  const input = (name, args) => {
    const operationId = randomUUID();
    return save(operationId, {
      name,
      operationId,
      target: { workspaceId, projectId },
      arguments: args,
    });
  };
  const tool = async (file, action = "call") => {
    const record = await cli("plugin", action, "--file", file);
    assert.equal(record.visibility, "visible");
    assert.equal(record.status, "succeeded", record.error?.code);
    assert.ok(record.result && !record.error);
    return record.result;
  };
  return { cli, input, tool, save };
}

async function checkScope(cli, input, revision, home) {
  const update = ["task", "update", taskId, "--title", "不应保存"];
  await assert.rejects(cli(...update), /--revision requires/);
  await assert.rejects(cli("task", "list", "--project=" + other), /work profile/);
  await assert.rejects(cli("task", "read", "TASK-009"), /CLI_PROJECT_MISMATCH/);
  await assert.rejects(
    cli("entity", "archive", "TASK-009", "--revision", revision),
    /CLI_PROJECT_MISMATCH/,
  );
  await assert.rejects(
    cli(
      "entity",
      "update",
      taskId,
      "--revision",
      revision,
      "--set",
      JSON.stringify({ project: other }),
    ),
    /CLI_PROJECT_MISMATCH/,
  );
  await assert.rejects(
    cli("task", "update", taskId, "--revision", revision, "--unset", "project"),
    /CLI_PROJECT_MISMATCH/,
  );
  const file = await input("pm_read_gallery", { projectId: other });
  await assert.rejects(cli("plugin", "call", "--file", file), /work profile/);
  const result = await cli("task", "update", taskId, "--revision", revision, "--title", title);
  await assert.rejects(cli(...update, "--revision", revision), /REVISION_CONFLICT/);
  await assert.rejects(cli("--json-errors", ...update, "--revision", revision), (failure) => {
    const { error } = JSON.parse(failure.stderr);
    return (
      failure.code === 1 &&
      !failure.stdout &&
      error.code === "REVISION_CONFLICT" &&
      error.status === 409
    );
  });
  const read = await cli("task", "read", taskId);
  assert.equal(read.data.title, title);
  assert.equal(read.data.sourceRevision, result.revision);
  const fileBody = path.join(home, "brief.md");
  const body = [
    "# " + title,
    "## 目标",
    "导出跨月周报，包含所选日期范围的首尾两天。",
    "## 约束",
    constraint,
    "## 验收标准",
    "- [ ] " + criterion,
  ].join("\n\n");
  await writeFile(fileBody, body + "\n", { mode: 0o600, flag: "wx" });
  const saved = await cli(
    "task",
    "body",
    taskId,
    "--file",
    fileBody,
    "--revision",
    read.data.sourceRevision,
  );
  const reviewed = await cli("task", "read", taskId);
  assert.equal(reviewed.data.sourceRevision, saved.revision);
  assert.equal(reviewed.data.acceptanceCriteria[0].text, criterion);
  console.log(
    "R1: rejected missing/stale revision, foreign flag, task, archive, field and plugin target",
  );
  return saved.revision;
}

async function verify({ fixture: f, origin }, home, page) {
  const { workspaceId } = f;
  const { user, cookie } = await f.member("周报测试员");
  const access = await f.command("SetWorkspaceMember", {
    userId: user.id,
    capabilities: ["domain.read", "planning.edit", "intent.propose", "planning.lifecycle"],
    projectIds: [projectId, other],
  });
  const [cookieName, token] = cookie.split("=");
  const commands = await privateCli(home, f.origin, workspaceId, user, token);
  const { cli, input } = commands;
  const base = "/api/v1/workspaces/" + workspaceId;
  const project = origin + "/pm/" + workspaceId + "/projects/" + projectId;
  const taskUrl = project + "/entities/" + taskId;
  const see = (text) => page.getByText(text).first().waitFor({ state: "visible" });
  const click = (text) => page.getByText(text, { exact: true }).first().click();
  const apiClient = new PmClient({ baseUrl: f.origin, token });
  const me = await cli("account", "me");
  assert.ok(me.actor.id === user.id && me.actor.email === user.email);
  assert.equal((await cli("workspace", "identity")).workspaceId, workspaceId);
  const grant = (await cli("workspace", "list")).items.find((row) => row.id === workspaceId);
  assert.ok([projectId, other].every((id) => grant.projectIds.includes(id)));
  await page
    .context()
    .addCookies([
      { name: cookieName, value: token, url: origin, httpOnly: true, sameSite: "Strict" },
    ]);
  await page.goto(taskUrl);
  await see(taskId);
  const browserRead = async (endpoint) =>
    (await page.request.get(origin + "/pm-api/api/v1" + endpoint)).json();
  const actor = (await browserRead("/auth/me")).actor;
  assert.ok(actor.id === user.id && actor.email === user.email);
  const task = await browserRead("/workspaces/" + workspaceId + "/entities/" + taskId);
  assert.ok(task.workspaceId === workspaceId && task.projectId === projectId && task.id === taskId);
  const revision = await checkScope(cli, input, task.data.sourceRevision, home);
  const api = (part, options) => f.request(base + part, { cookie, ...options });
  const capture = async (name) => {
    if (!evidence) return;
    await page.screenshot({ path: path.join(evidence, name + ".png"), animations: "disabled" });
  };
  const run = {
    ...commands,
    f,
    api,
    apiClient,
    workspaceId,
    project,
    taskUrl,
    page,
    click,
    see,
    capture,
    origin,
    comments: () => cli("comment", "list", taskId, "--project=" + projectId),
  };
  await checkBrief(run, revision);
  const id = await checkKnowledge(run);
  await checkProgress(run);
  const post = await publishWithTimeout(run, token);
  const cursor = await checkGallery(run, post, id);
  await answerQuestion(run, user);
  const { latest, link } = await checkVersions(run, revision, post, cursor);
  await checkRevocation(run, user, access, id, latest, link);
}

async function checkBrief(
  { apiClient, workspaceId, cli, tool, input, page, taskUrl, click, see, capture },
  revision,
) {
  const { readBundledPmSkills } = await pm("packages/skill-resources/catalog.ts");
  const catalog = await readBundledPmSkills(repo);
  const { tools } = await apiClient.request("listPmAgentTools", { path: { workspaceId } });
  for (const [skill, name] of [
    ["pm-requirement-review", "pm_task_brief"],
    ["pm-project-story", "pm_read_gallery"],
  ]) {
    const source = catalog.find((item) => item.id === skill);
    assert.ok(source.content.includes(name));
    assert.ok(tools.some((item) => item.name === name && item.available && !item.write));
    console.log("Skill", skill, source.sha256.slice(0, 12), name);
  }

  const brief = await apiClient.request("taskBrief", {
    path: { workspaceId, ...taskTarget },
    query: { revision, stage: "analysis" },
  });
  const readBrief = await tool(
    await input("pm_task_brief", {
      ...taskTarget,
      revision,
      stage: "analysis",
      bodyOffset: null,
      bodyLimit: null,
    }),
  );
  assert.equal(readBrief.brief.task.revision, revision);
  const direct = await cli("task", "brief", taskId, "--revision", revision, "--stage", "analysis");
  assert.deepEqual(direct.task, brief.task);
  assert.equal(brief.task.revision, revision);
  assert.deepEqual(brief.task, readBrief.brief.task);
  assert.deepEqual(brief.acceptanceCriteria, readBrief.brief.acceptanceCriteria);
  assert.ok(brief.acceptanceCriteria.some((item) => item.text.includes(criterion)));
  assert.ok(brief.constraints.some((item) => item.text.includes(constraint)));
  await page.goto(taskUrl);
  await page
    .getByRole("group", { name: "任务操作", exact: true })
    .getByRole("button", { name: "更多任务操作", exact: true })
    .click();
  await click("知识候选");
  await see(revision);
  await see(criterion);
  await page.getByText(revision).first().scrollIntoViewIfNeeded();
  await capture("brief");
  console.log("R2: task brief", projectId, taskId, revision.slice(0, 12));
}

async function checkKnowledge({ f, workspaceId, cli, input, tool, page, project, click, see }) {
  const { emptyKnowledgeDraft } = await pm("packages/agent-contracts/src/project-knowledge.ts");
  const draft = {
    ...emptyKnowledgeDraft(),
    title: "周报跨月导出规则",
    tags: ["gallery"],
    status: "active",
    references: ["task:" + taskId],
    body: rule,
  };
  const saved = await f.request("/api/v1/workspaces/" + workspaceId + knowledge, {
    method: "POST",
    body: {
      action: "save",
      operationId: randomUUID(),
      id: null,
      version: 0,
      sourceRevision: null,
      draft,
    },
  });
  assert.equal(saved.status, 200);
  const { id } = saved.body.entries[0];
  assert.ok((await cli("knowledge", "list")).entries.some((entry) => entry.id === id));
  const entry = (await cli("knowledge", "get", id)).entries[0];
  const kb = await tool(await input("pm_knowledge_get", { projectId, id }));
  assert.equal(entry.body, rule);
  assert.equal(kb.knowledgeBase.entries[0].body, rule);
  assert.equal(kb.knowledgeBase.entries[0].currentRevision, entry.currentRevision);
  await page.goto(project + "/documents");
  await click(draft.title);
  await see(rule);
  console.log("R2: knowledge version", entry.version);

  return id;
}

async function checkProgress({ cli, input, tool, save, comments, page, taskUrl }) {
  const report = (previous, summary) =>
    input("pm_report_progress", {
      ...taskTarget,
      stage: previous ? "checking" : "working",
      summary,
      next: "核对跨月边界",
      previous,
    });
  const progress = await save("progress", {
    stage: "working",
    summary: "正在核对跨月日期",
    next: "核对跨月边界",
    previous: null,
  });
  const flags = [taskId, "--file", progress, "--request-id", randomUUID()];
  const original = await cli("progress", "report", ...flags);
  assert.deepEqual(await cli("progress", "result", ...flags), original);
  const previous = {
    id: original.items[0].id,
    version: original.items[0].version,
    operationId: original.receipt.operationId,
  };
  const ref = await report(previous, "已核对上海时区");
  const updated = await tool(ref);
  assert.equal(updated.items[0].id, previous.id);
  assert.equal(updated.items[0].version, 2);
  const current = await cli("progress", "get", taskId);
  assert.equal(current.items[0].id, previous.id);
  assert.equal(current.items[0].version, 2);
  assert.deepEqual(await tool(ref), updated);
  assert.deepEqual(await tool(ref, "result"), updated);
  const stale = await cli("plugin", "call", "--file", await report(previous, "过期进度"));
  assert.equal(stale.status, "failed");
  assert.equal(
    (await comments()).items.filter((item) => item.id === previous.id && item.version === 2).length,
    1,
  );
  await page.goto(taskUrl + "#comment-" + previous.id);
  await page.locator(`[id="comment-${previous.id}"]`).getByText("已核对上海时区").first().waitFor();
  console.log("R2/R3: one progress comment v1 to v2, replay recovered, stale update rejected");
}

async function publishWithTimeout({ f, workspaceId, apiClient, cli, comments }, token) {
  const commandId = randomUUID();
  const cmd = {
    commandId,
    projectId,
    targetId: taskId,
    commandType: "CreateTaskComment",
    payload: { content: display(first) },
  };
  let committedResponse = false;
  let sends = 0;
  // Let PM commit the real command. Withhold the successful response until the host times out.
  const slow = new PmClient({
    baseUrl: f.origin,
    token,
    timeoutMs: 3000,
    fetch: async (url, init) => {
      sends++;
      const response = await fetch(url, init);
      committedResponse = response.ok;
      await response.arrayBuffer();
      await delay(10000, null, { signal: init.signal });
      throw new Error("Expected timeout");
    },
  });
  await assert.rejects(
    slow.executeCommand(workspaceId, cmd),
    (error) =>
      error instanceof PmCommandOutcomeUnknownError &&
      error.commandId === commandId &&
      error.cause.kind === "timeout",
  );
  assert.ok(committedResponse);
  assert.equal(sends, 1);
  const receipt = await apiClient.getCommandReceipt(workspaceId, commandId);
  assert.equal(receipt.status, "committed");
  assert.deepEqual(await cli("command", "receipt", commandId), receipt);
  const post = receipt.result;
  assert.equal(post.version, 1);
  assert.equal(
    (await comments()).items.filter((item) => item.content === cmd.payload.content).length,
    1,
  );
  console.log("R3: timeout after commit, one send, same CLI and host receipt");

  return post;
}

async function checkGallery({ cli, input, tool }, post, id) {
  const gallery = (cursor = null) => input("pm_read_gallery", { ...taskTarget, limit: 1, cursor });
  const start = await tool(await gallery());
  assert.ok(start.nextCursor);
  const firstPage = await cli("gallery", "list", "--task", taskId, "--limit", "1");
  assert.deepEqual(firstPage.items, start.items);
  const tail = await tool(await gallery(start.nextCursor));
  assert.equal(tail.nextCursor, null);
  assert.deepEqual([...start.items, ...tail.items].map((row) => row.id).sort(), [
    "display:" + post.id,
    "note:" + id,
  ]);
  return start.nextCursor;
}

async function answerQuestion(
  { f, apiClient, workspaceId, cli, input, tool, page, origin, capture, comments },
  user,
) {
  const { personalMentionToken } = await pm("packages/pm-markdown/mentions.ts");
  const question = await f.command(
    "CreateTaskComment",
    { content: personalMentionToken(user.id, "周报测试员") + " 跨月导出采用哪个时区？" },
    { extra: { targetId: taskId, projectId } },
  );
  const questionItem = (result) =>
    result.items.find((item) => item.target?.commentId === question.id);
  const inbox = () => apiClient.request("getNotificationInbox", { path: { workspaceId } });
  let item;
  for (let i = 0; i < 60 && !item; i++) {
    item = questionItem(await inbox());
    if (!item) await delay(500);
  }
  assert.ok(item && item.target.taskId === taskId && item.state.readAt === null);
  assert.deepEqual(questionItem(await cli("notifications", "inbox")).state, item.state);
  const notices = await tool(
    await input("pm_read_notifications", { origin: "routed", after: null, through: null }),
  );
  assert.deepEqual(questionItem(notices.result.page).state, item.state);
  await page.goto(origin + "/pm/" + workspaceId + "/notifications");
  await page.locator(`[data-notification-id="${item.event.eventId}"]`).click();
  const reader = page.locator("[data-inbox-detail]");
  await reader.getByText("跨月导出采用哪个时区", { exact: false }).first().waitFor();
  await capture("inbox");
  await reader.getByLabel("新评论 Markdown").fill(answer);
  await reader.getByRole("button", { name: "发布评论" }).click();
  await reader.getByText(answer, { exact: true }).waitFor();
  await reader.getByRole("button", { name: "在任务中看原评论" }).click();
  await page.locator(`[id="comment-${question.id}"]`).waitFor();
  assert.equal(new URL(page.url()).hash, "#comment-" + question.id);
  assert.deepEqual(questionItem(await inbox()).state, item.state);
  const replies = (await comments()).items.filter((row) => row.content === answer);
  assert.equal(replies.length, 1);
  assert.equal(replies[0].authorId, user.id);
  await page.locator(`[id="comment-${replies[0].id}"]:visible`).getByText(answer).waitFor();
  console.log("R2: Inbox linked to question, Web answer read by CLI, unread state unchanged");
}

async function checkVersions(
  { cli, input, tool, project, page, see, click, capture },
  revision,
  post,
  cursor,
) {
  const published = await cli(
    "comment",
    "edit",
    taskId,
    post.id,
    "--project",
    projectId,
    "--version",
    "1",
    "--content",
    display(second),
    "--request-id",
    randomUUID(),
  );
  assert.equal(published.result.version, 2);
  const expired = await cli(
    "plugin",
    "call",
    "--file",
    await input("pm_read_gallery", { ...taskTarget, limit: 1, cursor }),
  );
  assert.equal(expired.error?.code, "agent_tool_read_stale");
  const latest = await input("pm_read_gallery", { ...taskTarget, entryId: "display:" + post.id });
  const document = (await tool(latest)).items[0];
  assert.deepEqual(
    (await cli("gallery", "get", "display:" + post.id, "--task", taskId)).items[0],
    document,
  );
  assert.ok(document.version === 2 && document.body.includes(second));
  const link = project + "/workbench?task=" + taskId + "&display=" + post.id + "&version=1";
  await page.goto(link);
  await see(first);
  await see("历史资料 · 只读");
  await capture("workbench-v1");
  await click("查看新版 · v2");
  await see(second);
  assert.equal(new URL(page.url()).searchParams.get("version"), "2");
  await capture("workbench-v2");
  await page.goto(project + "/story");
  await see(rule);
  await see(taskId);
  await capture("story");
  assert.equal((await cli("task", "read", taskId)).data.sourceRevision, revision);
  console.log(
    "R2/R3: gallery pages, stale cursor rejected, Workbench v1 -> v2, Storyboard, task revision unchanged",
  );

  return { latest, link };
}

async function checkRevocation(
  { f, cli, api, apiClient, workspaceId, page, see, capture },
  user,
  access,
  id,
  latest,
  link,
) {
  const stream = apiClient.subscribe("subscribeEvents", {
    path: { workspaceId },
    query: { projectId, after: "0" },
    signal: AbortSignal.timeout(15000),
  });
  assert.equal((await stream.next()).done, false);
  await f.command(
    "SetWorkspaceMember",
    { userId: user.id, capabilities: ["domain.read"], projectIds: [other] },
    { extra: { expectedVersions: { [user.id]: access.version } } },
  );
  // Drain only the batch authorized before the grant changed.
  await assert.rejects(
    async () => {
      for await (const event of stream) assert.ok(event.id);
    },
    (error) => error.kind === "forbidden" || error.kind === "not_found",
  );
  console.log("R3: project event stream stopped after revocation");
  const denied = await cli("plugin", "result", "--file", latest);
  assert.ok(
    denied.visibility === "redacted" && !denied.result && !JSON.stringify(denied).includes(second),
  );
  await assert.rejects(
    cli("task", "read", taskId),
    (error) => !error.stdout && /HTTP (403|404)/.test(error.stderr),
  );
  const invisible = await api(knowledge, { method: "POST", body: { action: "get", id } });
  assert.ok(
    [403, 404].includes(invisible.status) && !JSON.stringify(invisible.body).includes(rule),
  );
  await page.goto(link);
  await see("项目不存在或不可访问");
  await capture("revoked");
  const body = await page.locator("body").innerText();
  for (const text of [title, first, second, rule]) assert.ok(!body.includes(text));
  console.log("R3: revoked project blocked in Web, CLI, API and original tool result");
}

await withDatabase(repo, (create) =>
  withWorkspace(create, repo, roots, { projects: 5, tasksPerProject: 2 }, async (state) => {
    const home = await mkdtemp(path.join(await realpath("/tmp"), "pm-project-flow-"));
    try {
      const browser = await chromium.launch({ channel: "chrome", headless: true });
      try {
        const page = await browser.newPage({
          viewport: { width: 1440, height: 900 },
          locale: "zh-CN",
          timezoneId: "Asia/Shanghai",
        });
        page.setDefaultTimeout(18000);
        await verify(state, home, page);
      } finally {
        await browser.close();
      }
    } finally {
      await rm(home, { recursive: true, force: true });
    }
  }),
);
