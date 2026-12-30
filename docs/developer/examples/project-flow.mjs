// 离线教学环境只使用脚本启动的临时 PostgreSQL 和回环 PM API。
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { withDatabase } from "../../../scripts/pm/projects-fixture.mjs";
import { PmClient } from "../../../packages/pm-integration/src/client.ts";
import { readTaskBody } from "./read-task-body.mts";

const pm = resolve(
  process.env.PM_REPO ??
    fileURLToPath(new URL("../../../../project-management-agent-v4/", import.meta.url)),
);
const exec = promisify(execFile);

async function compare(fixture, home) {
  const { workspaceId, owner, origin } = fixture;
  const { id: projectId } = await fixture.command("CreateProject", {
    name: "跨月报表演练",
    goal: "检查日期边界",
    ownerId: owner.id,
    completionCriteria: [],
  });
  const criterion = "2 月 28 日和 3 月 1 日各出现一次。";
  const { id: taskId } = await fixture.command(
    "CreateWorkItem",
    {
      title: "周报导出",
      description: "## 目标\n\n保留跨月日期。\n\n## 验收标准\n\n- [ ] " + criterion,
      acceptanceCriteria: [],
    },
    { extra: { projectId } },
  );
  const { user, cookie } = await fixture.member("示例成员");
  await fixture.command("SetWorkspaceMember", {
    userId: user.id,
    capabilities: ["domain.read", "intent.propose"],
    projectIds: [projectId],
  });
  const token = cookie.slice(cookie.indexOf("=") + 1);

  // 不读取本机登录信息。子进程只接收临时成员的会话和空白用户目录。
  async function cli(...args) {
    const { stdout } = await exec(
      process.execPath,
      [join(pm, "packages/pm-cli/index.ts"), ...args],
      {
        env: {
          PATH: process.env.PATH,
          HOME: home,
          PM_API_URL: origin,
          PM_WORKSPACE_ID: workspaceId,
          PM_SESSION_TOKEN: token,
        },
        timeout: 45000,
      },
    );
    return JSON.parse(stdout);
  }
  async function api(path, body) {
    const response = await fetch(origin + "/api/v1/workspaces/" + workspaceId + path, {
      method: body ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        authorization: "Bearer " + token,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 200, path);
    return response.json();
  }

  assert.equal((await cli("account", "me")).actor.id, user.id);
  assert.equal((await api("/identity")).workspaceId, workspaceId);
  const revision = (await cli("task", "read", taskId)).data.sourceRevision;
  const stage = "review";
  const brief = await cli(
    "task",
    "brief",
    taskId,
    "--project",
    projectId,
    "--revision",
    revision,
    "--stage",
    stage,
  );
  const query = new URLSearchParams({ revision, stage });
  const http = await api("/projects/" + projectId + "/tasks/" + taskId + "/brief?" + query);
  const client = new PmClient({ baseUrl: origin, token });
  assert.ok(http.task.body.length > 20);
  assert.equal(
    await readTaskBody(client, workspaceId, projectId, taskId, revision, 20),
    http.task.body,
  );
  const tools = await api("/agent-tools");
  assert.ok(tools.tools.some((t) => t.name === "pm_task_brief" && t.available && !t.write));
  const call = await api("/agent-tools/call", {
    operationId: randomUUID(),
    executionRoot: "external",
    name: "pm_task_brief",
    target: { workspaceId, projectId },
    arguments: { projectId, taskId, revision, stage, bodyOffset: null, bodyLimit: null },
  });
  assert.equal(call.status, "succeeded");
  assert.equal(call.error, null);
  assert.equal(brief.task.revision, revision);
  assert.equal(brief.task.nextBodyOffset, null);
  for (const view of [http, call.result.brief]) {
    assert.deepEqual(view.task, brief.task);
    assert.deepEqual(view.acceptanceCriteria, brief.acceptanceCriteria);
  }
  assert.ok(brief.acceptanceCriteria.some((item) => item.text.includes(criterion)));
  console.log("简报一致", projectId, taskId, revision.slice(0, 12), "CLI / HTTP / pm_task_brief");

  // 首次分享后保留请求号和文件。这里主动查一次原操作，验证恢复时没有重复写入。
  const checkpoint = join(home, "checkpoint.json");
  await writeFile(
    checkpoint,
    JSON.stringify({
      stage: "checking",
      summary: "核对跨月边界",
      next: "等待人工复核",
      previous: null,
    }),
    { mode: 0o600, flag: "wx" },
  );
  const flags = [
    taskId,
    "--project",
    projectId,
    "--file",
    checkpoint,
    "--request-id",
    randomUUID(),
  ];
  const first = await cli("progress", "report", ...flags);
  assert.deepEqual(await cli("progress", "result", ...flags), first);
  const list = await cli("progress", "get", taskId, "--project", projectId);
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].id, first.items[0].id);
  console.log("进度仅一条，原操作回执一致", "v" + first.items[0].version);
}

await withDatabase(pm, async (create) => {
  // Linux 与 macOS 的 /tmp 由系统管理。共享可写的 TMPDIR 不满足 CLI 操作日志的权限要求。
  const home = await mkdtemp(join(await realpath("/tmp"), "pm-docs-"));
  try {
    const fixture = await create();
    try {
      await compare(fixture, home);
    } finally {
      await fixture.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
