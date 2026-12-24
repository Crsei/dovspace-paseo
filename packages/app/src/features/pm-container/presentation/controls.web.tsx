import { useStableEvent } from "@/hooks/use-stable-event";
import type { App } from "./desktop";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  Camera,
  Cast,
  Check,
  CircleHelp,
  Columns2,
  FolderPlus,
  GitFork,
  History,
  Link2,
  Link2Off,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Trash2,
  X,
} from "lucide-react";
import {
  ancestors,
  isApplication,
  locate,
  origin,
  suspended,
  type Action,
  type Desk,
} from "./desktop";
import { appKeys, apps, currentScene, paneTitle, Tool, useStage, type Popup } from "./windows.web";

function Sheet({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const cancel = useStableEvent((e: React.SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    e.stopPropagation();
    close();
  });
  const outside = useStableEvent((e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) close();
  });
  return (
    <dialog ref={ref} className="ds-sheet" aria-label={title} onCancel={cancel} onClick={outside}>
      <div className="ds-sheet-inner">
        <div className="ds-row">
          <h2>{title}</h2>
          <Tool label="关闭面板" onClick={close}>
            <X />
          </Tool>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function DeskMenu({ desk, run }: { desk: Desk; run: (a: Action) => void }) {
  const { catalog, stage } = useStage();
  const scene = currentScene(stage, desk, catalog.first);
  const lock = suspended(stage.tree, desk.id);
  const inherited = lock && lock.id !== desk.id;
  const launchApp = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    run({ type: "launch", desk: desk.id, app: e.currentTarget.value as App, scene }),
  );
  const createChild = useStableEvent(() =>
    run({ type: "branch", desk: desk.id, app: "story", scene }),
  );
  const pause = useStableEvent(() => run({ type: "pause", desk: lock?.id ?? desk.id }));
  const advance = useStableEvent(() => run({ type: "step", desk: desk.id }));
  const capture = useStableEvent(() => run({ type: "capture", desk: desk.id, at: Date.now() }));
  const restart = useStableEvent(() => run({ type: "restart", desk: desk.id }));
  return (
    <>
      <p className="ds-muted">
        {ancestors(stage.tree, desk.id)
          .map((d) => d.name)
          .join(" / ")}
      </p>
      <div className="ds-options">
        {appKeys.map((key) => {
          const { Icon, label } = apps[key];
          return (
            <button
              type="button"
              key={key}
              disabled={!!lock}
              data-testid={`launch-${key}`}
              value={key}
              onClick={launchApp}
            >
              <Icon />
              新开{label}
            </button>
          );
        })}
        <button type="button" onClick={createChild} disabled={!!lock}>
          <FolderPlus />
          新建子桌面
        </button>
        <button type="button" onClick={pause}>
          {lock ? <Play /> : <Pause />}
          {lock ? `继续${lock.name}` : "暂停此分支"}
        </button>
        <button
          type="button"
          data-testid="system-step"
          onClick={advance}
          disabled={inherited || !desk.paused}
        >
          <StepForward />
          单步推进 1 秒
        </button>
        <button type="button" data-testid="system-capture" onClick={capture}>
          <Camera />
          保存分支快照
        </button>
        <button type="button" data-testid="system-restart" disabled={inherited} onClick={restart}>
          <RotateCcw />
          重置播放与筛选
        </button>
      </div>
      <p className="ds-muted">
        暂停会冻结所有后代及其投送内容。单步仅推进播放中的故事，并计入各层速率。
      </p>
    </>
  );
}
export function StageMenu({
  popup,
  close,
  exit,
  refresh,
}: {
  popup: Popup;
  close: () => void;
  exit: () => void;
  refresh: () => void;
}) {
  const { stage, send, menu } = useStage();
  const { tree } = stage;
  const run = useStableEvent((action: Action) => {
    send(action);
    close();
  });
  const sheet = (title: string, children: ReactNode) => (
    <Sheet title={title} close={close}>
      {children}
    </Sheet>
  );
  const closeBranch = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    run({ type: "frame", command: "close", id: e.currentTarget.value }),
  );
  const selectTarget = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) => {
    if ("id" in popup) run({ type: "project", id: popup.id, target: e.currentTarget.value });
  });
  const selectSource = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) => {
    if ("id" in popup) run({ type: "follow", id: popup.id, source: e.currentTarget.value });
  });
  const disconnect = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    run({ type: "follow", id: e.currentTarget.value }),
  );
  const snapLeft = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    run({ type: "frame", id: e.currentTarget.value, command: "left" }),
  );
  const snapRight = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    run({ type: "frame", id: e.currentTarget.value, command: "right" }),
  );
  const manageChild = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    menu({ kind: "desk", id: e.currentTarget.value }),
  );
  const followOptions = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    menu({ kind: "follow", id: e.currentTarget.value }),
  );
  const captureWindow = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    run({ type: "capture", desk: e.currentTarget.value, at: Date.now() }),
  );
  const captureActive = useStableEvent(() =>
    run({ type: "capture", desk: stage.active, at: Date.now() }),
  );
  const restore = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    run({ type: "restore", snapshot: stage.snapshots[Number(e.currentTarget.value)] }),
  );
  const fork = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    run({ type: "fork", snapshot: stage.snapshots[Number(e.currentTarget.value)] }),
  );
  const remove = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    send({ type: "delete", snapshot: stage.snapshots[Number(e.currentTarget.value)] }),
  );
  const reload = useStableEvent(() => {
    close();
    refresh();
  });
  switch (popup.kind) {
    case "desk": {
      const d = tree[popup.id];
      return d ? sheet(d.name, <DeskMenu desk={d} run={run} />) : null;
    }
    case "window":
    case "close":
    case "project":
    case "follow":
      return windowActions(popup);
    case "history":
      return history();
    case "exit":
      return confirmExit();
    case "refresh":
      return confirmRefresh();
    case "help":
      return help();
  }
  function windowActions(selection: Extract<Popup, { id: string }>) {
    const record = locate(tree, selection.id);
    if (!record) return null;
    const { desk, win } = record;
    const child = win.kind === "desktop" ? tree[win.child] : null;
    const source = origin(tree, win.id);
    const parents = ancestors(tree, source?.desk.id ?? desk.id).slice(0, -1);
    const locked = !!suspended(tree, desk.id);
    if (selection.kind === "close")
      return sheet(
        `关闭${child?.name}？`,
        <>
          <p>所有后代窗口及其投送都会关闭。其他分支不受影响，已保存的快照仍可分叉。</p>
          <div className="ds-actions">
            <button type="button" onClick={close}>
              取消
            </button>
            <button
              type="button"
              className="ds-primary"
              data-testid="confirm-close"
              value={win.id}
              onClick={closeBranch}
            >
              关闭分支
            </button>
          </div>
        </>,
      );
    if (selection.kind === "project")
      return sheet(
        "投送到上层桌面",
        <>
          <p className="ds-muted">窗口外框独立，内容和播放进度共用。每个源窗口只保留一份投送。</p>
          <div className="ds-options">
            {parents.map((d, i) => (
              <button
                type="button"
                data-testid="project-target"
                data-target-system-id={d.id}
                key={d.id}
                value={d.id}
                onClick={selectTarget}
              >
                <Cast />
                {d.name}
                <small>第 {i + 1} 层</small>
              </button>
            ))}
          </div>
        </>,
      );
    if (selection.kind === "follow") {
      const choices = parents.flatMap((d) =>
        d.windows.filter(isApplication).map((w) => ({ d, w })),
      );
      return sheet(
        "跟随上层选择",
        <>
          <p className="ds-muted">
            只同步选中的任务或成果，筛选和布局保持独立。手动换章或开始播放即断开。暂停期间的选择在恢复时更新到最新一项。
          </p>
          <div className="ds-options">
            {choices.map(({ d, w }) => (
              <button
                type="button"
                key={w.id}
                data-testid="follow-source"
                value={w.id}
                onClick={selectSource}
              >
                <Link2 />
                {d.name} / {paneTitle(stage, w)} · {w.id}
                {source?.win.view.follow === w.id && <Check />}
              </button>
            ))}
            {!choices.length && <p>请先在上层打开工作台、故事板或进度图。</p>}
            {!!source?.win.view.follow && (
              <button
                type="button"
                data-testid="disconnect-source"
                value={win.id}
                onClick={disconnect}
              >
                <Link2Off />
                断开并保留当前选择
              </button>
            )}
          </div>
        </>,
      );
    }
    return sheet(
      paneTitle(stage, win),
      <div className="ds-options">
        <button type="button" disabled={locked} value={win.id} onClick={snapLeft}>
          <Columns2 />
          贴靠左半屏
        </button>
        <button type="button" disabled={locked} value={win.id} onClick={snapRight}>
          <Columns2 />
          贴靠右半屏
        </button>
        {child && (
          <button type="button" value={child.id} onClick={manageChild}>
            <Monitor />
            管理此分支
          </button>
        )}
        {source && parents.length > 0 && (
          <button
            type="button"
            data-testid="window-follow"
            disabled={!!suspended(tree, source.desk.id)}
            value={win.id}
            onClick={followOptions}
          >
            <Link2 />
            {source.win.view.follow ? "调整数据跟随" : "跟随上层选择"}
          </button>
        )}
        <button type="button" value={child?.id ?? desk.id} onClick={captureWindow}>
          <Camera />
          快照 · {child?.name ?? desk.name}
        </button>
      </div>,
    );
  }
  function history() {
    return sheet(
      "桌面快照",
      <>
        <p className="ds-muted">
          保留本次展示中的窗口、层级、筛选和播放进度，不复制项目正文。恢复会替换原分支，分叉会在当前桌面创建独立副本。
        </p>
        <button type="button" data-testid="capture-here" onClick={captureActive}>
          <Camera />
          保存当前桌面
        </button>
        {stage.snapshots.map((s, snapshotIndex) => {
          const d = tree[s.root];
          return (
            <div className="ds-snap" key={`${s.savedAt}:${s.root}`}>
              <div>
                <strong>{s.tree[s.root].name}</strong>
                <small>
                  {new Date(s.savedAt).toLocaleTimeString("zh-CN")} · {Object.keys(s.tree).length}{" "}
                  个桌面
                </small>
              </div>
              <button
                type="button"
                data-testid="restore-snapshot"
                disabled={!d || (!!d.parent && !!suspended(tree, d.parent))}
                value={snapshotIndex}
                onClick={restore}
              >
                <History />
                恢复
              </button>
              <button
                type="button"
                data-testid="fork-snapshot"
                disabled={!!suspended(tree, stage.active)}
                value={snapshotIndex}
                onClick={fork}
              >
                <GitFork />
                分叉
              </button>
              <button
                type="button"
                aria-label="删除快照"
                title="删除快照"
                value={snapshotIndex}
                onClick={remove}
              >
                <Trash2 />
              </button>
            </div>
          );
        })}
      </>,
    );
  }
  function confirmExit() {
    return sheet(
      "结束本次展示？",
      <>
        <p>
          桌面布局和 {stage.snapshots.length} 份快照将被清除。项目中的任务、成果和证据不会改变。
        </p>
        <div className="ds-actions">
          <button type="button" onClick={close}>
            继续展示
          </button>
          <button type="button" className="ds-primary" onClick={exit}>
            结束展示
          </button>
        </div>
      </>,
    );
  }
  function confirmRefresh() {
    return sheet(
      "重新读取项目？",
      <>
        <p>重新核对当前权限和项目版本。所有窗口使用新数据，原有快照不会恢复旧正文。</p>
        <div className="ds-actions">
          <button type="button" onClick={close}>
            取消
          </button>
          <button type="button" className="ds-primary" onClick={reload}>
            重新读取
          </button>
        </div>
      </>,
    );
  }
  function help() {
    return sheet(
      "展示空间使用说明",
      <div className="ds-help">
        <p>
          <Monitor />
          <strong>桌面与分支</strong>
        </p>
        <p>
          用工作台核对成果，故事板按时间播放，进度图按状态查看任务。点击底栏新建子桌面，点左侧目录或窗口里的斜箭头切换层级。最小化不暂停播放。
        </p>
        <p>
          <Cast />
          <strong>投送与跟随</strong>
        </p>
        <p>
          在子桌面窗口点「投送」，任选上层桌面。新窗口操作同一份内容，关闭投送不会关闭源窗口。要同步不同视图的选择，打开窗口选项，选择「跟随上层选择」。
        </p>
        <p>
          <History />
          <strong>讲解与复盘</strong>
        </p>
        <p>
          拖动标题栏移动，双击最大化，拖右下角缩放，靠左右边缘贴靠。每章 8
          秒。底栏可调速、暂停或单步；快照可恢复或独立分叉，只保留到本次展示结束。
        </p>
        <p>
          <CircleHelp />
          <strong>数据边界</strong>
        </p>
        <p>
          仅显示已授权的项目内容。返回来源查看完整交互和验收依据。重新读取会更新数据；播放、投送和快照不写回
          PM。按 Esc 返回上层或退出。
        </p>
      </div>,
    );
  }
}
