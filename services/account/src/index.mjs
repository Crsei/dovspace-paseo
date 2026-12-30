import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { loadSettings } from "./config.mjs";
import { connectProvider } from "./oidc.mjs";
import { accountServer } from "./server.mjs";

const settings = loadSettings(process.env.DOVSPACE_ACCOUNT_CONFIG);
const pool = new Pool(settings.database);
pool.on("error", (err) => console.error("Database connection failed", err.code));
const provider = await connectProvider(settings);
await pool.query(await readFile(new URL("./schema.sql", import.meta.url), "utf8"));
const server = accountServer({ pool, provider, settings });
server.listen(settings.port, "127.0.0.1", () =>
  console.log("Dovspace Account listening on loopback port", settings.port),
);
const cleanup = setInterval(() => {
  void pool
    .query(`DELETE FROM ds_web_grants WHERE expires_at<=now();
    DELETE FROM ds_opens WHERE expires_at<=now();
    DELETE FROM ds_attempts WHERE expires_at<=now();
    DELETE FROM ds_logout_events WHERE created_at<now()-interval '1 day';
    DELETE FROM ds_audit WHERE occurred_at<now()-interval '90 days'`)
    .catch(() => console.error("Account cleanup failed"));
}, 600000);
cleanup.unref();
for (const signal of ["SIGTERM", "SIGINT"])
  process.once(signal, () => {
    clearInterval(cleanup);
    server.close(() => void pool.end());
  });
