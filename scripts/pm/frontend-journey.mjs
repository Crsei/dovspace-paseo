// Uses the same disposable PM workspace and simulated Agent as verify-frontend.
import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { criteria, publish, taskId, projectId } from "./weekly-fixture.mjs";

async function seed(page, f, agent, session, detail) {
  if (agent.releases) return agent.releases;
  const file = path.join(f.fixture.coreRoot, f.workspace, "work-items/TASK-001.md");
  const raw = readFileSync(file, "utf8").replace(
    "status: done",
    'status: done\nlabels: ["日期选择","跨月导出","非常长的中文标签以及英文名称 WeeklyReportInclusiveEndDate","CI"]',
  );
  writeFileSync(
    file,
    raw + "\n## 验收标准\n\n" + criteria.map((t) => "- [ ] " + t).join("\n") + "\n",
  );
  const base = "/api/v1/workspaces/" + f.workspace;
  const revision = (await f.fixture.request(base + "/entities/" + taskId)).body.data.sourceRevision;
  assert.ok(revision);
  agent.signals.push({
    projectId,
    taskId,
    revision,
    title: "周报导出",
    assignee: null,
    attention: "failure",
    ci: "failed",
    prCount: 2,
    requiredCount: 1,
    mergedCount: 0,
    eventCount: 1,
    executionId: null,
    updatedAt: new Date().toISOString(),
  });
  const releases = [];
  for (const fixed of [false, true]) {
    const label = fixed ? "已含截止日" : "漏掉截止日";
    await page.setContent(
      '<body style="padding:10px;color:navy;font:18px sans-serif">周报导出 · ' + label + "</body>",
    );
    const picture = await page.screenshot({ clip: { x: 0, y: 0, width: 320, height: 60 } });
    const attachments = [
      {
        name: "report.md",
        type: "text/markdown",
        content: "# " + label + "\n\n![external](https://example.invalid/private.png)",
      },
      { name: "report.png", type: "image/png", content: picture },
      {
        name: "report.diff",
        type: "text/plain",
        content: fixed ? "- day < end\n+ day <= end" : "- no range\n+ day < end",
      },
    ];
    releases.push(
      await publish(f.fixture, page.context().browser(), revision, fixed, { attachments }),
    );
  }
  assert.ok(!releases[0].passed && releases[1].passed && releases[0].post !== releases[1].post);
  detail.runs.forEach((run, i) => {
    run.taskRevision = revision;
    run.publications = [{ commentId: releases[i].post, version: 1 }];
  });
  agent.releases = releases;
  return releases;
}

async function readFiles(page, id, second, screenshot, width) {
  const button = page.locator("[data-result-files]").first();
  await button.click();
  const panel = page.locator('[data-publication="' + id + '"][data-version="1"]');
  await panel.waitFor();
  const select = (name) => panel.getByRole("button", { name, exact: true }).click();
  await select("report.md");
  await panel.getByRole("heading", { name: second ? "已含截止日" : "漏掉截止日" }).waitFor();
  await select("report.png");
  await panel.locator('img[alt="report.png"]').waitFor();
  await page.waitForFunction(
    () => document.querySelector("[data-version-file] img")?.naturalWidth > 0,
  );
  if (screenshot) await screenshot(page, "file-picture-" + width);
  await select("report.diff");
  const added = panel.locator('[data-change="added"]');
  await added.waitFor();
  assert.equal((await added.textContent()).trim(), second ? "+ day <= end" : "+ day < end");
  if (screenshot) {
    await screenshot(page, "file-patch-" + width);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await panel.getByText(/离线中/).waitFor();
    assert.equal(await added.count(), 0);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await added.waitFor();
  }
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  await page.waitForFunction((el) => el === document.activeElement, await button.elementHandle(), {
    timeout: 3000,
  });
}

async function answerQuestions(page, agent) {
  const form = page.locator(".tsd-request").first();
  await form.waitFor();
  const before = agent.posts.length;
  for (let i = 0; i < 3; i++) {
    await form.locator("input").first().check();
    if (i < 2) await form.getByText("下一题", { exact: true }).click();
  }
  await form.getByText("提交回答", { exact: true }).dblclick();
  await form.getByText("响应已受理。").waitFor();
  assert.equal(agent.posts.length - before, 1);
}

async function settings(page, screenshot) {
  const show = page.getByRole("button", { name: "任务卡片设置", exact: true }).first();
  const dialog = page.getByRole("dialog").last();
  const density = dialog.getByRole("group", { name: "卡片信息密度" });
  const button = (name) => dialog.getByRole("button", { name, exact: true });
  const selected = () => density.locator("[aria-pressed=true]").innerText();
  const saved = () => page.evaluate(() => localStorage.getItem("@paseo:app-settings"));
  const before = await saved();
  await show.click();
  assert.equal(await selected(), "标准");
  await button("手机端").click();
  await button("切换示例数据").click();
  await dialog.locator("[data-preview=phone]").waitFor();
  await button("完整").click();
  await screenshot(page, "settings-phone");
  await button("取消").click();
  await show.click();
  assert.equal(await selected(), "标准");
  await button("精简").click();
  await button("保存设置").click();
  await dialog.waitFor({ state: "hidden" });
  await show.click();
  assert.equal(await selected(), "精简");
  await button("标准").click();
  await button("保存设置").click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await saved(), before);
}

async function subscriptions(page, agent, session) {
  const form = page.locator(".tsd-request").first();
  const source = page.locator(".tw-session-main:visible").first();
  const back = page.locator(".tw-inspector .tw-more:visible").first();
  async function waitCount(expected) {
    for (let i = 0; i < 100 && agent.details.size !== expected; i++) await page.waitForTimeout(30);
    assert.equal(agent.details.size, expected);
  }
  await form.waitFor();
  for (let i = 0; i < 10; i++) {
    await back.click();
    await source.waitFor();
    await waitCount(0);
    await source.click();
    await form.waitFor();
    await waitCount(1);
  }
  const board = agent.board;
  const viewer = board.viewerId;
  board.viewerId = "another-viewer";
  agent.publish([session]);
  await form.waitFor({ state: "hidden" });
  await waitCount(0);
  assert.equal(await page.getByText("检查跨月导出。", { exact: true }).count(), 0);
  board.viewerId = viewer;
  agent.publish([session]);
  await form.waitFor();
  await waitCount(1);
}

export async function checkJourney({
  page,
  f,
  agent,
  width,
  session,
  detail,
  startPm,
  screenshot,
  roots,
}) {
  const releases = await seed(page, f, agent, session, detail);
  const [first, next] = releases;
  agent.publish([session]);
  page.setDefaultTimeout(12000);
  const base = f.origin + "/pm/" + f.workspace + "/projects/" + projectId;
  const board = base + "/issues?view=kanban";
  const workbench = base + "/workbench?view=all";
  const task = base + "/entities/" + taskId;
  async function open(url) {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await startPm(page);
  }
  await open(board);
  const awaiting = page.locator("[data-awaiting-replies]:visible").first();
  await awaiting.waitFor();
  const size = await awaiting.boundingBox();
  assert.ok(size && size.x >= 0 && size.x + size.width <= width && size.y < 500);
  await screenshot(page, "pending-" + width);
  if (width === 1440) await settings(page, screenshot);
  await awaiting.click();
  await page.locator(".tw-session-main:visible").first().waitFor();
  await awaiting.click();
  if (width === 390)
    await page
      .getByRole("button", { name: /看板显示/ })
      .first()
      .click();
  await page.locator('button[aria-label="全部已完成"]').first().click();
  const input = page.locator(".task-search input:visible").first();
  await input.fill("跨月周报");
  const card = page.locator('[data-board-card="TASK-001"]');
  await card.waitFor();
  await card.locator(".tb-label-more,button[aria-label*='个标签']").first().click();
  assert.ok(await card.getByText(/WeeklyReportInclusiveEndDate/).count());
  const badge = card.locator(".task-delivery-badge");
  await badge.focus();
  assert.ok(await badge.evaluate((el) => el === document.activeElement));
  assert.ok((await badge.getAttribute("aria-label")).includes("CI 失败"));
  assert.ok(await card.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  const menu = card.getByRole("button", { name: "更多操作 TASK-001", exact: true });
  await menu.focus();
  await menu.press("Enter");
  await card.getByRole("menu").waitFor();
  await page.keyboard.press("Escape");
  await card.getByRole("menu").waitFor({ state: "hidden" });
  assert.ok(await menu.evaluate((el) => el === document.activeElement));
  const reply = card.getByRole("button", { name: "回答", exact: true });
  await reply.focus();
  await reply.press("Enter");
  const dialog = page.getByRole("dialog").last();
  await dialog.locator(".tsd-request").waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await input.inputValue(), "跨月周报");
  assert.ok(await card.evaluate((el) => el.closest('[data-testid="column-done"]') !== null));
  await screenshot(page, "card-" + width);
  await open(task + "?panel=agent%3ATASK-001&agentSession=native%3Aweekly&sessionTab=conversation");
  if (width === 1440) await subscriptions(page, agent, session);
  await answerQuestions(page, agent);
  const runs = page.locator(".tw-sections").getByRole("button", { name: "时间线" });
  await runs.click();
  const failures = page.getByRole("group", { name: "筛选执行" });
  await failures.getByText("失败 1", { exact: true }).click();
  const attempt = page.locator("[data-run-id]");
  await attempt.first().waitFor();
  assert.equal(await attempt.count(), 1);
  const originalLink = await attempt.locator("a").first().getAttribute("href");
  assert.equal(new URL(originalLink, f.origin).searchParams.get("display"), first.post);
  await screenshot(page, "failed-history-" + width);
  await failures.getByText("全部 2", { exact: true }).click();
  await attempt.nth(1).waitFor();
  assert.equal(
    new URL(
      await attempt.nth(1).locator("a").first().getAttribute("href"),
      f.origin,
    ).searchParams.get("display"),
    next.post,
  );
  await open(task);
  await page.locator("[data-result-files]").first().waitFor();
  await readFiles(page, next.post, true, screenshot, width);
  const choices = page.getByRole("combobox", { name: "核对发布" }).first();
  await choices.selectOption(first.post + ":1");
  await readFiles(page, first.post, false);
  await screenshot(page, "task-files-" + width);
  await open(workbench);
  await awaiting.waitFor();
  await awaiting.click();
  await page.locator('[data-task="TASK-001"]').first().waitFor();
  await page
    .locator('[data-testid="workbench-list"] li[data-task]')
    .nth(1)
    .waitFor({ state: "detached" });
  assert.equal(await page.locator('[data-testid="workbench-list"] li[data-task]').count(), 1);
  await screenshot(page, "workbench-" + width);
  await awaiting.click();
  await page.locator('[data-testid="workbench-list"] li[data-task]').nth(1).waitFor();
  const row = page.locator('[data-wb-fold="TASK-001"]');
  await row.locator("summary").click();
  for (const release of releases) {
    const link = row.locator('[data-wb-key="post:' + release.post + '"]');
    await link.click();
    await page.locator("[data-pm-reader]").first().waitFor();
    await readFiles(page, release.post, release === next);
    await screenshot(page, "reader-" + width + (release === next ? "-new" : "-old"));
    await page.goBack();
    await row.waitFor();
  }
  await open(workbench + "&task=TASK-001&display=" + first.post + "&version=999");
  await page.getByRole("heading", { name: "成果不可用" }).waitFor();
  assert.equal(await page.locator("[data-result-files]").count(), 0);
  await open(board);
  assert.equal(await input.inputValue(), "跨月周报");
  await card.waitFor();
  assert.ok(!(await card.locator(".card-title").first().innerText()).includes("undefined"));
  let rollback = false;
  if (process.env.WB_ORIGINAL && width === 1440) {
    const current = roots.pm;
    const agentUrl =
      task + "?panel=agent%3ATASK-001&agentSession=native%3Aweekly&sessionTab=conversation";
    const old = { ...session };
    const oldRequests = detail.requests;
    const before = agent.posts.length;
    try {
      session.canSend = true;
      session.state = "idle";
      session.needsMe = 0;
      detail.requests = [];
      agent.publish([session]);
      await open(agentUrl);
      const composer = page.locator(".tsd textarea").first();
      const draft = "保留此草稿，不提交";
      await composer.fill(draft);
      await page.locator(".ts-outputs summary").click();
      await page
        .locator(".ts-outputs")
        .getByText(/预览 · report.md/)
        .click();
      await page.getByRole("heading", { name: "跨月核对" }).waitFor();
      await page.keyboard.press("Escape");
      assert.equal(await composer.inputValue(), draft);
      for (const build of [path.resolve(process.env.WB_ORIGINAL), current]) {
        roots.pm = build;
        await open(agentUrl);
        assert.equal(await composer.inputValue(), draft);
        await open(workbench + "&task=TASK-001&display=" + first.post + "&version=1");
        await page
          .locator("[data-pm-reader]")
          .getByText(/跨月周报 · 首次交付/)
          .first()
          .waitFor();
        await open(board);
        assert.equal(await input.inputValue(), "跨月周报");
      }
      assert.equal(agent.posts.length, before);
      rollback = true;
    } finally {
      roots.pm = current;
      Object.assign(session, old);
      detail.requests = oldRequests;
    }
  }
  return {
    mode: "journey",
    width,
    rollback,
    releases: 2,
    subscriptions: width === 1440 ? 10 : undefined,
    checks: [
      "waiting",
      "tags",
      "delivery",
      "menu",
      "respond",
      "original-failure",
      "two-publications",
      "offline",
      "missing-version",
      "workbench",
      "return",
    ],
  };
}
