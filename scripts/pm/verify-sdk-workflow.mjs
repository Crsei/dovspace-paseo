// The portable package is copied away from both checkouts. Each actor uses a new private HOME.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { withDatabase } from "./projects-fixture.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const pm = path.resolve(root, "../project-management-agent-v4");

async function setup(base, origin, actor, cookie, scope) {
  const home = path.join(base, actor.id);
  const dir = path.join(home, ".pm-cli-sessions", "dovspace-agent", "qa");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const save = (name, value) =>
    writeFile(path.join(dir, name + ".json"), JSON.stringify(value), { flag: "wx", mode: 0o600 });
  await save("profile", { origin, actorId: actor.id, email: actor.email, ...scope });
  await save(createHash("sha256").update(origin).digest("hex"), {
    origin,
    token: cookie.split("=")[1],
    version: 1,
    expiresAt: new Date(Date.now() + 900000).toISOString(),
  });
  execFileSync(
    "python3",
    ["-I", "-m", "zipfile", "-e", path.join(root, "dist/dovspace-agent-sdk.zip"), "kit"],
    { cwd: home },
  );
  return async (step, args = {}) => {
    const child = spawn(
      "python3",
      ["-B", path.join(root, "scripts/pm/verify-sdk-workflow.py"), step],
      {
        cwd: home,
        stdio: ["pipe", "pipe", "inherit"],
        env: {
          HOME: home,
          PATH: process.env.PATH,
          LANG: "C.UTF-8",
          PYTHONPATH: path.join(home, "kit"),
          NODE_COMPILE_CACHE: path.join(home, "cache"),
        },
      },
    );
    let out = "";
    child.stdout.on("data", (data) => {
      out += data;
    });
    child.stdin.end(JSON.stringify(args));
    const [code] = await once(child, "close");
    assert.equal(code, 0, step);
    console.log("Verified", step);
    return JSON.parse(out);
  };
}

async function checkMcp(home, write, workspaceId) {
  const client = new Client({ name: "fixture", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    cwd: home,
    env: { HOME: home, PATH: process.env.PATH, LANG: "C.UTF-8" },
    args: [
      path.join(home, "kit/dovspace/agent-mcp.mjs"),
      "--profile",
      "qa",
      ...(workspaceId ? ["--account"] : []),
      ...(write ? ["--allow-writes"] : []),
    ],
  });
  try {
    await client.connect(transport);
    const list = await client.listTools();
    assert.equal(
      list.tools.some((tool) => tool.name === "dovspace_write"),
      write,
    );
    async function call(tool, action, params = {}, error) {
      const response = await client.callTool({
        name: "dovspace_" + tool,
        arguments: { action, params },
      });
      const value = JSON.parse(response.content[0].text);
      assert.equal(!!response.isError, !!error, JSON.stringify(value));
      if (error) assert.equal(value.code, error);
      return value;
    }
    if (workspaceId) {
      await call("write", "createTask", {}, "ACTION_DENIED");
      await call("write", "createProject", { workspaceId, localDirectory: {} }, "INVALID_ARGUMENT");
      const input = { workspaceId, name: "MCP 项目", requestId: randomUUID() };
      const project = await call("write", "createProject", input);
      const projects = await call("read", "projects", { workspaceId });
      assert.ok(projects.some((p) => p.id === project.id && p.version === project.version));
      console.log("Verified account MCP project creation and readback");
      return;
    }
    await call("read", "list", { profile: "elsewhere" }, "INVALID_ARGUMENT");
    await call("read", "workspaces", {}, "ACTION_DENIED");
    assert.ok((await call("read", "list")).some((item) => item.status === "done"));
    if (!write) {
      await call("write", "createTask", {}, "ACTION_DENIED");
      console.log("Verified read-only MCP");
      return;
    }
    const { fields } = await call("help", "createTask");
    assert.ok(fields.includes("title"));
    await call("write", "createTask", { title: "自动化" }, "REQUEST_ID_REQUIRED");
    const create = { title: "MCP 复核", requestId: randomUUID() };
    const { id, revision } = await call("write", "createTask", create);
    assert.equal((await call("write", "createTask", create)).id, id);
    const started = await call("write", "start", { id, revision, requestId: randomUUID() });
    await call("write", "complete", { id, revision: started.revision, requestId: randomUUID() });
    const result = await call("read", "read", { ids: [id] });
    assert.equal(result.items[0].status, "done");
    const input = {
      tasks: [
        { key: "scope", title: "范围", criteria: ["确认"] },
        { key: "check", title: "复查", depends_on: ["scope"] },
      ],
      requestId: randomUUID(),
    };
    const plan = await call("write", "seed", input);
    assert.equal(plan.length, 3);
    const tasks = await call("write", "seed", { ...input, apply: true });
    assert.equal(tasks.scope.commandId, plan[0].requestId);
    const payload = {
      id: tasks.scope.id,
      revision: tasks.scope.revision,
      title: "范围样例",
      content: "已复查",
      scope: "测试数据",
      method: "逐行核对",
      result: "pass",
      observedAt: new Date().toISOString(),
      requestId: randomUUID(),
    };
    const steps = await call("write", "deliver", payload);
    const delivered = await call("write", "deliver", { ...payload, apply: true });
    assert.equal(delivered.submission.commandId, steps.submit);
    assert.deepEqual(await call("write", "deliver", { ...payload, apply: true }), delivered);
    console.log("Verified standalone MCP seed and deliver previews, apply and receipt replay");
    console.log("Verified MCP create, receipt, start, complete and readback");
  } finally {
    await client.close();
  }
}

async function exercise(f, base) {
  const manager = await setup(base, f.origin, f.owner, f.ownerCookie, { mode: "account" });
  const { workspaceId } = await manager("create");
  const { grantFixtureAccess } = await import(path.join(pm, "tests/integration-access-fixture.ts"));
  await grantFixtureAccess(f.pool, f.owner, workspaceId);
  await checkMcp(path.join(base, f.owner.id), true, workspaceId);
  const { projectId, id, handoff } = await manager("project", { workspaceId });
  const { user, cookie } = await f.member("项目助手");
  const grant = await f.command(
    "SetWorkspaceMember",
    {
      userId: user.id,
      capabilities: [
        "domain.read",
        "planning.edit",
        "intent.propose",
        "workitem.complete",
        "delivery.write",
        "delivery.submit",
      ],
      projectIds: [projectId],
    },
    { workspace: workspaceId },
  );
  const worker = await setup(base, f.origin, user, cookie, {
    mode: "project",
    workspaceId,
    projectId,
  });
  const { emptyKnowledgeDraft } = await import(
    path.join(pm, "packages/agent-contracts/src/project-knowledge.ts")
  );
  const saved = await f.request(
    "/api/v1/workspaces/" + workspaceId + "/projects/" + projectId + "/knowledge",
    {
      method: "POST",
      body: {
        action: "save",
        operationId: randomUUID(),
        id: null,
        version: 0,
        sourceRevision: null,
        draft: {
          ...emptyKnowledgeDraft(),
          title: "周报时区规则",
          body: "采用上海时区",
          tags: [],
          status: "active",
          references: ["task:" + id],
        },
      },
    },
  );
  assert.equal(saved.status, 200);
  const hidden = await f.request(
    "/api/v1/workspaces/" + workspaceId + "/projects/" + projectId + "/knowledge",
    {
      method: "POST",
      body: {
        action: "save",
        operationId: randomUUID(),
        id: null,
        version: 0,
        sourceRevision: null,
        draft: {
          ...emptyKnowledgeDraft(),
          title: "周报内部草稿",
          body: "仅人工",
          agentAccess: false,
          status: "active",
        },
      },
    },
  );
  assert.equal(hidden.status, 200);
  const output = await worker("task", {
    id,
    handoff,
    hidden: hidden.body.entries[0].id,
    actor: user.id,
  });
  await manager("verify", { workspaceId, projectId, id, ...output });
  await checkMcp(path.join(base, user.id), false);
  await checkMcp(path.join(base, user.id), true);
  await worker("templates");
  if (process.env.PM_SDK_CLIENTS === "1") {
    const home = path.join(base, user.id);
    const clients = spawn("python3", ["-B", path.join(root, "scripts/pm/verify-sdk-clients.py")], {
      cwd: home,
      stdio: ["ignore", "inherit", "inherit"],
      env: { HOME: home, LANG: "C.UTF-8", PATH: process.env.PATH },
    });
    assert.equal((await once(clients, "close"))[0], 0, "SDK clients");
  }
  await f.command(
    "RevokeWorkspaceMember",
    { userId: user.id },
    { workspace: workspaceId, extra: { expectedVersions: { [user.id]: grant.version } } },
  );
  await worker("revoked", { id });
}

await withDatabase(pm, async (create) => {
  const base = await mkdtemp(path.join(await realpath("/tmp"), "portable-pm-"));
  try {
    const f = await create();
    f.app.server.on("request", (_request, response) => {
      const start = Date.now();
      response.on("finish", () => {
        if (response.statusCode >= 429 || Date.now() - start > 5000)
          console.log("PM fixture HTTP", response.statusCode, Date.now() - start, "ms");
      });
    });
    try {
      await exercise(f, base);
    } finally {
      await f.close();
    }
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});
