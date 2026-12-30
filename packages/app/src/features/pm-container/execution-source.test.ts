import { afterEach, expect, it, vi } from "vitest";
import { readConnectorLink, watchAgentExecution, watchHostDirectories } from "./execution-source";

const state = vi.hoisted(() => {
  const actor = {
    actorId: "viewer",
    memberships: [
      { id: "W", name: "Lab", projectIds: ["P"], version: 1, capabilities: ["domain.read"] },
    ],
  };
  const host = (id: string) => ({
    agents: new Map([
      [
        "a",
        {
          id: "a",
          title: "private " + id,
          provider: "mock",
          workspaceId: "root",
          labels: {},
          pendingPermissions: [],
          turn: { phase: "open", turnId: "now", startedAt: new Date(0) },
        },
      ],
    ]),
    agentStreamTail: new Map([
      [
        "a",
        [
          {
            turnId: "now",
            kind: "tool_call",
            payload: {
              source: "agent",
              data: {
                callId: "edit",
                status: "completed",
                detail: { type: "edit", filePath: id + ".md" },
              },
            },
          },
        ],
      ],
    ]),
    hasHydratedAgents: true,
  });
  return {
    actor,
    data: { sessions: { h1: host("h1"), h2: host("h2") } },
    links: new Set(["h1", "h2"]),
    focus: "h1",
    online: new Map<string, () => void>(),
    subscribe: vi.fn(() => vi.fn()),
    open: vi.fn(),
    fetch: vi.fn(),
    file: vi.fn(),
  };
});
vi.mock("@/constants/platform", () => ({ isWeb: true }));
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "sha256" },
  digestStringAsync: async (_: unknown, text: string) => text,
}));
vi.mock("@/stores/session-store-hooks/selectors", () => ({
  selectWorkspaceDirectory: () => "/repo",
}));
vi.mock("@/stores/workspace-layout-store", () => ({ useWorkspaceLayoutStore: {} }));
vi.mock("@/workspace-tabs/model", () => ({ buildWorkspaceTabPersistenceKey: () => "test" }));
vi.mock("@/workspace-tabs/navigation", () => ({ revealWorkspaceTab: vi.fn() }));
vi.mock("@/screens/workspace/workspace-file-open-command", () => ({
  openWorkspaceFileFromExplorer: state.open,
}));
vi.mock("@/utils/navigate-to-agent", () => ({ navigateToAgent: vi.fn() }));
vi.mock("./page-store", () => ({ useWorkbenchPages: { getState: () => state.actor } }));
vi.mock("./host-navigation", () => ({ isFocusedExecution: (id: string) => id === state.focus }));
vi.mock("./session", () => ({ pmGet: state.file }));
vi.mock("@/stores/session-store", () => ({
  useSessionStore: { getState: () => state.data, subscribe: state.subscribe },
}));
vi.mock("@/runtime/host-runtime", () => ({
  getHostRuntimeStore: () => ({
    getSnapshot: (id: string) => ({ connectionStatus: state.links.has(id) ? "online" : "offline" }),
    subscribe: (id: string, callback: () => void) => {
      state.online.set(id, callback);
      return () => state.online.delete(id);
    },
  }),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  state.focus = "h1";
  state.links.add("h1");
});

it("scopes a shared agent ID and file preview to the focused online host and releases every listener", () => {
  const window = new EventTarget();
  vi.stubGlobal("window", window);
  const off = watchAgentExecution();
  const publishes = [vi.fn(), vi.fn()];
  const controllers = publishes.map((publish, index) => {
    const controller = new AbortController();
    window.dispatchEvent(
      new CustomEvent("workbench:watch-execution", {
        detail: { hostId: "h" + (index + 1), agentId: "a", signal: controller.signal, publish },
      }),
    );
    return controller;
  });
  expect(publishes[0]).toHaveBeenCalledWith(expect.objectContaining({ files: ["h1.md"] }));
  expect(publishes[1]).toHaveBeenCalledWith(expect.objectContaining({ files: ["h2.md"] }));
  const preview = (hostId: string, file: string) =>
    window.dispatchEvent(
      new CustomEvent("workbench:preview-execution-file", {
        cancelable: true,
        detail: { hostId, agentId: "a", workspaceId: "root", path: file },
      }),
    );
  expect(preview("h1", "h1.md")).toBe(false);
  expect(state.open).toHaveBeenCalledWith(expect.objectContaining({ filePath: "h1.md" }));
  state.focus = "h2";
  expect(preview("h1", "h1.md")).toBe(true);
  expect(preview("h2", "h1.md")).toBe(true);
  expect(preview("h2", "h2.md")).toBe(false);
  state.links.delete("h1");
  state.online.get("h1")!();
  expect(publishes[0]).toHaveBeenLastCalledWith(
    expect.objectContaining({ state: "offline", files: [], title: "mock" }),
  );
  expect(publishes[1]).toHaveBeenCalledTimes(1);
  state.focus = "h1";
  expect(preview("h1", "h1.md")).toBe(true);
  controllers[0]!.abort();
  expect(state.online.size).toBe(1);
  off?.();
  expect(state.online.size).toBe(0);
  expect(preview("h2", "h2.md")).toBe(true);
  expect(state.open).toHaveBeenCalledTimes(2);
});

it("discards stale file responses after revocation, request cancellation or actor changes", async () => {
  vi.stubGlobal("fetch", state.fetch);
  vi.stubGlobal("window", { location: { origin: "http://localhost" } });
  const board = (viewerId: string) => ({
    ok: true,
    json: async () => ({
      viewerId,
      unavailable: [],
      sessions: [
        {
          source: "paseo",
          id: 'paseo:["h1","a"]',
          agentId: "a",
          canRead: true,
          projectId: "P",
          taskId: "T",
        },
      ],
    }),
  });
  const file = { id: "T", entity: { entity: "work_item", title: "private report", project: "P" } };
  const scope = state.actor.memberships;
  const read = (signal: AbortSignal) => readConnectorLink("h1", "a", "viewer", scope, signal);
  state.fetch.mockResolvedValue(board("viewer"));
  state.file.mockResolvedValue(file);
  await expect(read(new AbortController().signal)).resolves.toMatchObject({
    title: "private report",
  });
  state.fetch.mockResolvedValueOnce(board("other"));
  await expect(read(new AbortController().signal)).resolves.toBeNull();
  for (const change of ["actor", "revoke", "cancel"]) {
    const controller = new AbortController();
    state.file.mockImplementationOnce(async () => {
      if (change === "actor") state.actor.actorId = "other";
      if (change === "revoke") state.actor.memberships = [];
      if (change === "cancel") controller.abort();
      return file;
    });
    await expect(read(controller.signal)).resolves.toBeNull();
    state.actor.actorId = "viewer";
    state.actor.memberships = scope;
  }
});

it("detects replacement of the only agent without treating a title update as a directory change", () => {
  const notify = vi.fn();
  watchHostDirectories(["h1"], notify);
  const listener = state.subscribe.mock.calls.at(-1) as unknown as [
    (next: typeof state.data, prev: typeof state.data) => void,
  ];
  const host = state.data.sessions.h1;
  const agent = host.agents.get("a")!;
  for (const id of ["a", "b"]) {
    const changed = { ...host, agents: new Map([[id, { ...agent, id, title: "new" }]]) };
    listener[0]({ sessions: { ...state.data.sessions, h1: changed } }, state.data);
  }
  expect(notify.mock.calls).toEqual([[false], [true]]);
});
