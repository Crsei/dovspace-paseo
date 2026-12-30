import { useSyncExternalStore } from "react";
import { useIsFocused } from "expo-router/react-navigation";
import { getFocusedAgent, subscribeFocusedAgent } from "@/plugins/focused-agent";
import { createPluginNavigation } from "@/plugins/navigation";
import { useSessionStore } from "@/stores/session-store";
import { useShallow } from "zustand/shallow";
import { useKeyboardActionHandler } from "@/hooks/use-keyboard-action-handler";
import { useShortcutKeys } from "@/hooks/use-shortcut-keys";
import { pageAttention } from "./page-attention";
import { handlesPageShortcut, type WorkbenchPage } from "./page-tabs";
import { useWorkbenchPages } from "./page-store";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { canAskFromPage, type PageChat } from "./page-chat";

export function openPageChat({ serverId, workspaceId, agentId, source }: PageChat) {
  const state = useWorkbenchPages.getState();
  if (!state.actorId || !canAskFromPage(source.path, state.memberships)) return;
  state.browse(false);
  navigateToWorkspace({ serverId, workspaceId, target: { kind: "agent", agentId } });
}

export function usePageAttention(serverId: string) {
  return useSessionStore(
    useShallow((state) => pageAttention(state.sessions[serverId]?.agents.values())),
  );
}

export function useFocusedExecution(serverId: string) {
  const focused = useSyncExternalStore(subscribeFocusedAgent, getFocusedAgent, getFocusedAgent);
  const visible = useIsFocused();
  const agentId = visible && focused?.serverId === serverId ? focused.agentId : null;
  const cwd = useSessionStore((state) => {
    if (!agentId) return;
    const session = state.sessions[serverId];
    return (session?.agents.get(agentId) ?? session?.agentDetails.get(agentId))?.cwd;
  });
  return { agentId, cwd };
}

export function openLinkedTask(serverId: string, agentId: string, pluginId: string) {
  const session = useSessionStore.getState().sessions[serverId];
  const workspaceId = (session?.agents.get(agentId) ?? session?.agentDetails.get(agentId))
    ?.workspaceId;
  if (workspaceId) {
    createPluginNavigation({ serverId, workspaceId }).openWorkspacePanel(
      pluginId,
      "linked-task",
      "explorer",
    );
  }
}

export const usePageKeys = useShortcutKeys;

export function usePageShortcuts(
  enabled: boolean,
  workspace: boolean,
  activate: (page: WorkbenchPage) => void,
  closePage: (id: string) => void,
  reopenPage: () => void,
) {
  useKeyboardActionHandler({
    handlerId: "workbench-pages",
    actions: [
      "workspace.tab.close-current",
      "workspace.tab.navigate-index",
      "workspace.tab.navigate-relative",
      "workbench.page.reopen",
      "workbench.page.close",
    ],
    enabled,
    priority: 110,
    handle(action) {
      if (!handlesPageShortcut(action.id, workspace)) return false;
      const { pages, activeId, closed } = useWorkbenchPages.getState();
      if (action.id === "workbench.page.reopen") {
        if (!closed.length) return false;
        reopenPage();
        return true;
      }
      if (pages.length < 2 || !activeId) return false;
      const current = pages.findIndex((page) => page.id === activeId);
      if (current < 0) return false;
      if (action.id === "workspace.tab.close-current" || action.id === "workbench.page.close") {
        closePage(activeId);
        return true;
      }
      let target: WorkbenchPage | undefined;
      if (action.id === "workspace.tab.navigate-index") target = pages[action.index - 1];
      else if (action.id === "workspace.tab.navigate-relative") {
        target = pages[(current + action.delta + pages.length) % pages.length];
      }
      if (!target) return false;
      if (target.id !== activeId) activate(target);
      return true;
    },
  });
}

// Re-check focus at click time. A retained plugin panel can outlive its tab.
export function isFocusedExecution(serverId: string, agentId: string) {
  const focused = getFocusedAgent();
  return focused?.serverId === serverId && focused.agentId === agentId;
}
