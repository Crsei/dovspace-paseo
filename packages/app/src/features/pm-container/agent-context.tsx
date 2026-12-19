import { useFetchQuery } from "@/data/query";
import * as Clipboard from "expo-clipboard";
import { useIsFocused } from "expo-router/react-navigation";
import {
  BookOpen,
  ChevronDown,
  Copy,
  FileCheck2,
  FolderGit2,
  PanelsTopLeft,
  Presentation,
} from "lucide-react-native";
import { useCallback, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Text } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { DensityIcon } from "@/components/ui/density-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useIsCompactFormFactor } from "@/constants/layout";
import { isWeb } from "@/constants/platform";
import { useToast } from "@/contexts/toast-context";
import { getFocusedAgent, subscribeFocusedAgent } from "@/plugins/focused-agent";
import { createPluginNavigation } from "@/plugins/navigation";
import { useInstalledPlugin } from "@/plugins/registry";
import { useSessionStore } from "@/stores/session-store";
import { pmGatewayOrigin } from "./gateway";
import { openPmPage } from "./navigate";
import { useWorkbenchPages } from "./page-store";
import { resolveAgentLink } from "./task-context";
import { readConnectorLink } from "./execution-source";

export function AgentContext({
  serverId,
  project,
  children,
}: {
  serverId: string;
  project: string;
  children: ReactNode;
}) {
  const focused = useSyncExternalStore(subscribeFocusedAgent, getFocusedAgent, getFocusedAgent);
  const visible = useIsFocused();
  const agentId = visible && focused?.serverId === serverId ? focused.agentId : null;
  const cwd = useSessionStore((state) => {
    if (!agentId) return;
    const session = state.sessions[serverId];
    return (session?.agents.get(agentId) ?? session?.agentDetails.get(agentId))?.cwd;
  });
  if (!agentId || !cwd) return children;
  return <ExecutionMenu serverId={serverId} agentId={agentId} cwd={cwd} project={project} />;
}

const projectIcon = <DensityIcon icon={FolderGit2} size="sm" color="foregroundMuted" />;
const taskIcon = <DensityIcon icon={FileCheck2} size="sm" color="foregroundMuted" />;
const displayIcon = <DensityIcon icon={Presentation} size="sm" color="foregroundMuted" />;
const libraryIcon = <DensityIcon icon={PanelsTopLeft} size="sm" color="foregroundMuted" />;
const storyIcon = <DensityIcon icon={BookOpen} size="sm" color="foregroundMuted" />;
const copyIcon = <DensityIcon icon={Copy} size="sm" color="foregroundMuted" />;

function ExecutionMenu({
  serverId,
  agentId,
  cwd,
  project,
}: {
  serverId: string;
  agentId: string;
  cwd: string;
  project: string;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const plugin = useInstalledPlugin(serverId, "dovspace-workbench");
  const actor = useWorkbenchPages((state) => state.actorId);
  const memberships = useWorkbenchPages((state) => state.memberships);
  const binding = useFetchQuery({
    dataShape: "value",
    staleTimeMs: 0,
    queryKey: [
      "workbench-agent-link",
      serverId,
      agentId,
      actor,
      memberships.map((m) => [m.id, m.version]),
    ],
    enabled:
      isWeb &&
      !!plugin &&
      !!actor &&
      memberships.some((m) => m.capabilities.includes("domain.read")),
    queryFn: async () => {
      if (!isWeb || !plugin || !actor) return null;
      const result = await plugin.invoke("workbench.panel", { agentId });
      const link = result ?? (await readConnectorLink(serverId, agentId, actor, memberships));
      return resolveAgentLink(link, memberships, window.location.origin, pmGatewayOrigin);
    },
    retry: false,
    gcTime: 0,
  });
  const { refetch } = binding;
  useEffect(() => {
    if (!isWeb || !actor || !plugin) return;
    const refresh = () => void refetch();
    window.addEventListener("paseo:execution-links-changed", refresh);
    return () => window.removeEventListener("paseo:execution-links-changed", refresh);
  }, [actor, plugin, refetch]);
  const openTaskPanel = useCallback(() => {
    const session = useSessionStore.getState().sessions[serverId];
    const workspaceId = (session?.agents.get(agentId) ?? session?.agentDetails.get(agentId))
      ?.workspaceId;
    if (workspaceId && plugin) {
      createPluginNavigation({ serverId, workspaceId }).openWorkspacePanel(
        plugin.id,
        "linked-task",
        "explorer",
      );
    }
  }, [agentId, plugin, serverId]);
  const compact = useIsCompactFormFactor();
  const linked = actor && !binding.isError && binding.data;
  const fullLabel = linked ? `${linked.projectId} / ${linked.taskId}` : project;
  const label = compact && linked ? linked.taskId : fullLabel;
  const showProject = useCallback(() => {
    if (linked) openPmPage(linked.project);
  }, [linked]);
  const showTask = useCallback(() => {
    if (linked) openPmPage(linked.target);
  }, [linked]);
  const showDisplays = useCallback(() => {
    if (linked) openPmPage(linked.result);
  }, [linked]);
  const showLibrary = useCallback(() => {
    if (linked) openPmPage(linked.library);
  }, [linked]);
  const showStory = useCallback(() => {
    if (linked) openPmPage(linked.story);
  }, [linked]);
  const copy = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(cwd);
      toast.copied(t("workspace.header.toasts.workspacePathCopiedLabel"));
    } catch {
      toast.error(t("workspace.tabs.toasts.copyFailed"));
    }
  }, [cwd, t, toast]);
  return (
    <DropdownMenu compactMode="sheet">
      <DropdownMenuTrigger
        accessibilityRole="button"
        accessibilityLabel={[fullLabel, t("sidebar.view.executionFolder"), cwd].join(" · ")}
        style={styles.trigger}
        testID="workbench-agent-context"
      >
        {(!compact || !label) && (
          <DensityIcon
            icon={linked ? FileCheck2 : FolderGit2}
            size="sm"
            color={linked ? "accent" : "foregroundMuted"}
          />
        )}
        {!!label && (
          <Text style={compact && linked ? styles.taskCode : styles.label} numberOfLines={1}>
            {label}
          </Text>
        )}
        <DensityIcon icon={ChevronDown} size="sm" color="foregroundMuted" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="bottom" align="start" width={320}>
        {linked && (
          <>
            <DropdownMenuLabel>{`PM · ${linked.workspace}`}</DropdownMenuLabel>
            <DropdownMenuItem leading={projectIcon} onSelect={showProject}>
              {linked.projectId}
            </DropdownMenuItem>
            <DropdownMenuItem leading={taskIcon} onSelect={showTask}>
              {`${linked.taskId} · ${linked.title}`}
            </DropdownMenuItem>
            <DropdownMenuItem leading={displayIcon} onSelect={showDisplays}>
              {t("sidebar.view.taskDisplays")}
            </DropdownMenuItem>
            <DropdownMenuItem leading={storyIcon} onSelect={showStory}>
              {t("sidebar.view.productStory")}
            </DropdownMenuItem>
            <DropdownMenuItem leading={libraryIcon} onSelect={showLibrary}>
              {t("sidebar.view.resultLibrary")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {plugin?.workspacePanels.some((panel) => panel.id === "linked-task") && (
          <DropdownMenuItem
            leading={taskIcon}
            onSelect={openTaskPanel}
            testID="workbench-open-agent-task"
          >
            {t("shell.commandCenter.global.tasks")}
          </DropdownMenuItem>
        )}
        <DropdownMenuLabel>
          {[t("sidebar.view.executionFolder"), project].filter(Boolean).join(" · ")}
        </DropdownMenuLabel>
        <DropdownMenuLabel>
          <Text style={styles.path} selectable>
            {cwd}
          </Text>
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={copy} testID="workbench-copy-directory" trailing={copyIcon}>
          {t("workspace.hoverCard.copyPath")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const styles = StyleSheet.create((theme) => ({
  trigger: {
    flexDirection: "row",
    gap: theme.spacing[1],
    alignItems: "center",
    minWidth: 0,
    flexShrink: 1,
    borderRadius: theme.borderRadius.sm,
  },
  label: {
    minWidth: 0,
    flexShrink: 1,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
  taskCode: {
    minWidth: theme.spacing[16],
    flexShrink: 1,
    color: theme.colors.accent,
    fontSize: theme.fontSize.sm,
  },
  path: { color: theme.colors.foreground, fontSize: theme.fontSize.sm, flexShrink: 1 },
}));
