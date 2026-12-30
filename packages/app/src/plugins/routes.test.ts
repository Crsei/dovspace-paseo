import { describe, expect, it } from "vitest";
import {
  buildLegacyPluginSurfaceRedirectRoute,
  buildPluginSurfaceRoute,
  isBotsSurface,
  isWorkbenchChatRoute,
  parsePluginSurfaceRoute,
  pluginScreenParamsFromRoute,
  usesWorkbenchRail,
} from "./routes";

it("recognizes the Bots installation on tabs with or without screen params", () => {
  for (const id of ["dovspace-bots", "dovspace-bots-dev"]) {
    const path = buildPluginSurfaceRoute(
      "host/one",
      id,
      { kind: "surface", id: "bots" },
      {
        botId: "dev",
      },
    );
    expect(isBotsSurface(path)).toBe(true);
    expect(isBotsSurface(`/h/local/plugin/${id}/surface/import-history`)).toBe(true);
  }
  expect(isBotsSurface("/h/local/plugin/other/surface/bots?param.name=dovspace-bots")).toBe(false);
});

describe("buildPluginSurfaceRoute", () => {
  it("keeps direct surfaces and sidebar contributions in separate route namespaces", () => {
    expect(buildPluginSurfaceRoute("host/one", "review", { kind: "surface", id: "overview" })).toBe(
      "/h/host%2Fone/plugin/review/surface/overview",
    );
    expect(buildPluginSurfaceRoute("host/one", "review", { kind: "sidebar", id: "overview" })).toBe(
      "/h/host%2Fone/plugin/review/sidebar/overview",
    );
  });

  it("puts screen params in the query under their own prefix, encoded", () => {
    expect(
      buildPluginSurfaceRoute(
        "local",
        "bots",
        { kind: "surface", id: "bot" },
        { botId: "bot 2", "a&b": "x=y" },
      ),
    ).toBe("/h/local/plugin/bots/surface/bot?param.botId=bot%202&param.a%26b=x%3Dy");
    expect(buildPluginSurfaceRoute("local", "bots", { kind: "surface", id: "bot" }, {})).toBe(
      "/h/local/plugin/bots/surface/bot",
    );
  });

  it("redirects legacy plugin surface URLs to their sidebar contribution identity", () => {
    expect(buildLegacyPluginSurfaceRedirectRoute("host/one", "review", "overview/item")).toBe(
      "/h/host%2Fone/plugin/review/sidebar/overview%2Fitem",
    );
  });
});

describe("parsePluginSurfaceRoute", () => {
  it("reads both route namespaces back from the paths buildPluginSurfaceRoute produces", () => {
    expect(
      parsePluginSurfaceRoute(
        buildPluginSurfaceRoute("host/one", "review", { kind: "surface", id: "overview" }),
      ),
    ).toEqual({
      serverId: "host/one",
      pluginId: "review",
      identity: { kind: "surface", id: "overview" },
    });
    expect(parsePluginSurfaceRoute("/h/local/plugin/review/sidebar/item")).toEqual({
      serverId: "local",
      pluginId: "review",
      identity: { kind: "sidebar", id: "item" },
    });
  });

  it("ignores routes that are not plugin screens", () => {
    expect(parsePluginSurfaceRoute("/h/local/workspace/abc")).toBeNull();
    expect(parsePluginSurfaceRoute("/h/local/plugin/review/settings/general")).toBeNull();
  });
});

it("keeps Agent tools in the native sidebar and project tools in the workbench", () => {
  for (const path of [
    "/new",
    "/sessions",
    "/schedules",
    "/h/h/workspace/a",
    "/h/h/plugin/bots/surface/bots",
  ]) {
    expect(usesWorkbenchRail(path)).toBe(false);
  }
  expect(usesWorkbenchRail("/project-management")).toBe(true);
  expect(usesWorkbenchRail("/h/h/plugin/dovspace-workbench/surface/project")).toBe(true);
});

describe("Workbench chat links", () => {
  const home = { kind: "surface", id: "home" } as const;
  it("only restores chat for an unscoped Agent entry", () => {
    expect(isWorkbenchChatRoute("dovspace-workbench", home, { serverId: "local" })).toBe(true);
    expect(isWorkbenchChatRoute("dovspace-workbench", { kind: "surface", id: "project" }, {})).toBe(
      false,
    );
    expect(isWorkbenchChatRoute("other", home, {})).toBe(false);
  });

  it("leaves task links, including invalid handoffs, with the task verifier", () => {
    for (const taskId of ["TASK-1", "", ["TASK-1", "TASK-2"]]) {
      expect(isWorkbenchChatRoute("dovspace-workbench", home, { "param.taskId": taskId })).toBe(
        false,
      );
    }
  });
});

describe("pluginScreenParamsFromRoute", () => {
  function searchParams(route: string): Record<string, string | string[]> {
    // Expo Router's search params: the route's segments merged with its query.
    const url = new URL(route, "http://paseo.test");
    return {
      serverId: "local",
      pluginId: "bots",
      contributionKind: "surface",
      contributionId: "bot",
      ...Object.fromEntries(url.searchParams),
    };
  }

  it("round-trips params whose keys match the route's own segments", () => {
    const params = { serverId: "x", pluginId: "y", botId: "bot-2" };
    const route = buildPluginSurfaceRoute("local", "bots", { kind: "surface", id: "bot" }, params);
    expect(pluginScreenParamsFromRoute(searchParams(route))).toEqual(params);
  });

  it("ignores the route's segments and non-string values", () => {
    expect(
      pluginScreenParamsFromRoute({
        serverId: "local",
        contributionId: "bot",
        "param.botId": "bot-2",
        "param.tags": ["a", "b"],
        "param.missing": undefined,
      }),
    ).toEqual({ botId: "bot-2" });
  });
});
