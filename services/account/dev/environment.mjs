import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { developmentRealm } from "./realm.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

const ports = {
  ACCOUNT_IDP_PORT: 37420,
  ACCOUNT_API_PORT: 37421,
  ACCOUNT_WEB_PORT: 37422,
  ACCOUNT_DB_PORT: 37423,
  ACCOUNT_MAIL_PORT: 37424,
  ACCOUNT_PM_PORT: 37429,
};
for (const key of Object.keys(ports)) {
  const port = Number(process.env[key] ?? ports[key]);
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error("Invalid port: " + key);
  ports[key] = port;
}
const local =
  root + ".local/" + (ports.ACCOUNT_IDP_PORT === 37420 ? "" : ports.ACCOUNT_IDP_PORT + "/");
const loopback = (port) => "http://127.0.0.1:" + port;
const webOrigin = loopback(ports.ACCOUNT_WEB_PORT);
const apiOrigin = loopback(ports.ACCOUNT_API_PORT);
const issuer = loopback(ports.ACCOUNT_IDP_PORT) + "/realms/dovspace";
const pmOrigin = loopback(ports.ACCOUNT_PM_PORT);
function compose(args) {
  execFileSync(
    "docker",
    [
      "compose",
      "-p",
      "dovspace-account-" + ports.ACCOUNT_IDP_PORT,
      "-f",
      "dev/compose.yaml",
      ...args,
    ],
    { cwd: root, env: { ...process.env, ...ports, ACCOUNT_DATA_DIR: local }, stdio: "inherit" },
  );
}
function prepare() {
  mkdirSync(local, { mode: 0o700, recursive: true });
  if ((statSync(local).mode & 0o077) !== 0)
    throw new Error("The development directory must be private");
  for (const key of ["database-password", "pm-secret", "session-key"]) {
    if (!existsSync(local + key))
      writeFileSync(local + key, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" });
  }
  writeFileSync(
    local + "realm.json",
    JSON.stringify(developmentRealm({ webOrigin, pmOrigin }), null, 2),
    { mode: 0o644 },
  );
  const environment = {
    EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENABLED: "true",
    EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENVIRONMENT_ID: "dovspace-local-" + ports.ACCOUNT_IDP_PORT,
    EXPO_PUBLIC_DOVSPACE_ACCOUNT_ISSUER: issuer,
    EXPO_PUBLIC_DOVSPACE_ACCOUNT_API_ORIGIN: apiOrigin,
    EXPO_PUBLIC_DOVSPACE_ACCOUNT_DESKTOP_CLIENT_ID: "dovspace-desktop",
    EXPO_PUBLIC_DOVSPACE_ACCOUNT_PM_DESKTOP_CLIENT_ID: "dovspace-pm-desktop",
    EXPO_PUBLIC_DOVSPACE_ACCOUNT_MOBILE_CLIENT_ID: "dovspace-mobile",
    DOVSPACE_ACCOUNT_DEV_ORIGIN: apiOrigin,
  };
  writeFileSync(
    local + "app.env",
    Object.entries(environment)
      .map(([k, v]) => k + "=" + v + "\n")
      .join(""),
    { mode: 0o600 },
  );
  writeFileSync(
    local + "config.json",
    JSON.stringify(
      {
        environmentId: environment.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENVIRONMENT_ID,
        development: true,
        issuer,
        webOrigin,
        port: ports.ACCOUNT_API_PORT,
        webClientId: "dovspace-web",
        clients: {
          "dovspace-desktop": "Desktop",
          "dovspace-mobile": "Mobile",
          "dovspace-pm-desktop": "PM Desktop",
        },
        database: {
          host: "127.0.0.1",
          port: ports.ACCOUNT_DB_PORT,
          user: "postgres",
          database: "accounts",
          passwordFile: local + "database-password",
        },
        sessionKeyFile: local + "session-key",
        services: [
          {
            id: "pm-demo",
            name: "Demo PM",
            origin: pmOrigin,
            clientId: "dovspace-pm",
            secretFile: local + "pm-secret",
          },
        ],
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
}
export async function ready() {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(issuer + "/.well-known/openid-configuration", {
        signal: AbortSignal.timeout(2000),
      });
      if (r.ok && (await r.json()).issuer === issuer) return;
    } catch {
      /* container not listening yet */
    }
    await delay(1000);
  }
  throw new Error("Development identity provider did not start");
}
export function run(mode) {
  if (mode === "down") return compose(["down"]);
  if (mode === "up") {
    prepare();
    compose(["up", "-d"]);
    return ready().then(() =>
      console.log(
        "Account development issuer ready:",
        issuer,
        "Mail inbox:",
        loopback(ports.ACCOUNT_MAIL_PORT),
      ),
    );
  }
  if (mode === "web") {
    const args = [
      "--env-file=" + local + "app.env",
      root + "../../node_modules/expo/bin/cli",
      "start",
      "--port",
      String(ports.ACCOUNT_WEB_PORT),
      "--localhost",
      "--max-workers",
      "3",
    ];
    execFileSync(process.execPath, args, {
      cwd: root + "../../packages/app",
      stdio: "inherit",
      env: {
        ...process.env,
        CI: "1",
        APP_VARIANT: "development",
        EXPO_OFFLINE: "1",
        EXPO_NO_TELEMETRY: "1",
        PASEO_PM_DEV_ORIGIN: pmOrigin,
      },
    });
    return;
  }
  if (mode === "serve") {
    process.env.DOVSPACE_ACCOUNT_CONFIG = local + "config.json";
    return import("../src/index.mjs");
  }
  if (mode === "prepare") return prepare();
  throw new Error("Expected up, down, prepare, web or serve");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await run(process.argv[2]);
