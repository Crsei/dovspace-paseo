import type { ReactNode } from "react";

export interface SidebarModeSlideProps {
  showAgent: boolean;
  agent: ReactNode;
  workbench: ReactNode;
}

// Workbench tab navigation is web-only. Native drawers keep their existing host.
export function SidebarModeSlide({ showAgent, agent, workbench }: SidebarModeSlideProps) {
  return showAgent ? agent : workbench;
}
