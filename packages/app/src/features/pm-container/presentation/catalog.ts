import { z } from "zod";
import { readableMembership } from "../execution-progress";
import { pmGet, readPmSession } from "../session";

export interface Target {
  workspaceId: string;
  projectId: string;
  taskId: string | null;
  display: string | null;
  revision: string | null;
  page: "story" | "workbench";
  query: string;
  taskScope?: readonly string[];
}
export function parseTarget(path: string): Target | null {
  const match =
    /^\/pm\/([a-f\d-]{36})\/projects\/([A-Za-z0-9_-]+)\/(workbench|story)\/?(?:\?([^#]*))?(?:#.*)?$/i.exec(
      path,
    );
  if (!match || !z.uuid().safeParse(match[1]).success) return null;
  const params = new URLSearchParams(match[4]);
  const story = match[3] === "story" || params.get("view") === "story";
  const display = params.get("display");
  return {
    workspaceId: match[1],
    projectId: match[2],
    page: story ? "story" : "workbench",
    taskId: params.get("task"),
    display,
    revision: display ? params.get("version") : null,
    query: !display && !story && !params.has("task") ? (params.get("q")?.trim() ?? "") : "",
  };
}
export function projectPath(target: Pick<Target, "workspaceId" | "projectId">) {
  return `/pm/${encodeURIComponent(target.workspaceId)}/projects/${encodeURIComponent(target.projectId)}`;
}
const projectShape = z.object({
  id: z.string(),
  kind: z.literal("project"),
  workspaceId: z.string(),
  data: z.object({ title: z.string(), archivedAt: z.string().nullish() }),
});
const itemShape = z.object({
  id: z.string(),
  kind: z.literal("work_item"),
  workspaceId: z.string(),
  projectId: z.string(),
  data: z.object({
    title: z.string(),
    description: z.string().nullish(),
    status: z.string(),
    archived: z.boolean().optional(),
    archivedAt: z.string().nullish(),
  }),
});
const evidenceShape = z.object({
  id: z.string(),
  workspaceId: z.string(),
  projectId: z.string(),
  kind: z.literal("evidence"),
  data: z.object({
    method: z.string(),
    result: z.string(),
    scope: z.string(),
    observedAt: z.string(),
    subjectRefs: z.array(z.string()),
    artifactVersionRefs: z.array(z.string()),
  }),
});
const commentShape = z.object({
  id: z.string(),
  workspaceId: z.string(),
  projectId: z.string(),
  taskId: z.string(),
  version: z.number(),
  deletedAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
  createdAt: z.string(),
  content: z.string(),
});
const changesShape = z.object({
  workspaceId: z.string(),
  projectId: z.string(),
  changes: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      state: z.string(),
      request: z.string(),
      before: z.string(),
      after: z.string(),
      reason: z.string(),
      createdAt: z.string(),
      version: z.number(),
    }),
  ),
});
const paging = z.object({ items: z.array(z.unknown()), nextCursor: z.string().nullable() });
const recap = z.object({
  entries: z.array(
    z.object({
      day: z.string(),
      request: z.string(),
      change: z.string(),
      source: z.string().optional(),
    }),
  ),
});
export type Receipt = z.infer<typeof evidenceShape>;
export interface Point {
  label: string;
  detail: string;
  time?: string;
}
export interface Scene {
  id: string;
  type: "display" | "task" | "change";
  taskId: string | null;
  title: string;
  description: string;
  date: string;
  version: number | null;
  status: string;
  points: Point[];
  entries: z.infer<typeof recap>["entries"];
  path: string;
  storyPath: string;
  evidence: Receipt[];
  matches: boolean;
}
export interface Catalog {
  actor: string;
  name: string;
  scenes: Scene[];
  tasks: Scene[];
  totalTasks: number;
  order: string[];
  first: string;
  missing: boolean;
  scoped: boolean;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
const pointShape = z.object({
  label: z.string(),
  detail: z.string().optional(),
  time: z.string().optional(),
});
const block = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("Table"),
    columns: z.array(z.string()),
    rows: z.array(z.object({ cells: z.array(z.string()) })),
  }),
  z.object({ kind: z.literal("Flowchart"), nodes: z.array(pointShape) }),
  z.object({ kind: z.literal("Timeline"), events: z.array(pointShape) }),
]);
const documentShape = z.object({
  blocks: z.array(z.unknown()).optional(),
  data: z.array(z.unknown()).optional(),
});
function highlights(body: string): Point[] {
  const fence = /^```dovspace-ui[ \t]*\r?\n([\s\S]*?)^```[ \t]*\r?$/m.exec(body);
  if (!fence) return [];
  const document = documentShape.safeParse(parseJson(fence[1]));
  if (!document.success) return [];
  const points: Point[] = [];
  for (const candidate of document.data.blocks ?? []) {
    const parsed = block.safeParse(candidate);
    if (!parsed.success) continue;
    const b = parsed.data;
    if (b.kind === "Table") {
      for (const row of b.rows)
        if (row.cells.length)
          points.push({
            label: row.cells[0],
            detail: row.cells
              .slice(1)
              .map((c, i) => `${b.columns[i + 1] ?? ""}：${c}`)
              .join(" · "),
          });
    } else {
      for (const p of b.kind === "Timeline" ? b.events : b.nodes)
        points.push({ ...p, detail: p.detail ?? "" });
    }
  }
  for (const data of document.data.data ?? []) {
    const list = z
      .object({ type: z.literal("alternatives"), items: z.array(pointShape) })
      .safeParse(data);
    if (list.success)
      for (const item of list.data.items) points.push({ ...item, detail: item.detail ?? "" });
  }
  return points;
}
function excerpt(text: string) {
  return (
    text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith("<") && !l.startsWith("```") && !l.startsWith("#"))
      ?.replaceAll("**", "")
      .slice(0, 360) ?? ""
  );
}
// A comment must be the entire publication. Never execute HTML, embedded scripts, or action bindings.
export function publication(content: string) {
  const lines = content.trim().split(/\r?\n/);
  const title = /^(`{3,})pm-display[ \t]+(markdown|blackboard|html)[ \t]+([^`]+)$/.exec(lines[0]);
  const last = lines.at(-1) ?? "";
  if (!title || !/^`+$/.test(last) || last.length < title[1].length) return null;
  const body = lines.slice(1, -1);
  if (body.some((line) => /^`+\s*$/.test(line) && line.trim().length >= title[1].length))
    return null;
  const meta = body[0]?.match(/^<!--pm-recap (.*)-->$/);
  const parsed = meta ? recap.safeParse(parseJson(meta[1])) : null;
  const entries = parsed?.success ? parsed.data.entries : [];
  const text = body.join("\n");
  return {
    title: title[3].trim(),
    entries,
    description: title[2] === "markdown" ? excerpt(text) : "在原工作台查看完整交互成果。",
    points: title[2] === "markdown" ? highlights(text) : [],
  };
}
async function pages<T>(url: string, shape: z.ZodType<T>, signal: AbortSignal): Promise<T[]> {
  const items: T[] = [];
  const cursors = new Set<string>();
  let after = "";
  do {
    const page = paging.parse(await pmGet(`${url}&limit=100${after}`, signal));
    for (const item of page.items) items.push(shape.parse(item));
    if (!page.nextCursor) break;
    if (cursors.has(page.nextCursor)) throw new Error("PM 分页游标重复");
    cursors.add(page.nextCursor);
    after = `&after=${encodeURIComponent(page.nextCursor)}`;
  } while (after);
  return items;
}
export async function projectDirectory(signal: AbortSignal) {
  const session = await readPmSession(signal);
  const projects: { label: string; path: string }[] = [];
  for (const m of session.workspaces) {
    if (!m.capabilities.includes("domain.read")) continue;
    const rows = await pages(
      `/workspaces/${encodeURIComponent(m.id)}/entities?kind=project`,
      projectShape,
      signal,
    );
    for (const row of rows) {
      if (
        row.workspaceId !== m.id ||
        row.data.archivedAt ||
        (m.projectIds && !m.projectIds.includes(row.id))
      )
        continue;
      projects.push({
        label: `${m.name} / ${row.id} · ${row.data.title}`,
        path: projectPath({ workspaceId: m.id, projectId: row.id }),
      });
    }
  }
  if ((await readPmSession(signal)).actorId !== session.actorId) throw new Error("账号已变更");
  return projects;
}
export async function readAccess(target: Target, signal: AbortSignal) {
  const session = await readPmSession(signal);
  const { workspaceId, projectId, taskId } = target;
  const membership = readableMembership({ workspaceId, projectId, taskId }, session.workspaces);
  if (!membership) throw new Error("当前账号没有这个项目的读取权限");
  return { actor: session.actorId, version: membership.version };
}
function matchesQuery(text: string, q: string) {
  return text.toLocaleLowerCase().includes(q.toLocaleLowerCase());
}
export async function readCatalog(
  target: Target,
  access: Awaited<ReturnType<typeof readAccess>>,
  signal: AbortSignal,
  preview: ((catalog: Catalog) => void) | null,
): Promise<Catalog> {
  const { workspaceId, projectId, query } = target;
  const project = projectPath(target);
  const prefix = `/workspaces/${workspaceId}`;
  const scope = `projectId=${encodeURIComponent(projectId)}`;
  const [header, items, evidence, products] = await Promise.all([
    pmGet(`${prefix}/entities/${encodeURIComponent(projectId)}`, signal).then((value) =>
      projectShape.parse(value),
    ),
    pages(`${prefix}/entities?kind=work_item&${scope}`, itemShape, signal),
    pages(`${prefix}/entities?kind=evidence&${scope}`, evidenceShape, signal),
    pmGet(`${prefix}/projects/${encodeURIComponent(projectId)}/product-changes`, signal).then(
      (value) => changesShape.parse(value),
    ),
  ]);
  const inScope = (item: { workspaceId: string; projectId: string }) =>
    item.workspaceId === workspaceId && item.projectId === projectId;
  if (
    header.workspaceId !== workspaceId ||
    header.id !== projectId ||
    !inScope(products) ||
    !items.every(inScope) ||
    !evidence.every(inScope)
  )
    throw new Error("项目来源不匹配");
  const receipts = new Map<string, Receipt[]>();
  for (const e of evidence) {
    for (const task of e.data.subjectRefs) {
      const rows = receipts.get(task) ?? [];
      rows.push(e);
      receipts.set(task, rows);
    }
  }
  // The embedded reader can only narrow what the authorized project read returned.
  const selection = target.taskScope && new Set(target.taskScope);
  const live = items.filter(
    (item) =>
      !item.data.archived && !item.data.archivedAt && (!selection || selection.has(item.id)),
  );
  const scenes: Scene[] = [];
  const tasks: Scene[] = [];
  // Comments are paged by task. Bound fan-out even for a project with hundreds of tasks.
  async function readTask(task: (typeof live)[number]) {
    const base = `${prefix}/tasks/${encodeURIComponent(task.id)}/comments?${scope}`;
    const comments = await pages(base, commentShape, signal);
    const shared = {
      taskId: task.id,
      status: task.data.status,
      evidence: receipts.get(task.id) ?? [],
    };
    const taskPath = `${project}/workbench?task=${encodeURIComponent(task.id)}`;
    const published: Scene[] = [];
    for (const comment of comments) {
      if (!inScope(comment) || comment.taskId !== task.id) throw new Error("交付来源不匹配");
      if (comment.deletedAt) continue;
      const display = publication(comment.content);
      if (!display) continue;
      const link = `display=${encodeURIComponent(comment.id)}&version=${comment.version}`;
      published.push({
        ...shared,
        ...display,
        type: "display",
        id: comment.id,
        version: comment.version,
        date: comment.updatedAt ?? comment.createdAt,
        path: `${taskPath}&${link}`,
        storyPath: `${project}/story?view=story&${link}`,
        matches: matchesQuery(`${task.id} ${task.data.title} ${comment.content}`, query),
      });
    }
    published.sort(recent);
    const first: Scene = published[0] ?? {
      ...shared,
      type: "task",
      id: task.id,
      title: task.data.title,
      description: excerpt(task.data.description ?? ""),
      entries: [],
      points: [],
      date: "",
      version: null,
      path: taskPath,
      storyPath: `${project}/story`,
      matches: matchesQuery(`${task.id} ${task.data.title}`, query),
    };
    tasks.push(first);
    scenes.push(...(published.length ? published : [first]));
  }
  for (const change of products.changes) {
    if (selection && live.length !== items.length) continue;
    const path = `${project}/story?view=story&change=${encodeURIComponent(change.id)}&version=${change.version}`;
    scenes.push({
      id: change.id,
      type: "change",
      taskId: null,
      title: change.title,
      version: change.version,
      description: change.request,
      status: change.state,
      points: [
        { label: "改动前", detail: change.before },
        { label: "改动后", detail: change.after },
        { label: "选择理由", detail: change.reason },
      ].filter((p) => p.detail),
      entries: [],
      date: change.createdAt,
      path,
      storyPath: path,
      evidence: [],
      matches: matchesQuery(`${change.title} ${change.request}`, query),
    });
  }
  async function publish(partial: boolean) {
    const current = await readAccess(target, signal);
    if (current.actor !== access.actor || current.version !== access.version)
      throw new Error("账号或项目权限已变更");
    signal.throwIfAborted();
    return arrangeCatalog(
      target,
      current.actor,
      header.data.title,
      partial ? scenes.slice() : scenes,
      partial ? tasks.slice() : tasks,
      live.length,
    );
  }
  await loadTaskGroups(
    live,
    target,
    readTask,
    preview
      ? async () => {
          const first = await publish(true);
          if (!first.missing) preview(first);
        }
      : null,
  );
  return publish(false);
}

async function loadTaskGroups<T extends { id: string }>(
  items: T[],
  target: Target,
  read: (item: T) => Promise<void>,
  preview: (() => Promise<void>) | null,
) {
  const width = 4;
  if (preview && items.length > width) {
    // A pinned task goes first. Otherwise start at the beginning for Storyboard
    // and the newest task numbers for Workbench. The final sort uses the actual dates.
    if (target.page === "workbench") items.reverse();
    const pinned = items.findIndex((item) => item.id === target.taskId);
    if (pinned > 0) [items[0], items[pinned]] = [items[pinned], items[0]];
    await Promise.all(items.slice(0, width).map(read));
    await preview();
    items = items.slice(width);
  }
  const pending = items.values();
  async function worker() {
    for (const item of pending) await read(item);
  }
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, worker));
}

function arrangeCatalog(
  target: Target,
  actor: string,
  name: string,
  scenes: Scene[],
  tasks: Scene[],
  totalTasks: number,
): Catalog {
  const { query } = target;
  scenes.sort(recent);
  tasks.sort(recent);
  const selected = scenes.find(
    (s) =>
      (!target.display || s.id === target.display) &&
      (!target.revision || String(s.version) === target.revision) &&
      (!target.taskId || s.taskId === target.taskId) &&
      s.matches,
  );
  const matches = scenes.filter((s) => s.matches);
  const scopeRows = matches.length ? matches : scenes;
  const story = scopeRows
    .filter((s) => s.type !== "task")
    .sort((a, b) => storyDate(a).localeCompare(storyDate(b)) || a.id.localeCompare(b.id));
  const order = (story.length ? story : scopeRows).map((s) => s.id);
  const missing = Boolean(!selected && (target.taskId || target.display || query));
  const first =
    target.page === "story" && !target.display && !target.taskId
      ? order[0]
      : (selected?.id ?? scopeRows[0]?.id);
  return {
    actor,
    name,
    scenes,
    tasks,
    totalTasks,
    order,
    first: first ?? "",
    missing,
    scoped: !!query && !!matches.length,
  };
}
function recent(a: Scene, b: Scene) {
  return b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
}
function storyDate(scene: Scene) {
  return scene.entries[0]?.day ?? scene.date;
}
