import { randomUUID } from "node:crypto";
import { expectAgentTabActive } from "../support/helpers/launcher";
import { existsSync } from "node:fs";
import path from "node:path";
import { expect, test } from "../support/fixtures";
import { seedWorkspace } from "../support/helpers/seed-client";

const workbench = path.resolve(__dirname, "../../../../../dovspace-workbench");
const workspaceId = "97aaeed8-d226-4043-b4e4-02be576367f2";
const source = "/pm/" + workspaceId + "/projects/PRJ-004/workbench?task=TASK-060";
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

test("the Workbench repair history opens only the matching task and card", async ({ page }) => {
  test.slow();
  const workspace = await seedWorkspace({ repoPrefix: "repair-links-" });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    const create = async (repair: boolean, task: string) => {
      const agentId = randomUUID();
      const options = {
        provider: "mock",
        cwd: workspace.repoPath,
        workspaceId: workspace.workspaceId,
        model: "e2e-fast-stream",
        title: "Export",
        modeId: "load-test",
        agentId,
        labels: {
          "dovspace-bots.bot": "dev",
          "dovspace.team-room": "test-room",
          "dovspace.team-dispatch": agentId,
          "dovspace-bots.project": "PRJ-004",
          "dovspace-bots.task": task,
          "dovspace-bots.task-revision": "a".repeat(64),
          "dovspace.work-id": "c".repeat(24),
          "dovspace.autonomy-role": "implement",
          "dovspace.work-repair": String(repair),
        },
        metadata: { "dovspace-bots.pm": { workspaceId, projectIds: ["PRJ-004"] } },
      };
      expect((await workspace.client.createAgent(options)).id).toBe(agentId);
      return agentId;
    };
    await create(false, "TASK-060");
    const repaired = await create(true, "TASK-060");
    await create(true, "TASK-061");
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
      <h1>Export</h1>
      <script>
        const emit = message => parent.postMessage({source:"dovspace-pm",version:1,...message}, location.origin);
        emit({type:"pm:ready"});
        emit({type:"pm:auth",actorId:"viewer"});
        emit({type:"pm:route",path:location.pathname+location.search,title:"Export"});
      </script>`,
      }),
    );
    await page.goto(entry);
    const ask = page.getByTestId("pm-ask");
    const dialog = page.getByTestId("pm-page-composer");
    await ask.click({ timeout: 35000 });
    const timeline = dialog.getByTestId("pm-repair-history");
    await expect(timeline).toHaveText(/2$/, { timeout: 30000 });
    await timeline.click();
    await dialog.getByText(/cccccc .* aaaaaa .* Repair /).click();
    await expectAgentTabActive(page, repaired);
  } finally {
    await workspace.cleanup();
  }
});
