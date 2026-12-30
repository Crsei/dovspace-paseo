import { useFocusedExecution, openLinkedTask } from "./host-navigation";
import { useFetchQuery } from "@/data/query";
import * as Clipboard from "expo-clipboard";
import {
  BookOpen,
  ChevronDown,
  Copy,
  FileCheck2,
  FolderGit2,
  PanelsTopLeft,
  Presentation,
} from "lucide-react-native";
import { useCallback, useEffect, type ReactNode } from "react";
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
import { useHostRuntimeIsConnected } from "@/runtime/host-runtime";
import { useInstalledPlugin } from "@/plugins/registry";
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
  const { agentId, cwd } = useFocusedExecution(serverId);
  if (!agentId || !cwd) return children;
  return <ExecutionMenu serverId={serverId} agentId={agentId} cwd={cwd} project={project} />;
}

const projectIcon = <DensityIcon icon={FolderGit2} size="sm" color="foregroundMuted" />;
const taskIcon = <DensityIcon icon={FileCheck2} size="sm" color="foregroundMuted" />;
const displayIcon = <DensityIcon icon={Presentation} size="sm" color="foregroundMuted" />;
const libraryIcon = <DensityIcon icon={PanelsTopLeft} size="sm" color="foregroundMuted" />;
const storyIcon = <DensityIcon icon={BookOpen} size="sm" color="foregroundMuted" />;
const copyIcon = <DensityIcon icon={Copy} size="sm" color="foregroundMuted" />;

function useLinkedTask(serverId: string, agentId: string) {
  const plugin = useInstalledPlugin(serverId, "dovspace-workbench");
  const connected = useHostRuntimeIsConnected(serverId);
  const actor = useWorkbenchPages((state) => state.actorId);
  const memberships = useWorkbenchPages((state) => state.memberships);
  const enabled =
    isWeb &&
    connected &&
    !!plugin &&
    !!actor &&
    memberships.some((m) => m.capabilities.includes("domain.read"));
  const binding = useFetchQuery({
    dataShape: "value",
    staleTimeMs: 0,
    queryKey: [
      "workbench-agent-link",
      serverId,
      agentId,
      actor,
      connected,
      memberships.map((m) => [m.id, m.version, m.projectIds, m.capabilities]),
    ],
    enabled,
    queryFn: async ({ signal }) => {
      if (!isWeb || !plugin || !actor) return null;
      const result = await plugin.invoke("workbench.panel", { agentId });
      if (signal.aborted || useWorkbenchPages.getState().actorId !== actor) return null;
      const link =
        result ?? (await readConnectorLink(serverId, agentId, actor, memberships, signal));
      const current = useWorkbenchPages.getState();
      if (signal.aborted || current.actorId !== actor || current.memberships !== memberships)
        return null;
      return resolveAgentLink(link, current.memberships, window.location.origin, pmGatewayOrigin);
    },
    retry: false,
    gcTime: 0,
  });
  const { refetch } = binding;
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => void refetch();
    window.addEventListener("paseo:execution-links-changed", refresh);
    return () => window.removeEventListener("paseo:execution-links-changed", refresh);
  }, [enabled, refetch]);
  return {
    plugin,
    linked: enabled && !binding.isError && !binding.isFetching ? binding.data : null,
  };
}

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
  const { linked, plugin } = useLinkedTask(serverId, agentId);
  const openTaskPanel = useCallback(() => {
    if (plugin) openLinkedTask(serverId, agentId, plugin.id);
  }, [agentId, plugin, serverId]);
  const compact = useIsCompactFormFactor();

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
