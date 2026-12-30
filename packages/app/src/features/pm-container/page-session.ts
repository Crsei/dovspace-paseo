import { canAskFromPage, pageChat, type PageChat } from "./page-chat";
import { safeLocation } from "./links";
import { z } from "zod";
import { parsePluginSurfaceRoute } from "@/plugins/routes";
import {
  pageTitles,
  pmPage,
  type ClosedGroup,
  type PageTabs,
  type WorkbenchPage,
} from "./page-tabs";
import type { PmMembership } from "./session";

const fields = { title: z.string(), pinned: z.boolean().optional() };
const savedPage = z.discriminatedUnion("kind", [
  z.object({ ...fields, kind: z.literal("agent"), serverId: z.string().min(1) }),
  z.object({ ...fields, kind: z.literal("pm"), path: z.string(), titles: pageTitles.optional() }),
  z.object({
    ...fields,
    kind: z.literal("plugin"),
    path: z.string(),
    titles: pageTitles.optional(),
  }),
]);
const savedTabs = z.object({
  actorId: z.string().nullable(),
  pages: z.array(savedPage),
  pageChats: z.array(pageChat).optional(),
  activeId: z.string().nullable(),
  closed: z.array(
    z.object({
      items: z.array(z.object({ page: savedPage, index: z.number().int().nonnegative() })),
      activeId: z.string().nullable(),
    }),
  ),
});

type Snapshot = z.infer<typeof savedTabs>;
export type WindowTabs = PageTabs & { closed: ClosedGroup[]; pageChats?: PageChat[] };

export function readWindowTabs(raw: string | null): Snapshot | null {
  if (!raw) return null;
  try {
    const result = savedTabs.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function writeWindowTabs({
  pages,
  activeId,
  closed,
  actorId,
  pageChats,
}: WindowTabs & { actorId: string | null }) {
  const keep = (page: WorkbenchPage) => {
    if (page.kind === "agent") return true;
    if (!safeLocation(page.path) || !page.path.startsWith(page.kind === "pm" ? "/pm/" : "/h/"))
      return false;
    return (
      !!actorId || (page.kind === "plugin" && !page.path.includes("/plugin/dovspace-workbench/"))
    );
  };
  // The project embedded in a task is transient navigation state. Its own tab
  // and path are stored independently and must pass the URL checks above.
  const snapshot = (page: WorkbenchPage) =>
    page.kind === "agent"
      ? page
      : {
          kind: page.kind,
          path: page.path,
          title: page.title,
          titles: page.titles,
          pinned: page.pinned,
        };
  const saved = pages.filter(keep);
  return JSON.stringify({
    actorId,
    pages: saved.map(snapshot),
    pageChats: actorId ? pageChats?.filter((chat) => safeLocation(chat.source.path)) : undefined,
    activeId: saved.some((item) => item.id === activeId) ? activeId : null,
    closed: closed.flatMap((group) => {
      const entries = group.items.filter((item) => keep(item.page));
      if (!entries.length) return [];
      return [
        {
          items: entries.map(({ index, page }) => ({ index, page: snapshot(page) })),
          activeId: entries.some((item) => item.page.id === group.activeId) ? group.activeId : null,
        },
      ];
    }),
  });
}

function readable(
  workspaces: readonly PmMembership[],
  workspaceId: string,
  projectId?: string | null,
) {
  const scope = workspaces.find((item) => item.id === workspaceId);
  if (!scope) return false;
  return (
    !projectId ||
    (scope.capabilities.includes("domain.read") &&
      (scope.projectIds === null || scope.projectIds.includes(projectId)))
  );
}

function restorePage(
  item: Snapshot["pages"][number],
  workspaces: readonly PmMembership[],
): WorkbenchPage | null {
  if (item.kind === "agent") return { ...item, id: "agent" };
  if (!safeLocation(item.path) || !item.path.startsWith(item.kind === "pm" ? "/pm/" : "/h/"))
    return null;
  const url = new URL(item.path, "https://pm.invalid");
  if (item.kind === "plugin") {
    const route = parsePluginSurfaceRoute(url.pathname);
    if (!route || item.path.split(/[?#]/, 1)[0] !== url.pathname) return null;
    if (route.pluginId === "dovspace-workbench") {
      const workspace = url.searchParams.get("param.workspaceId");
      if (!workspace || !readable(workspaces, workspace, url.searchParams.get("param.projectId")))
        return null;
    }
    return { ...item, id: item.path };
  }
  const [, , workspace, section, project] = url.pathname.split("/");
  if (!readable(workspaces, workspace, section === "projects" ? project : null)) return null;
  if (section === "entities" && project) {
    // The shorter entity route has no project id to check for scoped readers.
    const scope = workspaces.find((entry) => entry.id === workspace);
    if (!scope?.capabilities.includes("domain.read") || scope.projectIds !== null) return null;
  }
  const page = pmPage(item.path, item.title, undefined, item.titles);
  return page && item.pinned ? { ...page, pinned: true } : page;
}

// The currently routed page wins over the saved URL. Restoring the surrounding
// tabs must never navigate away from an explicit link or resurrect a closed owner.
export function mergeWindowTabs(
  snapshot: Snapshot,
  live: WindowTabs,
  session: { actorId: string | null; workspaces: readonly PmMembership[] },
): WindowTabs {
  if (session.actorId !== snapshot.actorId) return live;
  const pages = new Map<string, WorkbenchPage>();
  for (const item of snapshot.pages) {
    const page = restorePage(item, session.workspaces);
    if (page) pages.set(page.id, page);
  }
  for (const page of live.pages) {
    pages.set(page.id, pages.get(page.id)?.pinned ? { ...page, pinned: true } : page);
  }
  const closed: ClosedGroup[] = [];
  for (const group of snapshot.closed) {
    const items = group.items.flatMap((item) => {
      const page = restorePage(item.page, session.workspaces);
      return page && !pages.has(page.id) ? [{ page, index: item.index }] : [];
    });
    if (items.length) closed.push({ items, activeId: group.activeId });
  }
  const activeId =
    live.activeId ?? (snapshot.activeId && pages.has(snapshot.activeId) ? snapshot.activeId : null);
  const restored = session.actorId
    ? (snapshot.pageChats ?? []).filter(
        (chat) =>
          canAskFromPage(chat.source.path, session.workspaces) &&
          !live.pageChats?.some(
            (old) => old.serverId === chat.serverId && old.agentId === chat.agentId,
          ),
      )
    : [];
  const pageChats = [...(live.pageChats ?? []), ...restored].slice(0, 20);
  return {
    pages: [...pages.values()],
    activeId,
    ...(pageChats.length && { pageChats }),
    closed: [...live.closed, ...closed].slice(0, 10),
  };
}
