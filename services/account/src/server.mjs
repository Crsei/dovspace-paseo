import { createServer } from "node:http";
import { AccountError, ensure, matches, transaction } from "./common.mjs";
import { accept, active, accountRoute, integration, logoutNotification } from "./store.mjs";
import { webCookies, begin, callback, returnPath, webAccount } from "./web.mjs";

async function requestBody(req, form = false) {
  if (req.method === "GET") return {};
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    ensure(size <= 32768, 413, "body_too_large");
    chunks.push(chunk);
  }
  if (!size) return {};
  const type = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
  const data = Buffer.concat(chunks).toString("utf8");
  if (form) {
    ensure(type === "application/x-www-form-urlencoded");
    return Object.fromEntries(new URLSearchParams(data));
  }
  ensure(type === "application/json", 415, "json_required");
  let body;
  try {
    body = JSON.parse(data);
  } catch (error) {
    throw new AccountError(400, "invalid_json", { cause: error });
  }
  ensure(body && typeof body === "object" && !Array.isArray(body));
  return body;
}
function bearer(req) {
  const value = req.headers.authorization?.match(/^Bearer ([^\s,]+)$/i)?.[1];
  ensure(value, 401, "credential_required");
  return value;
}
function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}
function failure(res, error) {
  const known = error instanceof AccountError;
  if (!res.headersSent)
    json(res, known ? error.status : 503, { error: known ? error.message : "service_unavailable" });
  if (!known) console.error("Account request failed", error.name, error.code ?? "unknown");
}

async function handle(deps, req, res) {
  const { pool, settings, provider } = deps;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  const { method, headers } = req;
  const url = new URL(req.url, settings.webOrigin);
  ensure(url.origin === settings.webOrigin);
  const web = url.pathname.startsWith("/account-api/");
  const path = web ? url.pathname.slice("/account-api".length) : url.pathname;
  if (method === "GET" && path === "/health" && !web) {
    await pool.query("SELECT 1");
    return json(res, 200, { status: "ready" });
  }
  if (method === "POST" && path === "/v1/auth/backchannel-logout" && !web) {
    const body = await requestBody(req, true);
    ensure(typeof body.logout_token === "string");
    const event = await provider.logoutEvent(body.logout_token);
    await transaction(pool, (db) => logoutNotification(db, event));
    return json(res, 200, { ok: true });
  }
  const cookies = webCookies(settings, req, res);
  if (web && method === "GET" && path === "/auth/callback") {
    return redirectFromProvider(deps, res, cookies, url, headers["user-agent"]);
  }
  if (web) verifyWebRequest(headers, method, settings.webOrigin);
  const body = await requestBody(req);
  if (web && path === "/auth/start" && method === "POST")
    return json(res, 200, await begin(pool, provider, cookies, body));
  if (!web && path.startsWith("/v1/integration/") && method === "POST") {
    const service = settings.services.get(headers["x-dovspace-service"]);
    ensure(service && matches(bearer(req), service.credential), 401, "service_unauthorized");
    const action = path.slice("/v1/integration/".length);
    const claims =
      action === "identity" ? await provider.access(body.accessToken, service.clientId) : undefined;
    return json(
      res,
      200,
      await transaction(pool, (db) => integration(db, settings, service, action, body, claims)),
    );
  }
  return dispatchUser(deps, req, res, cookies, path, web, body);
}

async function dispatchUser({ pool, settings, provider }, req, res, cookies, path, web, body) {
  const { method, headers } = req;
  const logout = method === "POST" && path === (web ? "/auth/logout" : "/v1/auth/logout");
  if (web && logout) path = "/v1/auth/logout";
  ensure(path.startsWith("/v1/me") || logout, 404, "not_found");
  const expected = headers["x-dovspace-session"];
  // Commit refresh rotation independently from a later business conflict (e.g. stale edit).
  if (web) ensure((path === "/v1/me" && method === "GET") || expected, 401, "session_required");
  const grant = web
    ? await transaction(pool, (db) => webAccount(db, settings, provider, cookies, expected, logout))
    : null;
  ensure(!web || grant, 401, "expired");
  const claims = web ? null : await provider.access(bearer(req));
  const result = await transaction(pool, async (db) => {
    const id = grant ? grant.user.sessionId : await accept(db, claims);
    const user = await active(db, id, settings.issuer);
    if (web) {
      const valid = await db.query(
        "SELECT 1 FROM ds_web_grants WHERE digest=$1 AND session_id=$2 AND expires_at>now() FOR UPDATE",
        [cookies.get("session"), id],
      );
      ensure(valid.rowCount, 401, "expired");
    }
    return accountRoute(db, settings, user, method, path, body);
  });
  if (grant?.revoke)
    void provider.revoke(grant.revoke).catch(() => console.warn("Provider revocation pending"));
  if (web && path === "/v1/me/sessions/revoke-all") cookies.set("session", "");
  return json(res, 200, result);
}

export function accountServer(deps) {
  return createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
    void handle(deps, req, res).catch((error) => failure(res, error));
  });
}

function verifyWebRequest(headers, method, origin) {
  ensure(
    headers["x-dovspace-account"] === "1" &&
      (!headers.origin || headers.origin === origin) &&
      (method === "GET" || headers.origin === origin),
    403,
    "invalid_origin",
  );
}

async function redirectFromProvider({ pool, settings, provider }, res, cookies, url, userAgent) {
  let outcome = "failed";
  try {
    outcome = await callback(pool, settings, provider, cookies, url, userAgent);
  } catch (error) {
    console.warn("Account callback rejected", error.name, error.code ?? "validation");
  }
  res.writeHead(303, { location: returnPath + "?accountLogin=" + outcome });
  return res.end();
}
