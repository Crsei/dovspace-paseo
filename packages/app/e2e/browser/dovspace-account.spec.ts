import { expect, metroTest as test, type Page } from "../support/fixtures";
import { hideDeveloperToasts } from "../support/developer-ui.mjs";

const accountPath = "/settings/dovspace-account";

// No host, no PM membership and no account service are required to use local mode.
async function localInstallation(page: Page) {
  const requests: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/account-api/")) requests.push(path);
  });
  await page.route(/:(6767|6768)\b/, (route) => route.abort());
  await page.routeWebSocket(/:(6767|6768)\b/, (ws) => ws.close());
  await page.addInitScript(() => localStorage.setItem("@paseo:e2e", "1"));
  await hideDeveloperToasts(page);
  return requests;
}

test("account settings are accessible without a paired host or online login", async ({ page }) => {
  const requests = await localInstallation(page);
  await page.goto("/welcome");
  await expect(page.getByTestId("welcome-direct-connection")).toBeVisible();
  await expect(page.getByTestId("welcome-paste-pairing-link")).toBeVisible();
  await page.getByTestId("welcome-open-settings").click();
  await page.getByTestId("settings-sidebar").getByText("Dovspace account", { exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/dovspace-account$/);
  await expect(page.getByTestId("account-settings")).toContainText("Local mode");
  await page.reload();
  await expect(page.getByTestId("account-settings")).toContainText("Local mode");
  expect(requests).toEqual([]);
});

test("a copied callback URL cannot opt in a new browser", async ({ page }) => {
  const requests = await localInstallation(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(accountPath + "?accountLogin=success");
  await expect(page.getByTestId("account-settings")).toContainText("Local mode");
  await expect(page.getByTestId("account-profile")).toHaveCount(0);
  await expect(page.getByTestId("account-teams")).toHaveCount(0);
  await expect(page.getByTestId("account-sessions")).toHaveCount(0);
  expect(requests).toEqual([]);
});
