import { z } from "zod";
import { pmSessionRpc, pmWorkspacesRpc } from "./contracts.js";

export const actorResponse = z.object({ actor: pmSessionRpc.output.shape.actor.unwrap() });

const workspace = pmWorkspacesRpc.output.shape.items.element;
const pending = pmWorkspacesRpc.output.shape.pendingInitializations.element;

export const workspacePage = z.object({
  items: z
    .array(
      workspace.extend({
        icon: workspace.shape.icon.default(null),
        color: workspace.shape.color.default(null),
        capabilities: workspace.shape.capabilities.default([]),
        projectIds: workspace.shape.projectIds.default(null),
        cursor: workspace.shape.cursor.default(""),
      }),
    )
    .default([]),
  pendingInitializations: z
    .array(pending.extend({ key: pending.shape.key.default(null) }))
    .default([]),
});

const projectEntity = z
  .object({
    id: z.string(),
    data: z.object({
      title: z.string(),
      status: z.string().nullable().optional(),
      archived: z.boolean().optional(),
      archivedAt: z.string().nullable().optional(),
    }),
  })
  .transform(({ id, data }) => ({
    id,
    title: data.title,
    status: data.status ?? null,
    archived: data.archived === true || data.archivedAt != null,
  }));

export const projectPage = z.object({
  items: z.array(projectEntity).default([]),
  nextCursor: z.string().nullable().default(null),
});
