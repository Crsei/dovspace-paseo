import { useStableEvent } from "@/hooks/use-stable-event";
import type { View } from "./desktop";
import {
  createContext,
  useContext,
  useId,
  useRef,
  type CSSProperties,
  type Dispatch,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  BarChart3,
  Cast,
  ChevronRight,
  Copy,
  Ellipsis,
  Film,
  FolderPlus,
  Grip,
  LayoutDashboard,
  Link2,
  Maximize2,
  Minus,
  Monitor,
  PanelsTopLeft,
  Pause,
  Play,
  Plus,
  Square,
  X,
} from "lucide-react";
import {
  type Action,
  type App,
  type Desk,
  type Pane,
  type Placement,
  type Rect,
  type Stage,
  ancestors,
  isApplication,
  origin,
  suspended,
} from "./desktop";
import { Content } from "./content.web";
import type { Catalog } from "./catalog";

export const apps = {
  workbench: { label: "工作台", Icon: LayoutDashboard },
  story: { label: "故事板", Icon: Film },
  chart: { label: "进度图", Icon: BarChart3 },
};
export const appKeys: App[] = ["workbench", "story", "chart"];
export type Popup =
  | { kind: "desk" | "window" | "project" | "follow" | "close"; id: string }
  | { kind: "help" | "history" | "exit" | "refresh" };
export interface Controls {
  stage: Stage;
  catalog: Catalog;
  send: Dispatch<Action>;
  open: (path: string) => void;
  menu: (popup: Popup) => void;
}
export const StageContext = createContext<Controls | null>(null);
export function useStage() {
  return useContext(StageContext)!;
}
export function Tool({
  label,
  children,
  onClick,
  disabled,
  test,
  primary = false,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  test?: string;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      className={primary ? "ds-primary" : "ds-tool"}
      title={label}
      aria-label={label}
      data-testid={test}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function icon(win: Pane) {
  if (win.kind === "desktop") return Monitor;
  return win.kind === "projection" ? Cast : apps[win.kind].Icon;
}
export function paneTitle(stage: Stage, win: Pane) {
  if (win.kind === "desktop") return stage.tree[win.child].name;
  if (win.kind === "projection") {
    const source = origin(stage.tree, win.id);
    return source ? `${apps[source.win.kind].label} · 来自${source.desk.name}` : "投送已结束";
  }
  return apps[win.kind].label;
}
function position(win: Pane): CSSProperties {
  if (win.placement === "full") return { inset: 0 };
  if (win.placement === "left" || win.placement === "right")
    return { top: 0, bottom: 0, width: "calc(50% - 6px)", [win.placement]: 0 };
  const { x, y, width, height } = win.rect;
  return { left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%` };
}
function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(n, max));
}
interface Gesture {
  pointer: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rect: Rect;
  resize: boolean;
  last?: Rect;
  snap?: Placement;
}
function useFrameGesture(win: Pane, disabled: boolean) {
  const { send } = useStage();
  const ref = useRef<HTMLElement>(null);
  const drag = useRef<Gesture | null>(null);
  function begin(event: PointerEvent<HTMLElement>, resize: boolean) {
    const container = ref.current?.parentElement;
    if (
      disabled ||
      !container ||
      !ref.current ||
      event.button !== 0 ||
      !event.isPrimary ||
      (event.target as HTMLElement).closest("button")
    )
      return;
    const rect = ref.current.getBoundingClientRect();
    const area = container.getBoundingClientRect();
    if (!area.width || !area.height) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointer: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      width: area.width,
      height: area.height,
      resize,
      rect: {
        x: (100 * (rect.left - area.left)) / area.width,
        y: (100 * (rect.top - area.top)) / area.height,
        width: (100 * rect.width) / area.width,
        height: (100 * rect.height) / area.height,
      },
    };
  }
  function move(event: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || event.pointerId !== d.pointer || !ref.current) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.last && Math.abs(dx) + Math.abs(dy) < 4) return;
    const area = ref.current.parentElement!.getBoundingClientRect();
    const r = { ...d.rect };
    if (d.resize) {
      r.width = clamp(
        r.width + (100 * dx) / d.width,
        Math.min(100 - r.x, 32000 / d.width),
        100 - r.x,
      );
      r.height = clamp(
        r.height + (100 * dy) / d.height,
        Math.min(100 - r.y, 22500 / d.height),
        100 - r.y,
      );
    } else {
      if (r.width > 99) {
        r.width = 80;
        r.height = 82;
        r.x = clamp((100 * (d.x - area.left)) / d.width - r.width / 2, 0, 100 - r.width);
      }
      r.x = clamp(r.x + (100 * dx) / d.width, 0, 100 - r.width);
      r.y = clamp(r.y + (100 * dy) / d.height, 0, 100 - r.height);
      if (event.clientX <= area.left + 12) d.snap = "left";
      else if (event.clientX >= area.right - 12) d.snap = "right";
      else d.snap = event.clientY < area.top + 8 ? "full" : undefined;
    }
    d.last = r;
    send({ type: "move", id: win.id, rect: r });
  }
  function end(event: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (d?.pointer !== event.pointerId) return;
    drag.current = null;
    if (d.snap && d.last && event.type === "pointerup")
      send({ type: "move", id: win.id, rect: d.last, snap: d.snap });
  }
  return {
    ref,
    events: (resize: boolean) => ({
      onPointerDown: (e: PointerEvent<HTMLElement>) => begin(e, resize),
      onPointerMove: move,
      onPointerUp: end,
      onPointerCancel: end,
      onLostPointerCapture: end,
    }),
  };
}
function PaneWindow({ desk, win, top, z }: { desk: Desk; win: Pane; top: boolean; z: number }) {
  const { stage, send, open, menu, catalog } = useStage();
  const title = paneTitle(stage, win);
  const Icon = icon(win);
  const id = useId();
  const child = win.kind === "desktop" ? stage.tree[win.child] : null;
  const source = origin(stage.tree, win.id);
  const lock = suspended(stage.tree, desk.id);
  const frozen = source ? suspended(stage.tree, source.desk.id) : undefined;
  const { ref, events } = useFrameGesture(win, !!lock);
  const full = win.placement === "full";
  const focus = useStableEvent(() => {
    if (!top && !lock) send({ type: "frame", id: win.id, command: "focus" });
  });
  const maximize = useStableEvent(() => {
    send({ type: "frame", id: win.id, command: full ? "normal" : "full" });
  });
  const placement = position(win);
  placement.zIndex = z;
  function closeLabel() {
    if (child) return "关闭子桌面";
    return win.kind === "projection" ? "取消投送" : "关闭窗口";
  }
  function sourceAttributes() {
    if (win.kind !== "projection" || !source) return {};
    return {
      "data-source-window-id": win.source,
      "data-source-system-id": source.desk.id,
      "data-source-app-id": source.win.kind,
    };
  }
  const doubleClick = useStableEvent((e: React.MouseEvent<HTMLElement>) => {
    if (!(e.target as HTMLElement).closest("button")) maximize();
  });
  const enterChild = useStableEvent(() => {
    if (child) send({ type: "enter", desk: child.id });
  });
  const pauseChild = useStableEvent(() => {
    if (child) send({ type: "pause", desk: child.id });
  });
  const project = useStableEvent(() => menu({ kind: "project", id: win.id }));
  const showSource = useStableEvent(() => {
    if (!source) return;
    send({ type: "enter", desk: source.desk.id });
    send({ type: "frame", id: source.win.id, command: "focus" });
  });
  const windowMenu = useStableEvent(() => menu({ kind: "window", id: win.id }));
  const minimize = useStableEvent(() => send({ type: "frame", id: win.id, command: "minimize" }));
  const closeWindow = useStableEvent(() =>
    child
      ? menu({ kind: "close", id: win.id })
      : send({ type: "frame", id: win.id, command: "close" }),
  );
  const update = useStableEvent((patch: Partial<Omit<View, "follow">>) =>
    send({ type: "view", id: win.id, patch }),
  );
  const resume = useStableEvent(() => {
    if (frozen) send({ type: "pause", desk: frozen.id });
  });
  return (
    <section
      ref={ref}
      data-testid="app-window"
      aria-labelledby={id}
      data-system-id={desk.id}
      data-window-id={win.id}
      data-app-id={win.kind}
      {...sourceAttributes()}
      data-top={top}
      data-placement={win.placement}
      className={`ds-window ${child ? "ds-host" : ""}`}
      style={placement}
      onPointerDownCapture={focus}
      onFocusCapture={focus}
    >
      <div
        className="ds-titlebar"
        data-testid="window-titlebar"
        {...events(false)}
        onDoubleClick={doubleClick}
      >
        <Icon />
        <span className="ds-window-title" id={id} title={title}>
          {title}
        </span>
        {source?.win.view.follow && <Link2 className="ds-linked" aria-label="数据跟随中" />}
        {child && (
          <>
            <Tool label={`进入${child.name}`} test="system-enter" onClick={enterChild}>
              <ArrowUpRight />
            </Tool>
            <Tool
              label={child.paused ? "继续子桌面" : "暂停子桌面"}
              test={child.paused ? "system-resume" : "system-pause"}
              disabled={!!lock}
              onClick={pauseChild}
            >
              {child.paused ? <Play /> : <Pause />}
            </Tool>
          </>
        )}
        {isApplication(win) && desk.parent && (
          <button
            type="button"
            title="投送到上层桌面"
            data-testid="window-project"
            disabled={!!lock}
            onClick={project}
          >
            <Cast />
            投送
          </button>
        )}
        {win.kind === "projection" && (
          <Tool label="进入来源桌面" test="projection-source" onClick={showSource}>
            <ArrowUpRight />
          </Tool>
        )}
        <Tool label="窗口选项" test="window-menu" onClick={windowMenu}>
          <Ellipsis />
        </Tool>
        <Tool label="最小化" disabled={!!lock} test="window-minimize" onClick={minimize}>
          <Minus />
        </Tool>
        <Tool
          label={full ? "还原窗口" : "最大化"}
          disabled={!!lock}
          test="window-maximize"
          onClick={maximize}
        >
          {full ? <Copy /> : <Square />}
        </Tool>
        <Tool label={closeLabel()} disabled={!!lock} test="window-close" onClick={closeWindow}>
          <X />
        </Tool>
      </div>
      {child && <Desktop desk={child} />}
      {source && (
        <div className="ds-body">
          <div className="ds-inset" inert={!!frozen}>
            <Content app={source.win} catalog={catalog} onOpen={open} update={update} />
          </div>
          {frozen && (
            <div className="ds-paused">
              <span>
                <Pause />
                {frozen.name}已暂停
              </span>
              <button type="button" onClick={resume}>
                继续
              </button>
            </div>
          )}
        </div>
      )}
      {!full && !lock && (
        <div className="ds-grip" data-testid="window-resize" {...events(true)}>
          <Grip />
        </div>
      )}
    </section>
  );
}
export function currentScene(stage: Stage, desk: Desk, defaultScene: string) {
  for (let i = desk.windows.length - 1; i >= 0; i--) {
    const win = desk.windows[i];
    if (win.minimized || win.kind === "desktop") continue;
    const source = origin(stage.tree, win.id);
    if (source) return source.win.view.scene;
  }
  return defaultScene;
}
export function Desktop({ desk }: { desk: Desk }) {
  const { stage, catalog, send, menu } = useStage();
  const lock = suspended(stage.tree, desk.id);
  const top = desk.windows.findLast((w) => !w.minimized);
  const nested = desk.id !== stage.active;
  const branch = useStableEvent(() => {
    send({
      type: "branch",
      desk: desk.id,
      app: "story",
      scene: currentScene(stage, desk, catalog.first),
    });
  });
  const launchApp = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    send({
      type: "launch",
      app: e.currentTarget.value as App,
      scene: catalog.first,
      desk: desk.id,
    }),
  );
  const manageDesk = useStableEvent(() => menu({ kind: "desk", id: desk.id }));
  const enterDesk = useStableEvent(() => send({ type: "enter", desk: desk.id }));
  const switchWindow = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    send({
      type: "frame",
      id: e.currentTarget.value,
      command: top?.id === e.currentTarget.value ? "minimize" : "focus",
    }),
  );
  const setRate = useStableEvent((e: React.ChangeEvent<HTMLSelectElement>) =>
    send({ type: "rate", desk: desk.id, rate: Number(e.target.value) }),
  );
  const togglePaused = useStableEvent(() => send({ type: "pause", desk: lock?.id ?? desk.id }));
  return (
    <div
      className={`ds-desktop ${nested ? "ds-embedded" : ""}`}
      data-testid="os-desktop"
      data-system-id={desk.id}
    >
      <div className="ds-area">
        {!top && (
          <div className="ds-empty">
            <PanelsTopLeft />
            <strong>{desk.name}</strong>
            <span>{lock ? `${lock.name}已暂停` : "打开视图，或从底部恢复窗口。"}</span>
            <div className="ds-row">
              {appKeys.map((key) => {
                const { Icon, label } = apps[key];
                return (
                  <button type="button" key={key} disabled={!!lock} value={key} onClick={launchApp}>
                    <Icon />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {/* Raise with z-index, never by moving the DOM beneath an active pointer. */}
        {desk.windows
          .map((win, z) => ({ win, z }))
          .sort((a, b) => a.win.id.localeCompare(b.win.id))
          .map(
            ({ win, z }) =>
              !win.minimized && (
                <PaneWindow key={win.id} desk={desk} win={win} z={z} top={win === top} />
              ),
          )}
      </div>
      <div className="ds-dock">
        <Tool label={`管理${desk.name}`} test="start-toggle" onClick={manageDesk}>
          <PanelsTopLeft />
        </Tool>
        <button
          type="button"
          className="ds-dock-name"
          onClick={enterDesk}
          title={ancestors(stage.tree, desk.id)
            .map((d) => d.name)
            .join(" / ")}
        >
          <span className={lock ? "ds-dot ds-warn" : "ds-dot ds-ok"} />
          {desk.name}
          {nested && <ChevronRight />}
        </button>
        <div className="ds-running">
          {desk.windows.map((win) => {
            const Icon = icon(win);
            const title = paneTitle(stage, win);
            return (
              <button
                type="button"
                key={win.id}
                data-testid="taskbar-item"
                data-window-id={win.id}
                disabled={!!lock}
                title={title}
                aria-label={title}
                aria-pressed={top === win}
                value={win.id}
                onClick={switchWindow}
              >
                <Icon />
                <span>{title}</span>
              </button>
            );
          })}
        </div>
        <Tool label="新建子桌面" test="system-new" disabled={!!lock} onClick={branch}>
          <FolderPlus />
        </Tool>
        {nested && (
          <Tool label="在此打开更多视图" onClick={manageDesk}>
            <Plus />
          </Tool>
        )}
        {nested && (
          <Tool label="聚焦此桌面" onClick={enterDesk}>
            <Maximize2 />
          </Tool>
        )}
        {!nested && (
          <>
            <select
              title="桌面播放速率"
              aria-label="桌面播放速率"
              data-testid="system-rate"
              value={desk.rate}
              onChange={setRate}
              disabled={!!desk.parent && !!suspended(stage.tree, desk.parent)}
            >
              {[0.5, 1, 1.5, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <Tool
              label={lock ? `继续${lock.name}` : "暂停此桌面"}
              test={lock ? "system-resume" : "system-pause"}
              onClick={togglePaused}
            >
              {lock ? <Play /> : <Pause />}
            </Tool>
          </>
        )}
      </div>
    </div>
  );
}
