import { readFileSync } from "node:fs";
import path from "node:path";
import { app, ipcMain, safeStorage, shell } from "electron";
import { createDesktopAccount, desktopConfig, isAccountPage } from "./main-client.js";

const accountWindows = new Set<Electron.WebContents>();

export function registerAccountWindow(contents: Electron.WebContents) {
  accountWindows.add(contents);
  contents.once("destroyed", () => {
    accountWindows.delete(contents);
  });
}

export function registerAccountIpc(trustedOrigin: URL) {
  const account = createDesktopAccount({
    config: desktopConfig({
      packaged: app.isPackaged,
      packageInfo: app.isPackaged
        ? JSON.parse(readFileSync(path.join(app.getAppPath(), "package.json"), "utf8"))
        : undefined,
    }),
    userData: app.getPath("userData"),
    safeStorage,
    open: (url) => shell.openExternal(url),
  });
  // A stale window cannot apply a choice to a different signed-in user.
  const mutations = new Set(["update", "removeService", "openService", "revoke", "revokeAll"]);
  const observed = new WeakMap<Electron.WebContents, number>();
  let generation = 0;
  function notifyOthers(
    sender: Electron.WebContents,
    action: string,
    result: Awaited<ReturnType<typeof account>>,
  ) {
    if (
      (result.ok && ["signIn", "revokeAll"].includes(action)) ||
      action === "signOut" ||
      result.error === "expired"
    )
      generation++;
    if (
      (result.ok &&
        ["signIn", "update", "removeService", "revoke", "revokeAll"].includes(action)) ||
      action === "signOut" ||
      result.error === "expired"
    ) {
      for (const other of accountWindows) {
        if (other !== sender && !other.isDestroyed()) other.send("dovspace:account:changed");
      }
    }
  }
  let signingIn: Electron.WebContents | undefined;
  ipcMain.handle("dovspace:account", async (event, action: unknown, input?: unknown) => {
    const { sender, senderFrame } = event;
    if (!accountWindows.has(sender) || !senderFrame || senderFrame !== sender.mainFrame)
      return { ok: false, error: "unavailable" };
    if (!isAccountPage(senderFrame.url, trustedOrigin)) return { ok: false, error: "unavailable" };
    if (action === "cancel" && signingIn !== sender) return { ok: false, error: "cancelled" };
    if (action === "signIn" && signingIn) return { ok: false, error: "conflict" };
    if (typeof action !== "string") return { ok: false, error: "unavailable" };
    if (mutations.has(action) && observed.get(sender) !== generation)
      return { ok: false, error: "conflict" };
    const startGeneration = generation;
    const cancel = () => {
      if (signingIn === sender) void account("cancel");
    };
    if (action === "signIn") {
      signingIn = sender;
      sender.once("destroyed", cancel);
      sender.once("did-start-loading", cancel);
    }
    try {
      const result = await account(action, input);
      if (action === "read" && result.ok && generation === startGeneration)
        observed.set(sender, generation);
      notifyOthers(sender, action, result);
      return result;
    } finally {
      if (action === "signIn") {
        signingIn = undefined;
        if (!sender.isDestroyed()) {
          sender.removeListener("destroyed", cancel);
          sender.removeListener("did-start-loading", cancel);
        }
      }
    }
  });
}
