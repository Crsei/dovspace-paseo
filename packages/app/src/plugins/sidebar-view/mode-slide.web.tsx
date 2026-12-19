import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { RetainedPanelActivity, useRetainedPanelActive } from "@/components/retained-panel";
import type { SidebarModeSlideProps } from "./mode-slide";

const viewport: CSSProperties = { position: "relative", flex: 1, minHeight: 0, overflow: "clip" };
const page: CSSProperties = {
  position: "absolute",
  inset: 0,
  display: "flex",
  flexDirection: "column",
};
const agentPage: CSSProperties = { ...page, left: "-100%", right: "100%" };
const showAgentStyle: CSSProperties = { ...page, transform: "translateX(100%)" };
const showWorkbenchStyle: CSSProperties = { ...page, transform: "translateX(0%)" };
const motion = `@media (prefers-reduced-motion: no-preference) {
  [data-sidebar-slide] { transition: transform 240ms cubic-bezier(.22, .75, .25, 1); }
}`;

export function SidebarModeSlide({ showAgent, agent, workbench }: SidebarModeSlideProps) {
  const active = useRetainedPanelActive();
  const track = useRef<HTMLDivElement>(null);
  const target = showAgent ? "agent" : "workbench";
  const [mounted, setMounted] = useState<"agent" | "workbench" | "both">(target);
  const moving = active && mounted !== target;

  // CSS reverses from the current presentation position, including on resize. Keep both
  // pages mounted only for the lifetime of that transition, never for a guessed timeout.
  useLayoutEffect(() => {
    const animation = moving && track.current?.getAnimations()[0];
    if (!animation) {
      setMounted(target);
      return;
    }
    setMounted("both");
    let current = true;
    const settle = () => {
      if (current) setMounted(target);
    };
    void animation.finished.then(settle, settle);
    return () => {
      current = false;
    };
  }, [moving, target]);

  return (
    <div style={viewport}>
      <style>{motion}</style>
      <div
        ref={track}
        data-sidebar-slide={moving || undefined}
        style={showAgent ? showAgentStyle : showWorkbenchStyle}
      >
        <div style={agentPage} inert={!showAgent} aria-hidden={!showAgent}>
          <RetainedPanelActivity active={showAgent}>
            {(showAgent || moving) && agent}
          </RetainedPanelActivity>
        </div>
        <div style={page} inert={showAgent} aria-hidden={showAgent}>
          <RetainedPanelActivity active={!showAgent}>
            {(!showAgent || moving) && workbench}
          </RetainedPanelActivity>
        </div>
      </div>
    </div>
  );
}
