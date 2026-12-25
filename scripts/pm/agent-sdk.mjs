#!/usr/bin/env node
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PmClient, PmHttpError } from "../../packages/pm-integration/src/client.ts";
import { AccountSdk, AgentSdk, SdkError } from "../../packages/pm-integration/src/agent-sdk.ts";
import { workProfile } from "./work-profile.mjs";
import { configure, profile } from "./sdk-profile.mjs";
export { chatAction, chatTools } from "./sdk-session.mjs";
import { workflows, runWorkflow } from "./sdk-workflows.mjs";
import {
  readPrivateFile,
  writePrivateFile,
  createPrivateFile,
  removePrivateFile,
} from "../../../project-management-agent-v4/packages/pm-cli/private-files.ts";
import { parseTaskProgress } from "../../../project-management-agent-v4/packages/pm-markdown/task-progress.ts";
import { parseTaskDisplay } from "../../../project-management-agent-v4/packages/pm-markdown/task-display.ts";
import { pluginOperation } from "../../../project-management-agent-v4/packages/pm-cli/plugin-adapter.ts";

async function privateStore(directory, scope) {
  const folder = path.join(
    directory,
    "sdk",
    createHash("sha256").update(JSON.stringify(scope)).digest("hex"),
  );
  const file = (key) => path.join(folder, key + ".json");
  return {
    read: (key) => readPrivateFile(file(key)),
    write: (key, text) => writePrivateFile(file(key), text),
    async exclusive(key, run) {
      const lock = file(key + ".lock");
      if (!(await createPrivateFile(lock, JSON.stringify({ pid: process.pid }))))
        throw new SdkError("SDK_BUSY");
      try {
        return await run();
      } finally {
        await removePrivateFile(lock);
      }
    },
  };
}

function clientFor({ origin, token }) {
  return new PmClient({
    baseUrl: origin,
    token,
    timeoutMs: 60000,
    headers: { "x-pm-agent-sdk": "1" },
    fetch: (url, options) => fetch(url, { ...options, redirect: "error" }),
  });
}
export async function account(name) {
  const login = await profile(name);
  if (login.mode !== "account") throw new SdkError("ACCOUNT_PROFILE_REQUIRED");
  const { origin, directory, actorId } = login;
  return new AccountSdk(
    clientFor(login),
    await privateStore(directory, { origin, actorId }),
    actorId,
  );
}
export async function current(name, selection) {
  let login;
  if (name !== undefined) login = await profile(name);
  else {
    if (import.meta.sdkStandalone) throw new SdkError("PROFILE_REQUIRED");
    login = await workProfile();
  }
  if (login.mode === "account") {
    if (!selection?.workspaceId || !selection.projectId)
      throw new SdkError("EXPLICIT_TARGET_REQUIRED");
    login = { ...login, workspaceId: selection.workspaceId, projectId: selection.projectId };
  } else if (selection !== undefined) throw new SdkError("PINNED_TARGET");
  const { origin, workspaceId, projectId, actorId, directory, token } = login;
  if (!/^[0-9a-f-]{36}$/.test(workspaceId) || !/^PRJ-\d+$/.test(projectId))
    throw new SdkError("INVALID_TARGET");
  const client = clientFor(login);
  const scope = { workspaceId, projectId, actorId };
  const grants = await client.request("listWorkspaces");
  const workspace = grants.items.find((row) => row.id === workspaceId);
  if (
    !workspace ||
    !workspace.capabilities.includes("domain.read") ||
    (workspace.projectIds !== null && !workspace.projectIds?.includes(projectId))
  )
    throw new SdkError("SCOPE_DENIED");
  const identity = await client.request("getWorkspaceIdentity", { path: { workspaceId } });
  if (identity.workspaceId !== workspaceId) throw new SdkError("SCOPE_DENIED");
  const catalog = await client.request("listPmAgentTools", {
    path: { workspaceId },
    query: { name: "pm_read" },
  });
  if (!catalog.tools.some((tool) => tool.name === "pm_read" && tool.available))
    throw new SdkError("SCOPE_DENIED");
  const environment = {
    PM_API_URL: origin,
    PM_WORKSPACE_ID: workspaceId,
    PM_SESSION_TOKEN: token,
    PM_CLI_SESSION_DIR: directory,
  };
  return new AgentSdk({
    client,
    scope,
    store: await privateStore(directory, { origin, ...scope }),
    progress: (mode, op) =>
      pluginOperation(mode, op, { scope: { workspaceId, projectId }, environment }),
    parsers: { progress: parseTaskProgress, display: parseTaskDisplay },
  });
}

export const accountActions = {
  workspaces: [],
  createWorkspace: ["name", "requestId"],
  workspaceResult: ["requestId"],
  projects: ["workspaceId"],
  createProject: ["workspaceId", "name", "goal", "requestId", "localDirectory"],
  projectResult: ["workspaceId", "requestId"],
  activateProject: ["workspaceId", "projectId", "version", "requestId"],
};
const projectActions = {
  list: [],
  createTask: [
    "title",
    "description",
    "criteria",
    "priority",
    "assigneeId",
    "dueDate",
    "requestId",
  ],
  update: ["id", "revision", "title", "description", "requestId"],
  assign: ["id", "revision", "assigneeId", "requestId"],
  start: ["id", "revision", "requestId"],
  complete: ["id", "revision", "requestId"],
  dependency: ["id", "revision", "prerequisiteId", "remove", "requestId"],
  note: ["id", "content", "requestId"],
  publish: ["id", "content", "title", "requestId"],
  stage: ["contentBase64", "fileName", "mediaType", "requestId"],
  register: ["title", "uploadId", "uploadVersion", "kind", "requestId"],
  evidence: ["id", "method", "scope", "result", "observedAt", "artifactVersionIds", "requestId"],
  submit: ["id", "revision", "artifactVersionIds", "evidenceIds", "requestId"],
  knowledge: ["query", "entryId"],
  result: ["requestId"],
};
export const commands = {
  ...accountActions,
  ...projectActions,
  ...workflows,
  read: ["ids", "maxBytes"],
  brief: ["id", "stage"],
  checklist: ["id"],
  setChecklist: ["id", "items", "checked", "revision", "dryRun", "evidence"],
  editResult: ["id", "operationId"],
  report: ["id", "stage", "completed", "remaining", "summary", "next", "evidence", "requestId"],
  reportResult: ["id"],
  checkpoint: ["ids", "name"],
  shareCheckpoint: ["id", "name", "requestId"],
  acceptCheckpoint: ["ref", "name"],
  reserveWorkflow: ["requestId", "kind", "plan"],
  replay: ["ids", "since", "maxBytes"],
  changes: ["ids", "since", "maxBytes"],
  resume: ["ids", "since", "maxBytes"],
};

export async function dispatch(request) {
  const { action, profile: name, selection, ...options } = request;
  if (
    typeof action !== "string" ||
    !Object.hasOwn(commands, action) ||
    Object.keys(options).some((key) => !commands[action].includes(key))
  )
    throw new SdkError("INVALID_ARGUMENT");
  if (Object.hasOwn(accountActions, action)) {
    if (selection !== undefined) throw new SdkError("INVALID_ARGUMENT");
    const admin = await account(name);
    return admin[action](...accountActions[action].map((key) => options[key]));
  }
  const sdk = await current(name, selection);
  if (Object.hasOwn(workflows, action))
    return runWorkflow(action, options, (step, input) => projectAction(sdk, step, input));
  return projectAction(sdk, action, options);
}

function projectAction(sdk, action, options) {
  if (action === "result") return sdk.project.result(options.requestId);
  if (Object.hasOwn(projectActions, action)) return sdk.project[action](options);
  return taskAction(sdk, action, options);
}

function taskAction(sdk, action, { id, ...fields }) {
  switch (action) {
    case "read":
      return sdk.read(fields.ids, fields.maxBytes);
    case "brief":
      return sdk.brief(id, fields.stage);
    case "checklist":
      return sdk.checklist(id);
    case "setChecklist":
      return sdk.setChecklist(id, fields);
    case "editResult":
      return sdk.editResult(id, fields.operationId);
    case "report":
      return sdk.report(id, fields);
    case "reportResult":
      return sdk.reportResult(id);
    case "checkpoint":
      return sdk.checkpoint(fields.ids, fields.name);
    case "shareCheckpoint":
      return sdk.shareCheckpoint(id, fields.name, fields.requestId);
    case "acceptCheckpoint":
      return sdk.acceptCheckpoint(fields.ref, fields.name);
    case "reserveWorkflow":
      return sdk.project.reserveWorkflow(fields);
    case "changes":
      return sdk.changes(fields);
    case "resume":
      return sdk.resume(fields);
    case "replay":
      return sdk.replay(fields);
    default:
      throw new SdkError("INVALID_ARGUMENT");
  }
}

async function main() {
  if (process.argv.includes("--help")) {
    console.log(
      "Send one JSON object with profile, action and fields on stdin. Use a separate UUID requestId per command.",
    );
    console.log(
      "login --profile NAME --origin URL --email EMAIL (--account | --workspace UUID --project PRJ-ID)",
    );
    console.log("logout --profile NAME");
    console.log(
      JSON.stringify(
        Object.fromEntries(Object.entries(commands).filter(([key]) => key !== "reserveWorkflow")),
        null,
        2,
      ),
    );
    return;
  }
  if (["login", "logout"].includes(process.argv[2])) {
    console.log(JSON.stringify(await configure(process.argv[2], process.argv.slice(3))));
    return;
  }
  let text = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) {
    text += chunk;
    if (text.length > 12 * 1024 * 1024) throw new SdkError("REQUEST_TOO_LARGE");
  }
  console.log(JSON.stringify(await dispatch(JSON.parse(text))));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    // Never forward raw server pages, task content, private paths or auth failures.
    let code = "SDK_PROFILE_OR_SERVICE_ERROR";
    if (error instanceof SdkError || error instanceof PmHttpError) code = error.code;
    if (error instanceof SyntaxError) code = "INVALID_JSON";
    if (!/^[a-z0-9_]{1,100}$/i.test(code)) code = "SDK_ERROR";
    console.error(
      JSON.stringify({ error: { code, operationId: error.operationId, status: error.status } }),
    );
    process.exitCode = 1;
  });
}
