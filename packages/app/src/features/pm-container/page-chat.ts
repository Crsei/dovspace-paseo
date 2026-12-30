import { z } from "zod";
import type { ComposerContextAttachment } from "@/composer/types";
import { isPmPagePath, safeLocation } from "./links";
import type { PmMembership } from "./session";

export const pageChat = z.object({
  serverId: z.string().min(1),
  workspaceId: z.string().min(1),
  agentId: z.string().min(1),
  source: z.object({ title: z.string(), path: z.string() }),
});
export type PageChat = z.infer<typeof pageChat>;
export type PageSource = PageChat["source"];

const workPages = new Set([
  "home",
  "projects",
  "issues",
  "entities",
  "documents",
  "notifications",
  "members",
  "views",
  "dashboard",
  "whiteboard",
]);

export function canAskFromPage(path: string, memberships: readonly PmMembership[]) {
  if (!isPmPagePath(path) || !safeLocation(path)) return false;
  const [, , workspaceId, section, id] = path.split(/[?#]/, 1)[0]!.split("/");
  if (!section || !workPages.has(section)) return false;
  const membership = memberships.find((m) => m.id === workspaceId);
  if (!membership?.capabilities.includes("domain.read")) return false;
  if (membership.projectIds === null) return true;
  if (section === "entities") return false;
  return section !== "projects" || !id || membership.projectIds.includes(id);
}

// The full URL is a local return address. Never send filters, fragment text,
// page contents or browser credentials with the user's message.
export function pageContext({ title, path }: PageSource): ComposerContextAttachment {
  return {
    type: "text",
    mimeType: "text/plain",
    title,
    text: "PM · " + title + "\n" + path.split(/[?#]/, 1)[0],
  };
}

export function rememberPageChat(chats: readonly PageChat[], chat: PageChat) {
  const rest = chats.filter(
    (old) => old.serverId !== chat.serverId || old.agentId !== chat.agentId,
  );
  return [chat, ...rest.slice(0, 19)];
}

export interface PageAsideProps {
  serverId: string;
  tab: import("@/screens/workspace/workspace-tabs-types").WorkspaceTabDescriptor | null;
  focused: boolean;
  compact: boolean;
  focusMode: boolean;
  explorerOpen: boolean;
}
