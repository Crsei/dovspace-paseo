import { createHash, randomBytes } from "node:crypto";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import {
  createAccountClient,
  readConfig,
  type AccountConfig,
  type BrowserFlow,
  type Platform,
} from "@getpaseo/account-client";

interface DesktopOptions {
  config: AccountConfig | null;
  userData: string;
  safeStorage: Pick<
    Electron.SafeStorage,
    "isEncryptionAvailable" | "getSelectedStorageBackend" | "encryptString" | "decryptString"
  >;
  open(url: string): Promise<void>;
}

export function desktopConfig(options: {
  packaged: boolean;
  packageInfo?: unknown;
  pmDesktop?: boolean;
}) {
  // Installed apps only trust public metadata baked into the signed application package.
  const source = options.packaged
    ? (options.packageInfo as { dovspaceAccount?: Record<string, string> })?.dovspaceAccount
    : undefined;
  if (options.packaged && !source) return null;
  return readConfig(
    options.packaged
      ? {
          enabled: source?.enabled,
          environmentId: source?.environmentId,
          clientId: source?.clientId,
          issuer: source?.issuer,
          apiOrigin: source?.apiOrigin,
          allowLoopback: false,
        }
      : {
          enabled: process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENABLED,
          environmentId: process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENVIRONMENT_ID,
          issuer: process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ISSUER,
          apiOrigin: process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_API_ORIGIN,
          clientId: options.pmDesktop
            ? process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_PM_DESKTOP_CLIENT_ID
            : process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_DESKTOP_CLIENT_ID,
          allowLoopback: true,
        },
  );
}

export function desktopStore({
  config,
  userData,
  safeStorage,
}: DesktopOptions): Platform["storage"] {
  const scope = createHash("sha256").update(JSON.stringify(config)).digest("hex");
  const path = join(userData, "dovspace-account-" + scope + ".bin");
  const available = () =>
    safeStorage.isEncryptionAvailable() &&
    (process.platform !== "linux" ||
      !["unknown", "basic_text"].includes(safeStorage.getSelectedStorageBackend()));
  return {
    async load() {
      try {
        const buffer = await readFile(path);
        if (!available()) return null;
        const decoded = JSON.parse(safeStorage.decryptString(buffer));
        return decoded.scope === scope && typeof decoded.data === "string" ? decoded.data : null;
      } catch {
        return null;
      }
    },
    async save(data) {
      if (!available()) return false;
      const next = path + "." + randomBytes(16).toString("hex");
      const encrypted = safeStorage.encryptString(JSON.stringify({ scope, data }));
      try {
        await writeFile(next, encrypted, { mode: 0o600, flag: "wx" });
        await rename(next, path);
        return true;
      } finally {
        await unlink(next).catch(() => {});
      }
    },
    async clear() {
      await unlink(path).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== "ENOENT") throw error;
      });
    },
  };
}

export function loopbackLogin(
  flow: BrowserFlow,
  open: DesktopOptions["open"],
): ReturnType<Platform["login"]> {
  return new Promise((resolve, reject) => {
    let done = false;
    const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 });
    const finish = (result?: { url: string; redirectUri: string }) => {
      if (done) return;
      done = true;
      flow.signal.removeEventListener("abort", cancel);
      server.close();
      server.closeIdleConnections();
      if (result) resolve(result);
      else reject(new Error(flow.signal.aborted ? "cancelled" : "unavailable"));
    };
    const cancel = () => finish();
    if (flow.signal.aborted) {
      cancel();
      return;
    }
    flow.signal.addEventListener("abort", cancel, { once: true });
    server.once("error", cancel);
    server.listen(0, "127.0.0.1", () => {
      if (done) {
        server.close();
        return;
      }
      const address = server.address();
      if (!address || typeof address === "string") {
        cancel();
        return;
      }
      const host = "127.0.0.1:" + address.port;
      const path = "/dovspace/account/callback";
      const redirectUri = "http://" + host + path;
      server.on("request", (request, response) => {
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader("Connection", "close");
        response.setHeader("Content-Type", "text/plain; charset=utf-8");
        const raw = request.url ?? "";
        const params = new URLSearchParams(raw.slice(raw.indexOf("?") + 1));
        if (
          done ||
          request.method !== "GET" ||
          request.headers.host !== host ||
          !raw.startsWith(path + "?") ||
          params.getAll("state").length !== 1 ||
          params.get("state") !== flow.state ||
          (!params.has("code") && !params.has("error"))
        ) {
          response.writeHead(400).end("Invalid return. Return to your Dovspace login tab.");
          return;
        }
        response
          .writeHead(200)
          .end("请返回 Dovspace 查看登录结果。\nReturn to Dovspace to check the sign-in result.");
        finish({ url: "http://" + host + raw, redirectUri });
      });
      void open(flow.authorizeUrl(redirectUri)).catch(cancel);
    });
  });
}

function isProfileChange(input: unknown): input is { displayName: string; version: number } {
  return (
    !!input &&
    typeof input === "object" &&
    "displayName" in input &&
    typeof input.displayName === "string" &&
    input.displayName.length <= 256 &&
    "version" in input &&
    typeof input.version === "number" &&
    Number.isSafeInteger(input.version)
  );
}

export function isAccountPage(raw: string, expected: URL) {
  try {
    const url = new URL(raw);
    return (
      url.protocol === expected.protocol &&
      url.host === expected.host &&
      !url.username &&
      !url.password &&
      !/^\/(pm|pm-api|agent)(\/|$)/i.test(url.pathname)
    );
  } catch {
    return false;
  }
}

export function createDesktopAccount(options: DesktopOptions) {
  const client = createAccountClient(options.config, {
    storage: desktopStore(options),
    async random() {
      return randomBytes(32).toString("base64url");
    },
    async challenge(verifier) {
      return createHash("sha256").update(verifier).digest("base64url");
    },
    decodeBase64Url(value) {
      return Buffer.from(value, "base64url").toString("utf8");
    },
    login: (flow) => loopbackLogin(flow, options.open),
    open: options.open,
  });
  // No raw server error, authorization URL or credential may reach an IPC caller.
  return async function handle(action: unknown, input?: unknown) {
    try {
      if (action === "configured") return { ok: true, value: await client.configured() };
      if (action === "hasSession") return { ok: true, value: await client.hasSession() };
      if (!options.config) throw new Error("unavailable");
      if (action === "read") return { ok: true, value: await client.read() };
      if (action === "signIn") await client.signIn();
      else if (action === "cancel") await client.cancel();
      else if (action === "signOut") await client.signOut();
      else if (action === "revokeAll") await client.revokeAll();
      else if (action === "update" && isProfileChange(input)) {
        await client.update(input.displayName, input.version);
      } else if (action === "revoke" && typeof input === "string") await client.revoke(input);
      else if (action === "openService" && typeof input === "string")
        await client.openService(input);
      else if (action === "removeService" && typeof input === "string")
        await client.removeService(input);
      else throw new Error("unavailable");
      return { ok: true };
    } catch (error) {
      const allowed = [
        "expired",
        "cancelled",
        "conflict",
        "reauth_required",
        "timeout",
        "unavailable",
      ];
      const reason =
        error instanceof Error && allowed.includes(error.message) ? error.message : "offline";
      return { ok: false, error: reason };
    }
  };
}
