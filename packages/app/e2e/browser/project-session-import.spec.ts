import { mkdir, mkdtemp, rm, writeFile, appendFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "../support/fixtures";
import { seedWorkspace } from "../support/helpers/seed-client";
import { gotoAppShell } from "../support/helpers/app";

test.use({
  e2eDaemonEnvironment: async ({ browserName: _browserName }, provide) => {
    const home = await mkdtemp(path.join(tmpdir(), "session-providers-"));
    try {
      await mkdir(path.join(home, "tmp"));
      await provide({
        HOME: home,
        TMPDIR: path.join(home, "tmp"),
        CLAUDE_CONFIG_DIR: path.join(home, ".claude"),
        CODEX_HOME: path.join(home, ".codex"),
      });
    } finally {
      await rm(home, { recursive: true, force: true });
    }
  },
});

async function seed(config: string, cwd: string, id: string, title: string, unfinished = false) {
  const dir = path.join(config, "projects", cwd.replace(/[^a-zA-Z0-9]/g, "-"));
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, id + ".jsonl");
  const rows = [
    { type: "user", message: { role: "user", content: "Check the February export" } },
    {
      type: "assistant",
      message: {
        role: "assistant",
        content: [{ type: "text", text: "Checked the dates." }],
        stop_reason: "end_turn",
        model: "sonnet",
      },
    },
    { type: "user", message: { role: "user", content: "Include leap day" } },
    {
      type: "assistant",
      message: {
        role: "assistant",
        content: [{ type: "text", text: "February 29 included." }],
        stop_reason: unfinished ? "tool_use" : "end_turn",
        model: "sonnet",
      },
    },
    { type: "custom-title", customTitle: title },
  ];
  await writeFile(
    file,
    rows
      .map((row, index) =>
        JSON.stringify({
          ...row,
          sessionId: id,
          cwd,
          uuid: id + "-" + index,
          timestamp: new Date().toISOString(),
        }),
      )
      .join("\n") + "\n",
  );
  return file;
}

for (const width of [1280, 390]) {
  test(`project session picker scopes discovery and verifies selected sessions before writing at ${width}px`, async ({
    page,
    e2eDaemonEnvironment,
  }, testInfo) => {
    const workspace = await seedWorkspace({ repoPrefix: "calendar-" });
    const config = e2eDaemonEnvironment.CLAUDE_CONFIG_DIR!;
    const id = "report-" + width;
    const entry = (handle: string) => page.getByTestId("project-import-row-" + handle);
    try {
      const cwd = workspace.repoPath;
      await seed(config, cwd, id + "a", "周报导出范围");
      const file = await seed(config, cwd, id + "b", "二月边界测试");
      await seed(config, cwd, id + "c", "正在核查变更", true);
      await seed(config, cwd + "-elsewhere", id + "d", "Other project");
      await page.addInitScript(() =>
        localStorage.setItem("@paseo:app-settings", JSON.stringify({ language: "zh-CN" })),
      );
      await page.setViewportSize({ width, height: 844 });
      await gotoAppShell(page);
      if (width === 390) await page.getByTestId("menu-button").first().click();
      const project = page.getByTestId("sidebar-project-row-" + workspace.projectKey);
      await expect(project).toBeInViewport();
      await expect(page.getByTestId("sidebar-import-conversations")).toHaveCount(0);
      if (width > 390) await project.hover();
      await page.getByTestId("sidebar-project-kebab-" + workspace.projectKey).click();
      const command = page.getByTestId("sidebar-project-menu-import-" + workspace.projectKey);
      await expect(command).toBeInViewport({ ratio: 1 });
      await expect(
        page.getByTestId("sidebar-project-menu-remove-" + workspace.projectKey),
      ).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: testInfo.outputPath("menu.png"), animations: "disabled" });
      await command.click();
      const claude = page.getByTestId("project-import-provider-claude");
      await expect(claude).toBeEnabled({ timeout: 35000 });
      await expect(page.getByTestId("project-import-provider-codex")).toBeVisible({
        timeout: 35000,
      });
      await expect(page.getByTestId("project-import-providers").getByText(/^加载中/)).toHaveCount(
        0,
        { timeout: 50000 },
      );
      await page.screenshot({ path: testInfo.outputPath("providers.png"), animations: "disabled" });
      await claude.click();
      await expect(entry(id + "a")).toContainText("2 轮");
      await expect(entry(id + "d")).toHaveCount(0);
      await expect(entry(id + "c")).toContainText("未见结束记录");
      await expect(page.getByTestId("project-import-select-" + id + "c")).toHaveCount(0);
      const search = page.getByTestId("project-import-search");
      await search.fill("二月边界");
      await expect(entry(id + "a")).toHaveCount(0);
      await expect(entry(id + "b")).toBeVisible();
      await page.getByTestId("project-import-all").click();
      await expect(page.getByText("已选 1 个", { exact: true })).toBeVisible();
      await search.fill("");
      await expect(entry(id + "a")).toBeVisible();
      await expect(page.getByText("已选 0 个", { exact: true })).toBeVisible();
      await page.getByTestId("project-auto-active").click();
      await page.getByTestId("project-import-all").click();
      await expect(page.getByText("已选 2 个", { exact: true })).toBeVisible();
      await page.screenshot({ path: testInfo.outputPath("sessions.png"), animations: "disabled" });
      await page.getByTestId("project-import-review").click();
      await appendFile(
        file,
        JSON.stringify({
          type: "assistant",
          cwd,
          sessionId: id + "b",
          message: { role: "assistant", stop_reason: "tool_use" },
        }) + "\n",
      );
      await page.getByTestId("project-import-confirm").click();
      await expect(page.getByText(/已恢复 1 \/ 2/)).toBeVisible({ timeout: 35000 });
      await expect(page.getByText(/read-only|只读/).last()).toBeVisible();
      await page.reload();
      if (width === 390) await page.getByTestId("menu-button").first().click();
      const watched = page.getByTestId("project-watch-claude");
      await expect(watched.getByText("正在核查变更", { exact: true })).toBeVisible({
        timeout: 30000,
      });
      await expect(watched.getByText("周报导出范围", { exact: true })).toHaveCount(0);
      if (width === 1280) {
        await seed(config, cwd, id + "new", "新启动的外部会话", true);
        await expect(watched.getByText("新启动的外部会话", { exact: true })).toBeVisible({
          timeout: 45000,
        });
      }
      await page.screenshot({ path: testInfo.outputPath("read-only.png"), animations: "disabled" });
      await watched.getByText("正在核查变更", { exact: true }).click();
      await expect(page.getByTestId("project-import-preview")).toContainText(
        "February 29 included.",
      );
      await page.screenshot({ path: testInfo.outputPath("preview.png"), animations: "disabled" });
      await page.getByTestId("project-auto-off").click();
      await expect(watched).toHaveCount(0);
    } finally {
      await workspace.cleanup();
    }
  });
}
