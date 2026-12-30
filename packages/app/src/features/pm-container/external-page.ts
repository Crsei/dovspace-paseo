import { isPmPagePath, safeLocation } from "./links";

/** A native handoff may select a page, never a different PM server. */
export function externalPmPage(
  origin: string | undefined,
  route: string | string[] | undefined,
): string | undefined {
  if (!origin || (Array.isArray(route) && route.length !== 1)) return undefined;
  try {
    const gateway = new URL(origin);
    if (
      !["https:", "http:"].includes(gateway.protocol) ||
      gateway.username ||
      gateway.password ||
      !safeLocation(origin)
    )
      return undefined;
    const page = Array.isArray(route) ? route[0] : route;
    if (!page) return gateway.href;
    if (!isPmPagePath(page) || !safeLocation(page)) return undefined;
    const url = new URL(page, gateway);
    if (url.origin !== gateway.origin || !isPmPagePath(url.pathname)) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}
