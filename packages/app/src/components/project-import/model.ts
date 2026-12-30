import type { FetchRecentProviderSessionEntry } from "@getpaseo/client/internal/daemon-client";
import type { SidebarProjectEntry } from "@/hooks/use-sidebar-workspaces-list";

export type SessionRow = FetchRecentProviderSessionEntry;
export function providerLabel(id: string, label?: string) {
  if (id === "claude" && (!label || label === "Claude")) return "Claude Code";
  return label || id;
}
export interface Directory {
  serverId: string;
  projectId: string;
  cwd: string;
  workspaceId?: string;
  name?: string;
}
export interface Source extends Directory {
  provider: string;
}

export function projectDirectories(project: SidebarProjectEntry): Directory[] {
  return project.hosts.flatMap(({ serverId, projectId, iconWorkingDir }) => {
    const result: Directory[] = [];
    for (const workspace of project.workspaces) {
      if (workspace.serverId !== serverId || !workspace.workspaceDirectory || workspace.background)
        continue;
      result.push({
        serverId,
        projectId,
        cwd: workspace.workspaceDirectory,
        workspaceId: workspace.workspaceId,
        name: workspace.name,
      });
    }
    if (iconWorkingDir && !result.some((row) => row.cwd === iconWorkingDir)) {
      result.unshift({ serverId, projectId, cwd: iconWorkingDir });
    }
    return result;
  });
}

export function directoryKey(directory: Directory): string {
  return JSON.stringify([
    directory.serverId,
    directory.projectId,
    directory.cwd,
    directory.workspaceId,
  ]);
}

export function sourceKey(source: Source): string {
  return JSON.stringify([source.serverId, source.projectId, source.cwd, source.provider]);
}

export function isBusy(row: SessionRow): boolean {
  return row.details?.state === "running" || row.details?.state === "unfinished";
}

export function isReadOnly(row: SessionRow): boolean {
  return isBusy(row) || row.details?.writerLocked === true;
}

// Linking never requests a writer. Keep a checked Codex thread selected
// when a new message arrives, even while the user is selecting other rows.
export function canImport(row: SessionRow): boolean {
  return row.providerId === "codex" || !isReadOnly(row);
}

export function selectionKey(row: SessionRow): string {
  return row.providerId === "codex" ? row.providerHandleId : row.lastActivityAt;
}

export function isWriterConflict(message?: string): boolean {
  return /already has an active writer/i.test(message ?? "");
}

export function reviewedRows(rows: SessionRow[], selection: ReadonlyMap<string, string>) {
  return rows.filter(
    (row) => canImport(row) && selectionKey(row) === selection.get(row.providerHandleId),
  );
}

export function selectRows(rows: SessionRow[]) {
  return new Map(rows.filter(canImport).map((row) => [row.providerHandleId, selectionKey(row)]));
}

export interface ImportResult {
  row: SessionRow;
  agent?: { id: string; cwd: string };
  error?: string;
}

// One request at a time. A lost reply is not a reason to replay a write.
export async function restoreBatch(
  rows: SessionRow[],
  restore: (row: SessionRow) => Promise<{ id: string; cwd: string }>,
  progress: (completed: number) => void,
  signal: AbortSignal,
): Promise<ImportResult[]> {
  const results: ImportResult[] = [];
  for (const row of rows) {
    if (signal.aborted) break;
    if (!canImport(row)) continue;
    try {
      const agent = await restore(row);
      results.push({ row, agent: { id: agent.id, cwd: agent.cwd } });
    } catch (error) {
      results.push({ row, error: error instanceof Error ? error.message : String(error) });
    }
    progress(results.length);
  }
  return results;
}
