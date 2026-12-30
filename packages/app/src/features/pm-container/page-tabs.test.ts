import { describe, expect, it } from "vitest";
import {
  handlesPageShortcut,
  closedGroup,
  pmPage,
  removePage,
  reopenGroup,
  visitPage,
  type WorkbenchPage,
} from "./page-tabs";

describe("daily PM navigation", () => {
  it("keeps a pinned acceptance record on its project tab and restores it from a task", () => {
    const base = "/pm/team/projects/PRJ-1";
    const path = base + "/acceptance?view=task&task=TASK-1&panel=records";
    const page = pmPage(path, "Acceptance", "Project")!;
    expect(page.id).toBe(pmPage(base + "/overview", "Overview")?.id);
    expect(page.path).toBe(path);
    const task = pmPage(
      base + "/entities/TASK-1?returnTo=" + encodeURIComponent(path),
      "Task",
      "Project",
    );
    expect(task?.project?.path).toBe(path);
    expect(pmPage("/pm/team/projects/PRJ-2/acceptance", "Other")?.id).not.toBe(page.id);
  });

  it("preserves the pane's keyboard actions while keeping explicit page commands available", () => {
    for (const key of [
      "workspace.tab.navigate-index",
      "workspace.tab.navigate-relative",
      "workspace.tab.close-current",
    ]) {
      expect(handlesPageShortcut(key, true)).toBe(false);
      expect(handlesPageShortcut(key, false)).toBe(true);
    }
    expect(handlesPageShortcut("workbench.page.reopen", true)).toBe(true);
    expect(handlesPageShortcut("workbench.page.close", true)).toBe(true);
  });
  const agent: WorkbenchPage = { kind: "agent", id: "agent", serverId: "dev", title: "Agent" };
  const mine = pmPage("/pm/team/issues?scope=mine&q=report", "My tasks")!;
  const projects = pmPage("/pm/team/projects?view=table", "Projects")!;

  it("closing a background tab preserves the selected location and can be undone", () => {
    const initial = { pages: [agent, mine, projects], activeId: mine.id };
    const remaining = removePage(initial, agent.id);
    expect(remaining.activeId).toBe(mine.id);
    expect(remaining.pages[0]).toBe(mine);
    const restored = reopenGroup(remaining, closedGroup(initial, remaining));
    expect(restored.pages).toEqual(initial.pages);
    expect(restored.pages[0]).toBe(agent);
  });

  it("keeps the desk in its project tab and restores it after opening a task", () => {
    const project = "/pm/team/projects/PRJ-001";
    const returnTo = project + "?desk=schedule";
    const desk = pmPage(returnTo, "Desk", "Report")!;
    expect(desk.id).toBe(project);
    const detail = pmPage(
      project + "/entities/TASK-001?" + new URLSearchParams({ returnTo }),
      "Task",
      "Report",
    )!;
    expect(detail.project).toMatchObject({ id: project, path: returnTo });
  });

  it("closing a task reached from a risk returns to its project filter and anchor", () => {
    const project = "/pm/team/projects/PRJ-001";
    const returnTo = project + "/overview?insight=blocked#insight-TASK-001";
    const detail = pmPage(
      project + "/entities/TASK-001?" + new URLSearchParams({ returnTo }),
      "Task",
      "Report",
    )!;
    const opened = visitPage({ pages: [agent], activeId: agent.id }, detail);
    const closed = removePage(opened, detail.id);
    expect(closed.activeId).toBe(project);
    expect(closed.pages.at(-1)).toMatchObject({ path: returnTo });
  });

  it("does not overwrite a newer project view on reopening other tabs", () => {
    const initial = { pages: [agent, projects, mine], activeId: mine.id };
    const remaining = removePage(initial, agent.id, "right");
    const latest = pmPage("/pm/team/projects?view=compact&selected=PRJ-002", "Projects")!;
    const restored = reopenGroup(visitPage(remaining, latest), closedGroup(initial, remaining));
    expect(restored.pages.filter((page) => page.id === latest.id)).toEqual([latest]);
    expect(restored.activeId).toBe(mine.id);
  });
});
