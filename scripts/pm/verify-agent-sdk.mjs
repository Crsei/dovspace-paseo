// Synthetic PM only. Run Python in separate processes so resume cannot use in-memory state.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withDatabase } from "./projects-fixture.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const pm = path.resolve(root, "../project-management-agent-v4");
const cases = [
  "导出范围",
  "上海时区",
  "空值显示",
  "报表标题",
  "分页合并",
  "列宽与换行",
  "金额精度",
  "权限校验",
];
async function python(home, params) {
  const child = spawn("python3", ["-B", path.join(root, "scripts/pm/verify-agent-sdk.py")], {
    stdio: ["pipe", "inherit", "inherit"],
    env: {
      HOME: home,
      PATH: process.env.PATH,
      LANG: "C.UTF-8",
      PYTHONPATH: path.join(root, "python"),
      TIKTOKEN_CACHE_DIR: process.env.TIKTOKEN_CACHE_DIR ?? path.join(tmpdir(), "data-gym-cache"),
      NODE_COMPILE_CACHE: path.join(home, "cache"),
    },
  });
  child.stdin.end(JSON.stringify(params));
  const [code] = await once(child, "exit");
  assert.equal(code, 0, params.step);
  console.log("Verified", params.step);
}

async function exercise(f, home) {
  const { owner, workspaceId } = f;
  const makeProject = async (name) =>
    (
      await f.command("CreateProject", {
        name,
        goal: "报表核对",
        ownerId: owner.id,
        completionCriteria: [],
      })
    ).id;
  const projectId = await makeProject("SDK 验证");
  const second = await makeProject("同一成员的其他项目");
  const task = async (targetProject, name) => {
    const description = [
      "## 目标",
      "按项目约定复核" + name + "。需要同时说明用户看到的差异、适用版本和验收材料。",
      "## 约束",
      "日期范围从 2 月 28 日到 3 月 1 日，首尾都包含。保留原始导出格式。",
      "## 验收标准",
      "- [ ] 核对" + name + "的首日样本",
      "- [ ] 核对末日样本",
      "- [ ] 补齐复核记录",
      "```md",
      "- [ ] 代码示例不属于清单",
      "```",
    ].join("\n\n");
    return (
      await f.command(
        "CreateWorkItem",
        { title: "跨月周报 · " + name, description, acceptanceCriteria: [] },
        { extra: { projectId: targetProject } },
      )
    ).id;
  };
  const ids = [];
  const comment = (taskId, content) =>
    f.command("CreateTaskComment", { content }, { extra: { projectId, targetId: taskId } });
  for (const name of cases) {
    const id = await task(projectId, name);
    ids.push(id);
    await comment(
      id,
      "复核 " +
        name +
        " 时请对照原始文件，并记录实际版本。原始日期使用上海时区，跨月样本来自测试数据，不能直接当作验收通过。",
    );
  }
  const other = await task(second, "范围外");
  const { user, cookie } = await f.member("SDK 测试员");
  const capabilities = ["domain.read", "intent.propose", "planning.edit"];
  const grant = await f.command("SetWorkspaceMember", {
    userId: user.id,
    capabilities,
    projectIds: [projectId, second],
  });
  const origin = f.origin;
  const dir = path.join(home, ".pm-cli-sessions", "dovspace-paseo");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const save = (name, value) =>
    writeFile(path.join(dir, name + ".json"), JSON.stringify(value), { flag: "wx", mode: 0o600 });
  await save("work", { origin, workspaceId, projectId, actorId: user.id, email: user.email });
  await save(createHash("sha256").update(origin).digest("hex"), {
    origin,
    token: cookie.split("=")[1],
    version: 1,
    expiresAt: new Date(Date.now() + 900000).toISOString(),
  });
  await python(home, { step: "prepare", ids, other });
  async function countChanges(expected) {
    // Count task data calls only. Profile and authorization checks are unchanged.
    let requests = 0;
    const observe = (request) => {
      if (
        /\/(core\/(files\/|task-versions)|change-history\/(query|attention)|tasks\/[^/]+\/comments|entities\/)/.test(
          request.url,
        )
      )
        requests++;
    };
    f.app.server.on("request", observe);
    try {
      await python(home, { step: "query", ids, expected });
    } finally {
      f.app.server.off("request", observe);
    }
    console.log({ changed: expected, taskDataRequests: requests });
    assert.equal(requests, 2 + 4 * expected);
  }
  await countChanges(0);
  await python(home, { step: "edit", ids });
  await comment(ids[1], "```pm-display markdown 时区复核\n待审核，记录 E2。\n```");
  await countChanges(2);

  const read = async (endpoint) => {
    const r = await f.request("/api/v1/workspaces/" + workspaceId + endpoint, { cookie });
    assert.equal(r.status, 200);
    return r.body;
  };
  const baseline = [];
  for (const id of ids) {
    const { entity, revision } = await read("/core/files/" + id);
    const page = await read("/tasks/" + id + "/comments?projectId=" + projectId);
    assert.equal(page.nextCursor, null);
    assert.equal(entity.checklist.length, 3);
    if (id === ids[0]) assert.ok(entity.body.includes("- [ ] 代码示例不属于清单"));
    if (id === ids[1])
      assert.equal(
        page.items.filter((item) => item.content?.startsWith("```pm-progress")).length,
        1,
      );
    // One copy of the current Markdown and each public comment. No raw envelopes, duplicate
    // body fields, model prompts, private credentials or inflated history in the baseline.
    baseline.push({
      id,
      revision,
      status: entity.status,
      priority: entity.priority,
      dependencies: entity.blocked_by,
      body: entity.body,
      comments: page.items.map(({ id: commentId, version, updatedAt, content }) => ({
        id: commentId,
        version,
        updatedAt,
        content,
      })),
    });
  }
  await python(home, { step: "measure", ids, baseline });
  await f.command(
    "SetWorkspaceMember",
    { userId: user.id, capabilities, projectIds: [second] },
    { extra: { expectedVersions: { [user.id]: grant.version } } },
  );
  await python(home, { step: "revoked", ids });
}

await withDatabase(pm, async (create) => {
  const home = await mkdtemp(path.join(await realpath("/tmp"), "sdk-qa-"));
  try {
    const f = await create();
    try {
      await exercise(f, home);
    } finally {
      await f.close();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
