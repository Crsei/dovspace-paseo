import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "../support/fixtures";
import { seedWorkspace } from "../support/helpers/seed-client";
import { gotoAppShell } from "../support/helpers/app";

const plugin = path.resolve(__dirname, "../../../../../dovspace-bots");
const question = "How do we export the February report?";
const answer = "Choose the final day of February.";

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
  e2eDaemonEnvironment: async ({ browserName: _browserName }, provide) => {
    const home = await mkdtemp(path.join(tmpdir(), "paseo-history-"));
    try {
      const sessions = path.join(home, ".codex", "sessions");
      await mkdir(sessions, { recursive: true });
      await writeFile(path.join(home, ".codex", "config.toml"), 'model = "settings-only"');
      const events = [
        { type: "event_msg", payload: { type: "user_message", message: question } },
        { type: "event_msg", payload: { type: "agent_message", message: answer } },
      ];
      await writeFile(
        path.join(sessions, "rollout-test.jsonl"),
        events.map((row) => JSON.stringify(row)).join("\n"),
      );
      await provide({
        HOME: home,
        CODEX_HOME: path.join(home, ".codex"),
        CLAUDE_CONFIG_DIR: path.join(home, ".claude"),
        PM_INTEGRATION_BASE_URL: "http://127.0.0.1:1",
        PM_INTEGRATION_TOKEN: "",
        PM_INTEGRATION_COOKIE: "",
      });
    } finally {
      await rm(home, { recursive: true, force: true });
    }
  },
});

test("existing projects offer Bots history through the project menu", async ({ page }) => {
  const workspace = await seedWorkspace({ repoPrefix: "reports-" });
  try {
    await gotoAppShell(page);
    await page.getByTestId("sidebar-project-row-" + workspace.projectKey).hover();
    await page.getByTestId("sidebar-project-kebab-" + workspace.projectKey).click();
    await page.getByTestId("sidebar-project-menu-import-" + workspace.projectKey).click();
    await page.getByTestId("project-import-bots").click();
    await expect(page).toHaveURL(/\/plugin\/dovspace-bots-dev\/surface\/import-history$/);
  } finally {
    await workspace.cleanup();
  }
});

for (const width of [1280, 390]) {
  test(`empty sidebar saves a reviewed conversation as Bots history at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(() => {
      localStorage.setItem("@paseo:app-settings", JSON.stringify({ language: "zh-CN" }));
    });
    await gotoAppShell(page);
    if (width === 390) await page.getByTestId("menu-button").first().click();
    const entry = page.getByTestId("sidebar-import-conversations");
    await expect(entry).toBeInViewport({ ratio: 1 });
    await entry.click();
    await expect(page.getByTestId("sidebar-import-resume")).toBeEnabled();
    const history = page.getByTestId("sidebar-import-bots");
    await expect(history).toBeEnabled({ timeout: 30_000 });
    await expect(history).toBeInViewport({ ratio: 1 });
    await page.screenshot({
      path: testInfo.outputPath("destinations.png"),
      animations: "disabled",
    });
    await history.click();
    await expect(page).toHaveURL(/\/plugin\/dovspace-bots-dev\/surface\/import-history$/);
    await expect(page.getByText("选择对话来源", { exact: true })).toBeVisible();
    await expect(page.getByText("Kimi Code", { exact: true })).toHaveCount(0);
    await expect(page.locator("[data-sidebar-slide]")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("sources.png"), animations: "disabled" });
    await page.getByText("Codex", { exact: true }).click();
    await page.getByText("开始扫描", { exact: true }).click();
    await expect(page.getByText(question, { exact: true })).toBeVisible();
    await expect(page.getByText("config.toml", { exact: true })).toHaveCount(0);
    await page.getByText(question, { exact: true }).click();
    await expect(page.getByText(answer, { exact: true })).toBeVisible();
    await page.getByText("确认导入 (1)", { exact: true }).click();
    await expect(page.getByText(/^只读副本/)).toBeVisible();
    await expect(page.getByText(answer, { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("copy.png"), animations: "disabled" });
  });
}
