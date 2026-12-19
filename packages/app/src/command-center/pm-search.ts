import { z } from "zod";
import type { PmMembership } from "@/features/pm-container/session";

export interface PmSearchEntry {
  kind: "project" | "work_item" | "document";
  id: string;
  title: string;
  projectId?: string;
  path: string;
}

const snapshot = z.object({
  files: z.array(
    z.object({
      id: z.string().min(1),
      stale: z.boolean().optional(),
      entity: z.object({
        entity: z.string(),
        project: z.string().optional(),
        title: z.string(),
        archived: z.boolean().optional(),
      }),
    }),
  ),
});

export function selectPmWorkspace(
  workspaces: readonly PmMembership[],
  path: string | undefined,
  saved: string | null,
) {
  const routeId = path?.split(/[/?#]/)[2]?.toLowerCase();
  return (
    workspaces.find((item) => item.id === routeId) ??
    workspaces.find((item) => item.id === saved?.toLowerCase()) ??
    (workspaces.length === 1 ? workspaces[0] : undefined)
  );
}

export function canReadPmWorkspace(workspace: PmMembership): boolean {
  return workspace.capabilities.includes("domain.read") && workspace.projectIds?.length !== 0;
}

/** Retain board filters on return, without carrying a task or draft from a previous page. */
export function pmCreateTaskPath(workspace: PmMembership, path: string | undefined) {
  const root = `/pm/${workspace.id}`;
  const fallback = `${root}/issues/new`;
  if (!path?.startsWith(`${root}/`)) return fallback;
  const page = path.slice(root.length).split(/[?#]/, 1)[0];
  const projectId = /^\/projects\/([A-Z][A-Z0-9]*-\d+)(?:\/|$)/.exec(page)?.[1];
  if (projectId && workspace.projectIds !== null && !workspace.projectIds.includes(projectId))
    return fallback;
  const base = projectId ? `${root}/projects/${projectId}` : root;
  const create = `${base}/issues/new`;
  return page === `${base.slice(root.length)}/issues`
    ? `${create}?${new URLSearchParams({ returnTo: path })}`
    : create;
}

/** Keep only searchable metadata. Never send a global query to PM or retain Markdown sources. */
export function pmSearchEntries(workspace: PmMembership, response: unknown): PmSearchEntry[] {
  if (!canReadPmWorkspace(workspace)) return [];
  const root = `/pm/${workspace.id}`;
  const projects = workspace.projectIds && new Set(workspace.projectIds);
  const entries: PmSearchEntry[] = [];
  for (const { id, stale, entity } of snapshot.parse(response).files) {
    const kind = entity.entity;
    if (
      stale ||
      entity.archived ||
      (kind !== "project" && kind !== "work_item" && kind !== "document")
    )
      continue;
    const projectId = kind === "project" ? id : entity.project;
    if (projects && (!projectId || !projects.has(projectId))) continue;
    const base = projectId ? `${root}/projects/${encodeURIComponent(projectId)}` : root;
    let path = base;
    if (kind === "document") {
      path = `${root}/documents?${new URLSearchParams({ workbench: "1", document: id })}`;
    } else if (kind === "work_item") {
      path = `${base}/entities/${encodeURIComponent(id)}`;
    }
    entries.push({ kind, id, title: entity.title || id, projectId, path });
  }
  return entries;
}
