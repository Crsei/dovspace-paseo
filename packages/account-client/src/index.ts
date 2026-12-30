import {
  authorize,
  discovery,
  exchange,
  record,
  request,
  required,
  validAddress,
  type AccountConfig,
  type Platform,
  type Session,
  type Refresh,
} from "./oauth";
export { readConfig, type AccountConfig, type BrowserFlow, type Platform } from "./oauth";

function items(value: unknown) {
  if (!Array.isArray(value)) throw new Error("unavailable");
  return value.map(record);
}
function checkedId(value: string) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-][A-Za-z0-9._-]{0,199}$/.test(value))
    throw new Error("unavailable");
  return value;
}

// Shared by Electron main processes and Expo Native. Only the active client owns credentials.
export function createAccountClient(config: AccountConfig | null, platform: Platform) {
  let generation = 0;
  let pending: AbortController | undefined;
  let current: Session | undefined;
  let refreshing: Promise<Session> | undefined;
  let persistent = false;
  let writes = Promise.resolve();
  function persist<T>(operation: () => Promise<T>) {
    const result = writes.then(operation);
    writes = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
  function configured() {
    if (!config) throw new Error("unavailable");
    return config;
  }
  function check(epoch: number) {
    if (epoch !== generation) throw new Error("cancelled");
  }
  async function clear() {
    generation++;
    pending?.abort();
    pending = undefined;
    refreshing = undefined;
    current = undefined;
    await persist(() => platform.storage.clear());
  }
  async function save(session: Session, epoch: number) {
    const { refreshToken, subject, sid } = session;
    await persist(async () => {
      check(epoch);
      const ok = await platform.storage
        .save(JSON.stringify({ refreshToken, subject, sid }))
        .catch(() => false);
      if (!ok || epoch !== generation) await platform.storage.clear();
      check(epoch);
      persistent = ok;
      current = session;
    });
  }
  function api(session: Session, path: string, method = "GET", body?: unknown) {
    return request(configured().apiOrigin + "/v1/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + session.accessToken,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }
  async function profile(session: Session) {
    const me = await api(session, "me");
    if (me.emailVerified !== true || typeof me.version !== "number") throw new Error("unavailable");
    return {
      accountId: required(me.accountId),
      email: required(me.email),
      emailVerified: true,
      displayName: required(me.displayName),
      version: me.version,
      sessionId: required(me.sessionId),
    };
  }
  async function signIn() {
    if (pending || refreshing) throw new Error("conflict");
    const epoch = ++generation;
    const attempt = new AbortController();
    pending = attempt;
    const timer = setTimeout(() => attempt.abort(), 180_000);
    function ensureActive() {
      check(epoch);
      if (attempt.signal.aborted) throw new Error("timeout");
    }
    try {
      const session = await authorize(configured(), platform, attempt.signal);
      ensureActive();
      await profile(session);
      ensureActive();
      clearTimeout(timer);
      await save(session, epoch);
    } catch (error) {
      ensureActive();
      throw error;
    } finally {
      if (pending === attempt) pending = undefined;
      clearTimeout(timer);
    }
  }
  async function restore(epoch: number) {
    let previous: Refresh | undefined = current;
    if (!previous) {
      const saved = await persist(() => platform.storage.load());
      if (!saved) throw new Error("expired");
      const raw = record(JSON.parse(saved));
      previous = {
        refreshToken: required(raw.refreshToken),
        sid: required(raw.sid),
        subject: required(raw.subject),
      };
    }
    check(epoch);
    const endpoints = await discovery(configured());
    check(epoch);
    // A rotating refresh token must not be replayed after an ambiguous response or crash.
    current = undefined;
    await persist(() => platform.storage.clear());
    check(epoch);
    const session = await exchange(
      configured(),
      platform,
      endpoints.token,
      {
        grant_type: "refresh_token",
        refresh_token: previous.refreshToken,
      },
      previous,
    );
    await save(session, epoch);
    return session;
  }
  async function active() {
    configured();
    if (pending) throw new Error("conflict");
    if (current && current.expires > Date.now() + 20_000) return current;
    if (!refreshing) {
      const operation = restore(generation).finally(() => {
        if (refreshing === operation) refreshing = undefined;
      });
      refreshing = operation;
    }
    return refreshing;
  }
  async function run<T>(operation: (session: Session) => Promise<T>) {
    const epoch = generation;
    try {
      const session = await active();
      check(epoch);
      const result = await operation(session);
      check(epoch);
      return result;
    } catch (error) {
      check(epoch);
      if (error instanceof Error && error.message === "expired") await clear();
      throw error;
    }
  }
  async function services(session: Session) {
    return items((await api(session, "me/services")).items).map(({ id, name, origin }) => ({
      id: checkedId(required(id)),
      name: required(name),
      origin: validAddress(required(origin), configured().allowLoopback).origin,
    }));
  }
  return {
    async configured() {
      return !!config;
    },
    async hasSession() {
      return (
        !!config && (!!current || !!refreshing || !!(await persist(() => platform.storage.load())))
      );
    },
    signIn,
    async cancel() {
      if (!pending) return;
      generation++;
      pending.abort();
      pending = undefined;
    },
    async signOut() {
      const session = current;
      await clear();
      if (!session) throw new Error("offline");
      await api(session, "auth/logout", "POST");
    },
    read() {
      return run(async (session) => {
        const [user, devices, teams] = await Promise.all([
          profile(session),
          api(session, "me/sessions"),
          services(session),
        ]);
        return {
          profile: user,
          services: teams,
          storage: persistent ? ("persistent" as const) : ("session" as const),
          sessions: items(devices.items).map(
            ({ id, label, createdAt, lastUsedAt, current: isCurrent }) => ({
              id: checkedId(required(id)),
              label: required(label),
              createdAt: required(createdAt),
              lastUsedAt: required(lastUsedAt),
              current: isCurrent === true,
            }),
          ),
        };
      });
    },
    async update(displayName: string, version: number) {
      await run((session) => api(session, "me", "PATCH", { displayName, version }));
    },
    async revoke(id: string) {
      await run((session) => api(session, "me/sessions/" + checkedId(id) + "/revoke", "POST"));
    },
    async revokeAll() {
      await run((session) => api(session, "me/sessions/revoke-all", "POST"));
      await clear();
    },
    async openService(id: string) {
      const epoch = generation;
      const url = await run(async (session) => {
        const service = (await services(session)).find((item) => item.id === id);
        if (!service) throw new Error("unavailable");
        check(epoch);
        const result = await api(session, "me/services/" + checkedId(id) + "/open", "POST");
        const target = new URL(required(result.url));
        if (
          target.origin !== service.origin ||
          target.protocol !== new URL(service.origin).protocol ||
          target.username ||
          target.password
        )
          throw new Error("unavailable");
        return target.href;
      });
      check(epoch);
      await platform.open(url);
    },
    async removeService(id: string) {
      await run((session) => api(session, "me/services/" + checkedId(id), "DELETE"));
    },
  };
}
