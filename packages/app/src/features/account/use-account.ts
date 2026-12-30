import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { isWeb } from "@/constants/platform";
import { getIsAppVisible } from "@/utils/app-visibility";
import { createAccountController } from "./controller";
import { accountAdapter } from "./platform";

export const account = createAccountController(accountAdapter);

export function useAccount() {
  const state = useSyncExternalStore(account.subscribe, account.getState, account.getState);
  const active = state.status === "online" || state.status === "offline";

  useEffect(() => {
    if (!active) return;
    const check = () => {
      if (getIsAppVisible()) void account.refresh(true);
    };
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") check();
    });
    if (isWeb) {
      window.addEventListener("offline", account.offline);
      window.addEventListener("online", check);
    }
    const timer = setInterval(check, 45_000);
    return () => {
      subscription.remove();
      if (isWeb) {
        window.removeEventListener("offline", account.offline);
        window.removeEventListener("online", check);
      }
      clearInterval(timer);
    };
  }, [active]);
  return state;
}
