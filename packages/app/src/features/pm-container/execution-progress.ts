import type { AgentTimelineItem } from "@getpaseo/protocol/agent-types";
import type { Agent } from "@/stores/session-store";
import type { StreamItem, TodoEntry } from "@/types/stream";
import type { PmMembership } from "./session";

export type ExecutionAgent = Pick<
  Agent,
  | "id"
  | "provider"
  | "model"
  | "title"
  | "status"
  | "turn"
  | "labels"
  | "metadata"
  | "attentionReason"
  | "archivedAt"
  | "background"
  | "pendingPermissions"
  | "workspaceId"
  | "lastUserMessageAt"
  | "lastUsage"
>;
export function agentSource(agent: Pick<Agent, "labels">) {
  if (agent.labels["dovspace-bots.bot"]) return "bot";
  return agent.labels["paseo.schedule-id"] ? "schedule" : "paseo";
}
export function visibleExecution(agent: ExecutionAgent) {
  return !agent.archivedAt && (!agent.background || agentSource(agent) !== "paseo");
}

export function executionState(agent: ExecutionAgent, online: boolean) {
  if (!online) return "offline";
  if (agent.pendingPermissions.some((request) => request.kind === "question")) return "input";
  if (agent.pendingPermissions.length || agent.attentionReason === "permission") return "approval";
  if (agent.turn.phase === "open" || agent.status === "running") return "running";
  if (agent.status === "initializing") return "queued";
  if (agent.status === "error" || agent.attentionReason === "error") return "failed";
  return agent.status === "closed" ? "unknown" : "idle";
}

export interface ExecutionLink {
  workspaceId: string;
  projectId: string;
  taskId: string | null;
  revision?: string;
}

export function isTeamExecution(agent: Pick<Agent, "labels">) {
  return "dovspace.team-room" in agent.labels || "dovspace.team-dispatch" in agent.labels;
}

export function botLink(
  agent: Pick<Agent, "labels" | "metadata">,
  ledger?: ExecutionLink,
): ExecutionLink | null {
  const scope = agent.metadata?.["dovspace-bots.pm"];
  if (
    !agent.labels["dovspace-bots.bot"] ||
    !scope ||
    typeof scope !== "object" ||
    Array.isArray(scope) ||
    typeof scope.workspaceId !== "string"
  )
    return null;
  // A bot's default project or a shared checkout are not task bindings.
  const projectId = agent.labels["dovspace-bots.project"];
  if (!projectId || !Array.isArray(scope.projectIds) || !scope.projectIds.includes(projectId))
    return null;
  const taskId = agent.labels["dovspace-bots.task"] ?? null;
  const link = { workspaceId: scope.workspaceId, projectId, taskId };
  if (!isTeamExecution(agent)) return link;
  if (!scope.workspaceId || scope.projectIds.length !== 1) return null;
  return teamBinding(agent.labels, link, ledger);
}

function teamBinding(
  labels: Agent["labels"],
  link: ExecutionLink,
  ledger?: ExecutionLink,
): ExecutionLink | null {
  const { workspaceId, projectId, taskId } = link;

  // A team run has one project, and either one pinned task or no task binding.
  // Never let another ledger narrow an ambiguous run or replace a pinned revision.
  const revision = labels["dovspace-bots.task-revision"];
  if (
    !labels["dovspace.team-room"] ||
    !labels["dovspace.team-dispatch"] ||
    (taskId === null
      ? revision !== undefined
      : !taskId || !revision || !/^[a-f0-9]{64}$/.test(revision)) ||
    (ledger &&
      (ledger.workspaceId !== workspaceId ||
        ledger.projectId !== projectId ||
        ledger.taskId !== taskId ||
        ledger.revision !== revision))
  )
    return null;
  return { workspaceId, projectId, taskId, revision };
}
// A project grant never authorizes the unqualified workspace session directory.
export function* connectorTargets(memberships: readonly PmMembership[]) {
  for (const membership of memberships) {
    if (!membership.capabilities.includes("domain.read")) continue;
    const workspaceId = membership.id;
    if (membership.projectIds === null) {
      yield { workspaceId, projectId: null };
    } else {
      for (const projectId of membership.projectIds) yield { workspaceId, projectId };
    }
  }
}

export function readableMembership(link: ExecutionLink, memberships: readonly PmMembership[]) {
  return memberships.find(
    (m) =>
      m.id === link.workspaceId &&
      m.capabilities.includes("domain.read") &&
      (m.projectIds === null || m.projectIds.includes(link.projectId)),
  );
}

interface PlanStep {
  text: string;
  status: "pending" | "in_progress" | "completed";
}
export interface Progress {
  operation: string | null;
  plan: PlanStep[];
  files: string[];
}
interface TimelineRow {
  turnId?: string | null;
  item: AgentTimelineItem;
}
const empty: Progress = { operation: null, plan: [], files: [] };

function planItems(row: StreamItem | TimelineRow): readonly TodoEntry[] | undefined {
  if ("item" in row) return row.item.type === "todo" ? row.item.items : undefined;
  return row.kind === "todo_list" ? row.items : undefined;
}

function toolCall(row: StreamItem | TimelineRow) {
  if ("item" in row) return row.item.type === "tool_call" ? row.item : null;
  return row.kind === "tool_call" && row.payload.source === "agent" ? row.payload.data : null;
}

// A tool result, message body or shell command can contain credentials. Only expose
// display names and structured task entries; file paths stay inside the Agent panel.
export function currentProgress(
  turnId: string | null,
  rows: readonly (StreamItem | TimelineRow)[],
): Progress {
  if (!turnId) return empty;
  let plan: PlanStep[] | undefined;
  let operation: string | null = null;
  const files = new Set<string>();
  const seen = new Set<string>();
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i]!;
    if (row.turnId !== turnId) continue;
    const todos = !plan && planItems(row);
    if (todos) {
      plan = todos.map((step) => ({
        text: step.text,
        status: step.completed ? "completed" : (step.status ?? "pending"),
      }));
    }
    const call = toolCall(row);
    if (!call || seen.has(call.callId)) continue;
    seen.add(call.callId);
    if (call.status === "running") operation ??= call.name;
    if (
      call.status === "completed" &&
      (call.detail.type === "edit" || call.detail.type === "write")
    )
      files.add(call.detail.filePath);
  }
  return {
    plan: plan ?? [],
    operation: operation ?? plan?.find((step) => step.status === "in_progress")?.text ?? null,
    files: [...files],
  };
}
export function chatProgress(agent: ExecutionAgent, rows: readonly StreamItem[]) {
  if (agent.turn.phase === "open") return currentProgress(agent.turn.turnId, rows);
  // Do not carry a plan over to a prompt whose turn has not opened yet.
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i]!;
    if (
      row.kind === "user_message" ||
      (agent.lastUserMessageAt && row.timestamp < agent.lastUserMessageAt)
    )
      break;
    if (row.turnId) return currentProgress(row.turnId, rows);
  }
  return empty;
}

function contextOccupancy(usage: ExecutionAgent["lastUsage"], online: boolean) {
  const max = usage?.contextWindowMaxTokens;
  const used = usage?.contextWindowUsedTokens;
  if (!online || !max || max <= 0 || used === undefined || used < 0) return undefined;
  const percent = (used / max) * 100;
  return Number.isFinite(percent) ? Math.min(100, Math.round(percent)) : undefined;
}

// A delayed tail belongs to the exact connection and turn that requested it.
// Another host may legitimately use the same agent and turn identifiers.
export function sameExecution(
  requested: { hostId: string; agentId: string; turnId: string },
  current: { hostId: string; agentId: string; turnId: string } | undefined,
  connection: unknown,
  activeConnection: unknown,
) {
  return (
    !!connection &&
    connection === activeConnection &&
    current?.hostId === requested.hostId &&
    current.agentId === requested.agentId &&
    current.turnId === requested.turnId
  );
}

function executionIdentity(agent: ExecutionAgent, online: boolean) {
  return online
    ? { title: agent.title || agent.provider, role: agent.labels.role ?? null }
    : { title: agent.provider, role: null };
}

export function liveExecution(
  hostId: string,
  agent: ExecutionAgent,
  online: boolean,
  progress: Progress = empty,
) {
  const state = executionState(agent, online);
  const turn = agent.turn.phase === "open" ? agent.turn : null;
  const waiting = state === "input" || state === "approval";
  let operation = state === "running" ? progress.operation : null;
  if (waiting) operation = agent.pendingPermissions[0]?.name ?? null;
  const visible = online ? progress : empty;
  return {
    hostId,
    agentId: agent.id,
    ...executionIdentity(agent, online),
    provider: agent.provider,
    model: agent.model,
    contextPercent: contextOccupancy(agent.lastUsage, online),
    state,
    source: agentSource(agent),
    needsMe: waiting ? agent.pendingPermissions.length : 0,
    lastUserMessageAt: agent.lastUserMessageAt?.toISOString() ?? null,
    turnId: online ? (turn?.turnId ?? null) : null,
    startedAt: turn?.startedAt?.toISOString() ?? null,
    finishedAt: null,
    plan: visible.plan,
    files: visible.files,
    operation,
    taskId: null,
  };
}
