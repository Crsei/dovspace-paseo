import { digest, ensure, ticket, uuid } from "./common.mjs";

const valid =
  "s.revoked_at IS NULL AND NOT a.disabled AND s.created_at > now() - interval '24 hours'";
export async function audit(db, account, event, target = null) {
  await db.query("INSERT INTO ds_audit(account_id,event,target) VALUES ($1,$2,$3)", [
    account,
    event,
    target,
  ]);
}

// Only call with verified issuer claims. Never match email to a PM identity.
export async function accept(db, claims, deviceLabel = null) {
  const { iss, sub, sid, azp, email } = claims;
  const name = (String(claims.name || email.split("@")[0]).trim() || email).slice(0, 80);
  const authTime = Number.isSafeInteger(claims.auth_time) ? claims.auth_time : 0;
  const {
    rows: [user],
  } = await db.query(
    `INSERT INTO ds_accounts(issuer,subject,email,display_name) VALUES($1,$2,$3,$4)
     ON CONFLICT(issuer,subject) DO UPDATE SET email=excluded.email
     RETURNING id,disabled,revoked_before`,
    [iss, sub, email, name],
  );
  ensure(
    !user.disabled && (!Number(user.revoked_before) || authTime > Number(user.revoked_before)),
    401,
    "revoked",
  );
  const {
    rows: [session],
  } = await db.query(
    `INSERT INTO ds_sessions(account_id,sid,client,auth_time,device_label)
       SELECT $1,$2,$3,$4,$5 WHERE NOT EXISTS
         (SELECT 1 FROM ds_sessions WHERE account_id=$1 AND sid=$2 AND revoked_at IS NOT NULL)
       ON CONFLICT(account_id,sid,client) DO UPDATE SET last_used_at=now()
         WHERE ds_sessions.revoked_at IS NULL AND ds_sessions.created_at>now()-interval '24 hours'
       RETURNING id,created_at=last_used_at AS fresh`,
    [user.id, sid, azp, authTime, deviceLabel],
  );
  ensure(session, 401, "revoked");
  if (session.fresh) await audit(db, user.id, "login", session.id);
  return session.id;
}

export async function active(db, sessionId, issuer) {
  // Serialize with both device revocation and changes to the account profile. Read
  // the session in a second statement to observe a revocation that just committed.
  await db.query(
    "SELECT id FROM ds_accounts WHERE id=(SELECT account_id FROM ds_sessions WHERE id=$1) FOR UPDATE",
    [uuid(sessionId)],
  );
  const {
    rows: [user],
  } = await db.query(
    `SELECT a.id AS "accountId",a.email,a.display_name AS "displayName",a.version,s.id AS "sessionId",s.sid,
     s.client,s.auth_time AS "authTime",a.subject FROM ds_sessions s JOIN ds_accounts a ON a.id=s.account_id
     WHERE s.id=$1 AND a.issuer=$2 AND ${valid}`,
    [uuid(sessionId), issuer],
  );
  ensure(user, 401, "expired");
  return user;
}
export function profile(user) {
  const { accountId, email, displayName, version, sessionId } = user;
  return { accountId, email, displayName, version, sessionId, emailVerified: true };
}

export async function revoke(db, accountId, sid) {
  const groups = await db.query(
    `UPDATE ds_sessions SET revoked_at=now()
     WHERE account_id=$1 AND ($2::text IS NULL OR sid=$2) AND revoked_at IS NULL RETURNING id`,
    [accountId, sid],
  );
  if (!sid)
    await db.query(
      "UPDATE ds_accounts SET revoked_before=floor(extract(epoch from now()))::bigint WHERE id=$1",
      [accountId],
    );
  if (groups.rowCount) {
    const ids = groups.rows.map((r) => r.id);
    await db.query("DELETE FROM ds_web_grants WHERE session_id=ANY($1::uuid[])", [ids]);
    await db.query("DELETE FROM ds_opens WHERE session_id=ANY($1::uuid[])", [ids]);
    await audit(db, accountId, sid ? "revoke" : "revoke-all", sid ? ids[0] : null);
  }
}
export async function logoutNotification(db, claims) {
  const result = await db.query(
    "INSERT INTO ds_logout_events(digest) VALUES($1) ON CONFLICT DO NOTHING",
    [digest(JSON.stringify([claims.iss, claims.jti]))],
  );
  if (!result.rowCount) return;
  const { rows } = await db.query(
    `SELECT a.id FROM ds_accounts a WHERE a.issuer=$1
       AND ($2::text IS NULL OR a.subject=$2)
       AND ($3::text IS NULL OR EXISTS(SELECT 1 FROM ds_sessions s WHERE s.account_id=a.id AND s.sid=$3))
       FOR UPDATE`,
    [claims.iss, claims.sub ?? null, claims.sid ?? null],
  );
  for (const row of rows) await revoke(db, row.id, claims.sid ?? null);
}

function recent(user) {
  ensure(Number(user.authTime) > Date.now() / 1000 - 300, 403, "reauth_required");
}

export async function accountRoute(db, settings, user, method, path, body) {
  const { accountId } = user;
  if (method === "GET" && path === "/v1/me") return profile(user);
  if (method === "PATCH" && path === "/v1/me") {
    ensure(
      typeof body.displayName === "string" &&
        body.displayName.trim().length > 0 &&
        body.displayName.trim().length <= 80 &&
        !/\p{Cc}/u.test(body.displayName) &&
        Number.isSafeInteger(body.version),
    );
    ensure(body.version === user.version, 409, "stale_profile");
    await db.query("UPDATE ds_accounts SET display_name=$2,version=version+1 WHERE id=$1", [
      accountId,
      body.displayName.trim(),
    ]);
    await audit(db, accountId, "rename");
    return { ...profile(user), displayName: body.displayName.trim(), version: user.version + 1 };
  }
  if (path.startsWith("/v1/me/services"))
    return serviceRouteForUser(db, settings, user, method, path);
  return sessionRoute(db, settings, user, method, path);
}
async function sessionRoute(db, settings, user, method, path) {
  const { accountId, sessionId } = user;
  if (method === "GET" && path === "/v1/me/sessions") {
    const { rows } = await db.query(
      `SELECT s.id,s.client,s.device_label,s.sid,s.created_at AS "createdAt",s.last_used_at AS "lastUsedAt"
       FROM ds_sessions s JOIN ds_accounts a ON a.id=s.account_id
       WHERE a.id=$1 AND ${valid} ORDER BY s.created_at DESC`,
      [accountId],
    );
    // A browser SSO session can include a desktop app and a team. Show the revocation scope together.
    const groups = new Map();
    for (const row of rows) {
      const current = row.sid === user.sid;
      const label =
        row.device_label ??
        settings.clients.get(row.client) ??
        [...settings.services.values()].find((s) => s.clientId === row.client)?.name ??
        "PM";
      const group = groups.get(row.sid);
      if (!group) {
        groups.set(row.sid, {
          id: current ? sessionId : row.id,
          current,
          label,
          createdAt: row.createdAt,
          lastUsedAt: row.lastUsedAt,
        });
      } else {
        group.label += " + " + label;
        group.createdAt = row.createdAt;
        if (row.lastUsedAt > group.lastUsedAt) group.lastUsedAt = row.lastUsedAt;
      }
    }
    const items = [...groups.values()];
    for (const item of items) item.label += " · " + item.id.slice(0, 4).toUpperCase();
    return { items };
  }
  if (method === "POST" && path === "/v1/auth/logout") {
    await revoke(db, accountId, user.sid);
    return { ok: true };
  }
  if (method === "POST" && path === "/v1/me/sessions/revoke-all") {
    recent(user);
    await revoke(db, accountId, null);
    return { ok: true };
  }
  const revokeRoute = path.match(/^\/v1\/me\/sessions\/([^/]+)\/revoke$/);
  if (method === "POST" && revokeRoute) {
    recent(user);
    const {
      rows: [target],
    } = await db.query("SELECT sid FROM ds_sessions WHERE id=$1 AND account_id=$2", [
      uuid(revokeRoute[1]),
      accountId,
    ]);
    ensure(target, 404, "not_found");
    await revoke(db, accountId, target.sid);
    return { ok: true };
  }
  ensure(false, 404, "not_found");
}
async function serviceRouteForUser(db, settings, user, method, path) {
  const { accountId, sessionId } = user;
  if (path === "/v1/me/services" && method === "GET") {
    const { rows } = await db.query(
      "SELECT service_id,origin FROM ds_teams WHERE account_id=$1 ORDER BY service_id",
      [accountId],
    );
    const items = [];
    for (const row of rows) {
      const service = settings.services.get(row.service_id);
      if (service && service.origin === row.origin)
        items.push({ id: service.id, name: service.name, origin: service.origin });
    }
    return { items };
  }
  const serviceRoute = path.match(/^\/v1\/me\/services\/([\w.-]+)(\/open)?$/);
  if (serviceRoute) {
    const [, id, open] = serviceRoute;
    if (method === "DELETE" && !open) {
      await db.query("DELETE FROM ds_teams WHERE account_id=$1 AND service_id=$2", [accountId, id]);
      await audit(db, accountId, "remove-service", id);
      return { ok: true };
    }
    if (method === "POST" && open) {
      const service = settings.services.get(id);
      ensure(service, 404, "service_unavailable");
      const token = ticket();
      const inserted = await db.query(
        `INSERT INTO ds_opens(digest,account_id,service_id,session_id)
         SELECT $1,account_id,service_id,$2 FROM ds_teams WHERE account_id=$3 AND service_id=$4 AND origin=$5`,
        [digest(token), sessionId, accountId, id, service.origin],
      );
      ensure(inserted.rowCount, 404, "service_unavailable");
      const url = new URL("/pm-api/api/v1/auth/dovspace/open", service.origin);
      url.searchParams.set("openId", token);
      return { url: url.href };
    }
  }
  ensure(false, 404, "not_found");
}

export async function integration(db, settings, service, action, body, claims) {
  if (action === "identity") {
    const sessionId = await accept(db, claims);
    const user = await active(db, sessionId, settings.issuer);
    if (body.openId !== undefined) {
      ensure(typeof body.openId === "string" && body.openId.length === 43);
      const result = await db.query(
        `DELETE FROM ds_opens o USING ds_sessions s, ds_teams t
         WHERE o.digest=$1 AND o.account_id=$2 AND o.service_id=$3 AND o.expires_at>now()
         AND o.session_id=s.id AND s.revoked_at IS NULL AND t.account_id=o.account_id AND t.service_id=o.service_id AND t.origin=$4`,
        [digest(body.openId), user.accountId, service.id, service.origin],
      );
      ensure(result.rowCount, 403, "identity_mismatch");
    }
    return profile(user);
  }
  const accountId = uuid(body.accountId);
  if (action === "unlink") {
    await db.query("DELETE FROM ds_teams WHERE account_id=$1 AND service_id=$2", [
      accountId,
      service.id,
    ]);
    await audit(db, accountId, "unlink", service.id);
    return { ok: true };
  }
  const user = await active(db, body.sessionId, settings.issuer);
  ensure(user.accountId === accountId && user.client === service.clientId, 401, "invalid_session");
  if (action === "check") return { ok: true };
  ensure(action === "link", 404, "not_found");
  await db.query(
    `INSERT INTO ds_teams(account_id,service_id,origin) VALUES($1,$2,$3)
    ON CONFLICT(account_id,service_id) DO UPDATE SET origin=excluded.origin`,
    [accountId, service.id, service.origin],
  );
  await audit(db, accountId, "link", service.id);
  return { ok: true };
}
