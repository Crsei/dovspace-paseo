#!/usr/bin/env node
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { datasets, withDatabase, withWorkspace } from "./projects-fixture.mjs";

const repo = path.resolve(process.env.PM_REPO ?? "../project-management-agent-v4");
const roots = {
  pm: path.join(repo, "apps/web/dist"),
  paseo: path.resolve(process.env.PASEO_REPO ?? ".", "packages/app/dist"),
};
const out = path.resolve(process.env.PROJECTS_OUT ?? "artifacts/projects");
const sizes = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
const title = "周报导出支持跨月日期范围";

async function addExample(f) {
  const workspace = "/api/v1/workspaces/" + f.workspaceId;
  const projects = await f.request(workspace + "/entities?kind=project&limit=100");
  assert.equal(projects.status, 200);
  for (const [index, status] of ["on_track", "at_risk", "off_track", "on_track"].entries()) {
    const project = projects.body.items.find((item) => item.id === "PRJ-00" + (index + 1));
    await f.command(
      "SetProjectHealth",
      { status, rationale: "试用组反馈", risks: [] },
      {
        extra: {
          targetId: project.id,
          projectId: project.id,
          expectedVersions: { [project.id]: project.version },
        },
      },
    );
  }
  const project = (await f.request(workspace + "/core/files/PRJ-001")).body;
  const task = (await f.request(workspace + "/core/files/TASK-001")).body;
  const commandId = randomUUID();
  const response = await f.request(workspace + "/projects/PRJ-001/product-changes", {
    method: "POST",
    body: {
      commandId,
      action: "propose",
      draft: {
        title,
        kind: "proposal",
        fromChangeId: null,
        request:
          "选择 2 月 26 日至 3 月 3 日，导出一份完整周报。预览和下载都要包括 3 月 1 日当天的任务。",
        reason:
          "每周一，团队会把上一周的交付记录发给客户。遇到月末，负责人要拆成两次导出，再把两张表拼起来。上次手工合并时，漏掉了 3 月 1 日凌晨完成的两项修复。\n\n上海与温哥华的同事查看同一项任务时，手机上的本地日期可能不同。大家需要一个共同的统计口径，才能核对周报里每一行的去向。",
        sourceId: project.id,
        sourceRevision: project.revision,
        editSource: true,
        before: project.entity.body,
        after: project.entity.body + "\n\n" + title,
        choice: 0,
        plans: [
          {
            name: "按工作区时区统计",
            summary:
              "保留上一个自然周作为默认范围。允许跨月选择起止日期，并在预览和文件中同时写明时区。按起始日零点到结束日次日零点筛选，保留首尾两天。",
            acceptance:
              "核对 2 月 29 日、3 月 1 日和 3 月 3 日最后一分钟的记录。两地成员下载的任务编号和预览数量应一致，3 月 4 日的记录应当排除。",
            risks: "夏令时切换当天可能只有 23 小时。",
            preview: "",
          },
        ],
        impacts: [
          {
            taskId: task.id,
            title: task.entity.title,
            revision: task.revision,
            status: task.entity.status,
            phase: "running",
            confidence: "direct",
            path: [project.id, task.id],
            reason: "导出与预览共用范围",
            action: "update",
            instruction: "统一日期筛选。",
          },
        ],
        displays: [],
        gaps: ["周末默认包含在周报里吗？", "工作区切换时区后，历史周报是否沿用原时区？"],
      },
    },
  });
  assert.equal(response.status, 200, JSON.stringify(response.body.error));
  return commandId;
}

async function checkList(page) {
  const project = page.locator('[data-pm-project-row="PRJ-001"]');
  const toggle = project.getByRole("button", { name: /更多字段/ });
  const fields = project.locator("[data-pm-project-column=milestone]");
  for (const width of [320, 767, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await fields.waitFor({ state: width < 768 ? "hidden" : "visible" });
    assert.equal(await toggle.count(), width < 768 ? 1 : 0);
    assert.ok(await project.evaluate((element) => element.scrollWidth <= element.clientWidth + 1));
  }
  await page.setViewportSize(sizes.desktop);
  const input = page.locator("[data-pm-toolbar-actions] input");
  await page.keyboard.press("/");
  assert.ok(await input.evaluate((element) => element === document.activeElement));
  await input.fill("PRJ-01");
  const target = page.locator('[data-pm-project-row="PRJ-012"]');
  await target.locator("td:first-child button").press("Enter");
  await page.locator('[data-pm-project-workspace="PRJ-012"] h1[title="PRJ-012"]').waitFor();
  await page.goBack();
  await target.waitFor();
  assert.equal(await input.inputValue(), "PRJ-01");
  assert.equal(await target.getAttribute("data-selected"), "true");
  assert.equal(new URL(page.url()).searchParams.get("view"), "table");
  await input.fill("");
  await project.waitFor();
}

async function capture(browser, session, version, change) {
  const { cookie, origin, workspace } = session;
  const context = await browser.newContext({
    locale: "zh-CN",
    timezoneId: "UTC",
    viewport: sizes.desktop,
  });
  await context.addCookies([cookie]);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() < 400) return;
    const route = new URL(r.url()).pathname.replace(workspace, "<workspace>");
    if (route === "/pm-api/agent/api/collaboration/task-sessions/events" && r.status() === 404) {
      console.log("Agent session service absent. Checking offline reading.");
      return;
    }
    errors.push(r.status() + " " + route);
  });
  try {
    const base = origin + "/pm/" + workspace + "/projects";
    for (const screen of ["projects", "story"]) {
      const list = screen === "projects";
      await page.goto(list ? base + "?view=table" : base + "/PRJ-001/story?change=" + change, {
        waitUntil: "domcontentloaded",
      });
      if (list) {
        await page.locator('[data-pm-project-row="PRJ-001"] [data-band=on-track]').waitFor();
        await page.locator("[data-pm-progress=loading]").first().waitFor({ state: "hidden" });
      } else {
        await page.locator("article h2").filter({ hasText: title }).waitFor();
        await page.locator("article").getByText("尚待确认", { exact: true }).waitFor();
      }
      for (const [name, size] of Object.entries(sizes)) {
        await page.setViewportSize(size);
        await page.evaluate(() => document.fonts.ready.then(() => true));
        await page.mouse.move(0, 0);
        await page.screenshot({
          path: path.join(out, `${screen}-${name}-${version}.png`),
          animations: "disabled",
        });
        const geometry = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          rows: [...document.querySelectorAll("[data-pm-project-row]")].filter(
            (r) => r.getBoundingClientRect().bottom <= innerHeight,
          ).length,
        }));
        console.log(version, screen, name, geometry);
        assert.equal(geometry.overflow, 0);
        if (version === "after" && list && name === "phone") {
          assert.ok(geometry.rows >= 5);
          const project = page.locator('[data-pm-project-row="PRJ-001"]');
          const toggle = project.getByRole("button", { name: /更多字段/ });
          const fields = project.locator("[data-pm-project-column=milestone]");
          assert.ok(!(await fields.isVisible()));
          await toggle.click();
          await fields.waitFor();
          assert.equal(await toggle.getAttribute("aria-expanded"), "true");
          await page.screenshot({
            path: path.join(out, "projects-phone-expanded.png"),
            animations: "disabled",
          });
          await toggle.press("Enter");
          await fields.waitFor({ state: "hidden" });
          assert.equal(new URL(page.url()).searchParams.get("view"), "table");
        }
      }
      if (version === "after" && list) await checkList(page);
      if (version === "after" && !list) {
        const article = page.locator('article[aria-label="阅读产品故事"]');
        await article.getByText("尚待确认", { exact: true }).scrollIntoViewIfNeeded();
        assert.ok(
          await article.evaluate((el) => el.scrollTop > 0 && el.scrollWidth <= el.clientWidth + 1),
        );
        await page.screenshot({
          path: path.join(out, "story-phone-end.png"),
          animations: "disabled",
        });
        await article.getByRole("button", { name: "产品地图" }).click();
        await page.getByRole("dialog").waitFor();
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor({ state: "hidden" });
        assert.ok(await article.evaluate((el) => el.scrollTop > 0));
      }
      await page.setViewportSize(sizes.desktop);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  await withDatabase(repo, (create) =>
    withWorkspace(create, repo, roots, datasets.small, async (session) => {
      const change = await addExample(session.fixture);
      const after = roots.pm;
      if (process.env.PROJECTS_BEFORE) {
        roots.pm = path.resolve(process.env.PROJECTS_BEFORE);
        await capture(browser, session, "before", change);
      }
      roots.pm = after;
      await capture(browser, session, "after", change);
    }),
  );
} finally {
  await browser.close();
}
