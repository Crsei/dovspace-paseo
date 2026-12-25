import { createServer } from "node:http";
import { once } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { pmConnection } from "../shared/contracts.js";
import { failedChecks, healthLabel } from "../client/health.js";
import {
  pageLinks,
  readConnection,
  readProjects,
  readStatus,
  resolveTarget,
  type PmServerConnection,
  type PmSettingsHandle,
} from "../server/pm.js";
import { PmTransport } from "../server/vendor/pm-http.gen.js";

function settingsHandle(values = pmConnection.schema.parse({})): PmSettingsHandle {
  return {
    read: async () => ({ status: "ready", revision: "revision-1", values }),
    subscribe: () => () => {},
  };
}

function connection(
  mappings: { paseoWorkspaceId: string; pmWorkspaceId: string; pmProjectId: string | null }[] = [],
): PmServerConnection {
  return {
    values: pmConnection.schema.parse({ mappings }),
    baseUrl: "http://pm.test",
    token: undefined,
    cookie: undefined,
    credentialError: null,
    transport: new PmTransport({ baseUrl: "http://pm.test" }),
  };
}

describe("PM health", () => {
  it("distinguishes degraded PM and Agent outages from readiness, access and refresh errors", async () => {
    const checks = {
      database: true,
      storage: false,
      worker: true,
      core: false,
      quarantinedEvents: 0,
    };
    let agentStatus = 200;
    let liveStatus = 200;
    const server = createServer((req, res) => {
      if (req.headers.authorization || req.headers.cookie) return res.writeHead(403).end();
      switch (req.url) {
        case "/health/live":
          return res.writeHead(liveStatus).end(JSON.stringify({ status: "alive" }));
        case "/health/ready":
          return res
            .writeHead(checks.storage ? 200 : 503)
            .end(JSON.stringify({ status: checks.storage ? "ready" : "not_ready", checks }));
        case "/agent/api/access":
          return res.writeHead(agentStatus).end(JSON.stringify({ authorized: false }));
        default:
          return res.writeHead(404).end();
      }
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("Expected TCP listener");
      const baseUrl = `http://127.0.0.1:${address.port}`;
      const conn = {
        ...connection(),
        baseUrl,
        token: "test-session",
        transport: new PmTransport({ baseUrl, token: "test-session" }),
      };
      const degraded = await readStatus(conn);
      expect(healthLabel(degraded, false, null)).toBe("degraded");
      expect(failedChecks(degraded)).toEqual(["checkStorage", "checkCore"]);
      checks.storage = checks.core = true;
      const ready = await readStatus(conn);
      expect(healthLabel(ready, false, null)).toBe("ready");
      expect(healthLabel(ready, false, "RPC failed")).toBe("unavailable");
      expect(healthLabel(ready, true, null)).toBe("loading");
      checks.quarantinedEvents = 1;
      expect(failedChecks(await readStatus(conn))).toEqual(["checkEvents"]);
      checks.quarantinedEvents = 0;
      agentStatus = 502;
      const noAgent = await readStatus(conn);
      expect(healthLabel(noAgent, false, null)).toBe("degraded");
      expect(failedChecks(noAgent)).toEqual(["checkAgent"]);
      liveStatus = 502;
      checks.storage = false;
      expect(healthLabel(await readStatus(conn), false, null)).toBe("unavailable");
    } finally {
      server.close();
    }
  });
});

it("lists projects from PM entity data and reports whether another page exists", async () => {
  const conn = { ...connection(), token: "test-session" };
  vi.spyOn(conn.transport, "json").mockResolvedValue({
    items: [
      { id: "a", data: { title: "Active", status: "planning", archivedAt: null } },
      { id: "b", data: { title: "Archived", archivedAt: "2026-01-01T00:00:00Z" } },
      { id: "c", data: { title: "Legacy archive", archived: true } },
    ],
    nextCursor: "next-page",
  });
  await expect(readProjects(conn, "workspace")).resolves.toEqual({
    items: [
      { id: "a", title: "Active", status: "planning", archived: false },
      { id: "b", title: "Archived", status: null, archived: true },
      { id: "c", title: "Legacy archive", status: null, archived: true },
    ],
    truncated: true,
  });
});

describe("PM page links", () => {
  it("builds every page link that has its parameters", () => {
    const pages = pageLinks("http://pm.test", {
      workspaceId: "w-1",
      projectId: "PRJ-1",
      entityId: "TASK-1",
      settingsPage: "general",
    });
    const byId = new Map(pages.map((page) => [page.id, page]));
    expect(byId.get("workspace-home")?.url).toBe("http://pm.test/pm/w-1/home");
    expect(byId.get("project-entity")?.url).toBe(
      "http://pm.test/pm/w-1/projects/PRJ-1/entities/TASK-1",
    );
    expect(byId.get("workspace-settings-page")?.url).toBe("http://pm.test/pm/w-1/settings/general");
    expect(byId.get("project-integrations")?.url).toBe(
      "http://pm.test/pm/w-1/settings/plugins?project=PRJ-1",
    );
    expect(byId.get("project-board")?.url).toBe(
      "http://pm.test/pm/w-1/projects/PRJ-1/issues?view=kanban",
    );
    expect(byId.get("project-delivery-alerts")?.url).toBe(
      "http://pm.test/pm/w-1/notifications?section=delivery&project=PRJ-1",
    );
    expect(byId.get("agent")?.url).toBe("http://pm.test/agent");
    expect(byId.get("home")?.url).toBe("http://pm.test/pm");
  });

  it("marks links whose parameters are missing instead of inventing URLs", () => {
    const pages = pageLinks("http://pm.test", { workspaceId: "w-1" });
    expect(pages.find((page) => page.id === "workspace-integrations")?.url).toBe(
      "http://pm.test/pm/w-1/settings/plugins",
    );
    expect(pages.find((page) => page.id === "project-integrations")?.url).toBeNull();
    expect(pages.find((page) => page.id === "project-delivery-alerts")?.url).toBeNull();
    expect(pages.find((page) => page.id === "project-board")?.url).toBeNull();
    expect(pages.find((page) => page.id === "workspace-delivery-alerts")?.url).toBe(
      "http://pm.test/pm/w-1/notifications?section=delivery",
    );
    const project = pages.find((page) => page.id === "project-issue-new");
    expect(project?.url).toBeNull();
    expect(project?.missingParams).toEqual(["projectId"]);
    const settings = pages.find((page) => page.id === "workspace-settings-page");
    expect(settings?.url).toBeNull();
    expect(settings?.missingParams).toEqual(["settingsPage"]);
  });

  it("keeps public entry and account pages available without a workspace", () => {
    const pages = pageLinks("http://pm.test", {});
    const byId = new Map(pages.map((page) => [page.id, page]));
    expect(byId.get("home")?.url).toBe("http://pm.test/pm");
    expect(byId.get("register")?.url).toBe("http://pm.test/pm/register");
    expect(byId.get("account-recovery")?.url).toBe("http://pm.test/pm/account/recovery");
    expect(byId.get("workspace-home")?.url).toBeNull();
  });

  it("excludes lab routes", () => {
    expect(pageLinks("http://pm.test", {}).some((page) => page.id.startsWith("lab-"))).toBe(false);
  });
});

describe("PM deep-link target", () => {
  it("resolves a mapped Paseo workspace through its PM workspace", async () => {
    const target = await resolveTarget(
      connection([{ paseoWorkspaceId: "paseo-1", pmWorkspaceId: "pm-1", pmProjectId: "PRJ-1" }]),
      {
        paseoWorkspaceId: "paseo-1",
        pageId: "project-issues",
      },
    );
    expect(target).toEqual({
      url: "http://pm.test/pm/pm-1/projects/PRJ-1/issues",
      mapped: true,
      pmWorkspaceId: "pm-1",
      error: null,
    });
  });

  it("reports an unmapped workspace instead of guessing", async () => {
    const target = await resolveTarget(connection(), {
      paseoWorkspaceId: "paseo-1",
      pageId: "workspace-home",
    });
    expect(target).toMatchObject({ url: null, mapped: false, pmWorkspaceId: null });
    expect(target.error).toContain("not mapped");
  });

  it("names missing page parameters", async () => {
    const target = await resolveTarget(
      connection([{ paseoWorkspaceId: "paseo-1", pmWorkspaceId: "pm-1", pmProjectId: null }]),
      {
        paseoWorkspaceId: "paseo-1",
        pageId: "project-entity",
        entityId: "TASK-1",
      },
    );
    expect(target).toMatchObject({ url: null, mapped: true });
    expect(target.error).toContain("projectId");
  });

  it("rejects an unknown page id", async () => {
    const target = await resolveTarget(
      connection([{ paseoWorkspaceId: "paseo-1", pmWorkspaceId: "pm-1", pmProjectId: null }]),
      {
        paseoWorkspaceId: "paseo-1",
        pageId: "lab-mobile",
      },
    );
    expect(target.error).toContain("Unknown PM page");
  });
});

describe("PM credential target", () => {
  const saved = {
    baseUrl: process.env.PM_INTEGRATION_BASE_URL,
    token: process.env.PM_INTEGRATION_TOKEN,
    cookie: process.env.PM_INTEGRATION_COOKIE,
  };
  const restore = () => {
    if (saved.baseUrl === undefined) delete process.env.PM_INTEGRATION_BASE_URL;
    else process.env.PM_INTEGRATION_BASE_URL = saved.baseUrl;
    if (saved.token === undefined) delete process.env.PM_INTEGRATION_TOKEN;
    else process.env.PM_INTEGRATION_TOKEN = saved.token;
    if (saved.cookie === undefined) delete process.env.PM_INTEGRATION_COOKIE;
    else process.env.PM_INTEGRATION_COOKIE = saved.cookie;
  };

  it("refuses to use a daemon credential without an environment origin", async () => {
    delete process.env.PM_INTEGRATION_BASE_URL;
    delete process.env.PM_INTEGRATION_COOKIE;
    process.env.PM_INTEGRATION_TOKEN = "secret";
    try {
      const conn = await readConnection(settingsHandle());
      expect(conn.credentialError).toContain("PM_INTEGRATION_BASE_URL");
      expect(conn.token).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("pins credentials to the environment origin even when settings differ", async () => {
    process.env.PM_INTEGRATION_BASE_URL = "http://127.0.0.1:3225";
    process.env.PM_INTEGRATION_TOKEN = "secret";
    delete process.env.PM_INTEGRATION_COOKIE;
    try {
      const values = pmConnection.schema.parse({ baseUrl: "http://attacker.test" });
      const conn = await readConnection(settingsHandle(values));
      expect(conn.baseUrl).toBe("http://127.0.0.1:3225");
      expect(conn.token).toBe("secret");
      expect(conn.credentialError).toBeNull();
    } finally {
      restore();
    }
  });
});
