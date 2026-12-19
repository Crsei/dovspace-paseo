// @vitest-environment jsdom
/// <reference types="vitest/jsdom" />
import { BroadcastChannel } from "node:worker_threads";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  browserProjects,
  browserSession,
  browserWorkspace,
  browserWorkspaces,
  sharesPmSession,
} from "../client/browser-session.js";
import { pmBrowser } from "../client/web.js";

vi.mock("react-native", () => ({ Platform: { OS: "web" } }));

const gateway = "http://127.0.0.1:3225";
const origin = window.location.origin;
const first = "ae28f587-b902-4535-9ca9-eac91ed23023";
const second = "de71eeb9-f39d-413a-a765-5a408132fa4d";
const actor = { id: "browser-user", name: "Ada", email: "ada@example.test" };
const key = `pm.last-workspace.v1:${origin}:${actor.id}`;
const workspace = {
  id: first,
  name: "Personal",
  capabilities: ["domain.read"],
  projectIds: ["PRJ-1", "PRJ-3"],
  cursor: "",
  icon: null,
  color: null,
};

function sharedBrowser() {
  const browser = pmBrowser(origin);
  if (!browser) throw new Error("Expected same-origin PM delivery");
  return browser;
}

beforeEach(() => {
  // Node's global localStorage shadows jsdom's origin-scoped storage on Node 26.
  vi.stubGlobal("localStorage", jsdom.window.localStorage);
});

afterEach(() => {
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe("PM deployment selection", () => {
  it("limits the shared session to the app and the declared gateway", () => {
    expect(pmBrowser(gateway)).toBeNull();
    const meta = document.createElement("meta");
    meta.name = "paseo-pm-gateway";
    meta.content = gateway;
    document.head.append(meta);
    try {
      const browser = pmBrowser("http://localhost:3225");
      expect(browser?.pageUrl(`${gateway}/pm/account/security`)).toBe(
        `${origin}/pm/account/security`,
      );
      expect(browser?.pageUrl(`${gateway}/agent`)).toBe(`${gateway}/agent`);
      expect(browser?.pageUrl("https://elsewhere.test/pm/")).toBe("https://elsewhere.test/pm/");
      expect(pmBrowser("http://[::1]:3225")?.appOrigin).toBe(origin);
    } finally {
      meta.remove();
    }
  });

  it.each([
    "http://localhost:3226",
    "https://localhost:3225",
    "http://pm.test:3225",
    "http://user@localhost:3225",
  ])("does not translate a standalone target: %s", (baseUrl) => {
    expect(sharesPmSession({ baseUrl, appOrigin: origin, gatewayOrigin: gateway })).toBe(false);
  });
});

describe("browser PM directory", () => {
  it("uses only same-origin cookies and includes unmapped memberships and granted projects on later pages", async () => {
    const responses = new Map<string, unknown>([
      ["/pm-api/api/v1/auth/me", { actor: { ...actor, privateField: "discard" } }],
      ["/pm-api/api/v1/workspaces", { items: [workspace, { id: second, name: "Team" }] }],
      [
        `/pm-api/api/v1/workspaces/${first}/entities?kind=project&limit=100`,
        {
          items: [
            { id: "PRJ-1", data: { title: "One" } },
            { id: "PRJ-2", data: { title: "Not granted" } },
          ],
          nextCursor: "page/2?x=1&y=2",
        },
      ],
      [
        `/pm-api/api/v1/workspaces/${first}/entities?kind=project&limit=100&after=page%2F2%3Fx%3D1%26y%3D2`,
        {
          items: [{ id: "PRJ-3", data: { title: "Three", archivedAt: "2026-01-01" } }],
          nextCursor: null,
        },
      ],
    ]);
    vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
      expect(options.credentials).toBe("same-origin");
      expect(options.headers).toBeUndefined();
      expect(options.redirect).toBe("error");
      return Response.json(responses.get(url));
    });
    const read = sharedBrowser().reader(new AbortController().signal, vi.fn());
    expect((await browserSession(read)).actor).toEqual(actor);
    const { items } = await browserWorkspaces(read);
    expect(items.map((item) => item.id)).toEqual([first, second]);
    expect(browserWorkspace(items, second)?.name).toBe("Team");
    expect(browserWorkspace(items, null)).toBeUndefined();
    expect(browserWorkspace(items, "10000000-0000-0000-0000-000000000000")).toBeUndefined();
    expect(browserWorkspace([workspace], null)?.id).toBe(first);
    expect(await browserProjects(read, items[0]!)).toEqual({
      items: [
        { id: "PRJ-1", title: "One", status: null, archived: false },
        { id: "PRJ-3", title: "Three", status: null, archived: true },
      ],
      truncated: false,
    });
  });

  it("never requests projects without domain read or with an empty project grant", async () => {
    const read = vi.fn();
    const empty = { items: [], truncated: false };
    expect(await browserProjects(read, { ...workspace, capabilities: [] })).toEqual(empty);
    expect(await browserProjects(read, { ...workspace, projectIds: [] })).toEqual(empty);
    expect(read).not.toHaveBeenCalled();
  });

  it("rejects a cycle instead of returning a misleading partial project list", async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce({ items: [], nextCursor: "a" })
      .mockResolvedValueOnce({ items: [], nextCursor: "b" })
      .mockResolvedValueOnce({ items: [], nextCursor: "a" });
    await expect(browserProjects(read, workspace)).rejects.toThrow("repeated project cursor");
  });

  it("ends an active session on a later 401 but ignores an obsolete read and distinguishes outages", async () => {
    const signedOut = vi.fn();
    const controller = new AbortController();
    const read = sharedBrowser().reader(controller.signal, signedOut);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 503 }))
        .mockResolvedValue(new Response(null, { status: 401 })),
    );
    await expect(browserSession(read)).rejects.toThrow("503");
    expect(signedOut).not.toHaveBeenCalled();
    await expect(browserProjects(read, workspace)).rejects.toThrow("401");
    expect(signedOut).toHaveBeenCalledTimes(1);
    controller.abort();
    await expect(browserSession(read)).rejects.toThrow("401");
    expect(signedOut).toHaveBeenCalledTimes(1);
  });
});

describe("PM account and workspace synchronization", () => {
  it("observes sign-out and login without accepting account metadata from another window", async () => {
    vi.stubGlobal("BroadcastChannel", BroadcastChannel);
    const sender = new BroadcastChannel("pm-session");
    const events: string[] = [];
    const { promise: received, resolve: finish } = Promise.withResolvers<void>();
    const unsubscribe = sharedBrowser().subscribeSession((event) => {
      events.push(event);
      if (event === "changed") finish();
    });
    try {
      for (const event of [{ type: "other" }, { type: "signed-out" }, { type: "changed", actor }]) {
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Node BroadcastChannel takes one argument, unlike Window.
        sender.postMessage(event);
      }
      await received;
      expect(events).toEqual(["signed-out", "changed"]);
    } finally {
      sender.close();
      unsubscribe();
    }
  });

  it("stores only the actor's normalized selection, rereads storage, and releases listeners", () => {
    const browser = sharedBrowser();
    const selections: (string | null)[] = [];
    const unsubscribe = browser.subscribeWorkspace(actor.id, (id) => selections.push(id));
    try {
      browser.rememberWorkspace(actor.id, "not-an-id");
      expect(window.localStorage.length).toBe(0);
      browser.rememberWorkspace(actor.id, first.toUpperCase());
      expect(window.localStorage.getItem(key)).toBe(first);
      expect(window.localStorage.length).toBe(1);
      window.localStorage.setItem(key, second);
      window.dispatchEvent(new StorageEvent("storage", { key: `${key}-other` }));
      window.dispatchEvent(new StorageEvent("storage", { key, newValue: first }));
      window.localStorage.setItem(key, "not-an-id");
      window.dispatchEvent(new Event("pm-workspace-changed"));
    } finally {
      unsubscribe();
    }
    browser.rememberWorkspace(actor.id, first);
    expect(selections).toEqual([null, first, second, null]);
  });
});
