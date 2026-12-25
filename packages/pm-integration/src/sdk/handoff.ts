import type { Bookmark, Scope } from "./timeline.js";
import { digest, requireSdk, taskIds } from "./task.js";

export interface Saved {
  scope: Scope;
  at: string;
  tasks: Bookmark[];
}
export const handoffHeader = "Dovspace SDK handoff v1\n```json\n";

function cleanTask(mark: Bookmark) {
  requireSdk(
    typeof mark.revision === "string" &&
      /^[a-f0-9]{64}$/.test(mark.revision) &&
      typeof mark.head === "string" &&
      /^\d{1,19}$/.test(mark.head),
    "INVALID_HANDOFF",
  );
  const comments: Record<string, number> = {};
  for (const [id, version] of Object.entries(mark.comments)) {
    requireSdk(
      /^[a-f0-9-]{36}$/.test(id) && Number.isSafeInteger(version) && version > 0,
      "INVALID_HANDOFF",
    );
    comments[id] = version;
  }
  const checks: Record<string, boolean> = {};
  for (const [id, checked] of Object.entries(mark.checks)) {
    requireSdk(/^check-[a-f0-9]{20}$/.test(id) && typeof checked === "boolean", "INVALID_HANDOFF");
    checks[id] = checked;
  }
  return { id: mark.id, revision: mark.revision, head: mark.head, comments, checks };
}

export function handoffContent(saved: Saved, scope: Scope, anchor: string) {
  const { actorId, workspaceId, projectId } = scope;
  requireSdk(
    saved.scope.actorId === actorId &&
      saved.scope.workspaceId === workspaceId &&
      saved.scope.projectId === projectId,
    "CHECKPOINT_SCOPE_CHANGED",
  );
  const ids = taskIds(saved.tasks.map((row) => row.id));
  requireSdk(
    ids.includes(anchor) &&
      ids.length === saved.tasks.length &&
      typeof saved.at === "string" &&
      new Date(saved.at).toISOString() === saved.at,
    "INVALID_HANDOFF",
  );
  const payload = { workspaceId, projectId, at: saved.at, tasks: saved.tasks.map(cleanTask) };
  const content = handoffHeader + JSON.stringify(payload) + "\n```";
  requireSdk(content.length <= 16000, "HANDOFF_TOO_LARGE");
  return content;
}

export interface HandoffRef {
  taskId: string;
  commentId: string;
  authorId: string;
  digest: string;
}
export function parseHandoff(content: string, scope: Scope, ref: HandoffRef): Saved {
  requireSdk(
    digest(content) === ref.digest &&
      content.startsWith(handoffHeader) &&
      content.endsWith("\n```"),
    "HANDOFF_CHANGED",
  );
  const value = JSON.parse(content.slice(handoffHeader.length, -4));
  const result = { scope, at: value.at, tasks: value.tasks };
  requireSdk(handoffContent(result, scope, ref.taskId) === content, "INVALID_HANDOFF");
  return result;
}
