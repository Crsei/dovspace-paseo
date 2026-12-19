import { describe, expect, it } from "vitest";
import type { PmMembership } from "@/features/pm-container/session";
import { pmCreateTaskPath, pmSearchEntries, selectPmWorkspace } from "./pm-search";

const member: PmMembership = {
  id: "efda3440-e148-4c0c-b2c1-74271ec24eb2",
  name: "Design",
  version: 2,
  capabilities: ["domain.read"],
  projectIds: ["PRJ-1"],
};
const other = { ...member, id: "43b09027-c937-4fbc-8e63-f773c79832d6", name: "Finance" };
const root = `/pm/${member.id}`;

describe("PM Command Center scope", () => {
  it("uses the foreground workspace before the account preference, never a removed membership", () => {
    const memberships = [other, member];
    expect(selectPmWorkspace(memberships, `${root}/projects/PRJ-1`, other.id)).toBe(member);
    expect(selectPmWorkspace(memberships, undefined, other.id.toUpperCase())).toBe(other);
    expect(selectPmWorkspace(memberships, "/pm/unknown/issues", "revoked")).toBeUndefined();
    expect(selectPmWorkspace([member], undefined, other.id)).toBe(member);
    expect(selectPmWorkspace([], root, member.id)).toBeUndefined();
  });

  it("preserves the current board when starting a task but never preselects a different workspace or revoked project", () => {
    const board = `${root}/projects/PRJ-1/issues?view=kanban&filter=design`;
    expect(pmCreateTaskPath(member, board)).toBe(
      `${root}/projects/PRJ-1/issues/new?returnTo=${encodeURIComponent(board)}`,
    );
    expect(pmCreateTaskPath(member, `${root}/projects/PRJ-2/issues`)).toBe(`${root}/issues/new`);
    expect(pmCreateTaskPath(member, `/pm/${other.id}/projects/PRJ-1/issues`)).toBe(
      `${root}/issues/new`,
    );
    expect(pmCreateTaskPath(member, `${root}/issues/new?draft=old`)).toBe(`${root}/issues/new`);
  });

  const snapshot = {
    files: [
      { id: "PRJ-1", entity: { entity: "project", title: "Launch" } },
      { id: "TASK-1", entity: { entity: "work_item", title: "Publish", project: "PRJ-1" } },
      {
        id: "DOC-1",
        raw: "private",
        entity: { entity: "document", title: "文档", project: "PRJ-1", body: "private" },
      },
      { id: "PRJ-2", entity: { entity: "project", title: "Other" } },
      { id: "TASK-2", entity: { entity: "work_item", title: "Other", project: "PRJ-2" } },
      { id: "DOC-2", entity: { entity: "document", title: "No project" } },
      {
        id: "DOC-3",
        entity: { entity: "document", title: "Retired", project: "PRJ-1", archived: true },
      },
      {
        id: "TASK-3",
        stale: true,
        entity: { entity: "work_item", title: "Old", project: "PRJ-1" },
      },
    ],
  };

  it("projects only live, authorized titles and opens PM's project, brief and document editor paths", () => {
    expect(pmSearchEntries(member, snapshot)).toEqual([
      {
        id: "PRJ-1",
        kind: "project",
        title: "Launch",
        projectId: "PRJ-1",
        path: `${root}/projects/PRJ-1`,
      },
      {
        id: "TASK-1",
        kind: "work_item",
        title: "Publish",
        projectId: "PRJ-1",
        path: `${root}/projects/PRJ-1/entities/TASK-1`,
      },
      {
        id: "DOC-1",
        kind: "document",
        title: "文档",
        projectId: "PRJ-1",
        path: `${root}/documents?workbench=1&document=DOC-1`,
      },
    ]);
  });

  it("does not treat an empty project grant as unrestricted or reuse entries after domain.read is revoked", () => {
    expect(pmSearchEntries({ ...member, projectIds: [] }, snapshot)).toEqual([]);
    expect(pmSearchEntries({ ...member, capabilities: [], projectIds: null }, snapshot)).toEqual(
      [],
    );
    const unrestricted = pmSearchEntries({ ...member, projectIds: null }, snapshot);
    expect(unrestricted.map((item) => item.id)).toEqual([
      "PRJ-1",
      "TASK-1",
      "DOC-1",
      "PRJ-2",
      "TASK-2",
      "DOC-2",
    ]);
  });
});
