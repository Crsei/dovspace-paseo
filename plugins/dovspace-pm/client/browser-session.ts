import type { PmProject, PmSession, PmWorkspace } from "../shared/contracts.js";
import { actorResponse, projectPage, workspacePage } from "../shared/directory.js";

interface Delivery {
  baseUrl: string;
  appOrigin: string;
  gatewayOrigin: string | null;
}

function loopback(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

export function sharesPmSession({ baseUrl, appOrigin, gatewayOrigin }: Delivery): boolean {
  const target = new URL(baseUrl);
  if (target.username || target.password || !/^https?:$/.test(target.protocol)) return false;
  if (target.origin === appOrigin) return true;
  if (!gatewayOrigin) return false;
  let gateway: URL;
  try {
    gateway = new URL(gatewayOrigin);
  } catch (error) {
    if (error instanceof TypeError) return false;
    throw error;
  }
  if (gateway.username || gateway.password) return false;
  if (target.origin === gateway.origin) return true;
  return (
    loopback(target.hostname) &&
    loopback(gateway.hostname) &&
    target.protocol === gateway.protocol &&
    target.port === gateway.port
  );
}

const workspacePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function workspaceKey(origin: string, actorId: string): string {
  return `pm.last-workspace.v1:${origin}:${actorId}`;
}

export function workspacePreference(value: string | null): string | null {
  return value && workspacePattern.test(value) ? value.toLowerCase() : null;
}

export function browserWorkspace(items: readonly PmWorkspace[], preference: string | null) {
  if (items.length === 1) return items[0];
  return items.find((item) => item.id.toLowerCase() === preference);
}

export type ReadPm = (path: string) => Promise<unknown>;

export async function browserSession(read: ReadPm): Promise<PmSession> {
  const { actor } = actorResponse.parse(await read("/auth/me"));
  return { configured: true, actor, error: null };
}

export async function browserWorkspaces(read: ReadPm) {
  return workspacePage.parse(await read("/workspaces"));
}

export async function browserProjects(read: ReadPm, workspace: PmWorkspace) {
  const items: PmProject[] = [];
  if (!workspace.capabilities.includes("domain.read") || workspace.projectIds?.length === 0) {
    return { items, truncated: false };
  }
  const allowed = workspace.projectIds && new Set(workspace.projectIds);
  const path = `/workspaces/${encodeURIComponent(workspace.id)}/entities?kind=project&limit=100`;
  const seen = new Set<string>();
  let next = path;
  for (;;) {
    const page = projectPage.parse(await read(next));
    for (const project of page.items) {
      if (!allowed || allowed.has(project.id)) items.push(project);
    }
    if (page.nextCursor === null) return { items, truncated: false };
    if (seen.has(page.nextCursor)) throw new Error("PM returned a repeated project cursor.");
    seen.add(page.nextCursor);
    next = `${path}&after=${encodeURIComponent(page.nextCursor)}`;
  }
}
