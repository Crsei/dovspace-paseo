import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, View } from "react-native";
import { RotateCw } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import {
  AdaptiveModalSheet,
  SheetHeaderIconButton,
  SheetHeaderSubtitle,
  type SheetHeader,
} from "@/components/adaptive-modal-sheet";
import { getSessionTitle } from "@/components/import-session-sheet-view-model";
import { ImportSessionList } from "@/components/import-session-list";
import { Button } from "@/components/ui/button";
import { SegmentedControl, type SegmentedControlOption } from "@/components/ui/segmented-control";
import { useNavigateToImportedAgent } from "@/hooks/use-import-session";
import { useHostFeature } from "@/runtime/host-features";
import { useProvidersSnapshot } from "@/hooks/use-providers-snapshot";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useProjectWatches, type WatchMode } from "./store";
import {
  selectionKey,
  isWriterConflict,
  restoreBatch,
  providerLabel,
  reviewedRows,
  selectRows,
  sourceKey,
  type Directory,
  type ImportResult,
  type SessionRow,
  type Source,
} from "./model";
import { projectQueryKey, SESSION_LIMIT, useProjectSessions } from "./discovery";
import { SessionItem } from "./session-row";
import { styles } from "./styles";

const SNAPS = ["80%", "94%"];
const keyOf = (row: SessionRow) => row.providerHandleId;

function AutomaticImport({ source, mode }: { source: Source; mode: WatchMode }) {
  const { t } = useTranslation();
  const update = useProjectWatches((state) => state.update);
  const change = useCallback((next: WatchMode) => update(source, next), [source, update]);
  const options = useMemo<SegmentedControlOption<WatchMode>[]>(
    () => [
      { value: "off", label: t("importSession.project.off"), testID: "project-auto-off" },
      {
        value: "active",
        label: t("importSession.project.activeOnly"),
        testID: "project-auto-active",
      },
      { value: "all", label: t("importSession.project.all"), testID: "project-auto-all" },
    ],
    [t],
  );
  return (
    <View style={styles.section}>
      <Text style={styles.label}>{t("importSession.project.auto")}</Text>
      <SegmentedControl options={options} value={mode} onValueChange={change} fill size="sm" />
      <Text style={styles.muted}>{t("importSession.project.autoHint")}</Text>
    </View>
  );
}

interface SessionPickerProps {
  directory: Directory;
  provider: string;
  subtitle: string;
  close: () => void;
  back: () => void;
  initialHandle?: string;
}

export function SessionPicker({
  directory,
  provider,
  subtitle,
  close,
  back,
  initialHandle,
}: SessionPickerProps) {
  const { t } = useTranslation();
  const source = useMemo(() => ({ ...directory, provider }), [directory, provider]);
  const { entries } = useProvidersSnapshot(directory.serverId, { cwd: directory.cwd });
  const label = providerLabel(provider, entries?.find((item) => item.provider === provider)?.label);
  const key = sourceKey(source);
  const mode = useProjectWatches(
    (state) => state.watches.find((watch) => sourceKey(watch) === key)?.mode ?? "off",
  );
  const [input, changeInput] = useState("");
  const query = useDebouncedValue(input.trim(), 250);
  const [expanded, setExpanded] = useState(initialHandle);
  const [selection, setSelection] = useState(() => new Map<string, string>());
  const linking = provider === "codex";
  const supportsLinks = useHostFeature(directory.serverId, "codexProjectLinks");
  const [review, setReview] = useState<SessionRow[] | null>(null);
  const [results, setResults] = useState<ImportResult[] | null>(null);
  const [completed, setCompleted] = useState<number | null>(null);
  const operation = useRef<AbortController | null>(null);
  const cache = useQueryClient();
  const navigate = useNavigateToImportedAgent(directory.serverId);
  const busy = completed !== null;
  const browsing = !results && !review;
  const {
    result,
    client,
    supported: hasPicker,
    connected,
  } = useProjectSessions(source, query, true, !browsing);
  const supported = hasPicker && (!linking || supportsLinks);
  const rows = useMemo(() => {
    if (
      !connected ||
      !supported ||
      result.isError ||
      result.isPlaceholderData ||
      query !== input.trim()
    )
      return [];
    const data = result.data ?? [];
    if (!initialHandle || query) return data;
    return [...data].sort(
      (a, b) =>
        Number(b.providerHandleId === initialHandle) - Number(a.providerHandleId === initialHandle),
    );
  }, [
    result.data,
    result.isError,
    result.isPlaceholderData,
    connected,
    supported,
    input,
    query,
    initialHandle,
  ]);
  const selectable = useMemo(() => selectRows(rows), [rows]);
  const selected = useMemo(() => reviewedRows(rows, selection), [rows, selection]);
  const all = selected.length > 0 && selected.length === selectable.size;
  const toggleAll = useCallback(
    () => setSelection(all ? new Map() : selectable),
    [selectable, all],
  );
  const toggle = useCallback(
    (row: SessionRow) =>
      setSelection((current) => {
        const next = new Map(current);
        if (next.get(row.providerHandleId) === selectionKey(row)) next.delete(row.providerHandleId);
        else next.set(row.providerHandleId, selectionKey(row));
        return next;
      }),
    [],
  );
  const preview = useCallback(
    (id: string) => setExpanded((current) => (current === id ? undefined : id)),
    [],
  );
  const search = useCallback((value: string) => {
    changeInput(value);
    setSelection(new Map());
    setExpanded(undefined);
  }, []);
  const { refetch } = result;
  const refresh = useCallback(() => {
    void refetch();
  }, [refetch]);
  const goBack = useCallback(() => {
    if (review || results) {
      setReview(null);
      setResults(null);
      search("");
    } else back();
  }, [review, results, back, search]);
  useEffect(() => () => operation.current?.abort(), []);
  const dismiss = useCallback(() => {
    operation.current?.abort();
    close();
  }, [close]);
  const openAgent = useCallback(
    (agent: { id: string; cwd: string }) => {
      close();
      void navigate({ ...agent, provider });
    },
    [close, navigate, provider],
  );
  const confirm = useCallback(async () => {
    const batch = review ?? selected;
    if (!client || !supported || !connected || !batch.length || operation.current) return;
    if (!review) {
      setReview(batch);
      if (!linking) return;
    }
    const controller = new AbortController();
    operation.current = controller;
    setCompleted(0);
    const report = await restoreBatch(
      batch,
      (row) =>
        client.importAgent({
          providerId: provider,
          linkCodex: linking,
          providerHandleId: row.providerHandleId,
          cwd: row.cwd,
          workspaceId: directory.workspaceId,
          projectImport: {
            projectId: directory.projectId,
            lastActivityAt: row.lastActivityAt,
            ...(!linking ? { confirmedStopped: true } : {}),
          },
        }),
      setCompleted,
      controller.signal,
    );
    void cache.invalidateQueries({ queryKey: projectQueryKey(source) });
    void cache.invalidateQueries({
      queryKey: ["recent-provider-sessions", directory.serverId],
      refetchType: "none",
    });
    if (controller.signal.aborted) return;
    operation.current = null;
    setCompleted(null);
    setResults(report);
    setReview(null);
    if (report.length === 1 && report[0]?.agent) openAgent(report[0].agent);
  }, [
    client,
    supported,
    connected,
    review,
    selected,
    linking,
    provider,
    directory,
    cache,
    source,
    openAgent,
  ]);
  const reviewTitle = review && !linking ? t("importSession.project.confirmTitle") : label;
  const header = useMemo<SheetHeader>(
    () => ({
      title: results ? t("importSession.project.report") : reviewTitle,
      subtitle: <SheetHeaderSubtitle text={subtitle} />,
      ...(!busy ? { back: { onPress: goBack, label: t("common.back") } } : {}),
      ...(browsing
        ? {
            search: {
              onChange: search,
              placeholder:
                provider === "codex"
                  ? t("importSession.searchPlaceholder")
                  : t("sessions.searchPlaceholder"),
              testID: "project-import-search",
            },
            actions: (
              <SheetHeaderIconButton
                icon={RotateCw}
                label={t("importSession.actions.refresh")}
                onPress={refresh}
                busy={result.isFetching}
                testID="project-import-refresh"
              />
            ),
          }
        : {}),
    }),
    [
      results,
      reviewTitle,
      subtitle,
      busy,
      goBack,
      browsing,
      search,
      refresh,
      result.isFetching,
      provider,
      t,
    ],
  );
  const renderRow = useCallback(
    (row: SessionRow) => (
      <SessionItem
        key={row.providerHandleId}
        row={row}
        selected={selection.get(row.providerHandleId) === selectionKey(row)}
        expanded={expanded === row.providerHandleId}
        toggle={toggle}
        preview={preview}
      />
    ),
    [selection, expanded, toggle, preview],
  );
  const status = usePickerStatus(
    connected,
    supported,
    result.error,
    !rows.length,
    result.isFetching || query !== input.trim(),
  );

  const controls = useMemo(
    () => (
      <View>
        <AutomaticImport source={source} mode={mode} />
        {linking ? <Text style={styles.muted}>{t("importSession.project.linkHint")}</Text> : null}
        {status ? <Text style={styles.muted}>{status}</Text> : null}
        {rows.length >= SESSION_LIMIT ? (
          <Text style={styles.muted}>
            {t("importSession.project.limit", { total: SESSION_LIMIT })}
          </Text>
        ) : null}
        {rows.length ? (
          <View style={styles.toolbar}>
            <Text style={styles.muted}>
              {t("importSession.project.total", { total: rows.length })}
            </Text>
            <Button
              size="sm"
              variant="ghost"
              onPress={toggleAll}
              disabled={!selectable.size}
              testID="project-import-all"
            >
              {all ? t("importSession.project.clear") : t("common.actions.selectAll")}
            </Button>
          </View>
        ) : null}
      </View>
    ),
    [all, mode, linking, rows.length, selectable.size, source, status, t, toggleAll],
  );
  const footer = useMemo(() => {
    if (browsing)
      return (
        <View style={styles.footer}>
          <View style={styles.toolbar}>
            <Text style={styles.muted}>
              {t("importSession.project.selected", { total: selected.length })}
            </Text>
            <Button
              variant="default"
              disabled={!selected.length}
              testID="project-import-review"
              onPress={confirm}
            >
              {t(linking ? "importSession.project.link" : "importSession.project.restore")}
            </Button>
          </View>
        </View>
      );
    if (review) {
      const confirmLabel = t("importSession.project.confirm", { total: review.length });
      return (
        <View style={styles.footer}>
          <Button
            variant="default"
            disabled={!connected || !supported || busy}
            onPress={confirm}
            testID="project-import-confirm"
          >
            {busy
              ? t("importSession.project.progress", { done: completed, total: review.length })
              : confirmLabel}
          </Button>
        </View>
      );
    }
    return undefined;
  }, [
    browsing,
    selected.length,
    t,
    linking,
    review,
    connected,
    supported,
    busy,
    confirm,
    completed,
  ]);
  const virtual = browsing && ImportSessionList !== null && rows.length > 8;
  function body() {
    if (results)
      return (
        <View style={styles.group}>
          <Text style={styles.muted}>
            {t(linking ? "importSession.project.linkSummary" : "importSession.project.summary", {
              done: results.filter((item) => item.agent).length,
              total: results.length,
            })}
          </Text>
          {results.map((item) => (
            <ResultRow key={item.row.providerHandleId} result={item} open={openAgent} />
          ))}
        </View>
      );
    if (review)
      return (
        <View style={styles.group}>
          <Text style={styles.copy}>
            {t(linking ? "importSession.project.linkHint" : "importSession.project.warning")}
          </Text>
          {!connected ? (
            <Text style={styles.danger}>{t("importSession.status.connectHost")}</Text>
          ) : null}
          {review.map((row) => (
            <View key={row.providerHandleId} style={styles.result}>
              <Text style={styles.title}>{getSessionTitle(row)}</Text>
              <Text style={styles.small}>
                {row.providerLabel} · {row.cwd}
              </Text>
            </View>
          ))}
        </View>
      );
    if (virtual && ImportSessionList)
      return (
        <View style={styles.list}>
          <ImportSessionList
            data={rows}
            keyExtractor={keyOf}
            renderItem={renderRow}
            header={controls}
            footer={null}
          />
        </View>
      );
    return (
      <>
        {controls}
        {rows.map(renderRow)}
      </>
    );
  }
  return (
    <AdaptiveModalSheet
      visible
      onClose={dismiss}
      header={header}
      footer={footer}
      desktopMaxWidth={620}
      desktopHeight={virtual ? "85%" : undefined}
      snapPoints={SNAPS}
      scrollable={!virtual}
      testID="project-import-sessions"
    >
      {body()}
    </AdaptiveModalSheet>
  );
}

function ResultRow({
  result,
  open,
}: {
  result: ImportResult;
  open: (agent: { id: string; cwd: string }) => void;
}) {
  const { t } = useTranslation();
  const conflict = isWriterConflict(result.error);
  const handleOpen = useCallback(() => {
    if (result.agent) open(result.agent);
  }, [result, open]);
  return (
    <View style={styles.result}>
      <Text style={styles.title}>{getSessionTitle(result.row)}</Text>
      {result.agent ? (
        <Button size="sm" onPress={handleOpen}>
          {t("importSession.project.open")}
        </Button>
      ) : (
        <Text style={styles.danger} accessibilityRole="alert">
          {conflict ? t("importSession.project.writerHint") : result.error}
        </Text>
      )}
    </View>
  );
}

function usePickerStatus(
  connected: boolean,
  supported: boolean,
  error: Error | null,
  empty: boolean,
  loading: boolean,
) {
  const { t } = useTranslation();
  if (!connected) return t("importSession.status.connectHost");
  if (!supported) return t("importSession.status.updateHost");
  if (error) return error.message;
  if (!empty) return null;
  return loading ? t("common.loading") : t("importSession.empty.noMatches");
}
