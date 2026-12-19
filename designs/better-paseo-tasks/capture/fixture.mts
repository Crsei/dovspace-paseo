import { execFileSync } from "node:child_process";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { WorkspaceLabelColor } from "@getpaseo/protocol/workspace-labels";
import type { PaseoDaemonConfig } from "../../../packages/server/src/server/bootstrap.js";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const [first, second, ...extra] = process.argv.slice(2);
const once = first === "--once" || second === "--once";
const pluginPath = first === "--once" ? second : first;
if (extra.length || (second && !once) || pluginPath?.startsWith("-")) {
  throw new Error("Usage: tsx fixture.mts [better-paseo checkout] [--once]");
}
const checkout = resolve(repo, pluginPath ?? "../better-paseo");
await access(join(checkout, "paseo-plugin.json"));
const webPort = Number(process.env.EXPO_PORT ?? "8097");
if (!Number.isInteger(webPort) || webPort < 1 || webPort > 65535) {
  throw new Error("EXPO_PORT must be a valid port");
}

const models = { preview: "ten-second-stream", running: "five-minute-stream" } as const;
function demoProvider(label: string, model: string, high = false, running = false) {
  const thinking = {
    id: high ? "high" : "medium",
    label: high ? "High" : "Medium",
    isDefault: true,
  };
  return {
    extends: "mock" as const,
    label: `${label} · 演示`,
    models: [models.preview, ...(running ? [models.running] : [])].map((id) => ({
      id,
      label: model,
      thinkingOptions: [thinking],
    })),
  };
}
const providerOverrides = {
  "codex-demo": demoProvider("Codex", "GPT-5.5 Codex", false, true),
  "claude-demo": demoProvider("Claude", "Opus 5.5", true),
  "gemini-demo": demoProvider("Gemini", "Gemini 3 Pro"),
} satisfies NonNullable<PaseoDaemonConfig["providerOverrides"]>;
const label = (name: string, color: WorkspaceLabelColor) => ({ name, color });
const workspaces = {
  scroll: [
    "atlas",
    "fix/scroll-anchor",
    "Conversation polish",
    [label("前端", "sky"), label("回归", "violet")],
  ],
  browser: [
    "atlas",
    "test/browser-qa",
    "Browser QA",
    [label("可访问性", "indigo"), label("回归", "violet")],
  ],
  rollout: [
    "launch",
    "feat/preview-rollout",
    "Preview rollout",
    [label("体验", "teal"), label("发布", "emerald")],
  ],
  onboarding: [
    "launch",
    "release/onboarding",
    "Release readiness",
    [label("审批", "orange"), label("发布", "emerald")],
  ],
} as const;
const fixtures = [
  {
    title: "Run stream-anchor acceptance checks",
    workspace: "scroll",
    provider: "codex-demo",
    status: "running",
    prompt: "Run the scroll-anchor acceptance checks and compare streaming with active drag.",
  },
  {
    title: "Review onboarding migration plan",
    workspace: "onboarding",
    provider: "claude-demo",
    status: "permission",
    prompt: "Review the onboarding changes before implementation. Emit synthetic plan approval.",
  },
  {
    title: "Choose preview rollout",
    workspace: "rollout",
    provider: "gemini-demo",
    status: "permission",
    prompt: "Choose the preview rollout policy. Emit synthetic questions.",
  },
  {
    title: "Fix streaming scroll anchor",
    workspace: "scroll",
    provider: "codex-demo",
    status: "error",
    prompt: "Retry the failed browser verification. Emit synthetic turn failure.",
  },
  {
    title: "Retry Safari browser checks",
    workspace: "browser",
    provider: "claude-demo",
    status: "error",
    prompt: "Retry the failed browser verification. Emit synthetic turn failure.",
  },
  {
    title: "Audit keyboard navigation",
    workspace: "browser",
    provider: "gemini-demo",
    status: "idle",
    prompt: "Summarize the keyboard navigation audit for review.",
    response:
      "Keyboard navigation passes in the conversation list and details pane. Focus returns to the composer when the actions menu closes.",
  },
  {
    title: "Verify mobile layout",
    workspace: "onboarding",
    provider: "codex-demo",
    status: "idle",
    prompt: "Confirm the mobile layout verification.",
    response:
      "Verified at 390 px and 430 px. The header and composer remain reachable when the viewport is compact.",
    completed: true,
  },
  {
    title: "Record pre-launch baseline",
    workspace: "onboarding",
    provider: "claude-demo",
    status: "idle",
    prompt: "Save the initial browser and mobile coverage baseline.",
    response: "Baseline recorded: desktop, compact web, and keyboard navigation are covered.",
    archived: true,
  },
] as const;

const runtimeRoot = join(repo, ".dev");
await mkdir(runtimeRoot, { recursive: true });
const runtime = await mkdtemp(join(runtimeRoot, "better-paseo-tasks-"));
try {
  const home = join(runtime, "home");
  const paseoHome = join(runtime, "paseo-home");
  const staticDir = join(runtime, "static");
  await Promise.all([home, paseoHome, staticDir].map((path) => mkdir(path)));
  Object.assign(process.env, {
    HOME: home,
    PASEO_HOME: paseoHome,
    XDG_CACHE_HOME: join(home, ".cache"),
    XDG_CONFIG_HOME: join(home, ".config"),
    XDG_DATA_HOME: join(home, ".local/share"),
  });
  const require = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
  const pino = require("pino") as typeof import("pino");
  const { createPaseoDaemon } = await import("../../../packages/server/src/server/bootstrap.js");
  const { DaemonClient } = await import("@getpaseo/client/internal/daemon-client");
  const daemon = await createPaseoDaemon(
    {
      listen: "127.0.0.1:0",
      paseoHome,
      daemonVersion: "0.17.4",
      isDev: true,
      corsAllowedOrigins: [`http://localhost:${webPort}`, `http://127.0.0.1:${webPort}`],
      hostnames: true,
      mcpEnabled: false,
      mcpInjectIntoAgents: false,
      relayEnabled: false,
      usageEnabled: false,
      staticDir,
      mcpDebug: false,
      agentClients: {},
      agentStoragePath: join(paseoHome, "agents"),
      resumeOnStartup: false,
      pluginsEnabled: true,
      plugins: { "better-paseo": { source: "directory", path: checkout, enabled: true } },
      providerOverrides,
    },
    pino({ level: "warn" }),
  );
  try {
    await daemon.start();
    const target = daemon.getListenTarget();
    if (target?.type !== "tcp") throw new Error("Fixture host must listen on loopback TCP");
    const client = new DaemonClient({
      url: `ws://127.0.0.1:${target.port}/ws`,
      clientId: "better-paseo-tasks-capture",
      appVersion: "0.17.4",
    });
    try {
      await client.connect();
      const serverId = daemon.getServerId();
      if (client.getLastServerInfoMessage()?.serverId !== serverId)
        throw new Error("Wrong fixture host");
      await client.fetchAgents();
      const git = (cwd: string, ...gitArgs: string[]) =>
        execFileSync("git", ["-C", cwd, ...gitArgs], {
          env: {
            ...process.env,
            GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
            GIT_CONFIG_NOSYSTEM: "1",
          },
          stdio: ["ignore", "pipe", "pipe"],
        });
      async function makeProject(folder: string, title: string) {
        const cwd = join(runtime, folder);
        await mkdir(cwd);
        git(cwd, "init", "-q", "-b", "main");
        await writeFile(join(cwd, "README.md"), `# ${title}\nLocal Tasks fixture; no remote.\n`);
        git(cwd, "add", "README.md");
        git(
          cwd,
          "-c",
          "user.name=Paseo Demo",
          "-c",
          "user.email=demo@example.test",
          "commit",
          "-qm",
          "Add fixture README",
        );
        const { workspace, error } = await client.createWorkspace({
          source: { kind: "directory", path: cwd },
          title,
        });
        if (!workspace) throw new Error(error ?? `Cannot create ${title}`);
        await client.renameProject(workspace.projectId, title);
        return { cwd, projectId: workspace.projectId };
      }
      const projects = {
        atlas: await makeProject("atlas-web", "Atlas Web"),
        launch: await makeProject("launch-kit", "Launch Kit"),
      };
      const seeded = new Map<string, { cwd: string; workspaceId: string }>();
      async function makeWorkspace(
        { cwd: root, projectId }: Awaited<ReturnType<typeof makeProject>>,
        branch: string,
        title: string,
        labels: readonly ReturnType<typeof label>[],
      ) {
        const cwd = join(runtime, branch.replaceAll("/", "-"));
        git(root, "worktree", "add", "-q", "-b", branch, cwd, "main");
        const { workspace, error } = await client.createWorkspace({
          source: { kind: "directory", path: cwd, projectId },
          title,
        });
        if (!workspace || workspace.projectId !== projectId)
          throw new Error(error ?? `Cannot register ${title}`);
        for (const entry of labels)
          await client.setWorkspaceLabel({
            workspaceId: workspace.id,
            label: entry,
            assigned: true,
          });
        return { cwd, workspaceId: workspace.id };
      }
      for (const [key, [project, branch, title, labels]] of Object.entries(workspaces)) {
        seeded.set(key, await makeWorkspace(projects[project], branch, title, labels));
      }
      async function createFixture(fixture: (typeof fixtures)[number]) {
        const workspace = seeded.get(fixture.workspace);
        if (!workspace) throw new Error(`Missing workspace ${fixture.workspace}`);
        const agent = await client.createAgent({
          ...workspace,
          title: fixture.title,
          provider: fixture.provider,
          model: fixture.status === "running" ? models.running : models.preview,
          thinkingOptionId: fixture.provider === "claude-demo" ? "high" : "medium",
          modeId: "load-test",
          ...("response" in fixture
            ? { featureValues: { mockAssistantResponse: fixture.response } }
            : {}),
        });
        if (agent.provider !== fixture.provider)
          throw new Error("Refusing to send a prompt to a non-fixture provider");
        await client.sendAgentMessage(agent.id, fixture.prompt);
        if (fixture.status === "running") {
          await client.waitForAgentUpsert(
            agent.id,
            (snapshot) => snapshot.status === "running",
            12_000,
          );
        } else {
          const result = await client.waitForFinish(agent.id, 15_000);
          if (result.status !== fixture.status) {
            throw new Error(
              `Fixture "${fixture.title}" returned ${result.status}, expected ${fixture.status}`,
            );
          }
        }
        if ("completed" in fixture) await client.clearAgentAttention(agent.id);
        if ("archived" in fixture) await client.archiveAgent(agent.id);
      }
      const [running, ...rest] = fixtures;
      await Promise.all(rest.map(createFixture));
      await createFixture(running);
      console.log(
        `PASEO_LISTEN=127.0.0.1:${target.port} EXPO_PORT=${webPort} ./scripts/dev-app.sh`,
      );
      console.log(`http://localhost:${webPort}/h/${serverId}/plugin/better-paseo/surface/tasks`);
      if (!once) {
        await new Promise<void>((done) => {
          const finish = () => {
            process.off("SIGINT", finish);
            process.off("SIGTERM", finish);
            done();
          };
          process.on("SIGINT", finish);
          process.on("SIGTERM", finish);
        });
      }
    } finally {
      await client.close();
    }
  } finally {
    await daemon.stop();
  }
} finally {
  await rm(runtime, { recursive: true, force: true });
}
// The isolated daemon can leave provider discovery timers alive after shutdown.
process.exit(0);
