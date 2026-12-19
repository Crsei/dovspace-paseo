import { useEffect, useLayoutEffect, useState } from "react";
import { z } from "zod";
import { isWeb } from "@/constants/platform";
import {
  pmGet,
  PmReadError,
  readPmSession,
  type PmMembership,
} from "@/features/pm-container/session";
import {
  canReadPmWorkspace,
  pmCreateTaskPath,
  pmSearchEntries,
  selectPmWorkspace,
  type PmSearchEntry,
} from "./pm-search";

const capabilities = z.object({ business: z.object({ enabled: z.boolean() }) });
export interface PmSearchDirectory {
  actorId: string;
  workspaces: PmMembership[];
  selected?: PmMembership;
  createTaskPath?: string;
}
interface Source {
  directory?: PmSearchDirectory;
  loading?: boolean;
  error?: boolean;
  signedOut?: boolean;
}
const inactive: Source = {};
const pending: Source = { loading: true };

function failure(cause: unknown): Source {
  return cause instanceof PmReadError && cause.status === 401
    ? { signedOut: true }
    : { error: true };
}

function hasGateway() {
  return (
    isWeb &&
    typeof document !== "undefined" &&
    !!document.querySelector('meta[name="paseo-pm-gateway"]')
  );
}

// Keep this session only for the lifetime of the palette. In particular, a new
// account must never see the previous account's list while /auth/me is pending.
export function usePmSearch(open: boolean, searching: boolean) {
  const enabled = open && hasGateway();
  const [source, setSource] = useState<Source>(inactive);
  const [results, setResults] = useState<{
    directory: PmSearchDirectory;
    entries?: PmSearchEntry[];
    error?: boolean;
  }>();
  useLayoutEffect(() => {
    if (!enabled) return;
    let request: AbortController | undefined;
    let key: string | undefined;
    const clear = () => {
      request?.abort();
      key = undefined;
      setSource(inactive);
      setResults(undefined);
    };
    const refresh = async () => {
      clear();
      if (document.hidden) return;
      setSource(pending);
      const controller = new AbortController();
      request = controller;
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
      try {
        const session = await readPmSession(signal);
        if (controller.signal.aborted) return;
        key = `pm.last-workspace.v1:${window.location.origin}:${session.actorId}`;
        let saved: string | null = null;
        try {
          saved = window.localStorage.getItem(key);
        } catch {
          // Storage can be disabled. Only the current PM route or a sole membership is unambiguous.
        }
        const path = document.documentElement.dataset.workbenchPmPath;
        const selected = selectPmWorkspace(session.workspaces, path, saved);
        const directory: PmSearchDirectory = { ...session, selected };
        if (
          selected &&
          canReadPmWorkspace(selected) &&
          selected.capabilities.includes("planning.edit")
        ) {
          try {
            const { business } = capabilities.parse(await pmGet("/capabilities", signal));
            if (business.enabled) directory.createTaskPath = pmCreateTaskPath(selected, path);
          } catch (cause) {
            if (cause instanceof PmReadError && [401, 403].includes(cause.status)) throw cause;
            // Losing the create capability must not disable a permitted read.
            if (!controller.signal.aborted) setSource({ directory, error: true });
            return;
          }
        }
        if (!controller.signal.aborted) setSource({ directory });
      } catch (cause) {
        if (!controller.signal.aborted) setSource(failure(cause));
      }
    };
    const signedOut = () => {
      clear();
      setSource({ signedOut: true });
    };
    const storage = (event: StorageEvent) => {
      if (!event.key || event.key === key) void refresh();
    };
    const channel =
      typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("pm-session");
    channel?.addEventListener("message", ({ data }) => {
      if (data?.type === "signed-out") signedOut();
      if (data?.type === "changed") void refresh();
    });
    const events = [
      "focus",
      "online",
      "offline",
      "pm-session-changed",
      "pm-workspace-changed",
      "paseo:workbench-route",
    ];
    for (const event of events) window.addEventListener(event, refresh);
    window.addEventListener("pm-session-cleared", signedOut);
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 30_000);
    void refresh();
    return () => {
      window.clearInterval(timer);
      for (const event of events) window.removeEventListener(event, refresh);
      window.removeEventListener("pm-session-cleared", signedOut);
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", refresh);
      channel?.close();
      clear();
    };
  }, [enabled]);

  // The core snapshot is already scoped by the PM server. Fetch once when a
  // search starts, not on every keystroke, and never when only browsing actions.
  const directory = source.directory;
  const selected = directory?.selected;
  const load = enabled && searching && !!selected && canReadPmWorkspace(selected);
  const current = load && results?.directory === directory ? results : undefined;
  useEffect(() => {
    if (!load || !directory || !selected || current) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]);
    const search = async () => {
      try {
        const response = await pmGet(`/workspaces/${selected.id}/core/workspace`, signal);
        if (!controller.signal.aborted) {
          setResults({ directory, entries: pmSearchEntries(selected, response) });
        }
      } catch (cause) {
        if (controller.signal.aborted) return;
        if (cause instanceof PmReadError && [401, 403, 404].includes(cause.status)) {
          setSource((previous) => (previous.directory === directory ? failure(cause) : previous));
        } else {
          setResults({ directory, error: true });
        }
      }
    };
    void search();
    return () => controller.abort();
  }, [load, directory, selected, current]);
  return {
    directory: enabled ? directory : undefined,
    entries: current?.entries,
    loading: enabled && (source === inactive || !!source.loading || (load && !current)),
    error: enabled && (!!source.error || !!current?.error),
    signedOut: enabled && !!source.signedOut,
  };
}
