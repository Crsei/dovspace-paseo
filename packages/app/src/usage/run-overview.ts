import type { Agent } from "@/stores/session-store";
import {
  agentSource,
  executionState,
  visibleExecution,
  type ExecutionAgent,
} from "@/features/pm-container/execution-progress";

type Entry = ExecutionAgent & Pick<Agent, "lastActivityAt" | "backgroundWork">;
export const lanes = ["needsInput", "quietRuns", "activeRuns", "recentRuns"] as const;
export type Lane = (typeof lanes)[number];
export interface RunSample {
  agent: Entry;
  serverId: string;
  host: string;
  workspace: string;
  tool?: string;
}

function isQuiet(a: Entry, last: number, now: number, awake: number, quietMinutes: number) {
  // Only an open turn with activity after its start can be called quiet.
  const began = a.turn.phase === "open" ? a.turn.startedAt?.getTime() : undefined;
  return (
    quietMinutes > 0 &&
    began !== undefined &&
    last > began &&
    now - Math.max(last, awake) >= quietMinutes * 60000
  );
}
export function runOverview(
  samples: RunSample[],
  now: number,
  awake: number,
  quietMinutes: number,
) {
  const groups: Record<Lane, RunSample[]> = {
    needsInput: [],
    quietRuns: [],
    activeRuns: [],
    recentRuns: [],
  };
  const seen = new Set<string>();
  for (const sample of samples) {
    const a = sample.agent;
    const key = JSON.stringify([sample.serverId, a.id]);
    if (!visibleExecution(a) || seen.has(key)) continue;
    seen.add(key);
    const state = executionState(a, true);
    const last = a.lastActivityAt.getTime();
    if (state === "input" || state === "approval" || state === "failed")
      groups.needsInput.push(sample);
    else if (
      state === "running" ||
      state === "queued" ||
      (a.backgroundWork?.runningCount ?? a.backgroundWork?.count ?? 0) > 0
    ) {
      const quiet = isQuiet(a, last, now, awake, quietMinutes);
      groups[quiet ? "quietRuns" : "activeRuns"].push(sample);
    } else if (now - last <= 86400000 && now >= last && a.lastUserMessageAt)
      groups.recentRuns.push(sample);
  }
  for (const lane of lanes)
    groups[lane].sort(
      (a, b) =>
        (lane === "quietRuns" ? 1 : -1) *
        (a.agent.lastActivityAt.getTime() - b.agent.lastActivityAt.getTime()),
    );
  return groups;
}

// One latest provider snapshot per visible session. Missing counters and
// unavailable outcome flags are never imputed from another run or message.
export function modelSummary(groups: ReturnType<typeof runOverview>) {
  interface Group {
    provider: string;
    model: string | null;
    count: number;
    known: number;
    tokens: number;
    finished: number;
    failed: number;
    spans: number[];
  }
  const byModel = new Map<string, Group>();
  for (const lane of lanes)
    for (const { agent: a } of groups[lane]) {
      const key = JSON.stringify([a.provider, a.model]);
      const g: Group = byModel.get(key) ?? {
        provider: a.provider,
        model: a.model,
        count: 0,
        known: 0,
        tokens: 0,
        finished: 0,
        failed: 0,
        spans: [],
      };
      g.count++;
      const { inputTokens, outputTokens } = a.lastUsage ?? {};
      if (
        inputTokens != null &&
        outputTokens != null &&
        [inputTokens, outputTokens].every((v) => Number.isSafeInteger(v) && v >= 0)
      ) {
        g.known++;
        g.tokens += inputTokens + outputTokens;
      }
      const failed = executionState(a, true) === "failed";
      const ended = lane === "recentRuns" && a.attentionReason === "finished";
      if (failed) g.failed++;
      else if (ended) g.finished++;
      if ((failed || ended) && a.lastUserMessageAt) {
        const elapsed = a.lastActivityAt.getTime() - a.lastUserMessageAt.getTime();
        if (Number.isFinite(elapsed) && elapsed >= 0) g.spans.push(elapsed);
      }
      byModel.set(key, g);
    }
  return [...byModel.values()]
    .map((g) => {
      const times = g.spans.sort((a, b) => a - b);
      const median = times.length
        ? Math.round(
            (times[Math.floor((times.length - 1) / 2)]! + times[Math.floor(times.length / 2)]!) /
              2000,
          )
        : null;
      return Object.assign(g, { median });
    })
    .sort((a, b) => b.count - a.count);
}

export function runTitle(a: Entry) {
  // Team titles may contain dispatch instructions; use the role only.
  return agentSource(a) === "paseo" ? a.title || a.provider : a.labels.role || a.provider;
}
