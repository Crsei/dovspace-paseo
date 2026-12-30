import { Box } from "lucide-react-native";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { I18nextProvider } from "react-i18next";
import { Text, View } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import {
  buildDraftWorkspaceAttachmentScopeKey,
  useWorkspaceAttachmentsStore,
} from "@/attachments/workspace-attachments-store";
import { AssistantPresentation } from "@/agent-stream/assistant-presentation";
import { RetainedPanel } from "@/components/retained-panel";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { ComposerEditingSession } from "@/composer/editing-session";
import type { ComposerContextAttachment } from "@/composer/types";
import { i18n } from "@/i18n/i18next";
import { HostedAgentConversation } from "@/panels/agent-panel";
import { createPaneFocusContextValue, PaneFocusProvider } from "@/panels/pane-context";
import { useHostRuntimeClient, useHostRuntimeIsConnected } from "@/runtime/host-runtime";
import { useCreateFlowStore } from "@/stores/create-flow-store";
import { buildDraftStoreKey, generateDraftId } from "@/stores/draft-keys";
import { useDraftStore } from "@/stores/draft-store";
import {
  useActiveWorkspaceSelection,
  useIsLastWorkspaceSelectionHydrated,
  useLastWorkspaceSelection,
  type ActiveWorkspaceSelection,
} from "@/stores/navigation-active-workspace-store";
import {
  selectAgentTimelineTurnPresentation,
  useSessionStore,
  type SessionState,
} from "@/stores/session-store";
import { useHasHydratedWorkspaces, useWorkspaceFields } from "@/stores/session-store-hooks";
import type { StreamItem } from "@/types/stream";
import type { WorkspaceTabTarget } from "@/workspace-tabs/model";
import { ProjectReplies } from "./project-replies";
import { ProductReplyMessage } from "./product-reply-message";

interface ProjectAgentConversationProps {
  visible: boolean;
  productChange?: boolean;
  homeLayout?: boolean;
  en: boolean;
  getDraftContext: () => string;
  onReply: (text: string, turn: string) => void;
  onHide: () => void;
}

type Target = Extract<WorkspaceTabTarget, { kind: "draft" | "agent" }>;

export function ProjectAgentConversation(props: ProjectAgentConversationProps) {
  const current = useActiveWorkspaceSelection();
  const remembered = useLastWorkspaceSelection();
  const hydrated = useIsLastWorkspaceSelectionHydrated();
  const candidate = current ?? remembered;
  // A host/workspace change elsewhere must not re-home a live project conversation.
  const [workspace, setWorkspace] = useState(candidate);
  if (!workspace && candidate) setWorkspace(candidate);
  return (
    <RetainedPanel active={props.visible} style={styles.root}>
      {workspace ? (
        <WorkspaceConversation {...props} workspace={workspace} />
      ) : (
        <Recovery
          en={props.en}
          onHide={props.onHide}
          loading={!hydrated}
          message={
            props.en
              ? "Open Agent, select a Paseo workspace, then return here to start the conversation."
              : "请先在「智能体」中选择一个 Paseo 工作区，再回来开始对话。"
          }
        />
      )}
    </RetainedPanel>
  );
}

function WorkspaceConversation({
  workspace,
  visible,
  productChange,
  homeLayout,
  en,
  getDraftContext,
  onReply,
  onHide,
}: ProjectAgentConversationProps & { workspace: ActiveWorkspaceSelection }) {
  const { serverId, workspaceId } = workspace;
  const [draftId] = useState(generateDraftId);
  const [target, setTarget] = useState<Target>(() => ({ kind: "draft", draftId }));
  const [editingSession] = useState(() => new ComposerEditingSession());
  const agentId = target.kind === "agent" ? target.agentId : null;
  const connected = useHostRuntimeIsConnected(serverId);
  const hydrated = useHasHydratedWorkspaces(serverId);
  const directory = useWorkspaceFields(serverId, workspaceId, (w) => w.workspaceDirectory);
  const supportsBackground = useSessionStore(
    (s) => s.sessions[serverId]?.serverInfo?.features?.backgroundAgents,
  );
  const draftKey = buildDraftStoreKey({ serverId, agentId: draftId, draftId });
  const replyDraftKey = buildDraftStoreKey({
    serverId,
    agentId: draftId,
    draftId: `${draftId}:reply`,
  });
  useProjectTimeline({ serverId, agentId, draftId, onReply });

  useEffect(
    () => () => {
      useWorkspaceAttachmentsStore
        .getState()
        .clearWorkspaceAttachments({ scopeKey: buildDraftWorkspaceAttachmentScopeKey(draftId) });
      useCreateFlowStore.getState().clear({ draftId });
      // The editor flushes its last keystrokes in its unmount cleanup.
      queueMicrotask(() => {
        clearEditorDraft(draftKey);
        clearEditorDraft(replyDraftKey);
      });
    },
    [draftId, draftKey, replyDraftKey],
  );

  const choosePrompt = useCallback(
    (text: string) => {
      useDraftStore.getState().replaceDraftText({ draftKey, text });
      editingSession.focus();
    },
    [draftKey, editingSession],
  );
  const draftCopy = productChange ? changeCopy : projectCopy;
  const copy = (homeLayout ? layoutCopy : draftCopy)[en ? "en" : "zh"];
  const getContextAttachment = useCallback(
    (): ComposerContextAttachment => ({
      type: "text",
      mimeType: "text/plain",
      title: copy.attachment,
      text: getDraftContext(),
    }),
    [copy, getDraftContext],
  );
  const host = useMemo(
    () => ({
      host: "standalone" as const,
      workspaceId,
      tabId: draftId,
      retargetCurrentTab: setTarget,
      emptyState: <ProjectPrompts copy={copy} onChoose={choosePrompt} />,
      editingSession,
      replyDraftKey,
      getContextAttachment,
      placeholder: copy.placeholder,
    }),
    [workspaceId, draftId, copy, choosePrompt, editingSession, replyDraftKey, getContextAttachment],
  );
  // PM supports Chinese and English. Its English fallback must not change the host locale.
  const conversationI18n = useMemo(
    () => i18n.cloneInstance({ lng: en ? "en" : "zh-CN", initAsync: false }),
    [en],
  );
  const focus = useMemo(
    () =>
      createPaneFocusContextValue({
        isWorkspaceFocused: visible,
        isPaneFocused: visible,
        onFocusPane: () => editingSession.focus(),
      }),
    [visible, editingSession],
  );

  if (!agentId) {
    let message: string | undefined;
    if (!connected)
      message = en
        ? "Reconnect your Paseo host to use the project agent."
        : "请重新连接 Paseo 主机后使用项目智能体。";
    else if (!hydrated) return <Recovery en={en} onHide={onHide} loading />;
    else if (!directory)
      message = en
        ? "This Paseo workspace is unavailable. Choose an active workspace in Agent, then reopen this conversation."
        : "此 Paseo 工作区不可用。请在「智能体」中选择可用工作区，再重新打开对话。";
    else if (!supportsBackground)
      message = en
        ? "Update your Paseo host to use a separate project conversation."
        : "请更新 Paseo 主机以使用独立的项目对话。";
    if (message) return <Recovery en={en} message={message} onHide={onHide} />;
  }
  return (
    <I18nextProvider i18n={conversationI18n}>
      <PaneFocusProvider value={focus}>
        <AssistantPresentation.Provider value={productChange ? ProductReplyMessage : null}>
          <HostedAgentConversation
            host={host}
            serverId={serverId}
            target={target}
            isPaneFocused={visible}
          />
        </AssistantPresentation.Provider>
      </PaneFocusProvider>
    </I18nextProvider>
  );
}

function clearEditorDraft(draftKey: string) {
  const drafts = useDraftStore.getState();
  drafts.clearDraftInput({ draftKey, lifecycle: "abandoned" });
  drafts.clearDraftMetadata({ draftKey });
}

function settledProjectTurn(session: SessionState, id: string) {
  const agent = session.agents.get(id) ?? session.agentDetails.get(id);
  if ((agent?.status !== "idle" && agent?.status !== "error") || agent.pendingPermissions.length)
    return null;
  if (
    !session.agentAuthoritativeHistoryApplied.get(id) ||
    session.agentTimelineHasNewer.get(id) ||
    session.agentStreamHead.get(id)?.length
  )
    return null;
  const turn = selectAgentTimelineTurnPresentation(session, id);
  if (turn.isActive || turn.isCancelling) return null;
  return agent.status === "error" || agent.lastError ? "failed" : "completed";
}

function useProjectTimeline({
  serverId,
  agentId,
  draftId,
  onReply,
}: {
  serverId: string;
  agentId: string | null;
  draftId: string;
  onReply: (text: string, turn: string) => void;
}) {
  const sync = useSessionStore((s) => s.sessions[serverId]?.viewedTimelineSync);
  const client = useHostRuntimeClient(serverId);
  useLayoutEffect(() => {
    if (!agentId || !sync) return;
    const source = `project-draft:${draftId}`;
    // Keep receiving the answer when the form temporarily hides the conversation. On close,
    // remove this source only; workspace tabs keep their own independent demand.
    sync.replaceVisibleAgentIds(source, [agentId], "source");
    return () => sync.replaceVisibleAgentIds(source, [], "source");
  }, [agentId, draftId, sync]);

  const onReplyRef = useRef(onReply);
  useLayoutEffect(() => {
    onReplyRef.current = onReply;
  }, [onReply]);
  const [replies] = useState(() => new ProjectReplies());
  useEffect(() => {
    if (!agentId || !client || !sync) return;
    const id = agentId;
    const unsubscribeEvents = client.on("agent_stream", ({ payload }) => {
      if (payload.agentId !== id) return;
      const event = payload.event;
      if (event.type === "turn_canceled" || event.type === "turn_failed") {
        replies.interrupt(
          event.turnId,
          useSessionStore.getState().sessions[serverId]?.agentStreamTail.get(id),
        );
      }
    });
    let previousRows: StreamItem[] | undefined;
    let disposed = false;
    let scheduled = false;
    function publishSettledReply() {
      scheduled = false;
      if (disposed) return;
      const session = useSessionStore.getState().sessions[serverId];
      const rows = session?.agentStreamTail.get(id);
      if (!session || !rows || rows === previousRows) return;
      const result = settledProjectTurn(session, id);
      if (!result || sync?.getAgentTimelineStatus(id) !== "ready") return;
      previousRows = rows;
      if (result === "failed") replies.interrupt(undefined, rows);
      replies.publish(rows, onReplyRef.current);
    }
    // The runtime flushes the stream before closing its turn. Read after the entire event
    // (including cancellation and status listeners), not during a store notification.
    function scheduleReply() {
      if (
        scheduled ||
        useSessionStore.getState().sessions[serverId]?.agentStreamTail.get(id) === previousRows
      )
        return;
      scheduled = true;
      queueMicrotask(publishSettledReply);
    }
    scheduleReply();
    const unsubscribeRows = useSessionStore.subscribe(scheduleReply);
    const unsubscribeSync = sync.subscribe(scheduleReply);
    return () => {
      disposed = true;
      unsubscribeRows();
      unsubscribeSync();
      unsubscribeEvents();
    };
  }, [agentId, serverId, client, sync, replies]);
}

const projectCopy = {
  en: {
    attachment: "Project draft",
    title: "Draft a new project",
    description: "Define the outcome, plan a timeline, and decide who should be involved.",
    placeholder: "Draft your project with Paseo…",
    prompts: [
      "Outline the scope",
      "Research customer requests",
      "Plan the timeline",
      "Choose the team",
    ],
  },
  zh: {
    attachment: "项目草稿",
    title: "起草新项目",
    description: "明确项目目标，规划时间线，并确定所需的团队成员。",
    placeholder: "和 Paseo 一起起草项目…",
    prompts: ["梳理项目范围", "分析客户需求", "规划时间线", "确定团队分工"],
  },
};
const layoutCopy = {
  en: {
    attachment: "Home components",
    title: "Arrange my home",
    description: "Describe your priorities. Preview the suggested layout before applying it.",
    placeholder: "What should come first?",
    prompts: [
      "Show attention first",
      "Focus on the selected project",
      "Put the Workbench result first, full width",
      "Hide sessions and show upcoming deadlines",
    ],
  },
  zh: {
    attachment: "首页可选组件",
    title: "编排我的首页",
    description: "说出你想先看到的内容，预览布局后再决定是否应用。",
    placeholder: "哪些内容放在最前面？",
    prompts: [
      "先看需要我处理的事项",
      "只看所选项目",
      "工作台成果通栏置顶",
      "隐藏会话，显示即将截止",
    ],
  },
};
const changeCopy = {
  en: {
    attachment: "Product change",
    title: "Product partner",
    description: "Discuss a change before you share a proposal.",
    placeholder: "What would you like to change?",
    prompts: [
      "Explain the trade-offs",
      "Compare two approaches",
      "What could break?",
      "How can I check the result?",
    ],
  },
  zh: {
    attachment: "需求变更",
    title: "产品伙伴",
    description: "先聊清楚你想改变的体验，再决定是否分享方案。",
    placeholder: "你想改变什么体验？",
    prompts: ["帮我理清取舍", "比较两种方案", "哪些地方可能受影响？", "我如何验证效果？"],
  },
};
const ProjectIcon = withUnistyles(Box, (theme) => ({ color: theme.colors.foregroundMuted }));
const ProjectSpinner = withUnistyles(LoadingSpinner, (theme) => ({
  color: theme.colors.foregroundMuted,
}));
function PromptChip({ prompt, onChoose }: { prompt: string; onChoose: (prompt: string) => void }) {
  const choose = useCallback(() => onChoose(prompt), [onChoose, prompt]);
  return (
    <Button size="sm" variant="outline" style={styles.chip} onPress={choose}>
      {prompt}
    </Button>
  );
}

function ProjectPrompts({
  copy,
  onChoose,
}: {
  copy: typeof projectCopy.en;
  onChoose: (prompt: string) => void;
}) {
  return (
    <View style={styles.center}>
      <ProjectIcon size={22} strokeWidth={1.5} />
      <Text style={styles.title}>{copy.title}</Text>
      <Text style={styles.description}>{copy.description}</Text>
      <View style={styles.prompts}>
        {copy.prompts.map((prompt) => (
          <PromptChip key={prompt} prompt={prompt} onChoose={onChoose} />
        ))}
      </View>
    </View>
  );
}
function Recovery({
  en,
  onHide,
  loading,
  message,
}: {
  en: boolean;
  onHide: () => void;
  loading?: boolean;
  message?: string;
}) {
  return (
    <View style={styles.center}>
      {loading ? <ProjectSpinner /> : <ProjectIcon size={22} />}
      <Text style={styles.description} accessibilityLiveRegion="polite">
        {message ?? (en ? "Loading your Paseo workspace…" : "正在加载 Paseo 工作区…")}
      </Text>
      <Button variant="outline" size="sm" onPress={onHide}>
        {en ? "Back to project" : "返回项目"}
      </Button>
    </View>
  );
}
const styles = StyleSheet.create((theme) => ({
  root: { width: "100%", height: "100%", minHeight: 0, backgroundColor: theme.colors.surface0 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: theme.spacing[4],
    gap: theme.spacing[3],
  },
  title: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.semibold,
    textAlign: "center",
  },
  description: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.base,
    textAlign: "center",
    maxWidth: 330,
  },
  prompts: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: theme.spacing[2],
    maxWidth: 390,
  },
  chip: { borderRadius: theme.borderRadius.full },
}));
