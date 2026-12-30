// Run a PM Web build against disposable data. The host plugin has its own navigation tests.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const { PM_FLOW_WEB: web, PROJECTS_EMBED_WEB: paired, PM_FLOW_EVIDENCE: out } = process.env;
assert(web && out, "Set PM_FLOW_WEB and PM_FLOW_EVIDENCE to the build and evidence directories");
const roots = { pm: path.resolve(web) };
await mkdir(out, { recursive: true });
const report = [];

async function exercise(browser, state, label, width, limited = false) {
  const { workspace, cookie, fixture, origin } = state;
  const tag = [label, width, limited ? "limited" : "editor"].join("-");
  const context = await browser.newContext({
    locale: "zh-CN",
    hasTouch: width === 390,
    reducedMotion: "reduce",
    viewport: { width, height: width === 390 ? 844 : 960 },
  });
  try {
    if (limited) {
      const member = await fixture.member("项目查看者");
      await fixture.command("SetWorkspaceMember", {
        userId: member.user.id,
        capabilities: ["domain.read"],
        projectIds: ["PRJ-001", "PRJ-002"],
      });
      const [name, value] = member.cookie.split("=");
      await context.addCookies([{ ...cookie, name, value }]);
    } else await context.addCookies([cookie]);

    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const root = origin + "/pm/" + workspace;
    const go = (route) => page.goto(root + route, { waitUntil: "domcontentloaded" });
    const shot = (name) =>
      page.screenshot({ path: path.join(out, tag + "-" + name + ".png"), animations: "disabled" });
    const nav = page.locator("nav[data-pm-sidebar]:visible").first();
    const menu = (id) => nav.getByTestId("project-menu-" + id);
    const create = nav.getByRole("button", { name: "新建项目", exact: true });
    const dialog = page.getByTestId("project-settings-dialog");
    const editor = page.getByRole("dialog", { name: "新建项目", exact: true });
    const mode = page.getByRole("combobox", { name: "讲解模式", exact: true });
    const choose = (name) => page.getByRole("menuitem", { name, exact: true }).click();
    const openNav = async () => {
      if (width === 390 && !(await nav.isVisible())) {
        await page.getByRole("button", { name: "展开侧栏", exact: true }).first().click();
      }
      await menu("PRJ-001").waitFor();
    };
    const firstPin = nav.locator("li[data-pinned]").first();
    const overview = page.locator('[data-pm-page="project-overview"]');
    await go("/projects/PRJ-001/overview");
    await overview.waitFor();
    // With no tasks, there is a real hint in the content but no separate toolbar.
    await overview.locator("[data-explanation]").first().waitFor();
    assert.equal(await mode.count(), 0);
    await shot("overview");
    await openNav();
    assert.equal(await create.count(), limited ? 0 : 1);
    if (limited) assert.equal(await menu("PRJ-003").count(), 0);
    await menu("PRJ-002").click();
    await choose("置顶项目");
    await firstPin.getByTestId("project-menu-PRJ-002").waitFor();
    assert.equal(page.url(), root + "/projects/PRJ-001/overview");
    await shot("pinned");
    await page.reload({ waitUntil: "domcontentloaded" });
    await overview.waitFor();
    await openNav();
    await firstPin.getByTestId("project-menu-PRJ-002").waitFor();
    await menu("PRJ-002").click();
    await choose("取消置顶");
    await firstPin.waitFor({ state: "hidden" });

    if (!limited) {
      await menu("PRJ-001").click();
      await choose("项目设置");
      await mode.click();
      await page.getByRole("option", { name: "专业", exact: true }).click();
      await shot("settings");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      await overview.locator("[data-explanation=expert]").first().waitFor();
      await openNav();
      await menu("PRJ-002").click();
      await choose("项目设置");
      assert.equal(await mode.innerText(), "自动");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      await openNav();
      const before = page.url();
      await create.click();
      await editor.getByTestId("new-task-title").waitFor();
      await page.keyboard.press("Escape");
      await editor.waitFor({ state: "hidden" });
      assert.equal(page.url(), before);
      await openNav();
      await create.click();
      const title = "侧栏项目 " + tag;
      await editor.getByTestId("new-task-title").fill(title);
      await editor.getByTestId("field-goal").fill("核对新建和置顶");
      await shot("creator");
      await editor.getByTestId("create-task-submit").click();
      await page.getByRole("heading", { name: title }).first().waitFor();
      assert.match(page.url(), /\/projects\/PRJ-\d+\/overview/);
      await openNav();
      await nav.getByText(title, { exact: true }).first().waitFor();
      const snapshot = await fixture.request("/api/v1/workspaces/" + workspace + "/core/workspace");
      assert.equal(snapshot.body.files.filter((file) => file.entity.title === title).length, 1);
      await go("/projects?newProject=1");
      await editor.getByTestId("new-task-title").waitFor();
      await page.waitForURL(root + "/projects");
      await page.keyboard.press("Escape");
      await editor.waitFor({ state: "hidden" });
      await go("/projects/PRJ-001/overview?panel=settings");
      assert.equal(await mode.innerText(), "专业");
    }
    assert.deepEqual(errors, []);
    report.push(tag);
    console.log("Passed", tag);
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({ channel: "chrome" });
try {
  await withDatabase(repo, (create) =>
    withWorkspace(create, repo, roots, { projects: 6, tasksPerProject: 0 }, async (state) => {
      for (const [label, dir] of [
        ["pm", web],
        ["paired", paired],
      ]) {
        if (!dir) continue;
        roots.pm = path.resolve(dir);
        for (const width of [1440, 390]) await exercise(browser, state, label, width);
        await exercise(browser, state, label, 1440, true);
      }
    }),
  );
  await writeFile(path.join(out, "checks.json"), JSON.stringify(report, null, 2) + "\n");
} finally {
  await browser.close();
}
