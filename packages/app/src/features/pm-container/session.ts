import { z } from "zod";

const identity = z.object({ actor: z.object({ id: z.string().min(1) }) });
const membership = z.object({
  id: z.uuid(),
  name: z.string(),
  version: z.number(),
  projectIds: z.array(z.string()).nullable(),
  capabilities: z.array(z.string()),
});
const memberships = z.object({ items: z.array(membership) });
export type PmMembership = z.infer<typeof membership>;

export class PmReadError extends Error {
  constructor(readonly status: number) {
    super(`PM HTTP ${status}`);
  }
}

/** PM's HttpOnly session belongs to this origin, never to a connected host. */
export async function pmGet(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(`/pm-api/api/v1${path}`, {
    credentials: "same-origin",
    mode: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal,
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new PmReadError(response.status);
  return response.json();
}

export async function readPmSession(signal: AbortSignal) {
  const { actor } = identity.parse(await pmGet("/auth/me", signal));
  const { items } = memberships.parse(await pmGet("/workspaces", signal));
  return { actorId: actor.id, workspaces: items };
}
