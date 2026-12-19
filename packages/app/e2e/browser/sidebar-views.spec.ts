import { expect } from "@playwright/test";
import { test } from "../support/fixtures";
import { withSidebarViews } from "../support/helpers/sidebar-views";
import {
  expectSidebarItemHidden,
  expectSidebarOrder,
  leaveSettings,
  moveSidebarNavItemUp,
  openSidebarNavSettings,
  setSidebarNavItemVisible,
} from "../support/helpers/sidebar-nav-settings";
import { visibleTestId } from "../support/helpers/plugin-sidebar-items";

test("sidebar views replace the content, preserve chrome, and recover to the default", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await withSidebarViews(page, async (views) => {
    await views.expectDefault();
    await views.chooseWorkspaces();
    await views.exerciseExamples();
    await views.exerciseTerminals();
    await views.restoreDefault();
    await views.recoverFromFailure();
    await views.chooseWorkspaces();
    await views.disableChosenView();
  });
});

test("a view hides only built-in header rows and restores the user's order on exit or failure", async ({
  page,
}) => {
  test.setTimeout(120_000);
  async function expectUserHeader() {
    await expectSidebarOrder(page, ["history", "new-workspace", "schedules"]);
    await expectSidebarItemHidden(page, "search");
  }
  const fail = page.getByRole("button", { name: "Fail view", exact: true });
  await withSidebarViews(page, async (views) => {
    await openSidebarNavSettings(page);
    await moveSidebarNavItemUp(page, "history");
    await setSidebarNavItemVisible(page, "search", false);
    await leaveSettings(page);
    await expectUserHeader();

    await views.choose("Custom navigation");
    await expect(fail).toBeVisible();
    for (const key of ["new-workspace", "history", "search", "schedules"] as const) {
      await expectSidebarItemHidden(page, key);
    }
    await expect(visibleTestId(page, "example-header-shortcut")).toBeVisible();
    await expect(visibleTestId(page, "sidebar-add-project")).toBeVisible();
    await expect(visibleTestId(page, "sidebar-settings")).toBeVisible();

    await views.choose("Example workspaces");
    await expectUserHeader();
    await views.choose("Custom navigation");
    await views.restoreDefault();
    await expectUserHeader();

    await views.choose("Custom navigation");
    await fail.click();
    await expect(page.getByRole("button", { name: "Use default view", exact: true })).toBeVisible();
    await expectUserHeader();
    await page.getByRole("button", { name: "Use default view", exact: true }).click();
    await views.expectDefault();

    await views.choose("Custom navigation");
    await expectSidebarItemHidden(page, "history");
    await views.disableChosenView();
    await expectUserHeader();
    await views.enableChosenView();
    await expect(fail).toBeVisible();
    await expectSidebarItemHidden(page, "history");
  });
  // withSidebarViews uninstalls the selected plugin.
  await expectUserHeader();
});
