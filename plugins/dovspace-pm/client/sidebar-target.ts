type ConnectionState =
  | { status: "ready"; values: { baseUrl: string } }
  | { status: "loading" | "invalid" | "error" };

export function sidebarTarget(platform: string, hasHostRoute: boolean, settings: ConnectionState) {
  if (platform === "web" && hasHostRoute)
    return { kind: "route", path: "/project-management" } as const;
  if (settings.status === "loading") return null;
  if (settings.status !== "ready") return { kind: "settings" } as const;
  return { kind: "browser", url: `${settings.values.baseUrl.replace(/\/$/, "")}/pm/` } as const;
}
