// Exercise the production reader on disposable PM data, without an operator profile.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";

const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const original = process.env.WB_ORIGINAL;
const current = process.env.WB_CURRENT ?? (original ? undefined : path.join(pm, "apps/web/dist"));
for (const dir of [original, current, process.env.WB_PASEO]) {
  if (dir) readFileSync(path.join(dir, "index.html"));
}
const out = path.resolve(process.env.WB_OUT ?? "artifacts/wb-delivery-p0");
mkdirSync(out, { recursive: true });
const roots = { pm: "", paseo: "" };
const verifyReading = process.env.WB_WEEKLY === "1" && process.env.WB_READING === "1";
const weekly = process.env.WB_WEEKLY === "1" ? await import("./weekly-pages.mjs") : null;
import { projectId, taskId, target, criteria, action, publish, story } from "./weekly-fixture.mjs";
async function compare(browser, state, link, build, side, width) {
  roots.pm = path.resolve(build);
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  await context.addCookies([state.cookie]);
  const p = await context.newPage();
  p.setDefaultTimeout(45000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const shot = async (name) => {
    await p.mouse.move(0, 0);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(240);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 1, "overflow " + name + " " + overflow);
    await p.screenshot({
      path: path.join(out, `${name}-${width}-${side}.png`),
      animations: "disabled",
    });
    console.log(side, width, name);
  };
  try {
    await p.goto(link);
    const play = button("信任并运行此文件");
    await play.waitFor();

    const host = p.locator('dialog iframe[title="weekly.html"]:visible');
    const app = host.contentFrame().frameLocator("iframe");
    assert.equal(await host.getAttribute("sandbox"), "");
    for (let n = 0; n < 8; n++) {
      await play.click();
      await host.contentFrame().locator('iframe[sandbox="allow-scripts"]').waitFor();
      await p.waitForTimeout(600);
      const frame = await (await host.elementHandle()).contentFrame();
      if (frame.childFrames().length || n === 7) break;
      console.log("Chrome did not attach the inner frame", width, n + 1);
      await button("停止并重置").click();
      await play.waitFor();
    }
    await app.locator("tbody tr").first().waitFor();
    await shot("experience");
    await app.locator("#from").fill("2024-02-28");
    await button(side === "before" ? "只看缺口" : "核对结果").click();
    await p.locator("dialog").getByText(criteria[1], { exact: false }).first().waitFor();
    if (side === "after") {
      await p.getByText("证据冲突", { exact: true }).first().waitFor();
      await button("说明").click();
      await button("试用").click();
      await button("停止并重置").waitFor();
      await p
        .locator('dialog iframe[title="weekly.html"][sandbox="allow-scripts"]:visible')
        .waitFor();
      assert.equal(await app.locator("#from").inputValue(), "2024-02-28");
      await button("核对结果").click();
    }
    await shot("evidence");
    if (side === "before") {
      await button("提出修改").click();
      await button("请求补测").click();
    } else {
      await p.getByRole("checkbox", { name: criteria[1] }).check();
      await button("起草补测单 · 1").click();
    }
    await p.getByLabel("需要补测什么？").waitFor();
    await shot("retest");
    if (side === "after") {
      const editor = p.getByLabel("需要补测什么？");
      const value = await editor.inputValue();
      assert.ok(
        value.includes(criteria[1]) && value.includes(action) && value.includes("2024-02-29"),
      );
      assert.ok(!value.includes(criteria[0]));
      await button("核对请求").click();
      await button("继续编辑").click();
      await button("放弃草稿").click();
      await button("确认放弃").click();
      await p.getByRole("button", { name: "关闭", exact: true }).last().click();
      await p.getByRole("checkbox", { name: criteria[2] }).check();
      await button("起草补测单 · 2").click();
      await editor.waitFor();
      const two = await editor.inputValue();
      assert.ok(
        two.includes(criteria[1]) &&
          two.includes(criteria[2]) &&
          !two.includes(criteria[0]) &&
          !two.includes(criteria[3]),
      );
      if (width === 1440) {
        await button("核对请求").click();
        // Drop the response after PM has committed the request. Reconcile by the
        // original receipt and check the task for a single posted comment.
        let deliveries = 0;
        await p.route("**/commands", async (route) => {
          if (!route.request().postData()?.includes("CreateTaskComment")) return route.continue();
          deliveries++;
          const response = await route.fetch();
          assert.equal(response.status(), 200);
          await route.abort("failed");
        });
        await button("确认发布评论").click();
        await button("核对原请求回执").click();
        assert.equal(deliveries, 1);
        await p.getByText("请求已发布。", { exact: true }).waitFor();
      }
    }
    assert.deepEqual(errors, []);
  } catch (e) {
    console.log("UI", (await p.locator("body").innerText()).slice(-1100), errors);
    await p.screenshot({ path: path.join(out, "failed.png") });
    throw e;
  } finally {
    await context.close();
  }
}
async function capturePage(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, name + ".png"), animations: "disabled" });
  console.log(name);
}

async function checkRework(page, see, capture, fix, first) {
  for (const [side, build] of [
    ["before", original],
    ["after", current],
  ]) {
    if (!build) continue;
    roots.pm = path.resolve(build);
    for (const width of process.env.WB_QUICK ? [1440] : [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(fix + "&section=requirements&block=gaps");
      const entry = await page
        .locator('script[type=module][src*="assets/index-"]')
        .first()
        .getAttribute("src");
      assert.ok(entry && readFileSync(path.join(roots.pm, "index.html"), "utf8").includes(entry));
      await page.locator("dialog").getByText(criteria[1]).first().waitFor();
      if (side === "after") {
        await see("本任务的补测请求");
        await see("有记录 · 待审");
      }
      await capture("recheck-" + width + "-" + side);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page
    .getByRole("link", { name: /首次交付\s*(?:·\s*)?v1\b/ })
    .first()
    .click();
  await see("历史资料 · 只读");
  assert.equal(new URL(page.url()).searchParams.get("display"), first.post);
  await see("证据冲突");
  assert.equal(await page.getByRole("checkbox", { name: criteria[1] }).count(), 0);
  await capture("first-failure");
  await page.getByRole("button", { name: "试用", exact: true }).click();
  await page.getByRole("button", { name: "信任并运行此文件", exact: true }).first().click();
  await page.locator('dialog iframe[sandbox="allow-scripts"]:visible').waitFor();
  await page.getByRole("button", { name: "查看最新发布", exact: true }).click();
  await page.waitForURL(
    (url) => url.searchParams.get("display") === new URL(fix).searchParams.get("display"),
  );
  await page.getByRole("button", { name: "信任并运行此文件", exact: true }).first().waitFor();
  assert.equal(await page.locator('dialog iframe[sandbox="allow-scripts"]').count(), 0);
}

function usesWeeklyReleaseForm() {
  return weekly && process.env.WB_RELEASE_FORM === "1";
}

async function signOff(f, task, page, button, capture, next, fix, base) {
  const currentTask = await task();
  const { submission } = await f.command(
    "SubmitWorkItemResult",
    {
      contentRevision: currentTask.data.contentRevision,
      artifactVersionIds: [next.buildId, next.outputId],
      evidenceIds: [next.evidence],
    },
    { extra: { ...target, expectedVersions: { [taskId]: currentTask.version } } },
  );
  const scope = submission.data.workScopeSnapshot;
  console.log("submitted", scope.acceptanceCriteria.length, "criteria");
  await page.goto(fix + "&section=review");
  await page.getByText("正式验收当前提交或退回修改", { exact: true }).first().click();
  const fields = page
    .locator("fieldset:has(> legend)")
    .filter({ has: page.getByLabel("标准结果", { exact: true }) });
  // The installed release has a single review form. Both versions require
  // an explicit final action and a verified RecordReview receipt.
  const direct = usesWeeklyReleaseForm();
  await button(direct ? "记录不可变审核" : "核对正式审核").waitFor();
  for (let i = 0; i < scope.acceptanceCriteria.length; i++) {
    const field = fields.nth(i);
    await field.getByLabel("标准结果", { exact: true }).click();
    await page.getByRole("option", { name: "pass", exact: true }).click();
    await field.locator("textarea").fill("已核对隔离构建、跨月边界与导出原件。");
    await field
      .getByRole("checkbox", { name: i === 3 ? next.buildId : next.outputId, exact: true })
      .check();
  }
  await page.getByLabel("审核理由").last().fill("上海时区导出的两行包含结束日，并排除 3 月 2 日。");
  if (!direct) await button("核对正式审核").click();
  await button("记录不可变审核").waitFor();
  await capture("review-confirm");
  const result = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.request().postData()?.includes('"RecordReview"'),
  );
  await button("记录不可变审核").click();
  const reviewed = await (await result).json();
  assert.equal(reviewed.status, "committed", JSON.stringify(reviewed.error));
  const review = (await f.request(base + "/entities/" + reviewed.result.review.id)).body;
  assert.equal(review.data.submissionId, submission.id);
  assert.equal(review.data.verdict, "passed");
  return { review, submission };
}

async function checkDisplay(context, project, url, capture) {
  if (!process.env.WB_DISPLAY) return;
  const normal = roots.pm;
  roots.pm = path.resolve(process.env.WB_DISPLAY);
  const page = await context.newPage();
  try {
    await page.goto(project + "/displays?view=display");
    await page.locator('main[aria-label="Display"]').waitFor();
    await capture("display-enabled", page);
    await page.goto(url);
    await page.getByRole("button", { name: "核对结果", exact: true }).click();
    await page.getByText("证据冲突", { exact: true }).waitFor();
    await capture("display-original", page);
  } finally {
    await page.close();
    roots.pm = normal;
  }
}

async function checkEmbedded(owner, origin, fix, capture) {
  if (process.env.WB_PASEO) {
    roots.paseo = path.resolve(process.env.WB_PASEO);
    const host = await owner.newPage();
    host.setDefaultTimeout(45000);
    const route = fix.slice(origin.length);
    await host.goto(origin + "/project-management?pmPath=" + encodeURIComponent(route), {
      waitUntil: "domcontentloaded",
    });
    const frame = host.frameLocator("iframe[data-pm-theme=paseo]").first();
    await frame.getByRole("button", { name: "核对结果", exact: true }).click();
    await frame.getByText("本任务的补测请求", { exact: true }).waitFor();
    await capture("embedded", host);
    await frame.getByRole("link", { name: /首次交付\s*(?:·\s*)?v1\b/ }).click();
    await frame.getByText("历史资料 · 只读", { exact: true }).waitFor();
    await frame.getByText("证据冲突", { exact: true }).waitFor();
    await capture("embedded-first", host);
    await host.close();
  }
}

async function compareFirstDelivery({ browser, state, board, first, link }) {
  if (weekly)
    await weekly.compareWeekly({ browser, state, roots, board, first, original, current });
  else
    for (const [side, build] of [
      ["before", original],
      ["after", current],
    ]) {
      if (!build) continue;
      for (const width of process.env.WB_QUICK ? [1440] : [390, 1440])
        await compare(browser, state, link, build, side, width);
    }
}

async function runFlow(state, browser, task, revision, project, base, board) {
  const { fixture: f, workspace, origin } = state;
  const { deliveryRoom } = await import("./delivery-bots-fixture.mjs");
  const ref = { workspaceId: workspace, projectId, taskId, revision };
  const room = await deliveryRoom(
    path.join(path.dirname(f.coreRoot), "room-" + randomUUID()),
    ref,
    task,
  );
  const owner = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  await owner.addCookies([state.cookie]);
  const page = await owner.newPage();
  // Switch between two production bundles on the same isolated origin. A
  // cached HTML document could otherwise present the old bundle twice.
  const devtools = await owner.newCDPSession(page);
  await devtools.send("Network.enable");
  await devtools.send("Network.setCacheDisabled", { cacheDisabled: !weekly });
  page.setDefaultTimeout(45000);
  const button = (name) => page.getByRole("button", { name, exact: true }).first();
  const see = (txt) => page.getByText(txt, { exact: false }).first().waitFor();
  const capture = (name, p = page) => capturePage(p, name);
  const records = async () =>
    (await f.request(base + "/tasks/" + taskId + "/comments?projectId=" + projectId + "&limit=100"))
      .body.items;
  const { user, cookie } = await f.member("周报测试员");
  const access = await f.command("SetWorkspaceMember", {
    userId: user.id,
    capabilities: ["domain.read", "planning.edit", "intent.propose", "planning.lifecycle"],
    projectIds: [projectId, "PRJ-002"],
  });
  const reviewer = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
  });
  const [name, value] = cookie.split("=");
  await reviewer.addCookies([{ ...state.cookie, name, value }]);
  const inbox = await reviewer.newPage();
  inbox.setDefaultTimeout(45000);
  const pin = (edition) =>
    project + "/workbench?task=" + taskId + "&display=" + edition.post + "&version=1";
  try {
    roots.pm = path.resolve(current);
    console.log("Bots discussion + one confirmed dispatch");
    const { personalMentionToken } = await import(
      pathToFileURL(pm + "packages/pm-markdown/mentions.ts")
    );
    const question = await f.command(
      "CreateTaskComment",
      { content: personalMentionToken(user.id, "周报测试员") + " 跨月导出采用哪个时区？" },
      { extra: target },
    );
    let notice;
    for (let n = 0; n < 60 && !notice; n++) {
      notice = (await f.request(base + "/notification-inbox", { cookie })).body.items.find(
        (i) => i.target?.commentId === question.id,
      );
      if (!notice) await inbox.waitForTimeout(400);
    }
    assert.equal(notice?.target.taskId, taskId);
    await inbox.goto(origin + "/pm/" + workspace + "/notifications");
    await inbox.locator(`[data-notification-id="${notice.event.eventId}"]`).click();
    const source = inbox
      .getByRole("button", { name: /在任务中看原评论|原任务|打开关联对象/ })
      .first();
    await source.waitFor();
    await capture("inbox", inbox);
    await source.click();
    await inbox.getByText("跨月导出采用哪个时区").first().waitFor();
    assert.equal(new URL(inbox.url()).hash, "#comment-" + question.id);
    const answer = "确认采用 Asia/Shanghai，包含 3 月 1 日。";
    await inbox.getByText("添加评论", { exact: true }).first().click();
    await inbox.getByLabel("新评论 Markdown").fill(answer);
    await inbox.getByText("发布评论", { exact: true }).first().click();
    await inbox.getByText(answer, { exact: true }).first().waitFor();
    const reply = (await records()).find((c) => c.content === answer);
    assert.equal(reply.authorId, user.id);
    assert.equal((await task()).data.sourceRevision, revision);
    const firstRun = room.record();
    const first = await publish(f, browser, revision, false);
    firstRun.ack();
    const link = pin(first);
    await compareFirstDelivery({ browser, state, board, first, link });
    const requests = (await records()).filter((c) => c.content?.includes("**补测请求**"));
    assert.equal(requests.length, 1);
    const request = requests[0];
    assert.ok(
      request.content.includes(first.post) &&
        request.content.includes(first.evidence) &&
        request.content.includes(revision),
    );
    assert.equal((await task()).data.sourceRevision, revision);
    const nextRun = room.record();
    const next = await publish(f, browser, revision, true);
    nextRun.ack();
    assert.notEqual(next.post, first.post);
    await room.finish("周报复验完成，首版失败和修复版均已留存。");
    console.log("Two reports", first.passed, next.passed);
    const fix = pin(next);
    if (weekly) await weekly.recheckWeekly(page, project, first, next);
    else await checkRework(page, see, capture, fix, first);
    const { submission, review } = await signOff(f, task, page, button, capture, next, fix, base);
    const note = await story(state, first);
    await page.goto(project + "/story?entry=note:" + note);
    await see("跨月周报的日期约定");
    const standaloneStory = usesWeeklyReleaseForm();
    const cited = standaloneStory
      ? page.getByRole("link", { name: /跨月周报 · 首次交付/ }).first()
      : page.getByRole("button").filter({ hasText: "查看依据" }).first();
    await cited.scrollIntoViewIfNeeded();
    await capture("story");
    await cited.click();
    await see("历史资料 · 只读");
    assert.equal(new URL(page.url()).searchParams.get("display"), first.post);
    if (standaloneStory) await page.goBack();
    else await button("返回上一处").click();
    await see("跨月周报的日期约定");
    assert.equal(new URL(page.url()).searchParams.get("entry"), "note:" + note);
    await capture("story-return");
    if (weekly && process.env.WB_PASEO) {
      roots.paseo = path.resolve(process.env.WB_PASEO);
      await weekly.readPages({
        browser,
        state,
        roots,
        build: current,
        side: "after",
        width: 1440,
        board,
        embedded: true,
      });
    } else await checkEmbedded(owner, origin, fix, capture);
    if (weekly && process.env.WB_PLANNING) {
      await page.goto(link.replace("/workbench?", "/displays?"));
      await see("历史资料 · 只读");
      const restored = new URL(page.url()).searchParams;
      assert.equal(restored.get("display"), first.post);
      assert.equal(restored.get("task"), taskId);
      await capture("legacy-display");
    }
    await checkDisplay(owner, project, link, capture);
    if (verifyReading) {
      const { addReading, checkReading } = await import("./weekly-reading.mjs");
      const data = await addReading(state, { revision, first, second: next, note });
      await checkReading({
        browser,
        state,
        roots,
        data,
        job: { side: "after", widths: process.env.WB_QUICK ? [1440] : [390, 1440] },
      });
    }
    await f.command(
      "SetWorkspaceMember",
      { userId: user.id, capabilities: ["domain.read"], projectIds: ["PRJ-002"] },
      { extra: { expectedVersions: { [user.id]: access.version } } },
    );
    await inbox.goto(link);
    await inbox.getByText("项目不存在或不可访问", { exact: false }).first().waitFor();
    assert.equal(await inbox.getByText("跨月周报 · 首次交付").count(), 0);
    assert.ok(
      [403, 404].includes(
        (await f.request(base + "/entities/" + first.outputId, { cookie })).status,
      ),
    );
    await capture("revoked", inbox);
    if (verifyReading) {
      for (const tail of [
        "/files?file=" + first.outputId,
        "/documents?knowledge=" + note,
        "/activity",
      ]) {
        await inbox.goto(project + tail);
        await inbox.getByText("项目不存在或不可访问", { exact: false }).first().waitFor();
        assert.doesNotMatch(
          await inbox.locator("body").innerText(),
          /跨月周报的日期约定|跨月日期范围|weekly\.csv|首次交付/,
        );
      }
      console.log("revocation checked on all three routes");
    }
    writeFileSync(
      path.join(out, "journey.json"),
      JSON.stringify(
        {
          scope: ref,
          adapter: "deterministic test host",
          bots: { discussion: room.discussion, dispatch: room.dispatch, agent: room.agent },
          session: room.session,
          question: question.id,
          answer: reply.id,
          first: { run: firstRun.id, ...first },
          request: request.id,
          second: { run: nextRun.id, ...next },
          submission: submission.id,
          review: review.id,
          verdict: review.data.verdict,
          note,
          accessRevoked: true,
        },
        null,
        2,
      ) + "\n",
    );
  } catch (err) {
    console.log("Owner", (await page.locator("body").innerText()).slice(-850));
    console.log("Inbox", (await inbox.locator("body").innerText()).slice(-280));
    await capture("debug");
    throw err;
  } finally {
    await owner.close();
    await reviewer.close();
    await room.close();
  }
}
await withDatabase(pm, (create) =>
  withWorkspace(
    create,
    pm,
    roots,
    { projects: weekly && process.env.WB_PLANNING ? 6 : 2, tasksPerProject: weekly ? 0 : 1 },
    async (state) => {
      const { fixture: f, workspace, origin } = state;
      const browser = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
      const board = await weekly?.weeklyBoard(state, roots);
      try {
        if (weekly) {
          if (!process.env.WB_QUICK)
            await weekly.createWeekly({
              browser,
              state,
              roots,
              build: current,
              width: 390,
              confirm: false,
            });
          await weekly.createWeekly({ browser, state, roots, build: current });
        } else {
          const file = path.join(f.coreRoot, workspace, "work-items", taskId + ".md");
          writeFileSync(
            file,
            readFileSync(file, "utf8").split("# ")[0] +
              "# 周报导出支持跨月日期范围\n\n## 验收标准\n\n" +
              criteria.map((x) => "- [ ] " + x).join("\n") +
              "\n",
          );
        }
        if (weekly && process.env.WB_PLANNING) {
          const { prepareDelivery } = await import("./weekly-planning.mjs");
          await prepareDelivery(browser, state, roots);
        }
        const base = "/api/v1/workspaces/" + workspace;
        const task = async () => (await f.request(base + "/entities/" + taskId)).body;
        const revision = (await task()).data.sourceRevision;
        assert.ok(revision);
        assert.deepEqual(
          (await task()).data.acceptanceCriteria.map((c) => c.text),
          criteria,
        );
        const project = origin + "/pm/" + workspace + "/projects/" + projectId;
        if (current && !process.env.WB_READER_ONLY)
          return await runFlow(state, browser, task, revision, project, base, board);
        const first = await publish(f, browser, revision, false);
        const link =
          project + "/workbench?task=" + taskId + "&display=" + first.post + "&version=1";
        for (const [side, build] of [
          ["before", original],
          ["after", current],
        ]) {
          if (build)
            for (const width of [390, 1440])
              await compare(browser, state, link, build, side, width);
        }
        if (current) {
          const next = await publish(f, browser, revision, true);
          const context = await browser.newContext({
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
            colorScheme: "light",
          });
          await context.addCookies([state.cookie]);
          const page = await context.newPage();
          page.setDefaultTimeout(30000);
          await context.route("**/*", (route) => route.continue());
          await checkRework(
            page,
            (text) => page.getByText(text).first().waitFor(),
            (name) => capturePage(page, name),
            link.replace(first.post, next.post),
            first,
          );
          await context.close();
        }
      } finally {
        board?.close();
        await browser.close();
      }
    },
  ),
);
