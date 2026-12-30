// Exercise each PM Web build against the same disposable API and Markdown workspace.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { checkCollaboration } from "./project-desk-collaboration.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const { PM_FLOW_WEB: web, PROJECTS_EMBED_WEB: paired, PM_FLOW_EVIDENCE: out } = process.env;
assert(web && out, "Set PM_FLOW_WEB and PM_FLOW_EVIDENCE to the build and evidence directories");
mkdirSync(out, { recursive: true });
const checks = [];

const tasks = [
  ["核对跨月周报的起止日期", "in_progress", 0],
  ["补齐周末的协作记录", "in_progress", 1],
  ["调整手机端的列宽与换行", "todo", 2],
  ["整理导出字段对照表", "todo", 4],
  ["检查跨时区导出的日期边界", "todo", 6],
  ["收集试用反馈", "todo"],
  ["确定文件命名规则", "done"],
  ["准备跨月样本", "done"],
  ["合并重复的项目记录", "done"],
];
const other = "同步交付日历";

async function seed({ fixture, workspace }) {
  const root = path.join(fixture.coreRoot, workspace);
  mkdirSync(path.join(root, "docs"), { recursive: true });
  const now = Date.now();
  function record(dir, id, title, fields, offset, project = "PRJ-001") {
    // Match the browser's Asia/Shanghai calendar when the host is on UTC.
    const date =
      offset == null
        ? ""
        : "\ndue: " + new Date(now + (offset * 24 + 8) * 3600000).toISOString().slice(0, 10);
    writeFileSync(
      path.join(root, dir, id + ".md"),
      `---\nschema: pm/v1\nid: ${id}\nproject: ${project}\n${fields}${date}\n---\n# ${title}\n`,
    );
  }
  const taskFields = "entity: work_item\nkind: task\nstatus: ";
  tasks.forEach(([title, status, offset], i) => {
    record(
      "work-items",
      "TASK-" + String(i + 1).padStart(3, "0"),
      title,
      taskFields + status + "\npriority: " + ["high", "medium", "low"][i % 3],
      offset,
    );
  });
  record("work-items", "TASK-010", other, taskFields + "todo", 1, "PRJ-002");
  record("milestones", "MS-001", "产品组试用", "entity: milestone\nstatus: planned", 2);
  record("milestones", "MS-002", "发布首版周报", "entity: milestone\nstatus: planned", 6);
  record("docs", "DOC-001", "导出字段说明", "entity: document");
  const { status, body } = await fixture.request(`/api/v1/workspaces/${workspace}/core/workspace`);
  assert.equal(status, 200);
  assert.deepEqual(body.errors, []);
  assert(!body.files.some((f) => f.error || f.stale));
  const project = body.files.map((f) => f.entity).filter((e) => e.project === "PRJ-001");
  assert.equal(project.filter((e) => e.entity === "milestone").length, 2);
  for (const [title, state] of tasks)
    assert.equal(project.find((e) => e.title === title)?.status, state);
  for (const [targetId, progress] of [
    ["TASK-002", "working\n已核对周末记录\n整理日期边界"],
    ["TASK-003", "checking\n已调整窄屏布局\n复核小屏操作"],
  ]) {
    await fixture.command(
      "CreateTaskComment",
      { content: "```pm-progress " + progress + "\n```" },
      { extra: { projectId: "PRJ-001", targetId } },
    );
  }
  return body.files;
}

async function drag(page, handle, dx, dy) {
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  assert(box);
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

async function exercise(browser, { origin, cookie, workspace }, label, width) {
  const phone = width === 390;
  const tag = label + "-" + width;
  const context = await browser.newContext({
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
    colorScheme: "light",
    hasTouch: phone,
    viewport: { width, height: phone ? 844 : 960 },
  });
  try {
    await context.addCookies([cookie]);
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const newsEndpoint = "https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=10";
    const calls = [];
    const isFrontPage = (url) => url.href === newsEndpoint;
    let newsRequests = 0;
    page.on("request", (request) => {
      if (request.url() === newsEndpoint) newsRequests++;
    });
    const serveFixture = async (handler) => {
      const request = handler.request();
      calls.push(await request.allHeaders());
      if (calls.length === 1) return handler.abort();
      return handler.fulfill({
        headers: { "Access-Control-Allow-Origin": "*" },
        json: {
          hits: [
            { title: "Example headline", objectID: "123", created_at: "2026-12-22T09:00:00Z" },
          ],
        },
      });
    };
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    diagnose(page, tag);
    const base = "/pm/" + workspace + "/projects/";
    const route = base + "PRJ-001?desk=focus";
    const desk = page.locator("[data-pm-page=project-desk]");
    const card = (kind) => desk.locator(`[data-widget="${kind}"]`);
    const button = (name) => desk.getByRole("button", { name, exact: true });
    const shot = (name) =>
      page.screenshot({ path: path.join(out, tag + "-" + name + ".png"), animations: "disabled" });
    const layout = () =>
      desk
        .locator("[data-widget]")
        .evaluateAll((nodes) =>
          Object.fromEntries(
            nodes.map(({ dataset: d }) => [d.widget, [d.x, d.y, d.w, d.h].map(Number)]),
          ),
        );
    async function checkWidth(surface) {
      const overflow = await surface.evaluate((root) => {
        const screen = document.documentElement;
        return Math.max(
          screen.scrollWidth - screen.clientWidth,
          root.scrollWidth - root.clientWidth,
          ...Array.from(root.querySelectorAll("[data-widget]"), (node) => {
            const box = node.getBoundingClientRect();
            return Math.max(-box.left, box.right - screen.clientWidth);
          }),
        );
      });
      assert(overflow <= 1, tag + ": horizontal overflow " + overflow);
    }
    const tasksCard = card("tasks");
    const move = tasksCard.locator("[data-move]");
    const resize = tasksCard.locator("[data-resize]");
    const docs = card("documents");
    const firstTask = tasksCard.getByText(tasks[0][0]).first();

    if (phone) {
      await page.goto(origin + route);
    } else {
      await page.goto(origin + base + "PRJ-001/overview");
      const header = page.locator("[data-pm-project-workspace] > header");
      await header.getByRole("link", { name: "项目桌面", exact: true }).click();
      await page.waitForURL(origin + route);
      assert.equal(await header.locator('a[href$="/workbench"]').count(), 1);
    }
    await firstTask.waitFor();
    const initial = await layout();
    assert.deepEqual(Object.keys(initial).sort(), [
      "clock",
      "metrics",
      "milestones",
      "news",
      "progress",
      "tasks",
      "timer",
      "week",
    ]);
    assert.deepEqual(initial.tasks, [0, 2, 8, 6]);
    assert.deepEqual(initial.clock, [8, 0, 4, 3]);
    assert(!(await tasksCard.innerText()).includes(other));
    assert.deepEqual(await card("metrics").locator("strong").allTextContents(), [
      "9",
      "3",
      "0",
      "0",
    ]);
    await card("progress").getByText("33%", { exact: true }).waitFor();
    assert(
      await card("metrics").evaluate((node) => {
        const settingsBox = node.querySelector("[data-configure]").getBoundingClientRect();
        return [...node.querySelectorAll("strong")].every((item) => {
          const box = item.getBoundingClientRect();
          return box.right <= settingsBox.left || box.top >= settingsBox.bottom;
        });
      }),
      "Metric counts must not be covered by the settings button",
    );
    await checkWidth(desk);
    await shot("default");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.locator("html.dark").waitFor({ state: "attached" });
    await checkWidth(desk);
    await shot("dark");
    await page.emulateMedia({ colorScheme: "light" });
    await page.locator("html.dark").waitFor({ state: "detached" });
    const news = card("news");
    assert.equal(newsRequests, 0);
    assert.equal(await news.locator("a[data-story]").count(), 3);
    // Playwright interception disables the HTTP cache for the whole page.
    await page.route(isFrontPage, serveFixture);
    await news.getByRole("radio", { name: "Hacker News" }).click();
    await news.getByRole("button", { name: "重试" }).click();
    const headline = news.getByText("Example headline");
    await headline.waitFor();
    assert.equal(
      await news.locator("a[data-story=hn]").getAttribute("href"),
      "https://news.ycombinator.com/item?id=123",
    );
    assert.equal(calls.length, 2);
    assert(calls.every((headers) => !headers.cookie && !headers.authorization && !headers.referer));
    await page.unroute(isFrontPage, serveFixture);
    // Only opt in to the public feed in a disposable local workspace.
    let publicStories;
    if (process.env.PM_DESK_PUBLIC_NEWS === "yes" && tag === "pm-1440") {
      const observed = page.waitForResponse((response) => response.url() === newsEndpoint);
      await news.getByRole("button", { name: "刷新快讯" }).click();
      const response = await observed;
      assert.equal(response.status(), 200);
      const headers = await response.request().allHeaders();
      assert(!headers.cookie && !headers.authorization && !headers.referer);
      await headline.waitFor({ state: "detached" });
      publicStories = await news
        .locator('a[data-story=hn][href^="https://news.ycombinator.com/item?id="]')
        .count();
      assert(publicStories > 0);
      console.log("Read public news", publicStories);
    }
    await news.getByRole("radio", { name: "精选" }).click();
    const timer = card("timer");
    await timer.getByRole("button", { name: "开始" }).click();
    await timer.getByText(/^24:5\d$/).waitFor();
    await timer.getByRole("button", { name: "暂停" }).click();
    await timer.getByRole("button", { name: "继续" }).waitFor();
    await page.reload();
    await timer.getByRole("button", { name: "继续" }).click();
    await timer.getByRole("button", { name: "重置计时" }).click();
    await timer.getByText("25:00").waitFor();
    await card("clock").locator("[data-configure]").click();
    const controls = page.getByRole("dialog", { name: "组件设置" });
    await controls.locator("[data-option=zone]").selectOption("UTC");
    await controls.locator("[data-option=seconds]").selectOption("on");
    await controls.getByRole("button", { name: "添加为副本" }).click();
    await desk.locator('[data-instance="clock-2"] time[data-time-zone=UTC] small').waitFor();
    assert.equal(await desk.locator("[data-instance=clock] time small").count(), 0);
    await button("取消").click();
    assert.deepEqual(await layout(), initial);
    const day = card("week").locator("button[data-due]").first();
    await day.click();
    await card("week").getByText(tasks[0][0]).waitFor();
    await day.click();
    await desk.getByRole("link", { name: "排期", exact: true }).click();
    await docs.getByText("导出字段说明").waitFor();
    assert.equal(await card("tasks").count(), 0);
    await shot("schedule");
    await desk.getByRole("link", { name: "聚焦", exact: true }).click();
    await firstTask.waitFor();
    assert.deepEqual(await layout(), initial);

    await button("编辑布局").click();
    await tasksCard.getByRole("button", { name: /位置和尺寸/ }).click();
    await page.getByRole("button", { name: "增高", exact: true }).click();
    await page.keyboard.press("Escape");
    assert.equal((await layout()).tasks[3], initial.tasks[3] + 1);
    await button("撤销").click();
    assert.deepEqual(await layout(), initial);
    await move.press(phone ? "ArrowUp" : "ArrowRight");
    if (phone) {
      // The clock can move down beside tasks in the saved wide grid while
      // the task tile keeps its own coordinates. Verify visible reading order.
      assert.deepEqual(Object.keys(initial).slice(0, 3), ["metrics", "clock", "tasks"]);
      assert.deepEqual(Object.keys(await layout()).slice(0, 3), ["metrics", "tasks", "clock"]);
      const clock = await card("clock").boundingBox();
      const taskBox = await tasksCard.boundingBox();
      assert(taskBox.y + taskBox.height <= clock.y);
    } else {
      assert((await layout()).tasks[0] > initial.tasks[0]);
    }
    await resize.press("ArrowDown");
    assert.equal((await layout()).tasks[3], initial.tasks[3] + 1);
    await checkWidth(desk);
    await button("取消").click();
    assert.deepEqual(await layout(), initial);

    await button("添加组件").click();
    const library = page.getByRole("dialog", { name: "组件库" });
    await library.waitFor();
    await checkWidth(library);
    assert.equal(await library.locator("[data-add]").count(), 20);
    assert.equal(
      await library
        .locator("[data-add]")
        .evaluateAll((cards) => cards.every((item) => item.scrollHeight <= item.clientHeight + 1)),
      true,
      "Widget names and actions must fit inside each preview card",
    );
    await shot("library");
    await library.locator("input").first().fill("文档");
    await library.locator("[data-add=documents]").click();
    await library.waitFor({ state: "hidden" });
    await docs.locator("[data-remove]").click();
    await docs.waitFor({ state: "hidden" });
    await button("撤销").click();
    await docs.waitFor();
    await shot("documents");
    if (!phone) {
      await drag(page, move, 108, 0);
      assert((await layout()).tasks[0] > 0, "Drag should move the tasks card");
      await drag(page, resize, -108, -70);
      const [, , w, h] = (await layout()).tasks;
      assert(w < initial.tasks[2] && h < initial.tasks[3], "Resize should change both dimensions");
    }
    const edited = await layout();
    await checkWidth(desk);
    await shot("editing");
    if (!phone) {
      await button("自动整理").click();
      assert.notDeepEqual(await layout(), edited);
      await button("撤销").click();
      assert.deepEqual(await layout(), edited);
      // Fail only the first desk write and retry in place with the same draft.
      await page.evaluate(() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (key.startsWith("pm.project-desk.v2:")) {
            Storage.prototype.setItem = write;
            throw new DOMException("Storage is full", "QuotaExceededError");
          }
          return write.call(this, key, value);
        };
      });
      await button("保存布局").click();
      await page.getByRole("alert").filter({ hasText: "无法保存布局" }).waitFor();
      assert.deepEqual(await layout(), edited);
      await shot("retry");
    }
    await button("保存布局").click();
    await button("编辑布局").waitFor();
    await page.reload();
    await firstTask.waitFor();
    await docs.waitFor();
    assert.deepEqual(await layout(), edited);
    if (!phone) {
      await page.setViewportSize({ width: 375, height: 810 });
      await desk.locator("[data-narrow]").waitFor();
      await checkWidth(desk);
      await page.setViewportSize({ width: 1440, height: 960 });
      await desk.locator("[data-narrow]").waitFor({ state: "detached" });
      assert.deepEqual(await layout(), edited);
    }
    await checkWidth(desk);
    await shot("saved");
    await button("编辑布局").click();
    await button("恢复默认").click();
    assert.deepEqual(await layout(), initial);
    await button("取消").click();
    assert.deepEqual(await layout(), edited);

    await firstTask.click();
    await page.waitForURL((url) => url.pathname === base + "PRJ-001/entities/TASK-001");
    assert.equal(new URL(page.url()).searchParams.get("returnTo"), route);
    await page.goBack();
    await firstTask.waitFor();
    await docs.waitFor();
    assert.deepEqual(await layout(), edited);
    await page.goto(origin + base + "PRJ-002?desk=focus");
    await tasksCard.getByText(other).first().waitFor();
    assert.deepEqual(await layout(), initial);
    assert.deepEqual(errors, []);
    checks.push({
      tag,
      initial,
      edited,
      clockCopy: true,
      timerRestored: true,
      newsRetried: true,
      publicStories,
    });
    console.log("Passed", tag);
  } catch (error) {
    await context
      .pages()[0]
      ?.screenshot({ path: path.join(out, tag + "-failure.png") })
      .catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

async function exerciseHost(browser, { origin, workspace, cookie }, width) {
  const phone = width === 390;
  const context = await browser.newContext({
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
    hasTouch: phone,
    viewport: { width, height: phone ? 844 : 960 },
  });
  try {
    await context.addCookies([cookie]);
    await context.addInitScript(() => {
      if (window !== window.top) return;
      localStorage.setItem("@paseo:e2e", "1");
      localStorage.setItem(
        "@paseo:onboarding",
        JSON.stringify({ completedAt: new Date(0).toISOString() }),
      );
    });
    await context.routeWebSocket(/:676[78]/, (ws) => ws.close());
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const target = "/pm/" + workspace + "/projects/PRJ-001?desk=focus";
    await page.goto(origin + "/project-management?pmPath=" + encodeURIComponent(target), {
      waitUntil: "domcontentloaded",
    });
    const frame = page.frameLocator('iframe[data-pm-theme="paseo"]').first();
    const desk = frame.locator("[data-pm-page=project-desk]");
    const tasksCard = desk.locator("[data-widget=tasks]");
    await tasksCard.getByText(tasks[0][0]).waitFor();
    const tag = "host-" + width;
    await page.screenshot({ path: path.join(out, tag + ".png"), animations: "disabled" });
    await desk.getByRole("button", { name: "编辑布局" }).click();
    const handle = tasksCard.locator("[data-resize]");
    if (phone) {
      // A fully visible grip can be less than one row above the screen edge.
      // Leave space for the drag, outside the edge auto-scroll region.
      await handle.evaluate((grip) =>
        grip.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      const rect = await handle.boundingBox();
      assert(rect);
      const x = rect.x + rect.width / 2,
        y = rect.y + rect.height / 2;
      assert(y + 61 < page.viewportSize().height - 48);
      const session = await context.newCDPSession(page);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y + 61 }],
      });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await session.detach();
    } else {
      await drag(page, handle, -90, 62);
    }
    await desk.locator('[data-widget=tasks][data-h="7"]').waitFor({ timeout: 5000 });
    await page.screenshot({ path: path.join(out, tag + "-resized.png"), animations: "disabled" });
    await desk.getByRole("button", { name: "保存布局" }).click();
    await desk.getByRole("button", { name: "编辑布局" }).waitFor();
    await page.reload();
    await desk.locator('[data-widget=tasks][data-h="7"]').waitFor();
    checks.push({ tag, resize: phone ? "touch" : "mouse", restoredHeight: 7 });
    console.log("Passed", tag);
  } finally {
    await context.close();
  }
}

function diagnose(page, tag) {
  page.on("requestfailed", (request) => {
    const { pathname } = new URL(request.url());
    const cause = request.failure()?.errorText;
    if (
      cause !== "net::ERR_ABORTED" &&
      (pathname.startsWith("/pm/") || pathname.startsWith("/pm-api/api/v1/"))
    )
      console.error(tag, cause, pathname);
  });
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /Error:|Minified React error|dynamic import/i.test(message.text())
    )
      console.error(tag, message.text().slice(0, 320));
  });
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (response.status() >= 400 && pathname.startsWith("/pm-api/api/v1/"))
      console.error(tag, response.status(), pathname);
  });
}

const browser = await chromium.launch({ channel: "chrome" });
try {
  await withDatabase(repo, async (create) => {
    // Give each bundle its own server, account and content. Outstanding requests
    // from the previous page must never resolve against a different web root.
    for (const [label, dir] of [
      ["paired", paired],
      ["pm", web],
    ]) {
      if (!dir) continue;
      const roots = { pm: path.resolve(dir) };
      if (label === "paired" && process.env.WB_PASEO)
        roots.paseo = path.resolve(process.env.WB_PASEO);
      await withWorkspace(
        create,
        repo,
        roots,
        { projects: 2, tasksPerProject: 0 },
        async (state) => {
          const files = await seed(state);
          for (const width of [1440, 390]) {
            await checkCollaboration(browser, state, files, {
              label,
              width,
              out,
              checks,
              diagnose,
            });
            if (!process.env.DESK_COLLAB_ONLY) await exercise(browser, state, label, width);
          }
          if (roots.paseo)
            for (const width of [390, 1440]) await exerciseHost(browser, state, width);
        },
      );
    }
  });
  writeFileSync(path.join(out, "checks.json"), JSON.stringify(checks, null, 2) + "\n");
} finally {
  await browser.close();
}
