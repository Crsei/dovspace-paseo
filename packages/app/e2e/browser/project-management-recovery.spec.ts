import { expect, metroTest as test, type Page } from "../support/fixtures";

const deepPath =
  "/pm/example/projects/PRJ-001/entities/TASK-006?returnTo=%2Fpm%2Fexample%2Foverview%3Finsight%3Doverdue%26page%3D2%23insight-TASK-006";
const deepLink = `/project-management?pmPath=${encodeURIComponent(deepPath)}`;
const readyPmPage = {
  contentType: "text/html",
  body: `<h1>Workspace</h1><script>parent.postMessage({ source: "dovspace-pm", version: 1, type: "pm:ready" }, location.origin)</script>`,
};

async function pausePageClock(page: Page) {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 60_000);
}

for (const { speed, path, href } of [
  { speed: "fast", path: "/pm/", href: "/project-management" },
  { speed: "slow", path: deepPath, href: deepLink },
]) {
  test(`a ${speed} PM load shows the requested page without a text loading screen`, async ({
    page,
  }) => {
    await pausePageClock(page);
    const respond = Promise.withResolvers<void>();
    await page.route(`**${path}`, async (route) => {
      await respond.promise;
      await route.fulfill(readyPmPage);
    });
    const frame = page.locator('iframe[title="Project Management"]');
    const loading = page.getByRole("progressbar", { name: /^loading/i });
    try {
      await page.goto(href, { waitUntil: "domcontentloaded" });
      await expect(frame).toBeAttached();
      await expect(frame).toBeHidden();
      await expect(loading).toHaveCount(0);
      if (speed === "slow") {
        await page.clock.runFor(200);
        await expect(loading).toBeVisible();
      }
      await expect(page.getByText("Loading Project Management…")).toHaveCount(0);
    } finally {
      respond.resolve();
    }
    await expect(frame.contentFrame().getByRole("heading", { name: "Workspace" })).toBeVisible();
    await expect(loading).toHaveCount(0);
    await page.clock.runFor(250);
    await expect(loading).toHaveCount(0);
  });
}

test("Back to Paseo is available while PM is still waiting for readiness", async ({ page }) => {
  await pausePageClock(page);
  await page.route(`**${deepPath}`, (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Not ready</h1>" }),
  );
  await page.goto(deepLink);
  await expect(page.locator('iframe[title="Project Management"]')).toBeAttached();
  await page.clock.runFor(200);
  await page.getByRole("button", { name: "Back to Paseo" }).click();
  await expect(page).not.toHaveURL(/\/project-management(?:[?#]|$)/);
});

test("an HTML response without PM readiness times out and can be reloaded", async ({ page }) => {
  await pausePageClock(page);
  let attempts = 0;
  await page.route(`**${deepPath}`, (route) =>
    route.fulfill(
      ++attempts === 1 ? { contentType: "text/html", body: "<h1>Not ready</h1>" } : readyPmPage,
    ),
  );
  await page.goto(deepLink);
  const frame = page.locator('iframe[title="Project Management"]');
  await expect(frame).toBeAttached();
  await page.clock.runFor(200);
  const loading = page.getByRole("progressbar", { name: /^loading/i });
  await expect(loading).toBeVisible();
  await page.clock.fastForward(20_000);
  await expect(page.getByRole("alert")).toHaveText("Could not load Project Management.");
  await expect(loading).toHaveCount(0);
  await expect(frame).toBeHidden();
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(frame.contentFrame().getByRole("heading", { name: "Workspace" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a gateway error document stays hidden and Reload retries the requested PM page", async ({
  page,
}) => {
  let attempts = 0;
  await page.route(`**${deepPath}`, async (route) => {
    attempts++;
    if (attempts === 1) {
      await route.fulfill({ status: 502, json: { error: "gateway_unavailable" } });
    } else {
      await route.fulfill(readyPmPage);
    }
  });

  await page.goto(deepLink);
  const frame = page.locator('iframe[title="Project Management"]');
  await expect(page.getByRole("alert")).toHaveText("Could not load Project Management.");
  await expect(frame).toBeHidden();
  await expect(page.getByRole("button", { name: "Back to Paseo" })).toBeVisible();
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(frame.contentFrame().getByRole("heading", { name: "Workspace" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(attempts).toBe(2);
});
