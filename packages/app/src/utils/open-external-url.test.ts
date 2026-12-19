import { describe, expect, it } from "vitest";
import { openExternalUrl } from "./open-external-url";
import { isPmPagePath, pmPathForUrl } from "@/features/pm-container/links";
import { pageAttention } from "@/features/pm-container/page-attention";
import {
  readWindowTabs,
  writeWindowTabs,
  mergeWindowTabs,
} from "@/features/pm-container/page-session";
import { resolveAgentLink } from "@/features/pm-container/task-context";
import { useWorkbenchPages } from "@/features/pm-container/page-store";
import {
  pageLabel,
  pmPage,
  removePage,
  togglePagePin,
  reopenGroup,
  closedGroup,
  visitPage,
  type PageTabs,
  type WorkbenchPage,
} from "@/features/pm-container/page-tabs";

describe("Workbench page tabs", () => {
  const agent: WorkbenchPage = { kind: "agent", id: "agent", title: "Agent", serverId: "home" };
  const chat: PageTabs = { activeId: agent.id, pages: [agent] };
  const projects = pmPage("/pm/w/projects", "Projects")!;
  const mine = pmPage("/pm/w/issues?scope=mine", "My tasks")!;
  const opened = visitPage(visitPage(chat, projects), mine);

  it("restores the last filter and hash without duplicating a page or reordering its peers", () => {
    const filtered = pmPage("/pm/w/projects?q=launch#recent", "Projects")!;
    const next = visitPage(opened, filtered);
    expect(next).toEqual({ activeId: projects.id, pages: [agent, filtered, mine] });
    expect(visitPage(next, agent)).toEqual({ ...next, activeId: agent.id });
  });

  it("keeps one project tab with the last view and a separate tab per task", () => {
    const base = "/pm/w/projects/PRJ-1";
    const next = [
      "overview",
      "issues?view=kanban",
      "issues?view=list",
      "issues?view=table&state=todo",
    ].reduce((state, path) => visitPage(state, pmPage(`${base}/${path}`, "Portal")!), opened);
    const task = pmPage(
      `${base}/entities/TASK-1?returnTo=${encodeURIComponent(`${base}/issues?view=kanban`)}`,
      "TASK-1",
      "Portal",
    )!;
    const tabs = visitPage(
      visitPage(next, task),
      pmPage(`${base}/entities/TASK-2`, "TASK-2", "Portal")!,
    );
    expect(tabs.pages.map(({ id }) => id)).toEqual([
      agent.id,
      projects.id,
      mine.id,
      base,
      `${base}/entities/TASK-1`,
      `${base}/entities/TASK-2`,
    ]);
    expect(tabs.pages[3]).toMatchObject({
      title: "Portal",
      path: `${base}/issues?view=table&state=todo`,
    });
    expect(visitPage(tabs, task).activeId).toBe(task.id);
    expect(pmPage(`${base}/issues/new`, "New task")!.id).not.toBe(base);
    expect(pmPage("/pm/other/projects/PRJ-1/issues", "Portal")!.id).not.toBe(base);
    expect(pmPage("/pm/w/projects/PRJ-2/overview", "Other")!.id).not.toBe(base);
  });

  it("returns to the selected display in the owning project tab, not a second canvas", () => {
    const base = "/pm/w/projects/PRJ-1";
    const canvas = `${base}/displays?display=first`;
    const task = pmPage(
      `${base}/entities/TASK-1?display=first&returnTo=${encodeURIComponent(canvas)}#task-display-TASK-1`,
      "TASK-1",
      "Portal",
    )!;
    const next = visitPage(chat, task);
    expect(next.pages[1]).toMatchObject({ id: base, path: canvas });
    const other = pmPage(`${base}/displays?display=second`, "Portal")!;
    expect(visitPage(next, other).pages).toEqual([agent, other, task]);
    const story = pmPage(`${base}/story?view=changes&change=selected`, "Portal")!;
    expect(visitPage(next, story).pages).toEqual([agent, story, task]);
    const workbench = pmPage(`${base}/workbench?task=TASK-1`, "Portal")!;
    expect(visitPage(next, workbench).pages).toEqual([agent, workbench, task]);
    const directTask = pmPage(
      `${base}/entities/TASK-1?returnTo=${encodeURIComponent(workbench.path)}`,
      "TASK-1",
      "Portal",
    )!;
    expect(visitPage(chat, directTask).pages[1]).toMatchObject({ id: base, path: workbench.path });
  });

  it("returns to a filtered board without reopening the task expanded from its inspector", () => {
    const base = "/pm/w/projects/PRJ-1";
    const board = `${base}/issues?view=kanban&state=doing#team`;
    const inspecting = pmPage(board.replace("#team", "&entity=TASK-1#team"), "Portal")!;
    const task = pmPage(
      `${base}/entities/TASK-1?returnTo=${encodeURIComponent(board)}`,
      "TASK-1",
      "Portal",
    )!;
    const expanded = visitPage(visitPage(chat, inspecting), task);
    expect(expanded.pages).toEqual([agent, pmPage(board, "Portal"), task]);
    expect(visitPage(visitPage(expanded, inspecting), task)).toEqual(expanded);
  });

  it("pairs a directly opened task with its own project and respects closing that project", () => {
    const base = "/pm/w/projects/PRJ-1";
    const list = `${base}/issues?view=list&state=doing#mine`;
    const task = pmPage(
      `${base}/entities/TASK-1?returnTo=${encodeURIComponent(list)}`,
      "TASK-1",
      "Portal",
    )!;
    const next = visitPage(chat, task);
    expect(next.pages).toEqual([agent, pmPage(list, "Portal"), task]);
    expect(visitPage(removePage(next, base), task).pages).toEqual([agent, task]);
    const other = pmPage(
      `${base}/entities/TASK-2?returnTo=/pm/w/projects/PRJ-2/issues`,
      "TASK-2",
      "Portal",
    )!;
    expect(visitPage(chat, other).pages[1]).toMatchObject({ path: `${base}/issues?view=kanban` });
  });

  it("closes toward the right then left without navigating away on a background close", () => {
    const withoutProjects = removePage(opened, projects.id);
    expect(withoutProjects.activeId).toBe(mine.id);
    expect(removePage(visitPage(opened, projects), projects.id)).toEqual(withoutProjects);
    expect(removePage(withoutProjects, mine.id)).toEqual(chat);
    expect(removePage(chat, "agent")).toEqual(chat);
  });

  it("separates personal Inbox, including legacy links, from workspace Activity", () => {
    const inbox = pmPage("/pm/w/notifications", "Inbox")!;
    const activity = pmPage("/pm/w/notifications?section=activity", "Activity")!;
    const oldInbox = pmPage("/pm/w/notifications?section=notifications", "Inbox")!;
    expect(visitPage(visitPage(visitPage(chat, inbox), activity), oldInbox).pages).toEqual([
      agent,
      oldInbox,
      activity,
    ]);
  });

  it("keeps pinned pages through navigation and bulk closes and restores positions without duplicates", () => {
    const filtered = pmPage("/pm/w/projects?q=portal", "Projects")!;
    const pinned = visitPage(
      { ...opened, pages: togglePagePin(opened.pages, projects.id) },
      filtered,
    );
    const first = { ...filtered, pinned: true };
    expect(pinned.pages).toEqual([first, agent, mine]);
    expect(removePage(pinned, filtered.id)).toEqual(pinned);
    const end = removePage(pinned, agent.id, "right");
    expect(end.pages).toEqual([first, agent]);
    const after = removePage(pinned, filtered.id, "others");
    expect(after.pages).toEqual([first]);
    const restored = reopenGroup(after, closedGroup(pinned, after));
    expect(restored.pages).toEqual(pinned.pages);
    expect(reopenGroup(end, closedGroup(pinned, after)).pages).toEqual(pinned.pages);
  });

  it("never reintroduces an older filter from a bulk close after a page is reopened and closed again", () => {
    const store = useWorkbenchPages;
    try {
      store.setState(opened);
      store.getState().close(agent.id, "right");
      const filtered = pmPage("/pm/w/projects?q=latest", "Projects")!;
      store.getState().visit(filtered);
      store.getState().close(filtered.id);
      store.getState().reopen();
      store.getState().reopen();
      expect(store.getState().pages).toEqual([agent, filtered, mine]);
      store.getState().pin(filtered.id);
      store.getState().reorder([mine, agent, projects]);
      expect(store.getState().pages).toEqual([{ ...filtered, pinned: true }, mine, agent]);
      store.getState().clearPm();
      expect(store.getState().pages).toEqual([agent]);
      expect(store.getState().reopen()).toBeUndefined();
    } finally {
      store.setState(store.getInitialState(), true);
    }
  });

  it("restores filters and closed tabs only for the same signed-in account and authorized scope", () => {
    const id = "4a03762a-b8c8-4b62-9cab-392a28484137";
    const scope = {
      id,
      name: "Demo",
      projectIds: ["PRJ-1"],
      capabilities: ["domain.read"],
      version: 1,
    };
    const board = pmPage(`/pm/${id}/projects/PRJ-1/issues?view=kanban&q=portal`, "Portal")!;
    const other = pmPage(`/pm/${id}/projects/PRJ-2/issues`, "Other")!;
    const inbox = pmPage(`/pm/${id}/notifications`, "Inbox", undefined, {
      en: "Inbox",
      "zh-CN": "收件箱",
    })!;
    const live = { ...chat, closed: [] };
    const listing = { activeId: agent.id, pages: [agent, board, other, inbox] };
    const after = removePage(listing, inbox.id);
    const saved = readWindowTabs(
      writeWindowTabs({ ...after, actorId: "demo", closed: [closedGroup(listing, after)] }),
    )!;
    const session = { actorId: "demo", workspaces: [scope] };
    const restored = mergeWindowTabs(saved, live, session);
    expect(restored.pages).toEqual([agent, board]);
    expect(restored.closed[0]?.items.map(({ page }) => page)).toEqual([inbox]);
    const reopened = reopenGroup(restored, restored.closed[0]!);
    expect(reopened.pages.map((page) => pageLabel(page, "zh-CN"))).toEqual([
      "Agent",
      "Portal",
      "收件箱",
    ]);
    expect(pageLabel(reopened.pages.at(-1)!, "en")).toBe("Inbox");
    expect(mergeWindowTabs(saved, live, { ...session, actorId: "new-account" })).toEqual(live);
    expect(mergeWindowTabs(saved, live, { actorId: "demo", workspaces: [] })).toEqual(live);
    expect(
      mergeWindowTabs(saved, live, { ...session, workspaces: [{ ...scope, capabilities: [] }] })
        .pages,
    ).not.toContainEqual(board);
    expect(readWindowTabs("truncated")).toBeNull();
  });

  it("rejects external plugin links and never writes credential-bearing URLs", () => {
    const external = {
      kind: "plugin",
      path: "https://other.invalid/h/a/plugin/p/surface/x",
      id: "plugin",
      title: "Bad",
    } as const;
    const sensitive = pmPage("/pm/w/projects?token=private-value", "Projects")!;
    const raw = writeWindowTabs({
      actorId: "demo",
      activeId: "agent",
      pages: [agent, external, sensitive],
      closed: [],
    });
    expect(raw).not.toContain("private-value");
    const restored = mergeWindowTabs(
      readWindowTabs(raw)!,
      { ...chat, closed: [] },
      { actorId: "demo", workspaces: [] },
    );
    expect(restored.pages).toEqual([agent]);
  });

  it("counts foreground conversations needing approval separately from unread replies", () => {
    const unread = { requiresAttention: true, pendingPermissions: [] };
    expect(
      pageAttention([
        unread,
        { ...unread, attentionReason: "permission" },
        { ...unread, pendingPermissions: ["first", "second"] },
        { ...unread, archivedAt: "yesterday" },
        { ...unread, background: true },
        { pendingPermissions: [] },
      ]),
    ).toEqual({ pending: 2, unread: 1 });
  });

  it("only links a focused Agent to its authorized task on the configured PM gateway", () => {
    const id = "4a03762a-b8c8-4b62-9cab-392a28484137";
    const scope = {
      id,
      name: "Demo",
      projectIds: ["PRJ-1"],
      capabilities: ["domain.read"],
      version: 1,
    };
    const path = `/pm/${id}/projects/PRJ-1/entities/TASK-5`;
    const gateway = "http://127.0.0.1:3225";
    const link = {
      task: { workspaceId: id, projectId: "PRJ-1", taskId: "TASK-5" },
      taskUrl: gateway + path,
      title: "Sign in",
    };
    const resolve = (data: unknown, member = scope) =>
      resolveAgentLink(data, [member], "http://localhost:8081", gateway);
    expect(resolve(link)).toMatchObject({
      target: path,
      result: `/pm/${id}/projects/PRJ-1/workbench?task=TASK-5`,
      library: `/pm/${id}/projects/PRJ-1/displays`,
      story: `/pm/${id}/projects/PRJ-1/story`,
      workspace: "Demo",
      title: "Sign in",
    });
    expect(resolve(link, { ...scope, projectIds: ["PRJ-4"] })).toBeNull();
    expect(resolve(link, { ...scope, capabilities: [] })).toBeNull();
    expect(resolve({ ...link, taskUrl: gateway + path + "0" })).toBeNull();
    expect(resolve({ ...link, taskUrl: `https://other.invalid${path}` })).toBeNull();
    expect(resolve(null)).toBeNull();
  });

  it("replaces PM's workspace redirect and refuses external return addresses", () => {
    const entry = visitPage(chat, pmPage("/pm/", "Workspaces")!);
    expect(visitPage(entry, projects).pages).toEqual([agent, projects]);
    const choosing = visitPage(opened, pmPage("/pm/?pick=1", "Workspaces")!);
    expect(visitPage(choosing, projects).pages).toEqual(opened.pages);
    expect(pmPage("/pm/../settings", "Settings")).toBeNull();
    expect(pmPage("https://other.invalid/pm/w/projects", "Projects")).toBeNull();
  });
});

describe("external URL refusal", () => {
  it.each(["mailto:person@example.com", "javascript:alert(1)", "/relative", "invalid"])(
    "safely ignores %s for fire-and-forget callers",
    async (url) => {
      await expect(openExternalUrl(url)).resolves.toBeUndefined();
    },
  );
});

describe("same-page PM navigation", () => {
  const host = "http://localhost:8081";
  const gateway = "http://127.0.0.1:3225";
  const resolve = (url: string) => pmPathForUrl(new URL(url), host, gateway);

  it.each([
    "/pm/w/home",
    "/pm/w/projects/PRJ-1/issues?view=kanban",
    "/pm/w/issues?scope=mine",
    "/pm/w/projects/PRJ-1/entities/TASK-2#paseo-runs",
    "/pm/w/projects/PRJ-1/entities/TASK-2#task-display-TASK-2",
    "/pm/w/projects/PRJ-1/issues?entity=TASK-2&returnTo=%2Fpm%2Fw%2Fhome%3Ftab%3Dmine%26slot%3D2",
    "/pm/w/documents?path=notes%2Fplan.md#review",
  ])("keeps the requested page, filters and evidence target for %s", (path) => {
    expect(resolve(gateway + path)).toBe(path);
    expect(resolve(host + path)).toBe(path);
    expect(resolve("http://localhost:3225" + path)).toBe(path);
  });

  it("maps the PM gateway's bare home but not the Paseo root or a different deployment", () => {
    expect(resolve(gateway)).toBe("/pm/");
    expect(resolve(host)).toBeNull();
    expect(pmPathForUrl(new URL(gateway + "/pm/w/home"), host)).toBeNull();
    expect(pmPathForUrl(new URL("https://pm.example/pm/w/home"), host, "https://pm.example")).toBe(
      "/pm/w/home",
    );
  });

  it.each([
    "https://other.example/pm/w/home",
    "http://example.test:3225/pm/w/home",
    "http://127.0.0.1:3226/pm/w/home",
    "http://user:pass@127.0.0.1:3225/pm/w/home",
    `${gateway}/pm-api/health/live`,
    `${gateway}/pm/assets/main.js`,
    `${gateway}/pm/legal.html`,
    `${gateway}/pm/account/security`,
    `${gateway}/pm/invitations/accept?token=invite`,
    `${gateway}/pm/connect-agent`,
    `${gateway}/agent/automations`,
    `${gateway}/pm/w/agent`,
    `${gateway}/pm/agent/runs`,
  ])("keeps other origins and non-embeddable URLs out of the frame: %s", (url) => {
    expect(resolve(url)).toBeNull();
  });

  it.each([
    "//other.example/pm",
    "/pm/../api",
    "/pm/w/%2e%2e/api",
    "/pm/%2fhost",
    "/pm/w\\x",
    "/pm/w\nx",
  ])("rejects unsafe paths in a direct pmPath or a frame announcement: %j", (path) =>
    expect(isPmPagePath(path)).toBe(false),
  );
});
