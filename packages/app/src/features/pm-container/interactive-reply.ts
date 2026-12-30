import type { InstalledPlugin } from "@/plugins/types";
import type { TimelineItemTransform } from "@/plugins/timeline/model";
import { transformTimelineItem } from "@/plugins/timeline/model";

// A generic Markdown transformer consumes the whole source item. For Dovspace's
// explicit card languages only, let the card parser decide before generic Markdown.
// It can still decline examples in quoted code, malformed fences and plain replies.
const cardFence = /^(?:`{3,}|~{3,})(?:dovspace-ui|orca-ui|intelligent-ui)[ \t]*\r?$/im;

export function conversationTransform(
  plugins: InstalledPlugin[],
  ownsReply = false,
): TimelineItemTransform {
  const ui = plugins.find((plugin) => plugin.id === "dovspace-intelligent-ui");
  const owner = ui ? [ui] : [];
  const others = plugins.filter((plugin) => plugin !== ui);
  return (input) => {
    // Project proposals need the original text, before a Markdown transformer
    // can turn a single reply into several independently rendered fragments.
    if (ownsReply && input.item.type === "assistant_message") return undefined;
    if (
      ui &&
      others.length &&
      input.item.type === "assistant_message" &&
      cardFence.test(input.item.text)
    ) {
      const result = transformTimelineItem({ ...input, plugins: owner });
      if (result !== undefined) return result;
      return transformTimelineItem({ ...input, plugins: others });
    }
    return transformTimelineItem({ ...input, plugins });
  };
}
