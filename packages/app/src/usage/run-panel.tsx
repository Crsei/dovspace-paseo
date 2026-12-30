import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useShallow } from "zustand/shallow";
import { AppearanceText as Text } from "@/appearance/text";
import { Button } from "@/components/ui/button";
import { PressHighlight } from "@/components/ui/press-highlight";
import { useAppVisible } from "@/hooks/use-app-visible";
import { useAllDirectoryDemand } from "@/hooks/use-directory-demand";
import { useHosts, useHostRuntimeConnectionStatuses } from "@/runtime/host-runtime";
import { useSessionStore } from "@/stores/session-store";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import {
  agentSource,
  executionState,
  visibleExecution,
} from "@/features/pm-container/execution-progress";
import { lanes, runOverview, runTitle, modelSummary, type RunSample } from "./run-overview";

export function UsageChoice<T extends string | number>({
  value,
  selected,
  choose,
  label,
  testID,
}: {
  value: T;
  selected: T;
  choose: (value: T) => void;
  label: string;
  testID?: string;
}) {
  const press = useCallback(() => choose(value), [choose, value]);
  const active = value === selected;
  const state = useMemo(() => ({ selected: active }), [active]);
  return (
    <Button
      size="sm"
      testID={testID}
      variant={active ? "secondary" : "ghost"}
      accessibilityState={state}
      onPress={press}
    >
      {label}
    </Button>
  );
}
function latestTool(agent: RunSample["agent"], serverId: string) {
  const turn = agent.turn;
  if (turn.phase !== "open" || !turn.turnId) return undefined;
  const action = useSessionStore
    .getState()
    .sessions[serverId]?.agentStreamTail.get(agent.id)
    ?.findLast((item) => item.turnId === turn.turnId && item.kind === "tool_call");
  return action?.kind === "tool_call" && action.payload.source === "agent"
    ? action.payload.data.name
    : undefined;
}

export function RunPanel({ models, close }: { models: boolean; close: () => void }) {
  const { t } = useTranslation();
  const hosts = useHosts();
  const ids = useMemo(() => hosts.map((h) => h.serverId), [hosts]);
  const visible = useAppVisible();
  const statuses = useHostRuntimeConnectionStatuses(ids);
  useAllDirectoryDemand({ serverIds: ids, enabled: visible });
  const maps = useSessionStore(useShallow((state) => ids.map((id) => state.sessions[id]?.agents)));
  const [limit, setLimit] = useState(5);
  const [size, setSize] = useState(12);
  const [clock, tick] = useState(() => ({ now: Date.now(), awake: 0 }));
  useEffect(() => {
    if (!visible) return;
    const refresh = () =>
      tick((old) => {
        const now = Date.now();
        return { now, awake: now < old.now || now - old.now > 90000 ? now : old.awake };
      });
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [visible]);
  const { groups, gaps: unavailable } = useMemo(() => {
    const rows: RunSample[] = [];
    const gaps: string[] = [];
    hosts.forEach(({ serverId, label }, i) => {
      const session = useSessionStore.getState().sessions[serverId];
      const host = label || serverId;
      if (statuses.get(serverId) !== "online" || !session?.hasHydratedAgents || !maps[i]) {
        gaps.push(host);
        return;
      }
      for (const agent of maps[i].values()) {
        if (!visibleExecution(agent)) continue;
        const workspace = agent.workspaceId ? session.workspaces.get(agent.workspaceId) : null;
        const tool = latestTool(agent, serverId);
        rows.push({
          agent,
          serverId,
          host,
          workspace:
            workspace?.projectCustomName || workspace?.projectDisplayName || workspace?.name || "",
          tool,
        });
      }
    });
    return { groups: runOverview(rows, clock.now, clock.awake, limit), gaps };
  }, [hosts, maps, statuses, clock, limit]);
  const stats = modelSummary(groups);
  const showMore = useCallback(() => setSize((n) => n + 24), []);
  const open = (sample: RunSample) => () => {
    const { serverId, agent } = sample;
    const current = useSessionStore.getState().sessions[serverId]?.agents.get(agent.id);
    if (!current || !visibleExecution(current) || statuses.get(serverId) !== "online") return;
    close();
    navigateToAgent({ serverId, agentId: agent.id, pin: true });
  };
  return (
    <View style={styles.panel} testID="run-overview">
      <Text style={styles.info}>
        {t(models ? "providerUsage.modelScope" : "providerUsage.runScope")}
      </Text>
      {unavailable.length > 0 && (
        <Text style={styles.warn}>
          {t("providerUsage.missingHosts")} · {unavailable.join(", ")}
        </Text>
      )}
      {!models && (
        <View style={styles.line}>
          <Text style={styles.info}>{t("providerUsage.quietRuns")}</Text>
          {[5, 15, 0].map((n) => (
            <UsageChoice
              key={n}
              value={n}
              selected={limit}
              choose={setLimit}
              label={n ? n + " min" : "—"}
            />
          ))}
        </View>
      )}
      {!stats.length && <Text style={styles.info}>{t("providerUsage.noSessions")}</Text>}
      {models
        ? stats.map((g) => (
            <View style={styles.row} key={JSON.stringify([g.provider, g.model])}>
              <Text style={styles.title}>
                {g.provider} · {g.model || "—"}　× {g.count}
              </Text>
              <Text style={styles.info}>
                {t("providerUsage.modelStats", {
                  finished: g.finished,
                  failed: g.failed,
                  tokens: g.known ? g.tokens.toLocaleString() : "—",
                  known: g.known,
                  span: g.median === null ? "—" : g.median + " s",
                })}
              </Text>
              {g.spans.length < 10 && (
                <Text style={styles.warn}>
                  {t("providerUsage.smallSample")} · {g.spans.length}/10
                </Text>
              )}
            </View>
          ))
        : lanes.map(
            (lane) =>
              groups[lane].length > 0 && (
                <View key={lane}>
                  <Text style={styles.title}>
                    {t(`providerUsage.${lane}` as const)} · {groups[lane].length}
                  </Text>
                  {groups[lane].slice(0, size).map((sample) => {
                    const { agent: a, host, workspace, tool } = sample;
                    const state = executionState(a, true);
                    let flag = tool;
                    if (state === "failed") flag = t("providerUsage.runError");
                    if (state === "input" || state === "approval")
                      flag = t("providerUsage.needsInput");
                    return (
                      <PressHighlight
                        accessibilityRole="button"
                        key={JSON.stringify([sample.serverId, a.id])}
                        onPress={open(sample)}
                        style={styles.row}
                      >
                        <Text style={styles.name} numberOfLines={2}>
                          {runTitle(a)}
                        </Text>
                        <Text style={styles.info} numberOfLines={2}>
                          {[
                            host,
                            workspace,
                            agentSource(a),
                            a.model || a.provider,
                            flag,
                            Math.max(
                              0,
                              Math.floor((clock.now - a.lastActivityAt.getTime()) / 60000),
                            ) + " min",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </PressHighlight>
                    );
                  })}
                </View>
              ),
          )}
      {!models && lanes.some((l) => groups[l].length > size) && (
        <Button variant="ghost" onPress={showMore}>
          {t("providerUsage.moreSessions")}
        </Button>
      )}
    </View>
  );
}
const styles = StyleSheet.create((theme) => ({
  panel: { gap: theme.spacing[3], paddingVertical: theme.spacing[2] },
  line: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: theme.spacing[1] },
  row: {
    paddingVertical: theme.spacing[2],
    gap: theme.spacing[1],
    borderBottomWidth: 1,
    borderColor: theme.colors.borderAccent,
    minHeight: 44,
  },
  title: { fontSize: theme.fontSize.base, fontWeight: "600", color: theme.colors.foreground },
  name: { fontSize: theme.fontSize.sm, color: theme.colors.foreground },
  info: { fontSize: theme.fontSize.sm, color: theme.colors.foregroundMuted },
  warn: { fontSize: theme.fontSize.sm, color: theme.colors.statusWarning },
}));
