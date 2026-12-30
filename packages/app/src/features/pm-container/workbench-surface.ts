import type { PluginScreenParams } from "@getpaseo/plugin/client";
import type { InstalledPlugin } from "@/plugins/types";
import { buildPluginSurfaceRoute } from "@/plugins/routes";
import {
  resolvePluginScreenTitle,
  type PluginSurfaceContributionIdentity,
} from "@/plugins/surface-contribution";
import { useMemo, useLayoutEffect } from "react";
import type { WorkbenchPage } from "./page-tabs";
import { useWorkbenchNavigation, useWorkbenchPages } from "./page-store";

interface PageVisit {
  chat: boolean;
  pluginId: string;
  serverId: string;
  params: PluginScreenParams;
  identity: PluginSurfaceContributionIdentity | null;
  focused: boolean;
  hasSurface: boolean;
  title: string;
  titles: WorkbenchPage["titles"];
}

export function useSurfaceTitle(
  pluginId: string,
  plugin: InstalledPlugin | null,
  surface: InstalledPlugin["surfaces"][number] | null,
  sidebarItem: InstalledPlugin["legacySidebarItems"][number] | null,
  params: PluginScreenParams,
) {
  return useMemo(() => {
    if (surface && plugin) {
      let translations: WorkbenchPage["titles"];
      const label = resolvePluginScreenTitle(surface, sidebarItem, params, (text) => {
        if (pluginId === "dovspace-workbench" && typeof text !== "string") {
          translations = {
            en: plugin.i18n.resolve(text, "en"),
            "zh-CN": plugin.i18n.resolve(text, "zh-CN"),
          };
          return translations[plugin.locale === "zh-CN" ? "zh-CN" : "en"];
        }
        return plugin.i18n.resolve(text, plugin.locale);
      });
      return { title: label, titles: translations };
    }
    return {
      title:
        sidebarItem && plugin
          ? plugin.i18n.resolve(sidebarItem.title, plugin.locale)
          : pluginId || "Plugin",
      titles: undefined,
    };
  }, [params, plugin, pluginId, sidebarItem, surface]);
}

export function useWorkbenchSurface(visit: PageVisit) {
  const integrated = useWorkbenchNavigation();
  const { focused, identity, hasSurface, serverId, params, chat, pluginId, title, titles } = visit;
  const taskId = params.taskId;
  const path =
    focused && identity && hasSurface && serverId && pluginId
      ? buildPluginSurfaceRoute(serverId, pluginId, identity, params)
      : null;
  useLayoutEffect(() => {
    if (!integrated || !path || title === undefined) return;
    const pages = useWorkbenchPages.getState();
    if (chat) {
      pages.browse(false);
      return;
    }
    const suffix = pluginId === "dovspace-workbench" && taskId ? ` · ${taskId}` : "";
    pages.visit({
      kind: "plugin",
      id: path,
      path,
      title: title + suffix,
      titles:
        titles && suffix ? { en: titles.en + suffix, "zh-CN": titles["zh-CN"] + suffix } : titles,
    });
  }, [chat, integrated, path, pluginId, taskId, title, titles]);
}
