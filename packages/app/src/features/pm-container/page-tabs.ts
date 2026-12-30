import { z } from "zod";
import { isPmPagePath } from "./links";

export const pageTitles = z.object({ en: z.string(), "zh-CN": z.string() });

interface PmDestination {
  kind: "pm";
  id: string;
  path: string;
  title: string;
}

export type WorkbenchPage = (
  | { kind: "agent"; id: "agent"; serverId: string; title: string }
  | (PmDestination & { project?: PmDestination })
  | { kind: "plugin"; id: string; path: string; title: string }
) & { pinned?: boolean; titles?: z.infer<typeof pageTitles> };

export function pageLabel(page: WorkbenchPage, language: string): string {
  return page.titles?.[language === "zh-CN" ? "zh-CN" : "en"] ?? page.title;
}

export interface PageTabs {
  pages: WorkbenchPage[];
  activeId: string | null;
}

/** Workspace tab actions belong to the focused pane while an Agent route
 * is active. Explicit Workbench shortcuts still target the outer tab strip. */
export function handlesPageShortcut(action: string, workspace: boolean) {
  return !workspace || action === "workbench.page.close" || action === "workbench.page.reopen";
}

// A project owns its views, but not full-page entities or the new-task editor.
const projectView =
  /^(\/pm\/[^/]+\/projects\/[^/]+)(?:\/(?:overview|acceptance|workbench|story|roadmap(?:\/canvas)?|issues|displays|documents|events|files|activity))?$/;

export function pmPage(
  path: string,
  title: string,
  projectTitle?: string,
  titles?: WorkbenchPage["titles"],
): Extract<WorkbenchPage, { kind: "pm" }> | null {
  if (!isPmPagePath(path)) return null;
  const url = new URL(path, "https://pm.invalid");
  const pathname = url.pathname.replace(/\/$/, "");
  const params = url.searchParams;
  const projectId = projectView.exec(pathname)?.[1];
  if (projectId) return { kind: "pm", id: projectId, path, title: projectTitle || title };

  const owner = /^(\/pm\/[^/]+\/projects\/[^/]+)\/entities\/[^/]+$/.exec(pathname)?.[1];
  if (owner && projectTitle) {
    const back = params.get("returnTo");
    const projectPath =
      back && isPmPagePath(back) && projectView.exec(new URL(back, url).pathname)?.[1] === owner
        ? back
        : `${owner}/issues?view=kanban`;
    return {
      kind: "pm",
      id: pathname,
      path,
      title,
      project: { kind: "pm", id: owner, path: projectPath, title: projectTitle },
    };
  }
  let id = pathname;
  if (/^\/pm\/[^/]+\/issues$/.test(pathname)) {
    const scope = params.get("scope");
    if (scope === "mine" || scope === "important") id += `?scope=${scope}`;
  } else if (
    /^\/pm\/[^/]+\/notifications$/.test(pathname) &&
    params.get("section") === "activity"
  ) {
    id += "?section=activity";
  } else if (/^\/pm\/[^/]+\/settings\//.test(pathname)) {
    id = pathname.slice(0, pathname.lastIndexOf("/"));
  }
  return { kind: "pm", id, path, title, titles };
}

function sameDestination(previous: WorkbenchPage, page: WorkbenchPage) {
  if (
    previous.title !== page.title ||
    previous.titles?.en !== page.titles?.en ||
    previous.titles?.["zh-CN"] !== page.titles?.["zh-CN"]
  )
    return false;
  if (previous.kind === "agent") {
    return page.kind === "agent" && previous.serverId === page.serverId;
  }
  return page.kind === previous.kind && previous.path === page.path;
}

export function visitPage(state: PageTabs, page: WorkbenchPage): PageTabs {
  if (state.activeId === "/pm" && page.kind === "pm" && page.id !== "/pm") {
    // A chooser may resolve to a page that is already open in another tab.
    const pages = state.pages.filter((tab) => tab.id !== "/pm");
    return visitPage({ pages, activeId: null }, page);
  }
  const previous = state.pages.find((tab) => tab.id === page.id);
  if (page.kind === "pm" && page.project) {
    const project = page.project;
    const owner = state.pages.find((tab) => tab.id === project.id);
    // Pair a direct link once. Never reopen a project the user explicitly closed.
    if (!previous && !owner) {
      return { pages: [...state.pages, project, page], activeId: page.id };
    }
    if (owner?.kind === "pm" && owner.id === state.activeId) {
      // Expanding an inspector replaces the collection URL in the same router
      // transition. The frame only announces the final task, not the replacement.
      const inspected = new URL(owner.path, "https://pm.invalid").searchParams.get("entity");
      if (inspected && `${owner.id}/entities/${encodeURIComponent(inspected)}` === page.id) {
        state = {
          ...state,
          pages: state.pages.map((tab) => (tab === owner ? keepPin(owner, project) : tab)),
        };
      }
    }
  }
  if (previous && sameDestination(previous, page)) {
    return state.activeId === page.id ? state : { pages: state.pages, activeId: page.id };
  }
  return {
    pages: previous
      ? state.pages.map((tab) => (tab === previous ? keepPin(previous, page) : tab))
      : [...state.pages, page],
    activeId: page.id,
  };
}

function keepPin(previous: WorkbenchPage, next: WorkbenchPage): WorkbenchPage {
  return previous.pinned ? { ...next, pinned: true } : next;
}

export function togglePagePin(pages: WorkbenchPage[], id: string): WorkbenchPage[] {
  const index = pages.findIndex((page) => page.id === id);
  if (index < 0) return pages;
  const sorted = pages.slice();
  const [item] = sorted.splice(index, 1);
  const firstRegular = sorted.findIndex((page) => !page.pinned);
  sorted.splice(firstRegular < 0 ? sorted.length : firstRegular, 0, {
    ...item,
    pinned: !item.pinned,
  });
  return sorted;
}

export type PageCloseMode = "one" | "others" | "right";

export function removePage(state: PageTabs, id: string, mode: PageCloseMode = "one"): PageTabs {
  const index = state.pages.findIndex((page) => page.id === id);
  if (index < 0 || state.pages.length === 1) return state;
  const pages = state.pages.filter((page, i) => {
    if (page.pinned) return true;
    if (mode === "others") return i === index;
    if (mode === "right") return i <= index;
    return i !== index;
  });
  if (pages.length === state.pages.length) return state;
  const replacement = mode === "one" ? (pages[index] ?? pages[index - 1]).id : id;
  return {
    pages,
    activeId: pages.some((page) => page.id === state.activeId) ? state.activeId : replacement,
  };
}

// A bulk close is one undo step. A tab opened again by following a link wins
// over its older snapshot, including any more recent filters or draft location.
export interface ClosedGroup {
  items: { page: WorkbenchPage; index: number }[];
  activeId: string | null;
}

export function closedGroup(before: PageTabs, after: PageTabs): ClosedGroup {
  const remaining = new Set(after.pages.map((page) => page.id));
  const items = before.pages.flatMap((page, index) =>
    remaining.has(page.id) ? [] : [{ page, index }],
  );
  return { items, activeId: before.activeId };
}

export function reopenGroup(state: PageTabs, group: ClosedGroup): PageTabs {
  const existing = new Set(state.pages.map((page) => page.id));
  const firstRegular = state.pages.findIndex((page) => !page.pinned);
  const boundary = firstRegular < 0 ? state.pages.length : firstRegular;
  const pages = state.pages.slice();
  let activeId: string | null = null;
  for (const { page, index } of group.items) {
    if (existing.has(page.id)) continue;
    existing.add(page.id);
    pages.splice(Math.max(boundary, index), 0, page);
    if (!activeId || page.id === group.activeId) activeId = page.id;
  }
  return activeId ? { pages, activeId } : state;
}
