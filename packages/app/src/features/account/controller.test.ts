import { expect, it } from "vitest";
import type { AccountAdapter, AccountSnapshot } from "./adapter";
import { createAccountController } from "./controller";

const sample: AccountSnapshot = {
  profile: {
    accountId: "a",
    displayName: "Alex",
    email: "alex@example.invalid",
    emailVerified: true,
    version: 1,
    sessionId: "desktop",
  },
  sessions: [
    {
      id: "desktop",
      label: "Computer A",
      current: true,
      createdAt: "2026-10-02",
      lastUsedAt: "2026-10-03",
    },
    {
      id: "mobile",
      label: "Phone B",
      current: false,
      createdAt: "2026-10-02",
      lastUsedAt: "2026-10-03",
    },
  ],
  services: [{ id: "team", name: "Team", origin: "https://example.invalid" }],
};

function client(overrides: Partial<AccountAdapter> = {}) {
  const calls: string[] = [];
  let changed = () => {};
  let data = sample;
  const adapter: AccountAdapter = {
    configured: async () => true,
    hasSession: async () => true,
    read: async () => {
      calls.push("read");
      return data;
    },
    signIn: async () => {
      calls.push("signIn");
    },
    cancel: async () => {
      calls.push("cancel");
    },
    signOut: async () => {
      calls.push("signOut");
    },
    update: async (displayName, version) => {
      calls.push("update");
      data = { ...data, profile: { ...data.profile, displayName, version: version + 1 } };
    },
    revoke: async (id) => {
      calls.push("revoke");
      data = { ...data, sessions: data.sessions.filter((session) => session.id !== id) };
    },
    revokeAll: async () => {
      calls.push("revokeAll");
    },
    openService: async () => {
      calls.push("openService");
    },
    removeService: async () => {
      calls.push("removeService");
    },
    subscribe: (listener) => {
      changed = listener;
      return () => {
        changed = () => {};
      };
    },
    ...overrides,
  };
  const account = createAccountController(adapter);
  function ready() {
    return new Promise<void>((resolve) => {
      const stop = account.subscribe(() => {
        if (account.getState().status === "initial") return;
        stop();
        resolve();
      });
    });
  }
  const close = account.subscribe(() => {});
  return { account, adapter, calls, changed, ready, close };
}

it("never calls the account service without configuration or a previous opt-in", async () => {
  const disabled = client({ configured: async () => false });
  await disabled.ready();
  await disabled.account.signIn();
  expect(disabled.account.getState().status).toBe("disabled");
  expect(disabled.calls).toEqual([]);
  disabled.close();
  const local = client({ hasSession: async () => false });
  await local.ready();
  await local.account.refresh(true);
  expect(local.account.getState().status).toBe("local");
  expect(local.calls).toEqual([]);
  await local.account.signIn();
  expect(local.calls).toEqual(["signIn", "read"]);
  expect(local.account.getState().snapshot).toEqual(sample);
  local.close();
});

it("does not restart sign-in or commit a late browser result after cancellation", async () => {
  let complete!: () => void;
  const approval = new Promise<void>((resolve) => {
    complete = resolve;
  });
  let launches = 0;
  const { account, ready, calls, close } = client({
    hasSession: async () => false,
    signIn: () => {
      launches++;
      return approval;
    },
  });
  await ready();
  const request = account.signIn();
  await account.signIn();
  expect(account.getState().operation).toBe("signIn");
  account.cancel();
  complete();
  await request;
  expect(launches).toBe(1);
  expect(calls).toEqual(["cancel"]);
  expect(account.getState()).toEqual({
    status: "local",
    issue: "cancelled",
    snapshot: null,
    operation: null,
  });
  close();
});

it("waits for browser return without reading the account in the outgoing page", async () => {
  const { account, ready, calls, close } = client({
    hasSession: async () => false,
    signIn: async () => "redirecting" as const,
  });
  await ready();
  await account.signIn();
  expect(account.getState().operation).toBe("signIn");
  expect(calls).toEqual([]);
  close();
});

it("rechecks profile and devices after saving, revoking and signing out", async () => {
  const { account, ready, calls, close } = client();
  await ready();
  await account.update("desktop", "Taylor", 1);
  expect(account.getState().snapshot?.profile).toEqual({
    ...sample.profile,
    displayName: "Taylor",
    version: 2,
  });
  await account.revoke("desktop", "mobile");
  expect(account.getState().snapshot?.sessions).toEqual([sample.sessions[0]]);
  await account.signOut();
  expect(account.getState().snapshot).toBeNull();
  await account.refresh(true);
  expect(calls).toEqual(["read", "update", "read", "revoke", "read", "signOut"]);
  close();
});

it("discards prior data and rejects old confirmations after another tab switches identity", async () => {
  const { account, ready, calls, adapter, changed, close } = client();
  await ready();
  const next = { ...sample, profile: { ...sample.profile, sessionId: "next", accountId: "other" } };
  const reloaded = ready();
  adapter.read = async () => next;
  changed();
  expect(account.getState().snapshot).toBeNull();
  await reloaded;
  await account.revokeAll("desktop");
  await account.open("desktop", "team");
  await account.remove("desktop", "team");
  await account.update("desktop", "Stale edit", 1);
  expect(calls).toEqual(["read"]);
  expect(account.getState().snapshot).toEqual(next);
  close();
});

it("does not let a late background read undo sign-out even if remote confirmation fails", async () => {
  const { account, ready, adapter, close } = client({
    signOut: async () => {
      throw new Error("network");
    },
  });
  await ready();
  let finish!: (result: AccountSnapshot) => void;
  adapter.read = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const refresh = account.refresh(true);
  await account.signOut();
  finish(sample);
  await refresh;
  expect(account.getState()).toEqual({
    status: "local",
    snapshot: null,
    issue: "logoutPending",
    operation: null,
  });
  close();
});

it("distinguishes temporary failure from revocation and hides private data in both states", async () => {
  const { account, ready, adapter, close } = client();
  await ready();
  adapter.read = async () => {
    throw new Error("timeout");
  };
  await account.refresh();
  expect(account.getState()).toMatchObject({ status: "offline", snapshot: null });
  adapter.read = async () => sample;
  await account.refresh(true);
  expect(account.getState()).toMatchObject({ status: "online", issue: null });
  adapter.read = async () => {
    throw new Error("expired");
  };
  await account.refresh();
  expect(account.getState()).toMatchObject({ status: "local", snapshot: null, issue: "expired" });
  close();
});

it("displays conflict and recent-authentication requirements without replaying a mutation", async () => {
  const { account, ready, close } = client({
    update: async () => {
      throw new Error("conflict");
    },
    revokeAll: async () => {
      throw new Error("reauth_required");
    },
  });
  await ready();
  await account.update("desktop", "Taylor", 1);
  expect(account.getState()).toMatchObject({ issue: "conflict", snapshot: sample });
  await account.revokeAll("desktop");
  expect(account.getState()).toMatchObject({ issue: "reauth_required", snapshot: sample });
  close();
});

it("hides the signed-in user instantly on disconnect and rechecks before showing data", async () => {
  const { account, ready, adapter, calls, close } = client();
  await ready();
  let finish!: (result: AccountSnapshot) => void;
  adapter.read = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const inFlight = account.refresh(true);
  account.offline();
  expect(account.getState()).toMatchObject({ status: "offline", snapshot: null });
  finish(sample);
  await inFlight;
  expect(account.getState().snapshot).toBeNull();
  adapter.read = async () => {
    throw new Error("expired");
  };
  await account.refresh(true);
  expect(account.getState()).toMatchObject({ status: "local", issue: "expired", snapshot: null });
  account.offline();
  await account.refresh(true);
  expect(calls).toEqual(["read"]);
  close();
});

it("revalidates the original session when a browser reauthentication is cancelled", async () => {
  const { account, calls, ready, close } = client({
    hasSession: async () => ({ resumeWith: "cancelled" as const }),
  });
  await ready();
  expect(calls).toEqual(["read"]);
  expect(account.getState()).toEqual({
    status: "online",
    snapshot: sample,
    operation: null,
    issue: "cancelled",
  });
  close();
});
