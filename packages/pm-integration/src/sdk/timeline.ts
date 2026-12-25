import type { PmClient } from "../client.js";
import { handoffHeader } from "./handoff.js";
import { checklist, digest, requireSdk, taskIds, type Source } from "./task.js";

export interface Scope {
  workspaceId: string;
  projectId: string;
  actorId: string;
}
export interface Parsers {
  progress(content: string): { stage: string; summary: string; next: string | null } | undefined;
  display(content: string): { title?: string; format: string } | null;
}
interface Comment {
  authorId: string;
  workspaceId: string;
  projectId: string;
  taskId: string;
  id: string;
  version: number;
  content: string | null;
  deletedAt: string | null;
  updatedAt: string;
}
interface Entry {
  changeId: string;
  sequence: string;
  projectId: string;
  target: { kind: string; entityId: string };
  changeKinds: string[];
  changedFields: string[];
  afterRevision: string | null;
  observedAt: string;
  completeness: string;
}
interface HistoryPage {
  items: Entry[];
  head: string;
  nextCursor: string | null;
  completeness: string;
}

export interface Bookmark {
  id: string;
  revision: string;
  head: string;
  comments: Record<string, number>;
  checks: Record<string, boolean>;
}

// Cap both concurrent PM calls and memory. Reject a bad page instead of saving a partial checkpoint.
export async function batch<T>(ids: string[], read: (id: string) => Promise<T>) {
  const rows: T[] = [];
  for (let i = 0; i < ids.length; i += 4)
    rows.push(...(await Promise.all(ids.slice(i, i + 4).map(read))));
  return rows;
}

interface TaskState {
  id: string;
  revision: string;
  version?: number;
  entity: Pick<Source["entity"], "title" | "status" | "archived" | "priority" | "blocked_by">;
  checks: ReturnType<typeof checklist>;
}

interface Versions {
  index: {
    workspaceId: string;
    projectId: string;
    items: Pick<Bookmark, "id" | "revision" | "comments">[];
  };
  attention: { items: { taskId: string; head: string }[]; nextTaskId: string | null };
}

// HTTP and signed PM Chat provide the same versioned projections. Keep the
// cursor, scope and truncation checks in one place for both transports.
export abstract class TimelineReader {
  constructor(
    readonly scope: Scope,
    readonly parse: Parsers,
  ) {}
  abstract taskState(id: string): Promise<TaskState>;
  abstract checkRevision(id: string, revision: string): Promise<void>;
  abstract versions(ids: string[]): Promise<Versions>;
  abstract commentsPage(
    taskId: string,
    after?: string,
  ): Promise<{
    taskId: string;
    projectId: string;
    items: Comment[];
    nextCursor: string | null;
  }>;
  abstract historyPage(
    taskId: string,
    head: string | undefined,
    cursor: string | undefined,
    limit: number,
  ): Promise<HistoryPage>;
  abstract commentHistory(
    taskId: string,
    commentId: string,
    version: number,
    limit: number,
  ): Promise<{
    taskId: string;
    projectId: string;
    commentId: string;
    items: Array<{ commentId: string; version: number; action: string; occurredAt: string }>;
  }>;

  // The history high-water mark catches edit/revert pairs. The independent
  // comment versions catch progress and delivery changes without a task edit.
  async changedIds(ids: string[], baseline: Map<string, Bookmark>) {
    const { workspaceId, projectId } = this.scope;
    const { index, attention } = await this.versions(ids);
    const current = new Map(index.items.map((row) => [row.id, row]));
    const heads = new Map(attention.items.map((row) => [row.taskId, row.head]));
    requireSdk(
      index.workspaceId === workspaceId &&
        index.projectId === projectId &&
        current.size === ids.length &&
        heads.size === ids.length &&
        !attention.nextTaskId,
      "INCOMPLETE_INDEX",
    );
    return ids.filter((id) => {
      const before = baseline.get(id);
      const now = current.get(id);
      requireSdk(now && before && heads.has(id), "INCOMPLETE_INDEX");
      return (
        now.revision !== before.revision ||
        heads.get(id) !== before.head ||
        Object.keys(before.comments).length !== Object.keys(now.comments).length ||
        Object.entries(before.comments).some(([key, v]) => now.comments[key] !== v)
      );
    });
  }

  async discussion(taskId: string) {
    const { workspaceId, projectId } = this.scope;
    const comments = new Map<string, Comment>();
    let after: string | undefined;
    const cursors = new Set<string>();
    for (;;) {
      const page = await this.commentsPage(taskId, after);
      requireSdk(
        page.taskId === taskId && page.projectId === projectId && Array.isArray(page.items),
        "COMMENT_SCOPE_CHANGED",
      );
      for (const item of page.items) {
        requireSdk(
          item.workspaceId === workspaceId &&
            item.projectId === projectId &&
            item.taskId === taskId &&
            Number.isSafeInteger(item.version) &&
            item.version > 0 &&
            !comments.has(item.id),
          "COMMENT_SCOPE_CHANGED",
        );
        comments.set(item.id, item);
      }
      if (page.nextCursor === null) break;
      requireSdk(
        typeof page.nextCursor === "string" && page.nextCursor && !cursors.has(page.nextCursor),
        "INVALID_CURSOR",
      );
      after = page.nextCursor;
      cursors.add(after);
    }
    return [...comments.values()].sort(
      (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
    );
  }

  private async history(taskId: string, previous?: Bookmark) {
    const { projectId } = this.scope;
    let head: string | undefined;
    let cursor: string | undefined;
    const entries = [];
    const since = BigInt(previous?.head ?? "0");
    for (;;) {
      const page = await this.historyPage(taskId, head, cursor, previous ? 100 : 1);
      requireSdk(
        /^\d+$/.test(page.head) && BigInt(page.head) >= since && (!head || head === page.head),
        "HISTORY_RESET",
      );
      head = page.head;
      for (const event of page.items) {
        checkHistoryEntry(event, taskId, projectId, head, cursor);
        if (previous && BigInt(event.sequence) > since)
          entries.push({
            changeId: event.changeId,
            sequence: event.sequence,
            at: event.observedAt,
            fields: event.changedFields,
            kinds: event.changeKinds,
            revision: event.afterRevision,
            completeness: event.completeness,
          });
      }
      if (!previous || page.nextCursor === null || BigInt(page.nextCursor) <= since) {
        return { head, coverage: page.completeness, entries: entries.toReversed() };
      }
      requireSdk(
        BigInt(page.nextCursor) <= BigInt(head) &&
          (!cursor || BigInt(page.nextCursor) < BigInt(cursor)),
        "INVALID_CURSOR",
      );
      cursor = page.nextCursor;
    }
  }

  private excerpt(item: Comment) {
    const ref = { id: item.id, version: item.version, at: item.updatedAt };
    if (item.deletedAt || item.content === null) return { ...ref, kind: "unavailable" as const };
    if (item.content.startsWith(handoffHeader)) return { ...ref, kind: "handoff" as const };
    const progress = this.parse.progress(item.content);
    if (progress) return { ...ref, kind: "progress" as const, ...progress };
    const display = this.parse.display(item.content);
    if (display)
      return { ...ref, kind: "display" as const, title: display.title, format: display.format };
    return {
      ...ref,
      kind: "comment" as const,
      text: item.content.slice(0, 180).toWellFormed(),
      clipped: item.content.length > 180,
    };
  }

  // A gap of two or more versions cannot be reconstructed from today's comment.
  // Return only metadata for intervening revisions. Never re-expose removed text.
  private async intervening(taskId: string, commentId: string, from: number, to: number) {
    const { projectId } = this.scope;
    const revisions = [];
    let version = from;
    while (version < to - 1) {
      const page = await this.commentHistory(taskId, commentId, version, to - 1 - version);
      requireSdk(
        page.taskId === taskId &&
          page.projectId === projectId &&
          page.commentId === commentId &&
          page.items.length,
        "COMMENT_HISTORY_GAP",
      );
      for (const item of page.items) {
        requireSdk(
          item.commentId === commentId && item.version === version + 1 && item.version < to,
          "COMMENT_HISTORY_GAP",
        );
        revisions.push({ version: item.version, action: item.action, at: item.occurredAt });
        version = item.version;
      }
    }
    return revisions;
  }

  private summarize({ id, revision, version, entity, checks }: TaskState, comments: Comment[]) {
    const open = checks.filter((item) => !item.checked);
    const highlights = comments.map((item) => this.excerpt(item));
    const summary = {
      id,
      revision,
      version,
      title: entity.title,
      status: entity.status,
      archived: entity.archived || undefined,
      priority: entity.priority,
      dependencies: entity.blocked_by?.length ? entity.blocked_by : undefined,
      done: checks.length - open.length,
      total: checks.length,
      pending: open.slice(0, 3).map((item) => item.text.slice(0, 120).toWellFormed()),
      pendingClipped: open.length > 3 || open.some((item) => item.text.length > 120) || undefined,
      progress: highlights.find((item) => item.kind === "progress"),
      display: highlights.find((item) => item.kind === "display"),
    };
    return { checks, summary, highlights };
  }

  async snapshot(id: string, mode: "read" | "save" | "delta" | "replay", previous?: Bookmark) {
    const file = await this.taskState(id);
    const history = mode === "read" ? undefined : await this.history(id, previous);
    const comments = await this.discussion(id);
    const { revision } = file;
    if (history) await this.checkRevision(id, revision);
    const { checks, summary, highlights } = this.summarize(file, comments);
    const versions = Object.fromEntries(comments.map((c) => [c.id, c.version]));
    const flags = Object.fromEntries(checks.map((item) => [item.id, item.checked]));
    const bookmark = {
      id,
      revision,
      head: history?.head ?? "0",
      comments: versions,
      checks: flags,
    };
    if (!previous || !history) return { bookmark, summary };
    const updates = [];
    for (const item of highlights.toReversed()) {
      const prior = previous.comments[item.id] ?? 0;
      if (item.version === prior) continue;
      requireSdk(item.version > prior, "COMMENT_HISTORY_GAP");
      const earlier =
        mode === "replay" && item.kind !== "unavailable" && item.version > prior + 1
          ? await this.intervening(id, item.id, prior, item.version)
          : undefined;
      updates.push({ ...item, earlier });
    }
    const missing = Object.keys(previous.comments).filter(
      (key) => !Object.hasOwn(versions, key),
    ).length;
    const revisionChanged = previous.revision !== revision;
    const changed = revisionChanged || !!history.entries.length || !!updates.length || missing > 0;
    return {
      bookmark,
      summary,
      delta: {
        id,
        changed,
        revisionChanged,
        coverage: history.coverage,
        events: history.entries,
        checklist: checks
          .filter((check) => previous.checks[check.id] !== check.checked)
          .map((check) => ({
            id: check.id,
            checked: check.checked,
            text: check.text.slice(0, 120).toWellFormed(),
          })),
        removedChecks: Object.keys(previous.checks).filter((key) => !Object.hasOwn(flags, key))
          .length,
        comments: updates,
        unavailable: missing,
      },
    };
  }
}

export class TaskReader extends TimelineReader {
  constructor(
    readonly client: PmClient,
    scope: Scope,
    parse: Parsers,
  ) {
    super(scope, parse);
  }
  async source(id: string) {
    taskIds([id]);
    const path =
      "/api/v1/workspaces/" + encodeURIComponent(this.scope.workspaceId) + "/core/files/" + id;
    const file = await this.client.transport.json<Source>({ method: "GET", path });
    requireSdk(
      file.id === id &&
        file.entity?.id === id &&
        file.entity.project === this.scope.projectId &&
        file.entity.entity === "work_item" &&
        typeof file.raw === "string" &&
        digest(file.raw) === file.revision &&
        Array.isArray(file.entity.checklist),
      "SOURCE_MISMATCH",
    );
    return { file, path };
  }

  async taskState(id: string) {
    const { file } = await this.source(id);
    return { id: file.id, revision: file.revision, entity: file.entity, checks: checklist(file) };
  }
  async checkRevision(id: string, revision: string) {
    const current = await this.client.request<{
      id: string;
      projectId: string;
      data: { sourceRevision: string };
    }>("getEntity", {
      path: { workspaceId: this.scope.workspaceId, id },
    });
    requireSdk(
      current.id === id &&
        current.projectId === this.scope.projectId &&
        current.data.sourceRevision === revision,
      "SNAPSHOT_CHANGED",
    );
  }

  async versions(ids: string[]): Promise<Versions> {
    const { workspaceId, projectId } = this.scope;
    const body = { projectId, taskIds: ids };
    const index = await this.client.transport.json<{
      workspaceId: string;
      projectId: string;
      items: Pick<Bookmark, "id" | "revision" | "comments">[];
    }>({
      method: "POST",
      path: "/api/v1/workspaces/" + encodeURIComponent(workspaceId) + "/core/task-versions",
      body,
    });
    const attention = await this.client.request<{
      items: { taskId: string; head: string }[];
      nextTaskId: string | null;
    }>("readTaskAttention", { path: { workspaceId }, body });

    return { index, attention };
  }
  async commentsPage(taskId: string, after?: string) {
    const { workspaceId, projectId } = this.scope;
    return this.client.request<{
      taskId: string;
      projectId: string;
      items: Comment[];
      nextCursor: string | null;
    }>("getTaskComments", {
      path: { workspaceId, taskId },
      query: { projectId, limit: 100, after },
    });
  }
  async historyPage(
    taskId: string,
    head: string | undefined,
    cursor: string | undefined,
    limit: number,
  ): Promise<HistoryPage> {
    const { workspaceId } = this.scope;
    const target = { kind: "core", entityId: taskId };
    return this.client.request("queryChangeHistory", {
      path: { workspaceId },
      body: { target, includeRelated: false, head, cursor, limit },
    });
  }
  async commentHistory(taskId: string, commentId: string, version: number, limit: number) {
    const { workspaceId, projectId } = this.scope;
    return this.client.request<{
      taskId: string;
      projectId: string;
      commentId: string;
      items: Array<{ commentId: string; version: number; action: string; occurredAt: string }>;
    }>("getTaskCommentHistory", {
      path: { workspaceId, taskId, commentId },
      query: { projectId, after: version || undefined, limit: Math.min(100, limit) },
    });
  }
}
function checkHistoryEntry(
  event: Entry,
  taskId: string,
  projectId: string,
  head: string,
  cursor: string | undefined,
) {
  requireSdk(
    event.target.kind === "core" &&
      event.target.entityId === taskId &&
      event.projectId === projectId &&
      BigInt(event.sequence) <= BigInt(head) &&
      (!cursor || BigInt(event.sequence) < BigInt(cursor)),
    "HISTORY_SCOPE_CHANGED",
  );
}
