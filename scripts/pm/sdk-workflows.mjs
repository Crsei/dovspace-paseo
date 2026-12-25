// The two public transports share the same planner. Step keys and the stored
// plan layout match dovspace.workflows, including previously saved runs.
import { createHash } from "node:crypto";
import { requestKey } from "../../packages/pm-integration/src/sdk/commands.ts";
import { requireSdk, taskIds } from "../../packages/pm-integration/src/sdk/task.ts";

export const workflows = {
  seed: ["tasks", "apply", "requestId"],
  deliver: [
    "id",
    "revision",
    "title",
    "content",
    "method",
    "scope",
    "result",
    "observedAt",
    "apply",
    "requestId",
  ],
};

// RFC 9562 UUIDv5 using the run UUID as the namespace, as in Python uuid.uuid5.
function stepKey(run, name) {
  const bytes = createHash("sha1")
    .update(Buffer.from(run.replaceAll("-", ""), "hex"))
    .update(name)
    .digest();
  bytes[6] = (bytes[6] & 15) | 0x50;
  bytes[8] = (bytes[8] & 63) | 0x80;
  const hex = bytes.toString("hex", 0, 16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

const present = (text) => typeof text === "string" && !!text.trim();
function checkRow(row, known) {
  requireSdk(
    row &&
      typeof row === "object" &&
      Object.keys(row).every((key) =>
        ["key", "title", "description", "criteria", "depends_on"].includes(key),
      ),
    "INVALID_TASK_SPEC",
  );
  const { key, title, description = "", criteria = [], depends_on: deps = [] } = row;
  requireSdk(
    present(key) && !known.has(key) && present(title) && typeof description === "string",
    "INVALID_TASK_SPEC",
  );
  requireSdk(
    Array.isArray(criteria) &&
      criteria.length <= 100 &&
      criteria.every(
        (text) => present(text) && !/[\r\n]/.test(text) && !text.includes("<!--pm-check:"),
      ),
    "INVALID_CRITERIA",
  );
  requireSdk(
    Array.isArray(deps) &&
      new Set(deps).size === deps.length &&
      deps.every((dep) => known.has(dep)),
    "INVALID_DEPENDENCY",
  );
}
async function seed({ tasks, apply }, run, send) {
  requireSdk(Array.isArray(tasks) && tasks.length && tasks.length <= 100, "INVALID_TASK_SPEC");
  const rows = new Map(),
    steps = [];
  for (const row of tasks) {
    checkRow(row, rows);
    const { key } = row;
    rows.set(key, row);
    steps.push({
      action: "createTask",
      key,
      requestId: stepKey(run, JSON.stringify(["create", key])),
    });
    for (const prerequisite of row.depends_on ?? []) {
      steps.push({
        action: "dependency",
        key,
        prerequisite,
        requestId: stepKey(run, JSON.stringify(["depends", key, prerequisite])),
      });
    }
  }
  if (!apply) return steps;
  await send("reserveWorkflow", { requestId: run, kind: "seed", plan: tasks });
  const receipts = new Map();
  for (const { action, key, requestId, prerequisite } of steps) {
    const { title, description = "", criteria = [] } = rows.get(key);
    const current = receipts.get(key);
    const params =
      action === "createTask"
        ? { title, description, criteria, requestId }
        : {
            id: current.id,
            revision: current.revision,
            prerequisiteId: receipts.get(prerequisite).id,
            remove: false,
            requestId,
          };
    receipts.set(key, await send(action, params));
  }
  return Object.fromEntries(receipts);
}
async function deliver(p, run, send) {
  const { id, revision, title, content, method, scope, result, observedAt, apply } = p;
  taskIds([id]);
  const plan = [id, revision, title, content, method, scope, result, observedAt];
  requireSdk(
    plan.every(present) && ["pass", "fail", "inconclusive"].includes(result),
    "INVALID_DELIVERY",
  );
  const steps = Object.fromEntries(
    ["stage", "register", "evidence", "submit"].map((key) => [key, stepKey(run, key)]),
  );
  if (!apply) return steps;
  const checklist = await send("checklist", { id });
  requireSdk(checklist.revision === revision, "REVISION_CONFLICT");
  requireSdk(
    checklist.items.length && checklist.items.every((row) => present(row.text)),
    "ACCEPTANCE_CRITERIA_REQUIRED",
  );
  await send("reserveWorkflow", { requestId: run, kind: "deliver", plan });
  const upload = await send("stage", {
    contentBase64: Buffer.from(content).toString("base64"),
    fileName: "delivery.txt",
    mediaType: "text/plain",
    requestId: steps.stage,
  });
  const artifact = await send("register", {
    uploadId: upload.id,
    uploadVersion: upload.version,
    title,
    kind: "document",
    requestId: steps.register,
  });
  const artifactVersionIds = [artifact.id];
  const evidence = await send("evidence", {
    id,
    scope,
    method,
    result,
    observedAt,
    artifactVersionIds,
    requestId: steps.evidence,
  });
  const submission = await send("submit", {
    id,
    revision,
    artifactVersionIds,
    evidenceIds: [evidence.id],
    requestId: steps.submit,
  });
  return { artifact, evidence, submission };
}

export function runWorkflow(action, p, send) {
  const run = requestKey(p.requestId);
  requireSdk(p.apply === undefined || typeof p.apply === "boolean", "INVALID_PREVIEW");
  return action === "seed" ? seed(p, run, send) : deliver(p, run, send);
}
