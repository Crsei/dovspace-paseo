import { useCallback, useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useBotsHistoryDestination } from "@/components/sidebar/conversation-import-menu";
import { Archive, ChevronRight, FolderGit2, RotateCw } from "lucide-react-native";
import type { ProviderSnapshotEntry } from "@getpaseo/protocol/agent-types";
import type { SidebarProjectEntry } from "@/hooks/use-sidebar-workspaces-list";
import { useProvidersSnapshot } from "@/hooks/use-providers-snapshot";
import { useHostFeature } from "@/runtime/host-features";
import { useHostRuntimeIsConnected, useHosts } from "@/runtime/host-runtime";
import { useProviderIcon } from "@/components/provider-icons";
import {
  AdaptiveModalSheet,
  SheetHeaderIconButton,
  SheetHeaderSubtitle,
  type SheetHeader,
} from "@/components/adaptive-modal-sheet";
import { PressHighlight } from "@/components/ui/press-highlight";
import { DensityIcon } from "@/components/ui/density-icon";
import { useProjectPicker, useProjectWatches, type PickerTarget } from "./store";
import {
  directoryKey,
  projectDirectories,
  sourceKey,
  providerLabel,
  type Directory,
} from "./model";
import { SessionPicker } from "./sessions";
import { styles } from "./styles";

export function ProjectImportHost({ projects }: { projects: SidebarProjectEntry[] }) {
  const target = useProjectPicker((state) => state.target);
  const close = useProjectPicker((state) => state.close);
  const project = projects.find((item) => item.viewKey === target?.viewKey);
  useEffect(() => {
    if (target && !project) close();
  }, [target, project, close]);
  return project && target ? (
    <Picker key={target.viewKey} project={project} target={target} close={close} />
  ) : null;
}

function Picker({
  project,
  target,
  close,
}: {
  project: SidebarProjectEntry;
  target: PickerTarget;
  close: () => void;
}) {
  const { t } = useTranslation();
  const hosts = useHosts();
  const dirs = useMemo(() => projectDirectories(project), [project]);
  const initial = target.source ?? (dirs.length === 1 ? dirs[0] : undefined);
  const [key, select] = useState(initial ? directoryKey(initial) : null);
  const [provider, setProvider] = useState(target.source?.provider);
  const [handle, setHandle] = useState(target.handle);
  const directory = dirs.find((dir) => directoryKey(dir) === key);
  const label = hosts.find((item) => item.serverId === directory?.serverId)?.label;
  const back = useCallback(() => {
    if (provider) {
      setProvider(undefined);
      setHandle(undefined);
    } else select(null);
  }, [provider]);
  const header = useMemo<SheetHeader>(
    () => ({
      title: t("importSession.title"),
      subtitle: <SheetHeaderSubtitle text={project.projectName} />,
    }),
    [project.projectName, t],
  );
  if (!directory)
    return (
      <AdaptiveModalSheet
        visible
        onClose={close}
        header={header}
        testID="project-import-directories"
        desktopMaxWidth={540}
      >
        <View style={styles.group}>
          <Text style={styles.muted}>
            {dirs.length
              ? t("importSession.project.chooseDirectory")
              : t("importSession.status.connectHost")}
          </Text>
          {dirs.map((dir) => (
            <DirectoryRow
              key={directoryKey(dir)}
              directory={dir}
              select={select}
              host={hosts.find((item) => item.serverId === dir.serverId)?.label ?? dir.serverId}
            />
          ))}
        </View>
      </AdaptiveModalSheet>
    );
  const subtitle = [project.projectName, label, directory.name].filter(Boolean).join(" · ");
  if (provider)
    return (
      <SessionPicker
        key={directoryKey(directory) + provider}
        directory={directory}
        provider={provider}
        subtitle={subtitle}
        close={close}
        back={back}
        initialHandle={handle}
      />
    );
  return (
    <Providers
      directory={directory}
      subtitle={subtitle}
      select={setProvider}
      back={dirs.length > 1 ? back : undefined}
      close={close}
    />
  );
}

function DirectoryRow({
  directory,
  host,
  select,
}: {
  directory: Directory;
  host: string;
  select: (key: string) => void;
}) {
  const onPress = useCallback(() => select(directoryKey(directory)), [directory, select]);
  return (
    <PressHighlight
      accessibilityRole="button"
      style={styles.choice}
      highlightStyle={styles.highlight}
      onPress={onPress}
    >
      <DensityIcon icon={FolderGit2} size="md" color="foregroundMuted" />
      <View style={styles.grow}>
        <Text style={styles.label}>{[host, directory.name].filter(Boolean).join(" · ")}</Text>
        <Text style={styles.muted}>{directory.cwd}</Text>
      </View>
      <DensityIcon icon={ChevronRight} size="sm" color="foregroundMuted" />
    </PressHighlight>
  );
}

function Providers({
  directory,
  subtitle,
  select,
  close,
  back,
}: {
  directory: Directory;
  subtitle: string;
  select: (id: string) => void;
  close: () => void;
  back?: () => void;
}) {
  const { t } = useTranslation();
  const connected = useHostRuntimeIsConnected(directory.serverId);
  const { destinations, open } = useBotsHistoryDestination();
  const openHistory = useCallback(() => {
    close();
    open(directory.serverId);
  }, [close, open, directory.serverId]);
  const supported = useHostFeature(directory.serverId, "projectSessionImport");
  const { entries, isLoading, error, refresh, isRefreshing } = useProvidersSnapshot(
    directory.serverId,
    { enabled: supported && connected, cwd: directory.cwd },
  );
  const reload = useCallback(() => {
    void refresh();
  }, [refresh]);
  const header = useMemo<SheetHeader>(
    () => ({
      title: t("importSession.project.chooseProvider"),
      subtitle: <SheetHeaderSubtitle text={subtitle} />,
      ...(back ? { back: { onPress: back, label: t("common.back") } } : {}),
      actions: (
        <SheetHeaderIconButton
          icon={RotateCw}
          label={t("importSession.actions.refresh")}
          onPress={reload}
          busy={isRefreshing}
        />
      ),
    }),
    [back, isRefreshing, reload, subtitle, t],
  );
  const providers = entries?.filter((item) => item.enabled && item.supportsSessionImport);
  const loading = isLoading || entries?.some((item) => item.enabled && item.status === "loading");
  return (
    <AdaptiveModalSheet
      visible
      onClose={close}
      header={header}
      testID="project-import-providers"
      desktopMaxWidth={540}
    >
      {!connected || !supported ? (
        <Text style={styles.muted}>
          {t(connected ? "importSession.status.updateHost" : "importSession.status.connectHost")}
        </Text>
      ) : (
        <View style={styles.group}>
          {error ? <Text style={styles.danger}>{error}</Text> : null}
          {providers?.map((item) => (
            <ProviderRow key={item.provider} directory={directory} entry={item} select={select} />
          ))}
          {destinations.has(directory.serverId) ? (
            <PressHighlight
              testID="project-import-bots"
              accessibilityRole="button"
              onPress={openHistory}
              style={styles.choice}
              highlightStyle={styles.highlight}
            >
              <DensityIcon icon={Archive} size="md" color="foregroundMuted" />
              <View style={styles.grow}>
                <Text style={styles.title}>{t("importSession.destination.bots")}</Text>
                <Text style={styles.muted}>{t("importSession.destination.botsHint")}</Text>
              </View>
              <DensityIcon icon={ChevronRight} size="sm" color="foregroundMuted" />
            </PressHighlight>
          ) : null}
          {loading ? <Text style={styles.muted}>{t("common.loading")}</Text> : null}
          {!loading && !providers?.length ? (
            <Text style={styles.muted}>{t("importSession.status.noProviders")}</Text>
          ) : null}
        </View>
      )}
    </AdaptiveModalSheet>
  );
}

function ProviderRow({
  entry,
  directory,
  select,
}: {
  entry: ProviderSnapshotEntry;
  directory: Directory;
  select: (id: string) => void;
}) {
  const { t } = useTranslation();
  const icon = useProviderIcon(entry.provider, directory.serverId);
  const key = sourceKey({ ...directory, provider: entry.provider });
  const watching = useProjectWatches((state) =>
    state.watches.some((rule) => sourceKey(rule) === key),
  );
  const onPress = useCallback(() => select(entry.provider), [entry.provider, select]);
  const unavailable = entry.status === "unavailable";
  return (
    <PressHighlight
      style={styles.choice}
      highlightStyle={styles.highlight}
      onPress={onPress}
      disabled={unavailable && !watching}
      accessibilityRole="button"
      testID={`project-import-provider-${entry.provider}`}
    >
      <DensityIcon icon={icon} size="md" color="foreground" />
      <View style={styles.grow}>
        <Text style={styles.title}>{providerLabel(entry.provider, entry.label)}</Text>
      </View>
      {watching ? <Text style={styles.accent}>{t("importSession.project.auto")}</Text> : null}
      {unavailable ? (
        <Text style={styles.muted}>{t("importSession.project.unavailable")}</Text>
      ) : (
        <DensityIcon icon={ChevronRight} size="sm" color="foregroundMuted" />
      )}
    </PressHighlight>
  );
}
