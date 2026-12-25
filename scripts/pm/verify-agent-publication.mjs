// Opt-in local acceptance. Only synthetic PM records and an isolated, tool-free Pi profile.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID, randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const pm = (part) => import(pathToFileURL(join(repo, part)));
const agent = (part) => pm("apps/server/agent/src/" + part + ".ts");
const model = process.env.PM_FLOW_MODEL ?? "qwen3:8b";
assert.ok(["qwen3:8b", "qwen3.6:27b"].includes(model), "Select a supported local Ollama model");
const projectId = "PRJ-004";
const web = resolve(process.env.PM_FLOW_WEB ?? join(repo, "apps/web/dist"));
const roots = { pm: web, paseo: web };
const evidence = process.env.PM_FLOW_EVIDENCE;

async function runIsolated() {
  const home = await mkdtemp("/tmp/pm-publication-");
  try {
    const child = spawn(
      process.execPath,
      ["--conditions=development", fileURLToPath(import.meta.url), "--fixture"],
      {
        stdio: "inherit",
        env: {
          PATH: process.env.PATH,
          HOME: home,
          TMPDIR: "/tmp",
          LANG: "C.UTF-8",
          PM_DESKTOP_MANAGED: "1",
          PM_FLOW_MODEL: model,
          PM_FLOW_WEB: web,
          ...(evidence ? { PM_FLOW_EVIDENCE: resolve(evidence) } : {}),
        },
      },
    );
    const [code] = await once(child, "exit");
    process.exitCode = code ?? 1;
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

async function prepare() {
  const work = join(process.env.HOME, "work");
  const piHome = join(process.env.HOME, "pi");
  const support = join(process.env.HOME, "data");
  await Promise.all([work, support, piHome].map((p) => mkdir(p, { mode: 0o700 })));
  Object.assign(process.env, {
    AGENT_WORKSPACE_DATA_DIR: support,
    AGENT_WORKSPACE_ALLOWED_ROOTS: JSON.stringify([work]),
    PM_AUTOMATION_SERVICE_SECRET: randomBytes(48).toString("hex"),
  });
  await writeFile(
    join(piHome, "models.json"),
    JSON.stringify({
      providers: {
        ollama: {
          baseUrl: "http://127.0.0.1:11434/v1",
          api: "openai-completions",
          apiKey: "ollama",
          models: [
            {
              id: model,
              name: "Local Qwen",
              contextWindow: 32768,
              maxTokens: 2048,
              reasoning: false,
            },
          ],
        },
      },
    }),
  );
  await writeFile(
    join(piHome, "settings.json"),
    JSON.stringify({
      defaultProvider: "ollama",
      defaultModel: model,
      defaultThinkingLevel: "off",
      quietStartup: true,
    }),
  );
  return { work, piHome };
}

async function verify({ fixture: f, origin }, dirs) {
  process.env.PM_API_URL = f.origin;
  const { startPmProviderApplication, stopPmProviderApplication } = await agent(
    "providers/t3code/application",
  );
  const { providerApplicationOptions } = await agent("providers/t3code/production");
  const { stopCollaborationRuntime } = await agent("collaboration/runs");
  const { stopChatRuntime } = await agent("durable/chat-runtime");
  const { closeStore } = await agent("durable/store");
  const { serve } = await pm("apps/server/agent/node_modules/@hono/node-server/dist/index.mjs");
  const { app } = await agent("app");
  const host = serve({ hostname: "127.0.0.1", port: 0, fetch: app.fetch });
  try {
    await once(host, "listening");
    roots.agent = "http://127.0.0.1:" + host.address().port;
    await startPmProviderApplication(providerApplicationOptions);
    const { user, cookie } = await f.member("周报复核员");
    const access = await f.command("SetWorkspaceMember", {
      userId: user.id,
      capabilities: ["domain.read", "planning.edit", "intent.propose"],
      projectIds: [projectId, "PRJ-005"],
    });
    const { workspaceId } = f;
    const task = await f.command(
      "CreateWorkItem",
      {
        title: "周报导出支持跨月日期范围",
        description:
          "## 目标\n\n对照样例复核周报，简短说明缺少的日期。\n\n## 验收标准\n\n- [ ] 2 月 28 日和 3 月 1 日各出现一次。",
        acceptanceCriteria: [],
      },
      { extra: { projectId } },
    );
    const scope = { workspaceId, projectId, taskId: task.id };
    const headers = new Headers({ cookie });
    const base = "/api/v1/workspaces/" + workspaceId;
    const run = await localAgent(dirs, scope, user.id, headers, f);
    const initial = await run(task.data.sourceRevision, "初版只有 2 月 28 日，漏掉了哪一天？");
    const changed = await f.request(base + "/core/entities/" + task.id, {
      method: "PATCH",
      cookie,
      body: {
        changes: { title: "周报导出支持跨月日期范围（上海时区）" },
        revision: task.data.sourceRevision,
      },
    });
    assert.equal(changed.status, 200);
    const next = await run(
      changed.body.revision,
      "复验版本按上海时区导出，2 月 28 日和 3 月 1 日各有一条，说明核对结果。",
    );
    assert.notEqual(initial.run.id, next.run.id);
    assert.notEqual(initial.post.id, next.post.id);
    await browserChecks({ f, origin, scope, cookie, user, access, initial, next });
  } finally {
    host.closeAllConnections();
    host.close();
    await stopCollaborationRuntime();
    await stopChatRuntime();
    await stopPmProviderApplication();
    closeStore();
  }
}

async function localAgent({ work, piHome }, scope, actorId, headers, f) {
  const { openAgentWorkspace } = await agent("agent-workspaces");
  const { createProviderInstance } = await agent("providers/instances");
  const { createAgentDefinition } = await agent("collaboration/definitions");
  const { createCollaborationRun, waitForCollaborationRunTerminal } =
    await agent("collaboration/runs");
  const { nativeTaskSessions } = await agent("collaboration/native-task-sessions");
  const { defaultCollaborationResourceLimits } = await pm(
    "packages/agent-contracts/src/collaboration.ts",
  );
  const { parseTaskDisplay } = await pm("packages/pm-markdown/task-display.ts");
  const { workspaceId, taskId } = scope;
  const workspace = openAgentWorkspace({ path: work, name: "Local report" });
  const providerInstanceId = "report-pi";
  const binaryPath = execFileSync("which", ["pi"], { encoding: "utf8" }).trim();
  createProviderInstance({
    instanceId: providerInstanceId,
    driver: "pi",
    label: "Local Pi",
    config: { binaryPath, launchArgs: "--no-tools --no-skills" },
    environment: [
      { name: "PI_CODING_AGENT_DIR", value: piHome, sensitive: false },
      { name: "HOME", value: process.env.HOME, sensitive: false },
    ],
  });
  const config = {
    name: "周报复核",
    role: "Reviewer",
    instructions:
      "你是日期核对员。只对照本次样本和要求，报告缺少的日期或复验结论。不要猜测项目名称、状态、执行过程或测试结果。只用中文，不使用工具。",
    providerInstanceId,
    model: "ollama/" + model,
    modelOptions: [],
    interactionMode: "default",
    temperature: 0,
    owner: { label: "Test", actorId },
    allowedProjectIds: [projectId],
    capabilityBindings: { restriction: "observe", mcp: [], skills: [], hostTools: [] },
    resourceLimits: { ...defaultCollaborationResourceLimits, maxDurationMs: 240000 },
    executionMode: "write",
  };
  createAgentDefinition(
    { id: "reviewer", requestId: "new-reviewer", workspaceId, config },
    { workspaceId, actorId },
  );
  return async (taskRevision, input) => {
    const target = { ...scope, taskRevision };
    const request = {
      id: randomUUID(),
      requestId: randomUUID(),
      target,
      definition: { kind: "agent", agentId: "reviewer", agentVersion: 1 },
      executionSelection: {
        version: 2,
        agentWorkspaceId: workspace.id,
        agentWorkspaceRevision: workspace.revision,
      },
      goal: "对照样本核实跨月周报是否完整，交付简短的中文复核结果。",
      input: [
        "要求：按上海时区，2 月 28 日和 3 月 1 日各有一条记录。",
        "样本：" + input,
        "只返回下面格式的三行，替换中间一行。不调用工具，不添加其他段落。",
        "```pm-display markdown 跨月周报",
        "在这里写一句说明日期与差异的核对结论",
        "```",
      ].join("\n"),
    };
    const accepted = await createCollaborationRun(request, headers);
    assert.equal((await createCollaborationRun(request, headers)).id, accepted.id);
    const run = await waitForCollaborationRunTerminal(accepted.id);
    assert.equal(run.status, "succeeded", run.error?.code);
    const result = run.operationRefs.find(
      (item) => item.kind === "comment" && item.commentStage === "result",
    );
    assert.equal(result?.status, "succeeded");
    const page = await f.request(
      "/api/v1/workspaces/" + workspaceId + "/tasks/" + taskId + "/comments?projectId=" + projectId,
      { cookie: headers.get("cookie") },
    );
    const posts = page.body.items.filter((item) => item.origin?.operationId === result.operationId);
    assert.equal(posts.length, 1);
    const [post] = posts;
    assert.ok(parseTaskDisplay(post.content), "The model did not produce a complete display");
    assert.deepEqual(post.origin.target, target);
    assert.equal(post.origin.runId, run.id);
    assert.equal(post.origin.generationId, run.generationId);
    const detail = await nativeTaskSessions.detail(
      { workspaceId, projectId },
      "native:" + run.threadId,
      headers,
      true,
    );
    const match = detail.runs.find((row) => row.id === run.id);
    assert.ok(
      match?.taskRevision === taskRevision &&
        match.publications?.some(
          (receipt) =>
            receipt.operationId === result.operationId &&
            receipt.version === post.version &&
            receipt.commentId === post.id,
        ),
    );
    const gallery = await galleryItem(f, headers.get("cookie"), scope, post.id);
    assert.equal(gallery.version, post.version);
    assert.equal(gallery.fields.runId, run.id);
    assert.equal(gallery.fields.taskRevision, taskRevision);
    assert.equal(gallery.fields.operationId, result.operationId);
    console.log(
      "Confirmed",
      taskId,
      taskRevision.slice(0, 12),
      run.id.slice(0, 8),
      post.id.slice(0, 8),
      post.version,
      result.operationId.slice(0, 8),
    );
    return { post, run };
  };
}

async function galleryItem(f, cookie, { workspaceId, taskId }, id) {
  const response = await f.request("/api/v1/workspaces/" + workspaceId + "/agent-tools/call", {
    method: "POST",
    cookie,
    body: {
      name: "pm_read_gallery",
      executionRoot: "external",
      operationId: randomUUID(),
      target: { workspaceId, projectId },
      arguments: { projectId, taskId, entryId: "display:" + id },
    },
  });
  assert.equal(response.body.status, "succeeded", response.body.error?.code);
  const [item] = response.body.result.items;
  return {
    version: item.version,
    fields: Object.fromEntries(item.properties.map(({ field, value }) => [field, value])),
  };
}

async function browserChecks({ f, origin, scope, cookie, user, access, initial, next }) {
  const { workspaceId, taskId } = scope;
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
    });
    const [name, value] = cookie.split("=");
    await page
      .context()
      .addCookies([{ name, value, url: origin, httpOnly: true, sameSite: "Strict" }]);
    page.setDefaultTimeout(18000);
    const link = (post, v = post.version) =>
      origin +
      "/pm/" +
      workspaceId +
      "/projects/" +
      projectId +
      "/workbench?task=" +
      taskId +
      "&display=" +
      post.id +
      "&version=" +
      v;
    const see = (text) => page.getByText(text).first().waitFor({ state: "visible" });
    const capture = async (label) => {
      if (evidence)
        await page.screenshot({ path: join(evidence, label + ".png"), animations: "disabled" });
    };
    try {
      for (const { post, run } of [initial, next]) {
        await page.goto(link(post));
        if (post === initial.post) await see("任务已修改");
        await page.getByRole("button", { name: /发布运行.*reviewer/ }).click();
        await see("匹配此发布的执行收据");
        await page.getByText("查看发布回执").click();
        await see(post.id);
        await see(run.id);
        await see(post.origin.operationId);
        await see("report-pi");
        await see("没有可核对的内置 Skill 调用记录");
        await capture(post === initial.post ? "original" : "rework");
      }
      const edited = await f.command(
        "UpdateTaskComment",
        {
          commentId: next.post.id,
          content: ["```pm-display markdown 人工说明", "由审核人整理，待验收。", "```"].join("\n"),
        },
        { extra: { targetId: taskId, projectId, expectedVersions: { [next.post.id]: 1 } }, cookie },
      );
      const manual = await galleryItem(f, cookie, scope, next.post.id);
      assert.equal(manual.version, 2);
      assert.equal(manual.fields.runId, undefined);
      assert.equal(manual.fields.taskRevision, undefined);
      await page.goto(link(next.post, edited.version));
      await see("本版未核实发布运行");
      assert.equal(await page.getByRole("button", { name: /发布运行.*reviewer/ }).count(), 0);
      await capture("manual");
      await page.goto(link(next.post));
      await page.getByRole("button", { name: /发布运行.*reviewer/ }).click();
      await see("匹配此发布的执行收据");
      await f.command(
        "SetWorkspaceMember",
        { userId: user.id, capabilities: ["domain.read"], projectIds: ["PRJ-005"] },
        { extra: { expectedVersions: { [user.id]: access.version } } },
      );
      await page.reload();
      await see("项目不存在或不可访问");
      assert.ok(!(await page.locator("body").innerText()).includes(next.run.id));
      console.log(
        "Browser matched both publishing runs. Human edit unlinked, old version retained, revoked link hidden.",
      );
    } catch (e) {
      await capture("failed");
      throw e;
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[2] === "--fixture" && process.env.PM_DESKTOP_MANAGED === "1") {
  const dirs = await prepare();
  await withDatabase(repo, (create) =>
    withWorkspace(create, repo, roots, { projects: 5, tasksPerProject: 2 }, (state) =>
      verify(state, dirs),
    ),
  );
} else await runIsolated();
