// Local-only smoke. Build @getpaseo/desktop's main process and start the disposable
// account stack first. On Linux, run under a private Xvfb display.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { _electron as electron, chromium } from "playwright";

const local = (value) => {
  const port = Number(value);
  assert(Number.isInteger(port) && port > 1024 && port <= 65535);
  return "http://127.0.0.1:" + port;
};
const issuer = local(process.env.ACCOUNT_IDP_PORT ?? 37420);
const apiOrigin = local(process.env.ACCOUNT_API_PORT ?? 37421);
const mail = local(process.env.ACCOUNT_MAIL_PORT ?? 37424);
const repo = fileURLToPath(new URL("../../", import.meta.url));
const desktop = join(repo, "packages/desktop/dist");
const pm = join(repo, "../project-management-agent-v4/apps/desktop/src");
const root = await mkdtemp(join(tmpdir(), "dovspace-desktop-account-"));
const email = "desktop-" + randomBytes(12).toString("hex") + "@example.invalid";
const password = randomBytes(24).toString("base64url") + "aA1!";
const instances = [];
let browser;
let phase = "launch";

async function launch(kind) {
  const dir = join(root, kind);
  await mkdir(dir);
  const main = join(dir, "main.cjs");
  // Start only Paseo's real sandboxed preload and account IPC in the fixture.
  // The independent PM shell uses its regular connection page and main process.
  // Hand off external URLs to disposable Chrome profiles instead of the user's browser.
  const source =
    `
    const {app,BrowserWindow,shell,protocol}=require("electron");
    app.setPath("appData",__dirname);
    app.setPath("userData",__dirname);
    app.disableHardwareAcceleration();
    app.on("browser-window-created",(_event,win)=>{win.hide();win.show=win.showInactive=win.focus=()=>{};});
    shell.openExternal=async url=>{globalThis.authRequest=url;};
  ` +
    (kind === "pm"
      ? `void import(${JSON.stringify(pathToFileURL(join(pm, "main.mjs")).href)});`
      : `
    const {registerAccountIpc,registerAccountWindow}=require(${JSON.stringify(join(desktop, "features/account/ipc.js"))});
    protocol.registerSchemesAsPrivileged([{scheme:"paseo",privileges:{standard:true,secure:true}}]);
    void app.whenReady().then(async()=>{
      protocol.handle("paseo",()=>new Response("<main>Dovspace test</main>",{headers:{"content-type":"text/html"}}));
      registerAccountIpc(new URL("paseo://app"));
      const window=globalThis.testWindow=new BrowserWindow({show:false,webPreferences:{
        preload:${JSON.stringify(join(desktop, "preload.js"))},sandbox:true,nodeIntegration:false,contextIsolation:true
      }});
      registerAccountWindow(window.webContents);
      await window.loadURL("paseo://app/settings/dovspace-account");
    });
  `);
  await writeFile(main, source);
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      [
        "PATH",
        "DISPLAY",
        "XAUTHORITY",
        "XDG_RUNTIME_DIR",
        "LANG",
        "SystemRoot",
        "WINDIR",
        "TEMP",
        "TMP",
      ].includes(key),
    ),
  );
  const instance = await electron.launch({
    args: [
      ...(process.platform === "linux"
        ? ["--ozone-platform=x11", "--disable-gpu", "--no-sandbox"]
        : []),
      "--password-store=basic",
      main,
    ],
    env: {
      ...inherited,
      HOME: dir,
      XDG_CONFIG_HOME: dir,
      XDG_CACHE_HOME: dir,
      EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENABLED: kind === "local" ? "false" : "true",
      EXPO_PUBLIC_DOVSPACE_ACCOUNT_ISSUER: issuer + "/realms/dovspace",
      EXPO_PUBLIC_DOVSPACE_ACCOUNT_API_ORIGIN: apiOrigin,
      EXPO_PUBLIC_DOVSPACE_ACCOUNT_ENVIRONMENT_ID: "desktop-smoke",
      EXPO_PUBLIC_DOVSPACE_ACCOUNT_DESKTOP_CLIENT_ID: "dovspace-desktop",
      EXPO_PUBLIC_DOVSPACE_ACCOUNT_PM_DESKTOP_CLIENT_ID: "dovspace-pm-desktop",
    },
    timeout: 15000,
  });
  instances.push(instance);
  const page = await instance.firstWindow({ timeout: 15000 });
  page.setDefaultTimeout(12000);
  await page.waitForLoadState("domcontentloaded");
  await page.waitForFunction(() =>
    Boolean(window.paseoDesktop?.account || window.desktopConnection?.account),
  );
  const invoke = (action, data) =>
    page.evaluate(
      ([op, input]) => {
        const account = window.paseoDesktop?.account;
        return account ? account.invoke(op, input) : window.desktopConnection.account(op, input);
      },
      [action, data],
    );
  return { instance, page, invoke };
}

async function authRequest(instance) {
  for (let index = 0; index < 100; index++) {
    const request = await instance.evaluate(() => globalThis.authRequest);
    if (request) {
      const url = new URL(request);
      assert(url.origin === issuer && url.searchParams.get("code_challenge_method") === "S256");
      const redirect = new URL(url.searchParams.get("redirect_uri"));
      assert(
        redirect.protocol === "http:" &&
          redirect.hostname === "127.0.0.1" &&
          redirect.port &&
          redirect.pathname === "/dovspace/account/callback",
      );
      return request;
    }
    await delay(100);
  }
  throw new Error("No sign-in handoff");
}

async function verificationLink() {
  for (let index = 0; index < 40; index++) {
    const messages = await (
      await fetch(mail + "/api/v1/search?query=" + encodeURIComponent("to:" + email), {
        redirect: "error",
      })
    ).json();
    const receipt = messages.messages.find((item) => item.To.some((to) => to.Address === email));
    if (receipt) {
      const body = await (
        await fetch(mail + "/api/v1/message/" + encodeURIComponent(receipt.ID), {
          redirect: "error",
        })
      ).json();
      const link = body.HTML.match(/href="([^"]+login-actions[^"]+)"/)?.[1]?.replaceAll(
        "&amp;",
        "&",
      );
      assert(link && new URL(link).origin === issuer);
      return link;
    }
    await delay(350);
  }
  throw new Error("No test mail");
}

async function authenticate(instance, register) {
  const url = await authRequest(instance);
  const callback = new URL(url).searchParams.get("redirect_uri");
  const context = await browser.newContext({ locale: "en-US", serviceWorkers: "block" });
  try {
    await context.route("**/*", (route) => {
      const target = new URL(route.request().url());
      return target.origin === issuer || target.origin + target.pathname === callback
        ? route.continue()
        : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(url);
    await page.locator("#kc-form-login").waitFor();
    if (register) {
      await page.locator("#kc-registration a").click();
      for (const [name, value] of Object.entries({
        email,
        password,
        "password-confirm": password,
        firstName: "Desktop",
        lastName: "Test",
      }))
        await page.locator('[name="' + name + '"]').fill(value);
      await page.locator('form [type="submit"]').last().click();
      await page.goto(await verificationLink());
    } else {
      await page.locator("#username").fill(email);
      await page.locator("#password").fill(password);
      await page.locator("#kc-login").click();
    }
    await page.waitForURL((target) => target.origin + target.pathname === callback);
  } finally {
    await context.close();
  }
}

try {
  phase = "unconfigured local launch";
  const localApp = await launch("local");
  assert.equal((await localApp.invoke("configured")).value, false);
  assert.equal((await localApp.invoke("hasSession")).value, false);
  assert.equal((await localApp.invoke("signIn")).ok, false);
  assert(!(await localApp.instance.evaluate(() => globalThis.authRequest)));
  console.log("PASS disabled desktop, no external sign-in");
  phase = "isolated browser";
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--no-proxy-server"],
  });
  phase = "Paseo preload + IPC";
  const a = await launch("paseo");
  assert.equal((await a.invoke("configured")).value, true);
  const completion = a.invoke("signIn");
  await authenticate(a.instance, true);
  assert((await completion).ok);
  assert.equal((await a.invoke("update", { displayName: "Stale", version: 1 })).error, "conflict");
  const first = (await a.invoke("read")).value;
  assert(first.profile.emailVerified);
  assert(!/access_token|refresh_token|refreshToken|accessToken/i.test(JSON.stringify(first)));
  console.log(
    "PASS Paseo trusted renderer, system browser handoff, verified registration, PKCE return",
  );
  phase = "independent PM desktop";
  const b = await launch("pm");
  const signIn = b.page.getByRole("button", { name: /Sign in to Dovspace|登录 Dovspace/ });
  await signIn.waitFor();
  assert(await b.page.locator("#continue").isVisible());
  await signIn.click();
  await authenticate(b.instance, false);
  await b.page.locator("#dovspace-account details").waitFor();
  const second = (await b.invoke("read")).value;
  assert(
    first.profile.accountId === second.profile.accountId &&
      first.profile.sessionId !== second.profile.sessionId,
  );
  console.log("PASS independent PM desktop connection page, same account, different sessions");
  phase = "shared profile";
  await b.page.locator("#dovspace-account summary").click();
  await b.page.locator("#dovspace-account input").fill("Desktop Test Updated");
  await b.page.getByRole("button", { name: /^Save$|^保存$/ }).click();
  await b.page
    .locator("#dovspace-account")
    .getByText(/Desktop Test Updated/)
    .first()
    .waitFor();
  assert.equal((await a.invoke("read")).value.profile.displayName, "Desktop Test Updated");
  phase = "revoke and logout";
  assert((await a.invoke("revoke", second.profile.sessionId)).ok);
  assert.equal((await b.invoke("read")).error, "expired");
  await b.page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await signIn.waitFor();
  assert((await a.invoke("read")).ok);
  assert((await a.invoke("signOut")).ok);
  assert.equal((await a.invoke("hasSession")).value, false);
  assert.equal((await b.invoke("hasSession")).value, false);
  assert(await b.page.locator("#continue").isEnabled());
  console.log("PASS profile update, session revocation, sign-out, local workflow still available");
} catch (error) {
  console.error("FAIL", phase, error.name);
  process.exitCode = 1;
} finally {
  for (const instance of instances.toReversed()) await instance.close().catch(() => {});
  await browser?.close();
  await rm(root, { recursive: true, force: true });
}
