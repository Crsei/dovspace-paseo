import { afterEach, expect, it, vi } from "vitest";
import { createAccountClient, readConfig, type Platform } from "../src";

const config = {
  issuer: "https://login.example.test",
  apiOrigin: "https://account.example.test",
  clientId: "desktop",
  environmentId: "test",
  allowLoopback: false,
};
function encode(value: unknown) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
function token(extra: Record<string, unknown>) {
  const now = Math.floor(Date.now() / 1000);
  return [
    encode({ alg: "RS256" }),
    encode({ iss: config.issuer, sub: "user", sid: "login", iat: now, exp: now + 300, ...extra }),
    "fixture",
  ].join(".");
}
function fixture() {
  let saved: string | null = null;
  let nonce = "";
  let round = 0;
  const state = {
    mismatch: false,
    revoked: false,
    redirect: "https://team.example.test/pm",
    delay: null as Promise<void> | null,
  };
  const platform: Platform = {
    storage: {
      async load() {
        return saved;
      },
      async save(value) {
        saved = value;
        return true;
      },
      async clear() {
        saved = null;
      },
    },
    random: async () => crypto.randomUUID(),
    challenge: async () => "test-challenge",
    decodeBase64Url: (raw) => Buffer.from(raw, "base64url").toString(),
    login: async ({ authorizeUrl, state: csrf }) => {
      const redirectUri = "sh.example:/callback";
      const start = new URL(authorizeUrl(redirectUri));
      expect(start.searchParams.get("code_challenge_method")).toBe("S256");
      nonce = start.searchParams.get("nonce")!;
      return { redirectUri, url: redirectUri + "?code=approval&state=" + csrf };
    },
    open: vi.fn(async () => {}),
  };
  const fakeFetch = vi.fn(async (url: string) => {
    const { issuer, clientId } = config;
    if (url.endsWith("openid-configuration"))
      return Response.json({
        issuer,
        authorization_endpoint: issuer + "/auth",
        token_endpoint: issuer + "/token",
      });
    if (url.endsWith("/token")) {
      round++;
      await state.delay;
      return Response.json({
        token_type: "Bearer",
        access_token: token({ azp: clientId, aud: "dovspace-account" }),
        id_token: token({ aud: clientId, nonce: state.mismatch ? "unrelated" : nonce }),
        refresh_token: "rotating-" + round,
      });
    }
    if (state.revoked) return Response.json({ error: "revoked" }, { status: 401 });
    if (url.endsWith("/me"))
      return Response.json({
        accountId: "person",
        sessionId: "login",
        email: "local@example.test",
        emailVerified: true,
        displayName: "Test",
        version: 1,
      });
    if (url.endsWith("/services"))
      return Response.json({
        items: [{ id: "svc", name: "Team", origin: "https://team.example.test" }],
      });
    if (url.endsWith("/open")) return Response.json({ url: state.redirect });
    return Response.json({ items: [] });
  });
  vi.stubGlobal("fetch", fakeFetch);
  return {
    client: createAccountClient(config, platform),
    state,
    platform,
    fakeFetch,
    round: () => round,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it("opens local mode without discovery or persisted credentials when disabled", async () => {
  const { platform, fakeFetch } = fixture();
  const local = createAccountClient(readConfig({ ...config, enabled: "false" }), platform);
  expect(await local.configured()).toBe(false);
  expect(await local.hasSession()).toBe(false);
  await expect(local.signIn()).rejects.toThrow("unavailable");
  expect(fakeFetch).not.toHaveBeenCalled();
  expect(readConfig({ ...config, enabled: "true", apiOrigin: "http://127.0.0.1:8099" })).toBeNull();
});

it("ignores a mismatched nonce before accepting or persisting an account", async () => {
  const { client, state } = fixture();
  state.mismatch = true;
  await expect(client.signIn()).rejects.toThrow("unavailable");
  expect(await client.hasSession()).toBe(false);
});

it("never restores a cancelled login after an authorization response arrives", async () => {
  const { client, state, round } = fixture();
  const stop = Promise.withResolvers<void>();
  state.delay = stop.promise;
  const login = client.signIn();
  await vi.waitFor(() => expect(round()).toBe(1));
  await client.cancel();
  stop.resolve();
  await expect(login).rejects.toThrow("cancelled");
  expect(await client.hasSession()).toBe(false);
});

it("rotates once for concurrent reads after restart and removes revoked credentials", async () => {
  const { client, state, platform, round } = fixture();
  await client.signIn();
  const restored = createAccountClient(config, platform);
  const [first, second] = await Promise.all([restored.read(), restored.read()]);
  expect(first.profile).toEqual(second.profile);
  expect(JSON.stringify(first)).not.toContain("rotating");
  expect(round()).toBe(2);
  expect(await platform.storage.load()).toContain("rotating-2");
  state.revoked = true;
  await expect(restored.read()).rejects.toThrow("expired");
  expect(await restored.hasSession()).toBe(false);
});

it("prevents refresh completion after sign-out from relinking a local profile", async () => {
  const { client, state, platform, round } = fixture();
  await client.signIn();
  const restored = createAccountClient(config, platform);
  const stop = Promise.withResolvers<void>();
  state.delay = stop.promise;
  const refresh = restored.read();
  await vi.waitFor(() => expect(round()).toBe(2));
  await expect(restored.signOut()).rejects.toThrow("offline");
  stop.resolve();
  await expect(refresh).rejects.toThrow("cancelled");
  expect(await restored.hasSession()).toBe(false);
});

it("only opens a team page on that service's registered origin", async () => {
  const { client, state, platform } = fixture();
  await client.signIn();
  await client.openService("svc");
  expect(platform.open).toHaveBeenCalledWith("https://team.example.test/pm");
  state.redirect = "https://elsewhere.example.test/pm";
  await expect(client.openService("svc")).rejects.toThrow("unavailable");
  state.redirect = "blob:https://team.example.test/embedded";
  await expect(client.openService("svc")).rejects.toThrow("unavailable");
  expect(platform.open).toHaveBeenCalledTimes(1);
});

it("does not initiate discovery if the user signed out during credential restore", async () => {
  const { platform, client, fakeFetch } = fixture();
  await client.signIn();
  const stored = await platform.storage.load();
  const pending = Promise.withResolvers<string | null>();
  const loading = Promise.withResolvers<void>();
  platform.storage.load = async () => {
    loading.resolve();
    return pending.promise;
  };
  const other = createAccountClient(config, platform);
  fakeFetch.mockClear();
  const read = other.read();
  await loading.promise;
  const logout = other.signOut();
  pending.resolve(stored);
  await expect(read).rejects.toThrow("cancelled");
  await expect(logout).rejects.toThrow("offline");
  expect(fakeFetch).not.toHaveBeenCalled();
});
