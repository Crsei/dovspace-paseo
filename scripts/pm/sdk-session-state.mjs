import { TaskJournal } from "../../packages/pm-integration/src/agent-sdk.ts";
import { TimelineReader } from "../../packages/pm-integration/src/sdk/timeline.ts";
import {
  requireSdk,
  taskIds,
  selectChecklist,
  digest,
  SdkError,
} from "../../packages/pm-integration/src/sdk/task.ts";
import { requestKey } from "../../packages/pm-integration/src/sdk/commands.ts";
import { reserveWorkflow } from "../../packages/pm-integration/src/sdk/project.ts";
import { parseTaskProgress } from "../../../project-management-agent-v4/packages/pm-markdown/task-progress.ts";
import { parseTaskDisplay } from "../../../project-management-agent-v4/packages/pm-markdown/task-display.ts";

// Only normalized signed tool results enter the shared checkpoint engine.
// The SDK never obtains the operator's source files or session credentials.
export class ChatReader extends TimelineReader {
  constructor(scope, call) {
    super(scope, { progress: parseTaskProgress, display: parseTaskDisplay });
    this.call = call;
  }
  async states(ids, detail = false, preview = null) {
    const { projectId } = this.scope;
    const result = await this.call("pm_read_task_state", {
      projectId,
      taskIds: taskIds(ids),
      detail,
      preview,
    });
    requireSdk(
      result.kind === "task" && !result.truncated && result.items.length === ids.length,
      "INCOMPLETE_INDEX",
    );
    for (const [i, row] of result.items.entries()) {
      requireSdk(
        row.entity === "work_item" &&
          row.projectId === projectId &&
          row.id === ids[i] &&
          row.taskState?.comments &&
          row.revision,
        "SOURCE_MISMATCH",
      );
      if (detail) requireSdk(Array.isArray(row.taskState.checklist), "CHECKLIST_UNAVAILABLE");
    }
    return result.items;
  }
  async taskState(id) {
    const [row] = await this.states([id], true);
    return {
      id,
      revision: row.revision,
      version: row.version,
      entity: {
        title: row.title,
        status: row.status,
        archived: row.archived,
        priority: row.fields?.priority ?? undefined,
        blocked_by: row.taskState.dependencies,
      },
      checks: row.taskState.checklist,
    };
  }
  async checkRevision(id, revision) {
    const [row] = await this.states([id]);
    requireSdk(row.revision === revision, "SNAPSHOT_CHANGED");
  }
  async versions(ids) {
    const { workspaceId, projectId } = this.scope;
    const items = (await this.states(ids)).map(({ id, revision, taskState }) => ({
      id,
      revision,
      comments: taskState.comments,
    }));
    const attention = await this.page(
      "pm_read_review_state",
      { projectId, taskIds: ids, afterTaskId: null },
      "review_state",
    );
    return { index: { workspaceId, projectId, items }, attention };
  }
  async page(name, args, type) {
    const data = await this.call(name, args);
    requireSdk(
      data.kind === "collaboration" && data.result?.type === type && data.result.page,
      "HISTORY_UNAVAILABLE",
    );
    return data.result.page;
  }
  async historyPage(id, head, cursor, limit) {
    return this.page(
      "pm_read_change_history",
      {
        target: { kind: "core", entityId: id },
        includeRelated: false,
        head: head ?? null,
        cursor: cursor ?? null,
        limit,
      },
      "history",
    );
  }
  async commentsPage(taskId, after) {
    const { workspaceId, projectId } = this.scope;
    const page = await this.call("pm_read_comments", { taskId, after: after ?? null, limit: 10 });
    requireSdk(
      page.kind === "comment" && page.items.every((row) => row.updatedAt),
      "COMMENT_HISTORY_GAP",
    );
    return {
      taskId,
      projectId,
      items: page.items.map((row) => ({ ...row, workspaceId })),
      nextCursor: page.nextCursor,
    };
  }
  async commentHistory(taskId, commentId, version, limit) {
    return this.page(
      "pm_read_comment_history",
      {
        projectId: this.scope.projectId,
        taskId,
        commentId,
        after: version || null,
        limit: Math.min(10, limit),
      },
      "comment_history",
    );
  }
  async checklist(id) {
    const { revision, checks } = await this.taskState(id);
    return { id, revision, items: checks };
  }
}

export const journalActions = {
  checkpoint: ["ids", "name"],
  acceptCheckpoint: ["ref", "name"],
  reserveWorkflow: ["kind", "plan"],
};
export const timelineActions = {
  checklist: ["id"],
  editResult: ["id", "operationId"],
  changes: ["ids", "since", "maxBytes"],
  resume: ["ids", "since", "maxBytes"],
  replay: ["ids", "since", "maxBytes"],
};

export async function journalAction(context) {
  const { reader, scope, store, action, params: p } = context;
  const journal = new TaskJournal(reader, scope, store);
  switch (action) {
    case "read":
      return journal.read(p.ids, p.maxBytes);
    case "checkpoint":
      return journal.checkpoint(p.ids, p.name);
    case "acceptCheckpoint":
      return journal.acceptCheckpoint(p.ref, p.name);
    case "shareCheckpoint":
      return journal.shareUsing(
        async ({ content, id }) => {
          const result = await context.write("pm_create_comment", {
            content,
            projectId: scope.projectId,
            taskId: id,
          });
          return result.items[0];
        },
        p.id,
        p.name,
        p.requestId,
      );
    case "reserveWorkflow":
      return reserveWorkflow(store, p);
    case "checklist":
      return reader.checklist(p.id);
    case "setChecklist":
      return editChecklist(context);
    case "editResult": {
      const key = requestKey(p.operationId);
      const saved = JSON.parse((await store.read("edit-" + key)) ?? "null");
      requireSdk(saved?.id === p.id, "NO_EDIT");
      const { revision } = await reader.checklist(p.id);
      return {
        id: p.id,
        operationId: key,
        revision,
        matchesExpected: revision === saved.expectedRevision,
      };
    }
    default:
      return journal[action](p);
  }
}

// Preview and no-op requests never dispatch a mutation. A prior operation
// can only be reconciled via its original ID and the current task revision.
async function editChecklist({ reader, store, params: p, write, lookup }) {
  const { id, items, revision, checked, dryRun = false, evidence } = p;
  requireSdk(typeof dryRun === "boolean", "INVALID_PREVIEW");
  requireSdk(
    evidence === undefined ||
      (Array.isArray(evidence) &&
        evidence.length <= 20 &&
        evidence.every(
          (text) =>
            typeof text === "string" && text.length <= 256 && text.trim() && !/[\r\n]/.test(text),
        )),
    "INVALID_EVIDENCE",
  );
  const operationId = requestKey(p.requestId);
  const key = "edit-" + operationId;
  const intent = digest(JSON.stringify(p));
  return store.exclusive(key, async () => {
    const old = JSON.parse((await store.read(key)) ?? "null");
    const current = await reader.taskState(id);
    if (old) {
      requireSdk(old.intent === intent, "REQUEST_ID_CONFLICT");
      const record = await lookup(operationId);
      requireSdk(
        record.status === "succeeded" &&
          record.name === "pm_set_task_checklist" &&
          current.revision === old.expectedRevision,
        "VERIFY_EDIT",
      );
      return {
        ...old.receipt,
        revision: current.revision,
        written: true,
        recovered: true,
        evidence,
      };
    }
    requireSdk(current.revision === revision, "REVISION_CONFLICT");
    requireSdk(!current.entity.archived, "ARCHIVED_TASK");
    const changed = selectChecklist(current.checks, items, checked);
    const edit = { revision, items: changed, checked };
    const expectedRevision = changed.length
      ? (await reader.states([id], true, edit))[0].taskState.expectedRevision
      : revision;
    requireSdk(expectedRevision, "INVALID_PREVIEW");
    const receipt = { id, previousRevision: revision, changed, checked, expectedRevision };
    if (dryRun || !changed.length) return { ...receipt, written: false, revision, evidence };
    await store.write(
      key,
      JSON.stringify({ id, intent, expectedRevision, receipt: { ...receipt, operationId } }),
    );
    try {
      const updated = await write("pm_set_task_checklist", {
        ...edit,
        id,
        projectId: reader.scope.projectId,
      });
      requireSdk(updated.receipt?.revision === expectedRevision, "VERIFY_EDIT");
      await reader.checkRevision(id, expectedRevision);
      return { ...receipt, operationId, written: true, revision: expectedRevision, evidence };
    } catch (error) {
      if (error instanceof SdkError && error.code !== "COMMAND_UNRESOLVED") throw error;
      throw new SdkError("VERIFY_EDIT", operationId);
    }
  });
}
