import { describe, expect, it } from "vitest";
import { AgentSdk, type PrivateStore, type ProgressTool } from "../src/agent-sdk.js";
import { PmClient } from "../src/client.js";
import { once } from "../src/sdk/commands.js";
import { publishProgress } from "../src/sdk/reports.js";
import { checklist, patchChecklist, reportFields, fit, digest } from "../src/sdk/task.js";

const file = {
  id: "TASK-001",
  revision: "a".repeat(64),
  raw: "# 任务\r\n- [ ] **同名**\r\n  * [X] 同名\r\n```md\r\n- [ ] 示例\r\n```\r\n",
  entity: {
    id: "TASK-001",
    entity: "work_item",
    project: "PRJ-004",
    title: "任务",
    status: "todo",
    blocked_by: [],
    checklist: [
      { line: 2, checked: false, text: "同名" },
      { line: 3, checked: true, text: "同名" },
    ],
  },
};

describe("versioned PM checklist", () => {
  it("matches parsed nodes only and preserves CRLF, style and literals", () => {
    const [first, second] = checklist(file);
    expect(first.id).not.toBe(second.id);
    expect(() => patchChecklist(file, ["同名"], true)).toThrow(/AMBIGUOUS/);
    expect(() => patchChecklist(file, ["示例"], true)).toThrow(/NOT_FOUND/);
    const update = patchChecklist(file, [first.id, second.id], true);
    expect(update.raw).toBe(
      file.raw.replace("[ ] **同名**", "[x] **同名**<!--pm-check:" + first.id + "-->"),
    );
    expect(update.changed).toEqual([first.id]);
    expect(patchChecklist(file, [second.id], true).raw).toBe(file.raw);
    expect(patchChecklist(file, [second.id], false).raw).toBe(
      file.raw.replace("[X] 同名", "[ ] 同名<!--pm-check:" + second.id + "-->"),
    );
  });
  it("rejects stale parser positions or an incomplete multi-item update", () => {
    const [first] = checklist(file);
    expect(() =>
      patchChecklist({ ...file, raw: "# 任务\nordinary text" }, [first.id], true),
    ).toThrow(/CHECKLIST/);
    expect(() => patchChecklist(file, [first.id, "未知条目"], true)).toThrow(/NOT_FOUND/);
  });
  it("identifies unique text independently of insertion order", () => {
    const [item] = checklist(file);
    const inserted = checklist({
      ...file,
      entity: {
        ...file.entity,
        checklist: [{ line: 1, checked: false, text: "新增" }, ...file.entity.checklist],
      },
    });
    expect(inserted[1].id).toBe(item.id);
  });
});
describe("agent context", () => {
  it("keeps progress as one public checkpoint and rejects invalid data", () => {
    expect(
      reportFields({
        stage: "checking",
        completed: ["修复日期"],
        remaining: ["验证"],
        evidence: ["E1"],
      }),
    ).toEqual({
      stage: "checking",
      summary: "已完成：修复日期。依据：E1",
      next: "验证",
    });
    expect(() => reportFields({ stage: "done", summary: "完成" })).toThrow();
    expect(() => reportFields({ stage: "checking", summary: "one\ntwo" })).toThrow();
    expect(() => reportFields({ stage: "checking", summary: "x".repeat(321) })).toThrow();
  });
  it("respects a byte budget and makes omitted data explicit", () => {
    const rows = [
      { id: "TASK-001", title: "第一项" },
      { id: "TASK-002", title: "内容".repeat(240) },
    ];
    const result = fit(rows, 256);
    expect(Buffer.byteLength(JSON.stringify(result))).toBeLessThanOrEqual(256);
    expect(result).toMatchObject({ total: 2, truncated: true, items: [rows[0]], omitted: 1 });
    expect(rows[1].title.length).toBe(480);
  });
});

const scope = { workspaceId: "w", projectId: "PRJ-004", actorId: "member" };
function memoryStore(): PrivateStore {
  const state = new Map<string, string>();
  return {
    read: async (key) => state.get(key),
    write: async (key, value) => {
      state.set(key, value);
    },
    exclusive: async (_key, run) => run(),
  };
}
function success(op: Parameters<ProgressTool>[1]) {
  const version = (op.arguments.previous?.version ?? 0) + 1;
  const item = {
    id: "comment",
    version,
    projectId: scope.projectId,
    taskId: file.id,
    authorId: scope.actorId,
  };
  return {
    operationId: op.operationId,
    visibility: "visible",
    status: "succeeded",
    result: {
      kind: "comment",
      items: [item],
      receipt: { operationId: op.operationId, targetId: item.id, revision: String(version) },
    },
  };
}
describe("confirmed progress", () => {
  const input = { stage: "checking" as const, completed: ["E1"] };
  it("persists the original request before dispatch and only reconciles a lost response", async () => {
    const store = memoryStore();
    const sent: string[] = [];
    const tool: ProgressTool = async (mode, op) => {
      sent.push(mode);
      if (mode === "call") {
        expect(JSON.parse((await store.read("report-" + file.id))!).pending).toEqual(op);
        throw new Error("post-commit timeout");
      }
      return success(op);
    };
    await expect(publishProgress(store, scope, tool, file.id, input)).rejects.toThrow(
      "REPORT_UNRESOLVED",
    );
    await expect(
      publishProgress(store, scope, tool, file.id, { stage: "blocked", summary: "next" }),
    ).rejects.toThrow("REPORT_UNRESOLVED");
    const recovered = await publishProgress(store, scope, tool, file.id);
    expect(recovered.version).toBe(1);
    const duplicate = await publishProgress(store, scope, tool, file.id, input);
    expect(duplicate.operationId).toBe(recovered.operationId);
    expect(sent).toEqual(["call", "result", "result"]);
  });
  it("never advances on a redacted result or a mismatched receipt", async () => {
    const store = memoryStore();
    const redacted: ProgressTool = async (_, op) => ({ ...success(op), visibility: "redacted" });
    await expect(publishProgress(store, scope, redacted, file.id, input)).rejects.toThrow(
      "REPORT_UNRESOLVED",
    );
    const wrong: ProgressTool = async (_, op) => {
      const record = success(op);
      record.result.items[0].taskId = "TASK-002";
      return record;
    };
    await expect(publishProgress(store, scope, wrong, file.id)).rejects.toThrow(
      "REPORT_UNRESOLVED",
    );
    expect(JSON.parse((await store.read("report-" + file.id))!).confirmed).toBeUndefined();
  });
});

function fixture(fetch: typeof globalThis.fetch, store = memoryStore()) {
  return new AgentSdk({
    client: new PmClient({ baseUrl: "http://localhost:1234", fetch }),
    scope,
    store,
    parsers: { progress: () => undefined, display: () => null },
    progress: async (_, op) => success(op),
  });
}
describe("isolated checkpoint and source recovery", () => {
  const revision = digest(file.raw);
  it("queries the original receipt on a lost response, without a second dispatch", async () => {
    const store = memoryStore();
    const key = "10000000-0000-4000-8000-000000000001";
    let sent = 0;
    let reads = 0;
    const prepare = async () => async () => {
      sent++;
      throw new Error("lost response");
    };
    const recover = async () => {
      reads++;
      if (reads === 1) throw new Error("no confirmation");
      return "confirmed";
    };
    await expect(once(store, key, "approved", prepare, recover)).rejects.toMatchObject({
      code: "COMMAND_UNRESOLVED",
      operationId: key,
    });
    await expect(once(store, key, "different", prepare, recover)).rejects.toThrow(
      "REQUEST_ID_CONFLICT",
    );
    await expect(once(store, key, "approved", prepare, recover)).resolves.toBe("confirmed");
    expect([sent, reads]).toEqual([1, 2]);
  });
  it("scans 100 unchanged tasks with two index requests and rejects incomplete indexes", async () => {
    const store = memoryStore();
    const tasks = Array.from({ length: 100 }, (_, index) => ({
      id: "TASK-" + (index + 1),
      revision,
      head: "7",
      checks: {},
      comments: {},
    }));
    await store.write(
      "checkpoint-last_session",
      JSON.stringify({ scope, at: new Date().toISOString(), tasks }),
    );
    let calls = 0;
    let incomplete = false;
    const heads = tasks.map(({ id, head }) => ({ taskId: id, head }));
    const sdk = fixture(async (url, init) => {
      calls++;
      expect(JSON.parse(String(init?.body)).taskIds).toHaveLength(100);
      if (String(url).endsWith("/core/task-versions"))
        return Response.json({
          workspaceId: scope.workspaceId,
          projectId: scope.projectId,
          items: incomplete ? tasks.slice(1) : tasks,
        });
      expect(String(url).endsWith("/change-history/attention")).toBe(true);
      return Response.json({
        items: heads,
        nextTaskId: null,
      });
    }, store);
    await expect(sdk.changes()).resolves.toMatchObject({ total: 0, scanned: 100 });
    expect(calls).toBe(2);
    incomplete = true;
    await expect(sdk.replay()).rejects.toThrow("INCOMPLETE_INDEX");
  });
  it("compares the expected revision after a lost PUT response without another write", async () => {
    let current = { ...file, revision };
    let writes = 0;
    const sdk = fixture(async (_url, init) => {
      if (init?.method === "PUT") {
        const data = JSON.parse(String(init.body));
        expect(data.revision).toEqual(revision);
        writes++;
        expect(data.raw).toBeUndefined();
        const { raw } = patchChecklist(file, data.items, data.checked);
        current = { ...file, raw, revision: digest(raw) };
        throw new Error("connection lost");
      }
      return Response.json(current);
    });
    const operationId = await sdk
      .setChecklist(file.id, { revision, items: [checklist(file)[0].id], checked: true })
      .then(
        () => {
          throw new Error("expected uncertain result");
        },
        (error) => {
          expect(error.code).toBe("VERIFY_EDIT");
          return error.operationId;
        },
      );
    expect((await sdk.editResult(file.id, operationId)).matchesExpected).toBe(true);
    expect(writes).toBe(1);
  });
  it("does not accept repeated page cursors or replace the prior checkpoint", async () => {
    const store = memoryStore();
    await store.write("checkpoint-last_session", "existing");
    const sdk = fixture(async (url) => {
      if (String(url).includes("/core/")) return Response.json({ ...file, revision });
      if (String(url).includes("change-history"))
        return Response.json({ items: [], head: "30", nextCursor: null });
      return Response.json({
        taskId: file.id,
        projectId: scope.projectId,
        items: [],
        nextCursor: "loop",
      });
    }, store);
    await expect(sdk.checkpoint([file.id])).rejects.toThrow("INVALID_CURSOR");
    expect(await store.read("checkpoint-last_session")).toBe("existing");
  });
  it("rejects malformed IDs and foreign checkpoint scopes before replay", async () => {
    const store = memoryStore();
    await store.write(
      "checkpoint-last_session",
      JSON.stringify({ scope: { ...scope, projectId: "PRJ-008" }, tasks: [] }),
    );
    const sdk = fixture(async () => {
      throw new Error("unexpected request");
    }, store);
    await expect(sdk.resume()).rejects.toThrow("CHECKPOINT_SCOPE_CHANGED");
    await expect(sdk.checkpoint([file.id], "../a")).rejects.toThrow("INVALID_CHECKPOINT");
    await expect(sdk.read([file.id, "../other"])).rejects.toThrow("INVALID_TASK_IDS");
  });
});

describe("incremental PM history", () => {
  const revision = digest(file.raw);
  const previous = { id: file.id, revision, head: "4", comments: {}, checks: {} };
  it("keeps a fixed history head across pages, stops at the checkpoint and never acknowledges", async () => {
    const store = memoryStore();
    await store.write(
      "checkpoint-last_session",
      JSON.stringify({ scope, at: "2026-12-25", tasks: [previous] }),
    );
    const queries: Record<string, string>[] = [];
    const sdk = fixture(async (url, init) => {
      const route = new URL(String(url)).pathname;
      if (route.includes("/core/files/")) return Response.json({ ...file, revision });
      if (route.includes("/entities/"))
        return Response.json({
          id: file.id,
          projectId: scope.projectId,
          data: { sourceRevision: revision },
        });
      if (route.endsWith("/comments"))
        return Response.json({
          items: [],
          nextCursor: null,
          taskId: file.id,
          projectId: scope.projectId,
        });
      expect(route.endsWith("/change-history/query")).toBe(true);
      const query = JSON.parse(String(init?.body));
      queries.push(query);
      const entries = query.cursor ? ["5", "4"] : ["9", "7"];
      const items = [];
      for (const sequence of entries) {
        items.push({
          changeId: sequence,
          sequence,
          target: query.target,
          projectId: scope.projectId,
        });
      }
      return Response.json({
        items,
        head: "9",
        nextCursor: entries.at(-1),
        completeness: "complete_since_capture",
      });
    }, store);
    const replay = await sdk.replay();
    expect(queries).toHaveLength(2);
    expect(queries[1]).toMatchObject({ head: "9", cursor: "7" });
    expect(replay.items[0]).toMatchObject({
      events: [{ sequence: "5" }, { sequence: "7" }, { sequence: "9" }],
    });
  });
  it("never installs a bookmark across a revision change", async () => {
    const store = memoryStore();
    const sdk = fixture(async (url) => {
      const route = new URL(String(url)).pathname;
      if (route.includes("/core/files/")) return Response.json({ ...file, revision });
      if (route.includes("/entities/"))
        return Response.json({
          id: file.id,
          projectId: scope.projectId,
          data: { sourceRevision: "b".repeat(64) },
        });
      if (route.endsWith("/comments"))
        return Response.json({
          items: [],
          nextCursor: null,
          taskId: file.id,
          projectId: scope.projectId,
        });
      return Response.json({
        items: [],
        head: "9",
        nextCursor: null,
        completeness: "complete_since_capture",
      });
    }, store);
    await expect(sdk.checkpoint([file.id])).rejects.toThrow("SNAPSHOT_CHANGED");
    await expect(sdk.resume()).rejects.toThrow("NO_CHECKPOINT");
  });
});
