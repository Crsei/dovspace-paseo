#!/usr/bin/env node
// The operator fixes the profile, command family and write access at startup.
// Tool arguments cannot supply a URL, profile, account selection or local path.
import { parseArgs } from "node:util";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { accountActions, commands, dispatch } from "./agent-sdk.mjs";

const { values } = parseArgs({
  options: {
    profile: { type: "string" },
    account: { type: "boolean" },
    "allow-writes": { type: "boolean" },
  },
});
if (!values.profile) throw new Error("Choose a named SDK profile with --profile");
const reads = new Set([
  "list",
  "read",
  "brief",
  "knowledge",
  "checklist",
  "changes",
  "resume",
  "replay",
  "reportResult",
  "editResult",
  "result",
  "workspaces",
  "workspaceResult",
  "projects",
  "projectResult",
]);
const tools = new Map();
const hints = {
  requestId: "New UUID per operation. Preserve it for result lookup.",
  revision: "Reviewed task revision string. Read it again after each change.",
  version: "Reviewed project version (integer).",
  items: "Array of reviewed checklist IDs.",
  ids: "Array of 1 to 100 task IDs.",
  checked: "Boolean target state.",
  apply: "Preview by default. Apply only with explicit true and the same run requestId.",
  tasks:
    "Ordered tasks with key, title, optional description, criteria and depends_on (earlier keys).",
  dryRun: "Boolean. Set true to preview.",
  stage: "Report: working, checking, blocked, finished or stopped. Brief defaults to analysis.",
  criteria: "Array of single-line acceptance criteria.",
  result: "pass, fail or inconclusive",
  observedAt: "Actual observation time as an ISO 8601 timestamp with offset.",
  artifactVersionIds: "Array of artifact version IDs returned by register.",
  evidenceIds: "Array of evidence IDs.",
  contentBase64: "Base64 file contents. This tool never reads a file path.",
  ref: "Use the exact reference from shareCheckpoint.",
  since: "Checkpoint name. Defaults to last_session.",
};
function register(name, description, actions, readOnlyHint) {
  if (!actions.length) return;
  tools.set(name, {
    name,
    description,
    annotations: { readOnlyHint },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["action"],
      properties: {
        action: { type: "string", enum: actions },
        params: { type: "object", description: "Use dovspace_help for this action's fields." },
      },
    },
  });
}
const actions = Object.keys(commands).filter(
  (k) => k !== "reserveWorkflow" && Object.hasOwn(accountActions, k) === !!values.account,
);
const query = actions.filter((k) => reads.has(k));
const change = values["allow-writes"] ? actions.filter((k) => !reads.has(k)) : [];
register(
  "dovspace_help",
  "Look up fields for one available SDK action.",
  query.concat(change),
  true,
);
register(
  "dovspace_read",
  "Read authorized Dovspace records. Use ids for a batch, id for a single task. Check truncated before concluding.",
  query,
  true,
);
register(
  "dovspace_write",
  "Execute an explicitly requested Dovspace change. Supply a new UUID requestId for each new command. Keep the original key after uncertainty. Never approve on behalf of a reviewer.",
  change,
  false,
);

const server = new Server(
  { name: "dovspace-agent-sdk", version: "1.0.0" },
  { capabilities: { tools: {} } },
);
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [...tools.values()] }));
function message(data, isError = false) {
  return { isError, content: [{ type: "text", text: JSON.stringify(data) }] };
}
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  const tool = tools.get(params.name);
  const { action, params: input = {} } = params.arguments ?? {};
  if (
    !tool?.inputSchema.properties.action.enum.includes(action) ||
    !input ||
    typeof input !== "object" ||
    Array.isArray(input)
  )
    return message({ code: "ACTION_DENIED" }, true);
  const fields = commands[action].filter((field) => field !== "localDirectory");
  if (params.name === "dovspace_help")
    return message({
      action,
      fields,
      write: change.includes(action),
      hints: Object.fromEntries(
        fields.filter((field) => Object.hasOwn(hints, field)).map((field) => [field, hints[field]]),
      ),
    });
  if (Object.keys(input).some((key) => !fields.includes(key)))
    return message({ code: "INVALID_ARGUMENT" }, true);
  if (change.includes(action) && fields.includes("requestId") && !input.requestId)
    return message({ code: "REQUEST_ID_REQUIRED" }, true);
  try {
    return message(await dispatch({ action, profile: values.profile, ...input }));
  } catch (error) {
    return message(
      {
        code: /^[a-zA-Z0-9_]{1,100}$/.test(error.code ?? "") ? error.code : "SDK_ERROR",
        operationId: error.operationId,
      },
      true,
    );
  }
});
await server.connect(new StdioServerTransport());
