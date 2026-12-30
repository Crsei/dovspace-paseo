import { ArrowUpRight, PanelRightOpen, X } from "lucide-react-native";
import { useCallback, useState, type SyntheticEvent } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { DensityIcon } from "@/components/ui/density-icon";
import { ToolbarButton } from "@/components/ui/pane-content-toolbar";
import { ThemedPmThemeSync } from "./index.web";
import { openPmPage } from "./navigate";
import { canAskFromPage, type PageSource, type PageAsideProps } from "./page-chat";
import { useWorkbenchNavigation, useWorkbenchPages } from "./page-store";

export function PageAside({
  serverId,
  tab,
  focused,
  compact,
  focusMode,
  explorerOpen,
}: PageAsideProps) {
  if (!focused || compact || focusMode || explorerOpen || tab?.target.kind !== "agent") return null;
  return <LinkedPage serverId={serverId} agentId={tab.target.agentId} />;
}

function LinkedPage({ serverId, agentId }: { serverId: string; agentId: string }) {
  const integrated = useWorkbenchNavigation();
  const chat = useWorkbenchPages((s) =>
    s.pageChats.find((c) => c.serverId === serverId && c.agentId === agentId),
  );
  const memberships = useWorkbenchPages((s) => s.memberships);
  if (!integrated || !chat || !canAskFromPage(chat.source.path, memberships)) return null;
  return <SourcePanel key={chat.agentId} source={chat.source} />;
}

const frameStyle = { flex: 1, width: "100%", minHeight: 0, border: "none" };
function SourcePanel({ source }: { source: PageSource }) {
  const { i18n } = useTranslation();
  const zh = i18n.language === "zh-CN";
  const [collapsed, setCollapsed] = useState(false);
  const [document, setDocument] = useState<Document | null>(null);
  const title = (zh ? "来源页面 · " : "Source page · ") + source.title;
  const expand = useCallback(() => setCollapsed(false), []);
  const collapse = useCallback(() => {
    setCollapsed(true);
    setDocument(null);
  }, []);
  const show = useCallback(() => openPmPage(source.path), [source.path]);
  const loaded = useCallback(
    (event: SyntheticEvent<HTMLIFrameElement>) => setDocument(event.currentTarget.contentDocument),
    [],
  );
  if (collapsed)
    return (
      <View style={styles.collapsed}>
        <ToolbarButton label={title} testID="pm-source-expand" onPress={expand}>
          <DensityIcon icon={PanelRightOpen} size="md" color="foregroundMuted" />
        </ToolbarButton>
      </View>
    );
  return (
    <View style={styles.aside} testID="pm-source-panel">
      <View style={styles.header}>
        <Text numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        <ToolbarButton
          label={zh ? "返回来源页面" : "Return to source page"}
          testID="pm-source-open"
          onPress={show}
        >
          <DensityIcon icon={ArrowUpRight} size="md" color="foregroundMuted" />
        </ToolbarButton>
        <ToolbarButton
          label={zh ? "收起来源页面" : "Collapse source page"}
          testID="pm-source-collapse"
          onPress={collapse}
        >
          <DensityIcon icon={X} size="md" color="foregroundMuted" />
        </ToolbarButton>
      </View>
      {/* eslint-disable eslint-plugin-react/iframe-missing-sandbox -- The same trusted PM app needs scripts and its same-origin HttpOnly session. */}
      <iframe
        title={title}
        src={source.path}
        data-pm-theme="paseo"
        data-pm-navigation="tabs"
        data-pm-locale={zh ? "zh-CN" : "en"}
        style={frameStyle}
        sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals"
        onLoad={loaded}
      />
      {/* eslint-enable eslint-plugin-react/iframe-missing-sandbox */}
      {document && <ThemedPmThemeSync documentElement={document.documentElement} />}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  aside: {
    width: "38%",
    maxWidth: 620,
    minHeight: 0,
    borderLeftWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface0,
  },
  collapsed: { padding: theme.spacing[1], borderLeftWidth: 1, borderColor: theme.colors.border },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    paddingHorizontal: theme.spacing[2],
    minHeight: 40,
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
  },
  title: {
    flex: 1,
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
  },
}));
