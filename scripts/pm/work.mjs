#!/usr/bin/env node
import { homedir } from "node:os";
import path from "node:path";

// Real project work never inherits the dashboard probe's credentials or the PM checkout's .env.
const cli = new URL("../../../project-management-agent-v4/packages/pm-cli/", import.meta.url);
const directory = path.join(homedir(), ".pm-cli-sessions", "dovspace-paseo");

function selectProject(args, projectId) {
  const [family, action] = args;
  const project = args.indexOf("--project");
  if (project !== -1) {
    if (args[project + 1] !== projectId)
      throw new Error("Project differs from the PM work profile.");
  } else if (family === "knowledge" || (family === "task" && ["list", "create"].includes(action))) {
    args.push("--project", projectId);
  }
}

async function work(args) {
  const { readPrivateFile } = await import(new URL("private-files.ts", cli));
  const { savedSession, serviceOrigin, loginCli } = await import(new URL("auth.ts", cli));
  const file = path.join(directory, "work.json");
  const data = await readPrivateFile(file);
  if (!data) throw new Error(`Configure the local PM operator in ${file} first.`);
  const { origin, actorId, email, workspaceId, projectId } = JSON.parse(data);
  if (
    !origin ||
    origin !== serviceOrigin(origin) ||
    !actorId ||
    !email ||
    !workspaceId ||
    !projectId
  ) {
    throw new Error("Incomplete PM work profile.");
  }
  if (process.env.PM_SESSION_TOKEN || process.env.PM_PASSWORD || process.env.PM_EMAIL) {
    throw new Error("Remove ambient PM credentials before using the work profile.");
  }
  if (args[0] === "login") {
    if (args.length !== 1) throw new Error("pm:work login uses the configured email only.");
    await loginCli(email, { PM_API_URL: origin, PM_CLI_SESSION_DIR: directory });
    args = ["account", "me"];
  }
  const session = await savedSession(origin, { PM_CLI_SESSION_DIR: directory });
  if (!session) throw new Error("No operator session. Run npm run pm:work -- login.");
  const response = await fetch(`${origin}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${session.token}` },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Could not verify the PM account (HTTP ${response.status}).`);
  const { actor } = await response.json();
  if (actor?.id !== actorId || actor.email !== email) {
    throw new Error("The signed-in account does not match the PM work profile. No command sent.");
  }
  selectProject(args, projectId);
  // Pin the exact session just checked, even if another login replaces the saved file.
  process.env.PM_API_URL = origin;
  process.env.PM_AGENT_URL = `${origin}/agent`;
  process.env.PM_CLI_SESSION_DIR = directory;
  process.env.PM_AGENT_SESSION_DIR = path.join(directory, "agent");
  process.env.PM_WORKSPACE_ID = workspaceId;
  process.env.PM_SESSION_TOKEN = session.token;
  const { runCli } = await import(new URL("index.ts", cli));
  await runCli(args);
}

work(process.argv.slice(2)).catch((error) => {
  console.error(`pm:work: ${error.message}`);
  process.exitCode = 1;
});
