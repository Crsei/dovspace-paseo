import Constants from "expo-constants";
import { isDev, isWeb } from "@/constants/platform";
import defaultPmDevOrigin from "../../../pm-dev-origin.cjs";

export const pmGatewayOrigin: string | undefined =
  isWeb && isDev ? (Constants.expoConfig?.extra?.pmDevOrigin ?? defaultPmDevOrigin) : undefined;

/** Trusted plugin clients use this public origin to distinguish the shared PM
 * proxy from a separately deployed PM. Session data stays in the browser. */
export function publishPmGateway(): void {
  if (!isWeb || typeof document === "undefined" || !/^https?:$/.test(window.location.protocol))
    return;
  const meta =
    document.querySelector<HTMLMetaElement>('meta[name="paseo-pm-gateway"]') ??
    document.createElement("meta");
  meta.name = "paseo-pm-gateway";
  meta.content = pmGatewayOrigin ?? window.location.origin;
  if (!meta.isConnected) document.head.appendChild(meta);
}
