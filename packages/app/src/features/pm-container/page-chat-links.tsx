import { FileText, Sparkle } from "lucide-react-native";
import { useCallback, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { SidebarHeaderRow } from "@/components/sidebar/sidebar-header-row";
import { getFocusedAgent, subscribeFocusedAgent } from "@/plugins/focused-agent";
import { useSessionStore } from "@/stores/session-store";
import { openPageChat } from "./host-navigation";
import { openPmPage } from "./navigate";
import { canAskFromPage, type PageChat } from "./page-chat";
import { useWorkbenchPages } from "./page-store";

export function PageChatLinks({ onBeforeNavigate }: { onBeforeNavigate?: () => void }) {
  const chats = useWorkbenchPages((s) => s.pageChats);
  const active = useWorkbenchPages((s) => s.activeId === "agent");
  const memberships = useWorkbenchPages((s) => s.memberships);
  const focused = useSyncExternalStore(subscribeFocusedAgent, getFocusedAgent, getFocusedAgent);
  const { i18n } = useTranslation();

  const zh = i18n.language === "zh-CN";
  const readable = chats.filter((chat) => canAskFromPage(chat.source.path, memberships));
  const current = readable.find(
    (chat) => chat.serverId === focused?.serverId && chat.agentId === focused.agentId,
  );
  const showSource = useCallback(() => {
    if (!current) return;
    onBeforeNavigate?.();
    openPmPage(current.source.path);
  }, [current, onBeforeNavigate]);
  if (!active || !readable.length) return null;
  return (
    <>
      {current && (
        <SidebarHeaderRow
          variant="compact"
          testID="pm-source-link"
          icon={FileText}
          label={(zh ? "来源页面 · " : "Source page · ") + current.source.title}
          onPress={showSource}
        />
      )}
      {readable
        .filter((chat) => chat !== current)
        .slice(0, 3)
        .map((chat) => (
          <RecentConversation
            key={chat.serverId + ":" + chat.agentId}
            chat={chat}
            onBeforeNavigate={onBeforeNavigate}
          />
        ))}
    </>
  );
}

function RecentConversation({
  chat,
  onBeforeNavigate,
}: {
  chat: PageChat;
  onBeforeNavigate?: () => void;
}) {
  const agent = useSessionStore((s) => s.sessions[chat.serverId]?.agents.get(chat.agentId));
  const open = useCallback(() => {
    onBeforeNavigate?.();
    openPageChat(chat);
  }, [chat, onBeforeNavigate]);
  if (!agent || agent.archivedAt || agent.workspaceId !== chat.workspaceId) return null;
  return (
    <SidebarHeaderRow
      variant="compact"
      icon={Sparkle}
      testID={"pm-recent-chat-" + chat.agentId}
      label={chat.source.title + " · " + (agent.title || "Agent")}
      onPress={open}
    />
  );
}
