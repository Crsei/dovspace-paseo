import { randomUUID } from "node:crypto";
import { PmClient, PmHttpError, type PmCommandReceipt } from "../client.js";
import { requireSdk, SdkError, digest } from "./task.js";
import type { PrivateStore } from "./reports.js";

export interface TaskEntity {
  id: string;
  kind: string;
  projectId: string;
  version: number;
  data: {
    title: string;
    description: string;
    status: string;
    sourceRevision: string;
    contentRevision: number;
    acceptanceCriteria: { id: string; text: string }[];
    prerequisiteIds: string[];
  };
}
export interface CommandTarget {
  client: PmClient;
  store: PrivateStore;
  workspaceId: string;
  projectId?: string;
}
interface CreatedObject {
  id: string;
  version: number;
  projectId?: string;
  kind?: string;
  data?: { sourceRevision?: string; status?: string; contentRevision?: number };
}
interface CommandResult extends CreatedObject {
  upload?: CreatedObject;
  artifact?: CreatedObject;
  artifactVersion?: CreatedObject;
  evidence?: CreatedObject;
  submission?: CreatedObject;
}

export function requestKey(id: string) {
  requireSdk(
    typeof id === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id),
    "INVALID_REQUEST_ID",
  );
  return id.toLowerCase();
}

export function reference(item: CreatedObject) {
  requireSdk(
    typeof item.id === "string" && item.id.length > 0 && Number.isSafeInteger(item.version),
    "INVALID_RECEIPT",
  );
  return {
    id: item.id,
    version: item.version,
    revision: item.data?.sourceRevision,
    status: item.data?.status,
    contentRevision: item.data?.contentRevision,
  };
}
function committed(receipt: PmCommandReceipt, commandId: string, projectId?: string) {
  requireSdk(receipt.commandId === commandId, "RECEIPT_MISMATCH");
  if (receipt.status === "rejected")
    throw new SdkError((receipt.error as { code: string })?.code ?? "REJECTED", commandId);
  if (receipt.status !== "committed" || !receipt.result)
    throw new SdkError("COMMAND_UNRESOLVED", commandId);
  const result = receipt.result as CommandResult;
  const item =
    result.upload ?? result.artifactVersion ?? result.evidence ?? result.submission ?? result;
  if (projectId) requireSdk(item.projectId === projectId, "RECEIPT_SCOPE_CHANGED");
  else requireSdk(item.kind === "project", "RECEIPT_SCOPE_CHANGED");
  return { commandId, ...reference(item), artifactId: result.artifact?.id };
}

// Reserve the exact intent before dispatch. Reusing a key can only query the
// original receipt, even after a timeout or a change in the target revision.
export async function once<T>(
  store: PrivateStore,
  id: string,
  intent: unknown,
  prepare: () => Promise<() => Promise<T>>,
  recover: () => Promise<T>,
) {
  const key = "command-" + id;
  return store.exclusive(key, async () => {
    const hash = digest(JSON.stringify(intent));
    const prior = await store.read(key);
    if (prior !== undefined) requireSdk(prior === hash, "REQUEST_ID_CONFLICT");
    // A failed revision check has not sent anything. Do it before reserving the key.
    const send = prior ? recover : await prepare();
    if (!prior) await store.write(key, hash);
    try {
      return await send();
    } catch (error) {
      if (error instanceof SdkError) throw error;
      if (
        error instanceof PmHttpError &&
        !error.outcomeUnknown &&
        error.status !== null &&
        error.status < 500
      )
        throw new SdkError(error.code, id);
      // A lost HTTP response may follow a successful commit. Query at most
      // once with the original operation ID and never repeat a write.
      if (!prior) {
        try {
          return await recover();
        } catch (lookup) {
          if (lookup instanceof SdkError) throw lookup;
        }
      }
      throw new SdkError("COMMAND_UNRESOLVED", id);
    }
  });
}

export async function commandResult(scope: CommandTarget, requestId: string) {
  const key = requestKey(requestId);
  requireSdk(await scope.store.read("command-" + key), "NO_COMMAND");
  return committed(
    await scope.client.getCommandReceipt(scope.workspaceId, key),
    key,
    scope.projectId,
  );
}

export async function command(
  scope: CommandTarget,
  type: string,
  input: unknown,
  requestId: string | undefined,
  prepare: () => Promise<{
    payload: unknown;
    targetId?: string;
    expectedVersions?: Record<string, number>;
  }>,
) {
  const id = requestKey(requestId ?? randomUUID());
  const { client, workspaceId, projectId, store } = scope;
  return once(
    store,
    id,
    { type, workspaceId, projectId, input },
    async () => {
      const body = await prepare();
      return async () => {
        const receipt = await client.executeCommand(workspaceId, {
          ...body,
          commandType: type,
          commandId: id,
          projectId,
        });
        return committed(receipt, id, projectId);
      };
    },
    () => commandResult(scope, id),
  );
}

export async function listEntities(
  client: PmClient,
  workspaceId: string,
  kind: "project" | "work_item",
  projectId?: string,
) {
  const items = [];
  let after: string | undefined;
  const cursors = new Set<string>();
  do {
    const page: { items: TaskEntity[]; nextCursor: string | null } = await client.request(
      "listEntities",
      {
        path: { workspaceId },
        query: { kind, projectId, limit: 100, after },
      },
    );
    for (const row of page.items) {
      requireSdk(
        row.kind === kind && (!projectId || row.projectId === projectId),
        "SOURCE_MISMATCH",
      );
      items.push({
        id: row.id,
        version: row.version,
        title: row.data.title,
        status: row.data.status,
        revision: row.data.sourceRevision,
      });
    }
    after = page.nextCursor ?? undefined;
    if (after) {
      requireSdk(!cursors.has(after), "INVALID_CURSOR");
      cursors.add(after);
    }
  } while (after);
  return items;
}

interface WorkspaceCreation {
  status: string;
  key?: string;
  workspaceId?: string;
}
interface WorkspaceInfo {
  id: string;
  name: string;
  capabilities: string[];
  projectIds: string[] | null;
}

export class AccountSdk {
  constructor(
    private readonly client: PmClient,
    private readonly store: PrivateStore,
    private readonly actorId: string,
  ) {}
  async workspaces() {
    return (await this.client.request<{ items: WorkspaceInfo[] }>("listWorkspaces")).items.map(
      ({ id, name, capabilities, projectIds }) => ({ id, name, capabilities, projectIds }),
    );
  }
  async createWorkspace(name: string, requestId?: string) {
    const key = requestKey(requestId ?? randomUUID());
    const body = { name, expectedActorId: this.actorId, includeSample: false };
    const result = await once(
      this.store,
      key,
      body,
      async () => () =>
        this.client.request<WorkspaceCreation>("createWorkspace", {
          body,
          headers: { "Idempotency-Key": key },
        }),
      () => this.workspaceResult(key),
    );
    if (result.key !== key || !result.workspaceId || result.status !== "ready")
      throw new SdkError("WORKSPACE_UNRESOLVED", key);
    return result;
  }
  async workspaceResult(key: string) {
    return this.client.request<WorkspaceCreation>("getWorkspaceCreation", {
      path: { key: requestKey(key) },
    });
  }
  private async workspace(workspaceId: string) {
    requestKey(workspaceId);
    const row = (await this.workspaces()).find((item) => item.id === workspaceId);
    requireSdk(row, "SCOPE_DENIED");
    return row;
  }
  async projects(workspaceId: string) {
    await this.workspace(workspaceId);
    return listEntities(this.client, workspaceId, "project");
  }
  async createProject(
    workspaceId: string,
    name: string,
    goal = "",
    requestId?: string,
    localDirectory?:
      | { mode: "new"; parentPath: string; folderName: string }
      | { mode: "auto" | "existing"; path: string },
  ) {
    const grant = await this.workspace(workspaceId);
    requireSdk(
      grant.projectIds === null && grant.capabilities.includes("planning.edit"),
      "SCOPE_DENIED",
    );
    const payload = { name, goal, ownerId: this.actorId, completionCriteria: [], localDirectory };
    return command(
      { client: this.client, workspaceId, store: this.store },
      "CreateProject",
      payload,
      requestId,
      async () => ({ payload }),
    );
  }
  async projectResult(workspaceId: string, requestId: string) {
    await this.workspace(workspaceId);
    return commandResult({ client: this.client, workspaceId, store: this.store }, requestId);
  }
  async activateProject(
    workspaceId: string,
    projectId: string,
    version: number,
    requestId?: string,
  ) {
    const grant = await this.workspace(workspaceId);
    requireSdk(
      (grant.projectIds === null || grant.projectIds.includes(projectId)) &&
        grant.capabilities.includes("planning.lifecycle"),
      "SCOPE_DENIED",
    );
    requireSdk(
      /^PRJ-\d+$/.test(projectId) && Number.isSafeInteger(version) && version > 0,
      "INVALID_PROJECT",
    );
    return command(
      { client: this.client, workspaceId, store: this.store },
      "ActivateProject",
      { projectId, version },
      requestId,
      async () => ({
        targetId: projectId,
        expectedVersions: { [projectId]: version },
        payload: {},
      }),
    );
  }
}
