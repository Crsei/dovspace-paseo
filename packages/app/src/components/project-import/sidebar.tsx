import { useCallback, useMemo } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useShallow } from "zustand/shallow";
import { useSessionStore, type Agent } from "@/stores/session-store";
import { usePanelStore } from "@/stores/panel-store";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { useTranslation } from "react-i18next";
import { Link2, LockKeyhole, Radio } from "lucide-react-native";
import { DensityIcon } from "@/components/ui/density-icon";
import { PressHighlight } from "@/components/ui/press-highlight";
import { getSessionTitle } from "@/components/import-session-sheet-view-model";
import type { SidebarProjectEntry } from "@/hooks/use-sidebar-workspaces-list";
import { useProjectPicker, useProjectWatches, type Watch } from "./store";
import {
  isBusy,
  projectDirectories,
  sourceKey,
  providerLabel,
  type Source,
  type SessionRow,
} from "./model";
import { useProjectSessions } from "./discovery";

export function ProjectSessionWatches({ project }: { project: SidebarProjectEntry }) {
  const watches = useProjectWatches((state) => state.watches);
  const scopes = useMemo(() => projectDirectories(project), [project]);
  return (
    <>
      {[...new Set(project.hosts.map((host) => host.serverId))].map((serverId) => (
        <LinkedSessions key={serverId} serverId={serverId} project={project} />
      ))}
      {watches.map((rule) => {
        const scope = scopes.find(
          (item) =>
            item.serverId === rule.serverId &&
            item.projectId === rule.projectId &&
            item.cwd === rule.cwd,
        );
        return scope ? (
          <WatchedSource
            key={sourceKey(rule)}
            viewKey={project.viewKey}
            watch={rule}
            directory={scope}
          />
        ) : null;
      })}
    </>
  );
}

// Index each immutable host directory once, even with many projects expanded.
const byWorkspace = new WeakMap<Map<string, Agent>, Map<string, Agent[]>>();
function linkedAgents(agents: Map<string, Agent>) {
  const cached = byWorkspace.get(agents);
  if (cached) return cached;
  const links = new Map<string, Agent[]>();
  for (const agent of agents.values()) {
    if (
      !agent.workspaceId ||
      agent.provider !== "codex" ||
      agent.archivedAt ||
      agent.background ||
      agent.persistence?.metadata?.codexProjectLink !== true
    )
      continue;
    const rows = links.get(agent.workspaceId) ?? [];
    rows.push(agent);
    links.set(agent.workspaceId, rows);
  }
  byWorkspace.set(agents, links);
  return links;
}

function LinkedSessions({ project, serverId }: { project: SidebarProjectEntry; serverId: string }) {
  const rows = useSessionStore(
    useShallow((state) => {
      const agents = state.sessions[serverId]?.agents;
      if (!agents) return [];
      const links = linkedAgents(agents);
      return project.workspaces.flatMap((workspace) =>
        workspace.serverId === serverId ? (links.get(workspace.workspaceId) ?? []) : [],
      );
    }),
  );
  if (!rows.length) return null;
  return (
    <View style={styles.group} testID="project-linked-codex">
      {rows.map((agent) => (
        <LinkedRow key={agent.id} agent={agent} />
      ))}
    </View>
  );
}

function LinkedRow({ agent }: { agent: Agent }) {
  const closeSidebar = usePanelStore((state) => state.showMobileAgent);
  const { id, serverId } = agent;
  const open = useCallback(() => {
    closeSidebar();
    navigateToAgent({ serverId, agentId: id, asTab: true });
  }, [closeSidebar, serverId, id]);
  return (
    <PressHighlight
      testID={`project-linked-${agent.persistence?.sessionId}`}
      accessibilityRole="button"
      onPress={open}
      style={styles.row}
      highlightStyle={styles.highlight}
    >
      <DensityIcon icon={Link2} size="xs" color="foregroundMuted" />
      <Text numberOfLines={1} style={styles.title}>
        {agent.title || agent.persistence?.sessionId}
      </Text>
      <Text style={styles.caption}>Codex</Text>
    </PressHighlight>
  );
}

function WatchedSource({
  viewKey,
  watch,
  directory,
}: {
  viewKey: string;
  watch: Watch;
  directory: Omit<Source, "provider">;
}) {
  const { t } = useTranslation();
  const { result, connected, supported } = useProjectSessions(watch, "", true);
  const open = useProjectPicker((state) => state.open);
  const source = useMemo(
    () => ({ ...directory, provider: watch.provider }),
    [directory, watch.provider],
  );
  const show = useCallback(
    (handle?: string) => open({ viewKey, source, handle }),
    [viewKey, source, open],
  );
  const showAll = useCallback(() => show(), [show]);
  const unavailable = !connected || !supported || result.isError;
  const rows = unavailable
    ? []
    : (result.data ?? []).filter((row) => watch.mode === "all" || isBusy(row));
  const total = result.isPending ? "…" : rows.length;
  const label = providerLabel(watch.provider, rows[0]?.providerLabel);
  return (
    <View testID={`project-watch-${watch.provider}`} style={styles.group}>
      <PressHighlight
        accessibilityRole="button"
        onPress={showAll}
        style={styles.heading}
        highlightStyle={styles.highlight}
      >
        <DensityIcon icon={LockKeyhole} size="xs" color="foregroundMuted" />
        <Text style={styles.caption} numberOfLines={1}>
          {label} · {t("importSession.project.readOnly")}
        </Text>
        <Text style={styles.caption}>
          {unavailable ? t("importSession.project.paused") : total}
        </Text>
      </PressHighlight>
      {rows.slice(0, 4).map((row) => (
        <WatchRow key={row.providerHandleId} row={row} show={show} />
      ))}
      {rows.length > 4 ? (
        <PressHighlight
          accessibilityRole="button"
          onPress={showAll}
          style={styles.heading}
          highlightStyle={styles.highlight}
        >
          <Text style={styles.caption}>
            {t("importSession.project.viewAll", { total: rows.length })}
          </Text>
        </PressHighlight>
      ) : null}
    </View>
  );
}

function WatchRow({ row, show }: { row: SessionRow; show: (id: string) => void }) {
  const onPress = useCallback(() => show(row.providerHandleId), [row, show]);
  const { t } = useTranslation();
  return (
    <PressHighlight
      accessibilityRole="button"
      onPress={onPress}
      style={styles.row}
      highlightStyle={styles.highlight}
    >
      <DensityIcon
        icon={isBusy(row) ? Radio : LockKeyhole}
        size="xs"
        color={isBusy(row) ? "statusDotRunning" : "foregroundMuted"}
      />
      <Text numberOfLines={1} style={styles.title}>
        {getSessionTitle(row)}
      </Text>
      {isBusy(row) ? (
        <Text style={styles.caption}>
          {t(
            row.details?.state === "running"
              ? "importSession.project.running"
              : "importSession.project.unfinished",
          )}
        </Text>
      ) : null}
    </PressHighlight>
  );
}
const styles = StyleSheet.create((theme) => ({
  group: {
    marginLeft: theme.spacing[3],
    marginVertical: theme.spacing[1],
    borderLeftWidth: 1,
    borderLeftColor: theme.colors.border,
    paddingLeft: theme.spacing[1],
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    paddingHorizontal: theme.spacing[2],
    paddingVertical: theme.spacing[1.5],
    borderRadius: theme.borderRadius.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    padding: theme.spacing[2],
    borderRadius: theme.borderRadius.md,
  },
  highlight: { backgroundColor: theme.colors.surface2 },
  caption: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm, flexShrink: 1 },
  title: { flex: 1, color: theme.colors.foreground, fontSize: theme.fontSize.sm },
}));
