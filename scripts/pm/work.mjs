#!/usr/bin/env node
import path from "node:path";
import { cli, workProfile } from "./work-profile.mjs";

function selectProject(args, projectId) {
  const [family, action] = args;
  let specified = false;
  for (const [index, arg] of args.entries()) {
    if (arg !== "--project" && !arg.startsWith("--project=")) continue;
    const value = arg === "--project" ? args[index + 1] : arg.slice("--project=".length);
    if (specified || value !== projectId)
      throw new Error("Expected one project matching the PM work profile.");
    specified = true;
  }
  if (
    !specified &&
    (["knowledge", "gallery", "progress"].includes(family) ||
      (family === "task" && ["list", "create", "brief"].includes(action)))
  ) {
    args.push("--project", projectId);
  }
}

function wantsHelp(args) {
  return !args.length || args[0] === "help" || args[0] === "-h" || args.includes("--help");
}

async function work(args) {
  if (args[0] === "workbench" && wantsHelp(args)) {
    console.log(
      "pm:work -- workbench draft --task TASK-ID --revision SOURCE_SHA256 [--kind KIND] [--file MATERIAL.json] [--title TITLE] [--note NOTE] (read only)",
    );
    return;
  }
  // Help has no business target and must work before a profile or session exists.
  if (wantsHelp(args)) {
    const { runCli } = await import(new URL("index.ts", cli));
    return runCli(["--help"]);
  }
  const login = args[0] === "login";
  if (login && args.length !== 1) throw new Error("pm:work login uses the configured email only.");
  const { origin, workspaceId, projectId, directory, token } = await workProfile(login);
  if (login) args = ["account", "me"];
  selectProject(args, projectId);
  if (args[0] === "workbench" && args[1] === "draft") {
    const { candidate } = await import("./workbench-candidate.mjs");
    return candidate(args.slice(2), { origin, workspaceId, projectId, token });
  }
  // Pin the exact session just checked, even if another login replaces the saved file.
  process.env.PM_API_URL = origin;
  process.env.PM_AGENT_URL = `${origin}/agent`;
  process.env.PM_CLI_SESSION_DIR = directory;
  process.env.PM_AGENT_SESSION_DIR = path.join(directory, "agent");
  process.env.PM_WORKSPACE_ID = workspaceId;
  process.env.PM_SESSION_TOKEN = token;
  // Older CLIs must fail closed instead of silently ignoring the scope argument.
  const { runProjectCli } = await import(new URL("index.ts", cli));
  if (!runProjectCli)
    throw new Error("Update the PM checkout to a CLI with project scope support.");
  await runProjectCli(args, { workspaceId, projectId });
}

const jsonErrors = process.argv[2] === "--json-errors";
work(process.argv.slice(jsonErrors ? 3 : 2)).catch((error) => {
  console.error(
    jsonErrors
      ? JSON.stringify({
          error: {
            code: error.code ?? "PM_WORK_ERROR",
            status: error.status ?? null,
            message: error.message,
          },
        })
      : `pm:work: ${error.message}`,
  );
  process.exitCode = 1;
});
