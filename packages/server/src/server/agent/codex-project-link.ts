import type { AgentProvider, AgentPersistenceHandle } from "./agent-sdk-types.js";
import type { StoredAgentRecord } from "./agent-storage.js";

export interface ProviderImport {
  provider: AgentProvider;
  providerHandleId: string;
  cwd: string;
  workspaceId: string;
  labels?: Record<string, string>;
  codexLink?: { title: string | null; archivedId?: string };
}

export function isCodexLink(handle: AgentPersistenceHandle | null | undefined): boolean {
  return handle?.provider === "codex" && handle.metadata?.codexProjectLink === true;
}

function linkTitle(title: string | null) {
  return title?.trim().slice(0, 240) || null;
}

// Persist the native handle just like any other agent. No managed runtime, copy
// of the conversation, or native mutation is needed to populate the sidebar.
export function buildCodexLinkRecord(
  input: ProviderImport,
  id: string,
  previous: StoredAgentRecord | null,
): StoredAgentRecord {
  const { providerHandleId: sessionId, provider, cwd, workspaceId, codexLink } = input;
  if (provider !== "codex" || !codexLink || !sessionId) throw new Error("Invalid Codex link");
  if (
    previous &&
    (!previous.archivedAt ||
      previous.provider !== provider ||
      previous.persistence?.sessionId !== sessionId ||
      previous.id !== codexLink.archivedId)
  ) {
    throw new Error("Codex session changed since selection");
  }
  const now = new Date().toISOString();
  return {
    ...previous,
    id,
    provider,
    cwd,
    workspaceId,
    title: previous?.title ?? linkTitle(codexLink.title),
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    lastActivityAt: now,
    archivedAt: null,
    lastStatus: "closed",
    resumeOnStartup: false,
    labels: { ...previous?.labels, ...input.labels },
    metadata: previous?.metadata ?? {},
    persistence: {
      provider,
      sessionId,
      nativeHandle: sessionId,
      metadata: { ...previous?.persistence?.metadata, cwd, codexProjectLink: true },
    },
  };
}
