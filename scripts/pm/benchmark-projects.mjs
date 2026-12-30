#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, mkdir, rename, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { chromium } from "playwright";
import { datasets, withDatabase, withWorkspace } from "./projects-fixture.mjs";

const host = path.resolve(process.env.PASEO_REPO ?? ".");
const repo = path.resolve(process.env.PM_REPO ?? "../project-management-agent-v4");
const roots = {
  pm: path.resolve(process.env.PM_FLOW_WEB ?? path.join(repo, "apps/web/dist")),
  paseo: path.resolve(process.env.WB_PASEO ?? path.join(host, "packages/app/dist")),
};
const standalone = roots.pm;
const embeddedWeb = path.resolve(process.env.PROJECTS_EMBED_WEB ?? standalone);
const out = path.resolve(process.env.PROJECTS_OUT ?? "artifacts/projects");
const layouts = ["cover", "browse", "table", "compact"];
const viewport = { width: 1440, height: 900 };
const search = ["PRJ-00", "PRJ-001", "PRJ-0", "PRJ-01", "PRJ-012", ""];
const smoke = process.argv.includes("--smoke");
const switches = process.argv.includes("--switch");
const coldOnly = process.argv.includes("--cold-only");
assert.ok(!coldOnly || !switches, "Choose cold starts or sidebar switches");
const row =
  "[data-pm-project] h2 button, [data-pm-project-row] td:first-child button, [data-pm-summary-row]";
const input = "[data-pm-toolbar-actions] input";
const head = (dir) =>
  execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const digest = async (dir) =>
  createHash("sha256")
    .update(await readFile(path.join(dir, "index.html")))
    .digest("hex");

// Runs before React in both documents. Only the top-level observer counts long
// tasks, including its same-origin descendants. Keep PM and host commits separate.
function instrument(selector) {
  const stats = (window.projectsStats = { commits: [], tasks: [], input: 0, click: 0 });
  const now = () => performance.timeOrigin + performance.now();
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    inject: () => 1,
    onCommitFiberUnmount() {},
    onCommitFiberRoot() {
      stats.commits.push(now());
    },
  };
  if (window === top) {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        stats.tasks.push([performance.timeOrigin + e.startTime, e.duration]);
    }).observe({ type: "longtask", buffered: true });
  }
  for (const event of ["input", "click"]) {
    document.addEventListener(
      event,
      (e) => {
        stats[event] = performance.timeOrigin + e.timeStamp;
      },
      true,
    );
  }
  if (!location.pathname.startsWith("/pm/")) return;
  function check() {
    const button = document.querySelector(selector);
    if (button && !button.disabled) {
      const r = button.getBoundingClientRect();
      const x = r.left + r.width / 2,
        y = r.top + r.height / 2;
      const frame = window.frameElement?.getBoundingClientRect();
      if (
        button.contains(document.elementFromPoint(x, y)) &&
        (!frame ||
          top.document.elementFromPoint(frame.left + x, frame.top + y) === window.frameElement)
      ) {
        requestAnimationFrame(() => {
          stats.ready = now();
        });
        return;
      }
    }
    requestAnimationFrame(check);
  }
  requestAnimationFrame(check);
}

async function measure(browser, fixture, { mode, layout, projects, trial }) {
  const embedded = mode === "paseo";
  const context = await browser.newContext({ viewport, locale: "zh-CN", timezoneId: "UTC" });
  try {
    await context.addCookies([fixture.cookie]);
    await context.addInitScript(instrument, row);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const cdp = await context.newCDPSession(page);
    const requests = new Map();
    let offset;
    await cdp.send("Network.enable");
    cdp.on("Network.requestWillBeSent", (e) => {
      if (!e.request.url.startsWith(fixture.origin + "/")) return;
      offset ??= (e.wallTime - e.timestamp) * 1000;
      const pathname = new URL(e.request.url).pathname;
      requests.set(e.requestId, {
        at: e.timestamp * 1000 + offset,
        api: pathname.startsWith("/pm-api/"),
      });
    });
    cdp.on("Network.loadingFinished", (e) => {
      const item = requests.get(e.requestId);
      if (item)
        Object.assign(item, { end: e.timestamp * 1000 + offset, bytes: e.encodedDataLength });
    });
    page.on("response", (res) => {
      const url = new URL(res.url());
      if (url.pathname.startsWith("/pm-api/api/") && res.status() >= 400)
        errors.push(res.status() + " " + url.pathname.replace(fixture.workspace, "<workspace>"));
    });

    const route = `/pm/${fixture.workspace}/projects?view=${layout}`;
    await page.goto(
      fixture.origin +
        (embedded ? "/project-management?pmPath=" + encodeURIComponent(route) : route),
      { waitUntil: "domcontentloaded" },
    );
    const frame = embedded
      ? await (await page.waitForSelector("iframe[data-pm-theme=paseo]")).contentFrame()
      : page.mainFrame();
    const start = await page.evaluate(() => performance.timeOrigin);
    try {
      await frame.waitForFunction(() => window.projectsStats?.ready);
    } catch (error) {
      console.error("Projects did not become interactive", {
        mode,
        layout,
        trial,
        errors,
        rows: await frame.locator(row).count(),
        alerts: await frame.getByRole("alert").count(),
      });
      await page.screenshot({ path: path.join(out, "failed.png") });
      throw error;
    }
    const ready = await frame.evaluate(() => window.projectsStats.ready);
    const marks = [["cold", start, ready]];
    const paint = () =>
      frame.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => resolve(performance.timeOrigin + performance.now())),
            ),
          ),
      );
    const action = async (name, selector) => {
      await frame.locator(selector).waitFor();
      const end = await paint();
      const begin = await frame.evaluate(() => window.projectsStats.click);
      assert.ok(begin >= ready);
      marks.push([name, begin, end]);
    };
    await frame.waitForFunction(
      (args) =>
        document.querySelectorAll(args.row).length === args.projects &&
        !document.querySelector(
          '[data-pm-progress="loading"],[data-pm-summary-row] [aria-busy=true]',
        ) &&
        (args.layout !== "compact" || document.querySelector("[data-pm-summary-issue]")),
      { row, projects, layout },
    );
    await frame.evaluate(() => document.fonts.ready.then(() => true));
    marks.push(["loaded", start, await paint()]);
    // Cold starts stop before search or any transition into a project.
    if (coldOnly) return await measurements();
    for (const query of search) {
      await frame.locator(input).fill(query);
      const expected = Array.from(
        { length: projects },
        (_, i) => "PRJ-" + String(i + 1).padStart(3, "0"),
      ).filter((id) => id.startsWith(query));
      await frame.waitForFunction(
        (args) => {
          const buttons = document.querySelectorAll(args.row);
          return (
            buttons.length === args.expected.length &&
            Array.from(buttons).every((button) => {
              const item = button.closest(
                "[data-pm-project],[data-pm-project-row],[data-pm-summary-row]",
              );
              return args.expected.includes(
                item.dataset.pmProject ?? item.dataset.pmProjectRow ?? item.dataset.pmSummaryRow,
              );
            })
          );
        },
        { row, expected },
      );
      const end = await paint();
      marks.push(["search", await frame.evaluate(() => window.projectsStats.input), end]);
    }
    const times = await frame.evaluate(async (selector) => {
      let scroller = document.querySelector(selector).parentElement;
      while (
        scroller &&
        (scroller.clientHeight >= scroller.scrollHeight ||
          !/auto|scroll/.test(getComputedStyle(scroller).overflowY))
      )
        scroller = scroller.parentElement;
      if (!scroller) throw new Error("No scrollable Projects list");
      const now = () => performance.timeOrigin + performance.now();
      const result = [];
      for (const target of [Math.min(480, scroller.scrollHeight - scroller.clientHeight), 0]) {
        const begin = now();
        scroller.scrollTop = target;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (Math.abs(scroller.scrollTop - target) > 1) throw new Error("List did not scroll");
        result.push([begin, now()]);
      }
      return result;
    }, row);
    for (const [begin, end] of times) marks.push(["scroll", begin, end]);

    const id = "PRJ-" + String(2 + trial).padStart(3, "0");
    if (layout === "compact") {
      await frame.locator(`[data-pm-summary-row="${id}"]`).click();
      await action("summary", `[data-pm-summary-project="${id}"]`);
      await frame.locator(`[data-pm-summary-project="${id}"]`).click();
    } else {
      await frame
        .locator(
          layout === "table"
            ? `[data-pm-project-row="${id}"] td:first-child button`
            : `[data-pm-project="${id}"] h2 button`,
        )
        .click();
    }
    await action("open", `[data-pm-project-workspace="${id}"] h1`);
    const back = await frame.evaluate(() => {
      const begin = performance.timeOrigin + performance.now();
      history.back();
      return begin;
    });
    await frame.locator(row).first().waitFor();
    marks.push(["back", back, await paint()]);
    assert.equal(new URL(frame.url()).searchParams.get("view"), layout);
    // The project sidebar is shared across layouts. Measure it separately so a
    // switch does not populate caches before the return-to-list measurement.
    if (switches) {
      for (let step = 0; step < 6; step++) {
        const target = step % 2 === 0 ? "PRJ-001" : "PRJ-002";
        await frame
          .locator(`a[data-navigation-close][href$="/projects/${target}"]`)
          .first()
          .click();
        await action(step ? "switch" : "enter", `[data-pm-project-workspace="${target}"] h1`);
      }
    }
    return await measurements();
    async function measurements() {
      const app = await frame.evaluate(() => window.projectsStats);
      const top = embedded ? await page.evaluate(() => window.projectsStats) : app;
      assert.ok(app.commits.length > 0, "Missing PM React measurements");
      assert.deepEqual(errors, []);
      return marks
        .filter(([phase]) => !switches || phase === "switch")
        .map(([phase, begin, end]) => {
          const between = (t) => t >= begin && t < end;
          assert.ok(end > begin && begin >= start && end - begin < 60000);
          const network = [...requests.values()];
          const tasks = top.tasks.filter(([t]) => between(t));
          return {
            phase,
            ms: Math.round(end - begin),
            requests: network.filter((e) => between(e.at)).length,
            api: network.filter((e) => e.api && between(e.at)).length,
            bytes: network.reduce((n, e) => n + (between(e.end) ? e.bytes : 0), 0),
            longTasks: tasks.length,
            longMs: Math.round(tasks.reduce((sum, [, ms]) => sum + ms, 0)),
            commits: app.commits.filter(between).length,
            hostCommits: embedded ? top.commits.filter(between).length : 0,
          };
        });
    }
  } finally {
    await context.close();
  }
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--host-resolver-rules=MAP localhost ~NOTFOUND"],
});
try {
  const report = {
    started: new Date().toISOString(),
    browser: browser.version(),
    node: process.version,
    viewport,
    datasets,
    search,
    pm: head(repo),
    paseo: head(host),
    pmIndex: await digest(roots.pm),
    embedIndex: await digest(embeddedWeb),
    paseoIndex: await digest(roots.paseo),
    samples: [],
  };
  const sequenceFile = smoke ? "smoke.json" : "samples.json";
  const filename = coldOnly ? "cold.json" : sequenceFile;
  const destination = path.join(out, switches ? "switches.json" : filename);
  if (process.argv.includes("--resume")) {
    const previous = JSON.parse(await readFile(destination, "utf8"));
    // Earlier samples used the same PM build in both modes.
    previous.embedIndex ??= previous.pmIndex;
    for (const key of [
      "browser",
      "node",
      "viewport",
      "datasets",
      "search",
      "pm",
      "paseo",
      "pmIndex",
      "embedIndex",
      "paseoIndex",
    ]) {
      assert.deepEqual(previous[key], report[key], `Cannot resume after changing ${key}`);
    }
    report.samples = previous.samples;
    report.resumed = [
      ...(previous.resumed ?? []),
      { at: report.started, after: previous.samples.length },
    ];
    report.started = previous.started;
  }
  const runs = switches || smoke ? 1 : 5;
  const views = switches ? ["table"] : layouts;
  await withDatabase(repo, async (create) => {
    for (const [size, dataset] of Object.entries(datasets)) {
      if (report.samples.filter((item) => item.size === size).length === 2 * runs * views.length)
        continue;
      console.log("Preparing", size);
      await withWorkspace(create, repo, roots, dataset, async (fixture) => {
        for (let trial = 0; trial < runs; trial++)
          for (const layout of views)
            for (const mode of ["pm", "paseo"]) {
              if (
                report.samples.some(
                  (item) =>
                    item.size === size &&
                    item.layout === layout &&
                    item.mode === mode &&
                    item.trial === trial,
                )
              )
                continue;
              const key = { size, layout, mode, trial };
              roots.pm = mode === "pm" ? standalone : embeddedWeb;
              console.log("Measuring", size, layout, mode, trial + 1);
              const measurements = await measure(browser, fixture, {
                ...key,
                projects: dataset.projects,
              });
              console.log(measurements.map((m) => m.ms).join(" "));
              report.samples.push({ ...key, measurements });
              await writeFile(destination + ".tmp", JSON.stringify(report, null, 2) + "\n");
              await rename(destination + ".tmp", destination);
            }
      });
    }
  });
} finally {
  await browser.close();
}
