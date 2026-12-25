// Real PM service, Agent generation bridge, private Chat store, Python and stdio.
// This fixture never reads local PM profiles or starts a paid model.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { withDatabase } from "./projects-fixture.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const repo = process.env.PM_SDK_RELEASE ?? path.resolve(root, "../project-management-agent-v4");
const kit = process.env.PM_SDK_RELEASE
  ? path.join(repo, "sdk")
  : path.join(root, "dist/dovspace-agent-sdk");
const home = await mkdtemp("/tmp/sdk-generation-");
const load = (name) => import(path.join(repo, "apps/server/agent/src", name + ".ts"));
Object.assign(process.env, {
  PM_DESKTOP_MANAGED: "1",
  HOME: home,
  AGENT_WORKSPACE_DATA_DIR: path.join(home, "store"),
  AGENT_APPROVAL_MODE: "ask",
  DOVSPACE_AGENT_SDK_ROOT: kit,
  DOVSPACE_AGENT_SDK_MODE: "write",
  PM_AUTOMATION_SERVICE_SECRET: randomBytes(48).toString("hex"),
});
await mkdir(process.env.AGENT_WORKSPACE_DATA_DIR, { mode: 0o700 });

async function verifyPi(url, target, id) {
  // Load PM's real Pi extension. The additional command inspects its live
  // catalog and calls Python without starting a model turn.
  const hook = path.join(home, "read-project-sdk.ts");
  const script =
    "from dovspace import PM; import sys; assert PM.session(sys.argv[1],sys.argv[2]).task(sys.argv[3]).read()['status']=='todo'";
  const args = ["-B", "-c", script, target.workspaceId, target.projectId, id];
  await writeFile(
    hook,
    `
    import {execFileSync} from "node:child_process";
    import {writeFileSync} from "node:fs";
    export default function(pi){
      pi.registerCommand("sdk-read",{description:"SDK QA",handler:async()=>{
        const names=pi.getAllTools().map(t=>t.name);
        if(!names.includes("dovspace_read")||!names.includes("dovspace_write"))throw new Error("Missing SDK tools");
        execFileSync("python3",${JSON.stringify(args)},{timeout:45000});
        writeFileSync("sdk-verified","done",{flag:"wx"});
      }});
    }`,
    { flag: "wx", mode: 0o600 },
  );
  const child = spawn(
    "pi",
    [
      "--mode",
      "rpc",
      "--no-builtin-tools",
      "--no-context-files",
      "--no-extensions",
      "--no-session",
      "--no-mcp",
      "-e",
      path.join(
        repo,
        process.env.PM_SDK_RELEASE
          ? "apps/server/agent/dist/pm-cli/pi-tools.mjs"
          : "packages/pm-cli/pi-tools.ts",
      ),
      "-e",
      hook,
    ],
    {
      cwd: home,
      env: {
        HOME: home,
        PATH: process.env.PATH,
        LANG: "C.UTF-8",
        PYTHONPATH: kit,
        PI_CODING_AGENT_DIR: path.join(home, "pi"),
        AGENT_PM_TOOL_BRIDGE: url,
      },
      stdio: ["pipe", "pipe", "ignore"],
    },
  );
  const timer = setTimeout(() => child.kill(), 75000);
  const output = createInterface({ input: child.stdout });
  try {
    child.stdin.write(JSON.stringify({ id: "list", type: "get_commands" }) + "\n");
    for await (const line of output) {
      const response = JSON.parse(line);
      if (response.type === "extension_error")
        throw new Error("Pi extension failure: " + String(response.error).slice(0, 160));
      if (response.id === "list") {
        assert.ok(response.data.commands.some((cmd) => cmd.name === "sdk-read"));
        child.stdin.write(
          JSON.stringify({ id: "sdk", type: "prompt", message: "/sdk-read" }) + "\n",
        );
      }
      if (response.id === "sdk") {
        assert.ok(response.success);
        assert.equal(await readFile(path.join(home, "sdk-verified"), "utf8"), "done");
        console.log("Verified Pi native PM SDK tool discovery and Python session readback");
        return;
      }
    }
    throw new Error("Pi terminated before SDK readback");
  } finally {
    clearTimeout(timer);
    output.close();
    if (child.exitCode === null && child.signalCode === null) {
      const closed = once(child, "close");
      child.kill();
      await closed;
    }
  }
}

async function python(url, target, taskId, action, key) {
  const child = spawn(
    "python3",
    [
      "-B",
      path.join(root, "scripts/pm/verify-sdk-session.py"),
      target.workspaceId,
      target.projectId,
      taskId,
      action,
      key,
    ],
    {
      cwd: home,
      stdio: ["ignore", "inherit", "inherit"],
      env: {
        HOME: home,
        PATH: process.env.PATH,
        LANG: "C.UTF-8",
        PYTHONPATH: kit,
        AGENT_PM_TOOL_BRIDGE: url,
      },
    },
  );
  assert.equal((await once(child, "close"))[0], 0);
}
async function exercise(f) {
  const { owner, workspaceId } = f;
  const project = await f.command("CreateProject", {
    name: "SDK bridge",
    goal: "QA",
    ownerId: owner.id,
    completionCriteria: [],
  });
  const projectId = project.id;
  await f.command(
    "ActivateProject",
    {},
    { extra: { targetId: projectId, expectedVersions: { [projectId]: project.version } } },
  );
  const { user, cookie } = await f.member("项目 SDK");
  const grant = await f.command("SetWorkspaceMember", {
    userId: user.id,
    capabilities: [
      "domain.read",
      "planning.edit",
      "workitem.complete",
      "intent.propose",
      "delivery.write",
      "delivery.submit",
    ],
    projectIds: [projectId],
  });
  const target = { workspaceId, projectId };
  process.env.PM_API_URL = f.origin;
  const { openPmToolBridge, pmToolRoutes } = await load("pm-tools");
  const { ensureThread } = await load("durable/threads");
  const { initializeNativeOutput } = await load("durable/native-output");
  const { closeStore, readRecord } = await load("durable/store");
  const generationId = randomUUID(),
    threadId = randomUUID();
  ensureThread(threadId, "SDK session");
  initializeNativeOutput(generationId, threadId, "running");
  let live = true;
  const context = {
    threadId,
    generationId,
    messageId: randomUUID(),
    traceId: randomUUID(),
    inputMessageId: randomUUID(),
    executionGrantId: randomUUID(),
    headers: new Headers({ cookie }),
    targetCeiling: target,
    authorizeExecution: async () => {
      assert.ok(live);
    },
  };
  const bridge = await openPmToolBridge(context);
  async function nextTurn(nextThread, sessionCookie) {
    const turn = randomUUID();
    ensureThread(nextThread, "SDK restore");
    initializeNativeOutput(turn, nextThread, "running");
    const another = await openPmToolBridge({
      ...context,
      threadId: nextThread,
      generationId: turn,
      headers: new Headers({ cookie: sessionCookie }),
      messageId: randomUUID(),
      traceId: randomUUID(),
      inputMessageId: randomUUID(),
      executionGrantId: randomUUID(),
    });
    try {
      const answer = await fetch(another.url + "/tools/mcp-call", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          transportId: "test",
          requestId: randomUUID(),
          name: "dovspace_read",
          arguments: { target, action: "resume", params: { since: "team" } },
        }),
      });
      return answer.json();
    } finally {
      await another.close();
    }
  }
  const client = new Client({ name: "sdk-qa", version: "1.0.0" });
  try {
    assert.equal(bridge.sdkDirectory, kit);
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [path.join(repo, "packages/pm-cli/agent-tools.mjs"), bridge.url, "mcp"],
        cwd: home,
        env: { HOME: home, PATH: process.env.PATH },
      }),
    );
    const { tools } = await client.listTools();
    assert.ok(
      ["dovspace_read", "dovspace_write"].every((name) => tools.some((tool) => tool.name === name)),
    );
    async function call(name, action, params, scope = target, deny = false) {
      const response = await client.callTool({
        name,
        arguments: { target: scope, action, params },
      });
      if (deny) {
        assert.ok(response.isError);
        return;
      }
      if (response.isError) throw new Error(response.content[0].text.slice(0, 220));
      return response.structuredContent.result;
    }
    const read = (scope, deny) => call("dovspace_read", "list", {}, scope, deny);
    assert.equal((await read()).items.length, 0);
    await read({ ...target, projectId: "PRJ-999" }, true);
    await call(
      "dovspace_read",
      "createTask",
      { title: "denied", requestId: randomUUID() },
      target,
      true,
    );
    const payload = {
      title: "Chat task",
      criteria: ["verified", "verified"],
      requestId: randomUUID(),
    };
    const row = await call("dovspace_write", "createTask", payload);
    assert.equal((await call("dovspace_write", "createTask", payload)).id, row.id);
    assert.equal((await read()).items.length, 1);
    const audit = readRecord("pm-tool-calls", payload.requestId);
    assert.equal(audit.record.generationId, generationId);
    assert.equal(audit.record.actorId, user.id);
    assert.equal(audit.record.name, "pm_create_task");
    assert.equal(audit.record.linkage.executionRoot, "generation");
    console.log(
      "Verified signed generation discovery, scoped SDK task creation, original receipt and provenance",
    );
    if (process.env.PM_SDK_CLIENTS === "1") await verifyPi(bridge.url, target, row.id);
    // Exercise the existing PM approval UI's route as the synthetic operator,
    // separate from the Agent. Never change the deployed approval policy.
    for (const [action, before] of [
      ["start", "todo"],
      ["complete", "in_progress"],
    ]) {
      const key = randomUUID();
      await python(bridge.url, target, row.id, action, key);
      assert.equal((await read()).items.find((item) => item.id === row.id).status, before);
      assert.equal(readRecord("pm-tool-calls", key).record.status, "pending_approval");
      const response = await pmToolRoutes.request(
        "http://localhost/pm-tools/calls/" + key + "/approve",
        { method: "POST", headers: { cookie } },
      );
      assert.equal(response.status, 200);
      if (action === "complete") await python(bridge.url, target, row.id, "verify", key);
    }
    assert.equal((await read()).items.find((item) => item.id === row.id).status, "done");
    console.log("Verified project Python SDK update, start, complete, receipt and MCP readback");
    assert.equal((await nextTurn(threadId, cookie)).result.items[0].status, "done");
    assert.equal((await nextTurn(randomUUID(), cookie)).error.code, "NO_CHECKPOINT");
    assert.equal((await nextTurn(threadId, f.ownerCookie)).error.code, "NO_CHECKPOINT");
    console.log("Verified handoff, next-turn restore and isolation across actors and threads");
    live = false;
    await read(target, true);
    live = true;
    await f.command(
      "RevokeWorkspaceMember",
      { userId: user.id },
      { extra: { expectedVersions: { [user.id]: grant.version } } },
    );
    await read(target, true);
    await call("dovspace_read", "resume", { since: "team" }, target, true);
    await call("dovspace_write", "createTask", payload, target, true);
    console.log(
      "Verified inactive generation, wrong project, read-only action and membership revocation denied",
    );
  } finally {
    await client.close();
    await bridge.close();
    closeStore();
  }
}
try {
  await withDatabase(repo, async (create) => {
    const f = await create();
    try {
      await exercise(f);
    } finally {
      await f.close();
    }
  });
} finally {
  await rm(home, { recursive: true, force: true });
}
