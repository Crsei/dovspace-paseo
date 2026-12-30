import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { preview } from "vite";
import { chromium } from "playwright";
import { unzipSync } from "fflate";

const server = await preview({
  build: { outDir: process.env.WS_DIST || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
});
const base = "http://127.0.0.1:" + server.httpServer.address().port + "/workspaces/";
const browser = await chromium.launch({
  executablePath:
    process.env.WS_CHROME ||
    (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined),
});
const out = process.env.WS_REPORT || "verify-output/final-core";
await mkdir(out, { recursive: true });
const results = [];
const failures = [];
const cases = {
  "docs-home": async ({ button, open, menu, item, dialog, p, main, save }) => {
    await open("New doc");
    const title = main.getByLabel("Document title");
    assert.equal(await title.inputValue(), "Untitled");
    await title.fill("Workspace review");
    await main.getByLabel("Owner", { exact: true }).selectOption("Sam");
    const tags = main.getByPlaceholder("Add a tag");
    await tags.fill("release");
    await tags.press("Enter");
    await main.getByLabel("Document body").fill("First edition");
    await open("Publish");
    await menu("Doc", "Move to space");
    await dialog.getByText("Design", { exact: true }).click();
    assert.equal(await main.getByLabel("Space", { exact: true }).inputValue(), "Design");
    await menu("Edit", "Duplicate doc");
    assert.match(await title.inputValue(), /copy/);
    await menu("Edit", "Delete doc");
    await dialog.getByRole("button", { name: "Delete doc" }).click();
    const rows = await save(() => menu("File", "Export list as CSV"));
    assert.match(rows.toString(), /Workspace review/);
    const data = JSON.parse(await save(() => menu("File", "Save library")));
    assert(
      data.docs.some(
        (d) => d.title === "Workspace review" && d.tags.includes("release") && d.verified,
      ),
    );
    await p.keyboard.press("Control+b");
    const rail = p.locator(".site-rail");
    await rail.locator('[aria-label="Documents & Notes"]').click();
    await p.getByRole("menuitemcheckbox", { name: "Word processor", exact: true }).waitFor();
    await p.keyboard.press("End");
    assert.equal(await p.evaluate(() => document.activeElement.innerText.trim()), "PDF workbench");
    await p.keyboard.press("Escape");
    await rail.getByLabel("Toggle Sidebar").click();
    await button("File").click();
    await p.keyboard.press("ArrowRight");
    await item("Find").or(item("Delete doc")).first().waitFor();
    return "Create → owner, tag, publish, space → duplicate/delete → CSV/JSON → collapsed sidebar and menu keyboard navigation";
  },
  "document-control": async ({ menu, open, p, dialog, main, save }) => {
    await open("Search builder");
    await dialog.getByText("Add condition").click();
    await dialog.getByLabel("Condition column").selectOption("Discipline");
    await dialog.getByLabel("Condition value").fill("Architecture");
    await dialog.getByText("Find documents").click();
    assert.equal(await main.locator("tbody tr").count(), 5);
    await open("Configure columns");
    await dialog.getByLabel("Row density").selectOption("Comfortable");
    await dialog.getByLabel("Group by").selectOption("Workflow state");
    await dialog.getByText("Apply layout").click();
    assert.equal(await main.locator(".dc-group-row").count(), 2);
    await main.locator(".dc-group-row button").first().click();
    assert((await main.locator("tbody tr:not(.dc-group-row)").count()) < 5);
    await menu("View", "Reset layout");
    await open("Upload");
    await dialog.getByLabel("Name or title").fill("New package");
    await dialog.getByLabel("Document number · optional").fill("CHECK-101");
    await dialog.getByLabel("Document tags").fill("Review");
    await dialog.getByText("Create document", { exact: true }).click();
    const work = JSON.parse(await save(() => menu("Workspace", "Save workspace")));
    assert(
      work.documents.some(
        (d) => d.title === "New package" && d.number === "CHECK-101" && d.tags === "Review",
      ),
    );
    await p.keyboard.press("Escape");
    return "Advanced conditions; grouped register and density; custom upload metadata; saved workspace JSON";
  },
  "release-timeline": async ({ menu, open, dialog, main, save }) => {
    await main.getByLabel("Time scale").selectOption("Quarters");
    await open("Create issue");
    await dialog.getByPlaceholder("Title").fill("Hand off to design");
    await dialog.getByLabel("Type", { exact: true }).selectOption("Bug");
    await dialog.getByLabel("Plan", { exact: true }).selectOption("Sprint 41");
    await dialog.getByText("Create", { exact: true }).click();
    await menu("Sprint", "Add board column");
    await dialog.getByRole("textbox").fill("QA");
    await dialog.getByRole("button", { name: "Add board column" }).click();
    await main.getByLabel("Status", { exact: true }).selectOption("QA");
    await menu("Sprint", "Complete sprint");
    await dialog.getByRole("button", { name: "Complete sprint" }).click();
    const csv = await save(() => menu("File", "Export issues as CSV"));
    assert.match(csv.toString(), /Hand off to design.*Bug.*QA.*Sprint 42/);
    return "Quarters; create issue, choose type and plan; custom status, carry unfinished work forward and verify CSV";
  },
  "team-goals": async ({ menu, dialog, main, save }) => {
    await menu("Edit", "Find issues");
    await dialog.getByRole("textbox").fill("ADM-216");
    await dialog.getByText(/Scenario compare view/).click();
    await main.getByLabel("Assignee").selectOption("Sam");
    await menu("Sprint", "Edit sprint");
    await dialog.getByLabel("Sprint goal").fill("All demos reviewed");
    await dialog.getByRole("button", { name: "Edit sprint" }).click();
    const project = JSON.parse(await save(() => menu("File", "Save project")));
    assert.equal(project.sprintGoal, "All demos reviewed");
    assert.equal(project.issues.find((d) => d.id === 216)?.owner, "Sam");
    return "Issue lookup, assignment, edit sprint goal and reloadable project download";
  },
  "vector-animation": async ({ open, menu, dialog, save, main }) => {
    await menu("Animate", "Extend by 24 frames");
    await menu("Modify", "Flip vertical");
    await open("Export");
    const json = JSON.parse(
      await save(() => dialog.getByText("Editable project", { exact: true }).click()),
    );
    assert.equal(json.frames, 168);
    assert(json.layers.some((layer) => layer.flipY));
    await open("Export");
    const png = await save(() => dialog.getByText("Current frame · PNG").click());
    assert.equal(png.subarray(1, 4).toString(), "PNG");
    await open("Export");
    const html = await save(() => dialog.getByText("Animated HTML").click());
    assert.match(html.toString(), /animateTransform/);
    await main.getByLabel("Current frame", { exact: true }).fill("12");
    return "Extend timeline, flip layer, export and inspect project, PNG, and animated HTML";
  },
  "motion-design": async ({ open, menu, p, dialog, save, main }) => {
    await open("Commands");
    await dialog.getByPlaceholder("Search commands…").fill("Composition settings");
    await dialog.getByRole("button", { name: /Composition settings/ }).click();
    await dialog.getByLabel("Width").fill("480");
    await dialog.getByLabel("Height").fill("270");
    await dialog.getByLabel("Duration").fill("1");
    await dialog.getByText("Apply", { exact: true }).click();
    await menu("Composition", "Add marker");
    assert.equal(await main.locator(".an-marker").count(), 1);
    await menu("Animation", "Graph editor");
    await main.getByRole("img", { name: "Graph editor" }).waitFor();
    await open("Export");
    const zip = unzipSync(await save(() => dialog.getByText("PNG sequence").click()));
    assert.equal(Object.keys(zip).length, 30);
    await open("Export");
    const bytes = await save(() => dialog.getByText("WebM video").click());
    assert.equal(bytes.subarray(0, 4).toString("hex"), "1a45dfa3");
    const url = await p.evaluate(
      async (data) => {
        const video = document.createElement("video");
        video.src = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: "video/webm" }));
        await new Promise((resolve, reject) => {
          video.addEventListener("loadedmetadata", resolve, { once: true });
          video.addEventListener("error", reject, { once: true });
        });
        return [video.videoWidth, video.videoHeight];
      },
      [...bytes],
    );
    assert.deepEqual(url, [480, 270]);
    return "Command palette, frame dimensions, timeline marker and curve, 30 PNGs and browser-decoded WebM";
  },
};
try {
  for (const [slug, run] of Object.entries(cases)) {
    if (process.argv[2] && !process.argv.slice(2).includes(slug)) continue;
    const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    p.setDefaultTimeout(10000);
    p.on("pageerror", (e) => failures.push({ slug, detail: e.message }));
    const main = p.locator("main");
    const dialog = p.getByRole("dialog");
    const button = (name) => main.getByRole("button", { name, exact: true }).first();
    const open = (name) => button(name).click();
    const item = (name) =>
      p
        .getByRole("menuitem", { name, exact: true })
        .or(p.getByRole("menuitemcheckbox", { name, exact: true }));
    async function menu(name, action) {
      await open(name);
      await item(action).click();
    }
    async function save(trigger) {
      const file = p.waitForEvent("download", { timeout: 30000 });
      const [download] = await Promise.all([file, trigger()]);
      return readFile(await download.path());
    }
    try {
      await p.goto(base + slug);
      await main.locator(".ws-header").waitFor();
      const detail = await run({ p, main, dialog, button, item, open, menu, save });
      console.log(slug, detail);
      results.push({ slug, detail });
    } catch (error) {
      console.log(
        slug,
        error.message.slice(0, 280),
        error.stack.split("\n").find((l) => l.includes("workspace.mjs")),
      );
      failures.push({ slug, detail: error.message.slice(0, 230) });
      await p.screenshot({ path: out + "/" + slug + "-failure.png" }).catch(() => {});
    } finally {
      await p.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
  await writeFile(out + "/checks.json", JSON.stringify({ results, failures }, null, 2));
}
if (failures.length) process.exitCode = 1;
