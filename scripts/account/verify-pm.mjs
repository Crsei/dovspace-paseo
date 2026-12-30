// Explicitly run against the disposable Dovspace development stack. PM uses
// a temporary build, a new database and a random test user. No operator profile.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { chromium } from "playwright";
import { withDatabase } from "../pm/projects-fixture.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const configDir = fileURLToPath(new URL("../../services/account/.local/", import.meta.url));
function local(port) {
  const number = Number(port);
  assert(Number.isInteger(number) && number > 1024 && number <= 65535);
  return "http://127.0.0.1:" + number;
}
const pm = local(process.env.ACCOUNT_PM_PORT ?? 37429);
const issuer = local(process.env.ACCOUNT_IDP_PORT ?? 37420);
const api = local(process.env.ACCOUNT_API_PORT ?? 37421);
const web = local(process.env.ACCOUNT_WEB_PORT ?? 37422);
const mail = local(process.env.ACCOUNT_MAIL_PORT ?? 37424);
const callback = "/pm-api/api/v1/auth/dovspace/callback";
const pmApi = pm + "/pm-api/api/v1";
const pmPassword = "isolated-dashboard-test-password"; // tests/dashboard-fixture.ts
const cloud = () => ({
  email: "pm-account-" + randomBytes(12).toString("hex") + "@example.invalid",
  password: randomBytes(24).toString("base64url") + "aA1!",
});
let progress = "setup";
function step(message) {
  progress = message;
  console.log(message);
}

async function verificationLink(email) {
  for (let i = 0; i < 40; i++) {
    const messages = await (
      await fetch(mail + "/api/v1/search?query=" + encodeURIComponent("to:" + email), {
        redirect: "error",
      })
    ).json();
    const message = messages.messages.find((m) => m.To.some((t) => t.Address === email));
    if (message) {
      const data = await (
        await fetch(mail + "/api/v1/message/" + encodeURIComponent(message.ID), {
          redirect: "error",
        })
      ).json();
      const link = data.HTML.match(/href="([^"]+login-actions[^"]+)"/)?.[1]?.replaceAll(
        "&amp;",
        "&",
      );
      assert(link && new URL(link).origin === issuer);
      return link;
    }
    await delay(450);
  }
  throw new Error("No isolated verification email");
}

async function device(browser) {
  const context = await browser.newContext({ locale: "en-US", serviceWorkers: "block" });
  await context.route("**/*", (route) =>
    [pm, issuer, web].includes(new URL(route.request().url()).origin)
      ? route.continue()
      : route.abort(),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(25_000);
  const errors = [];
  page.on("pageerror", (err) => {
    if (new URL(page.url()).origin === pm) errors.push(err.name);
  });
  return { context, page, errors };
}

async function register(page, user) {
  await page.waitForURL((u) => u.origin === issuer);
  await page.locator("#kc-registration a").click();
  for (const [name, value] of Object.entries({
    email: user.email,
    firstName: "Switch",
    lastName: "Check",
    password: user.password,
    "password-confirm": user.password,
  }))
    await page.locator('[name="' + name + '"]').fill(value);
  await page.locator('form [type="submit"]').last().click();
  await page.goto(await verificationLink(user.email), { waitUntil: "domcontentloaded" });
}
async function signIn(page, user) {
  await page.waitForURL((u) => u.origin === issuer);
  await page.locator("#username").fill(user.email);
  await page.locator("#password").fill(user.password);
  await page.locator("#kc-login").click();
}

async function signInWeb({ context, page }, user) {
  await page.goto(web + "/settings/dovspace-account", {
    waitUntil: "domcontentloaded",
    timeout: 180_000,
  });
  await page.getByTestId("account-sign-in").first().click({ timeout: 180_000 });
  await signIn(page, user);
  await page.getByTestId("account-profile").waitFor({ timeout: 180_000 });
  const call = async (suffix, sessionId, method = "GET") => {
    const response = await context.request.fetch(web + "/account-api/v1/me" + suffix, {
      method,
      headers: {
        origin: web,
        "x-dovspace-account": "1",
        ...(sessionId ? { "x-dovspace-session": sessionId } : {}),
      },
      ...(method === "GET" ? {} : { data: {} }),
    });
    assert.equal(response.status(), 200);
    return response.json();
  };
  const me = await call("");
  assert(me.email === user.email && me.emailVerified);
  return (suffix, method) => call(suffix, me.sessionId, method);
}

async function visitSecurity(page) {
  await page.goto(pm + "/pm/account/security");
  await page
    .locator("section:has(> h3)")
    .filter({ hasText: /Dovspace/ })
    .locator("input[type=password]")
    .fill(pmPassword);
}

async function exercise(browser, fixture) {
  const user = cloud();
  const a = await device(browser);
  const b = await device(browser);
  const c = await device(browser);
  const other = await device(browser);
  const meStatus = async (d) => (await d.context.request.get(pmApi + "/auth/me")).status();
  step("R5 • A verifies PM password and a new Dovspace identity");
  const response = await a.context.request.post(pmApi + "/auth/login", {
    headers: { origin: pm },
    data: { email: fixture.owner.email, password: pmPassword },
  });
  assert.equal(response.status(), 200);
  await visitSecurity(a.page);
  await a.page
    .getByRole("button", { name: /验证并绑定 Dovspace|Verify and link Dovspace/ })
    .click();
  await register(a.page, user);
  await a.page.waitForURL((u) => u.origin === pm && u.pathname === callback);
  await a.page
    .locator("#submit")
    .filter({ hasText: /Confirm link|确认绑定/ })
    .waitFor();
  const note = await a.page.locator("#note").innerText();
  assert(note.includes(user.email) && note.includes(fixture.owner.email));
  await a.page.locator("#submit").click();
  await a.page
    .locator("#submit")
    .filter({ hasText: /Save team shortcut|保存团队入口/ })
    .waitFor();
  assert.equal(
    (await fixture.pool.query("SELECT count(*)::int cnt FROM dovspace_links")).rows[0].cnt,
    1,
  );
  step("R6 • B signs in independently and only sees a shortcut after separate consent");
  const apiB = await signInWeb(b, user);
  assert.equal((await apiB("/services")).items.length, 0);
  await a.page.locator("#submit").click();
  await a.page
    .locator("#note")
    .filter({ hasText: /Team shortcut saved|已保存团队入口/ })
    .waitFor();
  const directory = await apiB("/services");
  assert(directory.items.some((i) => i.id === "pm-demo" && i.origin === pm));
  step("R7 • A different identity cannot redeem B's directory request");
  const launch = await apiB("/services/pm-demo/open", "POST");
  assert(new URL(launch.url).origin === pm);
  await other.page.goto(launch.url);
  await other.page.locator("#submit").click();
  const rejected = other.page.waitForResponse((r) => r.url() === pmApi + "/auth/dovspace/complete");
  await register(other.page, cloud());
  assert.equal((await rejected).status(), 403);
  assert.equal(await meStatus(other), 401);
  step("R6 • Web team link returns B to the original PM user and workspace");
  await b.page.getByTestId("account-refresh").click();
  await b.page
    .getByTestId("account-teams")
    .getByText(/^(Open|打开)$/)
    .click();
  await b.page.locator("#submit").click();
  await b.page.waitForURL(
    (u) => u.origin === issuer || u.pathname === callback || u.pathname.startsWith("/pm/"),
  );
  if (new URL(b.page.url()).origin === issuer) await signIn(b.page, user);
  await b.page.waitForURL((u) => u.origin === pm && u.pathname.startsWith("/pm/"));
  const data = await (await b.context.request.get(pmApi + "/auth/me")).json();
  assert(data.actor.id === fixture.owner.id);
  const workspaces = await (await b.context.request.get(pmApi + "/workspaces")).json();
  assert(workspaces.items.length === 1 && workspaces.items[0].id === fixture.workspaceId);
  step("R4 • Revoke a direct PM login in C and recheck private content");
  const previous = new Set((await apiB("/sessions")).items.map((session) => session.id));
  await c.page.goto(pm + "/pm/");
  await c.page.getByRole("button", { name: /^登录 Dovspace$|^Sign in to Dovspace$/ }).click();
  await signIn(c.page, user);
  await c.page.waitForURL((u) => u.origin === pm && u.pathname.startsWith("/pm/"));
  assert.equal(await meStatus(c), 200);
  await c.page.goto(pm + "/pm/account/security");
  const identity = c.page.getByText(fixture.owner.email, { exact: true }).first();
  await identity.waitFor();
  const sessions = await apiB("/sessions");
  const added = sessions.items.filter((s) => !s.current && !previous.has(s.id));
  assert.equal(added.length, 1);
  const [target] = added;
  await apiB("/sessions/" + target.id + "/revoke", "POST");
  assert.equal(await meStatus(c), 401);
  assert.equal(await meStatus(b), 200);
  assert.equal(await meStatus(a), 200);
  await identity.waitFor({ state: "hidden", timeout: 65_000 });
  await c.page.locator("#pm-login-title").waitFor();
  step("R5 • Unlink in A, invalidate B, keep local PM and remove the team shortcut");
  await visitSecurity(a.page);
  await a.page.getByRole("button", { name: /验证并解除绑定|Verify and unlink/ }).click();
  await a.page
    .getByText(/已解除绑定|Account unlinked/)
    .first()
    .waitFor();
  assert.equal(await meStatus(b), 401);
  assert.equal(await meStatus(a), 200);
  assert.equal((await apiB("/services")).items.length, 0);
  for (const client of [a, b, c, other]) assert.deepEqual(client.errors, []);
  console.log("PASS PM account binding, directory, mismatch, device revocation and local mode");
}

async function run() {
  assert(
    process.argv.length === 3 && process.argv[2] === "--isolated",
    "Use --isolated with the disposable local account stack",
  );
  assert(!process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT, "Only local Docker is supported");
  const config = JSON.parse(await readFile(path.join(configDir, "config.json"), "utf8"));
  const secret = path.join(configDir, "pm-secret");
  assert(
    config.development === true &&
      config.webOrigin === web &&
      local(config.port) === api &&
      config.issuer === issuer + "/realms/dovspace" &&
      config.services.some(
        (s) =>
          s.id === "pm-demo" &&
          s.clientId === "dovspace-pm" &&
          s.origin === pm &&
          s.secretFile === secret,
      ),
  );
  const out = await mkdtemp(path.join(tmpdir(), "dovspace-pm-login-"));
  try {
    // Do not read a deployed PM configuration, mount or profile.
    for (const key of Object.keys(process.env)) {
      if (
        /^(PM_|DATABASE_URL|TEST_DATABASE_URL|PUBLIC_ORIGIN|AGENT_|WEB_DEV_URL|WEB_DIST|VITE_|BOOT[S]?_)/.test(
          key,
        )
      )
        delete process.env[key];
    }
    Object.assign(process.env, {
      NODE_ENV: "test",
      DOVSPACE_ISOLATED_CHECKS: "1",
      PM_DOVSPACE_ENABLED: "1",
      PM_DOVSPACE_ORIGIN: pm,
      PM_DOVSPACE_ISSUER: config.issuer,
      PM_DOVSPACE_ACCOUNT_ORIGIN: api,
      PM_DOVSPACE_CLIENT_ID: "dovspace-pm",
      PM_DOVSPACE_SERVICE_ID: "pm-demo",
      PM_DOVSPACE_SERVICE_SECRET_FILE: secret,
    });
    step("Build isolated PM web");
    await promisify(execFile)(
      process.execPath,
      ["node_modules/vite/bin/vite.js", "build", "--configLoader", "runner", "--outDir", out],
      {
        cwd: path.join(repo, "apps/web"),
        timeout: 180_000,
        maxBuffer: 8 * 1024 * 1024,
        env: {
          PATH: process.env.PATH,
          HOME: out,
          DOVSPACE_ISOLATED_CHECKS: "1",
          VITE_PM_API_BASE: "/pm-api",
        },
      },
    );
    const { createGateway } = await import(
      pathToFileURL(path.join(repo, "apps/server/gateway/src/index.ts"))
    );
    await withDatabase(repo, async (createFixture) => {
      const fixture = await createFixture({ publicOrigin: pm });
      const gateway = createGateway({
        pmUrl: fixture.origin,
        agentUrl: "http://127.0.0.1:1",
        webDist: out,
      });
      try {
        gateway.listen(Number(new URL(pm).port), "127.0.0.1");
        await once(gateway, "listening");
        const browser = await chromium.launch({
          channel: "chrome",
          headless: true,
          args: ["--no-proxy-server"],
        });
        try {
          await exercise(browser, fixture);
        } finally {
          await browser.close();
        }
      } finally {
        await gateway.shutdown();
        await fixture.close();
      }
    });
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}
try {
  await run();
} catch (error) {
  console.error(
    "Failed",
    progress,
    error.name,
    error.code ?? "",
    error.stack
      ?.split("\n")
      .find((line) => line.startsWith("    at ") && line.includes("verify-pm.mjs"))
      ?.split("verify-pm.mjs:")
      .pop(),
  );
  process.exitCode = 1;
}
