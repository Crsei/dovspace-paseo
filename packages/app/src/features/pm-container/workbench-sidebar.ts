import { useVisibleSidebarNavItems } from "@/components/sidebar/sidebar-nav-rows";
import { useWorkbenchNavigation } from "./page-store";

export function useWorkbenchSidebar() {
  const integrated = useWorkbenchNavigation();
  const nav = useVisibleSidebarNavItems(integrated);
  return { ...nav, showingWorkbench: integrated && nav.workbenchActive };
}
