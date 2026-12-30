// This benchmark owns its database, worker, API, account, Markdown tree and loopback origin.
// Never read an operator profile, attach to a running PM instance or load a checkout's .env.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createReadStream, mkdirSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

export const datasets = {
  small: { projects: 24, tasksPerProject: 3 },
  large: { projects: 108, tasksPerProject: 3 },
};

const titles = [
  "周报导出",
  "交付日历",
  "移动端审批",
  "团队通知",
  "客户反馈",
  "知识检索",
  "数据看板",
  "任务归档",
  "成员邀请",
  "设计资源库",
  "里程碑提醒",
  "文档协作",
];
const streams = ["产品", "设计", "增长", "研发", "运营", "市场", "数据", "体验", "支持", "平台"];
const pad = (n) => String(n).padStart(3, "0");

// Populate native files in one turn so the watcher sees a complete data set. This avoids timing fixture
// creation or measuring a burst of setup events during the first navigation.
async function seed(fixture, { projects, tasksPerProject }) {
  const root = path.join(fixture.coreRoot, fixture.workspaceId);
  for (const dir of ["projects", "work-items", "milestones"]) {
    mkdirSync(path.join(root, dir), { recursive: true });
  }
  function record(dir, id, fields, title, body = "") {
    writeFileSync(
      path.join(root, dir, id + ".md"),
      `---\nschema: pm/v1\nid: ${id}\n${fields}\n---\n# ${title}\n\n${body}\n`,
      { flag: "wx" },
    );
  }
  for (let i = 0; i < projects; i++) {
    const id = "PRJ-" + pad(i + 1);
    const name = titles[i % titles.length] + " · " + streams[Math.floor(i / titles.length)];
    const status = ["active", "planned", "active", "on_hold"][i % 4];
    const due = "2027-02-" + String((i % 24) + 1).padStart(2, "0");
    record(
      "projects",
      id,
      `entity: project\nstatus: ${status}\nowner: ${fixture.owner.id}\ndue: ${due}`,
      name,
      `整理${name}的需求、验收标准与交付记录。`,
    );
    if (i % 3 !== 1) {
      record(
        "milestones",
        "MS-" + pad(i + 1),
        `entity: milestone\nproject: ${id}\nstatus: planned\ndue: ${due}`,
        i % 2 ? "小组试用" : "首版验收",
      );
    }
    for (let j = 0; j < tasksPerProject; j++) {
      const openState = j % 2 ? "todo" : "in_progress";
      const state = j < i % (tasksPerProject + 1) ? "done" : openState;
      record(
        "work-items",
        "TASK-" + pad(i * tasksPerProject + j + 1),
        `entity: work_item\nproject: ${id}\nkind: task\nstatus: ${state}`,
        `${name} · 验收项 ${j + 1}`,
      );
    }
  }

  const reply = await fixture.request(`/api/v1/workspaces/${fixture.workspaceId}/core/workspace`);
  assert.equal(reply.status, 200);
  const files = reply.body.files;

  assert.equal(reply.body.errors.length, 0);
  assert.equal(files.filter((file) => file.entity.entity === "project").length, projects);
  assert.equal(
    files.filter((file) => file.entity.entity === "work_item").length,
    projects * tasksPerProject,
  );
  // Do not measure the initial import or race its write lock.
  for (let i = 0; i < 240; i++) {
    const { rows } = await fixture.pool.query(
      "SELECT count(*)::int AS n FROM change_history_streams WHERE workspace_id=$1",
      [fixture.workspaceId],
    );
    if (rows[0].n >= files.length) return;
    await delay(1000);
  }
  throw new Error("Initial history import did not finish");
}

const types = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
};

function webAsset(roots, pathname, destination) {
  const pm = pathname === "/pm" || pathname.startsWith("/pm/");
  const agent = roots.agentWeb && pathname.startsWith("/agent/");
  let root = roots.paseo;
  let prefix = "/";
  if (pm) {
    root = roots.pm;
    prefix = "/pm/";
  } else if (agent) {
    root = roots.agentWeb;
    prefix = "/agent/";
  }
  if (!root) return null;
  const asset =
    destination === "document" || destination === "iframe"
      ? "index.html"
      : pathname.slice(prefix.length);
  const file = path.resolve(root, asset);
  return file.startsWith(root + path.sep) ? file : null;
}

// Same production files, API, cache policy and loopback link for both entry points.
function edge(roots, getApi) {
  return createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (roots.intercept?.(url, req, res)) return;
    if (
      url.pathname.startsWith("/pm-api/") ||
      (roots.agentWeb && url.pathname.startsWith("/api/v1/"))
    ) {
      // Optional loopback Agent API owned by the same disposable fixture.
      const agent = roots.agent && url.pathname.startsWith("/pm-api/agent/api/");
      const upstream = request(
        (agent
          ? roots.agent + url.pathname.slice("/pm-api/agent".length)
          : getApi() + url.pathname.replace(/^\/pm-api\//, "/")) + url.search,
        {
          method: req.method,
          headers: req.headers,
        },
        (response) => {
          res.writeHead(response.statusCode, response.headers);
          response.pipe(res);
        },
      );
      upstream.on("error", () => res.writeHead(502).end());
      res.on("close", () => upstream.destroy());
      req.pipe(upstream);
      return;
    }
    if (roots.agentWeb && url.pathname === "/pm/connect-agent") {
      res.writeHead(302, { Location: "/agent/connect-agent" + url.search }).end();
      return;
    }
    const file = webAsset(roots, url.pathname, req.headers["sec-fetch-dest"]);
    if (!file) return res.writeHead(404).end();
    res.setHeader("Content-Type", types[path.extname(file)] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "public, max-age=3600");
    createReadStream(file)
      .on("error", () => res.writeHead(404).end())
      .pipe(res);
  });
}

export async function withDatabase(repo, run) {
  const password = randomBytes(24).toString("hex");
  const docker = (...args) =>
    execFileSync("docker", args, {
      encoding: "utf8",
      stdio: "pipe",
      env: { ...process.env, POSTGRES_PASSWORD: password },
    }).trim();
  const container = docker(
    "run",
    "--rm",
    "--detach",
    "--publish",
    "127.0.0.1::5432",
    "--env",
    "POSTGRES_PASSWORD",
    "--tmpfs",
    "/var/lib/postgresql/data:rw",
    "postgres:16-alpine",
  );
  // A detached database outlives a terminated Node process. Stop only our container.
  const stop = () => docker("stop", "--time", "2", container);
  const interrupt = () => process.exit(130);
  const terminate = () => process.exit(143);
  process.once("exit", stop);
  process.once("SIGINT", interrupt);
  process.once("SIGTERM", terminate);
  try {
    const address = docker("port", container, "5432");
    process.env.TEST_DATABASE_URL = `postgresql://postgres:${password}@${address}/postgres`;
    // initdb starts a temporary socket-only server. Wait for the final TCP
    // listener, especially when concurrent browser fixtures slow down startup.
    for (let i = 0; ; i++) {
      try {
        docker("exec", container, "pg_isready", "-q", "-h", "127.0.0.1", "-U", "postgres");
        break;
      } catch (error) {
        if (i >= 119) throw error;
        await delay(500);
      }
    }
    const { createDashboardFixture } = await import(
      pathToFileURL(path.join(repo, "tests/dashboard-fixture.ts"))
    );
    await run(createDashboardFixture);
  } finally {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", terminate);
    process.off("exit", stop);
    stop();
  }
}

export async function withWorkspace(createFixture, repo, roots, dataset, run) {
  let fixture;
  const server = edge(roots, () => fixture.origin);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  try {
    fixture = await createFixture({ publicOrigin: origin });
    await seed(fixture, dataset);
    const worker = spawn(process.execPath, ["apps/server/worker/src/main.ts"], {
      cwd: repo,
      stdio: ["ignore", "ignore", "inherit"],
      env: {
        PATH: process.env.PATH,
        HOME: path.dirname(fixture.coreRoot),
        DATABASE_URL: fixture.pool.options.connectionString,
        CORE_WORKSPACE_ROOT: fixture.coreRoot,
      },
    });
    const stopWorker = () => worker.kill("SIGTERM");
    process.prependOnceListener("exit", stopWorker);
    try {
      for (let i = 0; i < 60; i++) {
        if ((await fixture.request("/health/ready")).status === 200) break;
        assert.equal(worker.exitCode, null, "Worker quit before readiness");
        await delay(500);
      }
      assert.equal((await fixture.request("/health/ready")).status, 200);
      const [name, value] = fixture.ownerCookie.split("=");
      await run({
        fixture,
        origin,
        workspace: fixture.workspaceId,
        cookie: { name, value, url: origin, httpOnly: true, sameSite: "Strict" },
      });
    } finally {
      process.off("exit", stopWorker);
      if (worker.exitCode === null && stopWorker()) await once(worker, "exit");
    }
  } finally {
    server.close();
    server.closeAllConnections();
    await fixture?.close();
  }
}
