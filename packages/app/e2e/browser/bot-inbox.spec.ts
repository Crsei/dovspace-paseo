import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type Page } from "../support/fixtures";

const plugin = path.resolve(__dirname, "../../../../../dovspace-bots");
test.skip(
  !existsSync(path.join(plugin, "paseo-plugin.json")),
  "Requires the Dovspace Bots checkout",
);
test.use({
  e2eDaemonConfig: {
    version: 1,
    pluginsEnabled: true,
    plugins: { "dovspace-bots-dev": { source: "directory", path: plugin, enabled: true } },
  },
  e2eDaemonEnvironment: {
    PM_INTEGRATION_BASE_URL: "http://127.0.0.1:1",
    PM_INTEGRATION_COOKIE: "",
    PM_INTEGRATION_TOKEN: "",
  },
});

const examples = [
  ["周报助手", "核对周报导出日期", "partial"],
  ["测试助手", "回归检查与结果汇总", "failed"],
  ["项目助理", "同步跨团队排期", "scope-stale"],
  ["发布助手", "复查上线后的错误率", "skipped-busy"],
  ["设计助手", "检查移动端阅读布局", "skipped-budget"],
  ["研发助手", "整理依赖更新记录", "skipped-missed"],
] as const;

// The real directory plugin reads disabled schedules and completed runs from this worker's home.
test.beforeAll(async ({ e2eWorker }) => {
  void e2eWorker;
  const home = process.env.E2E_PASEO_HOME!;
  const settings = path.join(home, "plugin-settings", "dovspace-bots-dev");
  const data = path.join(home, "plugin-data", "dovspace-bots");
  await mkdir(settings, { recursive: true });
  await mkdir(data, { recursive: true });
  const records: Record<string, unknown> = {};
  const bots = examples.map(([name, task, status], i) => {
    const id = "inbox-bot-" + i;
    const routineId = "report-" + i;
    const at = new Date(Date.UTC(2026, 11, 28 - i, 7)).toISOString();
    records[routineId] = {
      runs: [
        {
          id: "run-" + i,
          routineId,
          botId: id,
          trigger: "manual",
          status,
          scheduledFor: at,
          startedAt: at,
          endedAt: at,
          output: "PRIVATE_RUN_OUTPUT",
        },
      ],
    };
    return {
      id,
      name,
      provider: "mock",
      createdAt: at,
      updatedAt: at,
      avatar: { seed: id, palette: [3, 0, 2, 4, 5, 1][i], style: "modern" },
      routines: [
        {
          id: routineId,
          name: task,
          prompt: "PRIVATE_ROUTINE_PROMPT",
          enabled: false,
          createdAt: at,
          schedule: { kind: "daily", time: "09:00" },
        },
      ],
    };
  });
  await writeFile(
    path.join(settings, "bots.json"),
    JSON.stringify({ version: 3, values: { bots } }),
  );
  await writeFile(path.join(data, "routines.json"), JSON.stringify(records));
  const proposals = ["unknown", "succeeded"].map((status, i) => ({
    id: "proposal-" + i,
    botId: bots[2].id,
    agentId: "sample",
    operationId: "2931e295-9195-4328-8225-f5905550703" + i,
    target: { workspaceId: "demo", projectId: "demo-project" },
    toolName: i ? "pm_create_comment" : "pm_update_task",
    arguments: { title: "PRIVATE_CHANGE" },
    summary: "PRIVATE_SUMMARY",
    status,
    createdAt: "2026-12-27T18:00:00.000Z",
    expiresAt: "2026-12-28T18:00:00.000Z",
  }));
  await writeFile(path.join(data, "proposals.json"), JSON.stringify({ version: 1, proposals }));
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const search = (page: Page) => page.getByRole("textbox", { name: "搜索通知", exact: true });
async function openInbox(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.addInitScript(
    (theme) => {
      localStorage.setItem("@paseo:app-settings", JSON.stringify({ language: "zh-CN", theme }));
    },
    width < 600 ? "dark" : "light",
  );
  await page.route("**/pm-api/**", (route) => route.abort());
  await page.goto("/h/" + process.env.E2E_SERVER_ID + "/plugin/dovspace-bots-dev/surface/bots");
  await button(page, "待我处理").click({ timeout: 30_000 });
}

test("Bots shows a searchable split reader and preserves selection in expanded reading", async ({
  page,
}, testInfo) => {
  await openInbox(page, 1440);
  await expect(search(page)).toBeVisible();
  await button(page, "核对周报导出日期").click();
  await expect(button(page, "查看自动任务")).toBeVisible();
  await expect(page.getByText(/PRIVATE_/)).toHaveCount(0);
  await page.mouse.move(1, 1);
  await page.screenshot({ path: testInfo.outputPath("split.png") });
  await button(page, "展开阅读").click();
  await expect(search(page)).toBeHidden();
  await button(page, "返回列表").click();
  await expect(button(page, "核对周报导出日期")).toHaveAttribute("aria-current", "true");
  await expect(button(page, "核对周报导出日期")).toBeFocused();
  await page.keyboard.press("m");
  await expect(button(page, "标为未读")).toBeEnabled();
  await page.keyboard.press("m");
  await expect(button(page, "标为已读")).toBeEnabled();
  await search(page).fill("周报");
  await button(page, "核对周报导出日期").press("o");
  await expect(search(page)).toBeHidden();
  await button(page, "返回").click();
  await expect(search(page)).toHaveValue("周报");
});

test("device read and archive actions do not resolve a request and survive reopening", async ({
  page,
}, testInfo) => {
  await openInbox(page, 1440);
  const report = button(page, "核对周报导出日期");
  await expect(report).toBeVisible();
  await expect(button(page, "修改任务")).toBeVisible();
  await report.click();
  await button(page, "标为已读").click();
  await expect(button(page, "标为未读")).toBeEnabled();
  await button(page, "仅未读").click();
  await expect(report).toBeHidden();
  await expect(button(page, "查看自动任务")).toBeHidden();
  await button(page, "仅未读").click();
  await report.click();
  await button(page, "归档通知").click();
  await expect(report).toBeHidden();
  await button(page, "显示选项").click();
  await button(page, "集合").click();
  await expect(button(page, "全部通知")).toBeVisible();
  await expect(report).toBeHidden();
  await page.mouse.move(1, 1);
  await page.screenshot({ path: testInfo.outputPath("collection.png") });
  await page.reload();
  await button(page, "待我处理").click();
  await button(page, "归档").click();
  await report.click();
  await button(page, "移回收件箱").click();
  await expect(button(page, "全部通知")).toBeVisible();
  await button(page, "全部通知").click();
  await report.click();
  await expect(button(page, "标为未读")).toBeVisible();
  await expect(page.getByText("部分完成 · 请核对写回情况", { exact: true }).last()).toBeVisible();
  await button(page, "返回列表").click();
  await button(page, "显示选项").click();
  await button(page, "分栏").click();
  await expect(button(page, "查看自动任务")).toBeVisible();
  const stored = await page.evaluate(() =>
    Object.entries(localStorage)
      .filter(([key]) => key.endsWith("/needs-you"))
      .map(([, value]) => value)
      .join(""),
  );
  expect(stored).toContain("report-0");
  expect(stored).not.toMatch(/核对周报|周报助手|PRIVATE/);
});

test("PM requests keep their receipt actions, filters and separate history", async ({
  page,
}, testInfo) => {
  await openInbox(page, 1360);
  await button(page, "修改任务").click();
  await expect(button(page, "查询结果")).toBeVisible();
  await expect(button(page, "批准")).toHaveCount(0);
  await button(page, "上下文").click();
  await expect(page.getByText("相关通知", { exact: true })).toBeVisible();
  await expect(page.getByText("此更改可能已经生效。请查询结果，不要再次提交。")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("receipt.png") });
  await button(page, "筛选通知").click();
  await button(page, "自动任务异常").click();
  await expect(button(page, "修改任务")).toBeHidden();
  await expect(button(page, "查询结果")).toBeHidden();
  await search(page).fill("测试 回归");
  await expect(button(page, "回归检查与结果汇总")).toBeVisible();
  await expect(button(page, "同步跨团队排期")).toBeHidden();
  await button(page, "将当前列表标为已读").click();
  await expect(page.getByText("0 条未读", { exact: true })).toBeVisible();
  await button(page, "清除搜索").click();
  await expect(page.getByText("5 条未读", { exact: true })).toBeVisible();
  await button(page, "历史请求").click();
  await button(page, "添加任务评论").click();
  await expect(page.getByText("PM 已应用", { exact: true }).last()).toBeVisible();
  await expect(page.getByText(/PRIVATE_/)).toHaveCount(0);
  await button(page, "风险提醒").click();
  await expect(page.getByText("暂无未读风险提醒", { exact: true })).toBeVisible();
  await expect(button(page, "将当前列表标为已读")).toHaveCount(0);
  await button(page, "全部待办").click();
  await expect(button(page, "修改任务")).toBeVisible();
});

test("narrow screens open one pane at a time and keep the query on return", async ({
  page,
}, testInfo) => {
  await openInbox(page, 390);
  const target = button(page, "核对周报导出日期");
  await expect(target).toBeInViewport();
  await expect(button(page, "查看自动任务")).toBeHidden();
  await page.screenshot({ path: testInfo.outputPath("phone-list.png") });
  await search(page).fill("周报");
  await target.click();
  await expect(search(page)).toBeHidden();
  await expect(button(page, "查看自动任务")).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath("phone-reader.png") });
  await button(page, "返回列表").click();
  await expect(search(page)).toHaveValue("周报");
  await search(page).fill("不存在的内容");
  await expect(page.getByText("没有匹配的通知", { exact: true })).toBeVisible();
  await button(page, "清除筛选").click();
  await expect(target).toBeInViewport();
  await expect(button(page, "修改任务")).toBeInViewport();
  await button(page, "返回会话列表").click();
  await expect(search(page)).toBeHidden();
});
