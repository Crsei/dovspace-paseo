import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import type { Agent, SessionState } from "@/stores/session-store";
import {
  collectAllTabs,
  findPaneById,
  type WorkspaceLayout,
} from "@/stores/workspace-layout-actions";
import type { PaneTabFocusHistory } from "@/stores/workspace-tab-focus-policy";
import { isWorkspaceRootAgent } from "@/subagents/policies";
import type { WorkspaceTab, WorkspaceTabTarget } from "@/workspace-tabs/model";

type Directory = Pick<SessionState, "serverId" | "agents" | "agentDetails" | "workspaces">;
type Chat = Extract<WorkspaceTabTarget, { kind: "agent" | "draft" }>;

// A PM workspace is not a checkout. Never choose a local path based on PM IDs or names.
export function resolveWorkbenchChat(
  session: Directory,
  remembered: ActiveWorkspaceSelection | null,
  layouts: Readonly<Record<string, WorkspaceLayout>>,
  history: Readonly<Record<string, PaneTabFocusHistory>>,
): (ActiveWorkspaceSelection & { target: Chat }) | null {
  const { serverId, workspaces, agents } = session;
  const available = (id: string) => {
    const workspace = workspaces.get(id);
    return workspace && !workspace.background && !workspace.archivingAt;
  };
  const preferred =
    remembered?.serverId === serverId && available(remembered.workspaceId)
      ? remembered.workspaceId
      : null;
  function existingChat(id: string) {
    const key = `${serverId}:${id}`;
    const layout = layouts[key];
    return layout && findChat(layout, history[key], id, agents);
  }
  // A half-written draft or the selected conversation takes priority over a
  // newer response arriving on a different tab.
  if (preferred) {
    const target = existingChat(preferred);
    if (target) return { serverId, workspaceId: preferred, target };
  }

  const latest = latestChat(session, preferred ? (id) => id === preferred : available);
  let workspaceId = preferred ?? latest?.workspaceId;
  if (!workspaceId) {
    for (const id of workspaces.keys()) {
      if (!available(id)) continue;
      if (workspaceId) return null; // Multiple unused checkouts: let the user choose.
      workspaceId = id;
    }
  }
  if (!workspaceId) return null;
  const open = preferred ? undefined : existingChat(workspaceId);
  return {
    serverId,
    workspaceId,
    target:
      open ?? (latest ? { kind: "agent", agentId: latest.id } : { kind: "draft", draftId: "new" }),
  };
}

function latestChat(
  { agents, agentDetails }: Directory,
  include: (id: string) => boolean | undefined,
) {
  let latest: Agent | undefined;
  for (const agent of agents.values()) {
    if (!agent.workspaceId || !include(agent.workspaceId) || agent.archivedAt || agent.background)
      continue;
    if (latest && latest.lastActivityAt >= agent.lastActivityAt) continue;
    const parent = agent.parentAgentId
      ? (agents.get(agent.parentAgentId) ?? agentDetails.get(agent.parentAgentId))
      : undefined;
    if (isWorkspaceRootAgent(agent, parent)) latest = agent;
  }
  return latest;
}

function findChat(
  layout: WorkspaceLayout,
  history: PaneTabFocusHistory | undefined,
  workspaceId: string,
  agents: Directory["agents"],
): Chat | undefined {
  const pane = findPaneById(layout.root, layout.focusedPaneId);
  const tabs = collectAllTabs(layout.root);
  function chat(tab: WorkspaceTab | undefined) {
    const target = tab?.target;
    if (target?.kind === "draft") return target;
    if (target?.kind !== "agent") return;
    const agent = agents.get(target.agentId);
    if (agent?.workspaceId === workspaceId && !agent.archivedAt && !agent.background) return target;
  }
  if (pane) {
    const active = chat(tabs.find((tab) => tab.tabId === pane.focusedTabId));
    if (active) return active;
    const recentIds = history?.[pane.id];
    if (recentIds?.length) {
      const byId = new Map(tabs.map((tab) => [tab.tabId, tab]));
      for (const id of recentIds) {
        const recent = chat(byId.get(id));
        if (recent) return recent;
      }
    }
  }
  for (const tab of tabs) {
    const candidate = chat(tab);
    if (candidate) return candidate;
  }
}
