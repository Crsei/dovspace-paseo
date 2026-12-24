import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import pmOrigin from "../pm-dev-origin.cjs";

// Same loopback hostname as the PM dev gateway: the browser supplies its HttpOnly cookie.
// Never sign in on the user's behalf or expose a general PM proxy.
const port = Number(process.env.PM_PRESENT_PORT ?? 4390);
const host = `127.0.0.1:${port}`;
const prefix = "/pm-api/api/v1/";
const reads =
  /^(?:auth\/me|workspaces(?:\/[a-f0-9-]{36}\/(?:entities(?:\/[\w-]+)?|tasks\/[\w-]+\/comments|projects\/[\w-]+\/product-changes))?)$/i;
const entry = fileURLToPath(
  new URL("../src/features/pm-container/presentation/standalone.web.tsx", import.meta.url),
);
const { outputFiles } = await build({
  entryPoints: [entry],
  bundle: true,
  platform: "browser",
  jsx: "automatic",
  minify: true,
  write: false,
  outfile: "stage.js",
  define: { "process.env.NODE_ENV": '"production"' },
});
const assets = new Map(
  outputFiles.map((file) => [
    file.path.endsWith(".css") ? "/stage.css" : "/stage.js",
    file.contents,
  ]),
);
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="pm-origin" content="${pmOrigin}"><title>项目展示空间 · Dovspace</title><link rel="stylesheet" href="/stage.css"><script defer src="/stage.js"></script></head><body style="margin:0"><div id="root"></div></body></html>`;
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  res.setHeader("Referrer-Policy", "no-referrer");
  if (
    req.headers.host !== host ||
    req.method !== "GET" ||
    !req.url?.startsWith("/") ||
    req.url.startsWith("//")
  )
    return res.writeHead(403).end();
  const url = new URL(`http://${host}${req.url}`);
  if (url.pathname.startsWith(prefix)) {
    if (
      req.headers["sec-fetch-site"] !== "same-origin" ||
      !reads.test(url.pathname.slice(prefix.length))
    )
      return res.writeHead(403).end();
    const cookie = req.headers.cookie?.split(/;\s*/).find((v) => v.startsWith("pm_v4_session="));
    const controller = new AbortController();
    res.on("close", () => controller.abort());
    try {
      const response = await fetch(pmOrigin + url.pathname + url.search, {
        redirect: "error",
        headers: cookie ? { cookie } : {},
        signal: controller.signal,
      });
      const body = await response.arrayBuffer();
      res
        .writeHead(response.status, { "Content-Type": "application/json" })
        .end(new Uint8Array(body));
    } catch {
      if (!res.destroyed) res.writeHead(502).end();
    }
    return;
  }
  const asset = assets.get(url.pathname);
  if (asset)
    return res
      .writeHead(200, {
        "Content-Type": url.pathname.endsWith(".css") ? "text/css" : "text/javascript",
      })
      .end(asset);
  if (
    url.pathname !== "/" &&
    !/^\/pm\/[a-f0-9-]{36}\/projects\/[\w-]+\/(workbench|story)\/?$/i.test(url.pathname)
  )
    return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html);
}).listen(port, "127.0.0.1", () => console.log(`Dovspace 展示空间 http://${host}/`));
