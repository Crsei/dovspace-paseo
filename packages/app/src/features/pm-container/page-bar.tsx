import { router, usePathname, type Href } from "expo-router";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowRightToLine,
  Bot,
  CopyX,
  FileCheck2,
  History,
  MessageCircle,
  Pin,
  PinOff,
  ShieldQuestion,
  FileText,
  Folder,
  House,
  Inbox,
  List,
  PanelsTopLeft,
  Plus,
  Puzzle,
  Settings,
  Users,
  X,
  type LucideIcon,
} from "lucide-react-native";
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { bySizing } from "@/components/ui/control-geometry";
import { SortableInlineList } from "@/components/sortable-inline-list";
import type {
  DraggableListDragHandleProps,
  DraggableRenderItemInfo,
} from "@/components/draggable-list.types";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Shortcut } from "@/components/ui/shortcut";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useKeyboardActionHandler } from "@/hooks/use-keyboard-action-handler";
import { useShortcutKeys } from "@/hooks/use-shortcut-keys";
import { useSessionStore } from "@/stores/session-store";
import { useShallow } from "zustand/shallow";
import { useTranslation } from "react-i18next";
import {
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { StyleSheet } from "react-native-unistyles";
import {
  TitlebarDragRegion,
  WINDOW_NO_DRAG_DATASET,
} from "@/components/desktop/titlebar-drag-region";
import { DovspaceLogo } from "@/components/icons/dovspace-logo";
import { DensityIcon } from "@/components/ui/density-icon";
import { computeOverlayScrollbarGeometry } from "@/components/ui/overlay-scrollbar/geometry";
import { WEB_SCROLLBAR_RESTING_OPACITY, WEB_SCROLLBAR_SIZE_PX } from "@/styles/web-scrollbar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { ToolbarButton } from "@/components/ui/pane-content-toolbar";
import { useIsCompactFormFactor } from "@/constants/layout";
import { isWeb } from "@/constants/platform";
import { useInstalledPlugins } from "@/plugins/registry";
import { buildPluginSurfaceRoute, parsePluginSurfaceRoute } from "@/plugins/routes";
import { sidebarViews, WORKBENCH_VIEW_ID } from "@/plugins/sidebar-view/catalog";
import { useSidebarViewSelection } from "@/plugins/sidebar-view/selection";
import { usePanelStore } from "@/stores/panel-store";
import { WindowChromeSafeArea } from "@/utils/desktop-window";
import { buildNewWorkspaceRoute, parseHostWorkspaceRouteFromPathname } from "@/utils/host-routes";
import { openWorkbenchChat } from "./workbench-chat-entry";
import { openPmPage } from "./navigate";
import { useWorkbenchPages, WorkbenchNavigationContext } from "./page-store";
import { pageLabel, type PageCloseMode, type WorkbenchPage } from "./page-tabs";
import { useWindowTabs } from "./use-window-tabs";
import { pageAttention } from "./page-attention";
import { watchAgentExecution } from "./execution-source";
import "./page-bar.css";

export function WorkbenchNavigation({ children }: { children: ReactNode }) {
  const plugins = useInstalledPlugins();
  const views = useMemo(() => sidebarViews(plugins), [plugins]);
  const { state } = useSidebarViewSelection(views);
  const serverId =
    state.status === "ready" && state.workbenchAvailable && state.selection === WORKBENCH_VIEW_ID
      ? (views.find((view) => view.id === WORKBENCH_VIEW_ID)?.plugin.serverId ?? null)
      : null;
  return (
    <WorkbenchNavigationContext.Provider value={serverId}>
      {serverId && isWeb ? <WorkbenchRouteSync serverId={serverId} /> : null}
      {children}
    </WorkbenchNavigationContext.Provider>
  );
}

// Retained PM frames keep their own URL. Only the focused page owns the sidebar selection.
function WorkbenchRouteSync({ serverId }: { serverId: string }) {
  useWindowTabs(serverId);
  useLayoutEffect(watchAgentExecution, []);
  const inPm = usePathname() === "/project-management";
  const path = useWorkbenchPages((state) => {
    if (!inPm) return;
    const page = state.pages.find((item) => item.id === state.activeId);
    return page?.kind === "pm" ? page.path : undefined;
  });
  useLayoutEffect(() => {
    if (!isWeb) return;
    const { dataset } = document.documentElement;
    dataset.workbenchNavigation = "tabs";
    return () => {
      delete dataset.workbenchNavigation;
      delete dataset.workbenchPmPath;
      window.dispatchEvent(new Event("paseo:workbench-route"));
    };
  }, []);
  useLayoutEffect(() => {
    if (!isWeb) return;
    const { dataset } = document.documentElement;
    if (path) dataset.workbenchPmPath = path;
    else delete dataset.workbenchPmPath;
    window.dispatchEvent(new Event("paseo:workbench-route"));
  }, [path]);
  return null;
}

export function WorkbenchPageBar({
  chromeEnabled,
  focusMode,
}: {
  chromeEnabled: boolean;
  focusMode: boolean;
}) {
  const serverId = useContext(WorkbenchNavigationContext);
  const pathname = usePathname();
  if (!serverId || focusMode || !chromeEnabled) return null;
  return <PageBar serverId={serverId} pathname={pathname} />;
}

const agentIcon = <DensityIcon icon={Bot} size="sm" color="foregroundMuted" />;
const managementIcon = <DensityIcon icon={PanelsTopLeft} size="sm" color="foregroundMuted" />;
const newIcon = <DensityIcon icon={Plus} size="sm" color="foregroundMuted" />;

function showAgent(serverId: string) {
  if (!openWorkbenchChat(serverId)) {
    router.push(
      buildPluginSurfaceRoute(serverId, "dovspace-workbench", { kind: "surface", id: "home" }),
    );
  }
}

function activate(page: WorkbenchPage) {
  const state = useWorkbenchPages.getState();
  state.browse(false);
  if (page.kind === "agent") showAgent(page.serverId);
  else if (page.kind === "pm") openPmPage(page.path);
  else router.push(page.path as Href);
}

function closePage(id: string, mode?: PageCloseMode) {
  const next = useWorkbenchPages.getState().close(id, mode);
  if (next) activate(next);
}

function reopenPage() {
  const next = useWorkbenchPages.getState().reopen();
  if (next) activate(next);
}

function usePageShortcuts(enabled: boolean) {
  useKeyboardActionHandler({
    handlerId: "workbench-pages",
    actions: [
      "workspace.tab.close-current",
      "workspace.tab.navigate-index",
      "workspace.tab.navigate-relative",
      "workbench.page.reopen",
      "workbench.page.close",
    ],
    enabled,
    priority: 110,
    handle(action) {
      const { pages, activeId, closed } = useWorkbenchPages.getState();
      if (action.id === "workbench.page.reopen") {
        if (!closed.length) return false;
        reopenPage();
        return true;
      }
      if (pages.length < 2 || !activeId) return false;
      const current = pages.findIndex((page) => page.id === activeId);
      if (current < 0) return false;
      if (action.id === "workspace.tab.close-current" || action.id === "workbench.page.close") {
        closePage(activeId);
        return true;
      }
      let target: WorkbenchPage | undefined;
      if (action.id === "workspace.tab.navigate-index") target = pages[action.index - 1];
      else if (action.id === "workspace.tab.navigate-relative") {
        target = pages[(current + action.delta + pages.length) % pages.length];
      }
      if (!target) return false;
      if (target.id !== activeId) activate(target);
      return true;
    },
  });
}

const pageKey = (page: WorkbenchPage) => page.id;
const menuIcon = (icon: LucideIcon) => (
  <DensityIcon icon={icon} size="sm" color="foregroundMuted" />
);
const historyIcon = menuIcon(History);
const pinIcon = menuIcon(Pin);
const unpinIcon = menuIcon(PinOff);
const leftIcon = menuIcon(ArrowLeft);
const rightIcon = menuIcon(ArrowRight);
const closeIcon = menuIcon(X);
const othersIcon = menuIcon(CopyX);
const closeRightIcon = menuIcon(ArrowRightToLine);

function usePageHint(id: string | null) {
  const keys = useShortcutKeys(id);
  return useMemo(() => (keys ? <Shortcut chord={keys} /> : undefined), [keys]);
}

function RestorePageItem() {
  const { t } = useTranslation();
  const enabled = useWorkbenchPages((state) => state.closed.length > 0);
  const hint = usePageHint("workbench-page-reopen");
  return (
    <DropdownMenuItem
      disabled={!enabled}
      onSelect={reopenPage}
      leading={historyIcon}
      trailing={hint}
      testID="workbench-reopen"
    >
      {t("sidebar.view.reopenPage")}
    </DropdownMenuItem>
  );
}

const tabScrollDataset = { ...WINDOW_NO_DRAG_DATASET, overlayScrollbar: "true" };
const activeTabDataset = { workbenchTab: "active" };
const idleTabDataset = { workbenchTab: "idle" };
const tabSurfaceDataset = { workbenchTabSurface: "" };
const tabFoot = 8;
const barHeight = bySizing({ touch: 48, pointer: 40 });

function PageStrip({
  scroll,
  children,
}: {
  scroll: React.RefObject<ScrollView | null>;
  children: ReactNode;
}) {
  const width = useSharedValue(0);
  const offset = useSharedValue(0);
  const opacity = useSharedValue(0);
  const thumbStyle = useAnimatedStyle(() => ({
    width: width.value,
    transform: [{ translateX: offset.value }],
    opacity: opacity.value,
  }));
  const onScroll = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      const geometry = computeOverlayScrollbarGeometry({
        viewportSize: nativeEvent.layoutMeasurement.width,
        contentSize: nativeEvent.contentSize.width,
        offset: nativeEvent.contentOffset.x,
      });
      width.value = geometry.thumbSize;
      offset.value = geometry.thumbOffset;
      opacity.value = WEB_SCROLLBAR_RESTING_OPACITY;
      opacity.value = withDelay(550, withTiming(0, { duration: 150 }));
    },
    [width, offset, opacity],
  );

  useEffect(() => {
    if (!isWeb) return;
    const view = scroll.current?.getScrollableNode();
    if (!(view instanceof HTMLElement)) return;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY))
        return;
      const before = view.scrollLeft;
      view.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : 1);
      if (before !== view.scrollLeft) event.preventDefault();
    };
    view.addEventListener("wheel", wheel, { passive: false });
    return () => view.removeEventListener("wheel", wheel);
  }, [scroll]);

  return (
    <View style={styles.scroller}>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        scrollEventThrottle={16}
        onScroll={onScroll}
        dataSet={tabScrollDataset}
      >
        {children}
      </ScrollView>
      <Animated.View pointerEvents="none" style={[styles.tabThumb, thumbStyle]} />
    </View>
  );
}

function PageBar({ serverId, pathname }: { serverId: string; pathname: string }) {
  const { t } = useTranslation();
  const compact = useIsCompactFormFactor();
  const host = parseHostWorkspaceRouteFromPathname(pathname)?.serverId;
  const inAgent = !!host || pathname === "/new";
  const { pages, activeId, browse, visit, reorder } = useWorkbenchPages();
  usePageShortcuts(
    inAgent || pathname === "/project-management" || !!parsePluginSurfaceRoute(pathname),
  );
  const agentTitle = t("workspace.tabs.fallback.agent");
  const agentHost = host ?? pages.find((page) => page.kind === "agent")?.serverId ?? serverId;
  useLayoutEffect(() => {
    if (inAgent) visit({ kind: "agent", id: "agent", serverId: agentHost, title: agentTitle });
  }, [inAgent, agentHost, agentTitle, visit]);
  const showNavigation = useCallback(() => {
    browse(true);
    if (isWeb && !compact) window.dispatchEvent(new Event("paseo:workbench-expand"));
    usePanelStore.getState().openAgentListForLayout({ isCompact: compact });
  }, [browse, compact]);
  const openAgent = useCallback(() => {
    browse(false);
    if (!inAgent) showAgent(agentHost);
  }, [agentHost, inAgent, browse]);
  const openNew = useCallback(() => {
    browse(false);
    router.push(buildNewWorkspaceRoute({ serverId: agentHost }));
  }, [agentHost, browse]);
  const scroll = useRef<ScrollView>(null);
  const label = t("sidebar.view.openWorkbench");
  const lastRegular = pages.findLastIndex((page) => !page.pinned);
  const firstRegular = pages.findIndex((page) => !page.pinned);
  const renderPage = useCallback(
    ({ item: page, index, dragHandleProps }: DraggableRenderItemInfo<WorkbenchPage>) => (
      <PageTab
        page={page}
        canMoveLeft={index > 0 && !!pages[index - 1]?.pinned === !!page.pinned}
        canMoveRight={index < pages.length - 1 && !!pages[index + 1]?.pinned === !!page.pinned}
        active={activeId === page.id && (page.kind !== "agent" || inAgent)}
        compact={compact}
        closable={!page.pinned && pages.length > 1}
        canCloseRight={lastRegular > index}
        canCloseOthers={firstRegular >= 0 && (firstRegular !== index || lastRegular !== index)}
        handle={dragHandleProps}
        scroll={scroll}
      />
    ),
    [activeId, compact, firstRegular, inAgent, lastRegular, pages],
  );
  return (
    <WindowChromeSafeArea
      placement="inline"
      horizontalPadding={8}
      style={styles.bar}
      testID="workbench-page-tabs"
    >
      <TitlebarDragRegion />
      <ToolbarButton
        label={label}
        testID="workbench-navigation"
        onPress={showNavigation}
        style={styles.switcher}
        dataSet={WINDOW_NO_DRAG_DATASET}
      >
        {compact ? (
          <DensityIcon icon={PanelsTopLeft} size="md" color="foreground" />
        ) : (
          <DovspaceLogo size={28} />
        )}
      </ToolbarButton>
      <PageStrip scroll={scroll}>
        <SortableInlineList
          data={pages}
          keyExtractor={pageKey}
          useDragHandle
          disabled={compact || pages.length < 2}
          onDragEnd={reorder}
          renderItem={renderPage}
        />
        <DropdownMenu compactMode="sheet">
          <ToolbarButton
            kind="menu"
            label={t("workspace.tabs.actions.newTab")}
            testID="workbench-new-tab"
            compact={compact}
            style={styles.newTab}
          >
            <DensityIcon icon={Plus} size="md" color="foregroundMuted" />
          </ToolbarButton>
          <DropdownMenuContent side="bottom" align="start" width={276}>
            <DropdownMenuItem onSelect={openAgent} leading={agentIcon}>
              {agentTitle}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={openManagement} leading={managementIcon}>
              {t("shell.commandCenter.projectManagement")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={openNew} leading={newIcon}>
              {t("sidebar.actions.newWorkspace")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <RestorePageItem />
          </DropdownMenuContent>
        </DropdownMenu>
      </PageStrip>
    </WindowChromeSafeArea>
  );
}

function openManagement() {
  openPmPage("/pm/");
}

function pageIcon(page: WorkbenchPage): LucideIcon {
  if (page.kind === "agent") return Bot;
  if (page.kind === "plugin") return Puzzle;
  if (page.id.includes("/entities/")) return FileCheck2;
  if (page.id.endsWith("/notifications?section=activity")) return Activity;
  const area = page.id.split("/")[3];
  switch (area) {
    case "home":
      return House;
    case "notifications":
      return Inbox;
    case "projects":
      return Folder;
    case "documents":
      return FileText;
    case "members":
      return Users;
    case "settings":
      return Settings;
    default:
      return List;
  }
}

function movePage(id: string, offset: -1 | 1) {
  const { pages, reorder } = useWorkbenchPages.getState();
  const index = pages.findIndex((page) => page.id === id);
  const other = pages[index + offset];
  if (index < 0 || !other || !!other.pinned !== !!pages[index]?.pinned) return;
  const ordered = [...pages];
  ordered[index + offset] = pages[index]!;
  ordered[index] = other;
  reorder(ordered);
}

function PageTab({
  page,
  canMoveLeft,
  canMoveRight,
  active,
  compact,
  closable,
  canCloseRight,
  canCloseOthers,
  handle,
  scroll,
}: {
  page: WorkbenchPage;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  active: boolean;
  compact: boolean;
  closable: boolean;
  canCloseRight: boolean;
  canCloseOthers: boolean;
  handle?: DraggableListDragHandleProps;
  scroll: React.RefObject<ScrollView | null>;
}) {
  const { t, i18n } = useTranslation();
  const title =
    page.kind === "agent" ? t("workspace.tabs.fallback.agent") : pageLabel(page, i18n.language);
  const closeKeys = useShortcutKeys("workspace-tab-close-current");
  const position = useRef(0);
  const reveal = useCallback(() => {
    if (!active) return;
    if (isWeb) {
      const view = scroll.current?.getScrollableNode();
      if (!(view instanceof HTMLElement)) return;
      const tab = view.querySelector('[role="tab"][aria-selected="true"]')?.parentElement;
      if (!tab) return;
      const bounds = view.getBoundingClientRect();
      const item = tab.getBoundingClientRect();
      if (item.left - tabFoot < bounds.left) view.scrollLeft += item.left - tabFoot - bounds.left;
      else if (item.right + tabFoot > bounds.right)
        view.scrollLeft += item.right + tabFoot - bounds.right;
    } else {
      scroll.current?.scrollTo({ x: Math.max(0, position.current - 32), animated: false });
    }
  }, [active, scroll]);
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      position.current = event.nativeEvent.layout.x;
      reveal();
    },
    [reveal],
  );
  useEffect(reveal, [reveal]);
  const select = useCallback(() => {
    if (!active) activate(page);
    else useWorkbenchPages.getState().browse(false);
  }, [page, active]);
  const close = useCallback(() => closePage(page.id), [page.id]);
  const togglePin = useCallback(() => useWorkbenchPages.getState().pin(page.id), [page.id]);
  const moveLeft = useCallback(() => movePage(page.id, -1), [page.id]);
  const moveRight = useCallback(() => movePage(page.id, 1), [page.id]);
  const closeOthers = useCallback(() => closePage(page.id, "others"), [page.id]);
  const closeRight = useCallback(() => closePage(page.id, "right"), [page.id]);
  const closeHint = useMemo(
    () => (active && closeKeys ? <Shortcut chord={closeKeys} /> : undefined),
    [active, closeKeys],
  );
  const selected = useMemo(() => ({ selected: active }), [active]);
  return (
    <ContextMenu>
      <View
        style={styles.tab}
        dataSet={active ? activeTabDataset : idleTabDataset}
        onLayout={onLayout}
      >
        <View pointerEvents="none" dataSet={tabSurfaceDataset} style={styles.tabSurface} />
        <Tooltip delayDuration={450} enabledOnDesktop enabledOnMobile={false}>
          <TooltipTrigger asChild triggerRefProp="triggerRef">
            <ContextMenuTrigger
              {...handle?.attributes}
              {...handle?.listeners}
              triggerRef={handle?.setActivatorNodeRef}
              role="tab"
              accessibilityRole="tab"
              accessibilityState={selected}
              aria-selected={active}
              accessibilityLabel={title}
              testID={`workbench-tab-${page.id}`}
              onPress={select}
              style={compact ? styles.compactButton : styles.tabButton}
              highlightStyle={active ? undefined : styles.highlight}
            >
              {(!compact || page.pinned) && (
                <DensityIcon
                  icon={page.pinned ? Pin : pageIcon(page)}
                  size="sm"
                  color={active ? "foreground" : "foregroundMuted"}
                />
              )}
              <Text style={[styles.tabText, active && styles.activeText]} numberOfLines={1}>
                {title}
              </Text>
              {page.kind === "agent" && <AgentNotice serverId={page.serverId} />}
            </ContextMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <Text style={styles.tip}>{title}</Text>
          </TooltipContent>
        </Tooltip>
        {closable && (!compact || active) && (
          <ToolbarButton
            label={t("sidebar.view.closePage", { page: title })}
            shortcut={active ? closeKeys : null}
            onPress={close}
            compact={compact}
            testID={`workbench-close-${page.id}`}
          >
            <DensityIcon icon={X} size="sm" color="foregroundMuted" />
          </ToolbarButton>
        )}
      </View>
      <ContextMenuContent align="start" width={276} testID="workbench-tab-menu">
        <ContextMenuItem
          testID="workbench-pin"
          onSelect={togglePin}
          leading={page.pinned ? unpinIcon : pinIcon}
        >
          {t(page.pinned ? "sidebar.workspace.actions.unpin" : "sidebar.workspace.actions.pin")}
        </ContextMenuItem>
        <ContextMenuItem disabled={!canMoveLeft} onSelect={moveLeft} leading={leftIcon}>
          {t("settings.shortcuts.help.moveTabLeft")}
        </ContextMenuItem>
        <ContextMenuItem disabled={!canMoveRight} onSelect={moveRight} leading={rightIcon}>
          {t("settings.shortcuts.help.moveTabRight")}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          onSelect={close}
          disabled={!closable}
          leading={closeIcon}
          trailing={closeHint}
        >
          {t("workspace.tabs.menu.close")}
        </ContextMenuItem>
        <ContextMenuItem
          testID="workbench-close-others"
          disabled={!canCloseOthers}
          onSelect={closeOthers}
          leading={othersIcon}
        >
          {t("workspace.tabs.menu.closeOthers")}
        </ContextMenuItem>
        <ContextMenuItem
          testID="workbench-close-right"
          disabled={!canCloseRight}
          onSelect={closeRight}
          leading={closeRightIcon}
        >
          {t("workspace.tabs.menu.closeRight")}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <RestorePageItem />
      </ContextMenuContent>
    </ContextMenu>
  );
}

function AgentNotice({ serverId }: { serverId: string }) {
  const { t } = useTranslation();
  const { pending, unread } = useSessionStore(
    useShallow((state) => pageAttention(state.sessions[serverId]?.agents.values())),
  );
  if (!pending && !unread) return null;
  return (
    <View style={styles.notices}>
      {pending > 0 && (
        <View
          style={styles.notice}
          role="status"
          accessibilityLabel={`${t("sidebar.view.waitingApproval")}: ${pending}`}
          testID="workbench-approval"
        >
          <DensityIcon icon={ShieldQuestion} size="sm" color="statusWarning" />
          <Text style={styles.noticeCount}>{pending}</Text>
        </View>
      )}
      {unread > 0 && (
        <View
          style={styles.notice}
          role="status"
          accessibilityLabel={`${t("sidebar.view.unreadReplies")}: ${unread}`}
          testID="workbench-unread"
        >
          <DensityIcon icon={MessageCircle} size="sm" color="accent" />
          <Text style={styles.noticeCount}>{unread}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    height: barHeight,
    backgroundColor: theme.colors.surfaceWorkbenchShell,
  },
  switcher: {
    justifyContent: "center",
    alignItems: "center",
    width: bySizing({ touch: 44, pointer: 36 }),
    height: bySizing({ touch: 44, pointer: 36 }),
    borderRadius: theme.borderRadius.md,
  },
  newTab: { marginLeft: tabFoot },
  scroller: { flex: 1, minWidth: 0, alignSelf: "stretch" },
  tabThumb: {
    position: "absolute",
    top: 0,
    left: 0,
    height: WEB_SCROLLBAR_SIZE_PX - 4,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.foregroundExtraMuted,
  },
  tabs: { alignItems: "center", paddingLeft: tabFoot },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    height: barHeight,
    paddingTop: theme.spacing[0.5],
    paddingRight: theme.spacing[1.5],
  },
  tabSurface: {
    position: "absolute",
    top: theme.spacing[1],
    bottom: theme.spacing[0.5],
    left: 0,
    right: 0,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    backgroundColor: theme.colors.surfaceWorkbench,
  },
  notices: { flexDirection: "row", alignItems: "center", gap: theme.spacing[1] },
  notice: { flexDirection: "row", alignItems: "center", gap: theme.spacing[0.5] },
  noticeCount: { fontSize: theme.fontSize.sm, color: theme.colors.foreground },
  tip: { fontSize: theme.fontSize.sm, color: theme.colors.foreground },
  compactButton: {
    height: "100%",
    flexDirection: "row",
    gap: theme.spacing[1],
    minWidth: 46,
    maxWidth: 160,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: theme.spacing[1.5],
    borderRadius: theme.borderRadius.md,
  },
  tabButton: {
    height: "100%",
    minWidth: 92,
    maxWidth: 200,
    paddingLeft: theme.spacing[3],
    paddingRight: theme.spacing[2],
    borderRadius: theme.borderRadius.md,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  tabText: {
    flexShrink: 1,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.control,
    fontWeight: "500",
  },
  activeText: { color: theme.colors.foreground, fontWeight: "600" },
  highlight: { backgroundColor: theme.colors.interactionHighlight },
}));
