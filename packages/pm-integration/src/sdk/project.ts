import { randomUUID } from "node:crypto";
import {
  command,
  commandResult,
  listEntities,
  requestKey,
  type CommandTarget,
  type TaskEntity,
} from "./commands.js";
import { digest, requireSdk, taskIds } from "./task.js";
import type { SdkOptions } from "../agent-sdk.js";

interface Creation {
  title: string;
  description?: string;
  criteria?: string[];
  priority?: "low" | "normal" | "high" | "urgent";
  assigneeId?: string;
  dueDate?: string;
  requestId?: string;
}
interface Mutation {
  id: string;
  revision: string;
  requestId?: string;
}
interface Note {
  id: string;
  content: string;
  requestId?: string;
}
interface Delivery extends Mutation {
  artifactVersionIds: string[];
  evidenceIds?: string[];
}

export async function reserveWorkflow(
  store: SdkOptions["store"],
  input: { requestId: string; kind: string; plan: unknown[] },
) {
  const key = "workflow-" + requestKey(input.requestId);

  const hash = digest(JSON.stringify([input.kind, input.plan]));
  return store.exclusive(key, async () => {
    const prior = await store.read(key);
    requireSdk(!prior || prior === hash, "WORKFLOW_CHANGED");
    if (!prior) await store.write(key, hash);
    return { requestId: input.requestId };
  });
}

export function displayContent(
  input: { title: string; content: string },
  parse: SdkOptions["parsers"]["display"],
) {
  requireSdk(
    typeof input.title === "string" &&
      !!input.title.trim() &&
      !/[`\r\n]/.test(input.title) &&
      typeof input.content === "string" &&
      !!input.content.trim(),
    "INVALID_DISPLAY",
  );
  const fence = "`".repeat(
    Math.max(3, ...[...input.content.matchAll(/^ {0,3}(`+)/gm)].map((m) => m[1].length + 1)),
  );
  const content = [fence + "pm-display markdown " + input.title, input.content, fence].join("\n");
  requireSdk(parse(content), "INVALID_DISPLAY");
  return content;
}

export class ProjectSdk {
  private readonly target: CommandTarget;
  constructor(private readonly options: SdkOptions) {
    const { client, scope, store } = options;
    this.target = { client, store, workspaceId: scope.workspaceId, projectId: scope.projectId };
  }

  async list() {
    const { client, scope } = this.options;
    return listEntities(client, scope.workspaceId, "work_item", scope.projectId);
  }
  reserveWorkflow(input: Parameters<typeof reserveWorkflow>[1]) {
    return reserveWorkflow(this.options.store, input);
  }
  async entity(id: string, revision?: string) {
    taskIds([id]);
    const { client, scope } = this.options;
    const row = await client.request<TaskEntity>("getEntity", {
      path: { workspaceId: scope.workspaceId, id },
    });
    requireSdk(
      row.kind === "work_item" && row.projectId === scope.projectId && row.id === id,
      "SOURCE_MISMATCH",
    );
    if (revision !== undefined)
      requireSdk(row.data.sourceRevision === revision, "REVISION_CONFLICT");
    return row;
  }

  createTask(input: Creation) {
    const { title, description = "", criteria = [], priority, assigneeId, dueDate } = input;
    requireSdk(
      Array.isArray(criteria) &&
        criteria.every(
          (t) =>
            typeof t === "string" &&
            !!t.trim() &&
            !/[\r\n]/.test(t) &&
            !t.includes("<!--pm-check:"),
        ),
      "INVALID_CRITERIA",
    );
    return command(this.target, "CreateWorkItem", input, input.requestId, async () => ({
      payload: {
        title,
        description,
        priority,
        assigneeId,
        dueDate,
        acceptanceCriteria: criteria.map((text) => {
          const id = randomUUID();
          return {
            id,
            text: text.trim() + "<!--pm-check:check-" + digest(id).slice(0, 20) + "-->",
          };
        }),
      },
    }));
  }

  private mutate<T extends Mutation>(
    type: string,
    input: T,
    payload: (row: TaskEntity) => unknown,
  ) {
    requireSdk(
      typeof input.revision === "string" && /^[a-f0-9]{64}$/.test(input.revision),
      "REVIEW_REVISION_REQUIRED",
    );
    return command(this.target, type, input, input.requestId, async () => {
      const row = await this.entity(input.id, input.revision);
      return {
        targetId: row.id,
        expectedVersions: { [row.id]: row.version },
        payload: await payload(row),
      };
    });
  }

  update(input: Mutation & { title?: string; description?: string }) {
    requireSdk(input.title !== undefined || input.description !== undefined, "EMPTY_UPDATE");
    return this.mutate("UpdateWorkItemContent", input, ({ data }) => ({
      title: input.title ?? data.title,
      description: input.description ?? data.description,
      acceptanceCriteria: data.acceptanceCriteria,
    }));
  }
  assign(input: Mutation & { assigneeId: string | null }) {
    requireSdk(
      input.assigneeId === null || typeof input.assigneeId === "string",
      "INVALID_ASSIGNEE",
    );
    return this.mutate("UpdateWorkItemMetadata", input, () => ({ assigneeId: input.assigneeId }));
  }
  dependency(input: Mutation & { prerequisiteId: string; remove?: boolean }) {
    requireSdk(
      input.remove === undefined || typeof input.remove === "boolean",
      "INVALID_DEPENDENCY",
    );
    return this.mutate(input.remove ? "RemoveDependency" : "AddDependency", input, async () => {
      await this.entity(input.prerequisiteId);
      return { prerequisiteId: input.prerequisiteId };
    });
  }
  start(input: Mutation) {
    return this.mutate("StartWorkItem", input, () => ({}));
  }
  complete(input: Mutation) {
    return this.mutate("CompleteWorkItem", input, () => ({}));
  }
  note(input: Note) {
    return command(this.target, "CreateTaskComment", input, input.requestId, async () => {
      const row = await this.entity(input.id);
      return { targetId: row.id, payload: { content: input.content } };
    });
  }
  publish(input: Note & { title: string }) {
    const content = displayContent(input, this.options.parsers.display);
    return this.note({ id: input.id, content, requestId: input.requestId });
  }
  stage(input: { contentBase64: string; fileName: string; mediaType: string; requestId?: string }) {
    const { contentBase64, fileName, mediaType } = input;
    return command(this.target, "StageUpload", input, input.requestId, async () => ({
      payload: { contentBase64, fileName, mediaType },
    }));
  }
  register(input: {
    title: string;
    uploadId: string;
    uploadVersion: number;
    kind?: string;
    requestId?: string;
  }) {
    const { title, uploadId, uploadVersion, kind = "document" } = input;
    return command(this.target, "RegisterArtifact", input, input.requestId, async () => ({
      expectedVersions: { [requestKey(uploadId)]: uploadVersion },
      payload: { title, kind, uploadId },
    }));
  }
  evidence(input: {
    id: string;
    scope: string;
    method: string;
    result: "pass" | "fail" | "inconclusive";
    observedAt: string;
    artifactVersionIds: string[];
    requestId?: string;
  }) {
    const { scope, method, result, observedAt, artifactVersionIds } = input;
    return command(this.target, "RecordEvidence", input, input.requestId, async () => {
      await this.entity(input.id);
      return {
        payload: {
          subjectRefs: [input.id],
          scope,
          method,
          result,
          observedAt,
          artifactVersionRefs: artifactVersionIds,
        },
      };
    });
  }
  submit(input: Delivery) {
    return this.mutate("SubmitWorkItemResult", input, (row) => ({
      contentRevision: row.data.contentRevision,
      artifactVersionIds: input.artifactVersionIds,
      evidenceIds: input.evidenceIds ?? [],
    }));
  }
  async knowledge(input: { query?: string; entryId?: string }) {
    const { client, scope } = this.options;
    // Agent visibility includes restrictions on aliases of the same source.
    // The interactive project-knowledge endpoint is intended for human editors.
    const { workspaceId, projectId } = scope;
    const operationId = randomUUID();
    const name = input.entryId ? "pm_knowledge_get" : "pm_knowledge_list";
    const record = await client.request<{
      operationId: string;
      name: string;
      visibility?: string;
      status: string;
      result?: {
        knowledgeBase?: {
          entries: {
            id: string;
            version: number;
            title: string;
            currentRevision?: string;
            body?: string;
          }[];
        };
      };
    }>("callPmAgentTool", {
      path: { workspaceId },
      body: {
        executionRoot: "external",
        operationId,
        name,
        target: { workspaceId, projectId },
        arguments: input.entryId
          ? { projectId, id: input.entryId }
          : { projectId, query: input.query },
      },
    });
    const response = record.result?.knowledgeBase;
    requireSdk(
      record.operationId === operationId &&
        record.name === name &&
        record.status === "succeeded" &&
        (!record.visibility || record.visibility === "visible") &&
        response,
      "KNOWLEDGE_NOT_FOUND",
    );
    if (input.entryId) {
      const entry = response.entries.find((item) => item.id === input.entryId);
      requireSdk(entry, "KNOWLEDGE_NOT_FOUND");
      return entry;
    }
    return response.entries.map(({ id, title, version, currentRevision }) => ({
      id,
      title,
      version,
      currentRevision,
    }));
  }
  result(id: string) {
    return commandResult(this.target, id);
  }
}
