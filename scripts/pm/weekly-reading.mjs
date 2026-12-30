// Browser coverage for A25–A27, restricted to the disposable projects fixture.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { projectId, taskId, criteria, publish, story } from "./weekly-fixture.mjs";
import { openReadPage, weeklyBoard } from "./weekly-pages.mjs";
const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const out = path.resolve(process.env.WB_OUT ?? "artifacts/weekly-reading");
mkdirSync(out, { recursive: true });
const save = (n, data) =>
  writeFileSync(path.join(out, n + ".json"), JSON.stringify(data, null, 2) + "\n");
const title = "周报导出支持跨月日期范围";
export async function seedReading(state, browser) {
  const { fixture: f, workspace } = state;
  const file = path.join(f.coreRoot, workspace, "work-items", taskId + ".md");
  writeFileSync(
    file,
    readFileSync(file, "utf8").split("# ")[0] +
      "# " +
      title +
      "\n\n## 验收标准\n\n" +
      criteria.map((c) => "- [ ] " + c).join("\n") +
      "\n",
  );
  const revision = (await f.request("/api/v1/workspaces/" + workspace + "/entities/" + taskId)).body
    .data.sourceRevision;
  const first = await publish(f, browser, revision, false);
  const second = await publish(f, browser, revision, true);
  const note = await story(state, first);
  return await addReading(state, { revision, first, second, note });
}
export async function addReading({ fixture: f, workspace }, { revision, first, second, note }) {
  const base = "/api/v1/workspaces/" + workspace;
  const root = base + "/projects/" + projectId;
  const { emptyKnowledgeDraft } = await import(
    path.join(pm, "packages/agent-contracts/src/project-knowledge.ts")
  );
  const docs = path.join(f.coreRoot, workspace, "docs");
  mkdirSync(docs, { recursive: true });
  for (const [id, label, body] of [
    ["DOC-001", "跨月导出的核对步骤", "选择 2 月 29 日至 3 月 1 日。结束日按上海时区计算。"],
    ["DOC-002", "周报字段对照", "按项目、日期和工时核对。"],
  ]) {
    writeFileSync(
      path.join(docs, id + ".md"),
      [
        "---",
        "schema: pm/v1",
        "id: " + id,
        "entity: document",
        "project: " + projectId,
        "---",
        "# " + label,
        "",
        body,
        "",
      ].join("\n"),
    );
  }
  const doc = (await f.request(base + "/core/files/DOC-001")).body;
  assert.ok(doc.revision, JSON.stringify(doc.error));
  const saveEntry = async (draft, sourceRevision = null) => {
    const res = await f.request(root + "/knowledge", {
      method: "POST",
      body: {
        action: "save",
        id: null,
        version: 0,
        sourceRevision,
        operationId: randomUUID(),
        draft: { ...emptyKnowledgeDraft(), status: "active", ...draft },
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body.error));
    return res.body.entries.find((e) => e.title === draft.title).id;
  };
  const knowledge = await f.request(root + "/knowledge", {
    method: "POST",
    body: { action: "list", query: "结束日" },
  });
  const spec = knowledge.body.entries.find(
    (entry) => entry.source.type === "document" && entry.source.documentId === "DOC-001",
  )?.id;
  assert.ok(spec, "The authorized native document must be searchable by body");
  const decision = await saveEntry({
    title: "结束日应计入周报",
    kind: "decision",
    body: "采用上海时区，首尾两天都纳入导出。",
    policy: "required",
  });
  await saveEntry({
    title: "结束日的海外时区方案",
    kind: "spec",
    body: "待核对跨时区显示。",
    status: "draft",
    policy: "manual",
  });
  const version = (await f.request(base + "/entities/" + first.outputId)).body;
  const artifact = (await f.request(base + "/entities/" + version.data.artifactId)).body;
  const { upload } = await f.command(
    "StageUpload",
    {
      contentBase64: Buffer.from("2024-03-02,草稿,2").toString("base64"),
      fileName: "weekly.csv",
      mediaType: "text/csv",
    },
    { extra: { projectId } },
  );
  const fresh = await f.command(
    "AddArtifactVersion",
    { uploadId: upload.id },
    {
      extra: {
        projectId,
        targetId: artifact.id,
        expectedVersions: { [artifact.id]: artifact.version, [upload.id]: upload.version },
      },
    },
  );
  const other = fresh.artifactVersion.id;
  const task = (await f.request(base + "/core/files/" + taskId)).body;
  const { statusCategory, defaultConfiguration } = await import(
    path.join(pm, "packages/pm-schema/index.ts")
  );
  const category = statusCategory(task.entity, defaultConfiguration);
  assert.ok(["unstarted", "backlog", "started", "completed"].includes(category), category);
  const phase = {
    completed: "completed",
    started: "running",
    backlog: "planned",
    unstarted: "planned",
  }[category];

  const projectRecord = (await f.request(base + "/core/files/" + projectId)).body;
  const change = async (body) => {
    const res = await f.request(base + "/projects/" + projectId + "/product-changes", {
      method: "POST",
      body: { commandId: randomUUID(), ...body },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body.error));
    return res.body;
  };
  const draft = {
    title: "跨月日期范围",
    reason: "每周末的记录也需要纳入统计。",
    request: "结束日当晚的记录没有进入导出的周报。",
    kind: "proposal",
    fromChangeId: null,
    sourceId: projectId,
    sourceRevision: projectRecord.revision,
    editSource: true,
    before: projectRecord.entity.body,
    after: projectRecord.entity.body + "\\n\\n包含结束日",
    choice: 0,
    plans: ["排除结束日", "包含结束日"].map((name, i) => ({
      name,
      summary: i ? "按上海时区核对首尾两天的原始记录。" : "只导出结束日前的记录。",
      acceptance: "页面与下载明细一致。",
      risks: "",
      preview: "",
    })),
    impacts: [
      {
        taskId,
        title: task.entity.title,
        revision: task.revision,
        status: task.entity.status,
        phase,
        action: "verify",
        instruction: "导出范围包含当天。",
        confidence: "direct",
        path: [projectId, taskId],
        reason: "日期约定",
      },
    ],
    displays: [{ taskId, commentId: first.post, version: 1 }],
    gaps: ["其他时区的导出应沿用哪一天？"],
  };
  const proposal = await change({ action: "propose", draft });
  await change({
    action: "decide",
    approve: true,
    choice: 1,
    changeId: proposal.id,
    version: 1,
    note: "保留完整的最后一天。",
  });

  await f.command(
    "CreateTaskComment",
    { content: "复验范围包含结束日，CSV 已核对。" },
    { extra: { projectId, targetId: taskId } },
  );
  const audit = (await f.request(root + "/audit?limit=30")).body.entries;
  assert.equal((await f.request(base + "/core/files/" + taskId)).body.revision, task.revision);
  const data = {
    workspace,
    projectId,
    taskId,
    revision,
    first,
    second,
    note,
    spec,
    decision,
    other,
    change: proposal.id,
    proposalTaskRevision: task.revision,
    phase,
    actions: audit.map((a) => ({
      id: a.id,
      action: a.action,
      commandId: a.commandId,
      targetId: a.targetId,
      occurredAt: a.occurredAt,
    })),
  };
  console.log("seed", audit.map((a) => a.action).join(","));
  return data;
}

async function checkKnowledge({
  p,
  root,
  state,
  workspace,
  base,
  data,
  go,
  shot,
  after,
  dark,
  box,
  link,
  see,
  params,
  privateReads,
}) {
  await go(
    root + "/documents?project=" + projectId,
    "[data-testid=document-collection] .table-title",
  );
  await shot("documents");
  if (after) {
    await box("搜索文档").fill("结束日");
    await see("跨月导出的核对步骤");
    await link("用同一关键词查决定和共享纪要").click();
    await p.locator(".kb-row").first().waitFor();
    assert.equal(await box("搜索知识库").inputValue(), "结束日");
    await see("结束日应计入周报");
    await box("搜索知识库").fill("");
    await p.waitForTimeout(650);
  }
  await go(base + "/documents", ".kb-row");
  await shot("library");
  const search = box(dark ? "Search knowledge base" : "搜索知识库");
  await search.fill("结束日");
  await p.waitForTimeout(550);
  await see("结束日应计入周报");
  if (after) {
    for (const id of [data.note, data.decision, data.spec])
      await p.locator('[data-knowledge-id="' + id + '"]').waitFor();
    const matched = await p.locator(".kb-list").innerText();
    for (const s of ["共享纪要", "PM 文档", "决策", "必读", "草稿", "生效"])
      assert.ok(matched.includes(s), s);
    assert.ok(!matched.includes("页面 2 天，导出明细只有 1 天。"));
  }
  await shot("search");
  if (after) await link("共享纪要").click();
  else await go(base + "/documents?library=stories", ".kb-list article");
  const shelf = box(dark ? "Search session notes" : "搜索会话纪要");
  await shelf.waitFor();
  if (after) assert.equal(await shelf.inputValue(), "结束日");
  else await shelf.fill("结束日");
  await p.locator("article .kb-source").first().waitFor();
  await shot("notes");
  if (after) {
    await p.locator("article .kb-source").first().click();
    await p.locator("article .kb-source").first().waitFor({ state: "hidden" });
    await see("跨月周报的日期约定");
    await see("按上海时区包含结束日");
    assert.equal(params().get("entry"), "note:" + data.note);
    await shot("story");
    await p.goBack();
    await shelf.waitFor();
    assert.equal(await shelf.inputValue(), "结束日");
    await shot("restored");
    await link("知识库").click();
    await search.waitFor();
    assert.equal(await search.inputValue(), "结束日");
    const privateMessage = "页面 2 天，导出明细只有 1 天。";
    const response = p.waitForResponse(
      (r) =>
        r.url().endsWith("/knowledge") &&
        r.request().method() === "POST" &&
        r.request().postDataJSON()?.query === privateMessage,
    );
    await search.fill(privateMessage);
    const body = await (await response).json();
    assert.ok(body.entries);
    // Keyword matches can return related public entries. Only the authorized knowledge catalog is searchable.
    const publicIds = new Set(
      (
        await state.fixture.request(
          "/api/v1/workspaces/" + workspace + "/projects/" + projectId + "/knowledge",
          { method: "POST", body: { action: "list" } },
        )
      ).body.entries.map((x) => x.id),
    );
    assert.ok(body.entries.every((e) => publicIds.has(e.id)));
    assert.ok(!JSON.stringify(body.entries).includes(privateMessage));
    await search.fill("private-only-71a49e");
    await p.locator(".kb-row").first().waitFor({ state: "hidden" });
    await p.waitForTimeout(600);
    assert.equal(await p.locator(".kb-row").count(), 0);
    assert.deepEqual(privateReads, []);
    await shot("private");
  }
}

async function checkFiles({ p, base, data, go, shot, after, dark, side, fileOpened, params, see }) {
  await go(base + "/files", "[data-pm-file]");
  if (side !== "before")
    await p.locator('[data-file-reference="' + data.first.outputId + '"]').waitFor();
  await shot("files");
  await p.getByRole("button", { name: dark ? "List view" : "列表视图", exact: true }).click();
  await p.locator("tr[data-pm-file]").first().waitFor();
  await shot("rows");
  if (after) await p.locator('[data-file-reference="' + data.first.outputId + '"]').click();
  else await go(base + "/files?file=" + data.first.outputId, "[role=dialog]");
  await fileOpened(data.first.outputId);
  const proof = p.locator('[data-file-evidence="' + data.first.evidence + '"]');
  if (side !== "before") await proof.waitFor();
  if (after)
    assert.ok(
      await p
        .locator("[data-pm-file-content]")
        .first()
        .evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
      "Both CSV rows should fit the text preview",
    );
  await shot("preview");
  if (after) {
    const modal = p.locator("[role=dialog]");
    assert.equal(await modal.locator("[data-publication]").count(), 1);
    assert.ok((await modal.innerText()).includes("首次交付"));
    assert.ok(!(await modal.innerText()).includes("复验版"));
    const task = modal.getByRole("link", { name: /TASK-001/ });
    await task.click();
    await p.locator(".task-detail-surface").waitFor();
    assert.ok(p.url().includes(taskId));
    await p.goBack();
    await fileOpened(data.first.outputId);
    await proof.click();
    await see("证据冲突");
    for (const [k, v] of Object.entries({
      display: data.first.post,
      version: "1",
      task: taskId,
      reviewFocus: data.first.evidence,
    }))
      assert.equal(params().get(k), v);
    await shot("evidence");
    await p.goBack();
    await fileOpened(data.first.outputId);
    await proof.waitFor();
    await shot("file-return");
    await modal.getByRole("button", { name: "查看最新版本", exact: true }).click();
    await fileOpened(data.other);
    await see("未找到此版本的引用");
    assert.equal(await modal.locator("[data-publication]").count(), 0);
    await shot("unlinked");
    await go(base + "/files?file=" + data.second.outputId, "[role=dialog]");
    await fileOpened(data.second.outputId);
    await modal.locator('[data-file-evidence="' + data.second.evidence + '"]').waitFor();
    assert.ok((await modal.innerText()).includes("2024-03-01"));
    assert.ok(!(await modal.innerText()).includes("首次交付"));
    assert.ok(
      await p
        .locator("[data-pm-file-content]")
        .first()
        .evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
      "Both CSV rows should fit the text preview",
    );
    await shot("second");
  }
}

async function checkActivity({ p, base, root, go, shot, after, side, event, row, see }) {
  const adopted = event("ProductChange:approved");
  const proposed = event("ProductChange:proposed");
  const comment = event("CreateTaskComment");
  await go(base + "/activity", "[role=listitem] [data-selected]");
  if (side !== "before") await see("跨月日期范围");
  await shot("activity");
  if (after) {
    for (const [item, verb, object] of [
      [adopted, "采纳了方案", "跨月日期范围"],
      [proposed, "提出了变更", "跨月日期范围"],
      [comment, "评论了", title],
    ]) {
      await row(item.id).getByText(new RegExp(object)).first().waitFor();
      const label = await row(item.id).innerText();
      assert.ok(
        label.includes(verb) && !label.includes(item.targetId) && !label.includes("验收通过"),
        label,
      );
    }
    await p.locator('[data-pm-project-activity] input[aria-label="搜索活动"]').fill("采纳了方案");
    assert.equal(await p.locator("[data-activity-id]").count(), 1);
    await row(adopted.id).focus();
    await p.keyboard.press("Enter");
  } else await row(adopted.id).click();
  const detail = p.locator("[data-pm-activity-detail]");
  await detail.waitFor();
  if (after) {
    await see(adopted.commandId);
    const txt = await detail.innerText();
    for (const part of [adopted.action, adopted.occurredAt, adopted.commandId])
      assert.ok(txt.includes(part));
  }
  await shot("record");
  if (after) {
    await detail.getByRole("button", { name: "返回列表" }).click();
    assert.ok(await row(adopted.id).evaluate((el) => el === document.activeElement));
  }
  await go(root + "/notifications?section=activity", "[data-activity-source=audit]");
  if (side !== "before") await see("跨月日期范围");
  await shot("feed");
  if (after) {
    const item = p
      .locator("[data-activity-source=audit]")
      .filter({ hasText: "采纳了方案" })
      .first();
    await item.locator("summary").click();
    await item.getByText(adopted.commandId, { exact: true }).waitFor();
    await shot("raw");
  }
}

export async function checkReading({ browser, state, roots, data, job }) {
  const { origin, workspace } = state;
  const root = origin + "/pm/" + workspace,
    base = root + "/projects/" + projectId;
  if (job.perf)
    return measureReading({
      browser,
      state,
      roots,
      data,
      base,
      before: path.resolve(job.perf),
      after: roots.pm,
    });
  if (job.edges) return checkEdges({ browser, state, data, base, root });
  if (roots.agent) {
    const response = await fetch(
      roots.agent +
        "/api/collaboration/task-sessions/native%3Aweekly-2/detail?" +
        new URLSearchParams({ workspaceId: workspace, projectId }),
    );
    assert.equal(response.status, 200);
    const { messages } = await response.json();
    assert.ok(messages.some((m) => m.text === "页面 2 天，导出明细只有 1 天。"));
  }
  const side = job.side ?? "before",
    after = side === "after",
    dark = side === "dark";
  const log = [];
  save("sources", data);
  for (const w of job.widths ?? [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width: w, height: w === 390 ? 844 : 900 },
      locale: dark ? "en-US" : "zh-CN",
      timezoneId: "Asia/Shanghai",
      reducedMotion: "reduce",
      colorScheme: dark ? "dark" : "light",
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
    p.setDefaultTimeout(19000);
    const errors = [],
      requests = [],
      privateReads = [];
    p.on("request", (req) => {
      if (/task-sessions\/[^/]+\/detail/.test(req.url())) privateReads.push(req.method());
    });
    p.on("pageerror", (error) => errors.push(error.name));
    p.on("request", (req) => {
      if (req.method() === "POST" && req.url().includes("/knowledge"))
        requests.push(req.postDataJSON().action);
    });
    const go = async (url, s) => {
      await openReadPage(p, url);
      await p.locator(s).first().waitFor();
    };
    const see = async (text) =>
      p.getByText(text, { exact: false }).filter({ visible: true }).first().waitFor();
    const shot = async (n) => {
      await p.mouse.move(0, 0);
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(450);
      const file = n + "-" + w + "-" + side;
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      await p.screenshot({ path: path.join(out, file + ".png"), animations: "disabled" });
      console.log(file, overflow);
      log.push({ file, overflow });
      if (after || dark) assert.equal(overflow, 0);
    };
    const box = (name) => p.getByRole("searchbox", { name, exact: true }).first();
    const link = (name) => p.getByRole("link", { name, exact: true }).first();
    const params = () => new URL(p.url()).searchParams;
    const fileOpened = async (id) => {
      await p.waitForURL((u) => u.searchParams.get("file") === id);
      await p.locator("[role=dialog] [data-pm-file-content]").first().waitFor();
    };
    const row = (id) => p.locator('[data-activity-id="' + id + '"]');
    const event = (action) => data.actions.find((a) => a.action === action);
    try {
      const tools = {
        after,
        base,
        box,
        dark,
        data,
        event,
        fileOpened,
        go,
        link,
        p,
        params,
        privateReads,
        root,
        row,
        see,
        shot,
        side,
        state,
        workspace,
      };
      await checkKnowledge(tools);
      await checkFiles(tools);
      await checkActivity(tools);
      assert.deepEqual(errors, []);
      assert.ok(
        requests.every((a) => ["list", "gallery", "read", "get"].includes(a)),
        requests.join(","),
      );
    } catch (e) {
      console.log(
        "Stopped",
        new URL(p.url()).pathname,
        (await p.locator("body").innerText()).slice(-300),
        errors,
      );
      await shot("error");
      throw e;
    } finally {
      await context.close();
    }
  }
  save("reading-" + side, { sameScope: state.workspace === data.workspace, report: log });
}

async function checkEdges({ browser, state, data, base, root }) {
  const selected = base + "/files?file=" + data.first.outputId;
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: "Asia/Shanghai",
    locale: "zh-CN",
  });
  await context.addCookies([state.cookie]);
  const p = await context.newPage();
  p.setDefaultTimeout(18000);
  const result = {};
  const record = async (n) => {
    await p.waitForTimeout(320);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await p.screenshot({ path: path.join(out, n + ".png"), animations: "disabled" });
    result[n] = true;
    console.log(n);
  };
  const open = (url) => openReadPage(p, url);
  try {
    let retry = false;
    await p.route("**/projects/PRJ-001/knowledge", (route) => {
      if (
        route.request().method() === "POST" &&
        route.request().postDataJSON().action === "gallery" &&
        !retry
      )
        return route.fulfill({
          status: 503,
          json: { error: { code: "unavailable", message: "Unavailable" } },
        });
      return route.continue();
    });
    await open(selected);
    const dialog = p.locator("[role=dialog]");
    await dialog.getByText(/暂时无法核对交付/).waitFor();
    assert.equal(await dialog.locator("[data-publication]").count(), 0);
    await record("incomplete");
    retry = true;
    await dialog.getByRole("button", { name: "重新核对" }).click();
    await p.locator('[data-file-evidence="' + data.first.evidence + '"]').waitFor();
    await record("recovered");
    await open(base + "/files?file=" + randomUUID());
    await p
      .getByText(/未找到该文件或无权访问/)
      .first()
      .waitFor();
    assert.equal(await dialog.count(), 0);
    await record("missing");
    await open(root + "/projects/PRJ-002/files?file=" + data.first.outputId);
    await p
      .getByText(/未找到该文件或无权访问/)
      .first()
      .waitFor();
    assert.equal(await dialog.count(), 0);
    assert.doesNotMatch(await p.locator("body").innerText(), /首次交付|复验版|weekly\.csv/);
    await record("wrong-project");
    let pending;
    const gate = new Promise((resolve) => {
      pending = resolve;
    });
    await p.route("**/projects/PRJ-001/audit?*", async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      const adopted = body.entries.find((e) => e.action === "ProductChange:approved");
      assert.ok(adopted);
      adopted.action = "FutureAction:retained";
      await gate;
      await route.fulfill({ response: res, json: body });
    });
    await open(base + "/activity");
    await p.locator("[data-pm-project-activity]").waitFor();
    await record("loading");
    pending();
    const raw = p.locator("[data-activity-id]").filter({ hasText: "FutureAction:retained" });
    await raw.first().waitFor();
    assert.equal(await raw.count(), 1);
    await record("unknown");
    await p.unrouteAll({ behavior: "wait" });
    await p.route("**/projects/PRJ-001/product-changes", (route) =>
      route.abort("internetdisconnected"),
    );
    await open(base + "/activity");
    await p.locator("[data-activity-id]").filter({ hasText: "采纳了方案" }).waitFor();
    const content = await p.locator("[data-pm-project-activity]").innerText();
    assert.doesNotMatch(content, /采纳了方案 · 跨月日期范围/);
    await record("object-unavailable");
    await p.unrouteAll({ behavior: "wait" });
    await p.route("**/projects/PRJ-001/knowledge", (route) => route.abort("internetdisconnected"));
    await open(base + "/documents");
    await p.getByRole("alert").first().waitFor();
    assert.equal(await p.locator(".kb-row").count(), 0);
    await record("offline");
    await p.unrouteAll({ behavior: "wait" });
    await p
      .getByRole("button", { name: /重试|重新读取/ })
      .first()
      .click();
    await p.locator(".kb-row").first().waitFor();
    await record("back-online");
    save("edges", result);
  } catch (error) {
    await p.screenshot({ path: path.join(out, "edge-failure.png") });
    throw error;
  } finally {
    await context.close();
  }
}

async function measureReading({ browser, state, roots, data, base, before, after }) {
  const report = [];
  const targets = [
    ["library", base + "/documents", ".kb-row"],
    [
      "preview",
      base + "/files?file=" + data.first.outputId,
      "[role=dialog] [data-pm-file-content]",
    ],
    ["audit", base + "/activity", "[data-activity-id]"],
  ];
  for (let round = 0; round < 3; round++) {
    for (const side of round % 2 ? ["after", "before"] : ["before", "after"]) {
      roots.pm = side === "before" ? before : after;
      for (const [target, url, sel] of targets) {
        const context = await browser.newContext({
          locale: "zh-CN",
          viewport: { width: 1440, height: 900 },
          reducedMotion: "reduce",
          timezoneId: "Asia/Shanghai",
        });
        try {
          await context.addCookies([state.cookie]);
          const page = await context.newPage();
          const failed = [];
          page.on("response", (r) => {
            if (r.status() >= 400)
              failed.push([r.status(), new URL(r.url()).pathname.split("/").at(-1)]);
          });
          page.on("pageerror", (e) => failed.push(e.name));
          await openReadPage(page, url);
          await page
            .waitForFunction(
              (selector) => Boolean(document.querySelector(selector)?.getClientRects().length),
              sel,
              { timeout: 15000 },
            )
            .catch(async (error) => {
              console.log(
                "Missing content",
                target,
                side,
                failed,
                (await page.locator("body").innerText()).slice(-220),
              );
              await page.screenshot({ path: path.join(out, "unavailable.png") });
              throw error;
            });
          const ms = await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() =>
                  requestAnimationFrame(() => resolve(Math.round(performance.now()))),
                ),
              ),
          );
          report.push({ target, side, round, ms });
          save("performance", report);
          console.log("cold navigation", target, side, ms);
        } finally {
          await context.close();
        }
      }
    }
  }
}
if (import.meta.filename === path.resolve(process.argv[1])) {
  const roots = { pm: "", paseo: "" };
  assert.ok(process.env.WB_CURRENT, "Set WB_CURRENT to an isolated Web build");
  await withDatabase(pm, (create) =>
    withWorkspace(create, pm, roots, { projects: 2, tasksPerProject: 1 }, async (state) => {
      const b = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
      const board = await weeklyBoard(state, roots);
      try {
        const data = await seedReading(state, b);
        const opts = { browser: b, state, roots, data };
        if (process.env.READ_EDGES) {
          roots.pm = path.resolve(process.env.WB_CURRENT);
          await checkReading({ ...opts, job: { edges: true } });
          return;
        }
        if (process.env.READ_PERF && process.env.WB_ORIGINAL) {
          roots.pm = path.resolve(process.env.WB_CURRENT);
          await checkReading({ ...opts, job: { perf: process.env.WB_ORIGINAL } });
          return;
        }
        for (const [side, dir] of [
          ["before", process.env.WB_ORIGINAL],
          ["after", process.env.WB_CURRENT],
        ]) {
          if (!dir) continue;
          roots.pm = path.resolve(dir);
          await checkReading({ ...opts, job: { side } });
        }
        await checkReading({ ...opts, job: { side: "dark" } });
        await checkReading({ ...opts, job: { edges: true } });
      } finally {
        board.close();
        await b.close();
      }
    }),
  );
}
