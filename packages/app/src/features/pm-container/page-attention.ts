export interface PageAgentState {
  archivedAt?: unknown;
  background?: boolean;
  pendingPermissions: readonly unknown[];
  requiresAttention?: boolean;
  attentionReason?: string | null;
}

export function pageAttention(agents?: Iterable<PageAgentState>) {
  let pending = 0;
  let unread = 0;
  if (agents) {
    for (const agent of agents) {
      if (agent.archivedAt || agent.background) continue;
      if (agent.pendingPermissions.length || agent.attentionReason === "permission") pending++;
      else if (agent.requiresAttention) unread++;
    }
  }
  return { pending, unread };
}
