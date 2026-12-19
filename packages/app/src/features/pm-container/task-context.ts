import { z } from "zod";
import { pmPathForUrl } from "./links";
import type { PmMembership } from "./session";

// Read only the binding, never project names or run data from another identity.
const entityId = z
  .string()
  .max(80)
  .regex(/^[A-Z][A-Z0-9]*-\d+$/);
const link = z.object({
  task: z.object({ workspaceId: z.uuid(), projectId: entityId, taskId: entityId }),
  taskUrl: z.url(),
  title: z.string(),
});

export function resolveAgentLink(
  value: unknown,
  scopes: readonly PmMembership[],
  origin: string,
  gateway?: string,
) {
  const result = link.safeParse(value);
  if (!result.success) return null;
  const {
    task: { workspaceId, projectId, taskId },
    taskUrl,
    title,
  } = result.data;
  const scope = scopes.find((workspace) => workspace.id === workspaceId);
  if (
    !scope?.capabilities.includes("domain.read") ||
    (scope.projectIds && !scope.projectIds.includes(projectId))
  )
    return null;
  const path = pmPathForUrl(new URL(taskUrl), origin, gateway);
  const project = `/pm/${workspaceId}/projects/${projectId}`;
  const target = `${project}/entities/${taskId}`;
  if (path !== target && path !== `${target}#paseo-runs`) return null;
  return {
    workspace: scope.name,
    projectId,
    taskId,
    title,
    project: `${project}/overview`,
    result: `${project}/workbench?task=${taskId}`,
    library: `${project}/displays`,
    story: `${project}/story`,
    target,
  };
}
