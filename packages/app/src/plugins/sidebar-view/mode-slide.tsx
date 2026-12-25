import type { ReactNode } from "react";

export interface SidebarModeSlideProps {
  showLeft: boolean;
  left: ReactNode;
  right: ReactNode;
  /** A screen can mount its portal into this page before the slide starts. */
  keepRightMounted?: boolean;
}

// Workbench tab navigation is web-only. Native drawers keep their existing host.
export function SidebarModeSlide({ showLeft, left, right }: SidebarModeSlideProps) {
  return showLeft ? left : right;
}
