import { selectWorkspaceDirectory } from "@/stores/session-store-hooks/selectors";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { revealWorkspaceTab } from "@/workspace-tabs/navigation";
import { openWorkspaceFileFromExplorer } from "@/screens/workspace/workspace-file-open-command";
import { isFocusedExecution } from "./host-navigation";
import { executionFile } from "./execution-file";
import { CryptoDigestAlgorithm, digestStringAsync } from "expo-crypto";
import { z } from "zod";
import { isWeb } from "@/constants/platform";
import { getHostRuntimeStore } from "@/runtime/host-runtime";
import { useSessionStore } from "@/stores/session-store";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import {
  chatProgress,
  connectorTargets,
  liveExecution,
  readableMembership,
  visibleExecution,
} from "./execution-progress";
import { useWorkbenchPages } from "./page-store";
import { pmGet, type PmMembership } from "./session";

// The PM connector's public session key is the SHA-256 of this exact ordered pair.
export async function connectorId(hostId: string, agentId: string) {
  return `paseo:${await digestStringAsync(CryptoDigestAlgorithm.SHA256, JSON.stringify([hostId, agentId]))}`;
}
const boardShape = z.object({
  viewerId: z.string().optional(),
  unavailable: z.array(z.string()),
  sessions: z.array(
    z.object({
      id: z.string(),
      source: z.string(),
      canRead: z.boolean(),
      agentId: z.string(),
      projectId: z.string(),
      taskId: z.string().nullable(),
    }),
  ),
});
const fileShape = z.object({
  id: z.string(),
  stale: z.boolean().optional(),
  entity: z.object({ entity: z.literal("work_item"), project: z.string(), title: z.string() }),
});
export async function readConnectorLink(
  serverId: string,
  agentId: string,
  actorId: string,
  memberships: readonly PmMembership[],
  lifetime: AbortSignal,
) {
  if (!isWeb) return null;
  const current = () => {
    const state = useWorkbenchPages.getState();
    return !lifetime.aborted && state.actorId === actorId && state.memberships === memberships;
  };
  const id = await connectorId(serverId, agentId);
  if (!current()) return null;
  const signal = AbortSignal.any([lifetime, AbortSignal.timeout(12000)]);
  for (const { workspaceId, projectId } of connectorTargets(memberships)) {
    const params = new URLSearchParams({ workspaceId });
    if (projectId !== null) params.set("projectId", projectId);
    const response = await fetch(`/pm-api/agent/api/collaboration/task-sessions?${params}`, {
      mode: "same-origin",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!response.ok || !current()) return null;
    const board = boardShape.parse(await response.json());
    if (!current() || (board.viewerId !== undefined && board.viewerId !== actorId)) return null;
    if (board.unavailable.includes("paseo")) continue;
    const row = board.sessions.find(
      (s) => s.source === "paseo" && s.id === id && s.agentId === agentId && s.canRead,
    );
    if (!row?.taskId) continue;
    if (projectId !== null && row.projectId !== projectId) return null;
    const task = { workspaceId, projectId: row.projectId, taskId: row.taskId };
    if (!readableMembership(task, memberships)) return null;
    const file = fileShape.parse(
      await pmGet(
        `/workspaces/${workspaceId}/core/files/${encodeURIComponent(row.taskId)}`,
        signal,
      ),
    );
    if (file.stale || file.id !== row.taskId || file.entity.project !== row.projectId || !current())
      return null;
    return {
      task,
      title: file.entity.title,
      taskUrl: `${window.location.origin}/pm/${workspaceId}/projects/${task.projectId}/entities/${task.taskId}`,
    };
  }
  return null;
}

export function openVisibleExecution(serverId: string, agentId: string, asTab = false) {
  const session = useSessionStore.getState().sessions[serverId];
  const agent = session?.agents.get(agentId) ?? session?.agentDetails.get(agentId);
  if (agent && visibleExecution(agent))
    navigateToAgent({ serverId, agentId, pin: true, ...(asTab ? { asTab: true } : {}) });
}

/** Re-subscribe only when a host directory changes. Token deltas belong to the active conversation. */
export function watchHostDirectories(
  ids: readonly string[],
  schedule: (membershipChanged: boolean) => void,
) {
  return useSessionStore.subscribe((next, previous) => {
    let changed = false;
    for (const id of ids) {
      const a = next.sessions[id],
        b = previous.sessions[id];
      if (a?.agents === b?.agents && a?.hasHydratedAgents === b?.hasHydratedAgents) continue;
      if (
        a?.hasHydratedAgents !== b?.hasHydratedAgents ||
        a?.agents.size !== b?.agents.size ||
        (a && b && Array.from(a.agents.keys()).some((key) => !b.agents.has(key)))
      ) {
        schedule(true);
        return;
      }
      changed = true;
    }
    if (changed) schedule(false);
  });
}

interface Subscription {
  hostId: string;
  agentId: string;
  signal: AbortSignal;
  publish: (value: ReturnType<typeof liveExecution> | null) => void;
}

/** Only the mounted composer/panel reads its own timeline. Do not watch every agent's transcript. */
export function watchAgentExecution() {
  if (!isWeb) return;
  const runtime = getHostRuntimeStore();
  const listeners = new Set<() => void>();
  function watch(event: Event) {
    const request = (event as CustomEvent<Subscription>).detail;
    if (!request || request.signal?.aborted || typeof request.publish !== "function") return;
    const { hostId, agentId, signal, publish } = request;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      timer = undefined;
      const session = useSessionStore.getState().sessions[hostId];
      const agent = session?.agents.get(agentId) ?? session?.agentDetails.get(agentId);
      if (!agent || !visibleExecution(agent)) return publish(null);
      const online = runtime.getSnapshot(hostId)?.connectionStatus === "online";
      const progress = chatProgress(agent, session?.agentStreamTail.get(agentId) ?? []);
      publish(liveExecution(hostId, agent, online, progress));
    };
    const schedule = () => {
      timer ??= setTimeout(update, 200);
    };
    const unsub = useSessionStore.subscribe((next, prev) => {
      const a = next.sessions[hostId],
        b = prev.sessions[hostId];
      if (
        a?.agents.get(agentId) !== b?.agents.get(agentId) ||
        a?.agentDetails.get(agentId) !== b?.agentDetails.get(agentId) ||
        a?.agentStreamTail.get(agentId) !== b?.agentStreamTail.get(agentId)
      )
        schedule();
    });
    const stop = runtime.subscribe(hostId, () => {
      // A disconnect invalidates the visible plan immediately. Only coalesce
      // normal stream traffic, never the transition to an offline host.
      clearTimeout(timer);
      if (!signal.aborted) update();
    });
    const dispose = () => {
      clearTimeout(timer);
      stop();
      unsub();
      listeners.delete(dispose);
      signal.removeEventListener("abort", dispose);
    };
    listeners.add(dispose);
    signal.addEventListener("abort", dispose, { once: true });
    update();
  }
  function open(event: Event) {
    const { hostId, agentId } = (event as CustomEvent<{ hostId: string; agentId: string }>).detail;
    openVisibleExecution(hostId, agentId);
  }
  function preview(event: Event) {
    const detail = (
      event as CustomEvent<{ hostId: string; agentId: string; workspaceId: string; path: string }>
    ).detail;
    if (!detail || typeof detail.path !== "string") return;
    const { hostId, agentId, workspaceId, path } = detail;
    if (
      !isFocusedExecution(hostId, agentId) ||
      runtime.getSnapshot(hostId)?.connectionStatus !== "online"
    )
      return;
    const state = useSessionStore.getState();
    const session = state.sessions[hostId];
    const agent = session?.agents.get(agentId) ?? session?.agentDetails.get(agentId);
    if (!agent || !visibleExecution(agent) || agent.workspaceId !== workspaceId) return;
    const root = selectWorkspaceDirectory(state, hostId, workspaceId);
    if (!root) return;
    const filePath = executionFile(
      path,
      root,
      chatProgress(agent, session?.agentStreamTail.get(agentId) ?? []).files,
    );
    if (!filePath) return;
    openWorkspaceFileFromExplorer({
      filePath,
      persistenceKey: buildWorkspaceTabPersistenceKey({ serverId: hostId, workspaceId }),
      openWorkspaceTabInFocusedPane: (workspaceKey, target, placement) =>
        useWorkspaceLayoutStore
          .getState()
          .openTab({ workspaceKey, target, intent: "reveal", placement }),
      revealWorkspaceTab,
    });
    event.preventDefault();
  }
  window.addEventListener("workbench:preview-execution-file", preview);
  window.addEventListener("workbench:watch-execution", watch);
  window.addEventListener("workbench:open-execution", open);
  window.dispatchEvent(new Event("paseo:execution-source:ready"));
  return () => {
    window.removeEventListener("workbench:preview-execution-file", preview);
    window.removeEventListener("workbench:watch-execution", watch);
    window.removeEventListener("workbench:open-execution", open);
    for (const dispose of listeners) dispose();
  };
}
