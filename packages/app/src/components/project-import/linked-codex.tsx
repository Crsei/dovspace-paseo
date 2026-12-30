import { useCallback } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LockKeyhole } from "lucide-react-native";
import { StyleSheet } from "react-native-unistyles";
import { useHostRuntimeClient, useHostRuntimeIsConnected } from "@/runtime/host-runtime";
import { useHostFeature } from "@/runtime/host-features";
import { useAppVisible } from "@/hooks/use-app-visible";
import { useFetchQuery } from "@/data/query";
import { useIsCompactFormFactor } from "@/constants/layout";
import { DensityIcon } from "@/components/ui/density-icon";
import { Button } from "@/components/ui/button";
import { isWriterConflict } from "./model";

// One shared observation per visible thread. The daemon sends timeline
// replacements through the normal agent subscription when a revision changes.
export function useCodexLink(serverId: string, agentId: string, enabled: boolean) {
  const client = useHostRuntimeClient(serverId);
  const connected = useHostRuntimeIsConnected(serverId);
  const visible = useAppVisible();
  const supported = useHostFeature(serverId, "codexProjectLinks");
  const cache = useQueryClient();
  const key = ["codex-project-link", serverId, agentId];
  const active = enabled && connected && !!client && supported && visible;
  const status = useFetchQuery({
    dataShape: "value",
    queryKey: key,
    enabled: active,
    queryFn: () => client!.syncCodexLink(agentId),
    refetchInterval: (query) => (query.state.data === "interactive" ? 10000 : 1500),
    refetchOnMount: "always",
    retry: false,
    gcTime: 0,
    staleTimeMs: 0,
  });
  const claim = useMutation({
    mutationKey: key,
    retry: false,
    mutationFn: async () => {
      if (!active || !client) throw new Error("Host disconnected");
      await cache.cancelQueries({ queryKey: key });
      return client.syncCodexLink(agentId, "continue");
    },
    onSuccess: async (state) => {
      await cache.cancelQueries({ queryKey: key });
      cache.setQueryData(key, state);
    },
    onError: () => cache.invalidateQueries({ queryKey: key }),
  });
  const { mutate } = claim;
  const resume = useCallback(() => mutate(), [mutate]);
  const state = connected && supported && !status.isError ? status.data : undefined;
  return {
    state,
    resume,
    supported,
    connected,
    active,
    pending: claim.isPending,
    failed: status.isError,
    error: claim.error,
  };
}

export function LinkedCodexBar({
  link,
  allowContinue,
}: {
  link: ReturnType<typeof useCodexLink>;
  allowContinue: boolean;
}) {
  const { t } = useTranslation();
  const compact = useIsCompactFormFactor();
  const { state } = link;
  const available = state === "idle" || state === "unknown";
  let hint = t("common.loading");
  if (!link.connected) hint = t("importSession.status.connectHost");
  else if (!link.supported) hint = t("importSession.status.updateHost");
  else if (link.failed) hint = t("importSession.project.syncFailed");
  else if (link.pending) hint = t("common.loading");
  else if (state === "occupied") hint = t("importSession.project.writerHint");
  else if (state === "running" || state === "unfinished")
    hint = t(`importSession.project.${state}`);
  else if (state === "unknown") hint = t("importSession.project.unknownHint");
  else if (state === "idle") hint = t("importSession.project.released");
  return (
    <View style={[styles.bar, !compact && styles.wide]} testID="codex-link-reader">
      <View style={[styles.line, !compact && styles.fill]}>
        <DensityIcon icon={LockKeyhole} size="sm" color="foregroundMuted" />
        <Text style={styles.label}>{t("importSession.project.readOnly")}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      {available && link.error && !link.pending ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {isWriterConflict(link.error.message)
            ? t("importSession.project.writerHint")
            : link.error.message}
        </Text>
      ) : null}
      {available && allowContinue ? (
        <Button
          size="sm"
          variant="default"
          testID="codex-link-continue"
          disabled={!link.active || link.pending}
          onPress={link.resume}
        >
          {t("importSession.project.continueOriginal")}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  bar: {
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[3],
    gap: theme.spacing[2],
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    backgroundColor: theme.colors.surface1,
  },
  wide: { flexDirection: "row", alignItems: "center" },
  fill: { flex: 1 },
  line: { flexDirection: "row", gap: theme.spacing[2], alignItems: "center" },
  label: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
  },
  hint: {
    flex: 1,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    lineHeight: theme.lineHeight.body,
  },
  error: { color: theme.colors.statusDanger, fontSize: theme.fontSize.sm },
}));
