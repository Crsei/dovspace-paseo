import { expect, type Locator, type Page } from "@playwright/test";
import { en } from "../../../src/i18n/resources/en";

export type CommandCenterTabName = "All" | "Workspaces" | "Files" | "Actions";

const TAB_PLACEHOLDERS: Record<CommandCenterTabName, string> = {
  All: en.shell.commandCenter.global.placeholder,
  Workspaces: "Search workspaces...",
  Files: "Search files...",
  Actions: "Search actions...",
};

// Opens the command center / global search palette from the sidebar and returns its panel.
export async function openCommandCenter(page: Page): Promise<Locator> {
  await page.getByTestId("sidebar-search").click();
  const panel = page.getByTestId("command-center-panel");
  await expect(panel).toBeVisible({ timeout: 30_000 });
  return panel;
}

export async function openCommandCenterWithShortcut(page: Page): Promise<void> {
  await page.keyboard.press("ControlOrMeta+k");
  await expect(page.getByTestId("command-center-panel")).toBeVisible();
}

export async function closeCommandCenter(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("command-center-panel")).not.toBeVisible();
}

function commandCenterTab(panel: Locator, name: CommandCenterTabName): Locator {
  return panel.getByTestId("command-center-tabs").getByRole("button", { name, exact: true });
}

export async function selectCommandCenterTab(
  panel: Locator,
  name: CommandCenterTabName,
  options: { workspaceOpen?: boolean } = {},
): Promise<void> {
  await commandCenterTab(panel, name).click();
  await expectCommandCenterTab(panel, name, options);
}

/**
 * The tab is selected and the search field asks for what that tab lists. Pass
 * `{ workspaceOpen: false }` when the command center was opened outside a workspace.
 */
export async function expectCommandCenterTab(
  panel: Locator,
  name: CommandCenterTabName,
  options: { workspaceOpen?: boolean } = {},
): Promise<void> {
  if (options.workspaceOpen === false)
    await expect(commandCenterTab(panel, "Files")).toHaveCount(0);
  await expect(commandCenterTab(panel, name)).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByTestId("command-center-input")).toHaveAttribute(
    "placeholder",
    TAB_PLACEHOLDERS[name],
  );
}

/** Exactly these tabs are offered, in this order. */
export async function expectCommandCenterTabs(
  panel: Locator,
  names: readonly CommandCenterTabName[],
): Promise<void> {
  await expect(panel.getByTestId("command-center-tabs").getByRole("button")).toHaveText([...names]);
}

export function commandCenterSection(panel: Locator, title: string): Locator {
  return panel.getByTestId("command-center-results").getByText(title, { exact: true });
}
