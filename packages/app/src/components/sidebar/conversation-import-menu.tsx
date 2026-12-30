import { router } from "expo-router";
import { Archive, History, Import } from "lucide-react-native";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Text } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { TOOLBAR_CONTROL_HEIGHT } from "@/components/ui/control-geometry";
import { DensityIcon } from "@/components/ui/density-icon";
import {
  MenuItem,
  MenuRoot,
  MenuSurface,
  MenuTrigger,
  type MenuTriggerState,
} from "@/components/ui/menu";
import { useHostChooser } from "@/hosts/host-chooser";
import { pluginScreensHostKey, rememberPluginContributionHost } from "@/plugins/contribution-host";
import { useInstalledPlugins } from "@/plugins/registry";
import { BOTS_INSTALLATIONS, buildPluginSurfaceRoute } from "@/plugins/routes";
import { getPluginSurfaceContributionServerIds } from "@/plugins/surface-contribution";
import { useHostRuntimeConnectionStatuses, useHosts } from "@/runtime/host-runtime";
import { usePanelStore } from "@/stores/panel-store";

const HISTORY_SCREEN = { kind: "surface", id: "import-history" } as const;
const RESTORE_ICON = <DensityIcon icon={History} size="sm" color="foregroundMuted" />;
const HISTORY_ICON = <DensityIcon icon={Archive} size="sm" color="foregroundMuted" />;

export function useBotsHistoryDestination() {
  const installations = useInstalledPlugins();
  // A directory install can use a different ID from the plugin manifest. Navigate
  // with the actual installation on the chosen host, and only if it offers history.
  const destinations = useMemo(() => {
    const targets = new Map<string, string>();
    for (const id of BOTS_INSTALLATIONS) {
      for (const serverId of getPluginSurfaceContributionServerIds(
        installations,
        id,
        HISTORY_SCREEN,
      )) {
        if (!targets.has(serverId)) targets.set(serverId, id);
      }
    }
    return targets;
  }, [installations]);
  const closeSidebar = usePanelStore((state) => state.showMobileAgent);
  const open = useCallback(
    (serverId: string) => {
      const pluginId = destinations.get(serverId);
      if (!pluginId) return;
      rememberPluginContributionHost(pluginScreensHostKey(pluginId), serverId);
      closeSidebar();
      router.push(buildPluginSurfaceRoute(serverId, pluginId, HISTORY_SCREEN));
    },
    [closeSidebar, destinations],
  );
  return { destinations, open };
}

function ImportDestinations({ onRestore }: { onRestore?: () => void }) {
  const { t } = useTranslation();
  const chooseHost = useHostChooser();
  const hosts = useHosts();
  const { destinations, open } = useBotsHistoryDestination();
  const hostIds = useMemo(() => [...destinations.keys()], [destinations]);
  const statuses = useHostRuntimeConnectionStatuses(hostIds);
  const available = hosts.some((host) => statuses.get(host.serverId) === "online");
  const openHistory = useCallback(() => {
    chooseHost({
      title: t("importSession.destination.chooseBotsHost"),
      filter: (host) => statuses.get(host.serverId) === "online",
      onChooseHost: open,
    });
  }, [chooseHost, open, statuses, t]);

  return (
    <>
      <MenuItem
        testID="sidebar-import-resume"
        leading={RESTORE_ICON}
        description={t("importSession.destination.restoreHint")}
        onSelect={onRestore}
      >
        {t("importSession.destination.restore")}
      </MenuItem>
      <MenuItem
        testID="sidebar-import-bots"
        leading={HISTORY_ICON}
        disabled={!available}
        description={
          !available
            ? t("importSession.destination.unavailable")
            : t("importSession.destination.botsHint")
        }
        onSelect={openHistory}
      >
        {t("importSession.destination.bots")}
      </MenuItem>
    </>
  );
}

function triggerStyle({ hovered, pressed, open }: MenuTriggerState) {
  return [styles.trigger, (hovered || pressed || open) && styles.highlight];
}

export function ConversationImportMenu({ onRestore }: { onRestore?: () => void }) {
  const { t } = useTranslation();
  const label = t("importSession.destination.title");
  return (
    <MenuRoot>
      <MenuTrigger
        testID="sidebar-import-conversations"
        accessibilityRole="button"
        accessibilityLabel={label}
        style={triggerStyle}
      >
        <DensityIcon icon={Import} size="xs" color="foreground" />
        <Text style={styles.label}>{label}</Text>
      </MenuTrigger>
      <MenuSurface align="start" width={312} testID="sidebar-import-destinations">
        <ImportDestinations onRestore={onRestore} />
      </MenuSurface>
    </MenuRoot>
  );
}

const styles = StyleSheet.create((theme) => ({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    minHeight: TOOLBAR_CONTROL_HEIGHT,
    paddingHorizontal: theme.spacing[2],
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface1,
    borderWidth: theme.borderWidth[1],
    borderColor: theme.colors.border,
  },
  highlight: { backgroundColor: theme.colors.surface2 },
  label: {
    color: theme.colors.foreground,
    fontWeight: theme.fontWeight.medium,
    fontSize: theme.fontSize.sm,
  },
}));
