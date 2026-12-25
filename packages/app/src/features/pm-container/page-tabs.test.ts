import { describe, expect, it } from "vitest";
import {
  closedGroup,
  pmPage,
  removePage,
  reopenGroup,
  visitPage,
  type WorkbenchPage,
} from "./page-tabs";

describe("daily PM navigation", () => {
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
