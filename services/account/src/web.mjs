import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { digest, ensure, ticket, transaction } from "./common.mjs";
import { accept, active, revoke } from "./store.mjs";

function seal(settings, key, grant) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", settings.sessionKey, iv);
  cipher.setAAD(Buffer.from(key));
  const data = Buffer.concat([cipher.update(JSON.stringify(grant)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}
function unseal(settings, key, value) {
  const bytes = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", settings.sessionKey, bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(key));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8"),
  );
}

export function webCookies(settings, req, res) {
  const prefix =
    "dsac_" + digest(settings.issuer + "\0" + settings.environmentId).slice(0, 16) + "_";
  const cookies = (req.headers.cookie ?? "").split(";").map((c) => c.trim());
  const output = [];
  return {
    get(name) {
      const matched = cookies.filter((c) => c.startsWith(prefix + name + "="));
      if (matched.length !== 1) return null;
      const value = matched[0].slice((prefix + name + "=").length);
      return /^[\w-]{43}$/.test(value) ? digest(value) : null;
    },
    set(name, value, ttl = 0) {
      const same = name === "flow" ? "Lax" : "Strict";
      const secure = settings.webOrigin.startsWith("https:") ? "; Secure" : "";
      output.push(
        prefix +
          name +
          "=" +
          value +
          "; Path=/account-api; HttpOnly; SameSite=" +
          same +
          "; Max-Age=" +
          ttl +
          secure,
      );
      res.setHeader("Set-Cookie", output);
    },
  };
}
export const returnPath = "/settings/dovspace-account";
export async function begin(pool, provider, cookies, body) {
  ensure(body.returnTo === returnPath);
  const flow = await provider.start();
  const binding = ticket();
  await transaction(pool, async (db) => {
    await db.query("DELETE FROM ds_attempts WHERE digest=$1 OR expires_at<=now()", [
      cookies.get("flow"),
    ]);
    await db.query(
      `INSERT INTO ds_attempts(digest,state,nonce,verifier,previous_grant)
      VALUES ($1,$2,$3,$4,(SELECT digest FROM ds_web_grants WHERE digest=$5 AND expires_at>now()))`,
      [digest(binding), flow.state, flow.nonce, flow.verifier, cookies.get("session")],
    );
  });
  cookies.set("flow", binding, 300);
  return { url: flow.url };
}

function pack(settings, key, tokens, claims) {
  ensure(tokens.refresh_token, 401, "missing_refresh");
  return seal(settings, key, {
    refresh: tokens.refresh_token,
    exp: claims.exp,
    subject: claims.sub,
    sid: claims.sid,
  });
}

// Store only a coarse label, never the full User-Agent or a device fingerprint.
function browserLabel(ua = "") {
  const browser =
    [
      ["Edg/", "Edge"],
      ["Firefox/", "Firefox"],
      ["Chrome/", "Chrome"],
      ["Safari/", "Safari"],
    ].find(([part]) => ua.includes(part))?.[1] ?? "Web";
  const platform = ["Android", "iPhone", "iPad", "Windows", "Macintosh", "Linux"].find((key) =>
    ua.includes(key),
  );
  return platform ? browser + " · " + platform : browser;
}
export async function callback(pool, settings, provider, cookies, url, userAgent) {
  const {
    rows: [flow],
  } = await pool.query(
    "DELETE FROM ds_attempts WHERE digest=$1 AND state=$2 AND expires_at>now() RETURNING *",
    [cookies.get("flow"), url.searchParams.get("state")],
  );
  if (!flow) return "failed";
  cookies.set("flow", "");
  if (url.searchParams.get("error") === "access_denied") return "cancelled";
  const { claims, tokens } = await provider.redeem(url.search, flow);
  const value = ticket();
  const key = digest(value);
  await transaction(pool, async (db) => {
    const sessionId = await accept(db, claims, browserLabel(userAgent));
    // A strict cookie may not accompany a cross-site redirect. Observe the grant
    // that existed at the start, including sign-outs in another tab during login.
    if (flow.previous_grant) {
      const old = await db.query("DELETE FROM ds_web_grants WHERE digest=$1 AND expires_at>now()", [
        flow.previous_grant,
      ]);
      ensure(old.rowCount === 1, 401, "login_superseded");
    }
    await db.query(
      "INSERT INTO ds_web_grants(digest,session_id,sealed,expires_at) VALUES($1,$2,$3,now()+interval '24 hours')",
      [key, sessionId, pack(settings, key, tokens, claims)],
    );
  });
  cookies.set("session", value, 86400);
  return "success";
}

// Lock the account before the grant, matching remote revocation lock order.
// Every concurrent request sees the result of the preceding refresh, including across Web workers.
export async function webAccount(db, settings, provider, cookies, expected, logout) {
  const key = cookies.get("session");
  ensure(key, 401, "expired");
  const {
    rows: [ref],
  } = await db.query("SELECT session_id FROM ds_web_grants WHERE digest=$1 AND expires_at>now()", [
    key,
  ]);
  ensure(ref && (expected === undefined || expected === ref.session_id), 401, "expired");
  const user = await active(db, ref.session_id, settings.issuer);
  ensure(user.client === settings.webClientId, 401, "expired");
  const {
    rows: [row],
  } = await db.query("SELECT sealed FROM ds_web_grants WHERE digest=$1 FOR UPDATE", [key]);
  ensure(row, 401, "expired");
  const stored = unseal(settings, key, row.sealed);
  if (logout) {
    cookies.set("session", "");
    return { user, revoke: stored.refresh };
  }
  if (stored.exp <= Date.now() / 1000 + 20) {
    const result = await provider.refresh(stored.refresh).catch((error) => {
      if (error.status === 401) return null;
      throw error;
    });
    if (!result || result.claims.sub !== user.subject || result.claims.sid !== user.sid) {
      await revoke(db, user.accountId, user.sid);
      return null;
    }
    const { tokens, claims } = result;
    await db.query("UPDATE ds_web_grants SET sealed=$2 WHERE digest=$1", [
      key,
      pack(settings, key, tokens, claims),
    ]);
    await db.query("UPDATE ds_accounts SET email=$2 WHERE id=$1", [user.accountId, claims.email]);
    user.email = claims.email;
  }
  await db.query("UPDATE ds_sessions SET last_used_at=now() WHERE id=$1", [user.sessionId]);
  return { user };
}
