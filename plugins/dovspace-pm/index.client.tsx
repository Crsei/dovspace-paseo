import { useCallback, useMemo } from "react";
import { Platform } from "react-native";
import { openExternalUrl, useSettings } from "@getpaseo/plugin/client";
import type { PluginClientContext, PluginScreenProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { pmConnection } from "./shared/contracts.js";
import { messages } from "./client/messages.js";
import { PmOverview } from "./client/overview.js";
import { PmSettings } from "./client/settings.js";
import { PmWorkspaceBadge } from "./client/workspace-badge.js";
import { sidebarTarget } from "./client/sidebar-target.js";

function OpenPmItem({ client }: { client: PluginClientContext }) {
  const settings = useSettings(pmConnection);
  const hasHostRoute = typeof client.openRoute === "function";
  const target = useMemo(
    () => sidebarTarget(Platform.OS, hasHostRoute, settings),
    [hasHostRoute, settings],
  );
  const openPm = useCallback(() => {
    if (!target) return;
    if (target.kind === "route") client.openRoute(target.path);
    else if (target.kind === "settings") client.openSettings("connection");
    else void openExternalUrl(target.url).catch(() => client.openSettings("connection"));
  }, [client, target]);
  return target ? <SidebarRow icon="FolderKanban" onPress={openPm} /> : null;
}

export default function contribute(client: PluginClientContext) {
  const OverviewScreen = (props: PluginScreenProps) => <PmOverview {...props} client={client} />;
  const OpenPmSidebarItem = () => <OpenPmItem client={client} />;

  const cleanups = [
    client.addScreen({
      id: "overview",
      title: messages.message("title"),
      Component: OverviewScreen,
    }),
    client.addSettingsScreen({
      id: "connection",
      title: messages.message("title"),
      icon: "Settings",
      Component: PmSettings,
    }),
    client.addSidebarHeaderItem({
      id: "open-pm-header",
      title: messages.message("title"),
      Component: OpenPmSidebarItem,
    }),
    client.addWorkspaceRowBadgeItem({
      id: "pm-badge",
      title: messages.message("title"),
      icon: "FolderKanban",
      Component: PmWorkspaceBadge,
    }),
    client.addCommandCenterItem({
      id: "pm-status",
      title: messages.message("statusCommand"),
      icon: "FolderKanban",
      context: "global",
      onSelect({ openScreen, workspaceId }) {
        openScreen({
          screenId: "overview",
          params: workspaceId ? { paseoWorkspaceId: workspaceId } : undefined,
        });
      },
    }),
    client.addCommandCenterItem({
      id: "pm-settings",
      title: messages.message("settingsCommand"),
      icon: "Settings",
      context: "global",
      onSelect({ openSettings }) {
        openSettings("connection");
      },
    }),
  ];

  return () => {
    for (let index = cleanups.length - 1; index >= 0; index -= 1) cleanups[index]!();
  };
}
