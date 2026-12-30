import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { desktopConfig, desktopStore, isAccountPage, loopbackLogin } from "./main-client";

it("rejects non-application pages and other web origins", () => {
  const origin = new URL("paseo://app");
  expect(isAccountPage("paseo://app/settings/dovspace-account", origin)).toBe(true);
  for (const url of [
    "https://app/",
    "paseo://other/",
    "paseo://app/pm/",
    "paseo://app/agent",
    "invalid",
  ])
    expect(isAccountPage(url, origin)).toBe(false);
  expect(desktopConfig({ packaged: true })).toBeNull();
});

it("does not persist credentials when secure storage is unavailable", async () => {
  const userData = await mkdtemp(join(tmpdir(), "dovspace-account-"));
  try {
    const store = desktopStore({
      config: null,
      userData,
      safeStorage: {
        isEncryptionAvailable: () => false,
        getSelectedStorageBackend: () => "basic_text",
        encryptString: () => {
          throw new Error("no fallback");
        },
        decryptString: () => {
          throw new Error("no fallback");
        },
      },
      open: async () => {},
    });
    expect(await store.save("session")).toBe(false);
    expect(await readdir(userData)).toEqual([]);
  } finally {
    await rm(userData, { force: true, recursive: true });
  }
});

it("accepts one state-bound system browser return after unrelated requests", async () => {
  const replies: number[] = [];
  const result = await loopbackLogin(
    { state: "active", signal: new AbortController().signal, authorizeUrl: (uri) => uri },
    async (uri) => {
      for (const suffix of [
        "/bad?state=active&code=x",
        "?state=unrelated&code=x",
        "?state=active&state=active&code=x",
      ]) {
        const response = await fetch(uri + suffix);
        replies.push(response.status);
        await response.body?.cancel();
      }
      await fetch(uri + "?state=active&code=valid");
    },
  );
  expect(replies).toEqual([400, 400, 400]);
  expect(result.url).toBe(result.redirectUri + "?state=active&code=valid");
  await expect(fetch(result.redirectUri)).rejects.toThrow();
});

it("closes the callback listener when a login is cancelled", async () => {
  const controller = new AbortController();
  let redirectUri = "";
  const result = loopbackLogin(
    { state: "active", signal: controller.signal, authorizeUrl: (uri) => uri },
    async (uri) => {
      redirectUri = uri;
      controller.abort();
    },
  );
  await expect(result).rejects.toThrow("cancelled");
  expect(redirectUri).toMatch(/^http:\/\/127\.0\.0\.1:\d+\//);
  await expect(fetch(redirectUri)).rejects.toThrow();
});
