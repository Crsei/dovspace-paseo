// Inspect the signed-in operator only. Never borrow another session or update policy.
import { workProfile } from "./work-profile.mjs";
import {
  initialAccess,
  integrationAccessSchema,
} from "../../../project-management-agent-v4/packages/contracts/src/integration-access.ts";

const { actorId, workspaceId, projectId, token, origin } = await workProfile();
const root = `/api/v1/workspaces/${encodeURIComponent(workspaceId)}`;
const project = encodeURIComponent(projectId);

async function read(path) {
  const response = await fetch(origin + path, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`PM access check failed (HTTP ${response.status}).`);
  return response.json();
}

const { items } = await read("/api/v1/workspaces");
const member = items.find((item) => item.id === workspaceId);
if (!member || !(member.projectIds === null || member.projectIds?.includes(projectId))) {
  throw new Error("No matching project grant for the PM work profile.");
}
const entity = await read(`${root}/entities/${project}`);
if (entity.id !== projectId || entity.workspaceId !== workspaceId || entity.kind !== "project") {
  throw new Error("PM returned a different project.");
}
const settings = await read(`${root}/settings`);
if (
  settings.actorId !== actorId ||
  settings.workspaceId !== workspaceId ||
  typeof settings.admin !== "boolean" ||
  !settings.entries
) {
  throw new Error("Unable to verify PM settings for the current operator.");
}
const entry = settings.entries["integration-access"];
const { agent, mcp } = integrationAccessSchema.parse(
  entry === undefined ? initialAccess : entry.value,
);
const { tools } = await read(`${root}/agent-tools?projectId=${project}`);
const available = new Set(tools.filter((tool) => tool.available).map((tool) => tool.name));
const names = [
  "pm_read_task_state",
  "pm_create_task",
  "pm_set_task_checklist",
  "pm_report_progress",
  "pm_stage_upload",
  "pm_register_artifact",
  "pm_record_evidence",
  "pm_submit_work_item_result",
  "pm_transition_task",
];

// A maintenance exception can expose a subset of tools to signed Chat runs.
// The operator's catalog alone cannot certify a delegated client or a write.
console.log(
  JSON.stringify(
    {
      projectId,
      projectStatus: entity.data.status,
      membership: {
        version: member.version,
        workspaceWide: member.projectIds === null,
        canManageAccess: member.capabilities.includes("access.manage"),
      },
      canEditWorkspacePolicy: settings.admin,
      policy: { agent, mcp, revision: entry?.revision ?? 0 },
      operatorTools: Object.fromEntries(names.map((name) => [name, available.has(name)])),
      settingsUrl: `${origin}/pm/${encodeURIComponent(workspaceId)}/settings/applications`,
    },
    null,
    2,
  ),
);
