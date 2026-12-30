import { expect, test, vi } from "vitest";
import {
  isBusy,
  isWriterConflict,
  projectDirectories,
  restoreBatch,
  reviewedRows,
  selectRows,
  sourceKey,
  type SessionRow,
} from "./model";

function row(id: string, state: NonNullable<SessionRow["details"]>["state"] = "idle"): SessionRow {
  return {
    providerId: "claude",
    providerHandleId: id,
    providerLabel: "Claude",
    cwd: "/repo",
    title: "Repeated title",
    firstPromptPreview: null,
    lastPromptPreview: null,
    lastActivityAt: "2026-12-27T00:00:00Z",
    details: { state },
  };
}

test("keeps directory scope on the owning host, including a project with no workspaces", () => {
  const dirs = projectDirectories({
    viewKey: "group",
    projectName: "project",
    projectKind: "git",
    iconWorkingDir: "/repo",
    hosts: [
      { serverId: "a", projectId: "one", iconWorkingDir: "/repo", worktreeSupport: "supported" },
      { serverId: "b", projectId: "other", iconWorkingDir: "/repo", worktreeSupport: "supported" },
    ],
    workspaces: [
      {
        workspaceKey: "w",
        workspaceId: "worktree",
        workspaceDirectory: "/worktree",
        serverId: "a",
        projectViewKey: "group",
        projectName: "project",
        projectKind: "git",
        workspaceKind: "directory",
        name: "review",
      },
    ],
  });
  expect(dirs.map((dir) => [dir.serverId, dir.projectId, dir.cwd])).toEqual([
    ["a", "one", "/repo"],
    ["a", "one", "/worktree"],
    ["b", "other", "/repo"],
  ]);
  expect(new Set(dirs.map((dir) => sourceKey({ ...dir, provider: "codex" }))).size).toBe(3);
});

test("select all skips busy and unfinished sessions and drops changed rows before review", () => {
  const rows = [row("a"), row("b", "running"), row("c", "unfinished"), row("d", "unknown")];
  const selection = selectRows(rows);
  expect([...selection.keys()]).toEqual(["a", "d"]);
  expect(
    reviewedRows(
      [row("a", "running"), { ...row("d"), lastActivityAt: "later" }, row("new")],
      selection,
    ),
  ).toEqual([]);
});

test("select all links occupied and running Codex originals without requesting a writer", async () => {
  const locked: SessionRow = {
    ...row("original"),
    providerId: "codex",
    details: { state: "idle", writerLocked: true },
  };
  const running = { ...row("running", "running"), providerId: "codex" };
  const unfinished = { ...row("unfinished", "unfinished"), providerId: "codex" };
  expect(isBusy(locked)).toBe(false);
  const selection = selectRows([locked, running, unfinished, row("other", "running")]);
  const linked = reviewedRows(
    [locked, { ...running, lastActivityAt: "new" }, unfinished],
    selection,
  );
  expect(linked).toHaveLength(3);
  const link = vi.fn(async (item: SessionRow) => ({ id: item.providerHandleId, cwd: item.cwd }));
  await restoreBatch(linked, link, vi.fn(), new AbortController().signal);
  expect(link.mock.calls.map(([item]) => item.providerHandleId)).toEqual([
    "original",
    "running",
    "unfinished",
  ]);
  expect(
    isWriterConflict("Failed to resume Codex thread abc: thread abc already has an active writer"),
  ).toBe(true);
  expect(isWriterConflict("unrelated failure")).toBe(false);
});

test("batch reports partial success, does not retry failed sessions, and honors cancellation", async () => {
  const controller = new AbortController();
  const restore = vi.fn(async (item: SessionRow) => {
    if (item.providerHandleId === "bad") throw new Error("changed");
    controller.abort();
    return { id: item.providerHandleId, cwd: item.cwd };
  });
  const progress = vi.fn();
  const results = await restoreBatch(
    [row("busy", "running"), row("bad"), row("good"), row("later")],
    restore,
    progress,
    controller.signal,
  );
  expect(restore.mock.calls.map(([entry]) => entry.providerHandleId)).toEqual(["bad", "good"]);
  expect(results.map((r) => r.agent?.id ?? r.error)).toEqual(["changed", "good"]);
  expect(progress.mock.calls).toEqual([[1], [2]]);
});
