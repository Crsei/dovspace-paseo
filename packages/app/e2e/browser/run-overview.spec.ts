import { expect, test } from "../support/fixtures";
import { openAgentRoute, seedRunningMockAgentWorkspace } from "../support/helpers/mock-agent";
import { expectAgentTabActive } from "../support/helpers/launcher";
import { openCompactSidebar, openUsageFromIcon } from "../support/helpers/usage-sidebar-item";
import { seedSidebarFooterPreferences } from "../support/helpers/sidebar-nav-settings";

test("usage opens a running session and shows the model coverage", async ({ page }) => {
  test.setTimeout(180000);
  await seedSidebarFooterPreferences(page, [{ key: "usage", visible: true }]);
  const work = await seedRunningMockAgentWorkspace({
    repoPrefix: "run-overview-",
    title: "Validate weekly output",
    model: "five-minute-stream",
    initialPrompt: "Check the daily export",
  });
  try {
    await openAgentRoute(page, work);
    await openUsageFromIcon(page);
    await page.getByTestId("usage-view-runs").click();
    const panel = page.getByTestId("run-overview");
    const row = panel.getByText("Validate weekly output", { exact: true });
    await expect(row).toBeVisible();
    await panel.getByText("15 min", { exact: true }).click();
    await page.getByTestId("usage-view-models").click();
    await expect(panel.getByText(/Few timed sessions/).first()).toBeVisible();
    await page.getByTestId("usage-view-runs").click();
    await row.click();
    await expect(panel).not.toBeVisible();
    await expectAgentTabActive(page, work.agentId);
    await page.setViewportSize({ width: 390, height: 844 });
    await openCompactSidebar(page);
    await openUsageFromIcon(page);
    await page.getByTestId("usage-view-runs").click();
    await expect(row).toBeVisible();
    await row.click();
    await expect(panel).not.toBeVisible();
    await work.client.cancelAgent(work.agentId);
  } finally {
    await work.cleanup();
  }
});
