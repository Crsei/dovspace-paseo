// Drive the PM iframe through the same-origin navigation contract. The parent
// only hosts the frame. The API, files and membership belong to the fixture.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";

const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const pm = path.resolve(process.argv[2] ?? path.join(repo, "apps/web/dist"));
const out = path.resolve(process.env.PM_MOTION_OUT ?? "artifacts/pm-motion");
const index = createHash("sha256")
  .update(await readFile(path.join(pm, "index.html")))
  .digest("hex");
const projects = "[data-pm-project] h2 button";
// The unified reader keeps its outer frame while loading a chapter.
const storyArticle = 'article[aria-label="阅读产品故事"],article[aria-label="Read product story"]';
const routes = [
  ["home", "home", '[data-pm-page="workspace-home"]'],
  ["notifications", "notifications", 'nav[aria-label*="通知来源"],[data-inbox-delivery-link]'],
  ["members", "members?tab=members", '[data-pm-people-tab="members"]'],
  ["teams", "members?tab=teams", '[data-pm-people-tab="teams"]'],
  ["settings", "settings/general", "[data-settings-content]"],
  ["projects", "projects?view=cover", projects],
  ["table", "projects?view=table", "[data-pm-project-row]"],
  ["compact", "projects?view=compact", "[data-pm-summary-row]"],
  [
    "workbench",
    "projects/PRJ-001/workbench?view=pending",
    '[data-testid="workbench-list"],main[data-pm-reader],main[data-pm-route-page]',
  ],
  ["story", "projects/PRJ-001/story", storyArticle],
  ["tasks", "issues", "[data-pm-task-collection]"],
  ["mine", "issues?scope=mine", "[data-pm-task-collection]"],
  ["calendar", "issues?view=calendar", "[data-pm-task-collection]"],
  ["overview", "projects/PRJ-001/overview", '[data-pm-page="project-overview"]'],
];

function intercept(url, _request, response) {
  if (url.pathname !== "/frame") return false;
  response.setHeader("Content-Type", "text/html");
  response.end(`<!doctype html><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style>
    <iframe data-pm-theme="paseo" data-pm-navigation="tabs"></iframe>
    <script>document.querySelector("iframe").src="/pm/"+location.search.slice(1)+"/projects?view=cover"</script>`);
  return true;
}

function recordAnimations() {
  const events = (window.motionLog = []);
  // Keep the timing in the PM frame. An animation event may arrive after the
  // cleanup deadline on a busy host, so retain dropped markers separately.
  window.navigationAt = 0;
  window.lateStarts = 0;
  // Track tagging separately from browser playback. A detached placeholder
  // can receive a marker without ever producing an animationstart event.
  window.entranceMarkers = 0;
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.target.hasAttribute(record.attributeName)) window.entranceMarkers++;
    }
  });
  observer.observe(document, {
    subtree: true,
    attributeFilter: ["data-pm-enter-target", "data-pm-row-enter"],
  });
  addEventListener("message", (event) => {
    if (
      event.source === parent &&
      event.origin === location.origin &&
      event.data?.type === "paseo:pm-navigate"
    )
      window.navigationAt = performance.now();
  });
  addEventListener(
    "animationstart",
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      let kind;
      if (target.matches(".pm-page-exit")) kind = "exit";
      else if (target.matches("[data-pm-row-enter]")) kind = "row";
      else if (target.matches("[data-pm-enter-target]")) kind = "block";
      else {
        if (/riseIn|pm-row-in/.test(event.animationName)) window.lateStarts++;
        return;
      }
      const style = getComputedStyle(target);
      events.push({
        kind,
        at: Math.round(performance.now() - window.navigationAt),
        ms: Math.round(parseFloat(style.animationDuration) * 1000),
        delay: Math.round(parseFloat(style.animationDelay) * 1000),
        mode: target.closest("[data-pm-nav]")?.dataset.pmNav,
        invalid:
          kind !== "exit" &&
          (target.matches("[aria-busy=true],[role=status],[data-pm-agent-host]") ||
            Boolean(target.closest("[role=dialog],.pm-page-exit"))),
      });
    },
    true,
  );
}

async function sample(frame, id) {
  // Let the longest 700ms cleanup deadline expire, including one more frame.
  return frame.evaluate(async (name) => {
    await new Promise((resolve) => setTimeout(resolve, 900));
    await new Promise(requestAnimationFrame);
    const events = window.motionLog.splice(0);
    const lateStarts = window.lateStarts;
    window.lateStarts = 0;
    const tagged = window.entranceMarkers;
    window.entranceMarkers = 0;
    return {
      name,
      mode: document.documentElement.dataset.pmMotion,
      firstEntranceMs: events.find((event) => event.kind !== "exit")?.at ?? null,
      tagged,
      lateStarts,
      blocks: events.filter((e) => e.kind === "block").length,
      rows: events.filter((e) => e.kind === "row").length,
      exits: events.filter((e) => e.kind === "exit").length,
      invalid: events.some((e) => e.invalid),
      durations: [...new Set(events.map((e) => e.ms))],
      pending: document.querySelectorAll(
        "[data-pm-enter-target],[data-pm-row-enter],.pm-page-exit,[data-pm-nav]",
      ).length,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  }, id);
}

async function visit(browser, fixture, width, reducedMotion) {
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    locale: "zh-CN",
    timezoneId: "UTC",
    reducedMotion,
  });
  const result = { width, reducedMotion, steps: [], errors: [], missing: [] };
  try {
    await context.addCookies([fixture.cookie]);
    await context.addInitScript(recordAnimations);
    const page = await context.newPage();
    page.on("pageerror", (error) => result.errors.push(error.name));
    await page.goto(fixture.origin + "/frame?" + fixture.workspace, {
      waitUntil: "domcontentloaded",
    });
    const frame = await (await page.waitForSelector("iframe")).contentFrame();
    const root = frame.locator("[data-pm-route-surface]");
    await frame.waitForFunction(
      (selector) => document.querySelectorAll(selector).length === 6,
      projects,
    );
    result.steps.push(await sample(frame, "first"));
    const filter = root.locator("[data-pm-toolbar-actions] input");
    await filter.fill("PRJ-002");
    await frame.waitForFunction(
      (selector) => document.querySelectorAll(selector).length === 1,
      projects,
    );
    await filter.fill("");
    await frame.waitForFunction(
      (selector) => document.querySelectorAll(selector).length === 6,
      projects,
    );
    result.steps.push(await sample(frame, "filter"));
    const navigate = (suffix) =>
      page.evaluate(
        (target) => {
          document
            .querySelector("iframe")
            .contentWindow.postMessage(
              { type: "paseo:pm-navigate", path: target },
              location.origin,
            );
        },
        "/pm/" + fixture.workspace + "/" + suffix,
      );
    // Ask for the pending queue explicitly. An unqualified workbench link
    // restores the last reading view, which may be the story from the prior pass.
    const cases = reducedMotion === "reduce" ? routes.slice(0, 6) : routes;
    for (const [id, route, selector] of cases) {
      await navigate(route);
      await frame.waitForFunction(
        ({ dest, id: pageId }) => {
          if (pageId === "story")
            return (
              location.pathname.endsWith("/story") ||
              new URLSearchParams(location.search).get("view") === "story"
            );
          return location.pathname + location.search === dest;
        },
        { dest: "/pm/" + fixture.workspace + "/" + route, id },
      );
      await root
        .locator(selector)
        .first()
        .waitFor({ state: "visible", timeout: 15000 })
        .catch(() => result.missing.push(id));
      result.steps.push(await sample(frame, id));
      if (id === "story")
        result.unified = await root.locator("[data-testid=unified-workbench]").isVisible();
    }
    // A second entry must restore the story on the unified reader. Older Web
    // exports keep their independent story route and have no such preference.
    if (result.unified) {
      await navigate("projects/PRJ-001/workbench");
      await frame.waitForFunction(
        () =>
          location.pathname.endsWith("/workbench") &&
          new URLSearchParams(location.search).get("view") === "story",
      );
      await root.locator(storyArticle).first().waitFor({ state: "visible" });
      result.steps.push(await sample(frame, "restored-story"));
    }
    await frame.evaluate(() => {
      document.documentElement.dataset.pmMotion = "reduce";
    });
    await navigate("members?tab=teams");
    await root.locator('[data-pm-people-tab="teams"]').waitFor({ state: "visible" });
    result.steps.push(await sample(frame, "app-reduce"));
    return result;
  } finally {
    await context.close();
  }
}

function verify(run) {
  assert.deepEqual(run.errors, []);
  assert.deepEqual(run.missing, []);
  for (const step of run.steps) {
    const label = run.width + " " + step.name;
    assert.equal(step.invalid, false, label);
    assert.equal(step.lateStarts, 0, label);
    assert.equal(step.pending, 0, label);
    assert.ok(step.overflow <= 1, label);
    if (run.reducedMotion === "reduce" || step.name === "app-reduce" || step.name === "filter") {
      assert.equal(step.blocks + step.rows + step.exits, 0, label);
      assert.equal(step.tagged, 0, label);
    } else {
      assert.ok(step.blocks + step.rows > 0, `${label} had ${step.tagged} markers but no entrance`);
      if (["first", "home", "compact"].includes(step.name)) assert.ok(step.rows > 0, label);
      if (["teams", "mine"].includes(step.name)) assert.ok(step.durations.includes(260), label);
    }
  }
}

await mkdir(out, { recursive: true });
await withDatabase(repo, async (create) => {
  await withWorkspace(
    create,
    repo,
    { pm, intercept },
    { projects: 6, tasksPerProject: 6 },
    async (fixture) => {
      const browser = await chromium.launch({
        channel: "chrome",
        args: ["--no-proxy-server", "--host-resolver-rules=MAP localhost ~NOTFOUND"],
      });
      const report = { index, browser: browser.version(), runs: [] };
      try {
        for (const [width, mode] of [
          [1440, "no-preference"],
          [390, "no-preference"],
          [1440, "reduce"],
        ]) {
          const run = await visit(browser, fixture, width, mode);
          report.runs.push(run);
          await writeFile(path.join(out, "motion.json"), JSON.stringify(report, null, 2) + "\n");
          console.log(width, mode, run.steps.length, "states");
        }
        report.runs.forEach(verify);
      } finally {
        await browser.close();
      }
    },
  );
});
