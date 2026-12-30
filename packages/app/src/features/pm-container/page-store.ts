import { createContext, useContext } from "react";
import { create } from "zustand";
import type { PmMembership } from "./session";
import { canAskFromPage, rememberPageChat, type PageChat } from "./page-chat";
import {
  closedGroup,
  removePage,
  reopenGroup,
  togglePagePin,
  visitPage,
  type ClosedGroup,
  type PageCloseMode,
  type PageTabs,
  type WorkbenchPage,
} from "./page-tabs";

export const WorkbenchNavigationContext = createContext<string | null>(null);
export function useWorkbenchNavigation() {
  return useContext(WorkbenchNavigationContext) !== null;
}

interface Navigation extends PageTabs {
  browsing: boolean;
  browse(value: boolean): void;
  visit(page: WorkbenchPage): void;
  closed: ClosedGroup[];
  close(id: string, mode?: PageCloseMode): WorkbenchPage | undefined;
  reopen(): WorkbenchPage | undefined;
  pin(id: string): void;
  reorder(ordered: WorkbenchPage[]): void;
  actorId: string | null;
  memberships: PmMembership[];
  pageChats: PageChat[];
  rememberChat(actorId: string, chat: PageChat): boolean;
  identify(actorId: string): void;
  clearPm(): void;
}

// The tab strip is window-local, never part of the daemon's synced workspace layout.
export const useWorkbenchPages = create<Navigation>((set, get) => ({
  pages: [],
  closed: [],
  activeId: null,
  browsing: false,
  browse: (browsing) => set({ browsing }),
  visit(page) {
    const state = get();
    const next = visitPage(state, page);
    if (next === state) return;
    const visible = state.closed.length ? new Set(next.pages.map((current) => current.id)) : null;
    const closed = state.closed.flatMap((group) => {
      const items = group.items.filter((entry) => !visible?.has(entry.page.id));
      if (items.length === group.items.length) return [group];
      if (!items.length) return [];
      return [
        {
          items,
          activeId: items.some((entry) => entry.page.id === group.activeId) ? group.activeId : null,
        },
      ];
    });
    set({ ...next, closed, browsing: false });
  },
  close(id, mode) {
    const state = get();
    const next = removePage(state, id, mode);
    if (state === next) return;
    set({ ...next, closed: [closedGroup(state, next), ...state.closed.slice(0, 9)] });
    if (state.activeId !== next.activeId)
      return next.pages.find((page) => page.id === next.activeId);
  },
  reopen() {
    const state = get();
    const [group, ...closed] = state.closed;
    if (!group) return;
    const next = reopenGroup(state, group);
    set({ ...next, closed });
    return next.pages.find((page) => page.id === next.activeId);
  },
  pin: (id) => set((state) => ({ pages: togglePagePin(state.pages, id) })),
  reorder(ordered) {
    const { pages } = get();
    // Navigation may have changed the collection during the drag.
    const current = new Map(pages.map((page) => [page.id, page]));
    if (current.size !== ordered.length) return;
    const result: WorkbenchPage[] = [];
    for (const { id } of ordered) {
      const page = current.get(id);
      if (!page) return;
      current.delete(id);
      result.push(page);
    }
    result.sort((left, right) => Number(!!right.pinned) - Number(!!left.pinned));
    set({ pages: result });
  },
  actorId: null,
  memberships: [],
  pageChats: [],
  rememberChat(actorId, chat) {
    const state = get();
    if (actorId !== state.actorId || !canAskFromPage(chat.source.path, state.memberships))
      return false;
    set({ pageChats: rememberPageChat(state.pageChats, chat) });
    return true;
  },
  identify(actorId) {
    const state = get();
    if (state.actorId && state.actorId !== actorId) state.clearPm();
    if (state.actorId !== actorId) set({ actorId });
  },
  clearPm() {
    const { pages, activeId } = get();
    // A plugin surface may be a task handoff from the previous PM account.
    set({
      pages: pages.filter(
        (tab) =>
          tab.kind !== "pm" &&
          !(tab.kind === "plugin" && tab.path.includes("/plugin/dovspace-workbench/")),
      ),
      closed: [],
      activeId: activeId === "agent" ? activeId : null,
      browsing: false,
      actorId: null,
      memberships: [],
      pageChats: [],
    });
  },
}));
