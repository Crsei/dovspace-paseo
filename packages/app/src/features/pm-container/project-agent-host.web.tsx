import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { ProjectAgentConversation } from "./project-agent-conversation";

// Versioned with PM's ProjectDraftAgent. Only the trusted, handshaken iframe document
// is listened to. The slot exposes draft edits, never a daemon client or PM credentials.
const CONNECT = "pm:project-draft-agent:v1";
const HOST_READY = "paseo:project-draft-agent:ready";
interface DraftBinding {
  signal: AbortSignal;
  productChange?: boolean;
  homeLayout?: boolean;
  en: boolean;
  getDraftContext: () => string;
  onReply: (text: string, turn: string) => void;
  onHide: () => void;
}
interface BoundSlot {
  element: HTMLElement;
  binding: DraftBinding;
  key: number;
}

export function ProjectAgentHost({ frameDocument }: { frameDocument: Document }) {
  const [slot, setSlot] = useState<BoundSlot | null>(null);
  useLayoutEffect(() => {
    const connect = (event: Event) => {
      const element = event.target as HTMLElement | null;
      const binding = (event as CustomEvent<DraftBinding>).detail;
      if (
        element?.nodeType !== 1 ||
        element.ownerDocument !== frameDocument ||
        !element.isConnected ||
        !binding?.signal ||
        binding.signal.aborted ||
        typeof binding.getDraftContext !== "function" ||
        typeof binding.onReply !== "function" ||
        typeof binding.onHide !== "function"
      )
        return;
      event.preventDefault();
      setSlot((old) =>
        old?.binding === binding ? old : { element, binding, key: (old?.key ?? 0) + 1 },
      );
    };
    frameDocument.addEventListener(CONNECT, connect);
    frameDocument.dispatchEvent(new Event(HOST_READY));
    return () => frameDocument.removeEventListener(CONNECT, connect);
  }, [frameDocument]);
  useLayoutEffect(() => {
    if (!slot) return;
    const close = () => setSlot((current) => (current === slot ? null : current));
    if (slot.binding.signal.aborted) {
      close();
      return;
    }
    slot.binding.signal.addEventListener("abort", close, { once: true });
    return () => slot.binding.signal.removeEventListener("abort", close);
  }, [slot]);
  if (!slot || slot.element.ownerDocument !== frameDocument || slot.binding.signal.aborted)
    return null;
  return <AnchoredConversation key={slot.key} slot={slot} />;
}

const overlayStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  overflow: "hidden",
  pointerEvents: "none",
};
const sentinelStyle: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  opacity: 0,
};
const surfaceStyle: CSSProperties = {
  flex: 1,
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
};
interface SlotBox {
  left: number;
  top: number;
  width: number;
  height: number;
  visible: boolean;
}

function AnchoredConversation({ slot: { element, binding } }: { slot: BoundSlot }) {
  const overlay = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const returningFocus = useRef(false);
  const [box, setBox] = useState<SlotBox | null>(null);
  useLayoutEffect(() => {
    const doc = element.ownerDocument;
    const view = doc.defaultView;
    const frame = view?.frameElement;
    const root = overlay.current;
    if (!view || !frame || !root) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const rect = element.getBoundingClientRect();
      const frameRect = frame.getBoundingClientRect();
      const origin = root.getBoundingClientRect();
      const left = frameRect.left - origin.left + rect.left;
      const top = frameRect.top - origin.top + rect.top;
      const x = (Math.max(0, rect.left) + Math.min(view.innerWidth, rect.right)) / 2;
      const y = (Math.max(0, rect.top) + Math.min(view.innerHeight, rect.bottom)) / 2;
      const visible =
        rect.width > 0 && rect.height > 0 && element.contains(doc.elementFromPoint(x, y));
      setBox((old) =>
        old &&
        old.left === left &&
        old.top === top &&
        old.width === rect.width &&
        old.height === rect.height &&
        old.visible === visible
          ? old
          : { left, top, width: rect.width, height: rect.height, visible },
      );
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    observer.observe(frame);
    observer.observe(root);
    doc.addEventListener("scroll", schedule, true);
    doc.addEventListener("toggle", schedule, true);
    window.addEventListener("resize", schedule);
    const enterConversation = () => {
      if (!returningFocus.current)
        surface.current
          ?.querySelector<HTMLElement>(
            'textarea:not(:disabled), [contenteditable="true"], button:not(:disabled), [role="button"][tabindex="0"]',
          )
          ?.focus();
    };
    element.addEventListener("focus", enterConversation);
    measure();
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      doc.removeEventListener("scroll", schedule, true);
      doc.removeEventListener("toggle", schedule, true);
      window.removeEventListener("resize", schedule);
      element.removeEventListener("focus", enterConversation);
    };
  }, [element]);
  const returnToDialog = useCallback(() => {
    returningFocus.current = true;
    element.focus({ preventScroll: true });
    returningFocus.current = false;
  }, [element]);
  const hideOnEscape = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
      event.stopPropagation();
      binding.onHide();
    },
    [binding],
  );
  const positionedStyle = useMemo<CSSProperties | undefined>(
    () =>
      (box && {
        position: "absolute",
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        display: box.visible ? "flex" : "none",
        flexDirection: "column",
        overflow: "hidden",
        pointerEvents: "auto",
      }) ||
      undefined,
    [box],
  );
  const roleLabel = binding.en ? "Project drafting Agent" : "项目起草 Agent";
  const layoutLabel = binding.en ? "Home layout Agent" : "首页排版 Agent";
  const partnerLabel = binding.en ? "Product partner" : "产品伙伴";
  const draftLabel = binding.productChange ? partnerLabel : roleLabel;
  return (
    <div ref={overlay} style={overlayStyle}>
      {box && (
        <div style={positionedStyle} onKeyDown={hideOnEscape}>
          <span tabIndex={0} style={sentinelStyle} onFocus={returnToDialog} />
          <div
            ref={surface}
            role="region"
            aria-label={binding.homeLayout ? layoutLabel : draftLabel}
            style={surfaceStyle}
          >
            <ProjectAgentConversation
              visible={box.visible}
              productChange={binding.productChange === true}
              homeLayout={binding.homeLayout === true}
              en={binding.en}
              getDraftContext={binding.getDraftContext}
              onReply={binding.onReply}
              onHide={binding.onHide}
            />
          </div>
          <span tabIndex={0} style={sentinelStyle} onFocus={returnToDialog} />
        </div>
      )}
    </div>
  );
}
