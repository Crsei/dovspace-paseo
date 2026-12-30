// Exercises the real API and PostgreSQL in a new schema. The browser smoke separately
// performs authorization, token verification and recovery against the local Keycloak.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { loadSettings } from "../src/config.mjs";
import { accountServer } from "../src/server.mjs";
import { ticket, ensure } from "../src/common.mjs";

const settings = loadSettings(new URL("../.local/config.json", import.meta.url));
assert(
  settings.dev &&
    settings.database.host === "127.0.0.1" &&
    settings.database.database === "accounts",
);
const schema = "test_" + randomUUID().replaceAll("-", "");
const pool = new Pool({ ...settings.database, options: "-c search_path=" + schema });
const issued = new Map();
const team = settings.services.get("pm-demo");
const webHeaders = { "X-Dovspace-Account": "1", Origin: settings.webOrigin };
const serviceHeaders = {
  "X-Dovspace-Service": team.id,
  Authorization: "Bearer " + team.credential,
};
function issue(sub = randomUUID(), azp = "dovspace-desktop", extra = {}) {
  const value = ticket();
  issued.set(value, {
    iss: settings.issuer,
    sub,
    sid: randomUUID(),
    email: "test@example.invalid",
    azp,
    auth_time: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 600,
    ...extra,
  });
  return value;
}
function auth(token) {
  return { Authorization: "Bearer " + token };
}
let refreshed = 0;
const provider = {
  async access(value, client) {
    const claims = issued.get(value);
    ensure(
      claims && (client ? claims.azp === client : claims.azp === "dovspace-desktop"),
      401,
      "invalid_session",
    );
    return claims;
  },
  async start() {
    return { url: settings.issuer, nonce: ticket(), state: ticket(), verifier: ticket() };
  },
  async redeem(query) {
    const code = new URLSearchParams(query).get("code");
    const claims = issued.get(code);
    return { claims, tokens: { refresh_token: code } };
  },
  async refresh(code) {
    refreshed++;
    return {
      claims: { ...issued.get(code), exp: Date.now() / 1000 + 500 },
      tokens: { refresh_token: ticket() },
    };
  },
  async logoutEvent(code) {
    return issued.get(code);
  },
};
const server = accountServer({ pool, settings, provider });
let origin;
before(async () => {
  await pool.query("CREATE SCHEMA " + schema);
  await pool.query(await readFile(new URL("../src/schema.sql", import.meta.url), "utf8"));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  server.close();
  try {
    await pool.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
  } finally {
    await pool.end();
  }
});
async function call(path, headers = {}, body, method = body ? "POST" : "GET", expected = 200) {
  const res = await fetch(origin + path, {
    headers: { "content-type": "application/json", ...headers },
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: "manual",
  });
  assert.equal(res.status, expected, path);
  return res.json();
}
const me = "/v1/me";
test("stable identity is scoped by subject; stale edits and cross-account session revocation fail", async () => {
  const sub = randomUUID();
  const a = auth(issue(sub)),
    b = auth(issue(sub)),
    c = auth(issue());
  const [one, two, foreign] = await Promise.all([call(me, a), call(me, b), call(me, c)]);
  assert.equal(one.accountId, two.accountId);
  assert.notEqual(one.accountId, foreign.accountId);
  assert.notEqual(one.sessionId, two.sessionId);
  await call(me, a, { version: 1, displayName: "Visible on both" }, "PATCH");
  await call(me, b, { version: 1, displayName: "Conflict" }, "PATCH", 409);
  assert.equal((await call(me, b)).displayName, "Visible on both");
  await call(me + "/sessions/" + foreign.sessionId + "/revoke", a, {}, "POST", 404);
  await call(me + "/sessions/" + two.sessionId + "/revoke", a, {});
  await call(me, b, undefined, "GET", 401);
  assert.equal((await call(me, c)).accountId, foreign.accountId);
  assert.equal((await call(me + "/sessions", a)).items.length, 1);
});
test("directory requires service credentials, confirmed identity and a single-use account-bound open request", async () => {
  const sub = randomUUID();
  const user = auth(issue(sub));
  const accessToken = issue(sub, team.clientId);
  const identity = "/v1/integration/identity";
  const link = "/v1/integration/link";
  await call(identity, user, { accessToken }, "POST", 401);
  const pm = await call(identity, serviceHeaders, { accessToken });
  const ref = { accountId: pm.accountId, sessionId: pm.sessionId };
  const path = me + "/services";
  assert.equal((await call(path, user)).items.length, 0);
  await call(link, serviceHeaders, ref);
  assert.equal((await call(path, user)).items[0].origin, team.origin);
  const url = new URL((await call(path + "/" + team.id + "/open", user, {})).url);
  assert.equal(url.origin, team.origin);
  const openId = url.searchParams.get("openId");
  await call(
    identity,
    serviceHeaders,
    { accessToken: issue(randomUUID(), team.clientId), openId },
    "POST",
    403,
  );
  assert.equal(
    (await call(identity, serviceHeaders, { accessToken, openId })).accountId,
    pm.accountId,
  );
  await call(identity, serviceHeaders, { accessToken, openId }, "POST", 403);
  await call("/v1/integration/check", serviceHeaders, ref);
  await call(me + "/sessions/" + pm.sessionId + "/revoke", user, {});
  await call("/v1/integration/check", serviceHeaders, ref, "POST", 401);
  await call("/v1/integration/unlink", serviceHeaders, ref);
  assert.equal((await call(path, user)).items.length, 0);
});
test("web authorization is cookie-bound and one-use; concurrent refresh survives version conflicts", async () => {
  const start = "/account-api/auth/start";
  const body = { returnTo: "/settings/dovspace-account" };
  await call(start, { ...webHeaders, Origin: "https://example.invalid" }, body, "POST", 403);
  await call(start, webHeaders, { returnTo: "https://example.invalid" }, "POST", 400);
  const first = await fetch(origin + start, {
    method: "POST",
    headers: { ...webHeaders, "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  assert.equal(first.status, 200);
  const flow = first.headers.get("set-cookie").split(";")[0];
  const {
    rows: [{ state }],
  } = await pool.query("SELECT state FROM ds_attempts");
  const code = issue(randomUUID(), settings.webClientId, { exp: Date.now() / 1000 });
  const url = origin + "/account-api/auth/callback?code=" + code + "&state=" + state;
  const opts = { redirect: "manual", headers: { cookie: flow } };
  assert.match((await fetch(url, { redirect: "manual" })).headers.get("location"), /failed/);
  const res = await fetch(url, opts);
  assert.match(res.headers.get("location"), /success/);
  assert.match((await fetch(url, opts)).headers.get("location"), /failed/);
  const grant = res.headers.getSetCookie().find((h) => h.includes("_session="));
  assert(grant.includes("HttpOnly") && grant.includes("SameSite=Strict"));
  const cookie = grant.split(";")[0];
  const {
    rows: [{ session_id, sealed }],
  } = await pool.query("SELECT session_id,sealed FROM ds_web_grants");
  assert(!sealed.includes(code));
  const valid = { ...webHeaders, cookie, "x-dovspace-session": session_id };
  const path = "/account-api/v1/me";
  await call(
    path,
    { ...valid, "x-dovspace-session": randomUUID() },
    { displayName: "stale", version: 1 },
    "PATCH",
    401,
  );
  await call(path, valid, { displayName: "stale", version: 99 }, "PATCH", 409);
  await Promise.all([call(path, valid), call(path, valid)]);
  assert.equal(refreshed, 1);
  const pending = await fetch(origin + start, {
    method: "POST",
    headers: { ...valid, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const secondFlow = pending.headers.get("set-cookie").split(";")[0];
  const pendingState = (await pool.query("SELECT state FROM ds_attempts")).rows[0].state;
  await call(path + "/sessions/revoke-all", valid, {});
  await call(path, valid, undefined, "GET", 401);
  const late = await fetch(
    origin +
      "/account-api/auth/callback?code=" +
      issue(randomUUID(), settings.webClientId) +
      "&state=" +
      pendingState,
    {
      redirect: "manual",
      headers: { cookie: secondFlow },
    },
  );
  assert.match(late.headers.get("location"), /failed/);
  assert.equal((await pool.query("SELECT 1 FROM ds_web_grants")).rowCount, 0);
});
test("logout notification and recently verified identity are scoped to one login", async () => {
  const sub = randomUUID(),
    sid = randomUUID();
  const a = auth(
    issue(sub, "dovspace-desktop", { sid, auth_time: Math.floor(Date.now() / 1000) - 350 }),
  );
  const b = auth(issue(sub));
  await call(me, a);
  await call(me, b);
  await call(me + "/sessions/revoke-all", a, {}, "POST", 403);
  const event = issue(sub, "dovspace-web", { sid, jti: randomUUID() });
  for (let i = 0; i < 2; i++) {
    const r = await fetch(origin + "/v1/auth/backchannel-logout", {
      method: "POST",
      body: new URLSearchParams({ logout_token: event }),
    });
    assert.equal(r.status, 200);
  }
  await call(me, a, undefined, "GET", 401);
  assert((await call(me, b)).accountId);
});
