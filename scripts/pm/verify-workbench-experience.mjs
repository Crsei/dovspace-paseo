// Runs on disposable PM data only. Both builds see exactly the same task and file versions.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";
import { taskId, projectId, criteria, publish } from "./weekly-fixture.mjs";

const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const dir = path.resolve(process.env.WB_OUT ?? "artifacts/workbench-production");
const build = process.env.WB_CURRENT ?? path.join(pm, "apps/web/dist");
const stages = process.argv.slice(2);
const roots = { pm: build, paseo: process.env.WB_PASEO };
const results = [];
mkdirSync(dir, { recursive: true });
await withDatabase(pm, (create) =>
  withWorkspace(
    create,
    pm,
    roots,
    { projects: 2, tasksPerProject: stages.includes("collections") ? 6 : 1 },
    verify,
  ),
);

async function verify(state) {
  const { fixture: f, origin, workspace, cookie } = state;
  const base = "/api/v1/workspaces/" + workspace;
  const file = path.join(f.coreRoot, workspace, "work-items", taskId + ".md");
  writeFileSync(
    file,
    readFileSync(file, "utf8").split("# ")[0] +
      "# 周报导出支持跨月日期范围，核对首尾日期与 CSV 内容\n\n## 验收标准\n\n" +
      criteria.map((t) => "- [ ] " + t).join("\n") +
      "\n",
  );
  const record = (await f.request(base + "/entities/" + taskId)).body;
  const revision = record.data.sourceRevision;
  assert.deepEqual(
    record.data.acceptanceCriteria.map((c) => c.text),
    criteria,
  );
  const browser = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
  try {
    const first = await publish(f, browser, revision, false, {
      observeClicks: stages.includes("panels"),
    });
    const project = origin + "/pm/" + workspace + "/projects/" + projectId;
    const recent = project + "/workbench?view=recent";
    const link = recent + "&task=" + taskId + "&display=" + first.post + "&version=1";
    async function visit(
      { width, side = "after", lang = "zh-CN", dark = false, embedded = false, stage = "p01" },
      run,
    ) {
      roots.pm = side === "before" ? process.env.WB_ORIGINAL : build;
      const context = await browser.newContext({
        viewport: { width, height: width === 390 ? 844 : 900 },
        hasTouch: width === 390,
        isMobile: stage === "collections" && width === 390,
        locale: lang,
        timezoneId: "Asia/Shanghai",
        colorScheme: dark ? "dark" : "light",
        reducedMotion: "reduce",
      });
      await context.addCookies([cookie]);
      if (dark)
        await context.addInitScript(() => {
          if (location.protocol !== "http:") return;
          for (const key of ["pm.device-preferences.v1", "pm.display-preferences.v1"])
            localStorage.setItem(
              key,
              JSON.stringify({ locale: "en", theme: "dark", font: "inter", accent: "indigo" }),
            );
        });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message.slice(0, 160)));
      page.setDefaultTimeout(22000);
      page.setDefaultNavigationTimeout(65000);
      const screen = embedded ? page.frameLocator("iframe[data-pm-theme=paseo]").first() : page;
      const go = async (url) =>
        page.goto(
          embedded
            ? origin + "/project-management?pmPath=" + encodeURIComponent(url.slice(origin.length))
            : url,
          { waitUntil: "domcontentloaded" },
        );
      const shot = async (name) => {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(320);
        const extra = await screen
          .locator("body")
          .evaluate((el) => el.scrollWidth - el.ownerDocument.documentElement.clientWidth);
        assert.ok(extra <= 1, "overflow " + extra);
        const key = [stage, name, width, side].join("-");
        await page.screenshot({ path: path.join(dir, key + ".png"), animations: "disabled" });
        results.push(key);
        console.log(key);
      };
      try {
        await run({
          context,
          page,
          screen,
          go,
          shot,
          button: (name) => screen.getByRole("button", { name, exact: true }).first(),
        });
        assert.deepEqual(errors, []);
      } catch (e) {
        console.log(errors, (await page.locator("body").innerText()).slice(-410));
        await page.screenshot({ path: path.join(dir, "error-" + stage + ".png") });
        throw e;
      } finally {
        await context.close();
      }
    }
    await checkCollections(visit, recent, link);
    await checkAppPanels({ visit, f, browser, revision, recent, link });
    if (stages.includes("timing")) {
      assert(process.env.WB_ORIGINAL, "Provide the matching baseline build.");
      await compareReader(visit, recent, first.post);
    }
    if (stages.includes("p01")) {
      for (const width of [1440, 390])
        for (const side of process.env.WB_ORIGINAL ? ["before", "after"] : ["after"]) {
          await visit({ width, side }, async ({ page, screen, go, shot, button }) => {
            await go(recent);
            const anchor = screen.locator('[data-wb-key="release:' + first.post + ':1"]');
            await anchor.waitFor();
            await shot("gallery");
            if (side === "after") {
              const preview = screen.getByRole("button", { name: /完整预览 · 跨月周报/ }).first();
              if (width === 390) await preview.tap();
              else await preview.hover();
              await screen
                .getByRole("button", { name: /打开本版/ })
                .first()
                .waitFor();
              await shot("preview");
              await page.keyboard.press("Escape");
              await page.mouse.move(1, 1);
            }
            await anchor.click();
            await screen.locator("dialog iframe[title='weekly.html']").waitFor();
            if (side === "after")
              await screen.locator('dialog iframe[sandbox="allow-scripts"]').waitFor();
            await shot("reader");
            if (side === "before") return;
            await openActions(screen);
            const taskRef = screen.locator("[data-wb-task] button").first();
            if (width === 390) await taskRef.tap();
            else await taskRef.hover();
            await screen
              .getByText(criteria[1], { exact: true })
              .filter({ visible: true })
              .first()
              .waitFor();
            await shot("task");
            await page.mouse.move(1, 1);
            await page.keyboard.press("Escape");
            if (width === 1440) {
              await taskRef.focus();
              await page.keyboard.press("Tab");
              await page.keyboard.press("Shift+Tab");
              await screen
                .getByText(criteria[1], { exact: true })
                .filter({ visible: true })
                .first()
                .waitFor();
              await page.keyboard.press("Escape");
            }
            if (width === 390) {
              await page.waitForTimeout(360);
              await openActions(screen);
            }
            assert.match(
              await screen.locator("[data-wb-task] a").first().getAttribute("href"),
              /entities\/TASK-001/,
            );
            await button("说明").click();
            await screen
              .getByText("选择起止日期，导出周报后核对首尾两天的明细。", { exact: false })
              .first()
              .waitFor();
            await button("关闭面板").click();
            await screen.locator('dialog iframe[sandbox="allow-scripts"]').waitFor();
          });
        }
    }
    if (stages.includes("p02"))
      for (const width of [1440, 390]) {
        await visit({ width, stage: "p02" }, async ({ screen, go, shot }) => {
          await go(recent);
          await openActions(screen);
          await screen.locator("[data-create-display]:visible").first().click();
          const form = screen.locator("[data-composer]");
          await form.locator('iframe[title="weekly.html"]').waitFor();
          await shot("match");
          const types = form.locator("select").nth(1);
          await types.selectOption("compare");
          await form.getByText(/同场景/).waitFor();
          await shot("missing");
          await types.selectOption("table");
          await form.getByLabel("分类", { exact: true }).fill("岗位");
          await form.getByLabel("指标", { exact: true }).fill("工时");
          await form.getByLabel("单位", { exact: true }).fill("h");
          await form.getByLabel("名称", { exact: true }).fill("产品");
          await form.getByLabel("数值", { exact: true }).fill("6");
          await form.locator(".task-display-interactive").waitFor();
          await form.getByRole("button", { name: "导入 Agent 数据" }).click();
          await form.locator("[data-material]").fill(
            JSON.stringify({
              category: "岗位",
              metric: "工时",
              unit: "h",
              rows: [
                ["产品", 6],
                ["开发", 9],
                ["复核", 3],
              ],
            }),
          );
          await form.locator(".task-display-interactive").waitFor();
          await form.locator(".task-display-interactive").scrollIntoViewIfNeeded();
          await shot("draft");
          await form.locator("[data-material]").fill('{"revision":"wrong"}');
          await form.locator('[role="alert"]').waitFor();
          assert.equal(await form.locator(".task-display-interactive").count(), 0);
        });
      }
    // Exercise settings while the original release is still current. P0.3 and P1.1 publish later versions.
    if (stages.includes("p2"))
      for (const width of [1440, 390]) {
        await visit({ width, stage: "p2" }, async ({ screen, page, go, shot, button }) => {
          const settings = screen.locator("[data-pilot]");
          const open = async () => {
            await openActions(screen);
            await screen.locator("[data-create-display]:visible").first().click();
            await settings.locator("summary").click();
          };
          await go(link);
          await open();
          const opt = screen.getByLabel("记录本项目的本地统计");
          assert.equal(await opt.isChecked(), false);
          await opt.check();
          await settings.getByText("选型不符", { exact: true }).last().click();
          await button("关闭草稿").click();
          await closeDrawer(screen);
          await button("全屏查看").click();
          await button("退出全屏").click();
          await screen.locator('dialog iframe[sandbox="allow-scripts"]').waitFor();
          await open();
          await settings.getByText(/ms · n=1/).waitFor();
          await shot("metrics");
          await screen.getByLabel("打开成果优先体验").uncheck();
          await screen.getByLabel("启用展示生成器").uncheck();
          await screen.getByText(/生成器已停用/).waitFor();
          await shot("disable");
          await page.keyboard.press("Escape");
          await go(link);
          await screen.locator('dialog iframe[sandbox="allow-scripts"]').waitFor();
          await shot("fallback");
          await open();
          const snapshot = await page.evaluate(() =>
            Object.keys(localStorage)
              .filter((k) => k.includes("workbench:pilot:1"))
              .map((k) => localStorage.getItem(k)),
          );
          assert.equal(snapshot.length, 1);
          assert.doesNotMatch(snapshot[0], /TASK-|跨月周报|weekly|\\.html|@|sourceRevision/);
          await screen.getByLabel("打开成果优先体验").check();
          await screen.getByLabel("启用展示生成器").check();
          if (!(await settings.locator("button").first().isVisible()))
            await settings.locator("summary").click();
          await button("清空统计").click();
          await settings.getByText(/暂无样本/).waitFor();
          await opt.uncheck();
        });
      }
    if (stages.includes("p03"))
      for (const width of [1440, 390]) {
        await visit({ width, stage: "p03" }, async ({ page, screen, go, shot, button }) => {
          await go(recent);
          await openActions(screen);
          await screen.locator("[data-create-display]:visible").first().click();
          const form = screen.locator("[data-composer]");
          const title = "周报 · " + width + " · 确认发布";
          await form.getByLabel("发布标题").fill(title);
          if (width === 390) {
            await form.locator("input[type=file]").setInputFiles({
              name: "fresh.html",
              mimeType: "text/html",
              buffer: Buffer.from(
                '<h1>已核对的修复版</h1><button onclick="this.textContent=123">预览</button>',
              ),
            });
            await form.locator("iframe[title='静态预览']").waitFor();
          }
          const sent = [];
          await page.route("**/commands", async (route) => {
            const type = route.request().postDataJSON().commandType;
            sent.push(type);
            if (width !== 1440 || type !== "CreateTaskComment") return route.continue();
            const reply = await route.fetch();
            assert.equal(reply.status(), 200);
            await route.abort("failed");
          });
          await button("核对发布").click();
          await shot("confirm");
          assert.equal(sent.length, 0);
          await button("确认发布").click();
          if (width === 1440) {
            await button("核对原请求").waitFor();
            await shot("unknown");
            await button("核对原请求").click();
          }
          await form.locator("[data-published]").waitFor();
          const post = await form.locator("[data-published]").getAttribute("data-published");
          await shot("readback");
          assert.deepEqual(
            sent,
            width === 390
              ? ["StageUpload", "RegisterArtifact", "CreateTaskComment"]
              : ["CreateTaskComment"],
          );
          const thread = await f.request(
            base + "/tasks/" + taskId + "/comments?projectId=" + projectId + "&limit=100",
          );
          assert.equal(thread.body.items.filter((item) => item.content?.includes(title)).length, 1);
          await button("打开本版").click();
          await page.waitForURL((url) => url.searchParams.get("display") === post);
          await screen.locator('dialog iframe[sandbox="allow-scripts"]').waitFor();
          await shot("posted");
        });
      }
    if (stages.includes("p11"))
      for (const width of [1440, 390]) {
        await visit({ width, stage: "p11" }, async ({ page, screen, go, shot, button }) => {
          await go(recent);
          await openActions(screen);
          await screen.locator("[data-create-display]:visible").first().click();
          const form = screen.locator("[data-composer]");
          await form.getByLabel("发布标题").fill("周报交付 · 接口与验收");
          const cases = {
            perf: {
              metric: "首条可操作",
              unit: "ms",
              before: { condition: "Chrome 1440", values: [5360, 5200, 5250] },
              after: { condition: "Chrome 1440", values: [2850, 2910, 3010] },
            },
            timeline: {
              events: [
                { time: "09:00", role: "开发", event: "交付初版" },
                { time: "09:30", role: "测试", event: "发现漏日" },
                { time: "10:00", role: "开发", event: "修正跨月边界" },
              ],
            },
            graph: {
              nodes: [
                { id: "ui", label: "报告页", detail: "用户选择日期" },
                { id: "api", label: "筛选接口", detail: "校验首尾日期" },
                { id: "csv", label: "导出文件", detail: "核对 3 月 1 日" },
              ],
              edges: [
                ["ui", "api"],
                ["api", "csv"],
              ],
            },
            api: {
              method: "GET",
              path: "/weekly",
              cases: [
                { input: "month=2", status: 200, output: "2 月周报" },
                { input: "month=13", status: 400, output: "无效月份" },
              ],
            },
          };
          for (const [kind, data] of Object.entries(cases)) {
            await form.locator("select").nth(1).selectOption(kind);
            await form.getByRole("button", { name: "导入 Agent 数据" }).click();
            const source = form.locator("[data-material]");
            await source.fill(JSON.stringify(data));
            const preview = form.locator(
              kind === "api" ? "[data-local-replay]" : ".task-display-interactive",
            );
            await preview.waitFor();
            assert.doesNotMatch(await form.innerText(), /<!--experience\/1|```dovspace-replay/);
            await preview.scrollIntoViewIfNeeded();
            if (kind === "api") {
              let external = 0;
              page.on("request", (req) => {
                if (new URL(req.url()).pathname === "/weekly") external++;
              });
              await preview.locator("select").selectOption("month=13");
              await button("本地重放").click();
              await preview.getByText("HTTP 400").waitFor();
              assert.equal(external, 0);
            }
            if (kind === "perf") {
              await preview.getByText("5250", { exact: true }).first().waitFor();
              await preview.getByText("样本 / Samples").click();
              await preview.getByText("5360", { exact: true }).first().waitFor();
              await preview.getByText("P50", { exact: true }).first().click();
            }
            await form.getByRole("button", { name: "返回表单" }).click();
            await preview.scrollIntoViewIfNeeded();
            await shot(kind);
          }
          await button("核对发布").click();
          await button("确认发布").click();
          await form.locator("[data-published]").waitFor();
          await button("打开本版").click();
          await screen.getByLabel("请求参数").fill("month=2");
          await button("本地重放").click();
          await screen
            .locator("[data-local-replay]")
            .getByText("HTTP 200", { exact: true })
            .waitFor();
          await shot("experience");
          await openActions(screen);
          await button("说明").click();
          await button("关闭面板").click();
          await closeDrawer(screen);
          await screen
            .locator("[data-local-replay]")
            .getByText("HTTP 200", { exact: true })
            .waitFor();
        });
      }
    if (stages.includes("p12")) {
      const combinations = [];
      for (const embedded of [false, true]) {
        for (const width of [1440, 390])
          combinations.push({ embedded, width, dark: false }, { embedded, width, dark: true });
      }
      for (const { embedded, width, dark } of combinations) {
        const lang = dark ? "en-US" : "zh-CN";
        await visit(
          { width, stage: "p12", embedded, dark, lang },
          async ({ page, screen, go, shot }) => {
            await go(link);
            const task = screen.locator("[data-wb-task] button").first();

            const host = screen.locator('dialog iframe[title="weekly.html"]:visible');
            await host.waitFor();
            const locale = await screen.locator("html").getAttribute("lang");
            const style = await screen.locator("html").evaluate((node) => ({
              theme: node.dataset.theme,
              bg: getComputedStyle(node).getPropertyValue("--background"),
            }));
            console.log(embedded ? "embed" : "web", lang, locale, style);
            await shot((embedded ? "embedded" : "pm") + "-" + (dark ? "dark" : "light"));
            await openActions(screen);
            await task.waitFor();
            if (width === 390) await task.tap();
            else {
              await task.focus();
              await page.keyboard.press("Tab");
              await page.keyboard.press("Shift+Tab");
            }
            await screen
              .getByText(criteria[1], { exact: true })
              .filter({ visible: true })
              .first()
              .waitFor();
            await page.keyboard.press("Escape");
            if (width === 390) {
              await page.waitForTimeout(360);
              await openActions(screen);
            }
            assert.match(
              await screen.locator("[data-wb-task] a").first().getAttribute("href"),
              /entities\/TASK-001/,
            );
            await closeDrawer(screen);
            await screen
              .getByRole("button", { name: /全屏查看|Full screen/i })
              .first()
              .click();
            await host.waitFor();
            await page.keyboard.press("Escape");
            await closeDrawer(screen);
            await screen
              .getByRole("button", { name: /全屏查看|Full screen/i })
              .first()
              .waitFor();
          },
        );
      }
    }
    if (stages.includes("electron")) {
      const main = fileURLToPath(new URL("./workbench-electron.cjs", import.meta.url));
      const shot = path.join(dir, "p12-electron-1440-after.png");
      await new Promise((resolve, reject) => {
        const child = execFile(
          process.env.WB_ELECTRON,
          [
            "--no-sandbox",
            "--disable-gpu",
            "--no-proxy-server",
            "--user-data-dir=" + path.join(path.dirname(f.coreRoot), "desktop"),
            main,
          ],
          { timeout: 80000 },
          (err, stdout, stderr) => {
            if (err) {
              console.error(stderr.slice(-500));
              reject(err);
              return;
            }
            console.log(stdout.trim());
            resolve();
          },
        );
        child.stdin.end(JSON.stringify({ cookie, link, shot }));
      });
      results.push("p12-electron-1440-after");
    }
    writeFileSync(
      path.join(dir, stages.join("-") + ".json"),
      JSON.stringify({ chrome: browser.version(), results }, null, 2) + "\n",
    );
  } finally {
    await browser.close();
  }
}

async function openActions(screen) {
  const panel = screen.locator("[data-wb-actions-panel]:visible");
  if (!(await panel.isVisible()))
    await screen
      .getByRole("button", { name: /任务与工具|Task and tools/ })
      .first()
      .click();
  await panel.waitFor();
}

async function checkAppPanels({ visit, f, browser, revision, recent, link }) {
  if (!stages.includes("panels")) return;
  const second = await publish(f, browser, revision, true, { edit: true });
  const next = recent + "&task=" + taskId + "&display=" + second.post + "&version=2";
  await f.command(
    "CreateTaskComment",
    {
      content: [
        "```pm-display markdown 周报工具 · 样例",
        "[初版](" + link + ")",
        "[复验](" + next + ")",
        "```",
      ].join("\n"),
    },
    { extra: { projectId, targetId: taskId } },
  );

  for (const width of [1440, 390]) {
    await visit({ width, stage: "panels" }, async ({ page, go, shot, button }) => {
      const host = page.locator('dialog iframe[title="weekly.html"][sandbox="allow-scripts"]');
      const tools = page.locator("[data-wb-actions-panel]:visible");
      const directory = page.locator("[data-wb-rail]:visible");
      const size = () => host.evaluate((node) => node.clientWidth);
      const closed = async () => {
        await host.waitFor();
        await button("打开目录").waitFor();
        await button("任务与工具").waitFor();
        assert.equal(await tools.count(), 0);
        assert.equal(await directory.count(), 0);
      };
      // Observe the weekly fixture from the host. Chrome can display a
      // sandboxed srcdoc without attaching its inner Playwright frame.
      await page.addInitScript(() => {
        window.addEventListener("message", ({ data }) => {
          if (data?.type === "weekly-fixture")
            document.documentElement.dataset.weekly = JSON.stringify(data);
        });
      });
      await go(link + "&section=live");
      await closed();
      const full = await size();
      const frame = await host.elementHandle();
      const sample = page.locator("html[data-weekly]");
      const current = async () => JSON.parse(await sample.getAttribute("data-weekly"));
      await shot("initial");
      const { point, output } = await current();
      assert.equal(output, "");
      const box = await frame.boundingBox();
      const scale = box.width / full;
      await page.mouse.click(box.x + point[0] * scale, box.y + point[1] * scale);
      await page.locator('html[data-weekly*="2024-02-29"]').waitFor({ state: "attached" });
      const exported = (await current()).output;
      await button("打开目录").click();
      await directory.waitFor();
      if (width === 390) {
        await page.keyboard.press("Escape");
        await directory.waitFor({ state: "hidden" });
      } else {
        assert((await size()) < full);
      }
      await openActions(page);
      await shot("tools");
      if (width === 390) {
        await closeDrawer(page);
      } else {
        const narrow = await size();
        await button("收起目录").click();
        assert((await size()) > narrow);
        await button("收起右侧栏").click();
      }
      await closed();
      assert.equal(await size(), full);
      assert(await frame.evaluate((el) => el.isConnected));
      assert.equal((await current()).output, exported);
      await button("打开目录").click();
      const other = page.locator(
        '[data-wb-key^="folder:"][data-wb-key$=":' + second.post + '"]:visible',
      );
      await other.click();
      await button("确认切换").click();
      await page.waitForURL((url) => url.searchParams.get("display") === second.post);
      await closed();
      await go(next + "&section=preview&block=notes");
      await host.waitFor();
      await button("关闭面板").waitFor();
      assert.equal(await directory.count(), 0);
      await button("关闭面板").click();
      await closed();
      if (width === 1440) {
        await go(next.replace("&version=2", "&version=1"));
        await button("收起目录").waitFor();
        await tools.waitFor();
        await page.getByText("首版记录，仅核对采集条件。", { exact: false }).first().waitFor();
        assert.equal(await host.count(), 0);
        await shot("document");
      }
    });
  }
}

async function closeDrawer(screen) {
  const sheet = screen.locator('[role="dialog"]:has([data-wb-actions-panel])');
  if (await sheet.count()) {
    await sheet
      .getByRole("button", { name: /关闭|Close/ })
      .first()
      .click();
    await sheet.waitFor({ state: "hidden" });
  }
}

async function runWeeklyExample(page, button) {
  const host = page.locator('dialog iframe[title="weekly.html"][sandbox="allow-scripts"]:visible');
  await host.waitFor();
  const app = host.contentFrame().frameLocator('iframe[sandbox="allow-scripts"]');
  // Reattach only to a disposable fixture before any input.
  for (let attempt = 0; attempt < 4; attempt++) {
    if (
      await app
        .locator("#from")
        .waitFor({ timeout: 3000 })
        .then(
          () => true,
          () => false,
        )
    )
      return app;
    await openActions(page);
    await button("重新加载应用").click();
    await closeDrawer(page);
  }
  assert.fail("Cannot attach to the running weekly example");
}

async function checkCollections(visit, recent, link) {
  if (!stages.includes("collections")) return;
  for (const width of [1920, 390]) {
    if (process.env.WB_ORIGINAL) {
      await visit({ width, stage: "collections", side: "before" }, async ({ go, shot, button }) => {
        await go(link);
        await button("全屏查看").waitFor();
        await shot("reader");
        await button("全屏查看").click();
        await shot("fullscreen");
      });
    }
    await visit({ width, stage: "collections" }, async ({ page, go, shot, button }) => {
      await go(recent);
      const personal = page.getByRole("region", { name: "项目与对话" });
      const actions = page.locator("[data-wb-actions=release]:visible").first();
      const edit = (name) => actions.getByRole("button", { name, exact: true });
      const group = page.getByLabel("项目文件夹名称", { exact: true });
      await edit("喜欢").click();
      await edit("加入项目文件夹").click();
      await group.fill("本周演示");
      await button("创建并加入").click();
      assert.equal(await edit("置顶").count(), 0);
      assert.equal(new URL(page.url()).searchParams.has("task"), false);
      await page.reload({ waitUntil: "domcontentloaded" });
      await edit("取消喜欢").waitFor();
      if (width === 390) await button("打开目录").click();
      await button("管理项目文件夹 · 本周演示").click();
      await group.fill("发布演示");
      await group.press("Enter");
      await button("发布演示").click();
      await shot("group");
      await personal.locator('[data-wb-key^="saved:0:"]').click();
      await page.locator('dialog iframe[sandbox="allow-scripts"]').waitFor();
      for (const key of ["task", "display", "version"]) {
        assert.equal(
          new URL(page.url()).searchParams.get(key),
          new URL(link).searchParams.get(key),
        );
      }
      await shot("reader");
      const pan = page.locator("[data-wb-pan]").first();
      const size = () =>
        pan.evaluate((el) => [el.clientWidth, el.scrollWidth, el.firstElementChild.clientWidth]);
      if (width === 390) {
        const [visible, total, layout] = await size();
        assert.ok(total <= visible + 1 && layout <= visible + 1);
        await button("适宽").tap();
        assert.ok((await size())[2] >= 1000);
        await button("原始大小").tap();
        assert.equal((await size())[1], layout);
        await shot("actual");
        assert.deepEqual(await size(), [visible, total, layout]);
      } else {
        const article = page.locator("article:has(dialog[open])").last();
        const unused = await article.evaluate(
          (el) => el.clientWidth - el.querySelector("dialog").clientWidth,
        );
        assert.ok(unused <= 48, `unused reader width ${unused}`);
      }
      const app = await runWeeklyExample(page, button);
      await app.locator("#from").fill("2024-03-01");
      await button("全屏查看").click();
      await button("退出全屏").waitFor();
      await shot("fullscreen");
      const frame = await page.locator("dialog:modal iframe").boundingBox();
      assert.ok(frame.width >= width - 32 && frame.height > 640);
      assert.equal(await app.locator("#from").inputValue(), "2024-03-01");
      await page.keyboard.press("Escape");
      await button("全屏查看").waitFor();
      assert.equal(await app.locator("#from").inputValue(), "2024-03-01");
      await go(recent);
      if (width === 390) await button("打开目录").click();
      await button("管理项目文件夹 · 发布演示").click();
      await button("删除项目文件夹").click();
      await button("确认删除").click();
      await button("发布演示").waitFor({ state: "detached" });
      if (width === 390) await page.keyboard.press("Escape");
      await edit("取消喜欢").click();
      await edit("喜欢").waitFor();
      if (await page.getByTestId("unified-workbench").count()) {
        await go(recent.replace("view=recent", "view=all"));
        const rows = page.locator("li[data-task]");
        const task = rows.locator("[data-wb-actions=task]").last();
        await task.waitFor();
        const id = await rows.last().getAttribute("data-task");
        await task.getByLabel("置顶", { exact: true }).click();
        assert.equal(await rows.first().getAttribute("data-task"), id);
        await shot("tasks");
      }
    });
  }
}

// Use the same gallery link and verified file on both builds.
// Take the timestamps inside the page so Playwright polling does not inflate them.
async function compareReader(visit, recent, post) {
  const samples = [];
  for (const width of [1440, 390]) {
    const groups = { before: [], after: [] };
    for (let i = 0; i <= 20; i++) {
      for (const side of i % 2 ? ["after", "before"] : ["before", "after"]) {
        await visit({ width, side, stage: "timing" }, async ({ page, go }) => {
          await go(recent);
          const anchor = page.locator('[data-wb-key="release:' + post + ':1"]');
          await anchor.waitFor();
          await page.evaluate(() => document.fonts.ready);
          await anchor.evaluate((element) => {
            element.addEventListener("click", () => performance.mark("open-release"), {
              once: true,
              capture: true,
            });
          });
          await anchor.click();
          const time = await page.waitForFunction(() => {
            const frame = document.querySelector('dialog iframe[title="weekly.html"]');
            if (!frame?.getClientRects().length) return false;
            const start = performance.getEntriesByName("open-release")[0].startTime;
            return new Promise((resolve) =>
              requestAnimationFrame(() => resolve(Math.round(performance.now() - start))),
            );
          });
          if (i > 0) groups[side].push(await time.jsonValue());
        });
      }
    }
    for (const [side, values] of Object.entries(groups)) {
      const root = side === "before" ? process.env.WB_ORIGINAL : build;
      const html = createHash("sha256")
        .update(readFileSync(path.join(root, "index.html")))
        .digest("hex");
      const sorted = [...values].sort((a, b) => a - b);
      assert.equal(sorted.length, 20);
      const sample = {
        width,
        side,
        html,
        medianMs: (sorted[9] + sorted[10]) / 2,
        p95Ms: sorted[18],
        values,
      };
      console.log(sample);
      samples.push(sample);
    }
  }
  results.push(...samples);
}
