import { getIsElectron } from "@/constants/platform";
import { getElectronHost } from "@/desktop/electron/host";
import type { AccountAdapter, AccountSnapshot } from "./adapter";

function bridge() {
  return getIsElectron() ? getElectronHost()?.account : undefined;
}

async function invoke<T = void>(action: string, input?: unknown): Promise<T> {
  const result = await bridge()?.invoke(action, input);
  if (!result?.ok) throw new Error(result?.error ?? "unavailable");
  return result.value as T;
}

export const accountAdapter: AccountAdapter = {
  configured: async () => !!bridge() && invoke<boolean>("configured"),
  hasSession: () => invoke<boolean>("hasSession"),
  signIn: () => invoke<void>("signIn"),
  cancel: () => invoke("cancel"),
  signOut: () => invoke("signOut"),
  read: () => invoke<AccountSnapshot>("read"),
  update: (displayName, version) => invoke("update", { displayName, version }),
  revoke: (id) => invoke("revoke", id),
  revokeAll: () => invoke("revokeAll"),
  openService: (id) => invoke("openService", id),
  removeService: (id) => invoke("removeService", id),
  subscribe: (onChange) => bridge()?.subscribe(onChange) ?? (() => {}),
};
