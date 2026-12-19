import * as Linking from "expo-linking";
import { openPmPage } from "@/features/pm-container/navigate";
import { getDesktopHost } from "@/desktop/host";
import { isWeb } from "@/constants/platform";
import { pmGatewayOrigin } from "@/features/pm-container/gateway";
import { pmPathForUrl } from "@/features/pm-container/links";
import { parseHttpUrl } from "./http-url";

export async function openExternalUrl(url: string): Promise<void> {
  const parsed = parseHttpUrl(url);
  if (!parsed) return;
  if (isWeb) {
    // Workbench, Bots and PM all publish absolute links to the same PM deployment.
    const pmPath = pmPathForUrl(parsed, window.location.origin, pmGatewayOrigin);
    if (pmPath) {
      openPmPage(pmPath);
      return;
    }
    const opener = getDesktopHost()?.opener?.openUrl;
    if (typeof opener === "function") {
      await opener(url);
      return;
    }

    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }

  await Linking.openURL(url);
}
