import { botLink, visibleExecution, type ExecutionAgent } from "./execution-progress";
import { isPmPagePath } from "./links";

export function repairTarget(path: string) {
  if (!isPmPagePath(path)) return null;
  const url = new URL(path, "https://local.invalid");
  const match = /^\/pm\/([\w-]+)\/projects\/([A-Z][A-Z0-9]*-\d+)\/workbench\/?$/.exec(url.pathname);
  const ids = url.searchParams.getAll("task");
  if (!match || ids.length !== 1 || !/^[A-Z][A-Z0-9]*-\d+$/.test(ids[0]!)) return null;
  return { workspaceId: match[1]!, projectId: match[2]!, taskId: ids[0]! };
}

// A task can own several independent work cards and several revisions.
// A title, directory or display name cannot bind a conversation to a card.
export function repairRows(
  target: NonNullable<ReturnType<typeof repairTarget>>,
  agents: Iterable<ExecutionAgent & { createdAt: Date }>,
) {
  const rows = [];
  for (const agent of agents) {
    if (!visibleExecution(agent)) continue;
    const label = agent.labels;
    const key = label["dovspace.work-id"];
    const role = label["dovspace.autonomy-role"];
    if (
      !key ||
      !/^[a-f0-9]{24}$/.test(key) ||
      label["dovspace.team-dispatch"] !== agent.id ||
      (role !== "verify" && role !== "implement")
    )
      continue;
    const binding = botLink(agent);
    if (
      !binding?.revision ||
      binding.projectId !== target.projectId ||
      binding.workspaceId !== target.workspaceId ||
      binding.taskId !== target.taskId
    )
      continue;
    const group = JSON.stringify([key, binding.revision]);
    rows.push({
      group,
      card: key,
      revision: binding.revision,
      role,
      repair: role === "implement" && label["dovspace.work-repair"] === "true",
      id: agent.id,
      at: agent.createdAt.getTime(),
    });
  }
  const repaired = new Set(rows.filter((r) => r.repair).map((r) => r.group));
  return rows
    .filter((r) => repaired.has(r.group))
    .sort((a, b) => a.group.localeCompare(b.group) || a.at - b.at);
}
