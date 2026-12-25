import { once, requestKey } from "../../packages/pm-integration/src/sdk/commands.ts";
import { displayContent } from "../../packages/pm-integration/src/sdk/project.ts";
import { requireSdk, taskIds, SdkError } from "../../packages/pm-integration/src/sdk/task.ts";

export const deliveryActions = {
  stage: ["contentBase64", "fileName", "mediaType"],
  register: ["uploadId", "uploadVersion", "title", "kind"],
  evidence: ["id", "scope", "method", "result", "observedAt", "artifactVersionIds"],
  submit: ["id", "revision", "artifactVersionIds", "evidenceIds"],
  dependency: ["id", "prerequisiteId", "remove", "revision"],
  publish: ["id", "title", "content"],
};

async function reviewed(reader, p) {
  const [task] = await reader.states([p.id]);
  requireSdk(task.revision === p.revision, "REVISION_CONFLICT");
  requireSdk(!task.archived, "ARCHIVED_TASK");
  return task;
}

async function deliveryCommand({ action, params: p, projectId, reader }) {
  switch (action) {
    case "stage": {
      const { fileName, mediaType, contentBase64 } = p;
      requireSdk(
        typeof contentBase64 === "string" &&
          Buffer.byteLength(contentBase64, "base64") <= 512 * 1024,
        "UPLOAD_TOO_LARGE",
      );
      return ["pm_stage_upload", { projectId, fileName, mediaType, contentBase64 }];
    }
    case "register":
      return [
        "pm_register_artifact",
        {
          projectId,
          uploadId: p.uploadId,
          uploadVersion: p.uploadVersion,
          title: p.title,
          artifactKind: p.kind ?? "document",
        },
      ];
    case "evidence": {
      const { method, scope, result, observedAt } = p;
      await reader.states([p.id]);
      return [
        "pm_record_evidence",
        {
          projectId,
          targetId: null,
          expectedVersions: [],
          payload: {
            subjectRefs: [p.id],
            method,
            scope,
            result,
            observedAt,
            artifactVersionRefs: p.artifactVersionIds ?? [],
          },
        },
      ];
    }
    case "submit": {
      // PM derives both the task entity version and its numeric content
      // revision from the exact reviewed source. Never substitute a newer one.
      const { id, version } = await reviewed(reader, p);
      return [
        "pm_submit_work_item_result",
        {
          projectId,
          targetId: id,
          expectedVersions: [{ id, version }],
          payload: {
            contentRevision: version,
            artifactVersionIds: p.artifactVersionIds,
            evidenceIds: p.evidenceIds ?? [],
          },
        },
      ];
    }
    case "dependency": {
      await reviewed(reader, p);
      requireSdk(p.remove === undefined || typeof p.remove === "boolean", "INVALID_DEPENDENCY");
      const [other] = await reader.states([p.prerequisiteId]);
      return [
        p.remove ? "pm_remove_relation" : "pm_add_relation",
        {
          sourceId: p.id,
          targetId: other.id,
          relation: "blocked_by",
          revision: p.revision,
          targetRevision: other.revision,
        },
      ];
    }
    case "publish":
      taskIds([p.id]);
      return [
        "pm_create_comment",
        { projectId, taskId: p.id, content: displayContent(p, reader.parse.display) },
      ];
    default:
      throw new SdkError("ACTION_DENIED");
  }
}

// Do not return upload bytes, PM envelopes or a full evidence snapshot to a
// model. A registration needs the immutable version ID, not the artifact ID.
function planningReceipt(result, projectId) {
  const { action, targetId, commandId } = result.receipt;
  // SubmitWorkItemResult targets the task. Its submission has its own UUID.
  if (action === "SubmitWorkItemResult") {
    const row = result.records.find(
      (item) => item.resource === "submission" && item.workItemId === targetId,
    );
    requireSdk(row?.projectId === projectId, "RECEIPT_MISMATCH");
    const { id, version, workItemId, contentRevision, artifactVersionIds, evidenceIds } = row;
    return { commandId, id, version, workItemId, contentRevision, artifactVersionIds, evidenceIds };
  }
  const row = result.records.find((item) => item.resource === "evidence" && item.id === targetId);
  requireSdk(action === "RecordEvidence" && row?.projectId === projectId, "RECEIPT_MISMATCH");
  return { commandId, id: row.id, version: row.version };
}

export function receiptFields(result, projectId) {
  const receipt = result.receipt;
  const item = result.items?.[0];
  requireSdk(receipt, "RECEIPT_MISMATCH");
  const base = receipt.kind === "command" ? { commandId: receipt.commandId } : {};
  if (result.kind === "artifact-mutation") {
    const version = result.versions[0];
    requireSdk(
      version?.projectId === projectId && version.artifactId === receipt.targetId,
      "RECEIPT_MISMATCH",
    );
    return { ...base, id: version.id, version: version.version, artifactId: version.artifactId };
  }
  if (result.kind === "planning_record_receipt") return planningReceipt(result, projectId);
  if (result.kind === "uploads") {
    requireSdk(item?.projectId === projectId && item.id === receipt.targetId, "RECEIPT_MISMATCH");
    return { ...base, id: item.id, version: Number(receipt.revision) };
  }
  if (result.kind === "relation") {
    requireSdk(item?.sourceRevision, "RECEIPT_MISMATCH");
    return { id: item.sourceId, revision: item.sourceRevision };
  }
  if (result.kind === "comment") {
    requireSdk(item?.projectId === projectId, "RECEIPT_MISMATCH");
    return { id: item.id, version: item.version, taskId: item.taskId };
  }
  requireSdk(
    item?.entity === "work_item" && item.projectId === projectId && item.id === receipt.targetId,
    "RECEIPT_MISMATCH",
  );
  return {
    id: item.id,
    title: item.title,
    status: item.status,
    revision: item.revision,
    version: item.version,
    archived: item.archived,
  };
}

export function confirmed(record, key) {
  if (record.operationId !== key) throw new SdkError("RECEIPT_MISMATCH", key);
  if (record.status === "pending_approval") throw new SdkError("APPROVAL_REQUIRED", key);
  if (record.status !== "succeeded" || !record.result)
    throw new SdkError(record.error?.code ?? "COMMAND_UNRESOLVED", key);
  return record.result;
}

export async function writeAction(context, command) {
  const { action, params, store, lookup, write, projectId, reader } = context;
  const operationId = requestKey(params.requestId);
  const result = await once(
    store,
    operationId,
    { action, params },
    async () => {
      let input = params;
      if (action === "report") {
        const state = await reader.taskState(params.id);
        const done = state.checks.filter((c) => c.checked).length;
        const previous = JSON.parse((await store.read("progress-" + params.id)) ?? "null");
        input = { ...params, previous: params.previous ?? previous };
        if (!input.completed?.length && input.summary === undefined)
          input.summary = "清单已勾选 " + done + "/" + state.checks.length;
      }
      const [tool, args] = Object.hasOwn(deliveryActions, action)
        ? await deliveryCommand(context)
        : command(action, input, projectId);
      return () => write(tool, args);
    },
    async () => confirmed(await lookup(operationId), operationId),
  );
  const response = { operationId, ...receiptFields(result, projectId) };
  if (action === "report") {
    const key = "progress-" + params.id;
    const previous = JSON.parse((await store.read(key)) ?? "null");
    if (!previous || (previous.id === response.id && previous.version < response.version))
      await store.write(
        key,
        JSON.stringify({ operationId, id: response.id, version: response.version }),
      );
  }
  return response;
}
