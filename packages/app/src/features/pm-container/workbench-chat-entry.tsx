import { router } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { useEffect } from "react";
import { useDirectoryDemand } from "@/hooks/use-directory-demand";
import { StartupSplashScreen } from "@/screens/startup-splash-screen";
import {
  getIsLastWorkspaceSelectionHydrated,
  getLastWorkspaceSelection,
  navigateToWorkspace,
  useIsLastWorkspaceSelectionHydrated,
} from "@/stores/navigation-active-workspace-store";
import { useSessionStore } from "@/stores/session-store";
import {
  useWorkspaceLayoutStore,
  useWorkspaceLayoutStoreHydrated,
} from "@/stores/workspace-layout-store";
import { buildNewWorkspaceRoute } from "@/utils/host-routes";
import { resolveWorkbenchChat } from "./workbench-chat";

// The PM screen sits above the host stack. Navigate from there while it's still
// focused, so Paseo can pop to the mounted deck instead of pushing a second host.
export function openWorkbenchChat(serverId: string): boolean {
  const session = useSessionStore.getState().sessions[serverId];
  if (
    !session?.hasHydratedWorkspaces ||
    !session.hasHydratedAgents ||
    !getIsLastWorkspaceSelectionHydrated() ||
    !useWorkspaceLayoutStore.persist.hasHydrated()
  )
    return false;
  const layout = useWorkspaceLayoutStore.getState();
  const chat = resolveWorkbenchChat(
    session,
    getLastWorkspaceSelection(),
    layout.layoutByWorkspace,
    layout.paneTabFocusHistoryByWorkspace,
  );
  if (!chat) return false;
  navigateToWorkspace(chat);
  return true;
}

export function WorkbenchChatEntry({ serverId }: { serverId: string }) {
  const focused = useIsFocused();
  useDirectoryDemand(focused ? serverId : null);
  const selectionReady = useIsLastWorkspaceSelectionHydrated();
  const layoutReady = useWorkspaceLayoutStoreHydrated();
  const directoryReady = useSessionStore((state) => {
    const session = state.sessions[serverId];
    return session?.hasHydratedWorkspaces && session.hasHydratedAgents;
  });
  useEffect(() => {
    if (!focused || !selectionReady || !layoutReady || !directoryReady) return;
    if (!openWorkbenchChat(serverId)) router.replace(buildNewWorkspaceRoute({ serverId }));
  }, [directoryReady, focused, layoutReady, selectionReady, serverId]);
  return <StartupSplashScreen />;
}
