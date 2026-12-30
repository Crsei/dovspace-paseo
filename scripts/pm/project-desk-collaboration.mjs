import assert from "node:assert/strict";

// Install only in the disposable PM browser context, before its first navigation.
// Keep the board on its native multi-window snapshot path. A finite Playwright
// SSE response would immediately close the stream and erase the rendered board.
async function installCollaborationFixtures(page, { workspace, actor, files }) {
  const projectId = "PRJ-001";
  const actorId = typeof actor === "string" ? actor : actor.id;
  assert(actorId && workspace);
  const tasks = new Map(
    files
      .filter((file) => file.entity.entity === "work_item" && file.entity.project === projectId)
      .map((file) => [file.id, file]),
  );
  const controls = { sessions: "ok", github: "ok", reads: { sessions: 0, github: 0 } };
  const at = "2026-12-29T02:00:00.000Z";
  function session(taskId, state, agent, source, bot = false) {
    assert(tasks.get(taskId)?.revision);
    const agentId = "desk-" + taskId;
    return {
      id: source + ":" + agentId,
      projectId,
      taskId,
      state,
      agentId,
      source,
      agent,
      title: "Private fixture thread " + taskId,
      model:
        {
          "TASK-001": "gpt-5.4",
          "TASK-002": "Claude Sonnet 4.6",
          "TASK-003": "Gemini 3 Pro",
          "TASK-004": "Claude Opus 4.6",
          "TASK-005": "gpt-5.4",
        }[taskId] ?? null,
      effort: taskId === "TASK-001" ? "high" : null,
      branch: null,
      labels: bot ? ["dovspace-bots.bot: " + agentId] : [],
      startedAt: at,
      finishedAt: state === "failed" ? at : null,
      runId: null,
      needsMe: state === "input" || state === "approval" ? 1 : 0,
      canRead: true,
      canSend: false,
      canLink: false,
    };
  }
  const sessions = [
    session("TASK-001", "input", "Codex", "native"),
    session("TASK-002", "running", "Claude Code", "paseo"),
    session("TASK-003", "failed", "Gemini", "native"),
    session("TASK-004", "approval", "校对助手", "paseo", true),
    session("TASK-005", "running", "测试助手", "paseo", true),
    session("TASK-006", "failed", "归档助手", "paseo", true),
  ];
  const excludedViewer = "48902e1f-f587-4572-9868-f05013ebc3c8";
  assert.notEqual(actorId, excludedViewer);
  function board(mode) {
    return {
      viewerId: mode === "wrong-viewer" ? excludedViewer : actorId,
      unavailable: mode === "partial" ? ["paseo"] : [],
      sessions:
        mode === "empty"
          ? []
          : sessions.map((row) => ({
              ...row,
              canRead: !(mode === "restricted" && row.needsMe > 0),
            })),
    };
  }
  function signals(mode) {
    const rows = ["failed", "pending", "passed"].map((ci, index) => {
      const taskId = sessions[index].taskId;
      const file = tasks.get(taskId);
      return {
        taskId,
        projectId,
        title: file.entity.title,
        assignee: file.entity.assignee ?? null,
        revision: mode === "stale" && index === 0 ? "previous-revision" : file.revision,
        attention: ["failure", null, "review"][index],
        ci,
        prCount: index === 0 ? 2 : 1,
        requiredCount: 1,
        mergedCount: ci === "passed" ? 1 : 0,
        eventCount: 0,
        executionId: null,
        updatedAt: at,
      };
    });
    return {
      actorId: mode === "wrong-viewer" ? excludedViewer : actorId,
      workspaceId: workspace,
      projectId,
      rows: mode === "empty" ? [] : rows,
    };
  }

  await page.addInitScript((id) => {
    if (location.hostname !== "127.0.0.1" || !location.pathname.startsWith("/pm/" + id + "/"))
      return;
    // Simulate the stream lease held by another PM tab until document unload.
    void navigator.locks.request("pm:workspace-streams", () => new Promise(() => {}));
  }, workspace);
  for (const [kind, endpoint, read] of [
    ["sessions", "/pm-api/agent/api/collaboration/task-sessions", board],
    ["github", "/pm-api/agent/api/task-deliveries/signals", signals],
  ]) {
    await page.route(
      (url) =>
        url.hostname === "127.0.0.1" &&
        url.pathname === endpoint &&
        url.searchParams.get("workspaceId") === workspace &&
        url.searchParams.get("projectId") === projectId,
      (route) => {
        const req = route.request();
        if (
          req.method() !== "GET" ||
          new URL(req.frame().url()).origin !== new URL(req.url()).origin
        )
          return route.fallback();
        controls.reads[kind]++;
        const mode = controls[kind];
        if (mode === "unavailable")
          return route.fulfill({ status: 503, json: { error: { code: "service_unavailable" } } });
        return route.fulfill({ json: read(mode), headers: { "cache-control": "no-store" } });
      },
    );
  }
  const names = ["整理每周协作记录", "汇总 GitHub 交付", "检查跨月日期"];
  const plans = names.map((name, i) => ({
    id: "aa113600-20be-4ef7-9631-7ba65cf7c20" + i,
    status: ["enabled", "enabled", "paused"][i],
    config: {
      name,
      projectId,
      trigger: { kind: ["cron", "event", "once"][i] },
      prompt: "Do not show prompts",
    },
    nextDueAt: i === 0 ? "2027-01-04T01:00:00.000Z" : null,
    lastRunAt: at,
  }));
  const runs = plans.map(({ id, config }, i) => ({
    id,
    configSnapshot: config,
    status: ["completed", "failed", "skipped"][i],
    trigger: "scheduled",
    createdAt: at,
    output: "NOT_PUBLIC",
  }));
  for (const [path, items] of [
    ["definitions", plans],
    ["executions", runs],
  ]) {
    await page.route(
      (url) =>
        url.hostname === "127.0.0.1" &&
        url.pathname === "/pm-api/api/v1/workspaces/" + workspace + "/automations/" + path &&
        url.searchParams.get("projectId") === projectId,
      (route) => {
        assert.equal(route.request().method(), "GET");
        return route.fulfill({ json: { items, nextCursor: null } });
      },
    );
  }
  return controls;
}

export async function checkCollaboration(
  browser,
  state,
  files,
  { label, width, out, checks, diagnose },
) {
  const { workspace, fixture, cookie, origin } = state;
  const ctx = await browser.newContext({
    viewport: { width, height: width < 600 ? 844 : 960 },
    hasTouch: width < 600,
    locale: "zh-CN",
    reducedMotion: "reduce",
    timezoneId: "Asia/Shanghai",
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.setDefaultTimeout(15000);
  const tag = label + "-" + width + "-collaboration";
  diagnose(page, tag);
  const shot = (name) =>
    page.screenshot({ path: out + "/" + tag + "-" + name + ".png", animations: "disabled" });
  const desk = page.locator("[data-pm-page=project-desk]");
  const card = (kind) => desk.locator('[data-widget="' + kind + '"]');
  const agent = card("agentSessions").first();
  const settings = page.getByRole("dialog", { name: "组件设置" });
  const first = "PRJ-001";
  const target = origin + "/pm/" + workspace + "/projects/" + first + "?desk=";
  const button = (name) => desk.getByRole("button", { name, exact: true });
  const storage =
    "pm.project-desk.v2:" +
    [fixture.owner.id, workspace, first, "collaboration"].map(encodeURIComponent).join(":");
  try {
    await ctx.addCookies([cookie]);
    const controls = await installCollaborationFixtures(page, {
      workspace,
      actor: fixture.owner.id,
      files,
    });
    await page.goto(target + "focus", { waitUntil: "domcontentloaded" });
    await button("添加组件").click();
    await page.locator("[role=dialog] [data-add=agentSessions]").waitFor();
    assert.deepEqual(controls.reads, { sessions: 0, github: 0 });
    await page.keyboard.press("Escape");
    await desk.getByRole("link", { name: "协作", exact: true }).click();
    await agent.getByText(/TASK-001/).waitFor();
    await card("bots")
      .getByText(/TASK-004/)
      .waitFor();
    await card("github").getByText("CI 失败", { exact: true }).waitFor();
    await card("automations").getByText("整理每周协作记录", { exact: true }).waitFor();
    await card("automationRuns").getByText("汇总 GitHub 交付", { exact: true }).waitFor();
    await card("reports")
      .getByText(/已核对周末记录/)
      .waitFor();
    assert.equal(await card("github").locator('a[href*="panel=delivery"]').count(), 3);
    assert.equal(await desk.locator("[data-widget]").count(), 10);
    for (const [brand, model] of [
      ["codex", "gpt-5.4"],
      ["claude", "Claude Sonnet 4.6"],
    ]) {
      const modelTag = agent.locator(".tb-model").filter({ hasText: model });
      await modelTag.locator('[data-brand="' + brand + '"]').waitFor();
      await modelTag.getByText(model, { exact: true }).waitFor();
    }
    await agent.locator(".tb-model").getByText("high", { exact: true }).waitFor();
    await card("automations").locator("[data-status]").first().waitFor();
    await card("automationRuns").locator("[data-result]").first().waitFor();
    assert.equal(await card("news").locator("[data-story]").count(), 3);
    const queue = card("replies");
    await queue
      .locator("[data-request=approval] [data-shape=pill]")
      .filter({ hasText: "待我批准" })
      .waitFor();
    await queue
      .locator("[data-request=input] [data-shape=pill]")
      .filter({ hasText: "待我回答" })
      .waitFor();
    assert.deepEqual(
      await queue
        .locator("[data-request]")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.request)),
      ["approval", "input"],
    );
    const approval = new URL(
      await queue.locator("[data-request=approval]").getAttribute("href"),
      origin,
    );
    assert.equal(approval.searchParams.get("entity"), "TASK-004");
    assert.equal(
      approval.searchParams.get("returnTo"),
      new URL(target + "collaboration").pathname + "?desk=collaboration",
    );
    assert(!/Private fixture thread|NOT_PUBLIC|Do not show prompts/.test(await desk.innerText()));
    assert.equal(await desk.evaluate((node) => node.scrollWidth - node.clientWidth), 0);
    await shot("default");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.locator("html.dark").waitFor({ state: "attached" });
    await shot("dark");
    await page.emulateMedia({ colorScheme: "light" });
    await page.locator("html.dark").waitFor({ state: "detached" });
    if (width === 1440) {
      await card("reports").scrollIntoViewIfNeeded();
      await shot("activity");
      await desk.evaluate((el) => (el.scrollTop = 0));
    } else {
      await agent.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await shot("models");
      await desk.evaluate((el) => (el.scrollTop = 0));
    }
    await button("添加组件").click();
    const library = page.getByRole("dialog", { name: "组件库" });
    await library.getByRole("button", { name: "协作", exact: true }).click();
    await shot("picker");
    await page.keyboard.press("Escape");
    await agent.locator("[data-configure]").click();
    await settings.locator("input").fill("等我回应");
    await settings.locator("[data-option=filter]").selectOption("waiting");
    await shot("settings");
    await settings.getByRole("button", { name: "添加为副本" }).click();
    const copy = desk.locator('[data-instance="agentSessions-2"]');
    await copy.waitFor();
    await button("保存布局").click();
    await button("编辑布局").waitFor();
    const saved = await page.evaluate((key) => localStorage.getItem(key), storage);
    assert(saved && !saved.includes("TASK-") && !saved.includes("projectId"));
    assert.deepEqual(JSON.parse(saved).find((t) => t.id === "agentSessions-2").config, {
      title: "等我回应",
      filter: "waiting",
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await copy.getByText(/TASK-001/).waitFor();
    assert.equal(await agent.locator("a[data-state]").count(), 3);
    assert.equal(await copy.locator("a[data-state]").count(), 1);
    await copy.locator("[data-configure]").click();
    await settings.locator("[data-option=filter]").selectOption("failed");
    await settings.getByRole("button", { name: "应用" }).click();
    await copy.getByText(/TASK-003/).waitFor();
    await button("撤销").click();
    await copy.getByText(/TASK-001/).waitFor();
    await button("取消").click();
    await copy.scrollIntoViewIfNeeded();
    await shot("copy");
    await card("automationRuns").locator("[data-configure]").click();
    await settings.locator("[data-option=filter]").selectOption("failed");
    await settings.getByRole("button", { name: "应用" }).click();
    await card("automationRuns").getByText("汇总 GitHub 交付").waitFor();
    assert.doesNotMatch(await card("automationRuns").innerText(), /整理每周协作记录/);
    await button("取消").click();
    await card("automationRuns").getByText("整理每周协作记录").waitFor();
    controls.github = "stale";
    const github = card("github");
    await github.getByRole("button", { name: "重新读取交付快照" }).click();
    await github.getByText("部分版本已变").waitFor();
    assert(!/TASK-001/.test(await github.innerText()));
    controls.github = "unavailable";
    await github.getByRole("button", { name: "重新读取交付快照" }).click();
    await github.getByText(/无法读取 GitHub/).waitFor();
    controls.github = "ok";
    await github.getByRole("button", { name: "重试" }).click();
    await github.getByText("CI 失败", { exact: true }).waitFor();
    controls.sessions = "restricted";
    await page.reload({ waitUntil: "domcontentloaded" });
    await agent.getByText(/TASK-002/).waitFor();
    await card("bots")
      .getByText(/TASK-005/)
      .waitFor();
    assert.doesNotMatch(await agent.innerText(), /TASK-001/);
    assert.doesNotMatch(await card("bots").innerText(), /TASK-004/);
    assert.equal(await queue.locator("[data-request]").count(), 0);
    controls.sessions = "ok";
    const oldStorage = storage.replace("v2:", "v1:").replace("collaboration", "focus");
    await page.evaluate(
      (key) =>
        localStorage.setItem(
          key,
          JSON.stringify([{ id: "tasks", kind: "tasks", x: 1, y: 1, w: 9, h: 4 }]),
        ),
      oldStorage,
    );
    await page.goto(target + "focus", { waitUntil: "domcontentloaded" });
    await desk.locator('[data-widget=tasks][data-w="9"]').waitFor();
    assert.equal(await desk.locator("[data-widget]").count(), 1);
    await button("添加组件").click();
    await page.locator("[data-add=tasks]").click();
    assert.equal(await card("tasks").count(), 2);
    await button("取消").click();
    assert.equal(await card("tasks").count(), 1);
    assert.deepEqual(errors, []);
    checks.push({
      tag,
      providerAndModel: true,
      requestBadges: true,
      configuredCopy: true,
      staleRevisionExcluded: true,
      recovered: true,
      migrated: true,
    });
    console.log("Passed", tag);
  } catch (error) {
    await shot("failure").catch(() => {});
    console.error(tag, errors, await desk.innerText({ timeout: 500 }).catch(() => "not mounted"));
    throw error;
  } finally {
    await ctx.close();
  }
}
