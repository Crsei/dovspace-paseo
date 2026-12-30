// R7–R12. Only the disposable fixture is modified. No operator state or PM credentials.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { populate } from "./weekly-planning.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const {
  PM_FLOW_WEB: web,
  PROJECTS_EMBED_WEB: embed = web,
  WB_PASEO: paseo,
  PM_FLOW_EVIDENCE: out,
} = process.env;
assert(web && paseo && out);
const roots = { pm: web, paseo };
await mkdir(out, { recursive: true });
const report = [];
const first = "PRJ-001",
  second = "PRJ-002";
const goal = "在周会上核对跨月导出结果";
const scenarioList = (
  process.env.PROJECTS_SCENARIOS || "risk,meeting,cards,clock,changes,access,filtered,resolved"
).split(",");

async function setup(state) {
  const read = await populate(state);
  const { workspace, fixture: f } = state;
  const root = path.join(f.coreRoot, workspace);
  // The shared weekly fixture defines the state only. Exercise real transitions and reset between cases.
  const configFile = path.join(root, ".pm/config.yaml");
  const config = JSON.parse(await readFile(configFile, "utf8"));
  config.workflows.work_item.transitions.push(
    { from: "weekly_check", to: "in_progress" },
    { from: "done", to: "weekly_check" },
    { from: "in_progress", to: "weekly_check" },
  );
  await writeFile(configFile, JSON.stringify(config));
  async function edit(name, change) {
    const file = path.join(root, name + ".md");
    const before = await readFile(file, "utf8");
    await writeFile(file, change(before));
  }
  const change = (n, fn) => edit("work-items/TASK-00" + n, fn);
  await edit(
    "projects/" + first,
    (s) =>
      s.replace("status: active", "status: active\ngoal: " + goal) +
      "\n先核对每周导出的时间边界。\n\n" +
      "复核不同工作区的周起始日，并和财务同事逐项核对结果。".repeat(11) +
      "\n",
  );
  await edit("milestones/MS-001", (s) => s.replace(/# .*/, "# 样本确认"));
  await change(2, (s) =>
    s.replace("status: weekly_check", "status: weekly_check\ndue: 2027-01-01"),
  );
  const data = await read();
  assert.equal(data.files.find((x) => x.id === first).entity.goal, goal);
  assert(!data.files.some((x) => x.error || x.stale));
  for (const [projectId, status] of [
    [first, "at_risk"],
    ["PRJ-003", "off_track"],
    ["PRJ-004", "on_track"],
  ]) {
    const project = (await f.request("/api/v1/workspaces/" + workspace + "/entities/" + projectId))
      .body;
    assert(project.version);
    await f.command(
      "SetProjectHealth",
      { status, rationale: "已核对交期和本周进度", risks: [] },
      {
        extra: {
          targetId: projectId,
          projectId,
          expectedVersions: { [projectId]: project.version },
        },
      },
    );
  }
  const portfolio = await f.read("portfolio");
  assert.equal(portfolio.projects.find((x) => x.projectId === first).health.data.status, "at_risk");
  return { read, change };
}

async function run(browser, state, fixture, mode, width, scenario) {
  const { origin, cookie, workspace, fixture: f } = state;
  const { change, read } = fixture;
  const embedded = mode === "embed";
  roots.pm = embedded ? embed : web;
  const label = [scenario, mode, width].join("-");
  const ctx = await browser.newContext({
    locale: "zh-CN",
    viewport: { width, height: width === 390 ? 844 : 900 },
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
    hasTouch: width === 390,
  });
  let member, access;
  if (scenario === "access") {
    member = await f.member("范围测试");
    access = await f.command("SetWorkspaceMember", {
      userId: member.user.id,
      capabilities: ["domain.read"],
      projectIds: [first, second],
    });
    const [name, value] = member.cookie.split("=");
    await ctx.addCookies([{ ...cookie, name, value }]);
  } else await ctx.addCookies([cookie]);
  await ctx.addInitScript(() => {
    if (window !== window.top) return;
    localStorage.setItem("@paseo:e2e", "1");
    localStorage.setItem(
      "@paseo:onboarding",
      JSON.stringify({ completedAt: new Date(0).toISOString() }),
    );
  });
  await ctx.routeWebSocket(/:676[78]/, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  let networkChanged = false;
  let assessments = 0,
    individualReads = 0;
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (url.pathname.endsWith("/dashboard/portfolio")) assessments++;
    if (url.searchParams.get("kind") === "work_item") individualReads++;
  });
  page.on("requestfailed", (r) => {
    if (r.failure()?.errorText === "net::ERR_NETWORK_CHANGED") networkChanged = true;
    if (["script", "stylesheet"].includes(r.resourceType()))
      console.log("Asset load failed", r.failure()?.errorText);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("task-sessions"))
      console.log("HTTP", r.status(), new URL(r.url()).pathname.split("/").at(-1));
  });
  page.setDefaultTimeout(22000);
  const p = embedded ? page.frameLocator('iframe[data-pm-theme="paseo"]').first() : page;
  const q = (s) => p.locator(s);
  const overview = "/" + first + "/overview";
  const go = async (suffix) => {
    const route = "/pm/" + workspace + "/projects" + suffix;
    await page.goto(
      origin + (embedded ? "/project-management?pmPath=" + encodeURIComponent(route) : route),
      { waitUntil: "domcontentloaded" },
    );
    await q(suffix.startsWith("?") ? '[data-pm-page^="pm-project-list"]' : "#project-progress")
      .first()
      .waitFor({ timeout: 60000 });
  };
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const link = (name) => p.getByRole("link", { name, exact: true }).first();
  const row = (id) => q(`[data-pm-project-row="${id}"]`);
  const card = (id) => q(`[data-pm-project="${id}"]`).first();
  const rail = q("[data-pm-summary-rail]");
  const progress = q("#project-progress");
  const display = () => q("[data-pm-display-button]").first().click();
  const hide = () => page.keyboard.press("Escape");
  const check = async (name, extra = {}, shot = true) => {
    await delay(150);
    const dims = await q("body").evaluate((b) => ({
      width: b.clientWidth,
      overflow: b.scrollWidth - b.clientWidth,
    }));
    assert.ok(dims.overflow <= 1, JSON.stringify(dims));
    assert.deepEqual(errors, []);
    if (shot) await page.screenshot({ path: path.join(out, label + "-" + name + ".png") });
    report.push({ label, name, ...dims, assessments, individualReads, ...extra });
    console.log(label, name, JSON.stringify(dims), assessments);
    await writeFile(path.join(out, "checks.json"), JSON.stringify(report, null, 2) + "\n");
  };
  const counts = async (closed, total) => {
    await q('#project-progress [data-kind="total"]')
      .filter({ hasText: String(total) })
      .waitFor();
    assert.equal(await q('#project-progress [data-kind="completed"]').innerText(), String(closed));
  };
  const next = q('[data-project-next="TASK-002"]');
  const blocked = q('#project-progress a[data-kind="blocked"]');
  const edge = q("[data-dependency-focus] .react-flow__edge");
  async function risk() {
    await go(overview);
    await counts(1, 5);
    await next.getByText("TASK-003").waitFor();
    assert.match(await progress.innerText(), /等待复核/);
    await button("展开说明").click();
    await p
      .getByText(/复核不同工作区/)
      .first()
      .waitFor();
    await button("收起说明").click();
    await check("R7-overview");
    assert.match(await blocked.innerText(), /1/);
    await blocked.click();
    const target = q("#insight-TASK-002");
    await target.waitFor();
    assert.match(await target.locator("xpath=ancestor::li").innerText(), /核实导出边界/);
    await check("R8-blocked");
    await link("查看依赖").click();
    await edge.first().waitFor({ state: "attached" });
    assert.equal(await edge.count(), 1);
    for (const id of ["TASK-002", "TASK-003"])
      await q(`[data-dependency-focus] .react-flow__node[data-id="${id}"]`).waitFor();
    await delay(550);
    assert.match(await q("[data-dependency-focus]").innerText(), /正在等待/);
    await check("R10-graph", { nodes: 2, edges: 1 });
    await link("返回受阻明细").click();
    await target.waitFor();
    assert.equal(await target.evaluate((e) => document.activeElement === e), true);
    assert.equal(await blocked.getAttribute("aria-current"), "true");
    await check("R10-return");
    await q('#project-progress [data-kind="missingCriteria"]').click();
    await q("#insight-TASK-003").click();
    await q("#task-review-TASK-003").waitFor();
    await check("R9-criteria");
  }
  async function meeting() {
    await go("?view=list3");
    await row(first).waitFor();
    await button("按截止日期").click();
    const search = q("[data-pm-toolbar-actions] input").first();
    await search.fill("周报导出");
    await row("PRJ-003").waitFor({ state: "detached" });
    assert.equal(assessments, 0);
    assert.equal(individualReads, 0);
    if (width !== 390) {
      await q('[data-pm-preview="PRJ-002"]').click();
      await rail.locator('[data-pm-summary-issue="TASK-006"]').waitFor();
    }
    await display();
    await p.getByRole("checkbox", { name: "更新于" }).check();
    await button("周会").click();
    await button("恢复自定义").waitFor();
    await hide();
    const cell = (id, key) => row(id).locator(`[data-pm-project-column="${key}"]`);
    if (
      await row(first)
        .getByRole("button", { name: /更多字段/ })
        .isVisible()
    )
      await row(first)
        .getByRole("button", { name: /更多字段/ })
        .click();
    await cell(first, "health").getByText("存在风险").waitFor();
    assert.match(await cell(first, "milestone").textContent(), /样本确认/);
    assert.equal(
      await cell(first, "milestone").locator("time").getAttribute("datetime"),
      "2027-02-01",
    );
    assert.match(await cell(second, "health").textContent(), /尚未评估/);
    assert.match(await cell(second, "milestone").textContent(), /暂无里程碑/);
    if (width !== 390) assert.match(await cell(first, "owner").innerText(), /Dashboard\s+owner/);
    assert.ok(assessments > 0);
    if (width !== 390) assert.equal(await rail.getAttribute("data-pm-selected-project"), second);
    await check("R11-weekly");
    await display();
    await button("恢复自定义").click();
    assert.equal(await p.getByRole("checkbox", { name: "更新于" }).isChecked(), true);
    assert.equal(await p.getByRole("checkbox", { name: "健康度" }).isChecked(), false);
    assert.equal(await search.inputValue(), "周报导出");
    assert.match(await q("[data-pm-toolbar-actions]").textContent(), /最早在前/);
    await button("周会").click();
    await p.getByRole("checkbox", { name: "团队" }).check();
    await button("周会").waitFor();
    await hide();
    await check("R11-restore");
    await ctx.route("**/dashboard/portfolio", (route) =>
      route.fulfill({ status: 503, json: { message: "Simulated failure" } }),
    );
    await go("?view=list3");
    await cell(first, "health").getByText("不可用").waitFor({ state: "attached" });
    await check("R11-error");
  }
  async function cards() {
    await go("?view=list1");
    await card(first).waitFor();
    await delay(650);
    assert.equal(assessments, 0);
    assert.equal(individualReads, 0);
    assert.equal(await q("[data-project-goal],[data-project-risk]").count(), 0);
    await check("R12-default");
    await display();
    await p.getByRole("checkbox", { name: "项目目标" }).check();
    await p.getByRole("checkbox", { name: "项目评估风险" }).check();
    await hide();
    const verify = async () => {
      await card(first).locator("[data-project-risk=at_risk]").waitFor();
      assert.match(await card(first).locator("[data-project-goal]").innerText(), new RegExp(goal));
      assert.equal(
        await card(second).locator("[data-project-goal],[data-project-risk]").count(),
        0,
      );
      assert.equal(await card("PRJ-003").locator("[data-project-risk=off_track]").count(), 1);
      assert.equal(await card("PRJ-004").locator("[data-project-risk]").count(), 0);
    };
    await verify();
    await check("R12-cards");
    await go("?view=list2");
    await verify();
    await check("R12-browse");
    await display();
    await p.getByRole("checkbox", { name: "项目评估风险" }).uncheck();
    await hide();
    const before = assessments;
    await go("?view=list2");
    await card(first).locator("[data-project-goal]").waitFor();
    await delay(550);
    assert.equal(assessments, before);
    assert.equal(await q("[data-project-risk]").count(), 0);
    await check("R12-hidden", { additionalRequests: assessments - before });
  }

  async function clock() {
    let unavailable = false;
    await ctx.route("**/dashboard/personal", async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      json.profile.timeZone = unavailable ? null : "Asia/Shanghai";
      await route.fulfill({ response, json });
    });
    await page.clock.setFixedTime(new Date("2027-01-01T15:59:55Z"));
    await go(overview + "?insight=overdue");
    const overdue = q('#project-progress a[data-kind="overdue"]');
    await q("#insight-TASK-004").waitFor();
    assert.match(await overdue.innerText(), /1/);
    assert.equal(await q("#insight-TASK-002").count(), 0);
    await check("R9-before");
    await page.clock.setFixedTime(new Date("2027-01-01T16:00:01Z"));
    await q("#insight-TASK-002").waitFor();
    assert.match(await overdue.innerText(), /2/);
    assert.equal(await q('#project-progress [id^="insight-TASK-"]').count(), 2);
    await check("R9-midnight");
    unavailable = true;
    await go(overview);
    await progress.getByText(/个人时区不可用/).waitFor();
    assert.match(await progress.innerText(), /已逾期\s*—/);
    await next.waitFor();
    await check("R9-unknown-zone");
  }
  async function compare(closed, total, sources, step) {
    await go("?view=list3");
    const value = closed + "/" + total;
    await row(first).locator('[data-pm-progress="ready"]').waitFor();
    assert.ok((await row(first).textContent()).includes(value));
    await q('[data-pm-preview="PRJ-001"]').click();
    const waiting = rail
      .locator('[data-pm-summary-issue="TASK-002"]')
      .locator("xpath=ancestor::li");
    await waiting.waitFor();
    await rail
      .getByText(/已完成/)
      .first()
      .waitFor();
    assert.ok((await rail.innerText()).replace(/\s/g, "").includes(value));
    assert.equal(await waiting.getByRole("button", { name: /等待 TASK-/ }).count(), sources.length);
    for (const id of sources) assert.ok((await waiting.textContent()).includes(id));
    await check(step + "-preview", { closed, total, sources }, sources.length === 2);
    await go(overview);
    await counts(closed, total);
    if (sources.length) {
      await next.waitFor();
      assert.match(await blocked.innerText(), /1/);
      assert.equal(await next.getByRole("link", { name: "查看依赖" }).count(), sources.length);
      for (const id of sources) assert.ok((await next.textContent()).includes(id));
    } else assert.equal(await blocked.count(), 0);
    await check(step, { closed, total, sources }, sources.length !== 1);
  }
  async function changes() {
    const originals = new Map();
    const update = async (n, fn) =>
      change(n, (s) => {
        if (!originals.has(n)) originals.set(n, s);
        return fn(s);
      });
    const status = (n, value) => update(n, (s) => s.replace(/^status: .+$/m, "status: " + value));
    try {
      await update(2, (s) => s.replace("[TASK-003]", "[TASK-003, TASK-004]"));
      await read();
      await compare(1, 5, ["TASK-003", "TASK-004"], "R8-two");
      await status(3, "done");
      await read();
      await compare(2, 5, ["TASK-004"], "R8-one");
      await status(4, "done");
      await read();
      await compare(3, 5, [], "R8-clear");
      await status(2, "in_progress");
      await status(1, "canceled");
      // Use a different completed task so we can check archiving apart from dependency changes.
      await update(5, (s) => s.replace("status: done", "status: done\narchived: true"));
      const saved = await read();
      assert.deepEqual(
        saved.errors.filter((issue) => issue.severity === "error").map((issue) => issue.code),
        [],
      );
      await compare(2, 3, [], "R7-excluded");
      await status(2, "done");
      const source = await read();
      assert.equal(source.files.find((file) => file.id === first).entity.status, "active");
      await compare(3, 3, [], "R7-complete");
      assert.match(await q("body").innerText(), /进行中/);
    } finally {
      for (const [n, raw] of originals) await change(n, () => raw);
      await read();
    }
  }
  async function accessCheck() {
    let initial;
    try {
      await change(2, (s) => {
        initial = s;
        return s.replace("[TASK-003]", "[TASK-003, TASK-006]");
      });
      await read();
      await go(overview + "?insight=blocked");
      const active = q("#insight-TASK-002").locator("xpath=ancestor::li");
      await active.getByText("TASK-006").waitFor();
      assert.equal(await active.getByRole("link", { name: "查看依赖" }).count(), 1);
      const foreign = active.getByRole("link", { name: "打开前置任务" }).nth(1);
      assert.match(await foreign.getAttribute("href"), /PRJ-002\/entities\/TASK-006/);
      await check("R10-cross");
      const narrowed = await f.command(
        "SetWorkspaceMember",
        { userId: member.user.id, capabilities: ["domain.read"], projectIds: [first] },
        { extra: { expectedVersions: { [member.user.id]: access.version } } },
      );
      await page.bringToFront();
      await progress.getByText(/部分依赖不可用/).waitFor({ timeout: 35000 });
      await active.getByText("TASK-003").waitFor();
      assert.doesNotMatch(await progress.innerText(), /TASK-006/);
      assert.equal(await progress.locator('[href*="TASK-006"]').count(), 0);
      await check("R9-revoked");
      await link("查看依赖").click();
      await edge.first().waitFor({ state: "attached" });
      await f.command(
        "SetWorkspaceMember",
        { userId: member.user.id, capabilities: ["domain.read"], projectIds: [second] },
        {
          extra: { expectedVersions: { [member.user.id]: narrowed.version } },
        },
      );
      await page.bringToFront();
      await q("[data-dependency-focus]").waitFor({ state: "detached", timeout: 35000 });
      assert.doesNotMatch(await q("body").innerText(), /TASK-002|TASK-003|按上海时区核对周报/);
      await check("R10-revoked");
    } finally {
      if (initial) await change(2, () => initial);
      await read();
    }
  }
  async function resolved() {
    let initial;
    try {
      await go(overview + "?insight=blocked");
      await link("查看依赖").click();
      await edge.first().waitFor({ state: "attached" });
      await change(3, (s) => {
        initial = s;
        return s.replace("status: todo", "status: done");
      });
      await read();
      const frame = await q("[data-dependency-focus]").elementHandle();
      await (await frame.ownerFrame()).evaluate(() => location.reload());
      await p.getByText(/依赖已解除或不可用/).waitFor();
      assert.equal(await edge.count(), 0);
      assert.doesNotMatch(await q("[data-dependency-focus]").innerText(), /TASK-003|核实导出边界/);
      await check("R10-resolved");
    } finally {
      if (initial) await change(3, () => initial);
      await read();
    }
  }
  async function filtered() {
    const route = "/pm/" + workspace + "/projects/" + first + "/issues?view=graph&q=TASK-004";
    await page.goto(
      origin + (embedded ? "/project-management?pmPath=" + encodeURIComponent(route) : route),
    );
    await q('.react-flow__node[data-id="TASK-004"]').waitFor();
    await go(overview + "?insight=blocked");
    await link("查看依赖").click();
    await button("显示这条依赖").waitFor();
    assert.equal(await edge.count(), 0);
    await button("显示这条依赖").click();
    await edge.first().waitFor({ state: "attached" });
    await check("R10-reveal");
    await button("恢复筛选").click();
    await button("显示这条依赖").waitFor();
    assert.equal(await edge.count(), 0);
    await check("R10-filter");
    await link("查看完整关系图").click();
    await q('.react-flow__node[data-id="TASK-004"]').waitFor();
    assert.equal(await q('.react-flow__node[data-id="TASK-003"]').count(), 0);
    await check("R10-original");
  }
  try {
    await { risk, meeting, cards, clock, changes, access: accessCheck, filtered, resolved }[
      scenario
    ]();
  } catch (e) {
    console.error(
      label,
      errors,
      (
        await q("body")
          .innerText({ timeout: 2000 })
          .catch(() => "")
      ).slice(-1450),
    );
    await page.screenshot({ path: path.join(out, label + "-failed.png") }).catch(() => {});
    if (networkChanged) e.networkChanged = true;
    throw e;
  } finally {
    await ctx.close();
  }
}

async function verifyTarget(browser, state, fixture, mode, width, scenario) {
  const start = report.length;
  try {
    await run(browser, state, fixture, mode, width, scenario);
  } catch (error) {
    if (!error.networkChanged || error.name !== "TimeoutError") throw error;
    console.warn("Network changed, repeating in a new browser context", scenario, mode, width);
    report.splice(start);
    await run(browser, state, fixture, mode, width, scenario);
  }
}

const modes = (process.env.PROJECTS_MODES || "pm,embed").split(",");
const widths = (process.env.PROJECTS_WIDTHS || "1440,390").split(",").map(Number);
const targets = modes.flatMap((mode) => widths.map((width) => ({ mode, width })));

await withDatabase(repo, (create) =>
  withWorkspace(create, repo, roots, { projects: 6, tasksPerProject: 0 }, async (state) => {
    const fixture = await setup(state);
    const browser = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
    console.log(browser.version());
    try {
      const failures = [];
      for (const scenario of scenarioList) {
        for (const { mode, width } of targets) {
          if (
            width === 390 &&
            !process.env.PROJECTS_WIDTHS &&
            !["risk", "meeting", "cards"].includes(scenario)
          )
            continue;
          try {
            await verifyTarget(browser, state, fixture, mode, width, scenario);
          } catch (error) {
            console.error("FAILED", scenario, mode, width, error);
            failures.push([scenario, mode, width]);
          }
        }
      }
      assert.deepEqual(failures, []);
    } finally {
      await browser.close();
    }
  }),
);
