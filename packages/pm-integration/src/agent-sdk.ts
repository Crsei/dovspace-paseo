import { randomUUID } from "node:crypto";
import { handoffContent, parseHandoff, type Saved, type HandoffRef } from "./sdk/handoff.js";
import { ProjectSdk } from "./sdk/project.js";
export { AccountSdk } from "./sdk/commands.js";
export { ProjectSdk } from "./sdk/project.js";
import type { PmClient } from "./client.js";
import { publishProgress, type PrivateStore, type ProgressTool } from "./sdk/reports.js";
import { TaskReader, TimelineReader, batch, type Scope, type Parsers } from "./sdk/timeline.js";
import {
  checklist,
  digest,
  fit,
  taskIds,
  patchChecklist,
  requireSdk,
  SdkError,
  type Report,
  type Source,
} from "./sdk/task.js";

export { SdkError };
export type { Report, PrivateStore, ProgressTool, Scope, Parsers };

export interface SdkOptions {
  client: PmClient;
  scope: Scope;
  // Private per-origin, actor, workspace and project. Never store task bodies or credentials here.
  store: PrivateStore;
  progress: ProgressTool;
  parsers: Parsers;
}
export interface Edit {
  revision: string;
  items: string[];
  checked: boolean;
  dryRun?: boolean;
  evidence?: string[];
}
export interface ReplayOptions {
  since?: string;
  ids?: string[];
  maxBytes?: number;
}
function slot(name: string) {
  requireSdk(typeof name === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(name), "INVALID_CHECKPOINT");
  return "checkpoint-" + name;
}

export class TaskJournal {
  constructor(
    private readonly feed: TimelineReader,
    private readonly scope: Scope,
    private readonly store: PrivateStore,
  ) {}
  async read(ids: string[], maxBytes?: number) {
    const snapshots = await batch(taskIds(ids), (id) => this.feed.snapshot(id, "read"));
    return fit(
      snapshots.map((row) => row.summary),
      maxBytes,
    );
  }

  async checkpoint(ids: string[], name = "last_session") {
    const key = slot(name);
    const { scope, store } = this;
    return store.exclusive(key, async () => {
      const snapshots = await batch(taskIds(ids), (id) => this.feed.snapshot(id, "save"));
      const at = new Date().toISOString();
      const tasks = snapshots.map((s) => s.bookmark);
      const data = JSON.stringify({ scope, at, tasks });
      requireSdk(Buffer.byteLength(data) <= 65536, "CHECKPOINT_TOO_LARGE");
      await store.write(key, data);
      return { name, at, ids: tasks.map((item) => item.id) };
    });
  }

  async replay(options: ReplayOptions = {}) {
    return this.restore("replay", options);
  }

  async shareUsing(
    publish: (input: {
      id: string;
      content: string;
      requestId?: string;
    }) => Promise<{ id: string }>,
    taskId: string,
    name = "last_session",
    requestId?: string,
  ) {
    const { scope, store } = this;
    const data = await store.read(slot(name));
    requireSdk(data, "NO_CHECKPOINT");
    const saved: Saved = JSON.parse(data);
    const content = handoffContent(saved, scope, taskId);
    await batch(
      saved.tasks.map((t) => t.id),
      (id) => this.feed.taskState(id),
    );
    const post = await publish({ id: taskId, content, requestId });
    return { taskId, commentId: post.id, authorId: scope.actorId, digest: digest(content) };
  }

  async acceptCheckpoint(ref: HandoffRef, name: string) {
    const key = slot(name);
    const { scope, store } = this;
    await this.feed.taskState(ref.taskId);
    const item = (await this.feed.discussion(ref.taskId)).find((c) => c.id === ref.commentId);
    requireSdk(
      item?.content && !item.deletedAt && item.authorId === ref.authorId && item.version === 1,
      "HANDOFF_UNAVAILABLE",
    );
    const saved = parseHandoff(item.content, scope, ref);
    const ids = saved.tasks.map((t) => t.id);
    const now = await batch(ids, (id) => this.feed.snapshot(id, "save"));
    for (const [index, task] of saved.tasks.entries()) {
      const mark = now[index].bookmark;
      requireSdk(
        BigInt(mark.head) >= BigInt(task.head) &&
          Object.entries(task.comments).every(([id, v]) => mark.comments[id] >= v),
        "HANDOFF_UNAVAILABLE",
      );
    }
    return store.exclusive(key, async () => {
      const existing = await store.read(key);
      const data = JSON.stringify(saved);
      requireSdk(!existing || existing === data, "CHECKPOINT_EXISTS");
      if (!existing) await store.write(key, data);
      return { name, at: saved.at, ids };
    });
  }

  async changes(options: ReplayOptions = {}) {
    return this.restore("changes", options);
  }

  async resume(options: ReplayOptions = {}) {
    return this.restore("resume", options);
  }

  private async restore(
    mode: "resume" | "replay" | "changes",
    { since = "last_session", ids, maxBytes }: ReplayOptions,
  ) {
    const { store, scope } = this;
    const data = await store.read(slot(since));
    requireSdk(data, "NO_CHECKPOINT");
    const saved: Saved = JSON.parse(data);
    requireSdk(
      saved.scope.workspaceId === scope.workspaceId &&
        saved.scope.projectId === scope.projectId &&
        saved.scope.actorId === scope.actorId,
      "CHECKPOINT_SCOPE_CHANGED",
    );
    const original = new Map(saved.tasks.map((t) => [t.id, t]));
    const selected = taskIds(ids ?? [...original.keys()]);
    requireSdk(
      selected.every((id) => original.has(id)),
      "TASK_NOT_IN_CHECKPOINT",
    );
    const targets =
      mode !== "resume" && selected.length > 1
        ? await this.feed.changedIds(selected, original)
        : selected;
    const snapshots = await batch(targets, (id) =>
      this.feed.snapshot(id, mode === "replay" ? "replay" : "delta", original.get(id)),
    );
    const visible = snapshots.filter((s) => mode === "resume" || s.delta?.changed);
    if (mode === "resume")
      visible.sort((a, b) => Number(b.delta?.changed) - Number(a.delta?.changed));
    const rows = visible.map((row) => projectRow(row, mode));

    const meta = { since, at: saved.at, scanned: selected.length };
    const bytes =
      maxBytes === undefined ? undefined : maxBytes - Buffer.byteLength(JSON.stringify(meta));
    return { ...meta, ...fit(rows, bytes) };
  }
}

function projectRow(
  { summary, delta }: Awaited<ReturnType<TimelineReader["snapshot"]>>,
  mode: "resume" | "replay" | "changes",
) {
  if (!delta) throw new SdkError("HISTORY_RESET");
  if (mode === "changes")
    return {
      id: summary.id,
      revision: summary.revision,
      events: delta.events.length,
      comments: delta.comments.length,
      unavailable: delta.unavailable,
      coverage: delta.coverage,
    };
  if (mode === "resume") {
    const recent = delta.comments.filter((item) => item.kind === "comment").slice(-2);
    return {
      ...summary,
      changed: delta.changed,
      coverage: delta.coverage === "complete_since_capture" ? undefined : delta.coverage,
      recent: recent.length ? recent : undefined,
      changes: delta.events.length || undefined,
      commentChanges: delta.comments.length || undefined,
      unavailable: delta.unavailable || undefined,
    };
  }
  return { ...delta, revision: summary.revision, title: summary.title, status: summary.status };
}

// Each operation is evaluated against current, authorized PM records. A checkpoint only
// supplies comparison keys and cannot satisfy a read after a grant has been revoked.
export class AgentSdk extends TaskJournal {
  readonly project: ProjectSdk;
  private readonly reader: TaskReader;
  constructor(private readonly options: SdkOptions) {
    const reader = new TaskReader(options.client, options.scope, options.parsers);
    super(reader, options.scope, options.store);
    this.project = new ProjectSdk(options);
    this.reader = reader;
  }

  async brief(id: string, stage = "analysis") {
    taskIds([id]);
    requireSdk(["analysis", "development", "review", "recovery"].includes(stage), "INVALID_STAGE");
    const {
      client,
      scope: { workspaceId, projectId },
    } = this.options;
    const { file } = await this.reader.source(id);
    const revision = file.revision;
    const path = { workspaceId, projectId, taskId: id };
    const pages = [];
    let bodyOffset = 0;
    for (;;) {
      const page: {
        stage: string;
        task: {
          taskId: string;
          projectId: string;
          workspaceId: string;
          revision: string;
          bodyOffset: number;
          nextBodyOffset: number | null;
          body: string;
        };
      } = await client.request("taskBrief", { path, query: { revision, stage, bodyOffset } });
      const row = page.task;
      requireSdk(
        page.stage === stage &&
          row.taskId === id &&
          row.projectId === projectId &&
          row.workspaceId === workspaceId &&
          row.revision === revision &&
          row.bodyOffset === bodyOffset,
        "BRIEF_MISMATCH",
      );
      pages.push(page);
      if (row.nextBodyOffset === null) return { id, revision, pages };
      requireSdk(
        Number.isSafeInteger(row.nextBodyOffset) && row.nextBodyOffset > bodyOffset,
        "INVALID_CURSOR",
      );
      bodyOffset = row.nextBodyOffset;
    }
  }

  async checklist(id: string) {
    taskIds([id]);
    const { scope, client } = this.options;
    const response = await client.transport.json<{
      id: string;
      revision: string;
      items: ReturnType<typeof checklist>;
    }>({
      method: "GET",
      path:
        "/api/v1/workspaces/" + encodeURIComponent(scope.workspaceId) + "/core/checklists/" + id,
      query: { projectId: scope.projectId },
    });
    requireSdk(response.id === id && Array.isArray(response.items), "SOURCE_MISMATCH");
    return response;
  }

  async setChecklist(id: string, edit: Edit) {
    const { file, path } = await this.reader.source(id);
    requireSdk(file.revision === edit.revision, "REVISION_CONFLICT");
    requireSdk(!file.entity.archived, "ARCHIVED_TASK");
    requireSdk(edit.dryRun === undefined || typeof edit.dryRun === "boolean", "INVALID_PREVIEW");
    requireSdk(
      edit.evidence === undefined ||
        (Array.isArray(edit.evidence) &&
          edit.evidence.length <= 20 &&
          edit.evidence.every(
            (e) => typeof e === "string" && e.length > 0 && e.length <= 256 && !/[\r\n]/.test(e),
          )),
      "INVALID_EVIDENCE",
    );
    const { raw, changed } = patchChecklist(file, edit.items, edit.checked);
    const expected = digest(raw);
    const result = {
      id,
      changed,
      checked: edit.checked,
      previousRevision: file.revision,
      expectedRevision: expected,
      evidence: edit.evidence,
    };
    if (edit.dryRun || !changed.length)
      return { ...result, revision: file.revision, written: false };
    const key = randomUUID();
    const { client, store } = this.options;
    const receipt = { ...result, operationId: key };
    await store.write("edit-" + key, JSON.stringify(receipt));
    try {
      const saved = await client.transport.json<Pick<Source, "id" | "revision">>({
        path: path.replace("/core/files/", "/core/checklists/"),
        method: "PUT",
        body: {
          projectId: this.options.scope.projectId,
          revision: file.revision,
          items: changed,
          checked: edit.checked,
        },
        headers: { "Idempotency-Key": key },
      });
      requireSdk(saved.id === id && saved.revision === expected, "UNCONFIRMED_EDIT");
      const verified = await this.reader.source(id);
      requireSdk(verified.file.revision === expected, "UNCONFIRMED_EDIT");
      return { ...receipt, written: true, revision: expected };
    } catch (error) {
      if (error && typeof error === "object" && "status" in error && error.status === 409)
        throw new SdkError("REVISION_CONFLICT", key);
      throw new SdkError("VERIFY_EDIT", key);
    }
  }

  async editResult(id: string, operationId: string) {
    requireSdk(
      typeof operationId === "string" && /^[a-f0-9-]{36}$/.test(operationId),
      "INVALID_REQUEST_ID",
    );
    const { file } = await this.reader.source(id);
    const saved = JSON.parse((await this.options.store.read("edit-" + operationId)) ?? "null");
    requireSdk(saved?.id === id && saved.operationId === operationId, "NO_EDIT");
    return {
      id,
      operationId,
      revision: file.revision,
      matchesExpected: file.revision === saved.expectedRevision,
    };
  }

  async report(id: string, input: Report) {
    const { scope, store, progress } = this.options;
    const { file } = await this.reader.source(id);
    requireSdk(!file.entity.archived, "ARCHIVED_TASK");
    if (input.summary === undefined && !input.completed?.length) {
      const items = checklist(file);
      input = {
        ...input,
        summary: "清单已勾选 " + items.filter((item) => item.checked).length + "/" + items.length,
      };
    }
    return publishProgress(store, scope, progress, id, input);
  }

  async reportResult(id: string) {
    const { scope, store, progress } = this.options;
    await this.reader.source(id);
    return publishProgress(store, scope, progress, id);
  }

  shareCheckpoint(taskId: string, name = "last_session", requestId?: string) {
    return this.shareUsing((input) => this.project.note(input), taskId, name, requestId);
  }
}
