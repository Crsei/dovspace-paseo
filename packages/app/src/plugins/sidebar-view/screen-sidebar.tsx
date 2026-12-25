import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { isWeb } from "@/constants/platform";
import { SidebarModeSlide } from "./mode-slide";

const Slot = createContext<{
  visible: boolean;
  target: HTMLDivElement | null;
  setTarget(target: HTMLDivElement | null): void;
  occupied: boolean;
  setOccupied(value: boolean): void;
} | null>(null);

// The screen and sidebar live in different branches of the same window. A portal
// preserves the screen's installation, host, subscriptions and private draft context.
export function ScreenSidebarProvider({
  available,
  visible,
  children,
}: {
  available: boolean;
  visible: boolean;
  children: ReactNode;
}) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const [occupied, setOccupied] = useState(false);
  const value = useMemo(
    () => (isWeb && available ? { visible, target, setTarget, occupied, setOccupied } : null),
    [available, visible, target, occupied],
  );
  return <Slot.Provider value={value}>{children}</Slot.Provider>;
}

function ScreenSidebar({ children }: { children: ReactNode }) {
  const slot = useContext(Slot);
  const setOccupied = slot?.setOccupied;
  useLayoutEffect(() => {
    setOccupied?.(true);
    return () => setOccupied?.(false);
  }, [setOccupied]);
  return isWeb && slot?.target ? createPortal(children, slot.target) : null;
}

export function useScreenSidebar(focused: boolean) {
  const slot = useContext(Slot);
  return {
    Sidebar: focused && slot?.target ? ScreenSidebar : undefined,
    collapsed: focused && slot?.occupied && !slot.visible,
  };
}

export function ScreenSidebarFrame({
  children,
  browsing,
}: {
  children: ReactNode;
  browsing: boolean;
}) {
  const slot = useContext(Slot);
  const setTarget = slot?.setTarget;
  const target = useMemo(
    () =>
      isWeb && setTarget ? (
        <div ref={setTarget} data-screen-sidebar="" style={targetStyle} />
      ) : null,
    [setTarget],
  );
  if (!slot) return children;
  return (
    <SidebarModeSlide
      showLeft={!slot.occupied || browsing}
      left={children}
      keepRightMounted
      right={target}
    />
  );
}

const targetStyle = { display: "flex", flexDirection: "column", minHeight: 0, flex: 1 } as const;
