import { z } from "zod";
import { isDev, isWeb } from "@/constants/platform";
import type { AccountAdapter, AccountSnapshot } from "./adapter";

const profileSchema = z.object({
  accountId: z.string().min(1),
  email: z.string().min(1),
  emailVerified: z.boolean(),
  displayName: z.string(),
  version: z.number().int().positive(),
  sessionId: z.string().min(1),
});
const sessionsSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      label: z.string(),
      createdAt: z.string(),
      lastUsedAt: z.string(),
      current: z.boolean(),
    }),
  ),
});
const servicesSchema = z.object({
  items: z.array(z.object({ id: z.string().min(1), name: z.string(), origin: z.string().url() })),
});

const environment = process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENVIRONMENT_ID?.trim();
const enabled = process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENABLED === "true" && Boolean(environment);
const prefix = `dovspace.account.${environment}.`;
const sessionKey = prefix + "session";
const pendingKey = prefix + "pending";
const logoutKey = prefix + "logout";
const returnTo = "/settings/dovspace-account";
const pendingSchema = z.object({ started: z.number(), previous: z.string().nullable() });

function safeDestination(value: unknown, expectedOrigin?: string) {
  const { url } = z.object({ url: z.string().url() }).parse(value);
  const target = new URL(url);
  const local =
    isDev &&
    target.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
  if (
    (!local && target.protocol !== "https:") ||
    target.username ||
    target.password ||
    (expectedOrigin && target.origin !== expectedOrigin)
  )
    throw new Error("unavailable");
  return target.href;
}

async function request(
  path: string,
  options: {
    sessionId?: string;
    method?: "POST" | "PATCH" | "DELETE";
    body?: object;
    signal?: AbortSignal;
  } = {},
): Promise<unknown> {
  const timeout = new AbortController();
  const abort = () => timeout.abort();
  options.signal?.addEventListener("abort", abort);
  const timer = setTimeout(abort, 15_000);
  try {
    const response = await fetch(`/account-api${path}`, {
      credentials: "same-origin",
      mode: "same-origin",
      redirect: "error",
      cache: "no-store",
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        "X-Dovspace-Account": "1",
        ...(options.sessionId ? { "X-Dovspace-Session": options.sessionId } : {}),
        ...(options.method ? { "Content-Type": "application/json" } : {}),
      },
      body: options.method ? JSON.stringify(options.body ?? {}) : undefined,
      signal: timeout.signal,
    });
    if (response.status === 401) throw new Error("expired");
    if (response.status === 409) throw new Error("conflict");
    const result = await response.json();
    if (response.status === 403 && result?.error === "reauth_required")
      throw new Error("reauth_required");
    if (!response.ok) throw new Error("unavailable");
    return result;
  } catch (error) {
    if (options.signal?.aborted) throw new Error("cancelled", { cause: error });
    if (timeout.signal.aborted) throw new Error("timeout", { cause: error });
    throw error;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}

// Only the opaque, non-authorizing session id is remembered. Requests still need the
// HttpOnly cookie, and pinning the id prevents stale tabs from modifying a new session.
let current: AccountSnapshot | null = null;
let signingIn: AbortController | undefined;
let verifyingReturn = false;
let revision = 0;

function clearSession(id: string) {
  if (current?.profile.sessionId === id) current = null;
  if (window.localStorage.getItem(sessionKey) === id) window.localStorage.removeItem(sessionKey);
}

async function mutate(path: string, method: "POST" | "PATCH" | "DELETE", body?: object) {
  const sessionId = current?.profile.sessionId;
  if (!sessionId || window.localStorage.getItem(sessionKey) !== sessionId)
    throw new Error("expired");
  try {
    return await request(path, { sessionId, method, body });
  } catch (error) {
    if (error instanceof Error && error.message === "expired") clearSession(sessionId);
    throw error;
  }
}

async function finishLogout() {
  const sessionId = window.localStorage.getItem(logoutKey);
  if (!sessionId) return;
  try {
    await request("/auth/logout", { sessionId, method: "POST" });
  } catch (error) {
    if (!(error instanceof Error && error.message === "expired")) throw error;
  }
  if (window.localStorage.getItem(logoutKey) === sessionId)
    window.localStorage.removeItem(logoutKey);
}

export const accountAdapter: AccountAdapter = {
  async configured() {
    return isWeb && enabled;
  },
  async hasSession() {
    const url = new URL(window.location.href);
    const result = url.pathname === returnTo ? url.searchParams.get("accountLogin") : null;
    if (result) {
      url.searchParams.delete("accountLogin");
      window.history.replaceState(window.history.state, "", url.href);
    }
    const pending = window.sessionStorage.getItem(pendingKey);
    if (pending) {
      window.sessionStorage.removeItem(pendingKey);
      const flow = pendingSchema.parse(JSON.parse(pending));
      const previous = window.localStorage.getItem(sessionKey);
      const interrupted = (reason: "cancelled" | "timeout" | "failed") => {
        if (previous) return { resumeWith: reason };
        throw new Error(reason);
      };
      // A different tab may have signed out or changed users during authorization.
      if (previous !== flow.previous) return interrupted("cancelled");
      const age = Date.now() - flow.started;
      if (age < 0 || age > 5 * 60_000) return interrupted("timeout");
      if (!result || result === "cancelled") return interrupted("cancelled");
      if (result !== "success") return interrupted("failed");
      // A return marker only allows one verification, never an authenticated UI.
      current = null;
      verifyingReturn = true;
      return true;
    }
    return verifyingReturn || Boolean(window.localStorage.getItem(sessionKey));
  },
  async signIn() {
    verifyingReturn = false;
    const attempt = new AbortController();
    signingIn = attempt;
    try {
      // A failed offline logout can be retried only after an explicit opt-in.
      await finishLogout();
      if (attempt.signal.aborted) throw new Error("cancelled");
      const result = await request("/auth/start", {
        method: "POST",
        body: { returnTo },
        signal: attempt.signal,
      });
      if (attempt.signal.aborted) throw new Error("cancelled");
      const url = safeDestination(result);
      window.sessionStorage.setItem(
        pendingKey,
        JSON.stringify({
          previous: window.localStorage.getItem(sessionKey),
          started: Date.now(),
        }),
      );
      window.location.assign(url);
      return "redirecting";
    } catch (error) {
      window.sessionStorage.removeItem(pendingKey);
      throw error;
    } finally {
      if (signingIn === attempt) signingIn = undefined;
    }
  },
  async cancel() {
    revision++;
    verifyingReturn = false;
    signingIn?.abort();
    window.sessionStorage.removeItem(pendingKey);
  },
  async signOut() {
    revision++;
    const unverified = verifyingReturn;
    verifyingReturn = false;
    const id = current?.profile.sessionId ?? window.localStorage.getItem(sessionKey);
    if (!id && unverified) throw new Error("unavailable");
    if (!id) return;
    if (window.localStorage.getItem(sessionKey) !== id) throw new Error("expired");
    window.localStorage.setItem(logoutKey, id);
    clearSession(id);
    await finishLogout();
  },
  async read() {
    const token = ++revision;
    const initialHint = window.localStorage.getItem(sessionKey);
    const expected = verifyingReturn ? undefined : (initialHint ?? undefined);
    if (!expected && !verifyingReturn) throw new Error("expired");
    try {
      const profile = profileSchema.parse(await request("/v1/me", { sessionId: expected }));
      const { sessionId } = profile;
      if (expected && expected !== sessionId) throw new Error("expired");
      if (token !== revision) throw new Error("cancelled");
      const [sessions, services] = await Promise.all([
        request("/v1/me/sessions", { sessionId }).then((data) => sessionsSchema.parse(data).items),
        request("/v1/me/services", { sessionId }).then((data) => servicesSchema.parse(data).items),
      ]);
      if (token !== revision || window.localStorage.getItem(sessionKey) !== initialHint)
        throw new Error("cancelled");
      if (!sessions.some((s) => s.current && s.id === sessionId)) throw new Error("expired");
      window.localStorage.setItem(sessionKey, sessionId);
      verifyingReturn = false;
      current = { profile, sessions, services };
      return current;
    } catch (error) {
      if (token === revision && error instanceof Error && error.message === "expired") {
        verifyingReturn = false;
        if (initialHint) clearSession(initialHint);
      }
      throw error;
    }
  },
  async update(displayName, version) {
    await mutate("/v1/me", "PATCH", { displayName, version });
  },
  async revoke(id) {
    await mutate(`/v1/me/sessions/${encodeURIComponent(id)}/revoke`, "POST");
  },
  async revokeAll() {
    const id = current?.profile.sessionId;
    await mutate("/v1/me/sessions/revoke-all", "POST");
    if (id) clearSession(id);
  },
  async openService(id) {
    const snapshot = current;
    const origin = snapshot?.services.find((service) => service.id === id)?.origin;
    if (!origin) throw new Error("unavailable");
    const result = await mutate(`/v1/me/services/${encodeURIComponent(id)}/open`, "POST");
    if (
      current?.profile.sessionId !== snapshot?.profile.sessionId ||
      window.localStorage.getItem(sessionKey) !== snapshot?.profile.sessionId
    )
      throw new Error("expired");
    window.location.assign(safeDestination(result, origin));
  },
  async removeService(id) {
    await mutate(`/v1/me/services/${encodeURIComponent(id)}`, "DELETE");
  },
  subscribe(onChange) {
    function storage(event: StorageEvent) {
      if (event.key === null || event.key === sessionKey) {
        revision++;
        signingIn?.abort();
        verifyingReturn = false;
        current = null;
        onChange();
      }
    }
    function returned(event: PageTransitionEvent) {
      if (event.persisted) onChange();
    }
    if (!isWeb || !enabled) return () => {};
    window.addEventListener("storage", storage);
    window.addEventListener("pageshow", returned);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", returned);
    };
  },
};
