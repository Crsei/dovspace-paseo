// Only non-secret public clients are imported in the disposable local realm.
export function developmentRealm({ webOrigin, pmOrigin }) {
  function client(clientId, redirectUris) {
    return {
      clientId,
      enabled: true,
      publicClient: true,
      protocol: "openid-connect",
      redirectUris,
      standardFlowEnabled: true,
      directAccessGrantsEnabled: false,
      implicitFlowEnabled: false,
      fullScopeAllowed: false,
      attributes: { "pkce.code.challenge.method": "S256" },
      defaultClientScopes: ["profile", "email", "basic"],
      protocolMappers: [
        {
          name: "Dovspace Account API",
          protocol: "openid-connect",
          protocolMapper: "oidc-audience-mapper",
          config: {
            "included.custom.audience": "dovspace-account",
            "access.token.claim": "true",
            "id.token.claim": "false",
          },
        },
      ],
    };
  }
  const desktop = ["http://127.0.0.1/dovspace/account/callback"];
  return {
    realm: "dovspace",
    displayName: "Dovspace",
    loginTheme: "dovspace",
    enabled: true,
    sslRequired: "none",
    registrationAllowed: true,
    registrationEmailAsUsername: true,
    loginWithEmailAllowed: true,
    duplicateEmailsAllowed: false,
    verifyEmail: true,
    resetPasswordAllowed: true,
    bruteForceProtected: true,
    internationalizationEnabled: true,
    supportedLocales: ["en", "zh-CN"],
    defaultLocale: "en",
    smtpServer: {
      host: "mail",
      port: "1025",
      from: "identity@dovspace.invalid",
      fromDisplayName: "Dovspace",
    },
    revokeRefreshToken: true,
    refreshTokenMaxReuse: 0,
    accessTokenLifespan: 180,
    ssoSessionIdleTimeout: 3600,
    ssoSessionMaxLifespan: 86400,
    clients: [
      client("dovspace-web", [webOrigin + "/account-api/auth/callback"]),
      client("dovspace-desktop", desktop),
      client("dovspace-pm-desktop", desktop),
      client("dovspace-mobile", ["sh.paseo.debug://dovspace/account/callback"]),
      client("dovspace-pm", [pmOrigin + "/pm-api/api/v1/auth/dovspace/callback"]),
    ],
  };
}
