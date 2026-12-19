import { describe, expect, it } from "vitest";
import { resolveWorkbenchChat } from "@/features/pm-container/workbench-chat";
import { agent, workspace as checkout } from "@/plugins/client-state/fixtures";
import { createDefaultLayout, openTabInLayoutFocused } from "@/stores/workspace-layout-actions";
import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import type { WorkspaceTabTarget } from "@/workspace-tabs/model";
import { parseHostWorkspaceRouteFromPathname } from "@/utils/host-routes";
import {
  navigateToLastWorkspace,
  navigateToWorkspace,
  parseActiveWorkspaceSelection,
  type NavigateToLastWorkspaceDeps,
  type NavigateToWorkspaceDeps,
} from "./navigation";
import type { WorkspaceDescriptor } from "@/stores/session-store";

interface RecordedTab {
  workspaceKey: string;
  target: WorkspaceTabTarget;
  pin: boolean;
}

function createFakeDeps(overrides: Partial<NavigateToWorkspaceDeps> = {}) {
  const navigations: string[] = [];
  const remembered: ActiveWorkspaceSelection[] = [];
  const openedTabs: RecordedTab[] = [];
  const deferredTabs: unknown[] = [];
  const revealed: Array<string | null> = [];
  const deps: NavigateToWorkspaceDeps = {
    revealTab: (_key, tabId) => {
      revealed.push(tabId);
    },
    revealWorkspace: () => {
      revealed.push(null);
    },
    deferOpenTab: (input) => {
      deferredTabs.push(input);
      return null;
    },
    getSessionWorkspaces: () => null,
    isWorkspaceLayoutHydrated: () => true,
    openTab: ({ workspaceKey, target, pin = false }) => {
      openedTabs.push({ workspaceKey, target, pin });
      return target.kind === "agent" ? target.agentId : null;
    },
    rememberLastWorkspace: (selection) => remembered.push(selection),
    navigateToRoute: (route) => navigations.push(route),
    ...overrides,
  };
  return { deps, navigations, remembered, openedTabs, deferredTabs, revealed };
}

function createLastSelectionDeps(
  initial: ActiveWorkspaceSelection | null,
  overrides: Partial<NavigateToWorkspaceDeps> = {},
): {
  deps: NavigateToLastWorkspaceDeps;
  navigations: string[];
  remembered: ActiveWorkspaceSelection[];
} {
  let lastSelection = initial;
  const base = createFakeDeps({
    rememberLastWorkspace: (selection) => {
      lastSelection = selection;
      base.remembered.push(selection);
    },
    ...overrides,
  });
  return {
    deps: { ...base.deps, getLastWorkspaceSelection: () => lastSelection },
    navigations: base.navigations,
    remembered: base.remembered,
  };
}

describe("returning to Agent from Workbench", () => {
  const other = { ...checkout, id: "other" };
  const directory = {
    serverId: agent.serverId,
    agents: new Map([[agent.id, agent]]),
    agentDetails: new Map(),
    workspaces: new Map([
      [checkout.id, checkout],
      [other.id, other],
    ]),
  };
  const current = { serverId: agent.serverId, workspaceId: checkout.id };
  const key = `${agent.serverId}:${checkout.id}`;
  function open(target: WorkspaceTabTarget, layout = createDefaultLayout()) {
    const tab = openTabInLayoutFocused({
      layout,
      target,
      now: 1,
      placement: { mode: "focused" },
      explorerSidebarPaneId: null,
    });
    if (!tab) throw new Error("Unable to open the test tab");
    return tab;
  }

  it("keeps the draft when a newer conversation updates in the same checkout", () => {
    const target = { kind: "draft", draftId: "unfinished" } as const;
    const conversation = open({ kind: "agent", agentId: agent.id });
    const draft = open(target, conversation.layout);
    const chat = resolveWorkbenchChat(directory, current, { [key]: draft.layout }, {});
    expect(chat).toEqual({ ...current, target });
  });

  it("returns from a terminal to the last focused chat, not the first tab", () => {
    const draft = open({ kind: "draft", draftId: "unfinished" });
    const conversation = open({ kind: "agent", agentId: agent.id }, draft.layout);
    const terminal = open({ kind: "terminal", terminalId: "t" }, conversation.layout);
    const history = {
      [terminal.layout.focusedPaneId!]: [terminal.tabId, conversation.tabId, draft.tabId],
    };
    const chat = resolveWorkbenchChat(
      directory,
      current,
      { [key]: terminal.layout },
      { [key]: history },
    );
    expect(chat?.target).toEqual({ kind: "agent", agentId: agent.id });
  });

  it("opens a draft rather than a restored agent belonging to another checkout", () => {
    const stale = open({ kind: "agent", agentId: agent.id });
    const layouts = { [`${agent.serverId}:${other.id}`]: stale.layout };
    expect(
      resolveWorkbenchChat(directory, { ...current, workspaceId: other.id }, layouts, {}),
    ).toEqual({
      ...current,
      workspaceId: other.id,
      target: { kind: "draft", draftId: "new" },
    });
  });

  it("does not pick a hidden agent or guess among unused checkouts on a different host", () => {
    const hidden = { ...agent, background: true };
    const empty = { ...directory, agents: new Map([[hidden.id, hidden]]) };
    expect(resolveWorkbenchChat(empty, { ...current, serverId: "elsewhere" }, {}, {})).toBeNull();
    expect(
      resolveWorkbenchChat(
        { ...empty, workspaces: new Map([[checkout.id, checkout]]) },
        null,
        {},
        {},
      ),
    ).toEqual({
      ...current,
      target: { kind: "draft", draftId: "new" },
    });
    expect(resolveWorkbenchChat(directory, null, {}, {})).toEqual({
      ...current,
      target: { kind: "agent", agentId: agent.id },
    });
  });
});

describe("workspace navigation", () => {
  it("reveals even a current workspace without agents", () => {
    const { deps, revealed } = createFakeDeps();
    navigateToWorkspace({ serverId: "server", workspaceId: "workspace" }, deps);
    expect(revealed).toEqual([null]);
  });

  it("returns to the sidebar without revealing workspace content first", () => {
    const surfaces: (string | undefined)[] = [];
    const { deps, navigations } = createFakeDeps({
      revealWorkspace: (_workspaceKey, surface) => surfaces.push(surface),
    });
    navigateToWorkspace({ serverId: "server", workspaceId: "workspace", surface: "sidebar" }, deps);
    expect(surfaces).toEqual(["sidebar"]);
    expect(navigations).toEqual(["/h/server/workspace/workspace"]);
  });

  it("reveals an explicit target after opening instead of forcing center", () => {
    const workspace = { id: "workspace" } as WorkspaceDescriptor;
    const { deps, revealed } = createFakeDeps({
      getSessionWorkspaces: () => new Map([[workspace.id, workspace]]),
    });
    navigateToWorkspace(
      { serverId: "server", workspaceId: "workspace", target: { kind: "agent", agentId: "root" } },
      deps,
    );
    expect(revealed).toEqual(["root"]);
  });

  it("reports when no last workspace is known", () => {
    const { deps } = createLastSelectionDeps(null);

    expect(navigateToLastWorkspace(deps)).toBe(false);
  });

  it("navigates to a workspace route and remembers the selection", () => {
    const { deps, navigations, remembered } = createFakeDeps();

    navigateToWorkspace({ serverId: "server-1", workspaceId: "workspace-a" }, deps);

    expect(navigations).toEqual(["/h/server-1/workspace/workspace-a"]);
    expect(remembered).toEqual([{ serverId: "server-1", workspaceId: "workspace-a" }]);
  });

  it("reveals the workspace without choosing a different tab", () => {
    const workspace = {
      id: "workspace-a",
      workspaceDirectory: "/repo/workspace-a",
    } as WorkspaceDescriptor;
    const { deps, openedTabs } = createFakeDeps({
      getSessionWorkspaces: () => new Map([[workspace.id, workspace]]),
    });

    navigateToWorkspace({ serverId: "server-1", workspaceId: "workspace-a" }, deps);

    expect(openedTabs).toEqual([]);
  });

  it("opens an explicitly requested tab", () => {
    const workspace = {
      id: "workspace-a",
      workspaceDirectory: "/repo/workspace-a",
    } as WorkspaceDescriptor;
    const { deps, openedTabs } = createFakeDeps({
      getSessionWorkspaces: () => new Map([[workspace.id, workspace]]),
    });

    navigateToWorkspace(
      {
        serverId: "server-1",
        workspaceId: "workspace-a",
        target: { kind: "draft", draftId: "draft-1" },
      },
      deps,
    );

    expect(openedTabs).toEqual([
      {
        workspaceKey: "server-1:workspace-a",
        target: { kind: "draft", draftId: "draft-1" },
        pin: false,
      },
    ]);
  });

  it("carries a request for a tab through a deferred open", () => {
    const { deps, deferredTabs } = createFakeDeps({ getSessionWorkspaces: () => new Map() });

    navigateToWorkspace(
      {
        serverId: "server-1",
        workspaceId: "workspace-a",
        target: { kind: "agent", agentId: "agent-1" },
        asTab: true,
      },
      deps,
    );

    expect(deferredTabs[0]).toMatchObject({ asTab: true });
  });

  it("defers an agent tab until a missing workspace is recovered", () => {
    const { deps, navigations, openedTabs, deferredTabs } = createFakeDeps({
      getSessionWorkspaces: () => new Map(),
    });

    navigateToWorkspace(
      {
        serverId: "server-1",
        workspaceId: "workspace-a",
        target: { kind: "agent", agentId: "agent-1" },
      },
      deps,
    );

    expect(openedTabs).toEqual([]);
    expect(navigations).toEqual(["/h/server-1/workspace/workspace-a"]);
    expect(deferredTabs).toHaveLength(1);
  });

  it("defers an agent tab until persisted workspace layout has hydrated", () => {
    const workspace = {
      id: "workspace-a",
      workspaceDirectory: "/repo/workspace-a",
    } as WorkspaceDescriptor;
    const { deps, navigations, openedTabs, deferredTabs } = createFakeDeps({
      getSessionWorkspaces: () => new Map([[workspace.id, workspace]]),
      isWorkspaceLayoutHydrated: () => false,
    });

    navigateToWorkspace(
      {
        serverId: "server-1",
        workspaceId: "workspace-a",
        target: { kind: "agent", agentId: "agent-1" },
        pin: true,
      },
      deps,
    );

    expect(openedTabs).toEqual([]);
    expect(navigations).toEqual(["/h/server-1/workspace/workspace-a"]);
    expect(deferredTabs).toHaveLength(1);
  });

  it("reads the active workspace from the current route", () => {
    const selection = parseActiveWorkspaceSelection({
      pathname: "/h/server-1/workspace/workspace-a",
      params: {},
    });

    expect(selection).toEqual({ serverId: "server-1", workspaceId: "workspace-a" });
  });

  it("falls back to workspace route params during cold route mount", () => {
    const selection = parseActiveWorkspaceSelection({
      pathname: "/",
      params: {
        serverId: "server-1",
        workspaceId: "b64_L3RtcC9wYXNlby1taXNzaW5nLXdvcmtzcGFjZQ",
      },
    });

    expect(selection).toEqual({
      serverId: "server-1",
      workspaceId: "/tmp/paseo-missing-workspace",
    });
  });

  // Desktop cold-starts at "/" (packages/desktop/src/main.ts) and restores the
  // remembered workspace, so a workspace is mounted while the pathname carries
  // no workspace at all. Anything that identifies the active workspace from the
  // pathname alone silently gets nothing there — and reports that workspace's
  // panes as closed.
  it("resolves a workspace the pathname alone cannot identify", () => {
    const params = { serverId: "server-1", workspaceId: "workspace-a" };

    expect(parseHostWorkspaceRouteFromPathname("/")).toBeNull();
    expect(parseActiveWorkspaceSelection({ pathname: "/", params })).toEqual({
      serverId: "server-1",
      workspaceId: "workspace-a",
    });
  });

  it("ignores stale workspace route params while an app-wide route is active", () => {
    const selection = parseActiveWorkspaceSelection({
      pathname: "/settings/general",
      params: {
        serverId: "server-1",
        workspaceId: "workspace-a",
      },
    });

    expect(selection).toBeNull();
  });

  it("navigates to the last workspace once a route observation has been remembered", () => {
    const { deps, navigations } = createLastSelectionDeps(null);

    const observed = parseActiveWorkspaceSelection({
      pathname: "/h/server-1/workspace/workspace-a",
      params: {},
    });
    expect(observed).not.toBeNull();
    if (observed) {
      deps.rememberLastWorkspace(observed);
    }

    expect(navigateToLastWorkspace(deps)).toBe(true);
    expect(navigations).toEqual(["/h/server-1/workspace/workspace-a"]);
  });
});
