import { existsSync } from "node:fs";
import path from "node:path";
import { expect, test } from "../support/fixtures";
import { seedWorkspace } from "../support/helpers/seed-client";

const workbench = path.resolve(__dirname, "../../../../../dovspace-workbench");
const workspaceId = "97aaeed8-d226-4043-b4e4-02be576367f2";
const source = "/pm/" + workspaceId + "/projects?view=list";
const entry = "/project-management?pmPath=" + encodeURIComponent(source);

test.skip(!existsSync(path.join(workbench, "paseo-plugin.json")), "Requires Dovspace Workbench");
test.use({
  e2eDaemonConfig: {
    version: 1,
    pluginsEnabled: true,
    plugins: { "dovspace-workbench": { source: "directory", enabled: true, path: workbench } },
  },
  e2eDaemonEnvironment: {
    PM_INTEGRATION_BASE_URL: "http://127.0.0.1:1",
    PM_INTEGRATION_TOKEN: "",
    PM_INTEGRATION_COOKIE: "",
  },
});

test("a PM prompt opens the source beside the Agent or leaves a resumable conversation on the page", async ({
  page,
}) => {
  test.slow();
  const workspace = await seedWorkspace({ repoPrefix: "page-chat-" });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    // Exercise the real draft, host, mock provider, routes and session restoration.
    // The PM frame only supplies its usual typed route announcements.
    await page.route("**/pm-api/**", async (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname.endsWith("/auth/me"))
        return route.fulfill({ json: { actor: { id: "viewer" } } });
      if (pathname.endsWith("/workspaces"))
        return route.fulfill({
          json: {
            items: [
              {
                id: workspaceId,
                name: "Demo",
                projectIds: null,
                capabilities: ["domain.read"],
                version: 1,
              },
            ],
          },
        });
      return route.fulfill({ json: { items: [] } });
    });
    await page.route("**/pm/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html>
      <h1>Project list</h1>
      <script>
        const emit = message => parent.postMessage({source:"dovspace-pm",version:1,...message}, location.origin);
        emit({type:"pm:ready"});
        emit({type:"pm:auth",actorId:"viewer"});
        emit({type:"pm:route",path:location.pathname+location.search,title:"Projects"});
      </script>`,
      }),
    );
    await page.goto(entry);
    const ask = page.getByTestId("pm-ask");
    const dialog = page.getByTestId("pm-page-composer");
    const prompt = dialog.locator("textarea:visible");
    const send = async (text: string) => {
      await expect(dialog.getByText("Ten second stream", { exact: true })).toBeVisible();
      await prompt.fill(text);
      await prompt.press("Enter");
    };
    await ask.click({ timeout: 35000 });
    await prompt.fill("draft");
    await page.getByTestId("pm-ask-close").click();
    await ask.click();
    await expect(prompt).toHaveValue("draft");
    await send("List the open projects");
    const sourceLink = page.getByTestId("pm-source-link");
    await expect(sourceLink).toContainText("Projects");
    await expect(
      page.frameLocator('[data-testid="pm-source-panel"] iframe').getByRole("heading"),
    ).toHaveText("Project list");
    await sourceLink.click();
    await expect(page).toHaveURL((url) => url.searchParams.get("pmPath") === source);
    await ask.click();
    await page.getByTestId("pm-ask-stay").click();
    await page.getByTestId("pm-ask-context").click();
    await send("Summarize upcoming dates");
    await expect(ask).toBeVisible();
    await expect(page).toHaveURL((url) => url.searchParams.get("pmPath") === source);
    await page.reload();
    await page.getByTestId("pm-open-chat").click({ timeout: 30000 });
    await expect(page.getByText("Summarize upcoming dates", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Cycle 1/).first()).toBeVisible();
    await page.locator('[data-testid^="pm-recent-chat-"]').first().click();
    await expect(page.getByText("List the open projects", { exact: true }).first()).toBeVisible();
  } finally {
    await workspace.cleanup();
  }
});
