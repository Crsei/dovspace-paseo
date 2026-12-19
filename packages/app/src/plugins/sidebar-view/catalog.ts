import type { InstalledPlugin } from "../types";

export const WORKBENCH_VIEW_ID = "dovspace-workbench/workbench";

export interface SidebarViewEntry {
  id: string;
  title: string;
  plugin: InstalledPlugin;
  view: InstalledPlugin["sidebarViews"][number];
}

interface SidebarViewChoice {
  saved: string | null;
  views: readonly Pick<SidebarViewEntry, "id">[];
  web: boolean;
}

export interface SidebarViewResolution {
  selection: string;
  missing: boolean;
  workbenchAvailable: boolean;
}

export function resolveSidebarView({
  saved,
  views,
  web,
}: SidebarViewChoice): SidebarViewResolution {
  const workbenchAvailable = web && views.some((view) => view.id === WORKBENCH_VIEW_ID);
  const fallback = workbenchAvailable ? WORKBENCH_VIEW_ID : "default";
  // "default" was the saved value of the old Development switch. Don't rewrite
  // the preference when a host connects or goes away.
  const requested = saved && saved !== "default" ? saved : fallback;
  const missing = requested !== "default" && !views.some((view) => view.id === requested);
  return { selection: missing ? fallback : requested, missing, workbenchAvailable };
}

export function sidebarViews(plugins: readonly InstalledPlugin[]): SidebarViewEntry[] {
  const entries = new Map<string, SidebarViewEntry>();
  for (const plugin of plugins) {
    for (const view of plugin.sidebarViews) {
      const id = `${plugin.id}/${view.id}`;
      if (!entries.has(id))
        entries.set(id, {
          id,
          title: plugin.i18n.resolve(view.title, plugin.locale),
          plugin,
          view,
        });
    }
  }
  return [...entries.values()];
}
