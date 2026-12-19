import { expect, it } from "vitest";
import { sidebarTarget } from "../client/sidebar-target.js";

const ready = { status: "ready", values: { baseUrl: "https://pm.example/" } } as const;

it.each(["ios", "android"])(
  "opens the configured PM site on %s without entering the host route",
  (platform) => {
    expect(sidebarTarget(platform, true, { status: "loading" })).toBeNull();
    expect(sidebarTarget(platform, true, ready)).toEqual({
      kind: "browser",
      url: "https://pm.example/pm/",
    });
    for (const status of ["invalid", "error"] as const) {
      expect(sidebarTarget(platform, true, { status })).toEqual({ kind: "settings" });
    }
  },
);

it("embeds on web without waiting for settings and uses the configured site on older hosts", () => {
  expect(sidebarTarget("web", true, { status: "loading" })).toEqual({
    kind: "route",
    path: "/project-management",
  });
  expect(sidebarTarget("web", false, ready)).toEqual({
    kind: "browser",
    url: "https://pm.example/pm/",
  });
});
