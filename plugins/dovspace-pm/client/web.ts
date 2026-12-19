import { Platform } from "react-native";
import {
  sharesPmSession,
  workspaceKey,
  workspacePreference,
  type ReadPm,
} from "./browser-session.js";

type SessionEvent = "changed" | "signed-out";

function subscribeSession(listener: (event: SessionEvent) => void) {
  if (typeof BroadcastChannel === "undefined") {
    const refresh = () => listener("changed");
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }
  const channel = new BroadcastChannel("pm-session");
  channel.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
    if (!data || typeof data !== "object" || !("type" in data)) return;
    if (data.type === "changed" || data.type === "signed-out") listener(data.type);
  });
  return () => channel.close();
}

function subscribeWorkspace(
  actorId: string,
  listener: (id: string | null, changed: boolean) => void,
) {
  const key = workspaceKey(window.location.origin, actorId);
  function refresh(event?: Event) {
    let value: string | null = null;
    try {
      value = window.localStorage.getItem(key);
    } catch (error) {
      if (!(error instanceof DOMException)) throw error;
    }
    listener(workspacePreference(value), !!event);
  }
  function storageChanged(event: StorageEvent) {
    if (event.key === key || event.key === null) refresh(event);
  }
  window.addEventListener("storage", storageChanged);
  window.addEventListener("pm-workspace-changed", refresh);
  refresh();
  return () => {
    window.removeEventListener("storage", storageChanged);
    window.removeEventListener("pm-workspace-changed", refresh);
  };
}

function rememberWorkspace(actorId: string, id: string) {
  const value = workspacePreference(id);
  if (!value) return;
  try {
    window.localStorage.setItem(workspaceKey(window.location.origin, actorId), value);
  } catch (error) {
    // Private browsing can block storage. Keep the selection in the current screen.
    if (error instanceof DOMException) return;
    throw error;
  }
  window.dispatchEvent(new Event("pm-workspace-changed"));
}

function reader(signal: AbortSignal, signedOut: () => void): ReadPm {
  return async (path) => {
    const response = await fetch(`/pm-api/api/v1${path}`, {
      signal,
      credentials: "same-origin",
      mode: "same-origin",
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) {
      if (response.status === 401 && !signal.aborted) signedOut();
      throw new Error(`PM: HTTP ${response.status}`);
    }
    return response.json();
  };
}

export interface PmBrowser {
  appOrigin: string;
  reader: typeof reader;
  subscribeSession: typeof subscribeSession;
  subscribeWorkspace: typeof subscribeWorkspace;
  rememberWorkspace: typeof rememberWorkspace;
  pageUrl(url: string): string;
}

export function pmBrowser(baseUrl: string | null): PmBrowser | null {
  if (Platform.OS !== "web" || !baseUrl) return null;
  const appOrigin = window.location.origin;
  const gatewayOrigin =
    document.querySelector('meta[name="paseo-pm-gateway"]')?.getAttribute("content") ?? null;
  if (!sharesPmSession({ baseUrl, appOrigin, gatewayOrigin })) return null;
  function pageUrl(url: string) {
    const target = new URL(url);
    if (!/^\/pm(?:\/|$)/.test(target.pathname)) return url;
    if (!sharesPmSession({ baseUrl: url, appOrigin, gatewayOrigin })) return url;
    return appOrigin + target.pathname + target.search + target.hash;
  }
  return { appOrigin, reader, subscribeSession, subscribeWorkspace, rememberWorkspace, pageUrl };
}
