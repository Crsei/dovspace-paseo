// A20–A23. Use the same disposable workspace for both bundles.
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { weeklyBoard, openReadPage } from "./weekly-pages.mjs";
import { criteria } from "./weekly-fixture.mjs";

const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const output = path.resolve(process.env.WB_OUT ?? "artifacts/weekly-planning");
mkdirSync(output, { recursive: true });
const report = [];
const pad = (n) => String(n).padStart(3, "0");
const project = "PRJ-001";
const reportTitle = "周报导出支持跨月日期范围";

export async function populate(state, created = false) {
  const { fixture: f, workspace } = state;
  const root = path.join(f.coreRoot, workspace);
  const fill = (name, data) => writeFileSync(path.join(root, name), data + "\n");
  const config = structuredClone(
    (await import(path.join(pm, "packages/pm-schema/index.ts"))).defaultConfiguration,
  );
  config.workflows.work_item.states.push({
    id: "weekly_check",
    label: "等待复核",
    category: "started",
  });
  fill(".pm/config.yaml", JSON.stringify(config));
  fill(
    ".pm/views/weekly.yaml",
    JSON.stringify({
      id: "weekly",
      name: "周报核对",
      entity: "work_item",
      project,
      layout: "table",
      columns: ["status", "priority", "blocked_by", "due"],
    }),
  );
  const names = [
    "周报导出 · 产品",
    "周报导出 · 产品",
    "收件箱改进",
    "周报核对",
    "成员邀请",
    "周报文档",
  ];
  const dates = ["2027-01-02", "2027-02-07", null, "2027-02-01", "2027-01-30", null];
  for (let i = 0; i < 6; i++) {
    const id = "PRJ-" + pad(i + 1);
    fill(
      "projects/" + id + ".md",
      [
        "---",
        "schema: pm/v1",
        "id: " + id,
        "entity: project",
        "status: active",
        "owner: " + f.owner.id,
        dates[i] ? "due: " + dates[i] : "",
        "---",
        "# " + names[i],
      ].join("\n"),
    );
  }
  function work(n, p, title, fields) {
    const id = "TASK-" + pad(n);
    fill(
      "work-items/" + id + ".md",
      [
        "---",
        "schema: pm/v1",
        "id: " + id,
        "entity: work_item",
        "project: PRJ-" + pad(p),
        "kind: task",
        "assignee: " + f.owner.id,
        fields,
        "---",
        "# " + title,
        "",
        ...(n === 1 ? ["## 验收标准", "", ...criteria.map((c) => "- [ ] " + c)] : []),
      ].join("\n"),
    );
  }
  if (!created) work(1, 1, reportTitle, "status: todo");
  work(
    2,
    1,
    "按上海时区核对周报",
    "status: weekly_check\nparent: TASK-001\nblocked_by: [TASK-003]",
  );
  work(3, 1, "核实导出边界", "status: todo\nparent: TASK-001");
  work(4, 1, "跨月周报 · 核对 CSV", "status: in_progress\nx-pm-start: 2024-02-29\ndue: 2024-03-01");
  work(5, 1, "周报样本已准备", "status: done");
  work(6, 2, "核实导出边界", "status: todo");
  for (let n = 3; n <= 6; n++) work(n + 4, n, "核对 " + names[n - 1], "status: todo");
  const read = async () =>
    (await f.request("/api/v1/workspaces/" + workspace + "/core/workspace")).body;
  const data = await read();
  console.log(
    "planning sample",
    data.files?.length,
    data.views?.length,
    data.errors?.map((e) => [e.code, e.path]).slice(0, 8),
  );
  assert.ok(data.views?.some((v) => v.id === "weekly"));
  assert.ok(data.files.some((v) => v.id === "TASK-002" && v.entity.status === "weekly_check"));
  assert.ok(!data.files.some((v) => v.error || v.stale));
  return read;
}

async function verifyProjects({ p, button, shot, go, root }) {
  const cards = p.locator("[data-pm-project]");
  const first = () => cards.first().getAttribute("data-pm-project");
  const earliest = button("最早在前");
  await button("按截止日期").click();
  await earliest.waitFor();
  assert.equal(await first(), "PRJ-001");
  assert.match(await cards.first().innerText(), /1\s*\/\s*5/);
  await shot("due");
  await earliest.click();
  await button("最晚在前").waitFor();
  assert.equal(await first(), "PRJ-002");
  assert.deepEqual(
    await cards.evaluateAll((nodes) => nodes.slice(-2).map((x) => x.dataset.pmProject)),
    ["PRJ-003", "PRJ-006"],
  );
  await button("最晚在前").click();
  const input = p.locator("[data-pm-toolbar-actions] input").first();
  await input.fill("周报导出");
  await p.waitForFunction(() => document.querySelectorAll("[data-pm-project]").length === 2);
  const card = cards.first();
  await card.hover();
  const star = card.locator('button[aria-label^="收藏"]').first();
  const unstar = card.locator('button[aria-label^="取消收藏"]').first();
  if (await unstar.isVisible()) await unstar.click();
  await star.click({ timeout: 5000 });
  await unstar.waitFor();
  // The published shell has the full filters dialog but no favorites shortcut or return link.
  const released = process.env.WB_RELEASE_FORM === "1";
  if (!released) {
    await button("仅显示收藏").click();
    await p.waitForFunction(() => document.querySelectorAll("[data-pm-project]").length === 1);
    await button("仅显示收藏").click();
  }
  await card.hover();
  await unstar.click();
  await star.waitFor();
  await button("列表视图").click();
  const rows = p.locator("[data-pm-project-row]");
  await rows.first().waitFor();
  await shot("rows");
  await rows.first().locator("td:first-child button").first().click();
  await p.waitForURL(/projects\/PRJ-001\//);
  if (released) await p.goBack();
  else await p.getByRole("link", { name: "返回项目列表" }).first().click();
  await rows.first().waitFor();
  assert.equal(await input.inputValue(), "周报导出");
  await earliest.waitFor();
  assert.equal(await rows.count(), 2);
  await input.fill("");
  await button("已归档项目").click();
  await p.waitForURL(/archive=archived/);
  await button("已归档项目").click();
  await p.waitForURL((u) => !u.searchParams.has("archive"));
  await go(root + "/projects?view=list1", "[data-pm-project]");
  console.log("project controls ok");
}
async function verifyMenu({ p, button, see, menu, shot }) {
  const tab = (label) =>
    p.locator('nav[aria-label="任务视图"]:visible').getByRole("link", { name: label, exact: true });
  await button("固定 列表").click();
  await p.keyboard.press("Escape");
  const search = p.getByRole("searchbox", { name: "搜索任务" }).first();
  await search.fill("核实导出边界");
  await p.locator('[data-testid="task-TASK-001"]').waitFor({ state: "hidden" });
  await menu();
  await tab("看板").click();
  await see('[data-testid="view-kanban"]');
  await p.getByText("核实导出边界", { exact: true }).first().waitFor();
  await shot("filtered");
  await menu();
  await tab("日历").click();
  await see(".fc-daygrid-day");
  assert.equal(await search.inputValue(), "核实导出边界");
  await p.getByText("已过滤 3", { exact: true }).waitFor();
  await p.locator("[data-pm-pinned-view=list]:visible").first().click();
  await see('[data-testid="task-TASK-003"]');
  assert.equal(await search.inputValue(), "核实导出边界");
  await search.fill("");
  console.log("switch + pin + filter ok");
}
async function verifyEvidence({ p, button, shot, state }) {
  const mode = p.getByRole("combobox", { name: "讲解模式" }).first();
  const change = async (name) => {
    await mode.click();
    await p.getByRole("option", { name, exact: true }).click();
  };
  const before = new URL(p.url()).search;
  await change("专业");
  await button("核对并复制").click();
  const picker = p
    .locator("select")
    .filter({ has: p.locator('option[value="TASK-002"]') })
    .first();
  await picker.selectOption("TASK-002");
  const raw = await p.locator("[data-pm-raw]").innerText();
  const data = (
    await state.fixture.request("/api/v1/workspaces/" + state.workspace + "/core/workspace")
  ).body;
  const task = data.files.find((f) => f.id === "TASK-002");
  assert.equal(raw, [task.id, "weekly_check", task.revision].join(" · "));
  await button("复制编号、状态与修订").click();
  await p.getByText("已复制", { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), raw);
  await shot("inspect");
  await p.keyboard.press("Escape");
  await change("自动");
  assert.equal(new URL(p.url()).search, before);
  console.log("evidence ok");
}
async function verifyCalendar({ p, shot, see }) {
  const outside = p.locator("[data-schedule-group=outside]").first();
  const unscheduled = p.locator("[data-schedule-group=unscheduled]").first();
  assert.match(await unscheduled.innerText(), /3/);
  assert.match(await outside.innerText(), /1/);
  const weekends = p.locator(".fc-col-header-cell");
  assert.equal(await weekends.count(), 7);
  const last = await weekends.last().boundingBox();
  assert.ok(last.x + last.width <= p.viewportSize().width + 1);
  await unscheduled.click();
  assert.equal(await p.locator("[data-schedule-open]").count(), 3);
  await shot("unscheduled");
  await p.keyboard.press("Escape");
  await p.locator("[data-schedule-open]").first().waitFor({ state: "hidden" });
  await outside.click();
  await p.locator('[data-schedule-locate="TASK-004"]').click();
  await see('[data-calendar-event="TASK-004"]');
  const saturday = p.locator('[data-calendar-date="2024-03-02"]');
  await saturday.click();
  await p.waitForFunction(() => document.querySelector("input[type=date]")?.value === "2024-03-02");
  await shot("weekend");
  const search = p.getByRole("searchbox", { name: "搜索任务" }).first();
  await search.fill("周报");
  await p
    .getByText(/已过滤/)
    .first()
    .waitFor();
  await p.locator('[data-calendar-event="TASK-004"]').first().click();
  await p.waitForURL(/entities\/TASK-004|entity=TASK-004/);
  await see(".task-detail-surface");
  await p.goBack();
  await see('[data-calendar-event="TASK-004"]');
  assert.equal(await search.inputValue(), "周报");
  await shot("returned");
  await search.fill("");
  await unscheduled.click();
  await p.locator('[data-schedule-open="TASK-001"]').click();
  await see(".task-detail-surface");
  await p.goBack();
  await see('[data-calendar-event="TASK-004"]');
  console.log("calendar + dates + return ok");
}

async function pages(browser, state, roots, side, width, dark = false) {
  const before = side === "before",
    tag = dark ? "dark" : side;
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    timezoneId: "Asia/Shanghai",
    locale: dark ? "en-US" : "zh-CN",
    colorScheme: dark ? "dark" : "light",
    reducedMotion: "reduce",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  if (dark)
    await context.addInitScript(() =>
      localStorage.setItem(
        "pm.device-preferences.v1",
        JSON.stringify({ locale: "en", theme: "dark", font: "inter", accent: "indigo" }),
      ),
    );
  await context.addCookies([state.cookie]);
  const p = await context.newPage();
  p.setDefaultTimeout(25000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.name));
  const root = state.origin + "/pm/" + state.workspace;
  const base = root + "/projects/" + project;
  const url = (v) => base + "/issues?view=" + v;
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const see = async (s) => p.locator(s).first().waitFor();
  const go = async (target, s) => {
    await openReadPage(p, target);
    if (s) await see(s);
  };
  const shot = async (name) => {
    await p.mouse.move(0, 0);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(400);
    const file = name + "-" + width + "-" + tag;
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await p.screenshot({ path: path.join(output, file + ".png"), animations: "disabled" });
    const content = await p.locator("body").innerText();
    console.log(file, overflow, errors);
    if (process.env.PLAN_DEBUG) writeFileSync(path.join(output, file + ".txt"), content);
    report.push({ file, overflow });
    if (!before) assert.equal(overflow, 0);
  };
  const menu = async () => {
    const trigger =
      width === 390
        ? p.locator('button[class*="viewSwitcher"]:visible').first()
        : button("任务视图");
    await trigger.click();
  };
  const ctx = { p, menu, button, shot, go, see, root, base, url, state, width };
  const exercise = !before && !dark && !process.env.PLAN_SHOTS;
  try {
    await go(root + "/projects?view=list1", "[data-pm-project]");
    await p.waitForFunction(() => document.querySelectorAll("[data-pm-project]").length === 6);
    await p.waitForTimeout(650);
    await shot("projects");
    if (exercise && !process.env.PLAN_SKIP_PROJECTS) await verifyProjects(ctx);
    await go(url("list"), '[data-testid="task-TASK-001"]');
    if (!dark) {
      await menu();
      await shot("menu");
      if (exercise) await verifyMenu(ctx);
      else await p.keyboard.press("Escape");
    }
    await go(root + "/views?view=table", ".work-table");
    await shot("views");
    await go(root + "/views?savedView=weekly", ".work-table");
    await shot("saved");
    if (exercise) await verifyEvidence(ctx);
    await go(base + "?tab=tree", ".tree-row");
    await shot("tree");
    await go(base + (before ? "?tab=graph" : "?tab=dependencies"));
    await p.locator(".kg-sidebar").first().waitFor({ state: "attached" });
    await p.waitForTimeout(1200);
    await shot("graph");
    await go(root + "/issues?scope=mine&view=list", ".native-collection");
    await shot("mine");
    await go(url("calendar"), ".fc-daygrid-day");
    await shot("month");
    if (exercise) await verifyCalendar(ctx);
    await go(url("gantt"), "[data-gantt-task]");
    await shot("timeline");
    if (exercise) {
      await p.locator('[data-schedule-group="unscheduled"]').first().click();
      assert.equal(await p.locator("[data-schedule-open]").count(), 3);
      await p.keyboard.press("Escape");
      assert.deepEqual(errors, []);
    }
  } catch (e) {
    console.log(
      "Stopped at",
      new URL(p.url()).pathname,
      (await p.locator("body").innerText()).slice(-610),
      errors,
    );
    await p.screenshot({ path: path.join(output, "debug-" + width + ".png") });
    throw e;
  } finally {
    await context.close();
  }
}
async function checkEdges(browser, state, roots) {
  const { origin, workspace, fixture } = state;
  const root = origin + "/pm/" + workspace,
    base = root + "/projects/PRJ-001";
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
  });
  await context.addCookies([state.cookie]);
  const page = await context.newPage();
  page.setDefaultTimeout(14000);
  const navigate = async (url, selector) => {
    await openReadPage(page, url);
    await page.locator(selector).first().waitFor();
  };
  const capture = async (name) => {
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(output, name + ".png") });
    console.log(name);
  };
  const read = async () =>
    (await fixture.request("/api/v1/workspaces/" + workspace + "/core/workspace")).body;
  const original = await read();
  const digest = (data) => Object.fromEntries(data.files.map((file) => [file.id, file.revision]));
  try {
    await navigate(base + "?tab=tree&entity=TASK-002", ".task-detail-surface");
    assert.equal(new URL(page.url()).searchParams.get("entity"), "TASK-002");
    assert.equal(new URL(page.url()).searchParams.get("view"), "tree");
    await navigate(base + "?tab=dependencies&entity=TASK-002", ".task-detail-surface");
    assert.equal(new URL(page.url()).searchParams.get("view"), "graph");
    assert.equal(new URL(page.url()).searchParams.get("entity"), "TASK-002");
    console.log("legacy object checks");
    await navigate(
      root + "/views?view=table&entity=TASK-002&q=" + encodeURIComponent("上海"),
      ".task-detail-surface",
    );
    const detailUrl = page.url();
    await page.getByRole("combobox", { name: "讲解模式" }).first().click();
    await page.getByRole("option", { name: "专业", exact: true }).click();
    assert.equal(page.url(), detailUrl);
    const title = page.locator('.task-detail-surface [data-testid="field-title"]').first();
    assert.equal(await title.inputValue(), "按上海时区核对周报");
    await page.evaluate(() =>
      localStorage.setItem(
        "pm.device-preferences.v1",
        JSON.stringify({ locale: "en", theme: "light", accent: "indigo", font: "inter" }),
      ),
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("combobox", { name: "Explanation mode" }).first().waitFor();
    assert.equal(await title.inputValue(), "按上海时区核对周报");
    assert.equal(page.url(), detailUrl);
    await capture("language");
    await page.evaluate(() => localStorage.removeItem("pm.device-preferences.v1"));
    await navigate(
      base + "/issues?view=table&q=" + encodeURIComponent("核实导出边界"),
      '[data-testid="row-TASK-003"]',
    );
    await page.getByText("无前置任务", { exact: true }).first().waitFor();
    await capture("independent");
    const snapshot = await read();
    roots.intercept = (url, req, res) => {
      if (!url.pathname.endsWith("/core/workspace") || req.method !== "GET") return false;
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(
        JSON.stringify({
          ...snapshot,
          errors: [
            {
              code: "FILE_UNREADABLE",
              severity: "error",
              path: "work-items/TASK-099.md",
              message: "测试条目无法读取",
            },
          ],
        }),
      );
      return true;
    };
    await navigate(base + "/issues?view=calendar&q=", ".fc-daygrid-day");
    await page
      .getByText(/日程未读全/)
      .first()
      .waitFor();
    await capture("partial");
    delete roots.intercept;
    assert.deepEqual(digest(original), digest(await read()));
    const id = "PRJ-006";
    const life = async (action, label) => {
      await page.locator('[data-pm-project="' + id + '"]').hover();
      await page
        .locator('[data-pm-project="' + id + '"]')
        .getByTestId("project-menu-" + id)
        .click();
      await page.getByRole("menuitem", { name: label, exact: true }).click();
      await page.getByTestId("project-" + action + "-confirm").click();
      await page.getByTestId("project-" + action + "-confirm").waitFor({ state: "hidden" });
    };
    await navigate(root + "/projects?view=list1", "[data-pm-project]");
    await life("archive", "归档项目");
    await page.getByRole("button", { name: "已归档项目", exact: true }).click();
    await page.waitForFunction(
      () =>
        document.querySelectorAll("[data-pm-project]").length === 1 &&
        document.querySelector("[data-pm-project]").dataset.pmProject === "PRJ-006",
    );
    await capture("archive");
    await life("restore", "恢复已归档项目");
    assert.ok(!(await read()).files.find((file) => file.id === id).entity.archived);
    console.log("restored");
    writeFileSync(
      path.join(output, "edges.json"),
      JSON.stringify(
        {
          legacy: ["tree", "dependencies"],
          selected: "TASK-002",
          languageSwitch: true,
          modeSwitch: true,
          queryPreserved: true,
          noDependency: true,
          partialRead: true,
          viewingKeptRevisions: true,
          archivedAndRestored: id,
        },
        null,
        2,
      ),
    );
  } catch (e) {
    console.log(
      "edge",
      new URL(page.url()).pathname,
      (await page.locator("body").innerText()).slice(-304),
    );
    await capture("error");
    throw e;
  } finally {
    delete roots.intercept;
    await context.close();
  }
}

export async function checkPlanning(browser, state, roots) {
  const read = await populate(state, !!process.env.WB_WEEKLY);
  if (process.env.PLAN_EDGES) {
    roots.pm = path.resolve(process.env.WB_CURRENT);
    return checkEdges(browser, state, roots);
  }
  const digest = async () =>
    Object.fromEntries((await read()).files.map((v) => [v.id, v.revision]));
  const original = await digest();
  for (const [side, dir] of [
    ["before", process.env.WB_ORIGINAL],
    ["after", process.env.WB_CURRENT],
  ]) {
    if (!dir) continue;
    roots.pm = path.resolve(dir);
    const defaultWidths = process.env.WB_QUICK ? [390] : [390, 1440];
    const widths = process.env.PLAN_DESKTOP ? [1440] : defaultWidths;
    for (const w of widths) await pages(browser, state, roots, side, w, !!process.env.PLAN_DARK);
  }
  assert.deepEqual(await digest(), original);
  writeFileSync(
    path.join(output, "planning.json"),
    JSON.stringify({ workspace: state.workspace, sameRevisions: true, report }, null, 2),
  );
}
// Start from the task the user explicitly created in the A16 scenario.
// Add only sibling tasks, never replace the original Markdown or its revision.
export async function prepareDelivery(browser, state, roots) {
  const read = await populate(state, true);
  roots.pm = path.resolve(process.env.WB_CURRENT);
  const snapshot = async () =>
    Object.fromEntries((await read()).files.map((f) => [f.id, f.revision]));
  const before = await snapshot();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
  });
  try {
    await context.addCookies([state.cookie]);
    const p = await context.newPage();
    const home = state.origin + "/pm/" + state.workspace;
    const base = home + "/projects/" + project;
    p.setDefaultTimeout(45000);
    await openReadPage(p, home + "/projects?view=list1");
    const toolbar = p.locator("[data-pm-toolbar-actions]");
    await toolbar.getByRole("button", { name: "按截止日期", exact: true }).click();
    await p.waitForFunction(
      () => document.querySelector("[data-pm-project]")?.dataset.pmProject === "PRJ-001",
    );
    await p.locator('[data-pm-project="PRJ-001"] h2 button').first().click();
    await p.waitForURL((u) => u.pathname.startsWith(new URL(base).pathname + "/"));
    await p.getByRole("button", { name: "任务视图", exact: true }).first().click();
    await p
      .locator('nav[aria-label="任务视图"]:visible')
      .getByRole("link", { name: "日历", exact: true })
      .click();
    await p.locator('[data-schedule-group="unscheduled"]').click();
    await p.locator('[data-schedule-open="TASK-001"]').waitFor();
    await p.screenshot({ path: path.join(output, "source-planning.png") });
    await p.locator('[data-schedule-open="TASK-001"]').click();
    await p.locator(".task-detail-surface").waitFor();
    assert.ok(p.url().includes("TASK-001"));
    assert.equal(
      await p.locator(".task-detail-surface [data-testid=field-title]").first().inputValue(),
      reportTitle,
    );
    assert.deepEqual(await snapshot(), before);
    console.log("weekly planning to original task, unchanged");
    writeFileSync(
      path.join(output, "origin.json"),
      JSON.stringify(
        {
          workspace: state.workspace,
          project,
          task: "TASK-001",
          revision: before["TASK-001"],
          unchanged: true,
        },
        null,
        2,
      ),
    );
  } finally {
    await context.close();
  }
}
if (import.meta.filename === path.resolve(process.argv[1])) {
  const roots = { pm: "", paseo: "" };
  await withDatabase(pm, (create) =>
    withWorkspace(create, pm, roots, { projects: 6, tasksPerProject: 0 }, async (state) => {
      const browser = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
      const board = await weeklyBoard(state, roots);
      try {
        await checkPlanning(browser, state, roots);
      } finally {
        board.close();
        await browser.close();
      }
    }),
  );
}
