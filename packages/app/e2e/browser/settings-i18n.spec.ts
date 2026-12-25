import { test, expect } from "../support/fixtures";
import { gotoAppShell, openSettings } from "../support/helpers/app";
import { openSettingsSection } from "../support/helpers/settings";

test("Settings search finds the PM access controls by their full labels", async ({ page }) => {
  await gotoAppShell(page);
  await openSettings(page);
  const sidebar = page.getByTestId("settings-sidebar");
  const search = sidebar.getByTestId("settings-search");
  const developer = sidebar.getByText("Developer & apps", { exact: true });
  for (const label of [
    "已授权应用",
    "Authorized applications",
    "工作区权限上限",
    "Workspace access limits",
    "Agent · PM 工具",
    "MCP · 委托访问 PM",
  ]) {
    await search.fill(label);
    await expect(developer).toBeVisible();
  }
  await developer.click();
  await expect(page).toHaveURL(/\/settings\/pm-developer(?:[?#]|$)/);
});

test("Settings search includes full PM page names in both languages", async ({ page }) => {
  await gotoAppShell(page);
  await openSettings(page);
  const sidebar = page.getByTestId("settings-sidebar");
  for (const [term, section] of [
    ["日期与时间", "Display & preferences"],
    ["工作流与字段", "Workflows & data"],
    ["Project statuses", "Project settings"],
    ["Project labels", "Project settings"],
    ["工作区管理员", "Workspace & members"],
    ["Workspace administrator", "Workspace & members"],
    ["MCP 连接器", "Developer & apps"],
    ["Keyboard shortcuts", "Display & preferences"],
  ] as const) {
    await sidebar.getByTestId("settings-search").fill(term);
    await expect(sidebar.getByRole("button", { name: section, exact: true })).toBeVisible();
  }
});

test("Settings language selector switches General labels", async ({ page }) => {
  test.setTimeout(120_000);

  await gotoAppShell(page);
  await openSettings(page);
  await openSettingsSection(page, "general");

  await expect(page.getByText("Default send", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "System", exact: true }).click();
  await page.getByRole("menuitem", { name: "简体中文 - Simplified Chinese", exact: true }).click();

  await expect(page.getByText("默认发送", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "简体中文", exact: true }).click();
  await page.getByRole("menuitem", { name: "English - 英语", exact: true }).click();

  await expect(page.getByText("Default send", { exact: true }).first()).toBeVisible();
});

test("Settings language selector switches to Korean", async ({ page }) => {
  test.setTimeout(120_000);

  await gotoAppShell(page);
  await openSettings(page);
  await openSettingsSection(page, "general");

  await page.getByRole("button", { name: "System", exact: true }).click();
  await page.getByRole("menuitem", { name: "한국어 - Korean", exact: true }).click();

  await expect(page.getByText("기본 전송", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "한국어", exact: true }).click();
  await page.getByRole("menuitem", { name: "English - 영어", exact: true }).click();

  await expect(page.getByText("Default send", { exact: true }).first()).toBeVisible();
});
