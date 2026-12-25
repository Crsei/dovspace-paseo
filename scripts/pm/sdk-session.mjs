// PM Chat uses its own live generation and signed tool receipts. Never accept a
// service URL, session token, profile, native tool name or execution ID from a model.
import { randomUUID } from "node:crypto";
import { workflows, runWorkflow } from "./sdk-workflows.mjs";
import {
  digest,
  reportFields,
  requireSdk,
  taskIds,
  SdkError,
} from "../../packages/pm-integration/src/sdk/task.ts";
import { requestKey } from "../../packages/pm-integration/src/sdk/commands.ts";

import {
  ChatReader,
  journalActions,
  journalAction,
  timelineActions,
} from "./sdk-session-state.mjs";
import { writeAction, confirmed, deliveryActions, receiptFields } from "./sdk-session-write.mjs";

const reads = {
  ...timelineActions,
  reportResult: ["id"],
  list: ["query", "after", "limit"],
  read: ["ids", "maxBytes"],
  brief: ["id", "revision", "stage", "bodyOffset"],
  knowledge: ["query", "entryId"],
  result: ["requestId"],
};
const mutations = {
  ...workflows,
  ...journalActions,
  ...deliveryActions,
  setChecklist: ["id", "revision", "items", "checked", "dryRun", "evidence"],
  shareCheckpoint: ["id", "name"],
  createTask: ["title", "description", "criteria", "assigneeId", "priority", "dueDate"],
  update: ["id", "revision", "title", "description"],
  assign: ["id", "revision", "assigneeId"],
  start: ["id", "revision"],
  complete: ["id", "revision"],
  note: ["id", "content"],
  report: ["id", "stage", "summary", "completed", "remaining", "evidence", "next", "previous"],
};
const tools = { dovspace_read: reads, dovspace_write: mutations };

export function chatTools(write) {
  return Object.entries(tools)
    .filter(([name]) => write || name === "dovspace_read")
    .map(([name, actions]) => ({
      name,
      write: name === "dovspace_write",
      description:
        "Dovspace project SDK. Explicit authorized target required. Use reviewed revisions and a unique UUID requestId per write. For seed (tasks with key, title, criteria and depends_on) and deliver, preview first, then use apply:true with the same requestId. Use result with the original step key after uncertainty. Fields per action: " +
        JSON.stringify(actions),
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["action", "target", "params"],
        properties: {
          target: {
            type: "object",
            required: ["workspaceId", "projectId"],
            additionalProperties: false,
            properties: { workspaceId: { type: "string" }, projectId: { type: "string" } },
          },
          action: { type: "string", enum: Object.keys(actions) },
          params: {
            type: "object",
            additionalProperties: true,
            ...(name === "dovspace_write"
              ? { required: ["requestId"], properties: { requestId: { type: "string" } } }
              : {}),
          },
        },
      },
    }));
}

function summary(item, projectId) {
  requireSdk(
    item?.entity === "work_item" && item.projectId === projectId && item.revision,
    "SOURCE_MISMATCH",
  );
  const { id, title, status, version, revision, archived } = item;
  return { id, title, status, version, revision, archived };
}

function createTask(input, projectId) {
  const { criteria = [], description = "" } = input;
  requireSdk(
    typeof description === "string" &&
      Array.isArray(criteria) &&
      criteria.length <= 100 &&
      criteria.every(
        (text) =>
          typeof text === "string" &&
          text.trim() &&
          !/[\r\n]/.test(text) &&
          !text.includes("<!--pm-check:"),
      ),
    "INVALID_CRITERIA",
  );
  const checks = criteria.map(
    (text, index) =>
      "- [ ] " +
      text.trim() +
      "<!--pm-check:check-" +
      digest(input.requestId + ":" + index).slice(0, 20) +
      "-->",
  );
  return [
    "pm_create_task",
    {
      projectId,
      title: input.title,
      description: [description, checks.join("\n")].filter(Boolean).join("\n\n"),
      assigneeId: input.assigneeId ?? null,
      priority: input.priority === "normal" ? "medium" : (input.priority ?? null),
      dueDate: input.dueDate ?? null,
      startDate: null,
      labels: null,
    },
  ];
}

function command(action, input, projectId) {
  const { id, revision } = input;
  if (action !== "createTask") taskIds([id]);
  if (["update", "assign", "start", "complete"].includes(action))
    requireSdk(
      typeof revision === "string" && /^[a-f0-9]{64}$/.test(revision),
      "REVIEW_REVISION_REQUIRED",
    );
  switch (action) {
    case "createTask":
      return createTask(input, projectId);
    case "assign":
    case "update":
      if (action === "assign")
        requireSdk(
          input.assigneeId === null || typeof input.assigneeId === "string",
          "INVALID_ASSIGNEE",
        );
      return [
        "pm_update_task",
        {
          id,
          revision,
          title: input.title ?? null,
          description: input.description ?? null,
          assigneeId: action === "assign" ? (input.assigneeId ?? "") : null,
          priority: null,
          startDate: null,
          dueDate: null,
          labels: null,
        },
      ];
    case "start":
    case "complete":
      return [
        "pm_transition_task",
        { id, revision, status: action === "complete" ? "done" : "in_progress" },
      ];
    case "note":
      return ["pm_create_comment", { projectId, taskId: id, content: input.content }];
    case "report":
      return [
        "pm_report_progress",
        { projectId, taskId: id, ...reportFields(input), previous: input.previous ?? null },
      ];
    default:
      throw new SdkError("ACTION_DENIED");
  }
}

// The host supplies only a tool invocation callback restricted to this target.
// It rechecks the generation and PM actor for each sub-operation.
export async function chatAction(input) {
  const { name, action, params, projectId, invoke, lookup, scope, store } = input;
  requireSdk(Object.hasOwn(tools, name) && Object.hasOwn(tools[name], action), "ACTION_DENIED");
  const write = name === "dovspace_write";
  const fields = tools[name][action];
  requireSdk(
    Object.keys(params).every((key) => fields.includes(key) || (write && key === "requestId")),
    "INVALID_ARGUMENT",
  );
  const call = async (tool, args, key = randomUUID()) =>
    confirmed(await invoke({ operationId: key, name: tool, arguments: args }), key);
  if (write) requestKey(params.requestId);
  if (write && Object.hasOwn(workflows, action))
    return runWorkflow(action, params, (step, stepFields) =>
      chatAction({
        ...input,
        action: step,
        name: Object.hasOwn(reads, step) ? "dovspace_read" : "dovspace_write",
        params: stepFields,
      }),
    );
  const reader = new ChatReader(scope, call);
  const context = {
    action,
    params,
    scope,
    store,
    projectId,
    reader,
    lookup,
    write: (tool, args) => call(tool, args, params.requestId),
  };
  if (action === "result" || action === "reportResult") return readReceipt(context);
  if (
    Object.hasOwn(timelineActions, action) ||
    Object.hasOwn(journalActions, action) ||
    ["read", "setChecklist", "shareCheckpoint"].includes(action)
  )
    return journalAction(context);
  if (write) return writeAction(context, command);
  return readAction(action, params, call, projectId);
}

async function readReceipt({ action, params, lookup, store, projectId }) {
  let key = params.requestId;
  if (action === "reportResult") {
    taskIds([params.id]);
    key = JSON.parse((await store.read("progress-" + params.id)) ?? "null")?.operationId;
    requireSdk(key, "NO_REPORT");
  }
  const record = await lookup(requestKey(key));
  const result = record.result;
  const { status: taskStatus, ...fields } =
    result?.receipt && record.status === "succeeded" ? receiptFields(result, projectId) : {};
  return {
    ...fields,
    taskStatus,
    operationId: record.operationId,
    status: record.status,
    receipt: result?.receipt,
    error: record.error?.code,
  };
}

async function readAction(action, params, call, projectId) {
  if (action === "list") {
    const page = await call("pm_query", {
      projectId,
      entity: "work_item",
      query: params.query ?? null,
      after: params.after ?? null,
      limit: params.limit ?? 20,
    });
    return {
      items: page.items.map((item) => summary(item, projectId)),
      nextCursor: page.nextCursor,
      truncated: page.truncated,
    };
  }
  if (action === "knowledge") {
    const entries = (
      await (params.entryId
        ? call("pm_knowledge_get", { projectId, id: params.entryId })
        : call("pm_knowledge_list", { projectId, query: params.query }))
    ).knowledgeBase.entries;
    return params.entryId
      ? entries[0]
      : entries.map(({ id, title, version, currentRevision }) => ({
          id,
          title,
          version,
          currentRevision,
        }));
  }
  const { id, stage = "analysis", bodyOffset = 0 } = params;
  taskIds([id]);
  const revision =
    params.revision ??
    (await call("pm_read", { id, bodyOffset: 0, bodyLimit: 1 }, randomUUID())).items[0].revision;
  const { brief } = await call("pm_task_brief", {
    projectId,
    taskId: id,
    stage,
    revision,
    bodyOffset,
    bodyLimit: 6000,
  });
  return brief;
}
