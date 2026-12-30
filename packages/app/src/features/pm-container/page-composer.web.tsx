import { RepairSessions } from "./repair-sessions.web";
import { router } from "expo-router";
import { ArrowUpRight, Check, FileText, Sparkle, X } from "lucide-react-native";
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import {
  buildDraftWorkspaceAttachmentScopeKey,
  useWorkspaceAttachmentsStore,
} from "@/attachments/workspace-attachments-store";
import { Button } from "@/components/ui/button";
import { DensityIcon } from "@/components/ui/density-icon";
import { FloatingActionButton } from "@/components/ui/floating-action-button";
import { ToolbarButton } from "@/components/ui/pane-content-toolbar";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SelectField } from "@/components/ui/select-field";
import { WorkspaceDraftComposer } from "@/composer/draft/workspace-tab";
import { ComposerEditingSession, useComposerFullscreen } from "@/composer/editing-session";
import { useIsCompactFormFactor } from "@/constants/layout";
import { useDirectoryDemand } from "@/hooks/use-directory-demand";
import { getStatusBucketLabel } from "@/hooks/sidebar-status-view-model";
import { deriveSidebarStateBucket } from "@/utils/sidebar-agent-state";
import { useSessionStore } from "@/stores/session-store";
import { useStoreWithEqualityFn } from "zustand/traditional";
import { workspaceEqualityFns } from "@/stores/session-store-hooks/selectors";
import { useHosts, useHostRuntimeIsConnected } from "@/runtime/host-runtime";
import { useCreateFlowStore } from "@/stores/create-flow-store";
import { buildDraftStoreKey, generateDraftId } from "@/stores/draft-keys";
import { useDraftStore } from "@/stores/draft-store";
import { useLastWorkspaceSelection } from "@/stores/navigation-active-workspace-store";
import { useHasHydratedWorkspaces } from "@/stores/session-store-hooks";
import { buildNewWorkspaceRoute } from "@/utils/host-routes";
import { canAskFromPage, pageContext, type PageSource, type PageChat } from "./page-chat";
import { openPageChat } from "./host-navigation";
import { WorkbenchNavigationContext, useWorkbenchPages } from "./page-store";
import { pageLabel } from "./page-tabs";
import { parseTarget } from "./presentation/catalog";

type Destination = "chat" | "stay";

export function PageComposer({ path }: { path: string }) {
  const serverId = useContext(WorkbenchNavigationContext);
  const actorId = useWorkbenchPages((s) => s.actorId);
  const memberships = useWorkbenchPages((s) => s.memberships);
  const page = useWorkbenchPages((s) => s.pages.find((item) => item.id === s.activeId));
  const { i18n } = useTranslation();
  const source = useMemo(
    () => ({ path, title: page ? pageLabel(page, i18n.language) : "" }),
    [path, page, i18n.language],
  );
  if (
    !actorId ||
    !serverId ||
    page?.kind !== "pm" ||
    page.path !== path ||
    !canAskFromPage(path, memberships)
  )
    return null;

  return (
    <PagePrompt
      key={JSON.stringify([actorId, serverId, path])}
      serverId={serverId}
      actorId={actorId}
      source={source}
      zh={i18n.language === "zh-CN"}
    />
  );
}

interface PagePromptProps {
  serverId: string;
  actorId: string;
  source: PageSource;
  zh: boolean;
}

function releaseDraft(serverId: string, draftId: string) {
  useWorkspaceAttachmentsStore
    .getState()
    .clearWorkspaceAttachments({ scopeKey: buildDraftWorkspaceAttachmentScopeKey(draftId) });
  useCreateFlowStore.getState().clear({ draftId });
  const draftKey = buildDraftStoreKey({ serverId, agentId: draftId, draftId });
  queueMicrotask(() => {
    const store = useDraftStore.getState();
    store.clearDraftInput({ draftKey, lifecycle: "abandoned" });
    store.clearDraftMetadata({ draftKey });
  });
}

function PagePrompt({ serverId, actorId, source, zh }: PagePromptProps) {
  const compact = useIsCompactFormFactor();
  const [open, setOpen] = useState(false);
  const [draftId, setDraftId] = useState(generateDraftId);
  const [destination, setDestination] = useState<Destination>("chat");
  const [attach, setAttach] = useState(true);
  const [chosen, setChosen] = useState<string>();
  const [editing] = useState(() => new ComposerEditingSession());
  const fullscreen = useComposerFullscreen(editing);
  const pending = useCreateFlowStore((s) => s.pendingByDraftId[draftId]?.lifecycle === "active");
  const latest = useWorkbenchPages((s) =>
    s.pageChats.find((chat) => chat.serverId === serverId && chat.source.path === source.path),
  );
  const visible = useRef(false);
  useLayoutEffect(() => {
    visible.current = open;
    return () => {
      visible.current = false;
    };
  }, [open]);
  useEffect(() => () => releaseDraft(serverId, draftId), [draftId, serverId]);

  const close = useCallback(() => {
    visible.current = false;
    editing.setFullscreen(false);
    setOpen(false);
  }, [editing]);
  const created = useCallback(
    ({ id }: { id: string }) => {
      if (!chosen) return;
      const chat = { serverId, workspaceId: chosen, agentId: id, source };
      const show = visible.current && destination === "chat";
      const remembered = useWorkbenchPages.getState().rememberChat(actorId, chat);
      setDraftId(generateDraftId());
      close();
      if (show && remembered) openPageChat(chat);
    },
    [actorId, chosen, close, destination, serverId, source],
  );
  const show = useCallback(() => setOpen(true), []);
  const toggle = useCallback(() => setAttach((value) => !value), []);
  const last = useCallback(() => {
    if (latest) openPageChat(latest);
  }, [latest]);
  const bottomInset = parseTarget(source.path) ? 44 : 0;
  const label = zh ? "问智能体" : "Ask Agent";
  if (!open)
    return (
      <>
        {latest && (
          <PageChatStatus
            chat={latest}
            onPress={last}
            bottomInset={bottomInset}
            compact={compact}
            zh={zh}
          />
        )}
        <FloatingActionButton
          icon={Sparkle}
          testID="pm-ask"
          accessibilityLabel={label}
          label={compact ? undefined : label}
          onPress={show}
          bottomInset={bottomInset}
        />
      </>
    );
  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      <View testID="pm-page-composer" style={[styles.card, fullscreen && styles.fullscreen]}>
        {!fullscreen && (
          <View style={styles.header}>
            <DensityIcon icon={Sparkle} color="accent" size="md" />
            <Text style={styles.title}>{label}</Text>
            <View style={styles.spacer} />
            {latest && (
              <Button
                size="sm"
                variant="ghost"
                leftIcon={ArrowUpRight}
                testID="pm-last-chat"
                onPress={last}
              >
                {zh ? "上次对话" : "Last chat"}
              </Button>
            )}
            <ToolbarButton
              testID="pm-ask-close"
              label={zh ? "收起输入框" : "Close composer"}
              onPress={close}
            >
              <DensityIcon icon={X} size="md" color="foregroundMuted" />
            </ToolbarButton>
          </View>
        )}
        {!fullscreen && (
          <View style={styles.row}>
            <ToolbarButton
              selected={attach}
              disabled={pending}
              testID="pm-ask-context"
              onPress={toggle}
              label={zh ? "附上页面标题和路径" : "Include page title and path"}
              style={styles.source}
            >
              <DensityIcon
                icon={attach ? Check : FileText}
                size="sm"
                color={attach ? "accent" : "foregroundMuted"}
              />
              <Text numberOfLines={1} style={[styles.label, attach && styles.selected]}>
                {source.title}
              </Text>
            </ToolbarButton>
            <SegmentedControl<Destination>
              size="sm"
              value={destination}
              onValueChange={setDestination}
              options={[
                {
                  value: "chat",
                  label: zh ? "进入对话" : "Open chat",
                  disabled: pending,
                  testID: "pm-ask-chat",
                },
                {
                  value: "stay",
                  label: zh ? "后台运行" : "Run in background",
                  disabled: pending,
                  testID: "pm-ask-stay",
                },
              ]}
            />
          </View>
        )}
        {!fullscreen && (
          <RepairSessions path={source.path} actorId={actorId} serverId={serverId} zh={zh} />
        )}
        <PageEditor
          serverId={serverId}
          zh={zh}
          draftId={draftId}
          chosen={chosen}
          choose={setChosen}
          pending={pending}
          editing={editing}
          fullscreen={fullscreen}
          source={attach ? source : undefined}
          onCreated={created}
        />
      </View>
    </View>
  );
}

function PageChatStatus({
  chat,
  onPress,
  bottomInset,
  compact,
  zh,
}: {
  chat: PageChat;
  onPress: () => void;
  bottomInset: number;
  compact: boolean;
  zh: boolean;
}) {
  const { t } = useTranslation();
  useDirectoryDemand(chat.serverId);
  const status = useSessionStore((s) => {
    const agent = s.sessions[chat.serverId]?.agents.get(chat.agentId);
    if (!agent || agent.archivedAt || agent.workspaceId !== chat.workspaceId) return null;
    return deriveSidebarStateBucket({
      ...agent,
      pendingPermissionCount: agent.pendingPermissions.length,
    });
  });
  if (!status) return null;
  const view = zh ? "查看对话" : "View chat";
  const label = status === "done" ? view : getStatusBucketLabel(status, t) + " · " + view;
  return (
    <View style={[styles.receipt, { bottom: bottomInset + 28, right: compact ? 82 : 144 }]}>
      <Button
        size="sm"
        variant="outline"
        leftIcon={ArrowUpRight}
        onPress={onPress}
        testID="pm-open-chat"
      >
        {label}
      </Button>
    </View>
  );
}

function PageEditor({
  serverId,
  zh,
  draftId,
  chosen,
  choose,
  pending,
  editing,
  fullscreen,
  source,
  onCreated,
}: {
  serverId: string;
  zh: boolean;
  draftId: string;
  chosen?: string;
  choose: (id: string) => void;
  pending: boolean;
  editing: ComposerEditingSession;
  fullscreen: boolean;
  source?: PageSource;
  onCreated: (result: { id: string }) => void;
}) {
  useDirectoryDemand(serverId);
  const isLoading = !useHasHydratedWorkspaces(serverId);
  const remembered = useLastWorkspaceSelection();
  const connected = useHostRuntimeIsConnected(serverId);
  const host = useHosts().find((h) => h.serverId === serverId);
  const options = useStoreWithEqualityFn(
    useSessionStore,
    (state) => {
      const rows = state.sessions[serverId]?.workspaces;
      if (!rows) return [];
      return Array.from(rows.values())
        .filter((w) => !w.background && !w.archivingAt && !!w.workspaceDirectory)
        .map((w) => {
          const name = w.projectCustomName || w.projectDisplayName;
          const label = w.title || w.gitRuntime?.currentBranch || w.name;
          return {
            id: w.id,
            value: w.id,
            label: label && label !== name ? name + " · " + label : name,
            description: w.workspaceDirectory,
          };
        });
    },
    workspaceEqualityFns.deep,
  );
  const current = options.find((item) => item.id === chosen);
  useEffect(() => {
    if (chosen || isLoading) return;
    const prior =
      remembered?.serverId === serverId && options.find((w) => w.id === remembered.workspaceId);
    if (prior) choose(prior.id);
    else if (options.length === 1) choose(options[0]!.id);
  }, [choose, chosen, isLoading, options, remembered, serverId]);
  const attach = useCallback(() => pageContext(source!), [source]);
  const createWorkspace = useCallback(
    () => router.push(buildNewWorkspaceRoute({ serverId })),
    [serverId],
  );
  const title = zh ? "选择 Agent 工作区" : "Choose an Agent workspace";
  if (!connected)
    return (
      <Text style={styles.warning} role="alert">
        {zh ? "请重新连接主机后发送。" : "Reconnect the host to send."}
      </Text>
    );
  if (!options.length && !isLoading)
    return (
      <View style={styles.row}>
        <Text style={styles.label}>
          {zh ? "先选择 Agent 的工作目录。" : "Choose a working directory for Agent."}
        </Text>
        <Button size="sm" variant="outline" onPress={createWorkspace}>
          {zh ? "新建工作区" : "New workspace"}
        </Button>
      </View>
    );
  return (
    <>
      {!fullscreen && (
        <View style={styles.row}>
          <Text style={styles.label} numberOfLines={1}>
            {host?.label}
          </Text>
          <View style={styles.picker}>
            <SelectField
              field={false}
              label={title}
              placeholder={title}
              size="sm"
              value={current?.value ?? null}
              selectedDisplay={current ?? null}
              options={options}
              onChange={choose}
              searchable={options.length > 5}
              disabled={pending}
              loading={isLoading}
              emptyText={title}
              triggerTestID="pm-ask-workspace"
            />
          </View>
        </View>
      )}
      {current && (
        <WorkspaceDraftComposer
          key={current.value}
          serverId={serverId}
          workspaceId={current.value}
          draftId={draftId}
          tabId={draftId}
          isPaneFocused
          outsideWorkspacePanels
          editingSession={editing}
          onCreated={onCreated}
          placeholder={zh ? "想让智能体做什么？" : "What should Agent do?"}
          getContextAttachment={source ? attach : undefined}
        />
      )}
    </>
  );
}
const styles = StyleSheet.create((theme) => ({
  receipt: { position: "absolute", maxWidth: "65%" },
  overlay: {
    position: "absolute",
    inset: 0,
    alignItems: "center",
    justifyContent: "flex-end",
    padding: theme.spacing[2],
  },
  card: {
    width: "100%",
    maxWidth: 720,
    borderRadius: theme.borderRadius.xl,
    borderWidth: theme.borderWidth[1],
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface0,
    paddingTop: theme.spacing[2],
    paddingBottom: theme.spacing[4],
    gap: theme.spacing[2],
    ...theme.shadow.lg,
    flexShrink: 1,
  },
  fullscreen: { flex: 1, maxWidth: "100%", paddingVertical: 0 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing[4],
    gap: theme.spacing[2],
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing[4],
    gap: theme.spacing[2],
    flexWrap: "wrap",
  },
  title: {
    fontWeight: theme.fontWeight.medium,
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
  },
  spacer: { flex: 1 },
  source: {
    flexDirection: "row",
    width: "auto",
    maxWidth: "100%",
    paddingHorizontal: theme.spacing[2],
    gap: theme.spacing[1],
    flexShrink: 1,
  },
  picker: { flex: 1, minWidth: 150 },
  selected: { color: theme.colors.accent },
  label: { fontSize: theme.fontSize.sm, color: theme.colors.foregroundMuted, flexShrink: 1 },
  warning: {
    paddingHorizontal: theme.spacing[4],
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.base,
  },
}));
