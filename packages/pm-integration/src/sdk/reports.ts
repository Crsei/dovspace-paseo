import { randomUUID } from "node:crypto";
import { digest, reportFields, requireSdk, SdkError, type Report } from "./task.js";
import type { Scope } from "./timeline.js";

export interface PrivateStore {
  read(key: string): Promise<string | undefined>;
  write(key: string, data: string): Promise<void>;
  exclusive<T>(key: string, run: () => Promise<T>): Promise<T>;
}

interface Reference {
  id: string;
  version: number;
  operationId: string;
}
interface Operation {
  operationId: string;
  name: "pm_report_progress";
  target: { workspaceId: string; projectId: string };
  arguments: ReturnType<typeof reportFields> & {
    projectId: string;
    taskId: string;
    previous: Reference | null;
  };
}
interface State {
  confirmed?: Reference;
  last?: Operation;
  pending?: Operation;
}
interface Projection {
  operationId: string;
  status?: string;
  visibility: string;
  error?: { code: string } | null;
  result?: {
    kind: string;
    items?: { id: string; version: number; projectId: string; taskId: string; authorId: string }[];
    receipt?: { operationId: string; targetId: string; revision: string };
  };
}

export type ProgressTool = (mode: "call" | "result", request: Operation) => Promise<Projection>;

function matches(op: Operation, input: Report) {
  const fields = reportFields(input);
  return (
    fields.stage === op.arguments.stage &&
    fields.summary === op.arguments.summary &&
    fields.next === op.arguments.next
  );
}

function select(state: State, scope: Scope, taskId: string, input?: Report) {
  const { pending, last, confirmed } = state;
  if (!input) {
    const original = pending ?? last;
    requireSdk(original, "NO_REPORT");
    return { op: original, mode: "result" as const };
  }
  requireSdk(
    input.requestId === undefined || typeof input.requestId === "string",
    "INVALID_REQUEST_ID",
  );
  const requestId = input.requestId?.toLowerCase();
  requireSdk(
    requestId === undefined ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId),
    "INVALID_REQUEST_ID",
  );
  if (pending) {
    if (!matches(pending, input) || (requestId && requestId !== pending.operationId))
      throw new SdkError("REPORT_UNRESOLVED", pending.operationId);
    return { op: pending, mode: "result" as const };
  }
  if (last && (requestId === last.operationId || (!requestId && matches(last, input)))) {
    requireSdk(matches(last, input), "REQUEST_ID_CONFLICT");
    return { op: last, mode: "result" as const };
  }
  const { workspaceId, projectId } = scope;
  const op: Operation = {
    operationId: requestId ?? randomUUID(),
    name: "pm_report_progress",
    target: { workspaceId, projectId },
    arguments: { projectId, taskId, ...reportFields(input), previous: confirmed ?? null },
  };
  return { op, mode: "call" as const };
}

export async function publishProgress(
  store: PrivateStore,
  scope: Scope,
  tool: ProgressTool,
  taskId: string,
  input?: Report,
) {
  const key = "report-" + taskId;
  return store.exclusive(key, async () => {
    const state: State = JSON.parse((await store.read(key)) ?? "{}");
    const { op, mode } = select(state, scope, taskId, input);
    const { operationId } = op;
    requireSdk(
      op.target.workspaceId === scope.workspaceId &&
        op.target.projectId === scope.projectId &&
        op.arguments.projectId === scope.projectId &&
        op.arguments.taskId === taskId &&
        op.name === "pm_report_progress",
      "REPORT_SCOPE_CHANGED",
    );
    if (mode === "call") {
      const used = "request-" + digest(operationId);
      requireSdk(!(await store.read(used)), "REQUEST_ID_CONFLICT");
      await store.write(used, taskId);
      // An interrupted write may have committed. Never replace it with a fresh operation.
      await store.write(key, JSON.stringify({ ...state, pending: op }));
    }
    let result: Projection;
    try {
      result = await tool(mode, op);
    } catch {
      throw new SdkError("REPORT_UNRESOLVED", operationId);
    }
    if (result.visibility !== "visible" || result.operationId !== operationId)
      throw new SdkError("REPORT_UNRESOLVED", operationId);
    if (result.status === "failed") {
      if (mode === "call" || state.pending)
        await store.write(key, JSON.stringify({ ...state, pending: undefined }));
      throw new SdkError(result.error?.code ?? "REPORT_FAILED", operationId);
    }
    const confirmed = verifyReceipt(op, result, scope);
    await store.write(key, JSON.stringify({ confirmed, last: op }));
    return { taskId, ...confirmed, recovered: mode === "result" };
  });
}

function verifyReceipt(op: Operation, result: Projection, scope: Scope): Reference {
  const {
    operationId,
    arguments: { taskId },
  } = op;
  const receipt = result.result?.receipt;
  const item = result.result?.items?.[0];
  const previous = op.arguments.previous;
  if (
    result.status !== "succeeded" ||
    result.error ||
    result.result?.kind !== "comment" ||
    receipt?.operationId !== operationId ||
    !item ||
    item.projectId !== scope.projectId ||
    item.authorId !== scope.actorId ||
    item.taskId !== taskId ||
    item.id !== receipt.targetId ||
    String(item.version) !== receipt.revision ||
    (previous
      ? item.id !== previous.id || item.version !== previous.version + 1
      : item.version !== 1)
  ) {
    throw new SdkError("REPORT_UNRESOLVED", operationId);
  }
  return { id: item.id, version: item.version, operationId };
}
