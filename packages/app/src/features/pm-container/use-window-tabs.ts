import { useLayoutEffect } from "react";
import { isWeb } from "@/constants/platform";
import { mergeWindowTabs, readWindowTabs, writeWindowTabs } from "./page-session";
import { useWorkbenchPages } from "./page-store";
import { PmReadError, readPmSession } from "./session";

const prefix = "paseo:window-tabs:v1:";

function discardSession() {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(prefix) || key?.startsWith("pm-continuity:v1:"))
        sessionStorage.removeItem(key);
    }
  } catch {
    // Storage can be disabled in private browsing. The in-memory store still works.
  }
}

export function useWindowTabs(serverId: string) {
  useLayoutEffect(() => {
    if (!isWeb) return;
    const key = prefix + serverId;
    let saved: ReturnType<typeof readWindowTabs> = null;
    try {
      saved = readWindowTabs(sessionStorage.getItem(key));
    } catch {
      // No stored state in this window.
    }
    let pending: AbortController | undefined;
    const persist = () => {
      if (saved) return;
      try {
        sessionStorage.setItem(key, writeWindowTabs(useWorkbenchPages.getState()));
      } catch {
        // Navigation remains usable if quota or privacy policy blocks a write.
      }
    };
    const clear = () => {
      saved = null;
      pending?.abort();
      pending = undefined;
      discardSession();
      useWorkbenchPages.getState().clearPm();
    };
    const stop = useWorkbenchPages.subscribe((next, prev) => {
      if (prev.actorId && !next.actorId) {
        discardSession();
        saved = null;
        pending?.abort();
        pending = undefined;
      }
      if (
        next.pages !== prev.pages ||
        next.pageChats !== prev.pageChats ||
        next.actorId !== prev.actorId ||
        next.activeId !== prev.activeId
      )
        persist();
    });
    const restore = async () => {
      if (pending) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const session = await readPmSession(
          AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
        );
        if (controller.signal.aborted) return;
        const state = useWorkbenchPages.getState();
        if (saved && saved.actorId && saved.actorId !== session.actorId) {
          discardSession();
          saved = null;
        }
        state.identify(session.actorId);
        useWorkbenchPages.setState({ memberships: session.workspaces });
        if (saved) {
          const live = useWorkbenchPages.getState();
          const restored = mergeWindowTabs(saved, live, session);
          saved = null;
          if (restored !== live) useWorkbenchPages.setState(restored);
        }
        persist();
      } catch (error) {
        if (!controller.signal.aborted && error instanceof PmReadError && error.status === 401)
          clear();
        // A network failure isn't a logout. Retry only on an explicit reconnect or focus.
      } finally {
        if (pending === controller) pending = undefined;
      }
    };
    const refreshIdentity = (event: Event) => {
      const actorId = (event as CustomEvent<{ actorId?: string }>).detail?.actorId;
      const state = useWorkbenchPages.getState();
      if (state.actorId === actorId && state.memberships.length) return;
      pending?.abort();
      pending = undefined;
      void restore();
    };
    if (saved && !saved.actorId) {
      const live = useWorkbenchPages.getState();
      const restored = mergeWindowTabs(saved, live, { actorId: null, workspaces: [] });
      saved = null;
      useWorkbenchPages.setState(restored);
    }
    if (saved || !useWorkbenchPages.getState().actorId) void restore();
    const channel =
      typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("pm-session");
    channel?.addEventListener("message", ({ data }) => {
      if (data?.type === "signed-out") clear();
      if (data?.type === "changed") {
        pending?.abort();
        pending = undefined;
        void restore();
      }
    });
    window.addEventListener("pm-session-cleared", clear);
    window.addEventListener("pm-session-changed", refreshIdentity);
    window.addEventListener("online", restore);
    window.addEventListener("focus", restore);
    return () => {
      pending?.abort();
      stop();
      channel?.close();
      window.removeEventListener("pm-session-cleared", clear);
      window.removeEventListener("pm-session-changed", refreshIdentity);
      window.removeEventListener("online", restore);
      window.removeEventListener("focus", restore);
    };
  }, [serverId]);
}
