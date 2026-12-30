import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAccountClient, readConfig, type Platform } from "@getpaseo/account-client";
import { Buffer } from "buffer";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import { Linking } from "react-native";
import { isDev, isNative } from "@/constants/platform";
import type { AccountAdapter } from "./adapter";

const redirectUri = Constants.expoConfig?.extra?.accountRedirectUri;
const config =
  isNative && typeof redirectUri === "string" && redirectUri
    ? readConfig({
        enabled: process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENABLED,
        environmentId: process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENVIRONMENT_ID,
        issuer: process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_ISSUER,
        apiOrigin: process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_API_ORIGIN,
        clientId: process.env.EXPO_PUBLIC_DOVSPACE_ACCOUNT_MOBILE_CLIENT_ID,
        allowLoopback: isDev,
      })
    : null;

// iOS Keychain entries may outlive an installation. Restore only if this installation
// still holds its non-secret marker, and only for the same issuer, environment and client.
async function storageKey() {
  return (
    "dovspace.account." +
    (await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, JSON.stringify(config)))
  );
}
const storage: Platform["storage"] = {
  async load() {
    const key = await storageKey();
    if (!(await AsyncStorage.getItem(key))) return null;
    const secure = await import("expo-secure-store");
    return secure.getItemAsync(key);
  },
  async save(value) {
    const key = await storageKey();
    const secure = await import("expo-secure-store");
    await secure.setItemAsync(key, value, {
      keychainAccessible: secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    await AsyncStorage.setItem(key, "1");
    return true;
  },
  async clear() {
    const key = await storageKey();
    await AsyncStorage.removeItem(key);
    const secure = await import("expo-secure-store").catch(() => null);
    await secure?.deleteItemAsync(key);
  },
};
function base64Url(input: string) {
  return input.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const accountAdapter: AccountAdapter = createAccountClient(config, {
  storage,
  async random() {
    return base64Url(Buffer.from(await Crypto.getRandomBytesAsync(32)).toString("base64"));
  },
  async challenge(verifier) {
    return base64Url(
      await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
        encoding: Crypto.CryptoEncoding.BASE64,
      }),
    );
  },
  decodeBase64Url(encoded) {
    return Buffer.from(encoded, "base64").toString("utf8");
  },
  async login({ signal, authorizeUrl }) {
    const browser = await import("expo-web-browser");
    if (signal.aborted) throw new Error("cancelled");
    const cancel = () => {
      try {
        browser.dismissAuthSession();
      } catch {
        /* Android custom tabs are closed by the user. */
      }
    };
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const result = await browser.openAuthSessionAsync(authorizeUrl(redirectUri), redirectUri, {
        preferEphemeralSession: true,
      });
      if (result.type !== "success" || signal.aborted) throw new Error("cancelled");
      return { url: result.url, redirectUri };
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  },
  async open(url) {
    await Linking.openURL(url);
  },
});
