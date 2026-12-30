import { describe, expect, it } from "vitest";
import { externalPmPage } from "./external-page";

describe("PM browser handoff", () => {
  const base = "https://pm.example/pm/";
  it("keeps the selected chapter, publication, version and return path", () => {
    const suffix =
      "/pm/team/projects/PRJ-004/workbench?task=TASK-051&version=1&display=release-b&returnTo=%2Fpm%2Fteam#source";
    expect(externalPmPage(base, suffix)).toBe("https://pm.example" + suffix);
    expect(externalPmPage(base, ["/pm/team/projects/PRJ-004/story?entry=note%3A1"])).toBe(
      "https://pm.example/pm/team/projects/PRJ-004/story?entry=note%3A1",
    );
  });
  it("does not hand off another origin, unsafe routes or credentials", () => {
    for (const bad of [
      "//outside.invalid/pm/",
      "/pm/%2e%2e/assets",
      "/pm/w/projects/p/workbench?token=private",
      "/pm/agent",
      "/pm/w\\outside",
    ]) {
      expect(externalPmPage(base, bad)).toBeUndefined();
    }
    expect(externalPmPage("javascript:alert(0)", undefined)).toBeUndefined();
    expect(externalPmPage(base, ["/pm/a", "/pm/b"])).toBeUndefined();
  });
  it("retains the configured landing page for normal navigation", () => {
    expect(externalPmPage(base, undefined)).toBe(base);
    expect(externalPmPage(undefined, "/pm/")).toBeUndefined();
  });
});
