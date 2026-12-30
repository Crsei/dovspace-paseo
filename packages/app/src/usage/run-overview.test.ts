import { it, expect } from "vitest";
import { runOverview, modelSummary, runTitle, type RunSample } from "./run-overview";

const now = 10_000_000;
function sample(id: string, fields: Partial<RunSample["agent"]> = {}): RunSample {
  return {
    serverId: "one",
    host: "A",
    workspace: "reports",
    agent: {
      id,
      provider: "codex",
      model: "sample",
      labels: {},
      status: "idle",
      title: "Filter",
      turn: { phase: "idle", cancellationRequestId: null },
      pendingPermissions: [],
      lastUserMessageAt: new Date(20000),
      lastActivityAt: new Date(50000),
      ...fields,
    },
  };
}
it("keeps decisions ahead of stalled work and never counts sleep or silent-only workers", () => {
  const work = sample("a", {
    turn: { phase: "open", turnId: "1", startedAt: new Date(30000), cancellationRequestId: null },
  });
  const ask = sample("q", { ...work.agent, id: "q", attentionReason: "permission" });
  const quiet = runOverview(
    [work, ask, work, { ...work, serverId: "two" }, sample("new", { status: "running" })],
    now,
    0,
    5,
  );
  expect(quiet.needsInput).toEqual([ask]);
  expect(quiet.quietRuns).toHaveLength(2);
  expect(quiet.activeRuns).toHaveLength(1);
  expect(runOverview([work], now, now - 100, 5).quietRuns).toEqual([]);
  expect(runOverview([work], now, 0, 0).activeRuns).toEqual([work]);
});
it("excludes private background jobs and expired sessions, keeps missing usage distinct from zero", () => {
  const bot = sample("x", {
    background: true,
    labels: { "dovspace-bots.bot": "dev" },
    title: "private input",
    attentionReason: "finished",
    lastUsage: { inputTokens: 3, outputTokens: 7 },
  });
  const groups = runOverview(
    [
      bot,
      sample("private", { background: true }),
      sample("older", { lastActivityAt: new Date(now - 86400001) }),
      sample("err", { status: "error" }),
    ],
    now,
    0,
    5,
  );
  expect(groups.recentRuns).toEqual([bot]);
  expect(runTitle(bot.agent)).not.toContain("private");
  expect(modelSummary(groups)).toMatchObject([
    { count: 2, known: 1, tokens: 10, finished: 1, failed: 1, median: 30 },
  ]);
});
