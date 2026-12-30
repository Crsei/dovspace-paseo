import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export class AccountError extends Error {
  constructor(status, code, options) {
    super(code, options);
    this.status = status;
  }
}
export function ensure(value, status = 400, code = "invalid_request") {
  if (!value) throw new AccountError(status, code);
}
export function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}
export function matches(value, expected) {
  return (
    typeof value === "string" &&
    timingSafeEqual(Buffer.from(digest(value)), Buffer.from(digest(expected)))
  );
}
export function ticket() {
  return randomBytes(32).toString("base64url");
}
export function uuid(value) {
  ensure(typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value));
  return value;
}
export async function transaction(pool, fn) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await fn(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}
