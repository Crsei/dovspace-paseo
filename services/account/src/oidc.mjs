import * as oidc from "openid-client";
import { createRemoteJWKSet, jwtVerify, errors } from "jose";
import { AccountError, ensure } from "./common.mjs";

const audience = "dovspace-account";
const callback = "/account-api/auth/callback";
export async function connectProvider(settings) {
  const { issuer, webClientId, webOrigin, webSecret, dev } = settings;
  const config = await oidc.discovery(
    new URL(issuer),
    webClientId,
    webSecret ?? { token_endpoint_auth_method: "none" },
    webSecret ? undefined : oidc.None(),
    {
      timeout: 8,
      execute: dev
        ? [oidc.allowInsecureRequests, oidc.enableNonRepudiationChecks]
        : [oidc.enableNonRepudiationChecks],
    },
  );
  const metadata = config.serverMetadata();
  for (const key of ["authorization_endpoint", "token_endpoint", "jwks_uri"]) {
    ensure(new URL(metadata[key]).origin === new URL(issuer).origin, 503, "untrusted_provider");
  }
  const keys = createRemoteJWKSet(new URL(metadata.jwks_uri), { timeoutDuration: 5000 });
  async function verify(token, options) {
    try {
      const result = await jwtVerify(token, keys, { issuer, algorithms: ["RS256"], ...options });
      return result.payload;
    } catch (error) {
      if (error instanceof errors.JWKSTimeout || !(error instanceof errors.JOSEError)) {
        throw new AccountError(503, "provider_unavailable", { cause: error });
      }
      throw new AccountError(401, "invalid_session", { cause: error });
    }
  }
  return {
    async start() {
      const nonce = oidc.randomNonce();
      const state = oidc.randomState();
      const verifier = oidc.randomPKCECodeVerifier();
      const url = oidc.buildAuthorizationUrl(config, {
        scope: "openid email profile",
        redirect_uri: webOrigin + callback,
        state,
        nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
        code_challenge_method: "S256",
        prompt: "login",
      });
      return { url: url.href, nonce, state, verifier };
    },
    async redeem(query, attempt) {
      const url = new URL(webOrigin + callback);
      url.search = query;
      const tokens = await oidc.authorizationCodeGrant(config, url, {
        pkceCodeVerifier: attempt.verifier,
        expectedState: attempt.state,
        expectedNonce: attempt.nonce,
        idTokenExpected: true,
      });
      const id = tokens.claims();
      const claims = await this.access(tokens.access_token, webClientId);
      ensure(id.sub === claims.sub && id.sid === claims.sid, 401, "identity_changed");
      return { claims, tokens };
    },
    async refresh(refreshToken) {
      let tokens;
      try {
        tokens = await oidc.refreshTokenGrant(config, refreshToken);
      } catch (error) {
        if (error.error === "invalid_grant")
          throw new AccountError(401, "invalid_session", { cause: error });
        throw new AccountError(503, "provider_unavailable", { cause: error });
      }
      return { tokens, claims: await this.access(tokens.access_token, webClientId) };
    },
    async access(token, expectedClient) {
      ensure(typeof token === "string" && token.length < 16384, 401, "invalid_session");
      const claims = await verify(token, {
        audience,
        requiredClaims: ["sub", "sid", "exp", "iat", "azp", "email"],
      });
      ensure(
        (expectedClient
          ? claims.azp === expectedClient
          : settings.clients.has(claims.azp) && claims.azp !== webClientId) &&
          typeof claims.sub === "string" &&
          claims.sub &&
          typeof claims.sid === "string" &&
          claims.sid &&
          claims.email_verified === true &&
          typeof claims.email === "string" &&
          claims.email &&
          claims.typ === "Bearer",
        401,
        "invalid_session",
      );
      return claims;
    },
    async logoutEvent(token) {
      const event = await verify(token, {
        audience: webClientId,
        maxTokenAge: "5m",
        requiredClaims: ["iat", "jti", "events"],
      });
      const logout = event.events?.["http://schemas.openid.net/event/backchannel-logout"];
      ensure(
        logout &&
          typeof logout === "object" &&
          !Array.isArray(logout) &&
          !("nonce" in event) &&
          ((typeof event.sid === "string" && event.sid) ||
            (typeof event.sub === "string" && event.sub)),
        401,
        "invalid_notification",
      );
      return event;
    },
    async revoke(refreshToken) {
      if (refreshToken && metadata.revocation_endpoint)
        await oidc.tokenRevocation(config, refreshToken);
    },
  };
}
