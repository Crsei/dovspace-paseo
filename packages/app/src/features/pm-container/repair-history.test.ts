import { expect, it } from "vitest";
import { repairRows, repairTarget } from "./repair-history";
import type { ExecutionAgent } from "./execution-progress";
const workspaceId = "97aaeed8-d226-4043-b4e4-02be576367f2",
  projectId = "PRJ-004",
  taskId = "TASK-060";
const url = "/pm/" + workspaceId + "/projects/" + projectId + "/workbench?task=" + taskId;
function job(id: string, repair = false): ExecutionAgent & { createdAt: Date } {
  return {
    id,
    title: "Do not expose",
    provider: "codex",
    model: null,
    status: "idle",
    pendingPermissions: [],
    lastUserMessageAt: null,
    createdAt: new Date(id === "a" ? 1 : 2),
    turn: { phase: "idle", cancellationRequestId: null },
    labels: {
      "dovspace-bots.bot": "dev",
      "dovspace.team-room": "room",
      "dovspace.team-dispatch": id,
      "dovspace-bots.project": projectId,
      "dovspace-bots.task": taskId,
      "dovspace-bots.task-revision": "a".repeat(64),
      "dovspace.work-id": "c".repeat(24),
      "dovspace.autonomy-role": "implement",
      "dovspace.work-repair": String(repair),
    },
    metadata: { "dovspace-bots.pm": { workspaceId, projectIds: [projectId] } },
  };
}
it("shows only sessions of the repaired card in chronological order without exposing room text", () => {
  const target = repairTarget(url)!;
  expect(repairTarget(url + "&task=TASK-035")).toBeNull();
  const wrong = job("x");
  wrong.labels["dovspace-bots.task-revision"] = "b".repeat(64);
  const sibling = job("s");
  sibling.labels["dovspace.work-id"] = "e".repeat(24);
  const items = repairRows(target, [job("b", true), wrong, job("a"), sibling]);
  expect(items.map((i) => i.id)).toEqual(["a", "b"]);
  expect(JSON.stringify(items)).not.toContain("Do not expose");
  expect(repairRows({ ...target, workspaceId: "other" }, [job("b", true)])).toEqual([]);
  expect(repairRows({ ...target, taskId: "TASK-061" }, [job("b", true)])).toEqual([]);
});
