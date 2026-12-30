// Compare two PM Web builds against their own disposable PM, worker and Markdown root.
// The fixture sends only same-origin requests. No accounts or hosts are supplied by the caller.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";

const [mode, before, after] = process.argv.slice(2);
assert.ok(
  ["embedded", "standalone"].includes(mode) && before && after,
  "Usage: node scripts/pm/compare-open.mjs embedded|standalone OLD_DIST NEW_DIST",
);
const out = path.resolve(process.env.PM_OPEN_OUT ?? "artifacts/pm-open", mode);
const current = path.resolve(process.env.PM_REPO ?? "../project-management-agent-v4");
const old = path.resolve(process.env.PM_BEFORE_REPO ?? current);
const rounds = Number(process.env.PM_OPEN_ROUNDS ?? 6);
const widths = (process.env.PM_OPEN_WIDTHS ?? "1440,390").split(",").map(Number);
assert.ok(
  Number.isSafeInteger(rounds) && rounds > 0 && widths.every((w) => w === 1440 || w === 390),
);
const dataset = { projects: 6, tasksPerProject: 6 };
const projects = "[data-pm-project] h2 button";
const settings = ["settings", "settings/general", "[data-settings-content] h2"];
const tasks = ["tasks", "issues", ".task-list-title, [data-board-card], [data-work-item]"];
const workbench = [
  "workbench",
  "projects/PRJ-001/workbench?view=pending",
  '[data-testid="workbench-list"], main[data-pm-reader] h1',
];
const sequence = [
  ["home", "home", '[data-pm-page="workspace-home"]'],
  ["notifications", "notifications", 'nav[aria-label*="通知来源"], [data-inbox-delivery-link]'],
  ["members", "members?tab=members", '[data-pm-people-tab="members"]'],
  settings,
  tasks,
  workbench,
  ["projects", "projects?view=cover", projects],
];
// These warnings apply to the first navigation from the project list in this exact sequence.
const budgets = {
  settings: { ms: 400, scripts: 6, bytes: 250000 },
  tasks: { ms: 700, scripts: 14, bytes: 650000 },
  workbench: { ms: 1000, scripts: 18, bytes: 750000 },
};
const offlineAgent = new Set([
  "/pm-api/agent/api/collaboration/task-sessions/events",
  "/pm-api/agent/api/access",
  "/pm-api/agent/api/task-deliveries/signals",
]);

async function digest(file) {
  return createHash("sha256")
    .update(await readFile(file))
    .digest("hex");
}

async function version(repo, web) {
  const html = await readFile(path.join(web, "index.html"), "utf8");
  const names = [...html.matchAll(/(?:src|href)="\/pm\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  const bytes = await Promise.all(names.map((name) => readFile(path.join(web, name))));
  return {
    index: await digest(path.join(web, "index.html")),
    core: await digest(path.join(repo, "packages/pm-core/index.ts")),
    routes: await digest(path.join(repo, "apps/server/pm/src/routes/core-routes.ts")),
    scripts: names.length,
    bytes: bytes.reduce((n, b) => n + b.length, 0),
  };
}

function intercept(url, _req, res) {
  if (url.pathname !== "/reader") return false;
  res.setHeader("Content-Type", "text/html");
  res.end(`<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
    <style>body{margin:0}iframe{height:100vh;width:100vw;border:0;display:block}</style>
    <iframe data-pm-theme="paseo" data-pm-navigation="tabs"></iframe>
    <script>document.querySelector("iframe").src="/pm/"+location.search.slice(1)+"/projects?view=cover"</script>`);
  return true;
}

// Record timing and selectors in the frame. Driver round trips and fixed waits stay outside ms.
function record() {
  performance.setResourceTimingBufferSize(3000);
  window.pmOpen = { at: 0, path: "", animations: [], longTasks: [] };
  const info = window.pmOpen;
  new PerformanceObserver((list) => {
    for (const item of list.getEntries()) info.longTasks.push([item.startTime, item.duration]);
  }).observe({ type: "longtask", buffered: true });
  addEventListener(
    "message",
    (event) => {
      if (
        event.origin !== location.origin ||
        event.source !== parent ||
        event.data?.type !== "paseo:pm-navigate"
      )
        return;
      info.at = performance.now();
      info.path = event.data.path;
    },
    true,
  );
  addEventListener(
    "animationstart",
    (event) => {
      if (/riseIn|pm-row-in/.test(event.animationName) && !event.target.closest(".pm-page-exit"))
        info.animations.push(performance.now());
    },
    true,
  );
}

function watch(page, run) {
  page.on("pageerror", (err) => run.errors.push(err.name));
  page.on("response", (response) => {
    if (response.status() < 400) return;
    const pathname = new URL(response.url()).pathname;
    if (response.status() === 404 && offlineAgent.has(pathname)) run.agentUnavailable++;
    else run.errors.push("HTTP " + response.status());
  });
  page.on("requestfailed", (request) => {
    const url = new URL(request.url());
    const reason = request.failure()?.errorText;
    if (
      (url.pathname.startsWith("/pm/assets/") || url.pathname.startsWith("/pm-api/api/")) &&
      reason !== "net::ERR_ABORTED"
    )
      run.errors.push(reason);
  });
}

async function readDestination(frame, destination, step, iteration) {
  // Wait for a real row or heading to remain laid out through the next frame.
  return frame.evaluate(
    async ({ id, selector, target, lap }) => {
      const next = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const { at: start, animations, longTasks } = window.pmOpen;
      const route = () => location.pathname + location.search === target;
      const visible = (node) =>
        node.isConnected &&
        node.getClientRects().length &&
        getComputedStyle(node).visibility !== "hidden" &&
        !node.closest(".pm-page-exit,[hidden],[inert]");
      const findItem = () => {
        const root = document.querySelector("[data-pm-route-surface]");
        return root && Array.from(root.querySelectorAll(selector)).find(visible);
      };
      // A row can have geometry while an ancestor is still transparent.
      // This probe approximates visibility and cannot measure compositor presentation.
      const inView = (item) => {
        const rect = item.getBoundingClientRect();
        if (
          rect.bottom <= 0 ||
          rect.right <= 0 ||
          rect.top >= innerHeight ||
          rect.left >= innerWidth
        )
          return false;
        let opacity = 1;
        for (let el = item; el; el = el.parentElement) {
          opacity *= Number(getComputedStyle(el).opacity);
          if (opacity <= 0.05) return false;
        }
        return true;
      };
      let end;
      let content;
      while (performance.now() - start < 20000) {
        await next();
        if (!route()) continue;
        const item = findItem();
        if (!item) continue;
        await next();
        if (route() && visible(item)) {
          end = performance.now();
          content = item;
          break;
        }
      }
      if (!end) throw new Error("Missing content for " + id);
      let visibleMs = null;
      // Keep the resource observation window fixed across both builds.
      const deadline = end + 750;
      while (route() && performance.now() < deadline) {
        if (!content || !visible(content)) content = findItem();
        if (content && inView(content)) {
          visibleMs = Math.round(performance.now() - start);
          break;
        }
        await next();
      }
      await new Promise((resolve) =>
        setTimeout(resolve, Math.max(0, deadline - performance.now())),
      );
      const resources = performance
        .getEntriesByType("resource")
        .filter((item) => item.startTime >= start);
      const js = resources.filter((r) => r.name.includes("/pm/assets/") && r.name.endsWith(".js"));
      const api = resources.filter((r) => r.name.includes("/pm-api/api/"));
      const first = animations.find((t) => t >= start);
      return {
        id,
        lap,
        ms: Math.round(end - start),
        visibleMs,
        animationMs: first == null ? null : Math.round(first - start),
        scripts: js.length,
        bytes: js.reduce((n, r) => n + r.decodedBodySize, 0),
        api: api.length,
        apiBytes: api.reduce((n, r) => n + r.decodedBodySize, 0),
        longMs: Math.round(
          longTasks.filter(([t]) => t >= start && t < end).reduce((s, [, d]) => s + d, 0),
        ),
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    },
    { id: step[0], selector: step[2], target: destination, lap: iteration },
  );
}

async function embedded(page, w, run) {
  await page.goto(w.origin + "/reader?" + w.workspace, { waitUntil: "domcontentloaded" });
  const frame = await (await page.waitForSelector("iframe")).contentFrame();
  await frame.waitForFunction(
    (row) =>
      document.querySelectorAll(row).length === 6 &&
      !document.querySelector('[data-pm-progress="loading"]'),
    projects,
  );
  run.coldMs = await frame.evaluate(async () => {
    await document.fonts.ready;
    const t = Math.round(
      await new Promise((resolve) => requestAnimationFrame(() => resolve(performance.now()))),
    );
    await new Promise((r) => setTimeout(r, 900));
    return t;
  });
  for (const lap of [1, 2]) {
    for (const step of sequence) {
      const target = "/pm/" + w.workspace + "/" + step[1];
      await page.evaluate(
        (dest) =>
          document
            .querySelector("iframe")
            .contentWindow.postMessage({ type: "paseo:pm-navigate", path: dest }, location.origin),
        target,
      );
      await frame.waitForFunction((p) => window.pmOpen.path === p, target);
      run.steps.push(await readDestination(frame, target, step, lap));
    }
  }
}

async function visit(browser, w, run, step) {
  const { width } = run;
  const context = await browser.newContext({
    locale: "zh-CN",
    timezoneId: "UTC",
    viewport: { width, height: width === 390 ? 844 : 900 },
  });
  try {
    await context.addCookies([w.cookie]);
    await context.addInitScript(record);
    const page = await context.newPage();
    watch(page, run);
    if (!step) await embedded(page, w, run);
    else {
      const target = "/pm/" + w.workspace + "/" + step[1];
      await page.goto(w.origin + target, { waitUntil: "domcontentloaded" });
      run.steps.push(await readDestination(page, target, step, 1));
    }
    assert.deepEqual(run.errors, []);
    assert.ok(
      run.steps.every((s) => s.overflow <= 1),
      "Content wider than viewport",
    );
  } finally {
    await context.close();
  }
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

function summarize(runs) {
  const groups = new Map();
  for (const run of runs)
    for (const s of run.steps) {
      const key = [run.side, run.width, s.id, s.lap].join("/");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(s);
    }
  const totals = {};
  for (const [key, samples] of groups) {
    const fields = ["ms", "scripts", "bytes", "api", "apiBytes", "longMs"];
    const values = Object.fromEntries(
      fields.map((field) => [field, median(samples.map((s) => s[field]))]),
    );
    const visible = samples.map((s) => s.visibleMs).filter(Number.isFinite);
    const limit =
      mode === "embedded" && key.startsWith("after/") && samples[0].lap === 1
        ? budgets[samples[0].id]
        : undefined;
    const warnings = limit ? Object.keys(limit).filter((k) => values[k] > limit[k]) : [];
    totals[key] = {
      ...values,
      visibleMs: visible.length ? median(visible) : null,
      missingVisible: samples.length - visible.length,
      samples: samples.length,
      missedAnimations: samples.filter((s) => s.animationMs === null).length,
      warnings,
    };
  }
  return totals;
}

async function collect(browser, w, report, run, step) {
  const save = async () =>
    writeFile(path.join(out, "open.json"), JSON.stringify(report, null, 2) + "\n");
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = { ...run, agentUnavailable: 0, steps: [], errors: [] };
    try {
      await visit(browser, w, r, step);
    } catch (error) {
      report.failed.push({
        ...run,
        reason: error.name,
        errors: [...new Set(r.errors)],
        completed: r.steps.length,
      });
      await save();
      // A network change interrupts loopback fetches on some shared hosts.
      if (attempt === 2 || !r.errors.includes("net::ERR_NETWORK_CHANGED")) throw error;
      continue;
    }
    console.log(run.side, run.width, run.round, run.case, r.steps.map((s) => s.ms).join(","));
    report.runs.push(r);
    report.summary = summarize(report.runs);
    await save();
    return;
  }
}

async function compareRound(browser, w, report, width, round) {
  const order = round % 2 ? ["before", "after"] : ["after", "before"];
  const direct = [settings, tasks, workbench];
  const cases =
    mode === "embedded" ? [null] : [...direct.slice(round % 3), ...direct.slice(0, round % 3)];
  for (const step of cases) {
    for (const side of order) {
      await collect(
        browser,
        w[side],
        report,
        { side, width, round, case: step?.[0] ?? mode },
        step,
      );
    }
  }
}

async function compare(w, report) {
  const browser = await chromium.launch({
    channel: "chrome",
    args: [
      "--no-proxy-server",
      "--disable-background-networking",
      "--host-resolver-rules=MAP localhost ~NOTFOUND",
    ],
  });
  report.browser = browser.version();
  try {
    for (const width of widths) {
      for (let round = 1; round <= rounds; round++) {
        await compareRound(browser, w, report, width, round);
      }
    }
  } finally {
    await browser.close();
  }
}

await mkdir(out, { recursive: true });
const report = {
  mode,
  rounds,
  widths,
  dataset,
  budgets,
  node: process.version,
  before: await version(old, before),
  after: await version(current, after),
  runs: [],
  failed: [],
};
await withDatabase(old, async (create) => {
  const other = await import(pathToFileURL(path.join(current, "tests/dashboard-fixture.ts")));
  await withWorkspace(create, old, { pm: path.resolve(before), intercept }, dataset, async (a) => {
    await withWorkspace(
      other.createDashboardFixture,
      current,
      { pm: path.resolve(after), intercept },
      dataset,
      async (b) => {
        await compare({ before: a, after: b }, report);
      },
    );
  });
});
