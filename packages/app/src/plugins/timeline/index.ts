import { AssistantPresentation } from "@/agent-stream/assistant-presentation";
import { useContext, useMemo } from "react";
import { useInstalledPlugins } from "../registry";
import type { TimelineItemTransform } from "./model";
import { conversationTransform } from "@/features/pm-container/interactive-reply";

export type { InstalledPluginTimelineItem, TimelineItemTransform } from "./model";
export { PluginTimelineItemView } from "./view";

export function useInstalledTimelineTransform(serverId: string): TimelineItemTransform {
  const ownsReply = useContext(AssistantPresentation) !== null;
  const installed = useInstalledPlugins();
  const plugins = useMemo(
    () => installed.filter((plugin) => plugin.serverId === serverId),
    [installed, serverId],
  );
  return useMemo(() => conversationTransform(plugins, ownsReply), [plugins, ownsReply]);
}
