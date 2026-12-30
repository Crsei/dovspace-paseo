import { readFileSync, lstatSync } from "node:fs";
import { isAbsolute } from "node:path";

function secret(file) {
  if (typeof file !== "string" || !isAbsolute(file)) throw new Error("Use an absolute secret file");
  const info = lstatSync(file);
  if (!info.isFile() || (info.mode & 0o077) !== 0 || info.uid !== process.getuid()) {
    throw new Error("Secrets must be owned by this process user and private");
  }
  const text = readFileSync(file, "utf8").trim();
  if (text.length < 32) throw new Error("Missing or short service secret");
  return text;
}

export function loadSettings(file) {
  if (!file) throw new Error("Set DOVSPACE_ACCOUNT_CONFIG or run the isolated development setup");
  const input = JSON.parse(readFileSync(file, "utf8"));
  const dev = input.development === true;
  if (dev && process.env.NODE_ENV === "production")
    throw new Error("Cannot use a dev realm in production");
  function endpoint(value, originOnly = true) {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (originOnly && value !== url.origin) ||
      (!originOnly && url.href.replace(/\/$/, "") !== value) ||
      (!dev && loopback) ||
      (url.protocol !== "https:" && !(dev && loopback && url.protocol === "http:"))
    ) {
      throw new Error("Expected a trusted HTTPS endpoint or development loopback");
    }
    return value;
  }
  function identifier(value) {
    if (typeof value !== "string" || !/^[\w.-]{1,80}$/.test(value))
      throw new Error("Invalid identifier");
    return value;
  }
  const { clients, services } = registrations(input, identifier, endpoint);
  const key = secret(input.sessionKeyFile);
  if (!/^[0-9a-f]{64}$/i.test(key)) throw new Error("Expected a 32-byte hex session key");
  const { passwordFile, host, database, user, port } = input.database;
  if (!host || !user || !database || !Number.isInteger(port) || !Number.isInteger(input.port))
    throw new Error("Missing account database or port");
  return {
    dev,
    environmentId: identifier(input.environmentId),
    issuer: endpoint(input.issuer, false),
    webOrigin: endpoint(input.webOrigin),
    webClientId: input.webClientId,
    webSecret: dev && !input.webSecretFile ? undefined : secret(input.webSecretFile),
    clients,
    services,
    sessionKey: Buffer.from(key, "hex"),
    port: input.port,
    database: {
      host,
      database,
      user,
      port,
      password: secret(passwordFile),
      ssl: dev ? false : { rejectUnauthorized: true },
      connectionTimeoutMillis: 5000,
      statement_timeout: 10000,
      idle_in_transaction_session_timeout: 20000,
    },
  };
}

function registrations(input, identifier, endpoint) {
  const clients = new Map([[identifier(input.webClientId), "Web"]]);
  for (const [key, name] of Object.entries(input.clients ?? {})) {
    if (clients.has(key) || typeof name !== "string")
      throw new Error("Invalid client registration");
    clients.set(identifier(key), name);
  }
  const services = new Map();
  const usedClients = new Set(clients.keys());
  const usedSecrets = new Set();
  for (const s of input.services ?? []) {
    const credential = secret(s.secretFile);
    if (
      services.has(s.id) ||
      usedClients.has(s.clientId) ||
      usedSecrets.has(credential) ||
      typeof s.name !== "string" ||
      !s.name.trim()
    )
      throw new Error("Invalid service registration");
    usedClients.add(identifier(s.clientId));
    usedSecrets.add(credential);
    services.set(identifier(s.id), {
      id: s.id,
      name: s.name,
      origin: endpoint(s.origin),
      clientId: s.clientId,
      credential,
    });
  }
  return { clients, services };
}
