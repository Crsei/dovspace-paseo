import { useStableEvent } from "@/hooks/use-stable-event";
import type { App } from "./desktop";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { QueryClient } from "@tanstack/react-query";
import { useFetchQuery } from "@/data/query";
import {
  Camera,
  Cast,
  ChevronRight,
  CircleHelp,
  Ellipsis,
  Expand,
  FolderPlus,
  History,
  Layers,
  Minimize,
  Monitor,
  PanelLeft,
  Pause,
  RefreshCw,
  X,
} from "lucide-react";
import { type Catalog, type Target, readAccess, readCatalog } from "./catalog";
import {
  ancestors,
  createStage,
  reduceStage,
  rootId,
  suspended,
  type Action,
  type Desk,
  type Stage,
} from "./desktop";
import {
  appKeys,
  apps,
  currentScene,
  Desktop,
  StageContext,
  Tool,
  useStage,
  type Popup,
} from "./windows.web";
import { StageMenu } from "./controls.web";
import "./presentation.css";

interface StageProps {
  target: Target;
  onExit: () => void;
  onOpen: (path: string) => void;
  login?: string;
  style?: CSSProperties;
  scheme?: string;
}
function Navigator({ desk }: { desk: Desk }) {
  const { stage, send, menu } = useStage();
  const children = desk.windows.filter((w) => w.kind === "desktop");
  const lock = suspended(stage.tree, desk.id);
  const selectDesk = useStableEvent(() => send({ type: "enter", desk: desk.id }));
  const manageDesk = useStableEvent(() => menu({ kind: "desk", id: desk.id }));
  return (
    <div className="ds-tree-group">
      <div className="ds-tree-row" data-selected={stage.active === desk.id}>
        <button
          type="button"
          title={desk.name}
          data-testid="tree-desk"
          data-system-id={desk.id}
          aria-current={stage.active === desk.id ? "page" : undefined}
          onClick={selectDesk}
        >
          {lock ? <Pause /> : <Monitor />}
          <span>{desk.name}</span>
        </button>
        <Tool label={`管理${desk.name}`} test="tree-menu" onClick={manageDesk}>
          <Ellipsis />
        </Tool>
      </div>
      {children.length > 0 && (
        <div className="ds-tree-children">
          {children.map((w) => (
            <Navigator key={w.id} desk={stage.tree[w.child]} />
          ))}
        </div>
      )}
    </div>
  );
}
function Surface({
  catalog,
  target,
  stage,
  send,
  exit,
  busy,
}: {
  catalog: Catalog;
  target: Target;
  stage: Stage;
  send: (a: Action) => void;
  exit: () => void;
  busy: boolean;
}) {
  const { menu } = useStage();
  const [sidebar, setSidebar] = useState(() => window.innerWidth > 1140);
  useEffect(() => {
    const size = window.matchMedia("(min-width: 1141px)");
    function resize() {
      setSidebar(size.matches);
    }
    size.addEventListener("change", resize);
    return () => size.removeEventListener("change", resize);
  }, []);
  const [expanded, setExpanded] = useState(false);
  const current = stage.tree[stage.active];
  const path = ancestors(stage.tree, current.id);
  const freeze = suspended(stage.tree, current.id);
  const scene = currentScene(stage, current, catalog.first);
  const projected = Object.values(stage.tree).flatMap((d) =>
    d.windows.filter((w) => w.kind === "projection").map((w) => ({ d, w })),
  );
  useEffect(() => {
    function change() {
      setExpanded(!!document.fullscreenElement);
    }
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);
  const toggleSidebar = useStableEvent(() => setSidebar(!sidebar));
  const launchApp = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    send({ type: "launch", desk: current.id, scene, app: e.currentTarget.value as App }),
  );
  const showHistory = useStableEvent(() => menu({ kind: "history" }));
  const showHelp = useStableEvent(() => menu({ kind: "help" }));
  const toggleFullscreen = useStableEvent(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen();
  });
  const branch = useStableEvent(() =>
    send({ type: "branch", desk: current.id, app: "story", scene }),
  );
  const focusProjection = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) => {
    const selected = projected.find(({ w }) => w.id === e.currentTarget.value);
    if (!selected) return;
    send({ type: "enter", desk: selected.d.id });
    send({ type: "frame", id: selected.w.id, command: "focus" });
  });
  const capture = useStableEvent(() => send({ type: "capture", desk: current.id, at: Date.now() }));
  const showRefresh = useStableEvent(() => menu({ kind: "refresh" }));
  const enterAncestor = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    send({ type: "enter", desk: e.currentTarget.value }),
  );
  const step = useStableEvent(() => send({ type: "step", desk: current.id }));
  const manageCurrent = useStableEvent(() => menu({ kind: "desk", id: current.id }));
  const dismiss = useStableEvent(() => send({ type: "dismiss" }));
  return (
    <>
      <header className="ds-topbar">
        <div className="ds-brand">
          <Tool label="切换桌面目录" onClick={toggleSidebar}>
            <PanelLeft />
          </Tool>
          <span className="ds-brandmark">
            <Layers />
          </span>
          <strong>展示空间</strong>
          <span className="ds-slash">/</span>
          <span title={catalog.name} className="ds-project-name">
            {catalog.name}
          </span>
        </div>
        <nav className="ds-launch" aria-label="打开视图">
          {appKeys.map((key) => {
            const { Icon, label } = apps[key];
            return (
              <button
                type="button"
                key={key}
                disabled={!!freeze}
                data-testid={`new-${key}`}
                title={`打开${label}`}
                value={key}
                onClick={launchApp}
              >
                <Icon />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
        <div className="ds-utility">
          <Tool label="快照与分叉" test="snapshots" onClick={showHistory}>
            <History />
          </Tool>
          <Tool label="使用说明" test="stage-help" onClick={showHelp}>
            <CircleHelp />
          </Tool>
          {document.fullscreenEnabled && (
            <Tool label={expanded ? "退出全屏" : "全屏展示"} onClick={toggleFullscreen}>
              {expanded ? <Minimize /> : <Expand />}
            </Tool>
          )}
          <Tool label="退出展示" test="stage-exit" onClick={exit}>
            <X />
          </Tool>
        </div>
      </header>
      <div className="ds-shell">
        {sidebar && (
          <aside className="ds-sidebar">
            <div className="ds-section-label">
              <span>桌面目录</span>
              <span>{Object.keys(stage.tree).length}</span>
            </div>
            <div className="ds-scroll-tree">
              <Navigator desk={stage.tree[rootId]} />
            </div>
            <button
              type="button"
              className="ds-add"
              data-testid="add-branch"
              disabled={!!freeze}
              onClick={branch}
            >
              <FolderPlus />
              新建子桌面
            </button>
            {projected.length > 0 && (
              <>
                <div className="ds-section-label">
                  <span>投送中</span>
                  <span>{projected.length}</span>
                </div>
                {projected.map(({ d, w }) => (
                  <button
                    type="button"
                    className="ds-cast-row"
                    key={w.id}
                    value={w.id}
                    onClick={focusProjection}
                  >
                    <Cast />
                    {d.name} · {w.id}
                  </button>
                ))}
              </>
            )}
            <div className="ds-section-label">
              <span>本次展示</span>
            </div>
            <button type="button" data-testid="stage-capture" onClick={capture}>
              <Camera />
              保存快照
            </button>
            <button type="button" onClick={showHistory}>
              <History />
              快照与分叉 <small>{stage.snapshots.length}</small>
            </button>
            <div className="ds-binding">
              <div>
                <span className="ds-dot ds-ok" />
                {target.projectId} · 只读
              </div>
              <small>
                {catalog.tasks.length} 项任务 ·{" "}
                {catalog.scenes.filter((s) => s.type === "display").length} 份成果
              </small>
              <button
                type="button"
                data-testid="refresh-catalog"
                disabled={busy}
                onClick={showRefresh}
              >
                <RefreshCw />
                {busy ? "读取中…" : "重新读取"}
              </button>
            </div>
          </aside>
        )}
        <main className="ds-main">
          <div className="ds-path">
            <div className="ds-crumbs">
              {path.map((d, i) => (
                <div key={d.id}>
                  {i > 0 && <ChevronRight />}
                  <button
                    type="button"
                    aria-current={d === current ? "page" : undefined}
                    data-testid="breadcrumb"
                    data-system-id={d.id}
                    value={d.id}
                    onClick={enterAncestor}
                  >
                    {d.name}
                  </button>
                </div>
              ))}
            </div>
            <span className="ds-muted">
              {freeze ? `${freeze.name}已暂停` : `第 ${path.length} 层`}
            </span>
            {freeze?.id === current.id && (
              <button type="button" data-testid="step-here" onClick={step}>
                单步 1 秒
              </button>
            )}
            {catalog.tasks.length < catalog.totalTasks && (
              <span data-testid="catalog-progress" className="ds-muted" role="status">
                正在读取其余成果 · 已加载 {catalog.tasks.length}/{catalog.totalTasks} 项任务
              </span>
            )}
            {catalog.scoped && (
              <span className="ds-query" title={target.query}>
                故事范围：{target.query}
              </span>
            )}
            <Tool label="此桌面选项" test="current-menu" onClick={manageCurrent}>
              <Ellipsis />
            </Tool>
          </div>
          {catalog.missing && (
            <p role="status" className="ds-warning">
              未找到指定版本或筛选结果。当前显示可访问的其他内容。
            </p>
          )}
          <Desktop key={current.id} desk={current} />
        </main>
      </div>
      {stage.notice && (
        <div className="ds-notice" role="status">
          {stage.notice}
          <Tool label="关闭提示" onClick={dismiss}>
            <X />
          </Tool>
        </div>
      )}
    </>
  );
}
function Session({
  target,
  catalog,
  onExit,
  onOpen,
  busy,
  refresh,
  dialog,
}: {
  target: Target;
  catalog: Catalog;
  busy: boolean;
  refresh: () => void;
  dialog: HTMLDialogElement | null;
  onExit: () => void;
  onOpen: (path: string) => void;
}) {
  const [stage, send] = useReducer(
    (s: Stage, a: Action) => reduceStage(s, a, catalog.order),
    null,
    () => createStage(target.page, catalog.first),
  );
  const [popup, menu] = useState<Popup | null>(null);
  const running = Object.values(stage.tree).some(
    (d) =>
      d.windows.some((w) => w.kind === "story" && w.view.playing) && !suspended(stage.tree, d.id),
  );
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => send({ type: "tick", seconds: 1 }), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  useEffect(() => {
    if (!stage.notice) return;
    const timer = window.setTimeout(() => send({ type: "dismiss" }), 4500);
    return () => window.clearTimeout(timer);
  }, [stage.notice]);
  const exit = useStableEvent(() => {
    if (stage.snapshots.length) menu({ kind: "exit" });
    else onExit();
  });
  useEffect(() => {
    if (!dialog) return;
    function cancel(e: Event) {
      e.preventDefault();
      const parent = stage.tree[stage.active].parent;
      if (popup) menu(null);
      else if (parent) send({ type: "enter", desk: parent });
      else if (stage.snapshots.length) menu({ kind: "exit" });
      else onExit();
    }
    dialog.addEventListener("cancel", cancel);
    return () => dialog.removeEventListener("cancel", cancel);
  }, [dialog, stage.active, stage.tree, stage.snapshots.length, popup, onExit]);
  const context = useMemo(
    () => ({ stage, send, menu, catalog, open: onOpen }),
    [stage, catalog, onOpen],
  );
  const closeMenu = useStableEvent(() => menu(null));
  return (
    <StageContext.Provider value={context}>
      <Surface
        stage={stage}
        send={send}
        target={target}
        catalog={catalog}
        busy={busy}
        exit={exit}
      />
      {popup && <StageMenu popup={popup} close={closeMenu} exit={onExit} refresh={refresh} />}
    </StageContext.Provider>
  );
}

export function ProjectStage({ target, onExit, onOpen, style, login, scheme }: StageProps) {
  // Keep the presentation out of the host's persisted query cache, including on logout.
  const [client] = useState(() => new QueryClient());
  const ref = useRef<HTMLDialogElement>(null);
  const key = useId();
  const access = useFetchQuery(
    {
      dataShape: "value",
      staleTimeMs: 0,
      queryKey: [key, "scope", target.workspaceId, target.projectId],
      queryFn: ({ signal }) => readAccess(target, signal),
      retry: false,
      gcTime: 0,
      refetchInterval: 30000,
    },
    client,
  );
  const actor = access.data?.actor;
  const data = useFetchQuery(
    {
      dataShape: "value",
      staleTimeMs: 0,
      queryKey: [key, "scene", target, actor, access.data?.version],
      queryFn: ({ signal, queryKey }) => {
        // Show the first authorized group while paging, never replace a complete
        // catalog with a partial one during a manual refresh.
        const preview = client.getQueryData(queryKey)
          ? null
          : (value: Catalog) => client.setQueryData(queryKey, value);
        return readCatalog(target, access.data!, signal, preview);
      },
      enabled: !!actor && !access.isError,
      retry: false,
      gcTime: 0,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
    client,
  );
  useLayoutEffect(() => {
    const element = ref.current!;
    element.showModal();
    return () => {
      element.close();
      client.clear();
    };
  }, [client]);
  const { refetch } = access;
  useEffect(() => {
    function checkScope(e: Event) {
      if (actor && (e as CustomEvent).detail?.actorId !== actor) onExit();
      else void refetch();
    }
    function visible() {
      if (!document.hidden) void refetch();
    }
    function workspaceChanged(event: Event) {
      // The sidebar can finish resolving this same workspace after the reader opens.
      if ((event as CustomEvent).detail?.workspaceId !== target.workspaceId) onExit();
      else void refetch();
    }
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pm-session-changed", checkScope);
    window.addEventListener("pm-session-cleared", onExit);
    window.addEventListener("pm-workspace-changed", workspaceChanged);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pm-session-changed", checkScope);
      window.removeEventListener("pm-session-cleared", onExit);
      window.removeEventListener("pm-workspace-changed", workspaceChanged);
    };
  }, [actor, onExit, refetch, target.workspaceId]);
  const failed = access.isError || data.isError;
  const ready = !failed && !!data.data && data.data.actor === actor;
  const cancel = useStableEvent((e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    if (!ready) onExit();
  });
  const reload = useStableEvent(() => void data.refetch());
  const retry = useStableEvent(() => void (access.isError ? access.refetch() : data.refetch()));
  return (
    <dialog
      ref={ref}
      style={style}
      data-scheme={scheme}
      className="ds-root"
      aria-label="项目展示空间"
      data-testid="project-stage"
      onCancel={cancel}
    >
      {ready ? (
        <Session
          key={actor}
          dialog={ref.current}
          target={target}
          catalog={data.data}
          busy={data.isFetching}
          onExit={onExit}
          onOpen={onOpen}
          refresh={reload}
        />
      ) : (
        <div className="ds-empty">
          <Layers />
          <h2>{failed ? "暂时无法读取项目" : "正在整理项目成果…"}</h2>
          {failed && (
            <>
              <p>请确认 PM 登录状态、项目权限和数据连接后重试。</p>
              <div className="ds-row">
                {login && (
                  <a href={login} target="_blank" rel="noreferrer">
                    登录 PM
                  </a>
                )}
                <button type="button" className="ds-primary" onClick={retry}>
                  重新读取
                </button>
              </div>
            </>
          )}
          <button type="button" onClick={onExit}>
            返回
          </button>
        </div>
      )}
    </dialog>
  );
}
