export interface AccountConfig {
  environmentId: string;
  issuer: string;
  apiOrigin: string;
  clientId: string;
  allowLoopback: boolean;
}

export interface BrowserFlow {
  authorizeUrl(redirectUri: string): string;
  state: string;
  signal: AbortSignal;
}

export interface Platform {
  storage: {
    load(): Promise<string | null>;
    save(value: string): Promise<boolean>;
    clear(): Promise<void>;
  };
  random(): Promise<string>;
  challenge(verifier: string): Promise<string>;
  decodeBase64Url(value: string): string;
  login(flow: BrowserFlow): Promise<{ redirectUri: string; url: string }>;
  open(url: string): Promise<void>;
}

export interface Refresh {
  subject: string;
  sid: string;
  refreshToken: string;
}
export interface Session extends Refresh {
  accessToken: string;
  expires: number;
}

export function validAddress(raw: string, allowLoopback: boolean): URL {
  const url = new URL(raw);
  const local = allowLoopback && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    !(url.protocol === "https:" || (url.protocol === "http:" && local)) ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  )
    throw new Error("unavailable");
  return url;
}

export function readConfig(
  input: Partial<AccountConfig> & { enabled?: string },
): AccountConfig | null {
  const { environmentId, issuer, apiOrigin, clientId, allowLoopback = false } = input;
  if (input.enabled !== "true" || !environmentId || !issuer || !apiOrigin || !clientId) return null;
  if (![environmentId, clientId].every((value) => /^[A-Za-z0-9._-]{1,100}$/.test(value)))
    return null;
  try {
    if (
      validAddress(issuer, allowLoopback).href.replace(/\/$/, "") !== issuer ||
      validAddress(apiOrigin, allowLoopback).origin !== apiOrigin
    )
      return null;
    return { environmentId, issuer, apiOrigin, clientId, allowLoopback };
  } catch {
    return null;
  }
}

export function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || !value || Array.isArray(value)) throw new Error("unavailable");
  return value as Record<string, unknown>;
}
export function required(value: unknown): string {
  if (typeof value !== "string" || !value) throw new Error("unavailable");
  return value;
}

export async function request(url: string, init: RequestInit = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
    });
    if (response.redirected || (response.url && response.url !== url))
      throw new Error("unavailable");
    const body = record(await response.json().catch(() => ({})));
    if (!response.ok) {
      if (response.status === 401 || body.error === "invalid_grant") throw new Error("expired");
      if (response.status === 403 && body.error === "reauth_required")
        throw new Error("reauth_required");
      if (response.status === 409) throw new Error("conflict");
      throw new Error("unavailable");
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

export async function discovery({ issuer, allowLoopback }: AccountConfig) {
  const metadata = await request(issuer + "/.well-known/openid-configuration");
  if (metadata.issuer !== issuer) throw new Error("unavailable");
  const endpoint = (raw: unknown) => {
    const url = validAddress(required(raw), allowLoopback);
    if (url.origin !== new URL(issuer).origin) throw new Error("unavailable");
    return url.href;
  };
  return {
    authorize: endpoint(metadata.authorization_endpoint),
    token: endpoint(metadata.token_endpoint),
  };
}

export async function exchange(
  config: AccountConfig,
  platform: Platform,
  endpoint: string,
  grant: Record<string, string>,
  binding: string | Refresh,
): Promise<Session> {
  const { issuer, clientId } = config;
  const tokens = await request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, ...grant }).toString(),
  });
  const accessToken = required(tokens.access_token);
  const refreshToken = required(tokens.refresh_token);
  if (required(tokens.token_type).toLowerCase() !== "bearer") throw new Error("unavailable");
  // OIDC Core 3.1.3.7: only consume tokens directly from the trusted TLS token endpoint.
  // The API checks signature and audience before any user identity is accepted.
  const claims = (token: string) => {
    const parts = token.split(".");
    if (parts.length !== 3 || !parts[2]) throw new Error("unavailable");
    const decode = (data: string) => record(JSON.parse(platform.decodeBase64Url(data)));
    const header = decode(parts[0]);
    const payload = decode(parts[1]);
    if (
      !["RS256", "ES256", "EdDSA", "PS256"].includes(required(header.alg)) ||
      payload.iss !== issuer ||
      typeof payload.exp !== "number" ||
      payload.exp * 1000 <= Date.now() ||
      typeof payload.iat !== "number" ||
      payload.iat * 1000 > Date.now() + 60_000
    )
      throw new Error("unavailable");
    return payload;
  };
  const access = claims(accessToken);
  const subject = required(access.sub);
  const sid = required(access.sid);
  if (access.azp !== undefined && access.azp !== clientId) throw new Error("unavailable");
  if (typeof binding === "string") {
    const id = claims(required(tokens.id_token));
    const audience = Array.isArray(id.aud) ? id.aud : [id.aud];
    if (
      audience.length !== 1 ||
      audience[0] !== clientId ||
      (id.azp !== undefined && id.azp !== clientId) ||
      id.sub !== subject ||
      id.sid !== sid ||
      id.nonce !== binding
    )
      throw new Error("unavailable");
  } else if (
    binding.subject !== subject ||
    binding.sid !== sid ||
    binding.refreshToken === refreshToken
  ) {
    throw new Error("expired");
  }
  return { accessToken, refreshToken, subject, sid, expires: Number(access.exp) * 1000 };
}

export async function authorize(config: AccountConfig, platform: Platform, signal: AbortSignal) {
  const [endpoints, state, nonce, verifier] = await Promise.all([
    discovery(config),
    platform.random(),
    platform.random(),
    platform.random(),
  ]);
  const challenge = await platform.challenge(verifier);
  if (signal.aborted) throw new Error("cancelled");
  const { url, redirectUri } = await platform.login({
    signal,
    state,
    authorizeUrl(uri) {
      const params = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: uri,
        response_type: "code",
        scope: "openid profile email",
        code_challenge: challenge,
        code_challenge_method: "S256",
        state,
        nonce,
        prompt: "login",
      });
      return endpoints.authorize + "?" + params.toString();
    },
  });
  if (signal.aborted) throw new Error("cancelled");
  const redirect = new URL(url);
  const params = redirect.searchParams;
  if (
    redirect.hash ||
    url.split("?")[0] !== redirectUri ||
    params.getAll("state").length !== 1 ||
    params.get("state") !== state ||
    (params.has("iss") && params.get("iss") !== config.issuer)
  )
    throw new Error("unavailable");
  if (params.has("error") || params.getAll("code").length !== 1) throw new Error("cancelled");
  return exchange(
    config,
    platform,
    endpoints.token,
    {
      grant_type: "authorization_code",
      code: required(params.get("code")),
      code_verifier: verifier,
      redirect_uri: redirectUri,
    },
    nonce,
  );
}
