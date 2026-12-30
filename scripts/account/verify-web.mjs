// Opt-in development exercise, restricted to the disposable Keycloak and Mailpit stack.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

function local(port) {
  assert(Number.isInteger(Number(port)) && Number(port) > 1024);
  return "http://127.0.0.1:" + port;
}
const web = local(process.env.ACCOUNT_WEB_PORT ?? 37422);
const issuer = local(process.env.ACCOUNT_IDP_PORT ?? 37420);
const mail = local(process.env.ACCOUNT_MAIL_PORT ?? 37424);
const route = web + "/settings/dovspace-account";
const email = "test-" + randomBytes(9).toString("hex") + "@example.invalid";
let password = randomBytes(24).toString("base64url") + "aA1!";
const displayName = "Atlas Demo";
const seenMail = new Set();
async function findMail() {
  for (let i = 0; i < 40; i++) {
    const result = await (
      await fetch(mail + "/api/v1/search?query=" + encodeURIComponent("to:" + email))
    ).json();
    const found = result.messages.find(
      (item) => !seenMail.has(item.ID) && item.To.some((to) => to.Address === email),
    );
    if (!found) {
      await delay(400);
      continue;
    }
    seenMail.add(found.ID);
    const message = await (await fetch(mail + "/api/v1/message/" + found.ID)).json();
    const link = message.HTML.match(/href="([^"]+login-actions[^"]+)"/)?.[1]?.replaceAll(
      "&amp;",
      "&",
    );
    assert(link && new URL(link).origin === issuer, "Expected an isolated verification link");
    return link;
  }
  throw new Error("No verification mail delivered");
}
async function device(browser, width = 1320) {
  const context = await browser.newContext({ locale: "en-US", viewport: { width, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("dialog", (dialog) => void dialog.accept());
  const requests = [];
  page.on("response", (r) => {
    const target = new URL(r.url());
    if (target.pathname.startsWith("/account-api/"))
      requests.push([target.pathname.replace(/[0-9a-f-]{32,}/g, "[id]"), r.status()]);
  });
  await page.goto(route, { waitUntil: "domcontentloaded", timeout: 180000 });
  await page.getByTestId("account-sign-in").first().waitFor();
  assert.equal(requests.length, 0);
  return { page, context, requests };
}
async function start({ page }) {
  await page.getByTestId("account-sign-in").first().click();
  await page.locator("#kc-form-login").waitFor();
  assert.equal(new URL(page.url()).origin, issuer);
}
async function register(deviceA) {
  const { page } = deviceA;
  if (process.env.ACCOUNT_SCREENSHOT_DIR)
    await page.screenshot({ path: process.env.ACCOUNT_SCREENSHOT_DIR + "/local.png" });
  await start(deviceA);
  if (process.env.ACCOUNT_SCREENSHOT_DIR) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: process.env.ACCOUNT_SCREENSHOT_DIR + "/login.png" });
  }
  await page.locator("#kc-registration a").click();
  for (const [key, value] of [
    ["firstName", "Account"],
    ["lastName", "Demo"],
    ["email", email],
    ["password", password],
    ["password-confirm", password],
  ]) {
    await page.locator('[name="' + key + '"]').fill(value);
  }
  await page.locator('form [type="submit"]').last().click();
  const link = await findMail();
  await page.goto(link, { waitUntil: "domcontentloaded" });
  await page.getByTestId("account-profile").waitFor();
}
async function login(deviceB) {
  await start(deviceB);
  const { page } = deviceB;
  await page.locator("#username").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#kc-login").click();
  await page.getByTestId("account-profile").waitFor();
}
async function read(context) {
  const response = await context.request.get(web + "/account-api/v1/me", {
    headers: { "X-Dovspace-Account": "1" },
  });
  return { status: response.status(), profile: await response.json() };
}
async function recovery(browser, accountId) {
  const c = await device(browser);
  const { page } = c;
  await start(c);
  await page.locator('a[href*="reset-credentials"]').first().click();
  await page.locator("#username").fill(email);
  await page.locator('form [type="submit"]').last().click();
  const reset = await findMail();
  await page.goto(reset);
  password = randomBytes(24).toString("base64url") + "Aa1!";
  await page.locator("#password-new").fill(password);
  await page.locator("#password-confirm").fill(password);
  await page.locator('form [type="submit"]').last().click();
  await page
    .waitForURL((url) => !url.pathname.includes("login-actions"), { timeout: 4000 })
    .catch(() => {});
  const d = await device(browser);
  await login(d);
  assert((await read(d.context)).profile.accountId === accountId);
  const reuse = await browser.newPage();
  await reuse.goto(reset);
  assert.equal(await reuse.locator("#password-new").count(), 0);
  console.log("PASS password recovery, new login, original account, spent reset link");
  await confirm(d.page, "account-revoke-all", "Sign out everywhere");
  await d.page.getByTestId("account-sign-in").first().waitFor();
  assert.equal((await read(d.context)).status, 401);
  assert.equal((await read(c.context)).status, 401);
  console.log("PASS sign out everywhere");
}
async function changeName(deviceA) {
  const { page } = deviceA;
  await page.getByTestId("account-edit-name").click();
  await page.getByTestId("account-display-name").fill(displayName);
  await page.getByTestId("account-save-name").click();
  await page.getByTestId("account-profile").getByText(displayName, { exact: true }).waitFor();
}
async function confirm(page, action, label) {
  await page.getByTestId(action).click();
  await page
    .getByText(label, { exact: true })
    .last()
    .click({ timeout: 3000 })
    .catch(() => {});
}
async function run() {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--no-proxy-server"],
  });
  const devices = [];
  try {
    const a = await device(browser);
    devices.push(a);
    console.log("PASS local start without account requests");
    await register(a);
    const first = await read(a.context);
    assert(first.status === 200 && first.profile.emailVerified);
    console.log("PASS registration, email validation, Web callback");
    if (process.env.ACCOUNT_OTHER_WEB_PORT) {
      const other = local(process.env.ACCOUNT_OTHER_WEB_PORT);
      assert.notEqual(other, web);
      const r = await a.context.request.get(other + "/account-api/v1/me", {
        headers: { "X-Dovspace-Account": "1" },
      });
      assert.equal(r.status(), 401);
      console.log("PASS user session cannot cross into the other environment");
    }
    await changeName(a);
    await a.page.reload({ waitUntil: "domcontentloaded" });
    await a.page.getByTestId("account-profile").waitFor();
    assert.equal((await read(a.context)).profile.displayName, displayName);
    console.log("PASS profile edit and reload");
    await a.page.close();
    const b = await device(browser, 390);
    devices.push(b);
    await login(b);
    const second = await read(b.context);
    assert(second.status === 200 && first.profile.accountId === second.profile.accountId);
    assert(first.profile.sessionId !== second.profile.sessionId);
    assert.equal(second.profile.displayName, displayName);
    a.page = await a.context.newPage();
    a.page.setDefaultTimeout(20000);
    a.page.on("dialog", (dialog) => void dialog.accept());
    await a.page.goto(route);
    await a.page.getByTestId("account-profile").waitFor();
    console.log("PASS two independent Web sessions, same account and updated name");
    await a.page.getByTestId("account-refresh").click();
    await a.page.getByTestId("account-revoke").waitFor();
    if (process.env.ACCOUNT_SCREENSHOT_DIR) {
      for (const [i, { page }] of devices.entries()) {
        await page.screenshot({
          path: process.env.ACCOUNT_SCREENSHOT_DIR + "/account-" + i + ".png",
          maskColor: "#dadee4",
          mask: [page.getByText(email, { exact: true })],
        });
      }
    }
    await confirm(a.page, "account-revoke", "Sign out");
    await a.page.getByTestId("account-revoke").waitFor({ state: "hidden" });
    assert.equal((await read(b.context)).status, 401);
    assert.equal((await read(a.context)).status, 200);
    await b.page.getByTestId("account-refresh").click();
    await b.page.getByTestId("account-sign-in").first().waitFor();
    assert.equal(await b.page.getByTestId("account-profile").count(), 0);
    console.log("PASS revoke B, keep A, B hides previous data");
    await confirm(a.page, "account-sign-out", "Sign out here");
    await a.page.getByTestId("account-sign-in").first().waitFor();
    assert.equal((await read(a.context)).status, 401);
    console.log("PASS sign out on A");
    await login(a);
    assert((await read(a.context)).profile.accountId === first.profile.accountId);
    console.log("PASS sign back in from the same browser");
    await recovery(browser, first.profile.accountId);
    assert.equal((await read(a.context)).status, 401);
  } catch (error) {
    for (const { page, requests } of devices) {
      console.error(
        new URL(page.url()).pathname,
        requests.slice(-8),
        await page
          .locator("body")
          .innerText()
          .then((t) => t.replaceAll(email, "[redacted]").slice(-355))
          .catch(() => "unavailable"),
      );
    }
    console.error(error.name, error.message.split("\n").slice(0, 2).join(" ").slice(0, 155));
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}
await run();
