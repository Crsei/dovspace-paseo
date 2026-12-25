import { useTranslation } from "react-i18next";
import { SidebarViewFrame } from "./frame";
import { SidebarModeSlide } from "./mode-slide";
import { ScreenSidebarFrame } from "./screen-sidebar";
import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import type { PluginTheme } from "@getpaseo/plugin";
import { router, usePathname } from "expo-router";
import { useMemo, useCallback, useLayoutEffect, useRef, type ReactNode } from "react";
import { Text, View } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { Button } from "@/components/ui/button";
import { useSidebarNavItems } from "@/sidebar-nav/use-sidebar-nav-items";
import { usesWorkbenchRail } from "../routes";
import { PluginSidebarItem } from "../sidebar-items";
import { useWorkbenchNavigation, useWorkbenchPages } from "@/features/pm-container/page-store";
import { useIsCompactFormFactor } from "@/constants/layout";
import { isWeb } from "@/constants/platform";
import {
  useHostRegistryLoaded,
  useHosts,
  useHostRuntimeConnectionStatus,
} from "@/runtime/host-runtime";
import { useToast } from "@/contexts/toast-context";
import {
  navigateToWorkspace,
  useActiveWorkspaceSelection,
} from "@/stores/navigation-active-workspace-store";
import { useSessionStore } from "@/stores/session-store";
import { buildNewWorkspaceRoute } from "@/utils/host-routes";
import type { Theme } from "@/styles/theme";
import { createPluginClientStateSource } from "../client-state/source";
import { entityRefs } from "../client-state/refs";
import { PluginEnvironmentProvider } from "../popover";
import { resolvePluginPlatform } from "../platform";
import { useInstalledPlugins, usePluginCatalogStatus } from "../registry";
import { SurfaceErrorBoundary } from "../surface-error-boundary";
import { toPluginTheme } from "../theme";
import { sidebarViews, type SidebarViewEntry, WORKBENCH_VIEW_ID } from "./catalog";
import { useSidebarViewSelection } from "./selection";

const source = createPluginClientStateSource();
const themeMapping = (theme: Theme) => ({ theme: toPluginTheme(theme) });

interface SidebarViewSlotProps {
  children: ReactNode;
  header: ReactNode;
  workbenchHeader?: ReactNode;
  dismiss(): void;
  setHeaderOverrideId(id: string | null): void;
}

export function SidebarViewSlot({
  children,
  header,
  workbenchHeader,
  dismiss,
  setHeaderOverrideId,
}: SidebarViewSlotProps) {
  const { t } = useTranslation();
  const installed = useInstalledPlugins();
  const views = useMemo(() => sidebarViews(installed), [installed]);
  const selection = useSidebarViewSelection(views);
  const { state, setSelection, pending } = selection;
  const pathname = usePathname();
  const integrated = useWorkbenchNavigation();
  const browsing = useWorkbenchPages((pages) => pages.browsing);
  const showAgent = integrated && !browsing && !usesWorkbenchRail(pathname);
  const entry =
    state.status === "ready" ? views.find((view) => view.id === state.selection) : undefined;
  const catalogPending = useSidebarCatalogPending();
  const loading = isWeb && !showAgent && !entry && (state.status === "loading" || catalogPending);
  useLayoutEffect(() => {
    if (!loading) return;
    setHeaderOverrideId(WORKBENCH_VIEW_ID);
    return () => setHeaderOverrideId(null);
  }, [loading, setHeaderOverrideId]);
  const failedDefault =
    state.status === "ready" && state.workbenchAvailable && entry?.id === WORKBENCH_VIEW_ID;
  const restoreDefault = useCallback(() => setSelection("default"), [setSelection]);
  const renderError = useCallback(
    () =>
      showAgent ? null : (
        <>
          {integrated && header}
          <View style={styles.placeholder}>
            <Text style={styles.text}>{t("sidebar.view.failed")}</Text>
            {!failedDefault && (
              <Button onPress={restoreDefault} disabled={pending}>
                {t("sidebar.view.useDefault")}
              </Button>
            )}
          </View>
          {failedDefault && children}
        </>
      ),
    [showAgent, integrated, header, failedDefault, children, restoreDefault, pending, t],
  );
  const agentPage = useMemo(
    () => (
      <>
        {header}
        {children}
      </>
    ),
    [header, children],
  );
  const view = useMemo(
    () =>
      entry ? (
        <View style={styles.content} testID="plugin-sidebar-view">
          {integrated && !showAgent && <WorkbenchRouteObserver />}
          <SurfaceErrorBoundary
            installation={entry.plugin}
            Surface={entry.view.Component}
            renderError={renderError}
          >
            {integrated && workbenchHeader}
            <ThemedSidebarView
              entry={entry}
              headerActive={!showAgent}
              dismiss={dismiss}
              setHeaderOverrideId={setHeaderOverrideId}
              uniProps={themeMapping}
            />
          </SurfaceErrorBoundary>
        </View>
      ) : null,
    [entry, integrated, showAgent, renderError, workbenchHeader, dismiss, setHeaderOverrideId],
  );
  return (
    <ScreenSidebarFrame browsing={integrated && browsing}>
      {!integrated && header}
      <SidebarViewFrame selection={selection} fallback={children} catalogPending={loading}>
        {integrated ? (
          <SidebarModeSlide showLeft={showAgent} left={agentPage} right={view} />
        ) : (
          view
        )}
      </SidebarViewFrame>
    </ScreenSidebarFrame>
  );
}

// The plugin's header contribution supplies currentScreen to its project tree.
function WorkbenchRouteObserver() {
  const { observer } = useSidebarNavItems("header");
  const anchor = useRef<View | null>(null);
  if (!observer) return null;
  return <PluginSidebarItem group={observer} section="header" fallbackAnchorRef={anchor} />;
}

// Local storage resolves before the host sends its first plugin catalog. Don't
// mount the development list in between, or wait for unrelated offline hosts.
function useSidebarCatalogPending() {
  const loaded = useHostRegistryLoaded();
  const hosts = useHosts();
  const serverId = hosts[0]?.serverId ?? "";
  const connection = useHostRuntimeConnectionStatus(serverId);
  const catalog = usePluginCatalogStatus(serverId);
  return (
    !loaded ||
    (serverId !== "" &&
      (connection === "connecting" || (connection === "online" && catalog === "loading")))
  );
}

function SidebarView({
  entry,
  headerActive,
  dismiss,
  setHeaderOverrideId,
  theme,
}: {
  entry: SidebarViewEntry;
  headerActive: boolean;
  dismiss(): void;
  setHeaderOverrideId: SidebarViewSlotProps["setHeaderOverrideId"];
  theme: PluginTheme;
}) {
  // Tie the override to the committed surface: the error boundary also unmounts it on failure.
  const hideBuiltinHeaderItems = headerActive && entry.view.hideBuiltinHeaderItems === true;
  useLayoutEffect(() => {
    if (!hideBuiltinHeaderItems) return;
    setHeaderOverrideId(entry.id);
    return () => setHeaderOverrideId(null);
  }, [entry.id, hideBuiltinHeaderItems, setHeaderOverrideId]);
  const { t } = useTranslation();
  const toast = useToast();
  const compact = useIsCompactFormFactor();
  const selection = useActiveWorkspaceSelection();
  const focusedAgentId = useSessionStore((state) =>
    selection ? (state.sessions[selection.serverId]?.focusedAgentId ?? null) : null,
  );
  const activeWorkspace = selection
    ? entityRefs.workspace(selection.serverId, selection.workspaceId)
    : null;
  const activeAgent =
    selection && focusedAgentId ? entityRefs.agent(selection.serverId, focusedAgentId) : null;
  const environment = useMemo(
    () => ({ installation: entry.plugin, state: source, toast }),
    [entry.plugin, toast],
  );
  const navigation = useMemo<PluginSidebarViewProps["navigation"]>(
    () => ({
      openWorkspace(ref) {
        navigateToWorkspace({ serverId: ref.hostId, workspaceId: ref.id });
        dismiss();
      },
      openAgent(ref) {
        const agent = source.getAgent(ref);
        if (!agent) {
          toast.error(t("sidebar.view.agentUnavailable"));
          return;
        }
        navigateToWorkspace({
          serverId: ref.hostId,
          workspaceId: agent.workspace.id,
          target: { kind: "agent", agentId: ref.id },
        });
        dismiss();
      },
      openTerminal(ref) {
        const terminal = source.getTerminal(ref);
        if (!terminal) {
          toast.error(t("sidebar.view.terminalUnavailable"));
          return;
        }
        navigateToWorkspace({
          serverId: ref.hostId,
          workspaceId: terminal.workspace.id,
          target: { kind: "terminal", terminalId: ref.id },
        });
        dismiss();
      },
      openProject(ref) {
        const project = source.getProject(ref);
        if (!project) {
          toast.error(t("sidebar.view.projectUnavailable"));
          return;
        }
        router.push(
          buildNewWorkspaceRoute({
            serverId: ref.hostId,
            projectId: ref.id,
            sourceDirectory: project.rootPath,
            displayName: project.displayName,
          }),
        );
        dismiss();
      },
    }),
    [dismiss, toast, t],
  );
  const layout = useMemo(() => ({ compact, platform: resolvePluginPlatform() }), [compact]);
  const active = useMemo(
    () => ({ workspace: activeWorkspace, agent: activeAgent }),
    [activeWorkspace, activeAgent],
  );
  const Component = entry.view.Component;
  return (
    <PluginEnvironmentProvider environment={environment}>
      <Component
        theme={theme}
        layout={layout}
        active={active}
        navigation={navigation}
        dismiss={dismiss}
      />
    </PluginEnvironmentProvider>
  );
}
const ThemedSidebarView = withUnistyles(SidebarView);

const styles = StyleSheet.create((theme) => ({
  content: { flex: 1 },
  placeholder: { padding: theme.spacing[4], gap: theme.spacing[3] },
  text: { color: theme.colors.foreground },
}));

export { SidebarViewPicker } from "./picker";
