import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "../support/fixtures";
import { waitForSettledPosition } from "../support/helpers/sheet-layout";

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

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });

function savedBots(): unknown[] {
  const file = path.join(
    process.env.E2E_PASEO_HOME!,
    "plugin-settings",
    "dovspace-bots-dev",
    "bots.json",
  );
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).values.bots : [];
}

async function openCreator(page: Page, width: number) {
  await page.setViewportSize({ width, height: 844 });
  await page.addInitScript(
    (theme) => {
      localStorage.setItem("@paseo:app-settings", JSON.stringify({ language: "zh-CN", theme }));
    },
    width < 600 ? "dark" : "light",
  );
  await page.route("**/pm-api/**", (route) => route.abort());
  await page.goto(`/h/${process.env.E2E_SERVER_ID}/plugin/dovspace-bots-dev/surface/bots`);
  await button(page, "新建助手").first().click({ timeout: 30_000 });
  await expect(field(page, "名称")).toBeInViewport();
  await waitForSettledPosition(field(page, "名称"));
}

test("new assistant opens a blank editor and browsing templates preserves the draft", async ({
  page,
}, testInfo) => {
  await openCreator(page, 1440);
  const name = field(page, "名称");
  await expect(name).toHaveValue("");
  await expect(button(page, "创建")).toBeDisabled();
  await expect(field(page, "搜索模板")).toHaveCount(0);
  await page.getByRole("dialog").screenshot({ path: testInfo.outputPath("create.png") });
  await name.fill("周报助手");
  await field(page, "职责").fill("核对本周提交记录。");
  await button(page, "模板").click();
  await expect(name).toHaveCount(0);
  await expect(button(page, "个人助手")).toBeInViewport();
  await expect(button(page, "使用模板")).toBeInViewport();
  await page.mouse.move(8, 8);
  await page.getByRole("dialog").screenshot({ path: testInfo.outputPath("templates.png") });
  await page.keyboard.press("Escape");
  await expect(name).toHaveValue("周报助手");
  await expect(field(page, "职责")).toHaveValue("核对本周提交记录。");
  await button(page, "编辑头像").click();
  await button(page, "配色 3").click();
  await button(page, "高级设置").click();
  await expect(field(page, "长期指令")).toHaveValue("核对本周提交记录。");
  await button(page, "高级设置").click();
  await field(page, "职责").press("Control+Enter");
  await expect(name).toHaveCount(0);
  expect(savedBots()).toContainEqual(
    expect.objectContaining({
      name: "周报助手",
      description: "核对本周提交记录。",
      soul: "核对本周提交记录。",
      avatar: expect.objectContaining({ palette: 2 }),
    }),
  );
});

test("a template is searchable, previewed and editable before it creates one assistant", async ({
  page,
}, testInfo) => {
  await openCreator(page, 1280);
  const before = savedBots();
  await button(page, "模板").click();
  const search = field(page, "搜索模板");
  await search.fill("no-matching-role");
  await expect(button(page, "使用模板")).toHaveCount(0);
  await button(page, "清除筛选").click();
  await button(page, "模板分类").click();
  await button(page, "研发").click();
  await expect(button(page, "个人助手")).toHaveCount(0);
  await search.fill("frontend");
  await button(page, "前端工程师").click();
  await expect(page.getByText("设计组件接口", { exact: true })).toBeVisible();
  await button(page, "使用模板").click();
  const name = field(page, "名称");
  await expect(name).toHaveValue("前端工程师");
  await expect(field(page, "职责")).toHaveValue("规划响应式组件、输入交互及加载状态。");
  expect(savedBots()).toEqual(before);
  await name.fill("应用开发助手");
  await waitForSettledPosition(name);
  await page.getByRole("dialog").screenshot({ path: testInfo.outputPath("prefilled.png") });
  await button(page, "高级设置").click();
  await expect(field(page, "角色（一行）")).toHaveValue("交互界面开发");
  await field(page, "长期指令").fill("先检查窄屏布局。");
  await button(page, "创建").click();
  await expect(name).toHaveCount(0);
  expect(savedBots()).toEqual([
    ...before,
    expect.objectContaining({
      name: "应用开发助手",
      title: "交互界面开发",
      soul: "先检查窄屏布局。",
      routines: [],
    }),
  ]);
  await button(page, "新建助手").first().click();
  await button(page, "模板").click();
  await button(page, "复制助手").click();
  await page.getByRole("dialog").getByRole("button", { name: "应用开发助手" }).click();
  await button(page, "使用").click();
  await expect(name).toHaveValue("应用开发助手 (复制)");
  await button(page, "模板").click();
  await button(page, "空白助手").click();
  await expect(name).toHaveValue("");
  await expect(field(page, "职责")).toHaveValue("");
  await expect(button(page, "创建")).toBeDisabled();
  expect(savedBots()).toHaveLength(before.length + 1);
});

test("compact gallery returns to filtered results and validates a personal code template", async ({
  page,
}, testInfo) => {
  await openCreator(page, 390);
  await page.screenshot({ path: testInfo.outputPath("phone-create.png") });
  await button(page, "模板").click();
  const search = field(page, "搜索模板");
  await expect(search).toBeInViewport();
  await waitForSettledPosition(search);
  await page.mouse.move(8, 8);
  await page.screenshot({ path: testInfo.outputPath("phone-list.png") });
  await expect(button(page, "使用模板")).toHaveCount(0);
  await search.fill("周报");
  await button(page, "个人周报").click();
  await expect(button(page, "使用模板")).toBeInViewport({ ratio: 1 });
  await waitForSettledPosition(button(page, "使用模板"));
  await page.screenshot({ path: testInfo.outputPath("phone-detail.png") });
  await button(page, "返回模板列表").click();
  await expect(search).toHaveValue("周报");
  await button(page, "个人周报").click();
  await button(page, "使用模板").click();
  await expect(field(page, "名称")).toHaveValue("个人周报");
  await expect(button(page, "关联项目")).toHaveCount(0);
  const repository = field(page, "GitHub 仓库");
  await repository.fill("example/demo");
  await expect(button(page, "创建")).toBeDisabled();
  await expect(page.getByText(/请同时填写仓库和用户名/)).toBeInViewport();
  await repository.fill("");
  await button(page, "创建").click();
  await expect(repository).toHaveCount(0);
  expect(savedBots()).toContainEqual(
    expect.objectContaining({
      name: "个人周报",
      writeMode: "read",
      modeId: null,
      contactBots: "off",
      routines: [expect.objectContaining({ enabled: false })],
      pm: expect.objectContaining({ workspaceId: null, projectIds: [] }),
    }),
  );
});

test("host, agent defaults, quick creation and saved presets remain available", async ({
  page,
}) => {
  await openCreator(page, 1440);
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "主机", exact: true }).click();
  await expect(button(page, "保存执行位置")).toBeDisabled();
  await button(page, "取消").click();
  await button(page, "代理").click();
  await button(page, "新助手默认设置").click();
  await button(page, "保存默认值").click();
  await expect(field(page, "名称")).toHaveValue("");
  await button(page, "代理").click();
  await dialog.getByRole("button", { name: "关联项目", exact: true }).click();
  await expect(dialog.getByText("PM 工作区", { exact: true })).toBeVisible();
  await button(page, "模板").click();
  await button(page, "研究助手").click();
  await button(page, "快速创建并试聊").click();
  await expect(dialog).toHaveCount(0);
  expect(savedBots()).toContainEqual(
    expect.objectContaining({
      name: "研究助手",
      modeId: null,
      writeMode: "read",
      contactBots: "off",
      routines: [],
      pm: expect.objectContaining({ workspaceId: null, projectIds: [] }),
    }),
  );
  await button(page, "助手档案").click();
  await button(page, "管理助手").click();
  await button(page, "保存为预设").click();
  await expect(page.getByText(/预设已保存/)).toBeVisible();
  await button(page, "新建助手").first().click();
  await button(page, "模板").click();
  await expect(dialog.getByText("我的预设", { exact: true })).toBeInViewport();
  await button(page, "使用模板").click();
  await expect(field(page, "名称")).toHaveValue("研究助手");
  await button(page, "模板").click();
  await button(page, "删除预设").click();
  await button(page, "确认删除预设").click();
  await expect(dialog.getByText("我的预设", { exact: true })).toHaveCount(0);
  await expect(button(page, "个人助手")).toBeInViewport();
});
