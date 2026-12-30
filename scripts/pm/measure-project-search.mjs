// Supplement the cold-navigation benchmark with continuous search in a warm tab.
// Capture both timestamps inside the PM frame so a busy fixture process cannot
// stretch the browser interval while Playwright is waiting for a response.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import { datasets, withDatabase, withWorkspace } from "./projects-fixture.mjs";

const repo = path.resolve(process.env.PM_REPO ?? "../project-management-agent-v4");
const out = path.resolve(process.env.PROJECTS_OUT ?? "artifacts/projects");
const builds = process.argv.slice(2).map((directory) => {
  const pm = path.resolve(directory, "pm");
  const embed = path.resolve(directory, "pm-embed");
  return { pm, embed: existsSync(embed) ? embed : pm, paseo: path.resolve(directory, "paseo") };
});
assert.equal(
  builds.length,
  2,
  "Pass the before and after directories, each with pm/ and paseo/ web exports",
);
const search = ["PRJ-00", "PRJ-001", "PRJ-0", "PRJ-01", "PRJ-012", ""];
const searchSelector = "[data-pm-toolbar-actions] input";
const rowSelector =
  "[data-pm-project] h2 button, [data-pm-project-row] td:first-child button, [data-pm-summary-row]";
const viewport = { width: 1440, height: 900 };

async function record(browser, fixture, variant, embedded, projectCount) {
  const context = await browser.newContext({ viewport, locale: "zh-CN", timezoneId: "UTC" });
  try {
    await context.addCookies([fixture.cookie]);
    const page = await context.newPage();
    const route = "/pm/" + fixture.workspace + "/projects?view=" + variant;
    await page.goto(
      fixture.origin +
        (embedded ? "/project-management?pmPath=" + encodeURIComponent(route) : route),
      { waitUntil: "domcontentloaded" },
    );
    const frame = embedded
      ? await (await page.waitForSelector("iframe[data-pm-theme=paseo]")).contentFrame()
      : page.mainFrame();
    await frame.waitForFunction(
      ({ row, projects, layout }) =>
        document.querySelectorAll(row).length === projects &&
        !document.querySelector(
          '[data-pm-progress="loading"],[data-pm-summary-row] [aria-busy=true]',
        ) &&
        (layout !== "compact" || document.querySelector("[data-pm-summary-issue]")),
      { row: rowSelector, projects: projectCount, layout: variant },
    );
    await frame.evaluate(
      async ({ input, row, projects }) => {
        await document.fonts.ready;
        const ids = Array.from(
          { length: projects },
          (_, i) => "PRJ-" + String(i + 1).padStart(3, "0"),
        );
        document.querySelector(input).addEventListener(
          "input",
          (event) => {
            const expected = new Set(ids.filter((id) => id.startsWith(event.target.value)));
            window.projectPaint = new Promise((resolve) => {
              const painted = () => {
                const nodes = document.querySelectorAll(row);
                if (
                  nodes.length !== expected.size ||
                  !Array.from(nodes).every((button) => {
                    const item = button.closest(
                      "[data-pm-project],[data-pm-project-row],[data-pm-summary-row]",
                    );
                    return expected.has(
                      item.dataset.pmProject ??
                        item.dataset.pmProjectRow ??
                        item.dataset.pmSummaryRow,
                    );
                  })
                ) {
                  if (performance.now() - event.timeStamp > 10000) return resolve(null);
                  requestAnimationFrame(painted);
                  return;
                }
                requestAnimationFrame(() =>
                  resolve(Math.round(performance.now() - event.timeStamp)),
                );
              };
              requestAnimationFrame(painted);
            });
          },
          true,
        );
      },
      { input: searchSelector, row: rowSelector, projects: projectCount },
    );
    const times = [];
    for (let i = 0; i < 5; i++)
      for (const q of search) {
        await frame.locator(searchSelector).fill(q);
        const ms = await frame.evaluate(() => window.projectPaint);
        assert.ok(ms > 0, "Search did not paint the requested projects");
        times.push(ms);
      }
    return times;
  } finally {
    await context.close();
  }
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--host-resolver-rules=MAP localhost ~NOTFOUND"],
});
const report = {
  browser: browser.version(),
  viewport,
  search,
  datasets,
  samples: [],
  failures: [],
};
async function measureBuild(key, fixture, projectCount) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const times = await record(browser, fixture, key.layout, key.mode === "paseo", projectCount);
      report.samples.push({ ...key, times });
      console.log("P95", times.toSorted((a, b) => a - b)[28]);
      break;
    } catch (error) {
      report.failures.push({ ...key, attempt, reason: error.name });
      if (attempt === 3) throw error;
    }
  }
  await writeFile(path.join(out, "continuous-search.json"), JSON.stringify(report, null, 2) + "\n");
}

try {
  await withDatabase(repo, async (create) => {
    for (const [size, dataset] of Object.entries(datasets)) {
      const roots = { ...builds[0] };
      await withWorkspace(create, repo, roots, dataset, async (fixture) => {
        for (const layout of ["cover", "browse", "table", "compact"])
          for (const mode of ["pm", "paseo"]) {
            for (const [i, build] of builds.entries()) {
              roots.pm = mode === "pm" ? build.pm : build.embed;
              roots.paseo = build.paseo;
              const key = { size, mode, layout, version: i === 0 ? "before" : "after" };
              console.log(size, mode, layout, key.version);
              await measureBuild(key, fixture, dataset.projects);
            }
          }
      });
    }
  });
} finally {
  await browser.close();
}
