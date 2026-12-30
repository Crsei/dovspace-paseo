const { getDefaultConfig } = require("expo/metro-config");
const { resolve } = require("metro-resolver");
const http = require("node:http");
const https = require("node:https");
const path = require("path");

const projectRoot = __dirname;
const appNodeModulesRoot = path.resolve(projectRoot, "node_modules");
const appSrcRoot = path.resolve(projectRoot, "src");
const isWatchdogBuild = process.env.PASEO_WATCHDOG_BUILD === "1";
const isFdroidBuild = process.env.PASEO_FDROID_BUILD === "1";
const fdroidModuleOverrides = {
  "expo-camera": path.resolve(appSrcRoot, "fdroid/expo-camera.tsx"),
  "expo-notifications": path.resolve(appSrcRoot, "fdroid/expo-notifications.ts"),
};
const customWebPlatform = (process.env.PASEO_WEB_PLATFORM ?? "")
  .trim()
  .replace(/^\./, "")
  .toLowerCase();

const config = getDefaultConfig(projectRoot);
config.resolver.assetExts.push("woff2");
// Expo inlines the public manifest into expo-constants. A cached transform
// from another dev server must not send PM links to a different deployment.
const pmDevOrigin = new URL(process.env.PASEO_PM_DEV_ORIGIN ?? require("./pm-dev-origin.cjs"))
  .origin;
config.cacheVersion = [
  isWatchdogBuild ? "watchdog" : "standard",
  process.env.APP_VARIANT ?? "production",
  pmDevOrigin,
  process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENABLED ?? "",
  process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENVIRONMENT_ID ?? "",
  process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ISSUER ?? "",
  process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_API_ORIGIN ?? "",
  process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_MOBILE_CLIENT_ID ?? "",
  process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_MOBILE_REDIRECT_ORIGIN ?? "",
].join(":");
const defaultResolveRequest = config.resolver.resolveRequest ?? resolve;

// Keep app exports deterministic across dev machines and CI. Metro's Watchman
// crawler behavior depends on the host Watchman build/capabilities, while the
// node crawler is the path used when Watchman is absent.
config.resolver.useWatchman = false;

const escapedAppSrcRoot = appSrcRoot
  .split(path.sep)
  .map((segment) => segment.replace(/[|\\{}()[\]^$+*?.]/g, "\\$&"))
  .join("[\\\\/]");
const pathSeparatorPattern = "[\\\\/]";

config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  react: path.join(appNodeModulesRoot, "react"),
  "react-dom": path.join(appNodeModulesRoot, "react-dom"),
  "react/jsx-runtime": path.join(appNodeModulesRoot, "react/jsx-runtime"),
  "react/jsx-dev-runtime": path.join(appNodeModulesRoot, "react/jsx-dev-runtime"),
};
config.resolver.blockList = new RegExp(
  `(^${escapedAppSrcRoot}${pathSeparatorPattern}.*\\.(test|spec)\\.(ts|tsx)$|${pathSeparatorPattern}__tests__${pathSeparatorPattern}.*)$`,
);

function isLocalModuleImport(moduleName) {
  return (
    moduleName.startsWith("./") ||
    moduleName.startsWith("../") ||
    moduleName.startsWith("@/") ||
    path.isAbsolute(moduleName)
  );
}

function resolveWithCustomWebOverlay(context, moduleName, platform) {
  const shouldResolveCustomWebVariant =
    platform === "web" &&
    customWebPlatform.length > 0 &&
    customWebPlatform !== "web" &&
    isLocalModuleImport(moduleName);

  if (shouldResolveCustomWebVariant) {
    const overlayContext = {
      ...context,
      // Resolve only "<custom-platform>.<ext>" variants in overlay mode.
      sourceExts: context.sourceExts.map((ext) => `${customWebPlatform}.${ext}`),
      preferNativePlatform: false,
    };

    try {
      return defaultResolveRequest(overlayContext, moduleName, null);
    } catch {
      // Ignore overlay misses and continue with normal web resolution.
    }
  }

  return defaultResolveRequest(context, moduleName, platform);
}

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    isWatchdogBuild &&
    platform === "android" &&
    /[/\\]Renderer[/\\]shims[/\\]/.test(context.originModulePath) &&
    /implementations\/(ReactFabric|ReactNativeRenderer)-prod$/.test(moduleName)
  ) {
    return defaultResolveRequest(context, moduleName.replace(/-prod$/, "-profiling"), platform);
  }
  if (isFdroidBuild && platform === "android" && fdroidModuleOverrides[moduleName]) {
    return resolveWithCustomWebOverlay(context, fdroidModuleOverrides[moduleName], platform);
  }

  return resolveWithCustomWebOverlay(context, moduleName, platform);
};

if (process.env.PASEO_SERVE_SIM_PREVIEW === "1") {
  const { simMiddleware } = require("serve-sim/middleware");
  const originalEnhanceMiddleware = config.server?.enhanceMiddleware;
  config.server = config.server ?? {};
  config.server.enhanceMiddleware = (metroMiddleware, server) => {
    const middleware = originalEnhanceMiddleware
      ? originalEnhanceMiddleware(metroMiddleware, server)
      : metroMiddleware;
    const serveSimulator = simMiddleware({
      basePath: "/.sim",
      device: process.env.PASEO_SERVE_SIM_DEVICE_UDID,
    });
    return (req, res, next) => {
      serveSimulator(req, res, (error) => {
        if (error) {
          if (next) {
            next(error);
            return;
          }
          throw error;
        }
        middleware(req, res, next);
      });
    };
  };
}

/** The account service is opt-in, gets only its own cookies and validates the browser's Origin. */
function createDevProxy(targetValue, account = false) {
  const target = new URL(targetValue);
  const transport = target.protocol === "https:" ? https : http;
  return (req, res) => {
    const url = req.url ?? "/";
    const pathname = url.split("?", 1)[0];
    if (
      account
        ? !pathname.startsWith("/account-api/")
        : pathname !== "/pm" &&
          !pathname.startsWith("/pm/") &&
          pathname !== "/pm-api" &&
          !pathname.startsWith("/pm-api/")
    )
      return false;
    const headers = account ? { host: target.host } : { ...req.headers, host: target.host };
    if (account) {
      for (const key of [
        "origin",
        "content-type",
        "content-length",
        "user-agent",
        "x-dovspace-account",
        "x-dovspace-session",
      ]) {
        if (req.headers[key]) headers[key] = req.headers[key];
      }
      headers.cookie = (req.headers.cookie ?? "")
        .split(";")
        .map((item) => item.trim())
        .filter((item) => item.startsWith("dsac_"))
        .join("; ");
    }
    // Dev only: PM validates Origin against its configured PUBLIC_ORIGIN. The
    // production edge never rewrites Origin; there it is set to the shared origin.
    if (!account && headers.origin) headers.origin = target.origin;
    const upstream = transport.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port,
        method: req.method,
        path: url,
        headers,
      },
      (response) => {
        res.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502, { "content-type": "application/json" });
      if (!res.destroyed)
        res.end(
          JSON.stringify({ error: account ? "account_unavailable" : "pm_dev_edge_unavailable" }),
        );
    });
    res.on("close", () => {
      if (!res.writableFinished) upstream.destroy();
    });
    req.pipe(upstream);
    return true;
  };
}

{
  const pmDevProxy = createDevProxy(pmDevOrigin);
  const accountOrigin = process.env.DOVSPACE_ACCOUNT_DEV_ORIGIN;
  const accountProxy =
    process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENABLED === "true" &&
    /^http:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(accountOrigin ?? "")
      ? createDevProxy(accountOrigin, true)
      : null;
  const previousEnhanceMiddleware = config.server?.enhanceMiddleware;
  config.server = config.server ?? {};
  config.server.enhanceMiddleware = (metroMiddleware, server) => {
    const middleware = previousEnhanceMiddleware
      ? previousEnhanceMiddleware(metroMiddleware, server)
      : metroMiddleware;
    return (req, res, next) => {
      if (accountProxy?.(req, res)) return;
      if (pmDevProxy(req, res)) return;
      middleware(req, res, next);
    };
  };
}

module.exports = config;
