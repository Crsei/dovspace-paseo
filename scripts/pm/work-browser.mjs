// The browser owns its login. Only the pm:work subprocesses read CLI credentials.
import { execFile, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { chromium } from "playwright";
import { cli, workSettings } from "./work-profile.mjs";

const work = fileURLToPath(new URL("./work.mjs", import.meta.url));
const operator = "Local Administrator";
const workspace = "PM integration 2026-11-25";
const project = "Dovspace · Paseo × PM";
const loginPath = "/pm-api/api/v1/auth/login";
const usage = "npm run pm:browser -- check | login [--headed]";

class CheckError extends Error {}

function requireMatch(matches, label) {
  if (!matches) throw new CheckError(`PM_SCOPE_MISMATCH — ${label}核对失败，停止 PM 写入。`);
}

function verifyActor(actor, profile, source) {
  requireMatch(
    actor?.id === profile.actorId && actor.email === profile.email && actor.name === operator,
    source + " 账号",
  );
}

function verifyWorkspace(identity, grants, profile, source) {
  const member = grants.items?.find((row) => row.id === profile.workspaceId);
  requireMatch(
    identity.workspaceId === profile.workspaceId &&
      identity.name === workspace &&
      member?.name === workspace,
    source + " 工作区",
  );
  requireMatch(
    member.projectIds === null ||
      (Array.isArray(member.projectIds) && member.projectIds.includes(profile.projectId)),
    source + " 项目授权",
  );
}

async function cliRead(...args) {
  try {
    const { stdout } = await promisify(execFile)(process.execPath, [work, ...args], {
      timeout: 30000,
      maxBuffer: 8 * 1024 * 1024,
    });
    return JSON.parse(stdout);
  } catch {
    throw new CheckError(`PM_CLI_FAILED — 请检查 npm run pm:work -- ${args.join(" ")}。`);
  }
}

async function verifyCli(profile) {
  verifyActor((await cliRead("account", "me")).actor, profile, "CLI");
  const identity = await cliRead("workspace", "identity");
  verifyWorkspace(identity, await cliRead("workspace", "list"), profile, "CLI");
  const { items } = await cliRead("entity", "list", "--entity", "project");
  const row = items.find((item) => item.id === profile.projectId)?.entity;
  requireMatch(
    row?.entity === "project" &&
      row.id === profile.projectId &&
      row.title === project &&
      row.archived === false,
    "CLI 项目",
  );
}

// SSH hosts may have no display. Read only from the operator's terminal, never a
// command argument, environment variable, chat message or redirected input.
async function fillPassword(field) {
  if (!process.stdin.isTTY || !process.stderr.isTTY) {
    throw new CheckError("请在自己的交互终端中登录。");
  }
  const result = spawnSync(
    "/bin/bash",
    [
      "--noprofile",
      "--norc",
      "-c",
      'IFS= read -rs -p "PM password (hidden): " pw && printf %s "$pw"',
    ],
    { env: {}, stdio: ["inherit", "pipe", "inherit"] },
  );
  process.stderr.write("\n");
  try {
    if (result.status !== 0 || !result.stdout?.length) throw new CheckError("登录已取消。");
    await field.fill(result.stdout.toString());
  } finally {
    result.stdout?.fill(0);
  }
}

async function signIn(page, profile, headed) {
  const form = page.locator("form").filter({ has: page.locator('input[name="email"]') });
  await form.locator('input[name="email"]').fill(profile.email);
  await form.locator('button[type="submit"]').click();
  const field = page.locator('input[name="password"]');
  await field.waitFor();
  requireMatch(new URL(page.url()).origin === profile.origin, "PM 登录地址");
  console.log(`${operator} · ${workspace} · ${profile.projectId} · ${profile.origin}`);
  if (!headed) await fillPassword(field);
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) => res.url() === profile.origin + loginPath && res.request().method() === "POST",
      { timeout: headed ? 180000 : 20000 },
    ),
    headed ? field.focus() : field.press("Enter"),
  ]);
  if (!response.ok())
    throw new CheckError(`PM_LOGIN_FAILED — 登录未通过 (HTTP ${response.status()})。`);
  await response.finished();
}

async function browserRead(page, endpoint, allowSignedOut = false) {
  const { status, body } = await page.evaluate(async (apiPath) => {
    const response = await fetch("/pm-api/api/v1" + apiPath, {
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    return { status: response.status, body: response.ok ? await response.json() : null };
  }, endpoint);
  if (status === 401) {
    if (allowSignedOut) return null;
    throw new CheckError(
      "PM_BROWSER_LOGIN_REQUIRED — 请在开发机的终端运行 npm run pm:browser -- login",
    );
  }
  if (status !== 200 || !body) {
    throw new CheckError(`PM_BROWSER_READ_FAILED — 浏览器读取失败 (HTTP ${status})。`);
  }
  return body;
}

async function verifyBrowser(page, profile) {
  const { origin, workspaceId, projectId } = profile;
  const base = "/workspaces/" + encodeURIComponent(workspaceId);
  const identity = await browserRead(page, base + "/identity");
  const grants = await browserRead(page, "/workspaces");
  verifyWorkspace(identity, grants, profile, "浏览器");
  const item = await browserRead(page, base + "/entities/" + projectId);
  requireMatch(
    item?.workspaceId === workspaceId &&
      item.kind === "project" &&
      item.id === projectId &&
      item.data?.title === project &&
      item.data.archivedAt === null,
    "浏览器项目",
  );
  const target = `${origin}/pm/${workspaceId}/projects/${projectId}/overview`;
  await page.goto(target, { waitUntil: "domcontentloaded" });
  const title = page
    .locator(`[data-pm-project-workspace="${projectId}"] > header`)
    .getByRole("heading", { level: 1, name: project, exact: true });
  await title.waitFor();
  requireMatch(page.url() === target && (await title.innerText()).trim() === project, "项目概览");
  verifyActor((await browserRead(page, "/auth/me"))?.actor, profile, "浏览器");
}

async function runBrowser(profile, directory, login, headed) {
  const context = await chromium
    .launchPersistentContext(directory, {
      channel: "chrome",
      headless: !headed,
      chromiumSandbox: true,
      serviceWorkers: "block",
      acceptDownloads: false,
      args: ["--no-proxy-server"],
    })
    .catch(() => {
      throw new CheckError(
        "PM_BROWSER_UNAVAILABLE — 请检查 Chrome、专用目录是否占用及图形显示设置。",
      );
    });
  try {
    context.setDefaultTimeout(20000);
    // Opening a project can post an automation visit. A check must never dispatch it.
    let maySignIn = login;
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== profile.origin || (await request.headerValue("authorization")))
        return route.abort();
      if (["GET", "HEAD"].includes(request.method())) return route.continue();
      if (maySignIn && request.method() === "POST" && url.pathname === loginPath) {
        maySignIn = false;
        return route.continue();
      }
      return route.abort();
    });
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(profile.origin + "/pm/", { waitUntil: "domcontentloaded" });
    const me = await browserRead(page, "/auth/me", login);
    if (!me) {
      await signIn(page, profile, headed);
      return;
    }
    verifyActor(me.actor, profile, "浏览器");
    if (!login) await verifyBrowser(page, profile);
  } finally {
    await context.close();
  }
}

async function main() {
  const [action = "check", option, ...rest] = process.argv.slice(2);
  if (action === "--help") return console.log(usage);
  if (
    !["check", "login"].includes(action) ||
    rest.length ||
    (option !== undefined && !(action === "login" && option === "--headed"))
  )
    throw new CheckError(usage);

  process.umask(0o077);
  if (process.env.DEBUG || process.env.PWDEBUG || process.env.NODE_DEBUG) {
    throw new CheckError("请先关闭调试日志，再运行专用浏览器。");
  }
  const profile = await workSettings().catch(() => {
    throw new CheckError("PM_PROFILE_FAILED — 检查 pm:work 私有配置和环境变量。");
  });
  const url = new URL(profile.origin);
  requireMatch(
    url.protocol === "http:" &&
      url.hostname === "127.0.0.1" &&
      url.port &&
      profile.projectId === "PRJ-004",
    "开发网关和项目编号",
  );
  await verifyCli(profile);
  // Cookies are shared across ports. Keep even loopback gateways in separate profiles.
  const directory = path.join(profile.directory, "agent-browser", url.port);
  const { privateDirectory } = await import(new URL("private-files.ts", cli));
  await privateDirectory(directory, true);
  if (action === "login") await runBrowser(profile, directory, true, option === "--headed");
  // A successful sign-in must survive a full browser restart.
  await runBrowser(profile, directory, false, false);
  console.log(
    `PM_BROWSER_OK — CLI 和专用 Chrome 一致。${operator} → ${workspace} → ${project} (${profile.projectId})`,
  );
}

main().catch((error) => {
  // Browser errors may contain request data, personal details or form input.
  console.error(
    error instanceof CheckError
      ? error.message
      : "PM_BROWSER_FAILED — 未能核对浏览器和项目页面，停止写入。",
  );
  process.exitCode = 1;
});
