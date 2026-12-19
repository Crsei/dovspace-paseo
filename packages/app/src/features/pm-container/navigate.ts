import { router, type Href } from "expo-router";
import { isPmPagePath } from "./links";

// PM owns the embedded router. Its registered handler can also bring a retained
// frame back to the foreground when a plugin was opened on top of it.
let navigateInFrame: ((path: string) => void) | null = null;

export function registerPmNavigation(navigate: (path: string) => void) {
  navigateInFrame = navigate;
  return () => {
    if (navigateInFrame === navigate) navigateInFrame = null;
  };
}

export function openPmPage(path: string) {
  if (!isPmPagePath(path)) return;
  if (navigateInFrame) navigateInFrame(path);
  else router.push({ pathname: "/project-management", params: { pmPath: path } } as Href);
}
