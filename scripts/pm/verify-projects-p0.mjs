// Browser acceptance for projects-refactor-plan R1–R6. Uses only disposable PM data.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { populate } from "./weekly-planning.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const {
  PM_FLOW_WEB: web,
  WB_PASEO: paseo,
  PM_FLOW_EVIDENCE: out,
  PROJECTS_EMBED_WEB: embed = web,
} = process.env;
assert(web && paseo && out);
const roots = { pm: web, paseo };
await mkdir(out, { recursive: true });
const report = [];
const dataRow = "[data-pm-project-row]";
const preview = (id) => `[data-pm-preview="${id}"]`;
const task = (id) => `[data-pm-summary-issue="${id}"]`;
const first = "PRJ-001",
  second = "PRJ-002";

async function run(browser, state, mode, width, scenario) {
  const { workspace, origin, cookie, fixture: f } = state;
  let member, access;
  if (scenario === "revoke") {
    member = await f.member("受限测试成员");
    access = await f.command("SetWorkspaceMember", {
      userId: member.user.id,
      capabilities: ["domain.read"],
      projectIds: [first, second],
    });
  }
  const embedded = mode === "embed";
  roots.pm = embedded ? embed : web;
  const label = [scenario, mode, width].join("-");
  const ctx = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    locale: scenario === "locale" ? "en-US" : "zh-CN",
    colorScheme: scenario === "locale" ? "dark" : "light",
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
    hasTouch: width === 390,
  });
  if (member) {
    const [name, value] = member.cookie.split("=");
    await ctx.addCookies([{ ...cookie, name, value }]);
  } else await ctx.addCookies([cookie]);
  if (scenario === "locale")
    await ctx.addInitScript(() => {
      localStorage.setItem(
        "pm.device-preferences.v1",
        JSON.stringify({
          locale: "en",
          theme: "dark",
          font: "inter",
          accent: "indigo",
          palette: "default",
        }),
      );
    });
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
  page.setDefaultTimeout(45000);
  if (process.env.PROJECTS_DEBUG) {
    page.on("response", (response) => {
      if (response.status() >= 400)
        console.log(
          "HTTP",
          response.status(),
          new URL(response.url()).pathname.replace(workspace, "<workspace>"),
        );
    });
    page.on("console", (message) => {
      if (message.type() === "error") console.log("Browser", message.text().slice(0, 660));
    });
    page.on("requestfailed", (request) => {
      if (["script", "stylesheet"].includes(request.resourceType()))
        console.log("Asset failed", new URL(request.url()).pathname, request.failure()?.errorText);
    });
  }
  const errors = [],
    writes = [],
    reads = [];
  page.on("pageerror", (error) => errors.push(error.message.slice(0, 180)));
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (!u.pathname.startsWith("/pm-api/")) return;
    if (!["GET", "HEAD", "OPTIONS"].includes(r.method())) writes.push(u.pathname.split("/").at(-1));
    if (u.searchParams.get("kind") === "work_item") reads.push(u.searchParams.get("projectId"));
  });
  const p = embedded ? page.frameLocator('iframe[data-pm-theme="paseo"]').first() : page;
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const trigger = (id) => p.locator(preview(id));
  const rail = p.locator("[data-pm-summary-rail]");
  const rows = p.locator(dataRow);
  const input = p.locator("[data-pm-toolbar-actions] input").first();
  const shot = async (name) => {
    await delay(170);
    await page.screenshot({ path: path.join(out, `${label}-${name}.png`) });
  };
  const applyPagePreference = async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    json.entries.preferences = { revision: 1, value: { taskOpenMode: "page" } };
    await route.fulfill({ response, json });
  };
  if (scenario === "page") await ctx.route("**/workspaces/*/settings", applyPagePreference);
  const check = async (name, expected) => {
    const value = await p.locator("body").evaluate((b) => ({
      width: b.clientWidth,
      overflow: b.scrollWidth - b.clientWidth,
      rail: b.querySelector("[data-pm-summary-rail]")?.clientWidth ?? 0,
    }));
    assert.ok(value.overflow <= 1, JSON.stringify(value));
    if (expected) assert.equal(await rail.getAttribute("data-pm-selected-project"), expected);
    report.push({ label, name, ...value, expected });
    console.log(label, name, JSON.stringify(value));
  };
  const go = async (view = "list3", ws = workspace) => {
    const route = `/pm/${ws}/projects?view=${view}`;
    await page.goto(
      origin + (embedded ? "/project-management?pmPath=" + encodeURIComponent(route) : route),
      { waitUntil: "domcontentloaded" },
    );
    await p.locator('[data-pm-page^="pm-project-list"]').first().waitFor({ timeout: 60000 });
    await input.waitFor({ state: "attached" });
  };
  const visibleIds = () => rows.evaluateAll((r) => r.map((i) => i.dataset.pmProjectRow));
  const back = p.getByRole("link", { name: "返回项目列表", exact: true }).first();
  const taskB = rail.locator(task("TASK-006"));
  const confirmReturn = async (name) => {
    await taskB.waitFor();
    assert.equal(await input.inputValue(), "周报导出");
    assert.deepEqual(await visibleIds(), [first, second]);
    assert.match(await p.locator("[data-pm-toolbar-actions]").textContent(), /最早在前/);
    await check(name, second);
  };
  async function revokeCheck() {
    await trigger(first).click();
    await rail.locator(task("TASK-002")).waitFor();
    await f.command(
      "SetWorkspaceMember",
      { userId: member.user.id, capabilities: ["domain.read"], projectIds: [second] },
      { extra: { expectedVersions: { [member.user.id]: access.version } } },
    );
    await page.bringToFront();
    await rail.waitFor({ state: "hidden", timeout: 30000 });
    await trigger(second).waitFor();
    assert.equal(await trigger(first).count(), 0);
    await check("R5-revocation");
    await shot("revoked");
  }
  async function workspaceCheck() {
    await trigger(first).click();
    await rail.locator(task("TASK-002")).waitFor();
    await go("list3", state.other);
    await trigger(first).waitFor();
    assert.equal(await rail.count(), 0);
    await trigger(first).click();
    await rail.locator(task("TASK-002")).waitFor();
    assert.match(await rail.innerText(), /第二工作区/);
    assert.doesNotMatch(await rail.innerText(), /上海时区/);
    await check("R5-workspace", first);
  }
  async function largeCheck() {
    await trigger("PRJ-008").click();
    await rail.getByText("项目任务", { exact: true }).first().waitFor();
    assert.equal(await rail.locator("[data-pm-summary-issue]").count(), 0);
    await check("R5-empty", "PRJ-008");
    await trigger("PRJ-007").click();
    await rail
      .getByRole("button", { name: /等待 TASK-20/ })
      .first()
      .waitFor();
    assert.ok(reads.filter((id) => id === "PRJ-007").length >= 2);
    assert.equal(await rail.locator("[data-pm-summary-issue]").count(), 101);
    await check("R5-101-tasks", "PRJ-007");
    const bottom = rail.locator("[data-pm-summary-issue]").last();
    const target = await bottom.getAttribute("data-pm-summary-issue");
    await bottom.click();
    await button("关闭详情").click();
    await rail.locator(task(target)).waitFor();
    await delay(250);
    assert.ok(await rail.locator(task(target)).evaluate((e) => e === document.activeElement));
    assert.ok(await rail.evaluate((e) => e.scrollTop > 100));
    await check("R4-scroll-focus", "PRJ-007");
  }
  async function pinCheck() {
    const projectRoute = `/pm/${workspace}/projects/${second}/issues?view=list`;
    await page.goto(
      origin +
        (embedded
          ? "/project-management?pmPath=" + encodeURIComponent(projectRoute)
          : projectRoute),
      { waitUntil: "domcontentloaded" },
    );
    await (
      width === 390
        ? p.locator('button[class*="viewSwitcher"]:visible').first()
        : button("任务视图")
    ).click();
    await button("固定 列表").click();
    await page.keyboard.press("Escape");
    await go();
    await trigger(second).click();
    await rail.locator("[data-pm-overview]").click();
    const pinned = p.locator('[data-pm-pinned-view="list"]');
    await pinned.waitFor();
    assert.match(await pinned.getAttribute("href"), /PRJ-002\/issues\?view=list/);
    await p.getByRole("link", { name: "返回项目列表", exact: true }).first().click();
    await rail.locator(task("TASK-006")).waitFor();
    await check("R4-pinned-list", second);
  }
  async function localeCheck() {
    await p.locator("body").evaluate((e) => {
      e.style.fontSize = "125%";
      e.ownerDocument.documentElement.style.fontSize = "125%";
    });
    await input.fill("长名称");
    await trigger("PRJ-008").waitFor();
    await check("R6-long-title");
    await shot("long");
    await input.fill("PRJ-001");
    await trigger(first).click();
    await rail.locator(task("TASK-002")).waitFor();
    await rail.getByRole("button", { name: "All tasks" }).waitFor();
    await check("R6-en-dark-zoom", first);
    await shot("english");
  }
  async function archiveCheck() {
    await trigger(first).click();
    await rail.locator(task("TASK-003")).waitFor();
    await button("已归档项目").click();
    await rail.waitFor({ state: "hidden" });
    await trigger("PRJ-009").waitFor();
    assert.deepEqual(await visibleIds(), ["PRJ-009"]);
    await trigger("PRJ-009").click();
    await rail.getByText("项目任务", { exact: true }).first().waitFor();
    assert.equal(await rail.getByText("新建任务").count(), 0);
    await check("R5-archived", "PRJ-009");
  }
  async function navigationCheck() {
    await trigger(second).click();
    await taskB.waitFor();
    await taskB.click();
    const full = scenario === "page";
    if (full) {
      if (width === 390) await button("显示任务侧栏").click();
      await button("更多任务操作").click();
    }
    const close = full ? p.getByRole("menuitem", { name: /^返回/ }).first() : button("关闭详情");
    await close.waitFor();
    const address = await close.evaluate((e) => e.ownerDocument.location.href);
    assert.ok(full ? address.includes("/entities/TASK-006") : address.includes("entity=TASK-006"));
    await shot("task");
    await close.click();
    await confirmReturn("R4-" + scenario);
    if (full) return;
    for (const [buttonId, route] of [
      ["[data-pm-overview]", "overview"],
      ["[data-pm-view-all]", "issues"],
    ]) {
      await rail.locator(buttonId).click();
      await back.waitFor();
      assert.ok(
        (await back.evaluate((e) => e.ownerDocument.location.pathname)).includes(
          second + "/" + route,
        ),
      );
      await back.click();
      await confirmReturn("R4-" + route);
    }
    await go("list4&selected=" + first);
    await rail.locator(task("TASK-003")).waitFor();
    await check("R4-legacy", first);
    if (width === 390) await button("返回列表").click();
    await p.locator('[data-pm-summary-row="PRJ-002"]').click();
    await taskB.waitFor();
    assert.match(await rail.innerText(), /0\s*\/\s*1/);
    await check("R3-compact", second);
    await shot("summary");
  }
  async function operationsCheck() {
    const row = rows.nth(1);
    const count = writes.length;
    await row.locator("[data-project-stage]").click();
    await p.locator("[data-stage-option]").first().waitFor();
    await page.keyboard.press("Escape");
    await check("R2-stage");
    await row.locator("[data-testid^=project-menu-]").first().click();
    await p.getByRole("menu").first().waitFor();
    await page.keyboard.press("Escape");
    await p.getByRole("menu").first().waitFor({ state: "hidden" });
    await trigger(second).focus();
    await page.keyboard.press("Enter");
    await taskB.waitFor();
    await page.keyboard.press("Escape");
    await rail.waitFor({ state: "hidden" });
    assert.ok(await trigger(second).evaluate((el) => el === document.activeElement));
    assert.equal(count, writes.length);
    await check("R2-keyboard-menu");
    for (const cell of ["td:first-child button", "[data-pm-project-column=progress]"]) {
      await row
        .locator(cell)
        .first()
        .click({ position: { x: 5, y: 7 } });
      await back.waitFor();
      assert.match(
        await back.evaluate((e) => e.ownerDocument.location.pathname),
        /projects\/PRJ-002\//,
      );
      await back.click();
      await trigger(second).waitFor();
      assert.equal(await input.inputValue(), "周报导出");
      assert.equal(await rail.count(), 0);
    }
    await check("R2-title-space");
    await input.fill("");
    await rows.nth(5).waitFor();
    const last = rows.last().locator("[data-pm-preview]");
    await last.focus();
    await page.keyboard.press("Space");
    await rail.waitFor();
    assert.equal(
      await last.getAttribute("data-pm-preview"),
      await rail.getAttribute("data-pm-selected-project"),
    );
    await page.keyboard.press("Escape");
    await rail.waitFor({ state: "hidden" });
    assert.ok(await last.evaluate((el) => el === document.activeElement));
    await check("R2-last-row");
  }
  async function viewCheck() {
    await trigger(second).click();
    await taskB.waitFor();
    await p.locator("[data-pm-display-button]").click();
    await button("任务摘要").click();
    await p.locator('[data-pm-summary-row="PRJ-002"][aria-current="true"]').waitFor();
    await taskB.waitFor();
    await check("R3-list-to-summary", second);
    await button("列表视图").click();
    await trigger(second).waitFor();
    await confirmReturn("R3-summary-to-list");
  }
  async function edgesCheck() {
    const waitA = Promise.withResolvers();
    const release = Promise.withResolvers();
    let race = true,
      simulate = "error";
    await ctx.route("**/entities?**", async (route) => {
      const u = new URL(route.request().url());
      if (u.searchParams.get("kind") !== "work_item") return route.continue();
      const id = u.searchParams.get("projectId");
      if (race && id === first) {
        race = false;
        const response = await route.fetch();
        waitA.resolve();
        await release.promise;
        await route.fulfill({ response }).catch(() => {});
        return;
      }
      if (id === "PRJ-003") {
        const response = await route.fetch();
        const json = await response.json();

        if (u.searchParams.has("after")) {
          if (simulate === "error")
            return route.fulfill({
              status: 503,
              json: { error: { code: "service_unavailable" } },
            });
          return route.fulfill({ response, json: { ...json, items: [], nextCursor: null } });
        }
        return route.fulfill({ response, json: { ...json, nextCursor: "test-page-2" } });
      }
      return route.continue();
    });
    await trigger(first).click();
    await Promise.race([
      waitA.promise,
      delay(12000).then(() => {
        throw new Error("Task request missing");
      }),
    ]);
    await trigger(second).click();
    await taskB.waitFor();
    release.resolve();
    await delay(400);
    assert.equal(await rail.locator(task("TASK-003")).count(), 0);
    await check("R3-late-A", second);
    await input.fill("无匹配条件zzz");
    await rail.waitFor({ state: "hidden" });
    await p.getByText("没有匹配的项目", { exact: true }).first().waitFor();
    await check("R5-no-match");
    await input.fill("");
    await trigger("PRJ-003").click();
    await rail.getByRole("button", { name: "重试" }).waitFor();
    assert.equal(await rail.locator("[data-pm-summary-issue]").count(), 0);
    await check("R5-pagination-error", "PRJ-003");
    await shot("retry");
    simulate = "success";
    await rail.getByRole("button", { name: "重试" }).click();
    await rail.locator(task("TASK-007")).waitFor();
    await check("R5-retry", "PRJ-003");
    await button("已归档项目").click();
    await rail.waitFor({ state: "hidden" });
    await button("已归档项目").click();
    await trigger(first).waitFor();
    await check("R5-archive-filter");
    await go("list4&selected=PRJ-900");
    await p
      .getByText(/所选项目已不在/)
      .first()
      .waitFor();
    assert.equal(await rail.count(), 0);
    await check("R5-removed-selection");
  }
  async function panelCheck() {
    await trigger(second).click();
    await taskB.waitFor();
    const entries = reads.length;
    const container = p.locator("[data-pm-agent-source]");
    const previous = await container.evaluate((e) => e.clientWidth);
    await ctx.route("**/agent/workspace?**", (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<button onclick="parent.postMessage({type:&quot;agent:exit&quot;},location.origin)">关闭测试对话</button>',
      }),
    );
    // Exercise PM's supported return handoff with a controlled Agent child. No provider is connected.
    await container.evaluate((el, workspaceId) => {
      const w = el.ownerDocument.defaultView;
      const handoff = { ...w.history.state, usr: { agentPanelReturn: { workspaceId } } };
      w.history.replaceState(handoff, "", w.location.href);
      w.dispatchEvent(new w.PopStateEvent("popstate", { state: handoff }));
    }, workspace);
    const chat = p.locator('iframe[title="Agent 对话"]');
    await chat.waitFor();
    await delay(320);
    const reduced = await container.evaluate((e) => e.clientWidth);
    assert.ok(reduced < previous);
    await check("R6-agent-panel", second);
    await shot("agent");
    await page.setViewportSize({ width: 1140, height: 900 });
    await button("返回列表").waitFor();
    assert.equal(await rows.first().isVisible(), false);
    await check("R6-agent-compact", second);
    await page.setViewportSize({ width, height: 900 });
    await trigger(second).waitFor();
    await chat.contentFrame().getByRole("button", { name: "关闭测试对话" }).click();
    await chat.waitFor({ state: "detached" });
    await taskB.waitFor();
    assert.equal(await container.evaluate((e) => e.clientWidth), previous);
    assert.equal(reads.length, entries);
    await check("R6-agent-close", second);
  }
  async function projectCheck() {
    async function measurePreview(id, issueId, sample) {
      const count = reads.length;
      await trigger(id).evaluate((element, selector) => {
        const doc = element.ownerDocument;
        const win = doc.defaultView;
        element.addEventListener(
          "click",
          () => {
            const start = win.performance.now();
            win.previewPaint = new Promise((resolve) => {
              const tick = () => {
                if (doc.querySelector(selector)?.getClientRects().length) {
                  win.requestAnimationFrame(() =>
                    resolve(Math.round(win.performance.now() - start)),
                  );
                } else win.requestAnimationFrame(tick);
              };
              win.requestAnimationFrame(tick);
            });
          },
          { once: true, capture: true },
        );
      }, task(issueId));
      await trigger(id).click();
      await rail.locator(task(issueId)).waitFor();
      const ms = await rail.evaluate((el) => el.ownerDocument.defaultView.previewPaint);
      report.push({ label, name: "R3-preview-" + sample, ms, requests: reads.length - count });
    }
    const writesAtOpen = writes.length;
    await measurePreview(first, "TASK-002", "first");
    assert.match(await rail.innerText(), /等待复核/);
    await rail.getByRole("button", { name: /等待 TASK-003/ }).click();
    assert.ok(await rail.locator(task("TASK-003")).evaluate((el) => el === document.activeElement));
    await check("R3-dependency", first);
    await shot("waiting");
    if (width === 390) {
      assert.equal(await rows.first().isVisible(), false);
      await button("返回列表").click();
      assert.ok(await trigger(first).evaluate((el) => el === document.activeElement));
    }
    await trigger(second).click();
    await rail.locator(task("TASK-006")).waitFor();
    assert.match(await rail.innerText(), /0\s*\/\s*1/);
    assert.equal(await rail.locator(task("TASK-003")).count(), 0);
    await check("R3-selection", second);
    await shot("selected");
    assert.equal(writesAtOpen, writes.length);
    await p.locator("[data-pm-preview-close]").click();
    assert.equal(await input.inputValue(), "周报导出");
    assert.ok(await trigger(second).evaluate((el) => el === document.activeElement));
    await check("R6-back");
    await measurePreview(second, "TASK-006", "reopen");
    await p.locator("[data-pm-preview-close]").click();
  }
  async function compareDates() {
    await button("按截止日期").click();
    assert.equal((await visibleIds())[0], first);
    await button("最早在前").click();
    const reversed = await visibleIds();
    assert.equal(reversed[0], second);
    assert.deepEqual(reversed.slice(-2), ["PRJ-003", "PRJ-006"]);
    await button("最晚在前").click();
    assert.deepEqual((await visibleIds()).slice(-2), ["PRJ-003", "PRJ-006"]);
    await input.fill("周报导出");
    await rows.nth(2).waitFor({ state: "detached" });
    assert.deepEqual(await visibleIds(), [first, second]);
    await check("R1");
    await shot("list");
  }
  try {
    await go();
    await rows.first().waitFor();

    const checks = {
      revoke: revokeCheck,
      workspace: workspaceCheck,
      large: largeCheck,
      pin: pinCheck,
      locale: localeCheck,
      archive: archiveCheck,
      navigation: navigationCheck,
      page: navigationCheck,
      operations: operationsCheck,
      edges: edgesCheck,
      panel: panelCheck,
      views: viewCheck,
      projects: projectCheck,
    };
    if (
      [
        "projects",
        "navigation",
        "page",
        "operations",
        "edges",
        "panel",
        "views",
        "before",
      ].includes(scenario)
    ) {
      await rows.nth(5).waitFor();
      await compareDates();
      if (scenario === "before") return;
      assert.equal(await rail.count(), 0);
      assert.equal(reads.filter(Boolean).length, 0);
    }
    await checks[scenario]();
  } catch (error) {
    await shot("failure").catch(() => {});
    console.error(
      label,
      errors,
      reads,
      writes,
      (
        await p
          .locator("body")
          .innerText({ timeout: 1200 })
          .catch(() => "")
      ).slice(-560),
      error.message.slice(0, 530),
    );
    throw error;
  } finally {
    await ctx.close();
    assert.deepEqual(errors, []);
  }
}

await withDatabase(repo, (create) =>
  withWorkspace(create, repo, roots, { projects: 6, tasksPerProject: 0 }, async (state) => {
    const read = await populate(state);
    if (/large|locale|workspace|archive/.test(process.env.PROJECTS_SCENARIOS || "")) {
      const root = path.join(state.fixture.coreRoot, state.workspace);
      const write = async (dir, id, fields, title, base = root) => {
        await mkdir(path.join(base, dir), { recursive: true });
        await writeFile(
          path.join(base, dir, id + ".md"),
          `---\nschema: pm/v1\nid: ${id}\n${fields}\n---\n# ${title}\n`,
        );
      };
      await write(
        "projects",
        "PRJ-009",
        "entity: project\nstatus: active\narchived: true",
        "已归档项目测试",
      );
      await write("projects", "PRJ-007", "entity: project\nstatus: active", "跨页依赖");
      await write(
        "projects",
        "PRJ-008",
        "entity: project\nstatus: active",
        "长名称 · 跨部门周报导出重复项目的边界检查与数据核对 · Enterprise launch",
      );
      for (let n = 101; n <= 201; n++) {
        await write(
          "work-items",
          "TASK-" + n,
          "entity: work_item\nproject: PRJ-007\nstatus: todo" +
            (n === 101 ? "\nblocked_by: [TASK-201]" : ""),
          "分页测试 " + n,
        );
      }
      const source = await read();
      assert.equal(source.files.filter((x) => x.entity.project === "PRJ-007").length, 101);
      if (process.env.PROJECTS_SCENARIOS.includes("workspace")) {
        const { createWorkspace } = await import(
          pathToFileURL(path.join(repo, "packages/infrastructure/src/auth.ts"))
        );
        const f = state.fixture;
        const other = (await createWorkspace(f.pool, f.owner.id, "Second test workspace")).id;
        await f.request("/api/v1/workspaces/" + other + "/core/workspace");
        const secondRoot = path.join(f.coreRoot, other);
        await write(
          "projects",
          first,
          "entity: project\nstatus: active",
          "周报导出 · 产品",
          secondRoot,
        );
        await write(
          "work-items",
          "TASK-002",
          "entity: work_item\nstatus: todo\nproject: PRJ-001",
          "第二工作区的同编号任务",
          secondRoot,
        );
        state.other = other;
      }
    }
    const browser = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
    try {
      console.log(browser.version());
      for (const scenario of (process.env.PROJECTS_SCENARIOS || "projects").split(",")) {
        for (const mode of (process.env.PROJECTS_MODES || "pm,embed").split(",")) {
          for (const width of (process.env.PROJECTS_WIDTHS || "1440,390").split(",").map(Number)) {
            await run(browser, state, mode, width, scenario);
            await writeFile(path.join(out, "checks.json"), JSON.stringify(report, null, 2));
          }
        }
      }
    } finally {
      await browser.close();
    }
  }),
);
