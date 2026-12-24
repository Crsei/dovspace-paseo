import { describe, expect, it } from "vitest";
import {
  createStage,
  locate,
  origin,
  reduceStage,
  rootId,
  ancestors,
  suspended,
  type Action,
  type Stage,
} from "./desktop";

function session() {
  let stage = createStage("workbench", "a");
  const order = ["a", "b", "c"];
  function send(action: Action) {
    stage = reduceStage(stage, action, order);
    return stage;
  }
  function child(parent: string) {
    send({ type: "branch", desk: parent, app: "story", scene: "a" });
    const desk = stage.tree[stage.active];
    return { id: desk.id, source: desk.windows[0].id, host: stage.tree[parent].windows.at(-1)!.id };
  }
  function project(id: string, target: string) {
    send({ type: "project", id, target });
    return stage.tree[target].windows.at(-1)!.id;
  }
  return {
    send,
    child,
    project,
    view: (id: string) => origin(stage.tree, id)?.win.view,
    read: (): Stage => stage,
  };
}

describe("project presentation", () => {
  it("keeps the new external projection when restoring a former internal cast", () => {
    const { child, send, project, read } = session();
    const deep = child("d2");
    const internal = project(deep.source, "d2");
    const [snapshot] = send({ type: "capture", desk: "d2", at: 100 }).snapshots;
    send({ type: "frame", id: internal, command: "close" });
    const external = project(deep.source, rootId);
    send({ type: "restore", snapshot });
    expect(locate(read().tree, internal)).toBeNull();
    expect(origin(read().tree, external)?.win.id).toBe(deep.source);
    send({ type: "frame", id: deep.source, command: "close" });
    expect(locate(read().tree, external)).toBeNull();
  });
  it("projects across four levels, routes each command once and keeps playing under minimized ancestors", () => {
    const { project, child, send, view, read } = session();
    const third = child("d2");
    const fourth = child(third.id);
    expect(ancestors(read().tree, fourth.id)).toHaveLength(4);
    const cast = project(fourth.source, rootId);
    send({ type: "frame", id: third.host, command: "minimize" });
    send({ type: "frame", id: fourth.source, command: "minimize" });
    send({ type: "view", id: cast, patch: { playing: true } });
    send({ type: "tick", seconds: 9 });
    expect(view(fourth.source)).toMatchObject({ scene: "b", seconds: 1 });
    expect(view("w3")).toMatchObject({ scene: "a", seconds: 0 });
    send({ type: "frame", id: cast, command: "minimize" });
    send({ type: "project", id: fourth.source, target: "d2" });
    expect(read().active).toBe(rootId);
    expect(locate(read().tree, cast)?.win.minimized).toBe(false);
    expect(read().tree.d2.windows.filter((w) => w.kind === "projection")).toEqual([]);
    send({ type: "frame", id: cast, command: "close" });
    expect(view(fourth.source)?.playing).toBe(true);
    const second = project(fourth.source, rootId);
    send({ type: "frame", id: third.host, command: "close" });
    expect(view(second)).toBeUndefined();
    expect(locate(read().tree, second)).toBeNull();
    expect(view("w3")?.scene).toBe("a");
  });
  it("freezes only a paused subtree, steps at the inherited rate and keeps local pauses", () => {
    const { child, send, project, view, read } = session();
    const first = child("d2");
    const parallel = child(rootId);
    for (const id of ["w3", first.source, parallel.source])
      send({ type: "view", id, patch: { playing: true } });
    const mirror = project(first.source, rootId);
    send({ type: "rate", desk: "d2", rate: 2 });
    send({ type: "pause", desk: "d2" });
    send({ type: "view", id: mirror, patch: { scene: "c" } });
    send({ type: "frame", id: mirror, command: "right" });
    expect(locate(read().tree, mirror)?.win.placement).toBe("right");
    send({ type: "tick", seconds: 8 });
    expect(view(mirror)).toMatchObject({ scene: "a", seconds: 0 });
    expect(view(parallel.source)?.scene).toBe("b");
    send({ type: "step", desk: "d2" });
    expect(view(mirror)?.seconds).toBe(2);
    expect(view(parallel.source)?.seconds).toBe(0);
    send({ type: "pause", desk: "d2" });
    send({ type: "pause", desk: first.id });
    send({ type: "pause", desk: "d2" });
    send({ type: "step", desk: first.id });
    send({ type: "pause", desk: "d2" });
    expect(suspended(read().tree, first.id)?.id).toBe(first.id);
    expect(view(mirror)?.seconds).toBe(2);
    expect(suspended(read().tree, "d2")).toBeUndefined();
  });
  it("restores source state without rewinding the external frame and remaps internal projections when forked", () => {
    const { child, send, project, view, read } = session();
    const nested = child("d2");
    const inner = project(nested.source, "d2");
    const outer = project("w3", rootId);
    send({ type: "view", id: outer, patch: { scene: "b", playing: true, seconds: 3 } });
    const [snap] = send({ type: "capture", desk: "d2", at: 10 }).snapshots;
    send({ type: "tick", seconds: 7 });
    send({ type: "frame", id: outer, command: "left" });
    send({ type: "restore", snapshot: snap });
    expect(view(outer)).toMatchObject({ scene: "b", seconds: 3, playing: true });
    expect(locate(read().tree, outer)?.win.placement).toBe("left");
    send({ type: "enter", desk: rootId });
    send({ type: "fork", snapshot: snap });
    const copy = Object.values(read().tree).find((d) => d.parent === rootId && d.id !== "d2")!;
    const mirror = copy.windows.find((w) => w.kind === "projection")!;
    send({ type: "view", id: mirror.id, patch: { scene: "c" } });
    expect(view(inner)?.scene).toBe("a");
    expect(view(mirror.id)?.scene).toBe("c");
    expect(
      read()
        .tree.root.windows.filter((w) => w.kind === "projection")
        .map((w) => w.id),
    ).toEqual([outer]);
    send({ type: "frame", id: "w4", command: "close" });
    expect(view(mirror.id)?.scene).toBe("c");
    expect(view(outer)).toBeUndefined();
    send({ type: "fork", snapshot: snap });
    expect(Object.values(read().tree).filter((d) => d.parent === rootId)).toHaveLength(2);
  });
  it("follows selections after resume, disconnects on manual navigation and rejects sibling projection", () => {
    const { send, read, view, child } = session();
    const sibling = child(rootId);
    const before = read();
    expect(send({ type: "project", id: "w3", target: sibling.id })).toBe(before);
    send({ type: "follow", id: "w3", source: "w1" });
    send({ type: "pause", desk: "d2" });
    send({ type: "view", id: "w1", patch: { scene: "b" } });
    expect(view("w3")?.scene).toBe("a");
    send({ type: "pause", desk: "d2" });
    expect(view("w3")?.scene).toBe("b");
    const [snap] = send({ type: "capture", desk: "d2", at: 2 }).snapshots;
    send({ type: "view", id: "w3", patch: { scene: "a" } });
    send({ type: "view", id: "w1", patch: { scene: "c" } });
    expect(view("w3")?.scene).toBe("a");
    send({ type: "restore", snapshot: snap });
    expect(view("w3")).toMatchObject({ scene: "b", follow: undefined });
  });
});
