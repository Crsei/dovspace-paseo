export const rootId = "root";
export const slideSeconds = 8;
export type App = "workbench" | "story" | "chart";
export type Placement = "normal" | "full" | "left" | "right";
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface Frame {
  id: string;
  rect: Rect;
  placement: Placement;
  minimized: boolean;
}
export interface View {
  scene: string;
  query: string;
  section: "summary" | "evidence" | "details";
  point: number;
  series: "status" | "evidence";
  group: string;
  chart: "bars" | "line";
  playing: boolean;
  seconds: number;
  follow?: string;
}
export interface Application extends Frame {
  kind: App;
  view: View;
}
export type Pane =
  | Application
  | (Frame & { kind: "desktop"; child: string })
  | (Frame & { kind: "projection"; source: string });
export interface Desk {
  id: string;
  parent: string | null;
  name: string;
  windows: Pane[];
  paused: boolean;
  rate: number;
}
type Tree = Record<string, Desk>;
export interface Snapshot {
  root: string;
  tree: Tree;
  savedAt: number;
}
export interface Stage {
  tree: Tree;
  active: string;
  serial: number;
  snapshots: Snapshot[];
  notice: string;
}
export type Action =
  | { type: "enter" | "pause" | "step" | "restart"; desk: string }
  | { type: "rate"; desk: string; rate: number }
  | { type: "launch"; desk: string; app: App; scene: string }
  | { type: "branch"; desk: string; scene: string; app: App }
  | { type: "frame"; id: string; command: "focus" | "minimize" | "close" | Placement }
  | { type: "move"; id: string; rect: Rect; snap?: Placement }
  | { type: "project"; id: string; target: string }
  | { type: "view"; id: string; patch: Partial<Omit<View, "follow">> }
  | { type: "follow"; id: string; source?: string }
  | { type: "tick"; seconds: number }
  | { type: "capture"; desk: string; at: number }
  | { type: "restore" | "fork" | "delete"; snapshot: Snapshot }
  | { type: "dismiss" };

export function isApplication(win: Pane): win is Application {
  return win.kind !== "projection" && win.kind !== "desktop";
}
export function locate(tree: Tree, id: string) {
  for (const desk of Object.values(tree)) {
    const win = desk.windows.find((w) => w.id === id);
    if (win) return { desk, win };
  }
  return null;
}
export function origin(tree: Tree, id: string) {
  const current = locate(tree, id);
  const source = current?.win.kind === "projection" ? locate(tree, current.win.source) : current;
  return source && isApplication(source.win) ? { desk: source.desk, win: source.win } : null;
}
export function ancestors(tree: Tree, id: string): Desk[] {
  const path: Desk[] = [];
  for (let d: Desk | undefined = tree[id]; d; d = d.parent ? tree[d.parent] : undefined)
    path.unshift(d);
  return path;
}
export function suspended(tree: Tree, id: string) {
  return ancestors(tree, id).find((d) => d.paused);
}
function frame(id: string, rect: Rect, placement: Placement = "normal"): Frame {
  return { id, rect, placement, minimized: false };
}
function initial(scene: string): View {
  return {
    scene,
    query: "",
    section: "summary",
    point: 0,
    series: "status",
    group: "",
    chart: "bars",
    playing: false,
    seconds: 0,
  };
}
const inset: Rect = { x: 5, y: 5, width: 90, height: 90 };
function deskWithApp(
  id: string,
  parent: string | null,
  name: string,
  app: App,
  scene: string,
  win: string,
): Desk {
  return {
    id,
    parent,
    name,
    paused: false,
    rate: 1,
    windows: [{ ...frame(win, inset, "full"), kind: app, view: initial(scene) }],
  };
}
export function createStage(app: App, scene: string): Stage {
  const main = deskWithApp(rootId, null, "主桌面", app, scene, "w1");
  const side = deskWithApp(
    "d2",
    rootId,
    "对照桌面",
    app === "story" ? "workbench" : "story",
    scene,
    "w3",
  );
  main.windows = [
    { ...main.windows[0], placement: "left" },
    { ...frame("w4", inset, "right"), kind: "desktop", child: side.id },
  ];
  return {
    tree: { [rootId]: main, [side.id]: side },
    active: rootId,
    serial: 4,
    snapshots: [],
    notice: "",
  };
}
function subtree(tree: Tree, root: string): Tree {
  return Object.fromEntries(
    Object.entries(tree).filter(([id]) => ancestors(tree, id).some((d) => d.id === root)),
  );
}
function changeDesk(state: Stage, desk: Desk): Stage {
  return { ...state, tree: { ...state.tree, [desk.id]: desk } };
}
function put(state: Stage, desk: Desk, win: Pane, front = false): Stage {
  const windows = front
    ? [...desk.windows.filter((w) => w.id !== win.id), win]
    : desk.windows.map((w) => (w.id === win.id ? win : w));
  return changeDesk(state, { ...desk, windows });
}
function raise(state: Stage, id: string): Stage {
  const item = locate(state.tree, id);
  if (!item) return state;
  const { desk, win } = item;
  if (!win.minimized && desk.windows.at(-1) === win) return state;
  return put(state, desk, { ...win, minimized: false }, true);
}
function freshFrame(state: Stage, desk: Desk): Frame {
  const offset = 5 + (desk.windows.length % 5) * 4;
  return frame(
    `w${state.serial + 1}`,
    { x: offset, y: offset, width: 75, height: 76 },
    desk.windows.every((w) => w.minimized) ? "full" : "normal",
  );
}
function attach(state: Stage, desk: Desk, win: Pane): Stage {
  return put({ ...state, serial: state.serial + 1 }, desk, win, true);
}
function detachExternal(tree: Tree, desk: Desk): Desk {
  let windows: Pane[] | undefined;
  for (const [i, win] of desk.windows.entries()) {
    let next: Pane | null = win;
    if (win.kind === "projection" && !locate(tree, win.source)) next = null;
    if (isApplication(win) && win.view.follow && !locate(tree, win.view.follow)) {
      next = { ...win, view: { ...win.view, follow: undefined } };
    }
    if (next !== win) windows ??= desk.windows.slice(0, i);
    if (next) windows?.push(next);
  }
  return windows ? { ...desk, windows } : desk;
}
function removeBrokenLinks(state: Stage): Stage {
  const before = state;
  for (const desk of Object.values(state.tree)) {
    const next = detachExternal(state.tree, desk);
    if (next !== desk) state = changeDesk(state, next);
  }
  return state !== before ? { ...state, notice: "来源已关闭，对应的投送或跟随已结束。" } : state;
}
function close(state: Stage, desk: Desk, win: Pane): Stage {
  state = changeDesk(state, { ...desk, windows: desk.windows.filter((w) => w !== win) });
  if (win.kind === "desktop") {
    const branch = subtree(state.tree, win.child);
    for (const id of Object.keys(branch)) delete state.tree[id];
    if (branch[state.active]) state.active = desk.id;
  }
  return removeBrokenLinks(state);
}
function syncFollowers(state: Stage): Stage {
  // Parents publish completed selections. A paused descendant consumes the latest on resume.
  for (const desk of Object.values(state.tree)) {
    if (
      !desk.windows.some((w) => isApplication(w) && w.view.follow) ||
      suspended(state.tree, desk.id)
    )
      continue;
    for (const w of desk.windows) {
      if (!isApplication(w) || !w.view.follow) continue;
      const next = origin(state.tree, w.view.follow)?.win.view.scene;
      if (next && next !== w.view.scene)
        state = put(state, state.tree[desk.id], {
          ...w,
          view: { ...w.view, scene: next, point: 0, seconds: 0 },
        });
    }
  }
  return state;
}
function progress(state: Stage, order: readonly string[], seconds: number, step?: string): Stage {
  for (const d of Object.values(state.tree)) {
    if (!d.windows.some((w) => w.kind === "story" && w.view.playing)) continue;
    const path = ancestors(state.tree, d.id);
    if (step && !path.some((p) => p.id === step)) continue;
    if (path.some((p) => p.paused && p.id !== step)) continue;
    const delta = path.reduce((v, p) => v * p.rate, seconds);
    const windows = d.windows.map((w) => {
      if (w.kind !== "story" || !w.view.playing) return w;
      const i = order.indexOf(w.view.scene);
      if (i < 0) return { ...w, view: { ...w.view, playing: false } };
      const t = w.view.seconds + delta;
      const n = i + Math.floor(t / slideSeconds);
      const ended = n >= order.length;
      return {
        ...w,
        view: {
          ...w.view,
          scene: order[Math.min(n, order.length - 1)],
          point: i === n ? w.view.point : 0,
          seconds: ended ? slideSeconds : t % slideSeconds,
          playing: !ended,
        },
      };
    });
    state = changeDesk(state, { ...d, windows });
  }
  return syncFollowers(state);
}
function snapshotBranch(tree: Tree, root: string): Tree {
  const selected = subtree(tree, root);
  // Snapshots own no PM documents, credentials or external connections.
  for (const desk of Object.values(selected)) selected[desk.id] = detachExternal(selected, desk);
  return selected;
}
function fork(state: Stage, snap: Snapshot): Stage {
  const parent = state.tree[state.active];
  if (suspended(state.tree, parent.id)) return state;
  let serial = state.serial;
  const ids = new Map<string, string>();
  for (const desk of Object.values(snap.tree)) {
    ids.set(desk.id, `d${++serial}`);
    for (const win of desk.windows) ids.set(win.id, `w${++serial}`);
  }
  const tree = { ...state.tree };
  const root = ids.get(snap.root)!;
  for (const desk of Object.values(snap.tree)) {
    const id = ids.get(desk.id)!;
    const windows = desk.windows.map((w): Pane => {
      const wid = ids.get(w.id)!;
      if (w.kind === "desktop") return { ...w, id: wid, child: ids.get(w.child)! };
      if (w.kind === "projection") return { ...w, id: wid, source: ids.get(w.source)! };
      return {
        ...w,
        id: wid,
        view: { ...w.view, follow: w.view.follow ? ids.get(w.view.follow) : undefined },
      };
    });
    tree[id] = {
      ...desk,
      id,
      windows,
      parent: id === root ? parent.id : ids.get(desk.parent!)!,
      name: id === root ? `分叉 ${id.slice(1)} · ${desk.name}` : desk.name,
    };
  }
  state = { ...state, tree, serial, notice: "已创建独立分叉。外部投送和数据跟随仍属于原桌面。" };
  return attach(state, parent, { ...freshFrame(state, parent), kind: "desktop", child: root });
}

export function reduceStage(state: Stage, action: Action, order: readonly string[]): Stage {
  switch (action.type) {
    case "dismiss":
      return { ...state, notice: "" };
    case "enter":
      return state.tree[action.desk] ? { ...state, active: action.desk } : state;
    case "launch":
    case "branch":
      return launch(state, action);
    case "move":
    case "frame":
      return operateFrame(state, action);
    case "project":
      return project(state, action);
    case "view":
    case "follow":
      return operateView(state, action);
    case "pause":
    case "rate":
    case "step":
    case "restart":
      return operateBranch(state, action, order);
    case "tick":
      return progress(state, order, action.seconds);
    default:
      return snapshotAction(state, action);
  }
}

function snapshotAction(
  state: Stage,
  action: Command<"capture" | "delete" | "fork" | "restore">,
): Stage {
  switch (action.type) {
    case "capture": {
      if (!state.tree[action.desk]) return state;
      const snap = {
        root: action.desk,
        tree: snapshotBranch(state.tree, action.desk),
        savedAt: action.at,
      };
      return {
        ...state,
        snapshots: [snap, ...state.snapshots],
        notice: "已保存桌面快照。仅在本次展示中保留。",
      };
    }
    case "delete":
      return { ...state, snapshots: state.snapshots.filter((s) => s !== action.snapshot) };
    case "fork":
      return fork(state, action.snapshot);
    case "restore":
      return restore(state, action.snapshot);
  }
}

type Command<T extends Action["type"]> = Extract<Action, { type: T }>;

function launch(state: Stage, action: Command<"launch" | "branch">): Stage {
  const desk = state.tree[action.desk];
  if (!desk || suspended(state.tree, desk.id)) return state;
  const initialFrame = freshFrame(state, desk);
  if (action.type === "launch")
    return attach(state, desk, { ...initialFrame, kind: action.app, view: initial(action.scene) });
  const n = state.serial + 2;
  const child = deskWithApp(`d${n}`, desk.id, `子桌面 ${n}`, action.app, action.scene, `w${n + 1}`);
  const next = attach(state, desk, { ...initialFrame, kind: "desktop", child: child.id });
  return changeDesk({ ...next, serial: n + 1, active: child.id }, child);
}

function operateFrame(state: Stage, action: Command<"frame" | "move">): Stage {
  const entry = locate(state.tree, action.id);
  if (!entry) return state;
  const { desk, win } = entry;
  if (suspended(state.tree, desk.id)) return state;
  if (action.type === "move")
    return put(state, desk, { ...win, rect: action.rect, placement: action.snap ?? "normal" });
  switch (action.command) {
    case "focus":
      return raise(state, action.id);
    case "close":
      return close(state, desk, win);
    case "minimize":
      return put(state, desk, { ...win, minimized: true });
    default:
      return put(state, desk, { ...win, placement: action.command, minimized: false }, true);
  }
}

function project(state: Stage, action: Command<"project">): Stage {
  const item = locate(state.tree, action.id);
  if (!item || !isApplication(item.win) || suspended(state.tree, item.desk.id)) return state;
  const targets = ancestors(state.tree, item.desk.id).slice(0, -1);
  if (!targets.some((d) => d.id === action.target)) return state;
  for (const target of targets) {
    const match = target.windows.find((w) => w.kind === "projection" && w.source === action.id);
    if (match)
      return raise(
        { ...state, active: target.id, notice: `已定位到${target.name}的现有投送。` },
        match.id,
      );
  }
  const target = state.tree[action.target];
  return attach(
    {
      ...state,
      active: target.id,
      notice: `已投送到${target.name}。操作回传至${item.desk.name}。`,
    },
    target,
    { ...freshFrame(state, target), kind: "projection", source: action.id },
  );
}

function operateView(state: Stage, action: Command<"view" | "follow">): Stage {
  const item = origin(state.tree, action.id);
  if (!item || suspended(state.tree, item.desk.id)) return state;
  const { desk, win } = item;
  let next: View;
  if (action.type === "follow") {
    const source = action.source ? locate(state.tree, action.source) : null;
    if (
      action.source &&
      (!source ||
        !isApplication(source.win) ||
        !ancestors(state.tree, desk.id).slice(0, -1).includes(source.desk))
    )
      return state;
    next = { ...win.view, follow: action.source, playing: false };
  } else {
    const manual = action.patch.scene !== undefined || action.patch.playing;
    next = {
      ...win.view,
      ...(manual ? { follow: undefined } : {}),
      ...(action.patch.scene !== undefined ? { seconds: 0, point: 0 } : {}),
      ...action.patch,
    };
  }
  return syncFollowers(put(state, desk, { ...win, view: next }));
}

function operateBranch(
  state: Stage,
  action: Command<"pause" | "step" | "rate" | "restart" | "enter">,
  order: readonly string[],
): Stage {
  const d = state.tree[action.desk];
  if (!d || (d.parent && suspended(state.tree, d.parent))) return state;
  if (action.type === "pause") return syncFollowers(changeDesk(state, { ...d, paused: !d.paused }));
  if (action.type === "rate") return changeDesk(state, { ...d, rate: action.rate });
  if (action.type === "step") return d.paused ? progress(state, order, 1, d.id) : state;
  const tree = { ...state.tree };
  for (const desk of Object.values(subtree(tree, d.id))) {
    const windows: Pane[] = [];
    for (const win of desk.windows)
      windows.push(isApplication(win) ? { ...win, view: initial(order[0] ?? "") } : win);
    tree[desk.id] = { ...desk, paused: false, rate: 1, windows };
  }
  return { ...state, tree, notice: "已重置此分支的筛选、跟随和播放位置。" };
}

function restore(state: Stage, snap: Snapshot): Stage {
  const target = state.tree[snap.root];
  if (!target || (target.parent && suspended(state.tree, target.parent))) return state;
  const tree = { ...state.tree };
  for (const id of Object.keys(subtree(tree, snap.root))) delete tree[id];
  const external = new Set<string>();
  for (const d of Object.values(tree))
    for (const w of d.windows) if (w.kind === "projection") external.add(w.source);
  for (const d of Object.values(snap.tree)) {
    // The frame in the unaffected ancestor wins over a former, internal projection.
    tree[d.id] = external.size
      ? {
          ...d,
          windows: d.windows.filter((w) => w.kind !== "projection" || !external.has(w.source)),
        }
      : d;
  }
  return removeBrokenLinks({
    ...state,
    tree,
    active: snap.root,
    notice: "已恢复桌面快照。项目数据不回滚，外部跟随需重新连接。",
  });
}
