import { describe, expect, it } from "vitest";
import { canAskFromPage, pageContext, rememberPageChat } from "./page-chat";
import { readWindowTabs, mergeWindowTabs, writeWindowTabs } from "./page-session";

const workspace = "dd5a762c-461d-4a1d-aebf-549be5d3a9c1";
const root = "/pm/" + workspace;
const grant = {
  id: workspace,
  version: 1,
  name: "Demo",
  projectIds: ["PRJ-002"],
  capabilities: ["domain.read"],
};
const source = {
  path: root + "/projects/PRJ-002/entities/TASK-003?q=private#selection",
  title: "TASK-003",
};
const chat = { serverId: "host", workspaceId: "checkout", agentId: "agent", source };
const live = { pages: [], activeId: null, closed: [] };

describe("Agent conversations started on a PM page", () => {
  it("allows work pages within the current grant and omits query strings from the message", () => {
    for (const page of [
      "home",
      "projects",
      "notifications",
      "issues",
      "documents",
      "projects/PRJ-002/workbench",
    ]) {
      expect(canAskFromPage(root + "/" + page, [grant])).toBe(true);
    }
    expect(canAskFromPage(source.path, [grant])).toBe(true);
    expect(pageContext(source)).toEqual({
      title: "TASK-003",
      type: "text",
      mimeType: "text/plain",
      text: "PM · TASK-003\n" + root + "/projects/PRJ-002/entities/TASK-003",
    });
  });
  it("excludes private routes, ambiguous projects, secrets and stale memberships", () => {
    for (const path of [
      "/pm/register",
      root + "/settings",
      root + "/entities/TASK-001",
      root + "/projects/PRJ-001/issues",
      root + "/home?token=secret",
      root + "/projects/PRJ-002/../PRJ-001",
      "//example.com",
    ]) {
      expect(canAskFromPage(path, [grant])).toBe(false);
    }
    expect(canAskFromPage(source.path, [])).toBe(false);
    expect(canAskFromPage(source.path, [{ ...grant, capabilities: [] }])).toBe(false);
  });
  it("keeps independent conversations on one page and restores only for the same authorized user", () => {
    const other = { ...chat, agentId: "other" };
    const pageChats = rememberPageChat([other, chat], chat);
    expect(pageChats).toEqual([chat, other]);
    const saved = readWindowTabs(writeWindowTabs({ ...live, actorId: "test", pageChats }))!;
    const session = { actorId: "test", workspaces: [grant] };
    expect(mergeWindowTabs(saved, live, session).pageChats).toEqual(pageChats);
    expect(mergeWindowTabs(saved, live, { ...session, actorId: "other" })).toEqual(live);
    expect(mergeWindowTabs(saved, live, { ...session, workspaces: [] })).toEqual(live);
    expect(writeWindowTabs({ ...live, actorId: null, pageChats })).not.toContain("TASK-003");
  });
});
