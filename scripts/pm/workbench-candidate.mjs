// Read-only adapter. A candidate never posts a comment, submits a task or records evidence.
import { parseArgs } from "node:util";
import { readFile, stat } from "node:fs/promises";
import { ProjectManagementClient } from "../../../project-management-agent-v4/packages/contracts/src/client.ts";
import {
  compose,
  intent,
  material,
  recommend,
} from "../../../project-management-agent-v4/packages/pm-markdown/delivery-draft.ts";
import { parseTaskDisplay } from "../../../project-management-agent-v4/packages/pm-markdown/task-display.ts";
import { publicationCards } from "../../../project-management-agent-v4/apps/web/src/features/pm/service/publication-cards.ts";
import { collect } from "../../../project-management-agent-v4/apps/web/src/features/pm/experience/collect.ts";

async function readTask(client, workspaceId, projectId, taskId, revision) {
  if (!/^TASK-\d+$/.test(taskId) || !/^[a-f0-9]{64}$/.test(revision))
    throw new Error("Expected a task ID and the reviewed source revision.");
  const record = await client.getEntity(workspaceId, taskId);
  if (
    record.kind !== "work_item" ||
    record.id !== taskId ||
    record.projectId !== projectId ||
    record.workspaceId !== workspaceId ||
    record.data.archivedAt ||
    record.data.sourceRevision !== revision
  )
    throw new Error("Task or revision changed. Read it again.");
  return record;
}

async function confirm(client, { workspaceId, projectId, taskId, revision }, record, content) {
  const parsed = parseTaskDisplay(content);
  if (
    !parsed ||
    (parsed.body.includes("```dovspace-ui") && publicationCards(parsed.body).length !== 1)
  )
    throw new Error("Renderer rejected the draft.");
  const fresh = await client.getEntity(workspaceId, taskId);
  if (
    fresh.projectId !== projectId ||
    fresh.data.sourceRevision !== revision ||
    fresh.version !== record.version
  )
    throw new Error("Task changed during preview.");
}

export async function prepare({
  client,
  workspaceId,
  projectId,
  taskId,
  revision,
  input,
  kind,
  title,
  note,
}) {
  const record = await readTask(client, workspaceId, projectId, taskId, revision);
  const target = { workspaceId, projectId, taskId, revision };
  const read = async (type) => {
    const list = [];
    let after;
    do {
      const page = await client.listEntities(workspaceId, {
        kind: type,
        projectId,
        after,
        limit: 100,
        visibility: "visible",
      });
      list.push(...page.items);
      if (after && page.nextCursor === after) throw new Error("Invalid project cursor.");
      after = page.nextCursor;
    } while (after);
    return list;
  };
  const [evidence, versions] = await Promise.all([read("evidence"), read("artifact_version")]);
  const criteria = record.data.acceptanceCriteria?.map((c) => c.text) ?? [];
  const { sources, options, stale } = collect(
    {
      task: { id: taskId, revision, entity: { project: projectId } },
      evidence,
      versions,
      criteria,
    },
    target,
  );
  if (input && input.revision !== revision)
    throw new Error("Input revision does not match this task.");
  const recommended = recommend(
    [record.data.title, ...criteria].join(" "),
    options.map((item) => item.kind),
  );
  const selected = kind ?? input?.kind ?? recommended.kind;
  const available = options.filter((i) => i.kind === selected);
  const raw = input ?? (available.length === 1 ? available[0] : undefined);
  if (!raw)
    return {
      status: "needs-input",
      recommended,
      stale,
      choices: options.map((i) => i.kind),
      matches: available.length,
    };
  if (!Object.hasOwn(intent, selected) || raw.kind !== selected)
    throw new Error("Select an unambiguous supported template.");
  const draft = await compose(target, sources, raw, title ?? record.data.title, note ?? "");
  if (!draft.ok) throw new Error("Cannot create this draft: " + draft.error);
  await confirm(client, target, record, draft.content);
  return {
    status: "draft",
    target,
    kind: selected,
    sourceIds: draft.sourceIds,
    key: draft.key,
    material: raw,
    content: draft.content,
  };
}

export async function candidate(args, profile) {
  const { values } = parseArgs({
    args,
    options: Object.fromEntries(
      ["project", "task", "revision", "file", "kind", "title", "note"].map((k) => [
        k,
        { type: "string" },
      ]),
    ),
  });
  if (values.project && values.project !== profile.projectId) throw new Error("Project mismatch.");
  let input;
  if (values.file) {
    const info = await stat(values.file);
    if (!info.isFile() || info.size > 16000)
      throw new Error("Expected a small material JSON file.");
    const data = material.safeParse(JSON.parse(await readFile(values.file, "utf8")));
    if (!data.success) throw new Error("Invalid material. Review the fields and revision.");
    input = data.data;
  }
  const client = new ProjectManagementClient({
    baseUrl: profile.origin,
    auth: { type: "bearer", token: profile.token },
  });
  const result = await prepare({
    client,
    workspaceId: profile.workspaceId,
    projectId: profile.projectId,
    taskId: values.task,
    revision: values.revision,
    input,
    kind: values.kind,
    title: values.title,
    note: values.note,
  });
  console.log(JSON.stringify(result, null, 2));
}
