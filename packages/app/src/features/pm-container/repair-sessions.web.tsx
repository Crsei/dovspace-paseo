import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, View, ScrollView } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Button } from "@/components/ui/button";
import { useSessionStore } from "@/stores/session-store";
import { useHostRuntimeIsConnected } from "@/runtime/host-runtime";
import { useDirectoryDemand } from "@/hooks/use-directory-demand";
import { useWorkbenchPages } from "./page-store";
import { openVisibleExecution } from "./execution-source";
import { repairRows, repairTarget } from "./repair-history";
import { readPmSession } from "./session";
import { readableMembership } from "./execution-progress";

interface Props {
  serverId: string;
  path: string;
  actorId: string;
  zh: boolean;
}
export function RepairSessions(props: Props) {
  const target = useMemo(() => repairTarget(props.path), [props.path]);
  return target ? <History {...props} target={target} /> : null;
}

function History({
  serverId,
  target,
  actorId,
  zh,
}: Props & { target: NonNullable<ReturnType<typeof repairTarget>> }) {
  const online = useHostRuntimeIsConnected(serverId);
  useDirectoryDemand(serverId);
  const agents = useSessionStore((s) => s.sessions[serverId]?.agents);
  const items = useMemo(
    () => (online && agents ? repairRows(target, agents.values()) : []),
    [target, online, agents],
  );
  const [expanded, setExpanded] = useState(false);
  const [failed, setFailed] = useState(false);
  const toggle = useCallback(() => setExpanded((v) => !v), []);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    return () => controller.abort();
  }, [serverId, actorId, target, online]);
  const open = (item: (typeof items)[number]) => async () => {
    const lifetime = active.current;
    if (!lifetime || lifetime.signal.aborted) return;
    setFailed(false);
    try {
      const live = await readPmSession(
        AbortSignal.any([lifetime.signal, AbortSignal.timeout(10000)]),
      );
      const page = useWorkbenchPages.getState();
      const current = useSessionStore.getState().sessions[serverId]?.agents;
      if (lifetime.signal.aborted) return;
      if (
        !current ||
        live.actorId !== actorId ||
        page.actorId !== actorId ||
        !readableMembership(target, live.workspaces) ||
        !readableMembership(target, page.memberships) ||
        !repairRows(target, current.values()).some(
          (r) => r.id === item.id && r.group === item.group,
        )
      ) {
        setFailed(true);
        return;
      }
      openVisibleExecution(serverId, item.id, true);
    } catch {
      if (!lifetime.signal.aborted) setFailed(true);
    }
  };
  if (!items.length) return null;
  return (
    <View style={styles.panel}>
      <Button size="sm" variant="outline" testID="pm-repair-history" onPress={toggle}>
        {zh ? "本任务的返工会话" : "Repair sessions for this task"} · {items.length}
      </Button>
      {expanded && (
        <ScrollView style={styles.list}>
          <Text style={styles.note}>
            {zh
              ? "按工作卡和修订回查。进入原会话后可追问，不会自动发送。"
              : "Grouped by card and revision. Open a session to ask without sending automatically."}
          </Text>
          {items.map((item) => {
            let role = zh ? "实施" : "Build";
            if (item.repair) role = zh ? "返工" : "Repair";
            if (item.role === "verify") role = zh ? "核查" : "Check";
            return (
              <Button key={item.id} size="sm" variant="ghost" onPress={open(item)}>
                {item.card.slice(0, 6)} · {item.revision.slice(0, 6)} · {role} ·{" "}
                {new Date(item.at).toLocaleTimeString()}
              </Button>
            );
          })}
          {failed && (
            <Text style={styles.note}>
              {zh ? "无法核实原会话或项目权限。" : "Cannot verify session or access."}
            </Text>
          )}
        </ScrollView>
      )}
    </View>
  );
}
const styles = StyleSheet.create((theme) => ({
  panel: { paddingHorizontal: theme.spacing[4], gap: theme.spacing[1] },
  list: { maxHeight: 140 },
  note: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm },
}));
