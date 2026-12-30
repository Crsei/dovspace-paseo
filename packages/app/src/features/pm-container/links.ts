import { isLoopbackEndpoint } from "@/hosts/connection-display";

/** Only PM router pages participate in the iframe handshake. Keep query values opaque:
 * a returnTo or a document path may itself contain encoded slashes. */
export function isPmPagePath(path: string): boolean {
  // eslint-disable-next-line no-control-regex -- Reject literal controls and backslashes in frame URLs.
  if (/[\\\u0000-\u001f]/.test(path)) return false;
  const pathname = path.split(/[?#]/, 1)[0] ?? "";
  if (pathname !== "/pm" && !pathname.startsWith("/pm/")) return false;
  if (/%2e|%2f|%5c|\/\.{1,2}(?:\/|$)/i.test(pathname)) return false;
  // Account flows require a top-level document. Agent Web is a separate app.
  return !/^\/pm\/(?:account|invitations\/accept|connect-agent|agent|assets|legal\.html|[^/]+\/agent)(?:\/|$)/i.test(
    pathname,
  );
}

/** Never translate a URL from another PM deployment into a local workspace ID. */
export function pmPathForUrl(url: URL, appOrigin: string, gatewayOrigin?: string): string | null {
  if (url.username || url.password) return null;
  if (url.origin !== appOrigin) {
    if (!gatewayOrigin) return null;
    if (url.origin !== gatewayOrigin) {
      if (!isLoopbackEndpoint(url.hostname)) return null;
      const gateway = new URL(gatewayOrigin);
      if (
        !isLoopbackEndpoint(gateway.hostname) ||
        url.protocol !== gateway.protocol ||
        url.port !== gateway.port
      )
        return null;
    }
    if (url.pathname === "/" && !url.search && !url.hash) return "/pm/";
  }
  if (!isPmPagePath(url.pathname)) return null;
  return url.pathname + url.search + url.hash;
}

// Never retain OAuth, invitation or signed-download material in a page history.
export function safeLocation(path: string) {
  return (
    !/[\\\p{Cc}]/u.test(path) &&
    !/(?:[?#&]|%26|%3[fF])(?:[\w-]*token|code|secret|password|signature|invitation|key)(?:=|%3d)/i.test(
      path,
    )
  );
}
