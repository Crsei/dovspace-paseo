// A18–19. Only disposable browsers, accounts and PM data. Never log credentials or link fragments.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const out = path.resolve(process.env.WB_OUT ?? "artifacts/weekly-access");
mkdirSync(out, { recursive: true });
const question = "跨月周报为什么少一天？";
const oauth = new URLSearchParams({
  client_id: "weekly",
  redirect_uri: "http://localhost:4567/callback",
  response_type: "code",
  code_challenge: "a".repeat(43),
  code_challenge_method: "S256",
  state: "weekly",
});
const checks = [];
async function walk(browser, state, roots, width, before, dark = false) {
  const theme = dark ? "dark" : "after";
  const side = before ? "before" : theme;
  const { origin, workspace } = state;
  const root = origin + "/pm/" + workspace;
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    locale: dark ? "en-US" : "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: dark ? "dark" : "light",
    reducedMotion: "reduce",
  });
  if (dark)
    await context.addInitScript(() => {
      for (const key of ["pm.device-preferences.v1", "pm.display-preferences.v1"])
        localStorage.setItem(
          key,
          JSON.stringify({ locale: "en", theme: "dark", font: "inter", accent: "indigo" }),
        );
    });
  const p = await context.newPage();
  p.setDefaultTimeout(37000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.name));
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const see = (text) => p.getByText(text).first().waitFor();
  const go = async (url) => {
    await p.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    if (url === root + "/agent") await p.waitForURL("**/agent/workspace?**");
    const boot = p
      .locator("#agent-web-boot")
      .or(p.getByText("正在加载应用…", { exact: true }))
      .first();
    await boot.waitFor({ state: "hidden", timeout: 12500 }).catch(() => {});
    if ((await boot.isVisible()) && !url.includes("#")) {
      console.log("retry static boot");
      await p.reload({ waitUntil: "domcontentloaded" });
    }
  };
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(230);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const file = name + "-" + width + "-" + side;
    if (!before) assert.equal(overflow, 0, file);
    assert.equal(new URL(p.url()).hash, "");
    assert.equal(
      await p.locator("input[type=password]").evaluateAll((es) => es.some((e) => !!e.value)),
      false,
    );
    await p.screenshot({ path: path.join(out, file + ".png"), animations: "disabled" });
    checks.push({ file, overflow });
    console.log(file, overflow);
  };
  const mode = {
    access: 503,
    approval: 503,
    recovery: "disabled",
    invite: false,
    register: false,
    session: true,
  };
  const { owner } = state.fixture;
  const securityUrl = "/api/v1/auth/security/recovery-email/confirm";
  const counts = {
    get: 0,
    post: 0,
    decisions: [],
    requests: [],
    accept: 0,
    register: 0,
    verify: 0,
    mail: 0,
    profile: 0,
  };
  const caps = (await state.fixture.request("/api/v1/capabilities")).body;
  roots.intercept = ({ pathname: u }, req, res) => {
    const answer = (json, status = 200) => {
      res
        .writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" })
        .end(JSON.stringify(json));
      return true;
    };
    const error = (status = 503) => answer({ error: "fixture_unavailable" }, status);
    if (u.endsWith("/agent/api/access")) {
      if (req.method === "POST") {
        counts.post++;
        return error(401);
      }
      counts.get++;
      return mode.access === 503
        ? error()
        : answer({ authorized: mode.access === "open", configured: mode.access === "required" });
    }
    if (u.startsWith("/agent/api/") || u.startsWith("/pm-api/agent/api/")) return error();
    if (u.startsWith("/oauth/mcp/")) {
      let body = "";
      req.setEncoding("utf8");
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        const data = JSON.parse(body);
        if (u.endsWith("decision")) {
          counts.decisions.push(data.decision._tag);
          return error();
        }
        counts.requests.push(
          Object.keys(data).every((k) => data[k] === oauth.get(k)) &&
            Object.keys(data).length === oauth.size,
        );
        if (mode.approval !== 200) return error(mode.approval);
        return answer({
          clientName: "周报助手",
          redirectHost: "localhost:4567",
          authorization: data,
          csrfToken: randomUUID(),
          defaultAccess: "read-only",
          allowedAccess: ["read-only", "full"],
          catalog: {
            workspaces: [
              {
                id: workspace,
                name: "周报工作区",
                workspaceAllowed: true,
                projects: [{ id: "PRJ-001", name: "周报导出 · 产品" }],
              },
            ],
          },
          threads: [],
        });
      });
      return true;
    }
    return accountResponse(u, req, answer, error);
  };
  function accountResponse(u, req, answer, error) {
    if (u.endsWith("/api/v1/capabilities")) {
      if (mode.recovery === "unknown") return error();
      caps.accountRecovery.request.enabled = mode.recovery === "enabled";
      return answer(caps);
    }
    if (u.endsWith("/api/v1/auth/me") && !mode.session) return error(401);
    if (u.endsWith("/api/v1/setup/status") && mode.register)
      return answer({ initialized: true, setupAllowed: false, registrationMode: "open" });
    if (u.endsWith("/api/v1/auth/register") && mode.register) {
      counts.register++;
      mode.session = true;
      return answer(
        {
          actor: { id: owner.id, name: owner.name, email: owner.email },
          expiresAt: "2030-01-01T00:00:00.000Z",
        },
        201,
      );
    }
    if (u.endsWith("/api/v1/auth/login") && mode.invite)
      return answer({ actor: owner, expiresAt: "2030-01-01T00:00:00.000Z" });
    if (u.endsWith(securityUrl)) {
      counts.verify++;
      let body = "";
      req.setEncoding("utf8");
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () =>
        answer({
          actionId: JSON.parse(body).actionId,
          kind: "recovery_email_confirm",
          status: "committed",
          credentialVersion: 1,
          recoveryEmailVersion: 2,
          challengeId: null,
          revokedCount: 0,
          errorCode: null,
          httpStatus: 200,
          occurredAt: new Date().toISOString(),
        }),
      );
      return true;
    }
    if (u.includes("/auth/password-recovery/")) {
      counts.mail++;
      return error();
    }
    if (u.endsWith("/commands") && req.method === "POST") counts.profile++;
    if (u.includes("/api/v1/invitations/")) {
      if (!u.endsWith("inspect")) {
        counts.accept++;
        if (!mode.invite) return error();
        return answer({
          workspaceId: workspace,
          userId: owner.id,
          email: owner.email,
          alreadyAccepted: false,
        });
      }
      return answer({
        workspaceId: workspace,
        workspaceName: "周报工作区",
        email: mode.invite ? owner.email : "weekly-invited@example.test",
        role: "member",
        projectIds: ["PRJ-001"],
        teamIds: [],
        teams: [],
        expiresAt: "2030-01-01T00:00:00.000Z",
        accountExists: true,
      });
    }
    return false;
  }
  const exercise = !before && !dark && !process.env.WB_SHOTS;
  async function recoveryScreens() {
    await go(origin + "/pm/account/recovery");
    await see(dark ? /Email recovery/ : /邮件找回暂未开放/);
    await shot("recovery");
    if (!before) assert.equal(await p.locator("input").count(), 0);
    if (!dark) {
      mode.recovery = "unknown";
      await go(origin + "/pm/account/recovery");
      await see(/确认邮件找回|检查邮件找回|核实邮件找回|无法检查/);
      await shot("unknown");
      if (exercise) {
        assert.equal(await p.locator("input").count(), 0);
        mode.recovery = "enabled";
        await button("重新检查").click();
        await p.locator("input[type=email]").waitFor();
        assert.equal(counts.mail, 0);
        await go(origin + "/pm/account/recovery#token=short");
        await see("重置链接不完整");
        assert.equal(await p.locator("input[type=password]").count(), 0);
        await button("重新申请链接").click();
        await p.locator("input[type=email]").waitFor();
        assert.equal(counts.mail, 0);
      }
      mode.recovery = "enabled";
      await go(origin + "/pm/account/verify-recovery-email");
      await see(before ? /请在本页登录/ : /验证链接不完整/);
      await shot("verify");
    }
  }
  async function connectionScreens() {
    await context.addCookies([state.cookie]);
    await go(root + "/agent");
    await see(dark ? /Reconnect/ : /重新连接/);
    const url = new URL(p.url());
    assert.equal(url.pathname, "/agent/workspace");
    assert.equal(url.searchParams.get("workspace"), workspace);
    await shot("agent");
    if (exercise) {
      const token = p.locator("#workspace-access-token");
      assert.equal(await token.count(), 0);
      assert.equal(
        await p.getByRole("link", { name: "返回项目管理" }).getAttribute("href"),
        "/pm/" + workspace + "/home",
      );
      mode.access = "blocked";
      await button("重新连接").press("Enter");
      await see("主机尚未开放访问");
      assert.equal(await token.count(), 0);
      mode.access = "required";
      await button("重新连接").click();
      await token.waitFor();
      await shot("required");
      await token.fill(randomUUID());
      await button("打开工作区").click();
      await see(/令牌未通过验证/);
      assert.equal(await token.inputValue(), "");
      assert.equal(counts.post, 1);
      await shot("rejected");
      mode.access = 503;
      await go(root + "/agent");
      await see("重新连接");
      mode.access = "open";
      await button("重新连接").click();
      await p.getByRole("button", { name: "重新连接" }).waitFor({ state: "detached" });
      await p.locator(".pm-agent-chat").first().waitFor();
      assert.equal(new URL(p.url()).pathname, "/agent/workspace");
      assert.equal(new URL(p.url()).searchParams.get("workspace"), workspace);
      assert.equal(counts.post, 1);
      mode.access = 503;
    }
    await go(origin + "/pm/connect-agent?" + oauth);
    await see(dark ? /Check request again/ : /重新核验请求|重新核对请求/);
    await shot("connect");
    if (exercise) {
      const attempts = counts.requests.length;
      mode.approval = 200;
      await button("重新核验请求").click();
      await see("连接 周报助手");
      assert.equal(counts.requests.length, attempts + 1);
      assert.ok(counts.requests.every(Boolean));
      assert.equal(counts.decisions.length, 0);
      const approve = button("批准此精确授权");
      assert.ok(await approve.isDisabled());
      const select = async (i, name) => {
        await p.getByRole("combobox").nth(i).click();
        await p.getByRole("option", { name, exact: true }).click();
      };
      await select(0, "周报工作区");
      await select(1, "周报导出 · 产品");
      await see(/周报工作区 · 周报导出 · 产品 · 只读/);
      const denyBox = await button("拒绝").boundingBox();
      assert.ok(denyBox && denyBox.y + denyBox.height <= p.viewportSize().height);
      await approve.scrollIntoViewIfNeeded();
      await shot("scope");
      await p.locator('input[value="full"]').check();
      assert.ok(await approve.isDisabled());
      await button("拒绝").click();
      await see(/授权提交结果未知/);
      assert.deepEqual(counts.decisions, ["deny"]);
      assert.ok(await button("拒绝").isDisabled());
      assert.equal(await button("重新核验请求").count(), 0);
    }
    if (!dark) {
      mode.approval = 400;
      await go(origin + "/agent/connect-agent?" + oauth);
      await see(before ? /fixture_unavailable/ : /链接已失效|请求已失效/);
      await shot("expired");
      if (exercise) {
        assert.equal(await button("重新核验请求").count(), 0);
        const calls = counts.requests.length;
        await go(origin + "/agent/connect-agent?client_id=one&client_id=two");
        await see(/请求已失效/);
        assert.equal(counts.requests.length, calls);
      }
      mode.approval = 200;
      await go(origin + "/agent/connect-agent?" + oauth);
      await see("连接 周报助手");
      await shot("consent");
      await go(origin + "/pm/invitations/accept#token=" + randomUUID());
      await see(/当前账号与受邀邮箱不同|请切换账号/);
      await shot("invite");
      if (exercise) {
        assert.equal(counts.accept, 0);
        assert.equal(await button("继续").count(), 0);
        assert.equal(
          await p.getByRole("link", { name: "前往账号安全退出登录" }).getAttribute("href"),
          "/pm/account/security",
        );
      }
    }
  }
  try {
    await recoveryScreens();
    await connectionScreens();
    await go(root + "/home");
    const input = p.getByLabel(dark ? "Question or idea" : "问题或想法", { exact: true });
    await input.fill(question);
    await p
      .getByRole("link", { name: dark ? "Setup" : "开始设置", exact: true })
      .first()
      .click();
    await p.locator('[data-tour="onboarding-stepper"]').waitFor();
    await p
      .locator(
        '[data-tour="onboarding-profile"],[data-tour="onboarding-finish"],[data-tour="onboarding-ai"]',
      )
      .first()
      .waitFor();
    await shot("guide");
    if (exercise) {
      await p.getByRole("link", { name: "继续上次工作" }).click();
      assert.equal(await input.inputValue(), question);
      if (width === 1440) await accountPaths();
      checks.push({
        width,
        connectionRestored: true,
        denialNotRetried: true,
        mail: counts.mail,
        draftRestored: true,
      });
    }
    assert.deepEqual(errors, []);
    async function accountPaths() {
      const checkHome = async () => {
        const text = p.getByLabel("问题或想法", { exact: true });
        assert.equal(await text.inputValue(), question);
        assert.equal(new URL(p.url()).pathname, "/pm/" + workspace + "/home");
      };
      await go(root + "/home");
      await p.getByLabel("问题或想法", { exact: true }).fill(question);
      await go(origin + "/pm/account/verify-recovery-email#token=" + "x".repeat(43));
      await button("确认此恢复邮箱").click();
      await see("查看账号安全");
      assert.equal(counts.verify, 1);
      await p.getByRole("link", { name: "返回原工作区" }).click();
      await checkHome();
      console.log("verification returned");
      mode.invite = true;
      await go(origin + "/pm/invitations/accept#token=" + randomUUID());
      await button("继续").click();
      await p.locator("input[type=password]").fill(randomUUID());
      await button("继续").click();
      await button("验证密码并接受").click();
      await see("邀请已确认接受");
      assert.equal(counts.accept, 1);
      await p.locator("input[type=password]").fill(randomUUID());
      await button("普通登录并进入工作区").click();
      await checkHome();
      console.log("invitation confirmed");
      mode.session = false;
      mode.register = true;
      await go(origin + "/pm/register");
      await p.locator("input[autocomplete=name]").fill(owner.name);
      await p.locator("input[type=email]").fill(owner.email);
      await button("继续").click();
      await p.locator("input[type=password]").fill(randomUUID());
      await button("继续").click();
      await button("创建账号").click();
      await checkHome();
      assert.equal(counts.register, 1);
      console.log("registration with grant");
      checks.push({
        verified: counts.verify,
        invitation: counts.accept,
        registration: counts.register,
        workspaceReturned: true,
      });
    }
  } catch (e) {
    console.log(
      "check failed",
      side,
      width,
      new URL(p.url()).pathname,
      (
        await p
          .locator("h1")
          .first()
          .textContent({ timeout: 1000 })
          .catch(() => "")
      ).slice(0, 55),
      errors,
    );
    // Playwright errors can include an unredacted link. Retain just test locations.
    assert.fail(
      "Access check failed at " +
        e.stack
          .split("\n")
          .filter((x) => x.includes("weekly-access.mjs"))
          .slice(0, 2)
          .join(" "),
    );
  } finally {
    delete roots.intercept;
    await context.close();
  }
}
export async function checkAccess(browser, state, roots) {
  const before = !!process.env.WB_BEFORE;
  roots.pm = path.resolve(process.env.WB_CURRENT);
  roots.agentWeb = path.resolve(process.env.WB_AGENT);
  const widths = process.env.WB_QUICK ? [1440] : [1440, 390];
  for (const width of process.env.WB_PHONE ? [390] : widths) {
    if (process.env.WB_ORIGINAL && process.env.WB_AGENT_ORIGINAL) {
      roots.pm = path.resolve(process.env.WB_ORIGINAL);
      roots.agentWeb = path.resolve(process.env.WB_AGENT_ORIGINAL);
      await walk(browser, state, roots, width, true);
      roots.pm = path.resolve(process.env.WB_CURRENT);
      roots.agentWeb = path.resolve(process.env.WB_AGENT);
    }
    await walk(browser, state, roots, width, before, !!process.env.WB_DARK);
  }
  writeFileSync(
    path.join(out, "access.json"),
    JSON.stringify({ workspace: state.workspace, checks }, null, 2),
  );
}
// Run in the same tab as the weekly report, between typing and creating the task.
export async function resumeWeekly({ page: p, state, roots, width, root, text }) {
  roots.agentWeb = path.resolve(process.env.WB_AGENT);
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const step = async (name) => {
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(240);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await p.screenshot({
      path: path.join(out, name + "-" + width + ".png"),
      animations: "disabled",
    });
    console.log("weekly", width, name);
  };
  const read = async () => (await state.fixture.request("/api/v1/auth/onboarding")).body;
  let profileWrites = 0,
    providerWrites = 0;
  roots.intercept = ({ pathname: u }, req, res) => {
    if (u.endsWith("/commands") && req.method === "POST") profileWrites++;
    if (u.includes("/agent/api/") && req.method !== "GET") providerWrites++;
    if (!u.endsWith("/agent/api/access")) return false;
    res
      .writeHead(503, { "Content-Type": "application/json", "Cache-Control": "no-store" })
      .end("{}");
    return true;
  };
  const go = async (url) => {
    await p.goto(url, { waitUntil: "domcontentloaded" });
    if (url.startsWith(root + "/agent")) await p.waitForURL("**/agent/workspace?**");
    const boot = p.locator("#agent-web-boot");
    await boot.waitFor({ state: "hidden", timeout: 11000 }).catch(() => {});
    if (await boot.isVisible()) await p.reload({ waitUntil: "domcontentloaded" });
  };
  try {
    await go(root + "/agent");
    await button("重新连接").waitFor();
    assert.equal(await p.locator("input[type=password]").count(), 0);
    await p.getByRole("link", { name: "返回项目管理" }).click();
    assert.equal(await text.inputValue(), question);
    await p.getByRole("link", { name: "开始设置", exact: true }).first().click();
    const profile = p.locator('[data-tour="onboarding-profile"]');
    const ai = p.locator('[data-tour="onboarding-ai"]');
    if ((await read()).profile !== "pending")
      await p.locator('[data-tour="onboarding-stepper"] button').first().click();
    await profile.waitFor();
    if ((await read()).workspaceId !== state.workspace) await button("使用此工作区").click();
    await p.getByText("已使用", { exact: true }).waitFor();
    await step("setup");
    const edit = profile.locator("summary");
    await edit.press("Enter");
    const job = p.locator('input[autocomplete="organization-title"]');
    await job.fill("周报核查");
    if (width === 1440) {
      await button("保存个人资料").click();
      await p.getByText(/个人资料已通过服务端/).waitFor();
      await step("saved");
      assert.equal(profileWrites, 1);
      await edit.click();
      await button("仅查看，继续").click();
    } else {
      await edit.click();
      await button("跳过此步").click();
    }
    await ai.waitFor();
    const first = await read();
    assert.equal(first.profile, width === 1440 ? "reviewed" : "skipped");
    assert.equal(profileWrites, width === 1440 ? 1 : 0);
    await button("稍后配置 AI").scrollIntoViewIfNeeded();
    await step("optional");
    await ai.getByRole("link", { name: /打开 Provider 设置/ }).click();
    await button("重新连接").waitFor();
    await p.getByRole("link", { name: "返回首次使用引导" }).click();
    // A prior visit on the other width may have already recorded "later".
    if (first.ai === "pending") await button("稍后配置 AI").click();
    else assert.equal(first.ai, "skipped");
    await button("进入工作区").waitFor();
    await step("finish");
    if (width === 1440) await button("进入工作区").click();
    else await p.getByRole("link", { name: "继续上次工作" }).click();
    assert.equal(await text.inputValue(), question);
    assert.equal(new URL(p.url()).pathname, new URL(root + "/home").pathname);
    await step("resumed");
    const last = await read();
    assert.equal(last.ai, "skipped");
    assert.equal(providerWrites, 0);
    if (width === 1440) assert.ok(last.completedAt);
    writeFileSync(
      path.join(out, "setup-" + width + ".json"),
      JSON.stringify(
        {
          workspace: state.workspace,
          profile: last.profile,
          profileWrites,
          ai: last.ai,
          providerWrites,
          completed: !!last.completedAt,
          draftRestored: true,
          agentReturn: true,
        },
        null,
        2,
      ),
    );
  } finally {
    delete roots.intercept;
  }
}
if (import.meta.filename === path.resolve(process.argv[1])) {
  const roots = { pm: "", paseo: "" };
  await withDatabase(pm, (create) =>
    withWorkspace(create, pm, roots, { projects: 2, tasksPerProject: 0 }, async (state) => {
      const b = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
      try {
        await checkAccess(b, state, roots);
      } finally {
        await b.close();
      }
    }),
  );
}
