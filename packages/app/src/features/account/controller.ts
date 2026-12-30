import type { AccountAdapter, AccountSnapshot } from "./adapter";

type AccountIssue =
  | "expired"
  | "timeout"
  | "cancelled"
  | "conflict"
  | "reauth_required"
  | "failed"
  | "logoutPending"
  | "unavailable";

export interface AccountState {
  status: "initial" | "disabled" | "local" | "online" | "offline";
  snapshot: AccountSnapshot | null;
  operation:
    | "signIn"
    | "signOut"
    | "refresh"
    | "update"
    | "revoke"
    | "revokeAll"
    | "open"
    | "remove"
    | null;
  issue: AccountIssue | null;
}

const initial: AccountState = { status: "initial", snapshot: null, operation: null, issue: null };

function issueFor(error: unknown): AccountIssue {
  const message = error instanceof Error ? error.message : null;
  switch (message) {
    case "cancelled":
    case "timeout":
    case "conflict":
    case "reauth_required":
    case "expired":
    case "failed":
      return message;
    default:
      return "unavailable";
  }
}

/** One current attempt per app. A second tab or a cancellation invalidates every late result. */
export function createAccountController(adapter: AccountAdapter) {
  const listeners = new Set<() => void>();
  let state = initial;
  let generation = 0;
  let refreshing = 0;
  let unsubscribe: (() => void) | undefined;

  function setState(next: AccountState) {
    // Do not retain a completed result if all account surfaces closed mid-request.
    state = !listeners.size && !next.operation ? initial : next;
    for (const listener of listeners) listener();
  }

  function local(issue: AccountIssue | null = null) {
    setState({ ...initial, status: "local", issue });
  }

  async function read(token: number, issue: AccountIssue | null = null) {
    try {
      const snapshot = await adapter.read();
      if (generation === token) {
        setState({ status: "online", snapshot, issue, operation: null });
      }
    } catch (error) {
      if (generation !== token) return;
      const reason = issueFor(error);
      if (reason === "expired" || reason === "cancelled") local(reason);
      else setState({ ...initial, status: "offline", issue: reason });
    }
  }

  async function restore() {
    const token = ++generation;
    setState(initial);
    try {
      const enabled = await adapter.configured();
      if (generation !== token) return;
      if (!enabled) {
        setState({ ...initial, status: "disabled" });
        return;
      }
      const restoreSession = await adapter.hasSession();
      if (generation !== token) return;
      if (restoreSession) {
        await read(token, restoreSession === true ? null : restoreSession.resumeWith);
      } else local();
    } catch (error) {
      if (generation === token) local(issueFor(error));
    }
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
      unsubscribe = adapter.subscribe?.(() => void restore());
      if (!state.operation) void restore();
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        unsubscribe?.();
        if (!state.operation) {
          generation++;
          state = initial;
        }
      }
    };
  }

  async function signIn() {
    if (state.operation || (state.status !== "local" && state.status !== "online")) return;
    const token = ++generation;
    const before = state;
    setState({ ...state, issue: null, operation: "signIn" });
    try {
      const result = await adapter.signIn();
      if (token === generation && result !== "redirecting") {
        setState({ ...initial, operation: "refresh" });
        await read(token);
      }
    } catch (error) {
      if (token === generation) setState({ ...before, issue: issueFor(error) });
    }
  }

  function cancel() {
    if (state.operation !== "signIn") return;
    ++generation;
    setState({ ...state, operation: null, issue: "cancelled" });
    void adapter.cancel().catch(() => {});
  }

  async function signOut() {
    if (state.operation || (state.status !== "online" && state.status !== "offline")) return;
    const token = ++generation;
    setState({ ...initial, status: "local", operation: "signOut" });
    try {
      await adapter.signOut();
      if (token === generation) local();
    } catch {
      if (token === generation) local("logoutPending");
    }
  }

  function offline() {
    if (state.status !== "online" || state.operation === "signIn") return;
    ++generation;
    setState({ ...initial, status: "offline", issue: "unavailable" });
  }

  async function refresh(background = false) {
    if (state.operation || (state.status !== "online" && state.status !== "offline")) return;
    if (background && refreshing === generation) return;
    const token = ++generation;
    refreshing = token;
    if (!background) setState({ ...state, operation: "refresh", issue: null });
    await read(token, background && state.status === "online" ? state.issue : null);
    if (generation === token) refreshing = 0;
  }

  async function change(
    sessionId: string,
    operation: "update" | "revoke" | "revokeAll" | "open" | "remove",
    run: () => Promise<void>,
  ) {
    // The user may be looking at a confirmation while another client signs out.
    if (state.operation || state.snapshot?.profile.sessionId !== sessionId) return;
    const token = ++generation;
    setState({ ...state, operation, issue: null });
    try {
      await run();
      if (generation !== token) return;
      if (operation === "revokeAll") local();
      else if (operation === "open") setState({ ...state, operation: null });
      else await read(token);
    } catch (error) {
      if (generation !== token) return;
      const reason = issueFor(error);
      if (reason === "expired") local(reason);
      else if (reason === "conflict") await read(token, reason);
      else setState({ ...state, operation: null, issue: reason });
    }
  }

  return {
    getState: () => state,
    subscribe,
    signIn,
    cancel,
    signOut,
    offline,
    refresh,
    update: (session: string, name: string, version: number) =>
      change(session, "update", () => adapter.update(name, version)),
    revoke: (session: string, id: string) => change(session, "revoke", () => adapter.revoke(id)),
    revokeAll: (session: string) => change(session, "revokeAll", () => adapter.revokeAll()),
    open: (session: string, id: string) => change(session, "open", () => adapter.openService(id)),
    remove: (session: string, id: string) =>
      change(session, "remove", () => adapter.removeService(id)),
  };
}
