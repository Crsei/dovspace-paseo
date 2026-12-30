// Isolated PM and PostgreSQL. Only loopback tasks and test users, no operator profile.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { projectId, taskId, target } from "./weekly-fixture.mjs";

const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const roots = { pm: "", paseo: "" };
const out = path.resolve(process.env.WB_OUT ?? "artifacts/feedback");
const cases = (process.env.WB_CASES ?? "feedback,rules,repair").split(",");
const builds = [
  ["before", process.env.WB_ORIGINAL],
  ["after", process.env.WB_CURRENT],
].filter(([, dir]) => dir);
assert.ok(builds.length);
mkdirSync(out, { recursive: true });
async function setup({ fixture: f, workspace, origin, cookie }) {
  const file = path.join(f.coreRoot, workspace, "work-items", taskId + ".md");
  writeFileSync(
    file,
    readFileSync(file, "utf8").split("# ")[0] +
      "# 周报导出按钮文案错误\n\n周报页面的导出按钮应显示「导出周报」。\n\n## 验收标准\n\n- [ ] 导出按钮显示正确文案\n- [ ] 保留原有功能\n",
  );
  const base = "/api/v1/workspaces/" + workspace;
  const task = (await f.request(base + "/entities/" + taskId)).body;
  assert.ok(task.data.sourceRevision);
  const project = origin + "/pm/" + workspace + "/projects/" + projectId;
  const text = "导出周抱";
  const { upload } = await f.command(
    "StageUpload",
    {
      contentBase64: Buffer.from(text).toString("base64"),
      fileName: "ui-copy.txt",
      mediaType: "text/plain",
    },
    { extra: { projectId } },
  );
  const { artifactVersion } = await f.command(
    "RegisterArtifact",
    { uploadId: upload.id, title: "周报按钮 · 原文案", kind: "document" },
    { extra: { projectId, expectedVersions: { [upload.id]: upload.version } } },
  );
  const quote =
    "Bots · " +
    workspace +
    "/" +
    projectId +
    "/" +
    taskId +
    "/" +
    "b".repeat(64) +
    ".7\n> 周报页面的按钮显示成了「导出周抱」。";
  const items = [];
  for (const content of [
    quote,
    quote,
    "导出周报的按钮有错别字，移动端也能复现。 [原文案](pm-attachment:" + artifactVersion.id + ")",
  ]) {
    items.push(await f.command("CreateTaskComment", { content }, { extra: target }));
  }
  const reviewer = await f.member("独立复验员");
  const grant = await f.command("SetWorkspaceMember", {
    userId: reviewer.user.id,
    capabilities: [
      "domain.read",
      "intent.propose",
      "delivery.review",
      "delivery.write",
      "planning.edit",
    ],
    projectIds: [projectId, "PRJ-002"],
  });
  const [name, value] = reviewer.cookie.split("=");
  return {
    f,
    workspace,
    origin,
    project,
    cookie,
    base,
    items,
    grant,
    reviewer,
    reviewCookie: { ...cookie, name, value },
    taskUrl: project + "/entities/" + taskId,
    rulesUrl: origin + "/pm/" + workspace + "/settings/plugins?project=" + projectId,
  };
}
const button = (p, name) => p.getByRole("button", { name, exact: true }).first();
async function capture(env, browser, side, dir, width) {
  roots.pm = path.resolve(dir);
  const context = await browser.newContext({
    locale: "zh-CN",
    colorScheme: "light",
    viewport: { width, height: width === 390 ? 844 : 900 },
    timezoneId: "Asia/Shanghai",
    reducedMotion: "reduce",
  });
  await context.addCookies([env.cookie]);
  const p = await context.newPage();
  p.setDefaultTimeout(22000);
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  const shot = async (name, page = p) => {
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    const script = await page
      .locator('script[type=module][src*="assets/index-"]')
      .first()
      .getAttribute("src");
    assert.ok(readFileSync(path.join(dir, "index.html"), "utf8").includes(script));
    await page.screenshot({
      path: path.join(out, `${name}-${width}-${side}.png`),
      animations: "disabled",
    });
    console.log(name, width, side);
  };
  try {
    for (const name of cases) {
      await p.goto(name === "rules" ? env.rulesUrl : env.taskUrl);
      if (name === "rules") {
        await p.getByText("集成目录", { exact: true }).first().waitFor();
        if (side === "after") await rules(p, shot);
        else await shot(name);
      } else {
        const comments = p.getByTestId("task-comments");
        await comments
          .getByText(/移动端也能复现/)
          .first()
          .waitFor();
        await comments.evaluate((el) => el.scrollIntoView({ block: "start" }));
        if (side === "before") await shot(name);
        else if (name === "feedback") await feedback(p, shot, env);
        else if (name === "repair") await repair(p, shot, env, browser);
        else throw Error("Unexpected case");
      }
    }
    assert.deepEqual(errors, []);
  } catch (err) {
    console.log((await p.locator("body").innerText()).slice(-670), errors.slice(0, 2));
    await p.screenshot({ path: path.join(out, "error.png") });
    throw err;
  } finally {
    await context.close();
  }
}
async function run(create) {
  await withWorkspace(create, pm, roots, { projects: 2, tasksPerProject: 2 }, async (state) => {
    const env = await setup(state);
    const browser = await chromium.launch({ channel: "chrome" });
    try {
      for (const [side, dir] of builds)
        for (const width of [1440, 390]) await capture(env, browser, side, dir, width);
    } finally {
      await browser.close();
    }
  });
}
await withDatabase(pm, run);

async function align(locator) {
  await locator.evaluate((node) => node.scrollIntoView({ block: "start" }));
}
async function feedback(p, shot, env) {
  const editor = p.getByTestId("feedback-editor");
  await button(p, "整理反馈").click();
  const inputs = editor.getByRole("checkbox");
  for (let i = 0; i < 3; i++) await inputs.nth(i).check();
  await editor.getByText("2 条独立来源 · 合并 1 条重复投递").waitFor();
  await editor.getByLabel("影响版本").fill("v1.2");
  await align(editor);
  await shot("feedback");
  await button(editor, "拆出").first().click();
  await editor.getByText("问题 2 · 1", { exact: true }).waitFor();
  await editor.getByText("问题 1 · 1", { exact: true }).waitFor();
  await button(editor, "取消整理").click();
  assert.equal(await editor.count(), 0);
  const { f, base } = env;
  const get = async () =>
    (await f.request(base + "/tasks/" + taskId + "/comments?projectId=" + projectId)).body.items;
  assert.equal((await get()).length, 3);
  await button(p, "整理反馈").click();
  await editor.getByRole("checkbox").first().check();
  if (p.viewportSize().width === 1440) {
    await button(editor, "另建任务草稿").click();
    await p.waitForURL((url) => url.pathname.endsWith("/issues/new"));
    await p.waitForFunction(() =>
      [...document.querySelectorAll("textarea,input")].some((el) =>
        el.value.includes("周报导出按钮文案错误"),
      ),
    );
    assert.equal((await get()).length, 3);
    console.log("Native draft opened");
  } else {
    await button(editor, "关联已有任务").click();
    await button(editor, "确认发布关联").click();
    await editor.getByText(/已关联到/).waitFor();
    const rows = await get();
    assert.equal(rows.length, 4);
    const linked = rows.find((r) => r.content.startsWith("**反馈归并**"));
    assert.ok(linked.content.includes("#comment-" + env.items[0].id));
    assert.ok(!linked.content.includes("周抱"));
    console.log("Link confirmed without source text");
  }
}

async function rules(p, shot) {
  const writes = [];
  const inspect = (request) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method()))
      writes.push(request.method() + " " + new URL(request.url()).pathname);
  };
  await button(p, "规则观察").waitFor();
  await p.waitForTimeout(500);
  p.on("request", inspect);
  await button(p, "规则观察").click();
  const panel = p.getByTestId("rule-preview");
  await button(panel, "试跑规则").click();
  await panel.getByText("5 个样本 · 1 项分歧").waitFor();
  for (const reason of ["同一事件已处理", "敏感变更", "来源已撤权", "缺少原版或截图"])
    assert.ok((await panel.innerText()).includes(reason));
  await align(panel);
  await shot("rules");
  await panel.getByLabel("只看分歧").check();
  assert.equal(
    await panel
      .locator("strong:visible")
      .filter({ hasText: /EV-2 ·/ })
      .count(),
    0,
  );
  await panel.getByRole("combobox").selectOption("1");
  await button(panel, "重新试跑").click();
  await panel.getByText("5 个样本 · 0 项分歧").waitFor();
  await align(panel);
  await shot("replay");
  await panel.locator("summary").click();
  await panel.getByLabel("脱敏事件").fill('[{"text":"unredacted"}]');
  assert.equal(await button(panel, "试跑规则").isDisabled(), true);
  p.off("request", inspect);
  assert.deepEqual(writes, []);
  console.log("No writes while replaying");
}

async function repair(p, shot, env, browser) {
  const panel = p.getByTestId("copy-repair");
  await button(p, "文案修复").click();
  const input = panel.getByLabel("修正后的文案");
  await input.fill("授权管理");
  assert.ok(await button(panel, "生成修复预览").isDisabled());
  await input.fill("导出周报");
  await button(panel, "生成修复预览").click();
  const approve = panel.getByRole("checkbox");
  await approve.check();
  await align(panel);
  await shot("repair");
  if (p.viewportSize().width === 1440) {
    await button(panel, "返回编辑").click();
    assert.equal(await input.inputValue(), "导出周报");
    return;
  }
  const counts = {};
  let lost = false;
  await p.route("**/commands", async (route) => {
    const request = route.request().postDataJSON();
    const name = request.commandType;
    counts[name] = (counts[name] ?? 0) + 1;
    if (name === "RegisterArtifact" && !lost) {
      const response = await route.fetch();
      assert.equal(response.status(), 200);
      lost = true;
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
  await button(panel, "确认修复并回传").click();
  await panel.getByText(/回传未确认/).waitFor();
  assert.ok(lost, "must reach RegisterArtifact");
  await button(panel, "核对原回执").click();
  await button(panel, "仅重试回传").click();
  await panel.getByText(/候选已回传/).waitFor();
  await panel.getByText("实施者不能复验自己的修正。").waitFor();
  await align(panel);
  await shot("candidate");
  assert.deepEqual(counts, { StageUpload: 3, RegisterArtifact: 3, RecordEvidence: 1 });
  await p.reload();
  await button(p, "文案修复").click();
  await panel.getByText(/候选已回传/).waitFor();
  assert.equal(await button(panel, "确认修复并回传").count(), 0);
  const ctx = await browser.newContext({
    locale: "zh-CN",
    viewport: { width: 1440, height: 900 },
    colorScheme: "light",
  });
  try {
    await ctx.addCookies([env.reviewCookie]);
    const q = await ctx.newPage();
    q.setDefaultTimeout(15000);
    await q.goto(env.taskUrl);
    await button(q, "文案修复").click();
    const verify = q.getByTestId("copy-repair");
    try {
      const verdict = process.env.WB_RETURN ? "wording" : "matches";
      await verify.getByLabel("复验结论").selectOption(verdict);
      await verify.getByRole("checkbox").check();
      await align(verify);
      for (const width of [1440, 390]) {
        await q.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await align(verify);
        await q.waitForTimeout(300);
        await q.screenshot({
          path: path.join(out, "review-" + width + "-after.png"),
          animations: "disabled",
        });
      }
      if (process.env.WB_ORIGINAL) await originalReview(browser, env);
      await button(verify, "记录复验").click();
      const message = process.env.WB_RETURN ? /退回原作者 · 待重新提交/ : /独立复验通过/;
      await verify.getByText(message).waitFor();
      await p.reload();
      await button(p, "文案修复").click();
      await panel.getByText(message).waitFor();
      await align(panel);
      await shot(process.env.WB_RETURN ? "returned" : "verified");
      console.log("Independent verdict", verdict, counts);
      await checkRevocation(q, env, verify);
      writeFileSync(
        path.join(out, "counts-" + verdict + ".json"),
        JSON.stringify(counts, null, 2) + "\n",
      );
    } catch (err) {
      console.log("Review browser:", (await q.locator("body").innerText()).slice(-510));
      throw err;
    }
  } finally {
    await ctx.close();
  }
}

async function originalReview(browser, env) {
  const context = await browser.newContext({
    locale: "zh-CN",
    colorScheme: "light",
    timezoneId: "Asia/Shanghai",
  });
  await context.addCookies([env.reviewCookie]);
  const current = roots.pm;
  const page = await context.newPage();
  try {
    roots.pm = path.resolve(process.env.WB_ORIGINAL);
    await page.goto(env.taskUrl);
    const discussion = page.getByTestId("task-comments");
    await discussion
      .getByText(/移动端也能复现/)
      .first()
      .waitFor();
    const script = await page
      .locator('script[type=module][src*="assets/index-"]')
      .first()
      .getAttribute("src");
    assert.ok(readFileSync(path.join(roots.pm, "index.html"), "utf8").includes(script));
    assert.equal(await button(page, "文案修复").count(), 0);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await align(discussion);
      await page.waitForTimeout(400);
      await page.screenshot({
        path: path.join(out, "review-" + width + "-before.png"),
        animations: "disabled",
      });
    }
  } finally {
    roots.pm = current;
    await context.close();
  }
}
async function checkRevocation(page, env, panel) {
  const { f, reviewer, grant, base } = env;
  await button(page, "整理反馈").click();
  const selection = page.getByTestId("feedback-editor");
  const boxes = selection.getByRole("checkbox");
  for (let i = 0; i < 3; i++) await boxes.nth(i).check();
  await selection
    .getByText(/2 条独立来源/)
    .first()
    .waitFor();
  const item = env.items[2];
  await f.command(
    "DeleteTaskComment",
    { commentId: item.id },
    { extra: { ...target, expectedVersions: { [item.id]: item.version } } },
  );
  await button(page, "刷新评论").click();
  await selection
    .getByText(/1 条独立来源/)
    .first()
    .waitFor();
  assert.equal(await panel.count(), 0);
  assert.doesNotMatch(await selection.innerText(), /移动端也能复现/);
  await f.command(
    "SetWorkspaceMember",
    { userId: reviewer.user.id, capabilities: ["domain.read"], projectIds: ["PRJ-002"] },
    { extra: { expectedVersions: { [reviewer.user.id]: grant.version } } },
  );
  await page.reload();
  await page.getByText("项目不存在或不可访问", { exact: false }).first().waitFor();
  assert.equal(await selection.count(), 0);
  assert.doesNotMatch(await page.locator("body").innerText(), /周抱|移动端也能复现|独立复验通过/);
  const access = await f.request(base + "/tasks/" + taskId + "/comments?projectId=" + projectId, {
    cookie: reviewer.cookie,
  });
  assert.ok([403, 404].includes(access.status));
  await page.screenshot({ path: path.join(out, "revoked.png"), animations: "disabled" });
  console.log("Source count reduced. Revoked access", access.status);
}
