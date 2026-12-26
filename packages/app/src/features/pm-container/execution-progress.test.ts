import { describe, expect, it } from "vitest";
import type { StreamItem } from "@/types/stream";
import {
  agentSource,
  botLink,
  chatProgress,
  connectorTargets,
  currentProgress,
  executionState,
  liveExecution,
  sameExecution,
  readableMembership,
  visibleExecution,
  type ExecutionAgent,
} from "./execution-progress";

const agent: ExecutionAgent = {
  id: "a",
  model: null,
  provider: "codex",
  title: "Run",
  status: "running",
  pendingPermissions: [],
  lastUserMessageAt: null,
  labels: {},
  turn: { phase: "open", startedAt: new Date(0), turnId: "t", cancellationRequestId: null },
};
const todo: StreamItem = {
  kind: "todo_list",
  provider: "codex",
  id: "1",
  turnId: "t",
  timestamp: new Date(1),
  items: [
    { text: "Fix", completed: true },
    { text: "Check", completed: false, status: "in_progress" },
  ],
  activity: { type: "started", task: "Check" },
};

describe("Agent execution projection", () => {
  it("rejects late samples across hosts, connections, revoked scopes and new turns", () => {
    const pending = { hostId: "a", agentId: "one", turnId: "first" },
      client = {};
    expect(sameExecution(pending, { ...pending }, client, client)).toBe(true);
    for (const next of [
      undefined,
      { ...pending, hostId: "b" },
      { ...pending, agentId: "two" },
      { ...pending, turnId: "later" },
    ]) {
      expect(sameExecution(pending, next, client, client)).toBe(false);
    }
    for (const next of [null, {}, undefined])
      expect(sameExecution(pending, pending, client, next)).toBe(false);
    const offline = liveExecution(
      "a",
      { ...agent, title: "private prompt", labels: { role: "private role" } },
      false,
      {
        operation: "private step",
        files: ["private.ts"],
        plan: [{ text: "private plan", status: "pending" }],
      },
    );
    expect(JSON.stringify(offline)).not.toContain("private");
    expect(offline).toMatchObject({
      state: "offline",
      turnId: null,
      operation: null,
      files: [],
      plan: [],
    });
  });
  it("shares only online context occupancy, not raw usage or stale counters", () => {
    const metered = {
      ...agent,
      lastUsage: { contextWindowUsedTokens: 2400, contextWindowMaxTokens: 8000 },
    };
    const row = liveExecution("host", metered, true);
    expect(row.contextPercent).toBe(30);
    expect(row).not.toHaveProperty("lastUsage");
    expect(liveExecution("host", metered, false).contextPercent).toBeUndefined();
    expect(liveExecution("host", agent, true).contextPercent).toBeUndefined();
  });
  it("uses latest per-call state and only exposes confirmed file edits, never shell arguments or results", () => {
    const progress = currentProgress("t", [
      { ...todo, turnId: "prior" },
      { turnId: "t", item: { type: "todo", items: [{ text: "Initial", completed: false }] } },
      todo,
      {
        turnId: "t",
        item: {
          type: "tool_call",
          name: "edit",
          status: "running",
          callId: "one",
          error: null,
          detail: { type: "edit", filePath: "main.ts" },
        },
      },
      {
        turnId: "t",
        item: {
          type: "tool_call",
          name: "edit",
          status: "completed",
          callId: "one",
          error: null,
          detail: { type: "edit", filePath: "main.ts", newString: "private" },
        },
      },
      {
        turnId: "t",
        item: {
          type: "tool_call",
          name: "write",
          status: "failed",
          callId: "two",
          error: null,
          detail: { type: "write", filePath: "not-written" },
        },
      },
      {
        turnId: "t",
        item: {
          type: "tool_call",
          name: "shell",
          status: "running",
          callId: "three",
          error: null,
          detail: { type: "shell", command: "private", output: "private", exitCode: null },
        },
      },
      { ...todo, turnId: "other", items: [{ text: "Other chat", completed: false }] },
    ]);
    expect(progress).toEqual({
      operation: "shell",
      files: ["main.ts"],
      plan: [
        { text: "Fix", status: "completed" },
        { text: "Check", status: "in_progress" },
      ],
    });
    expect(liveExecution("host", agent, false, progress)).toMatchObject({
      state: "offline",
      turnId: null,
      operation: null,
      files: [],
      plan: [],
    });
  });
  it("keeps finished progress until the next prompt without inferring a successful outcome", () => {
    const idle: ExecutionAgent = {
      ...agent,
      turn: { phase: "idle", cancellationRequestId: null },
      status: "idle",
    };
    expect(chatProgress(idle, [todo]).operation).toBe("Check");
    expect(executionState(idle, true)).toBe("idle");
    expect(chatProgress({ ...idle, lastUserMessageAt: new Date(4) }, [todo]).plan).toEqual([]);
    expect(
      chatProgress(idle, [
        todo,
        { kind: "user_message", timestamp: new Date(5), id: "next", text: "New" },
      ]).plan,
    ).toEqual([]);
    expect(currentProgress(null, [todo]).plan).toEqual([]);
    expect(currentProgress("new", [todo]).plan).toEqual([]);
  });
  it("prioritizes questions and permission requests over running, offline over stale approvals", () => {
    const permission = {
      provider: "codex",
      id: "permission",
      kind: "tool" as const,
      name: "write",
    };
    const waiting = { ...agent, pendingPermissions: [permission] };
    expect(executionState(waiting, true)).toBe("approval");
    expect(
      executionState({ ...agent, pendingPermissions: [{ ...permission, kind: "question" }] }, true),
    ).toBe("input");
    expect(executionState(waiting, false)).toBe("offline");
    expect(executionState(agent, true)).toBe("running");
  });
  it("looks up links only in readable scopes and never expands empty grants", () => {
    const member = { id: "W", name: "Team", version: 1, capabilities: ["domain.read"] };
    const targets = connectorTargets([
      { ...member, id: "no-read", capabilities: [], projectIds: null },
      { ...member, id: "none", projectIds: [] },
      { ...member, projectIds: ["P1", "P2"] },
      { ...member, id: "full", projectIds: null },
    ]);
    expect([...targets]).toEqual([
      { workspaceId: "W", projectId: "P1" },
      { workspaceId: "W", projectId: "P2" },
      { workspaceId: "full", projectId: null },
    ]);
  });
  it("does not adopt a conflicting ledger entry or default project for a team execution", () => {
    const scope = { workspaceId: "W", projectIds: ["P"], defaultProjectId: "P" };
    const metadata = { "dovspace-bots.pm": scope };
    const labels = {
      "dovspace-bots.bot": "qa",
      "dovspace.team-room": "team",
      "dovspace.team-dispatch": "run",
      role: "verify",
    };
    const revision = "a".repeat(64);
    const ledger = { workspaceId: "W", projectId: "P", taskId: "T", revision };
    expect(botLink({ metadata, labels })).toBeNull();
    const project = { ...labels, "dovspace-bots.project": "P" };
    expect(botLink({ metadata, labels: project })).toMatchObject({ projectId: "P", taskId: null });
    expect(botLink({ metadata, labels: project }, ledger)).toBeNull();
    const task = { ...project, "dovspace-bots.task": "T" };
    expect(botLink({ metadata, labels: task })).toBeNull();
    const run = { metadata, labels: { ...task, "dovspace-bots.task-revision": revision } };
    expect(botLink(run)).toEqual(ledger);
    expect(botLink(run, ledger)).toEqual(ledger);
    expect(botLink(run, { ...ledger, taskId: "other" })).toBeNull();
    expect(botLink(run, { ...ledger, revision: "b".repeat(64) })).toBeNull();
    expect(
      botLink({ ...run, metadata: { "dovspace-bots.pm": { ...scope, projectIds: ["P", "Q"] } } }),
    ).toBeNull();
  });
  it("requires explicit bot metadata, project and account authorization, excluding arbitrary background chats", () => {
    const hidden = { ...agent, background: true };
    expect(visibleExecution(hidden)).toBe(false);
    const schedule = { ...hidden, labels: { "paseo.schedule-id": "nightly" } };
    expect(visibleExecution(schedule)).toBe(true);
    expect(agentSource(schedule)).toBe("schedule");
    const bot = {
      ...hidden,
      labels: {
        "dovspace-bots.bot": "qa",
        "dovspace-bots.project": "P",
        "dovspace-bots.task": "T",
      },
    };
    expect(botLink(bot)).toBeNull();
    expect(visibleExecution({ ...bot, archivedAt: new Date(0) })).toBe(false);
    const metadata = { "dovspace-bots.pm": { workspaceId: "W", projectIds: ["P"] } };
    const link = botLink({ ...bot, metadata })!;
    expect(link).toEqual({ workspaceId: "W", projectId: "P", taskId: "T" });
    expect(
      botLink({ metadata, labels: { ...bot.labels, "dovspace-bots.project": "Other" } }),
    ).toBeNull();
    const member = {
      id: "W",
      name: "Team",
      version: 1,
      projectIds: ["P"],
      capabilities: ["domain.read"],
    };
    expect(readableMembership(link, [member])).toEqual(member);
    expect(
      readableMembership(link, [
        { ...member, capabilities: [] },
        { ...member, id: "other" },
        { ...member, projectIds: [] },
      ]),
    ).toBeUndefined();
  });
});
