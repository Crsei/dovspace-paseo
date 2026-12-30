import { Color } from "three";
import { terrainFile, playFile } from "./scene-export";
import { useEffect, useRef, useState, useMemo } from "react";
import { useHistory, download, notify } from "../ui";
import {
  Viewer,
  initialScene,
  transformAt,
  type Mode,
  type SceneDoc,
  type Override,
  type Transform,
} from "./scene-view";
import { makeNode, makeChain, type TerrainNode } from "./scene-landscape";
import { type Shape, type Triple, shapes } from "./scene-models";
import {
  deformations,
  meshOps,
  displays,
  extraShapes,
  actorKinds,
  packObjects,
  importGeometry,
  type Operation,
} from "./scene-geometry";

const small = () => window.innerWidth <= 1170;
export function useScene(slug: string) {
  const camera = slug === "3d-modeling",
    arm = slug === "3d-editor",
    radial = slug === "radial-scene",
    game = slug === "game-scene",
    terrain = slug === "terrain-editor";
  const base = useMemo(() => initialScene(slug), [slug]);
  const history = useHistory(base);
  const { state, set } = history;
  const s = useMemo(() => ({ ...base, ...state }), [state, base]);
  function update(changes: Partial<SceneDoc>) {
    set((doc) => ({ ...doc, ...changes }));
  }
  const host = useRef<HTMLDivElement>(null);
  const [v, ready] = useState<Viewer>();
  const [error, fail] = useState("");
  const [selection, select] = useState<string[]>(
    camera ? ["Top plate"] : arm ? ["A2 Shoulder"] : [],
  );
  const cursor = selection.at(-1) || "";
  const [component, componentMode] = useState("Object");
  const [detail, setDetail] = useState<{ mesh: number; face: number; vertex: number }>();
  const [sculpting, sculpt] = useState(false);
  const [brush, radius] = useState(0.65),
    [strength, power] = useState(0.18);
  const [paused, pause] = useState(false);
  const [allNodes, selectAllNodes] = useState(false);
  const [buildId, rebuild] = useState(0);
  const imported = useRef<HTMLInputElement>(null);
  const available = game
    ? actorKinds
    : camera
      ? ["Box", "Sphere", "Cylinder", "Torus"]
      : radial
        ? [...shapes.slice(0, -1), ...extraShapes]
        : shapes;
  function pick(name: string, additive = false) {
    select((prev) =>
      !name
        ? []
        : additive
          ? prev.includes(name)
            ? prev.filter((n) => n !== name)
            : [...prev, name]
          : [name],
    );
    setDetail(undefined);
  }
  const [mode, tool] = useState<Mode>(camera ? "select" : "translate");
  const [left, toggleLeft] = useState(!small());
  const [right, toggleRight] = useState(!small());
  const [dock, toggleDock] = useState(() => innerHeight > 630 && innerWidth > 710);
  const [frame, seek] = useState(0);
  const [playing, play] = useState(false);
  const [score, points] = useState(0);
  const [loop, repeat] = useState(true);
  const [auto, autoKey] = useState(radial);
  const [snap, snapping] = useState(game);
  const [local, inLocal] = useState(false);
  const [quad, split] = useState(false);
  const [view, cameraView] = useState("Perspective");
  const [modal, dialog] = useState("");
  const [panel, inspect] = useState(
    camera ? "Inspector" : terrain ? "Node" : arm ? "Channels" : "Attributes",
  );
  const [library, tab] = useState(terrain ? "Nodes" : "Outliner");
  const [bottom, openDock] = useState(game ? "Content" : "Timeline");
  const [nodeId, selectNode] = useState("2");
  const [preview, previewNode] = useState("");
  const [log, report] = useState(["Scene loaded"]);
  const [buildTime, built] = useState("");
  const [dial, setDial] = useState("Polygons");
  const [cmd, answer] = useState("");
  const [render, url] = useState("");
  const [zoom, scale] = useState(0.75);
  const [graph, openGraph] = useState(false);
  const [version, refresh] = useState(0);
  const first = useRef(s);
  const lastBuild = useRef(0);
  const file = useRef<HTMLInputElement>(null);
  const heightFile = useRef<HTMLInputElement>(null);
  const patch = s.edits[cursor] || {};
  const transform = transformAt(patch, frame, s.linear);
  const node = s.chain.find((n) => n.id === nodeId) ?? s.chain[0];
  const record = v?.labels.find((p) => p.name === cursor);
  const labels =
    v?.labels.filter(
      (p) =>
        (!s.empty || p.layer === "Custom") &&
        !s.edits[p.name]?.removed &&
        (p.layer !== "Custom" || s.shapes.some((shape) => shape.id === p.name)),
    ) || [];
  const keyframes = Object.keys(patch.keys || {})
    .map(Number)
    .toSorted((a, b) => a - b);
  const amend = (edit: Override) => {
    if (!cursor || (patch.locked && edit.locked === undefined && edit.visible === undefined))
      return;
    const next = { ...patch, ...edit };
    if ((edit.rotation || edit.position || edit.scale) && (auto || keyframes.length)) {
      next.keys = {
        ...patch.keys,
        [frame]: {
          position: edit.position || transform.position,
          rotation: edit.rotation || transform.rotation,
          scale: edit.scale || transform.scale,
        },
      };
    }
    update({ edits: { ...s.edits, [cursor]: next } });
  };
  const handler = useRef(amend);
  useEffect(() => {
    handler.current = amend;
  });
  useEffect(() => {
    if (!host.current) return;
    try {
      const viewer = new Viewer(host.current, first.current, {
        pick,
        detail: setDetail,
        sculpt: (point) =>
          set((previous) => ({ ...previous, sculpt: [...(previous.sculpt || []), point] })),
        edit: (edit) => handler.current(edit),
        score: points,
      });
      ready(viewer);
      return () => viewer.dispose();
    } catch (e) {
      fail("This editor requires WebGL 2. Enable hardware acceleration and reload.");
      console.error(e);
    }
  }, [set]);
  useEffect(() => {
    if (!v) return;
    if (
      terrain &&
      !s.autoBuild &&
      v.surface &&
      v.state.chain !== s.chain &&
      !preview &&
      v.state.mode === s.mode &&
      buildId === lastBuild.current
    )
      return;
    lastBuild.current = buildId;
    const start = performance.now();
    const stop = s.chain.findIndex((n) => n.id === (preview || s.output));
    v.sync(stop >= 0 ? { ...s, chain: s.chain.slice(0, stop + 1) } : s);
    if (terrain) built(Math.round(performance.now() - start) + " ms");
    refresh((n) => n + 1);
  }, [v, s, preview, terrain, buildId]);
  useEffect(() => {
    if (!v) return;
    v.component = component;
    v.clearMarker();
  }, [component, v]);
  useEffect(() => {
    if (!v) return;
    v.sculpting = sculpting;
    v.brush = brush;
    v.strength = strength;
  }, [v, sculpting, brush, strength]);
  useEffect(() => {
    v?.setView(view);
  }, [v, view]);
  useEffect(() => {
    if (game) {
      v?.playGame(playing);
      if (!playing) pause(false);
    }
  }, [v, game, playing]);
  useEffect(() => {
    v?.select(cursor, mode, snap, local, quad);
  }, [v, cursor, mode, snap, local, quad, version, playing, sculpting]);
  useEffect(() => {
    v?.animate(frame);
  }, [v, frame]);
  const clock = useRef(0);
  useEffect(() => {
    clock.current = frame;
  }, [frame]);
  useEffect(() => {
    if (!v || !playing || paused) return;
    let started = performance.now(),
      time = clock.current,
      id = 0;
    function advance(now: number) {
      const dt = Math.min(0.1, (now - started) / 1000);
      started = now;
      if (game) v?.tick(dt);
      else {
        time += dt * s.fps;
        if (time >= s.frames) {
          if (!loop) {
            seek(s.frames);
            play(false);
            return;
          }
          time = 0;
        }
        seek(Math.round(time));
      }
      id = requestAnimationFrame(advance);
    }
    id = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(id);
  }, [v, playing, s.fps, s.frames, loop, game, paused]);
  function showLeft() {
    if (small()) toggleRight(false);
    toggleLeft(!left);
  }
  function showRight() {
    if (small()) toggleLeft(false);
    toggleRight(!right);
  }
  function keyframe(remove = false) {
    if (!cursor) {
      notify("Select an object first");
      return;
    }
    const keys = { ...patch.keys };
    if (remove) delete keys[frame];
    else keys[frame] = transform;
    amend({ keys });
    notify((remove ? "Removed key at " : "Set key at ") + frame);
  }
  function drop() {
    if (!cursor) return;
    const edits = { ...s.edits };
    for (const id of selection) if (!edits[id]?.locked) edits[id] = { ...edits[id], removed: true };
    update({ edits });
    report((rows) => ["Deleted " + cursor, ...rows]);
    pick("");
  }
  function create(
    kind: string,
    source?: string,
    coords?: number[],
    center?: Triple,
    children?: string[],
    texture?: string,
  ) {
    let counter = s.shapes.length + 1;
    while (v?.bases.has(kind + " " + counter)) counter++;
    const id = kind + " " + counter;
    const item: Shape = { id, kind, source, coords, children };
    const value: Override = source
      ? {
          ...transformAt(s.edits[source] || {}, frame, s.linear),
          position: [transform.position[0] + 0.52, transform.position[1], transform.position[2]],
        }
      : { position: game ? [0, 1, 1.8] : [0, 1.85, 1.72] };
    if (source && source !== cursor) value.position = [0, 1, 1.8];
    if (center) value.position = center;
    if (texture) value.texture = texture;
    const edits = { ...s.edits, [id]: value };
    for (const name of children || [])
      edits[name] = { ...edits[name], visible: false, collection: id };
    update({ shapes: [...s.shapes, item], edits });
    report((rows) => ["Added " + id, ...rows]);
    pick(id);
    tool("translate");
    tab("Outliner");
    if (small()) toggleLeft(false);
  }
  const duplicate = () => {
    if (cursor) create((patch.label || cursor) + " copy", cursor);
  };
  function changeView(name: string) {
    cameraView(name);
    v?.setView(name);
  }
  function output() {
    const canvas = v?.renderer.domElement;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) download(s.name + ".png", blob);
    });
  }
  function renderFrame() {
    if (!v) return;
    v.tool.detach();
    v.draw();
    url(v.renderer.domElement.toDataURL());
    v.select(cursor, mode, snap, local, quad);
    dialog("Render");
  }
  async function glb() {
    if (!v) return;
    try {
      download(s.name + ".glb", await v.exportGLB());
      dialog("");
    } catch {
      notify("Unable to encode this scene as GLB");
    }
  }
  function saveJson() {
    download(s.name + ".json", JSON.stringify(s, null, 2), "application/json");
  }
  async function open(fileToRead?: File) {
    if (!fileToRead) return;
    try {
      const data = JSON.parse(await fileToRead.text());
      if (
        !data ||
        data.slug !== slug ||
        !Array.isArray(data.shapes) ||
        !Array.isArray(data.chain) ||
        !data.chain.length ||
        !data.edits ||
        Object.values<Override>(data.edits).some(
          (edit) => edit.texture && !/^data:image\/(jpeg|png|webp);base64,/.test(edit.texture),
        ) ||
        ![128, 192, 256, 384, 512].includes(data.resolution)
      )
        throw Error();
      set({ ...initialScene(slug), ...data });
      play(false);
      pick("");
      seek(0);
      selectNode(data.chain[0].id);
      notify("Project opened");
    } catch {
      notify("Choose a project JSON from this editor");
    }
  }
  function editNode(edit: Partial<TerrainNode>) {
    const chain = s.chain.slice();
    chain[chain.indexOf(node)] = { ...node, ...edit };
    update({ chain });
  }
  function addNode(name: string, copy = false) {
    if (name === "Heightmap" && !copy) return heightFile.current?.click();
    if (allNodes && copy) {
      const all = s.chain.filter((n) => n.kind !== "Output");
      update({
        chain: [
          ...all,
          ...all.map((n) =>
            Object.assign({}, n, { id: crypto.randomUUID(), name: n.name + " copy" }),
          ),
          makeNode("Output"),
        ],
      });
      selectAllNodes(false);
      return;
    }
    const chain = s.chain.slice();
    const next = copy
      ? { ...node, id: crypto.randomUUID(), name: node.name + " copy" }
      : makeNode(name);
    chain.splice(Math.min(chain.indexOf(node) + 1, chain.length - 1), 0, next);
    update({ chain });
    selectNode(next.id);
    inspect("Node");
    previewNode("");
    if (small()) toggleLeft(false);
  }
  function deleteNode() {
    if (s.chain.length <= 1) return;
    if (allNodes) {
      const end = makeNode("Output");
      update({ chain: [end], output: "" });
      selectAllNodes(false);
      selectNode(end.id);
      previewNode("");
      return;
    }
    const chain = s.chain.filter((n) => n !== node);
    update({ chain });
    selectNode(chain[0].id);
    previewNode("");
  }
  function preset(name: string) {
    const chain = makeChain(name);
    update({ chain, name, output: "", water: name === "Saltwind Isle" });
    selectNode(chain[0].id);
    previewNode("");
    tab("Nodes");
  }
  function build() {
    rebuild((x) => x + 1);
    previewNode("");
    update({ chain: [...s.chain] });
    inspect("Build");
    toggleRight(true);
    if (small()) toggleLeft(false);
  }
  async function importHeight(image?: File) {
    if (!image) return;
    try {
      const bitmap = await createImageBitmap(image);
      const map = document.createElement("canvas");
      map.width = 128;
      map.height = 128;
      const ctx = map.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0, 128, 128);
      bitmap.close();
      const values = ctx.getImageData(0, 0, 128, 128).data;
      const heightmap = Array.from({ length: 128 * 128 }, (_, i) => values[i * 4] / 42);
      const input = makeNode("Heightmap");
      update({ heightmap, chain: [input, makeNode("Biome colour"), makeNode("Output")] });
      selectNode(input.id);
      previewNode("");
    } catch {
      notify("Choose a PNG or JPEG heightmap");
    }
  }
  async function exportHeight() {
    try {
      await terrainFile(s, s.resolution, "Heightmap PNG");
    } catch {
      notify("Unable to save heightmap");
    }
  }
  async function exportGame() {
    if (!v) return;
    try {
      await playFile(v);
      dialog("");
    } catch {
      notify("Unable to export game");
    }
  }
  function assistant(prompt: string) {
    const text = prompt.toLowerCase();
    if (!cursor) {
      answer("Select an object in the scene first.");
      return;
    }
    const color = ["teal", "silver", "gold", "red", "blue", "green", "black", "white"].find((c) =>
      text.includes(c),
    );
    if (color) amend({ color: "#" + new Color(color).getHexString() });
    else if (text.includes("raise"))
      amend({
        position: [
          transform.position[0],
          transform.position[1] + Number(text.match(/-?[0-9.]+/)?.[0] ?? 0.25),
          transform.position[2],
        ],
      });
    else if (text.includes("rotate"))
      amend({
        rotation: [
          transform.rotation[0],
          transform.rotation[1] + Number(text.match(/-?\d+/)?.[0] ?? 45),
          transform.rotation[2],
        ],
      });
    else if (text.includes("metal")) amend({ metalness: 1, roughness: 0.23 });
    else if (text.includes("hide")) amend({ visible: false });
    else if (text.includes("duplicate")) duplicate();
    else if (text.includes("larger"))
      amend({ scale: transform.scale.map((x) => x * 1.2) as Transform["scale"] });
    else {
      answer("Try a colour, “make it metal”, “rotate 45”, “duplicate” or “make larger”.");
      return;
    }
    answer("Updated " + (patch.label || cursor) + ". Undo will revert this change.");
  }
  async function importAsset(f?: File) {
    if (!f) return;
    if (/\.json$/i.test(f.name)) return open(f);
    if (terrain) return importHeight(f);
    try {
      if (/^image\/(png|jpeg|webp)$/.test(f.type)) {
        const bitmap = await createImageBitmap(f);
        const canvas = document.createElement("canvas");
        const ratio = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
        canvas.width = bitmap.width * ratio;
        canvas.height = bitmap.height * ratio;
        canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        const texture = canvas.toDataURL("image/png");
        if (cursor) amend({ texture });
        else create("Plane", undefined, undefined, undefined, undefined, texture);
      } else {
        const { coords } = await importGeometry(f);
        create(f.name, undefined, coords);
      }
    } catch (e) {
      notify(e instanceof Error ? e.message : "Invalid file");
    }
  }
  async function obj() {
    if (!v) return;
    const { OBJExporter } = await import("three/examples/jsm/exporters/OBJExporter.js");
    const root = v.model.root.clone();
    root.traverse((child) => {
      for (const part of child.children.filter((item) => !item.visible)) child.remove(part);
    });
    root.updateMatrixWorld(true);
    download(s.name + ".obj", new OBJExporter().parse(root));
  }
  function operate(op: Operation) {
    if (!cursor || patch.locked) return;
    amend({ operations: [...(patch.operations || []), { ...op, id: crypto.randomUUID() }] });
    v?.clearMarker();
    report((rows) => [op.kind + " · " + cursor, ...rows]);
  }
  function run(action: string) {
    if (displays.includes(action) || ["Lit", "Unlit"].includes(action))
      return update({ display: action, wire: action === "Wireframe" });
    if (deformations.includes(action) || (meshOps.includes(action) && action !== "Combine"))
      return operate({ kind: action, ...(action === "Extrude faces" ? detail : {}) });
    switch (action) {
      case "Undo":
        return history.undo?.();
      case "Redo":
        return history.redo?.();
      case "Open…":
      case "Open scene":
      case "Open project…":
        return file.current?.click();
      case "Save scene":
      case "Download project":
      case "Download scene":
        history.save();
        return saveJson();
      case "New scene…":
      case "Open sample scene":
        set({ ...initialScene(slug), empty: action.startsWith("New") });
        pick("");
        seek(0);
        play(false);
        sculpt(false);
        return;
      case "Import OBJ…":
      case "Import glTF / GLB…":
      case "Import mesh or image…":
        return imported.current?.click();
      case "Import heightmap…":
        return heightFile.current?.click();
      case "Export OBJ":
        return obj();
      case "Export GLB":
        return glb();
      case "Export playable game…":
        return exportGame();
      case "Export…":
        return dialog("Export");
      case "Render image…":
        return renderFrame();
      case "Export PNG":
      case "Save viewport image":
        return output();
      case "Duplicate":
      case "Duplicate object":
        return terrain ? addNode(node.kind, true) : duplicate();
      case "Delete":
      case "Delete object":
        return terrain ? deleteNode() : drop();
      case "Select all":
        return terrain
          ? selectAllNodes(true)
          : select(labels.filter((l) => !s.edits[l.name]?.locked).map((l) => l.name));
      case "Select none":
      case "Deselect":
        selectAllNodes(false);
        pick("");
        v?.clearMarker();
        return;
      case "Group":
      case "Combine": {
        if (!v) return;
        const parts = v.model.parts.filter(
          (p) => selection.includes(p.name) && !s.edits[p.name]?.locked && p.group.visible,
        );
        const top = parts.filter(
          (p) => !parts.some((q) => p.group !== q.group && q.group.getObjectById(p.group.id)),
        );
        if (!top.length) return create("Group");
        try {
          const { coords, center } = packObjects(top.map((p) => p.group));
          create(
            action,
            undefined,
            coords,
            center,
            top.map((p) => p.name),
          );
        } catch (e) {
          notify(e instanceof Error ? e.message : "Cannot combine this selection");
        }
        return;
      }
      case "Ungroup": {
        const members = s.shapes.find((p) => p.id === cursor)?.children;
        if (!members) return notify("Select a group first");
        const edits = { ...s.edits, [cursor]: { ...patch, removed: true } };
        for (const id of members)
          edits[id] = { ...edits[id], visible: true, collection: undefined };
        update({ edits });
        select(members);
        return;
      }
      case "Reset transforms":
        return amend({ position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], keys: {} });
      case "Make prefab…":
        if (cursor) {
          update({ prefabs: [...new Set([...s.prefabs, cursor])] });
          openDock("Content");
          toggleDock(true);
        }
        return;
      case "Hide or show":
        return amend({ visible: patch.visible === false });
      case "Lock or unlock":
        return amend({ locked: !patch.locked });
      case "Snap to grid":
        return snapping(!snap);
      case "Grid":
        return update({ grid: !s.grid });
      case "Objects":
      case "Library":
      case "Outliner":
        return showLeft();
      case "Details":
      case "Attributes":
        return showRight();
      case "Timeline and materials":
      case "Graph":
      case "Content and graphs":
        return toggleDock(!dock);
      case "Frame scene":
      case "Frame selection":
        return v?.frameSelected();
      case "3D view":
      case "Frame all":
        return changeView("Perspective");
      case "Perspective":
      case "Map":
      case "Side":
      case "Top":
      case "Front":
        return changeView(action);
      case "One view":
      case "Four views":
        return split(action === "Four views");
      case "Play":
        if (game && playing) return pause(!paused);
        return play(!playing);
      case "Pause":
        return game ? pause(!paused) : play(false);
      case "Restart":
        v?.playGame(true);
        pause(false);
        return play(true);
      case "Step one frame":
        pause(true);
        v?.tick(1 / 60);
        return;
      case "Stop":
        return play(false);
      case "First frame":
      case "Last frame":
        play(false);
        seek(action === "First frame" ? 0 : s.frames);
        return;
      case "Next key":
      case "Previous key":
        play(false);
        seek(
          action === "Next key"
            ? (keyframes.find((k) => k > frame) ?? s.frames)
            : (keyframes.findLast((k) => k < frame) ?? 0),
        );
        return;
      case "Key transform":
      case "Set key":
        return keyframe();
      case "Delete keys at this frame":
      case "Delete key":
        return keyframe(true);
      case "Clear keys":
        return amend({ keys: {} });
      case "Auto key animated values":
        return autoKey(!auto);
      case "Loop playback":
        return repeat(!loop);
      case "Spin":
      case "Bounce": {
        const [x, y, z] = transform.position;
        const [a, b, c] = transform.rotation;
        const mid = { ...transform },
          end = { ...transform };
        if (action === "Spin") {
          mid.rotation = [a, b + 180, c];
          end.rotation = [a, b + 360, c];
        } else mid.position = [x, y + 1, z];
        seek(0);
        amend({ keys: { 0: transform, [Math.round(s.frames / 2)]: mid, [s.frames]: end } });
        return;
      }
      case "Graph editor…":
        return dialog("Graph editor");
      case "New from preset":
        tab("Presets");
        toggleLeft(true);
        return;
      case "Build now":
      case "Clear the cache and rebuild":
        return build();
      case "Build on every change":
        return update({ autoBuild: !s.autoBuild });
      case "Resolution":
        inspect("Build");
        toggleRight(true);
        return;
      case "Fit the graph":
        scale(
          Math.min(
            1.4,
            Math.max(0.28, (host.current?.clientWidth || 600) / (222 * s.chain.length)),
          ),
        );
        toggleDock(true);
        return;
      case "Show the output":
        previewNode("");
        selectAllNodes(false);
        return;
      case "Shortcuts":
        return dialog("Keyboard shortcuts");
      default:
        return dialog(action);
    }
  }
  useEffect(() => {
    function down(e: KeyboardEvent) {
      if (
        !v ||
        modal ||
        e.defaultPrevented ||
        (e.target as Element).closest("input,textarea,select,[contenteditable=true]")
      )
        return;
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") {
        if (playing) play(false);
        else if (terrain) run("Show the output");
        else {
          run("Deselect");
          sculpt(false);
        }
        return;
      }
      if (game && e.code === "KeyP" && !mod && playing) {
        e.preventDefault();
        pause(!paused);
        return;
      }
      if (game && playing) {
        if (
          [
            "KeyW",
            "KeyA",
            "KeyS",
            "KeyD",
            "ArrowLeft",
            "ArrowRight",
            "ArrowUp",
            "ArrowDown",
            "Space",
          ].includes(e.code)
        ) {
          e.preventDefault();
          v.active.add(e.code);
        }
        return;
      }
      const command: Record<string, string> = {
        KeyD: "Duplicate",
        KeyA: "Select all",
        KeyO: "Open…",
        KeyB: "Objects",
        KeyI: "Details",
        KeyJ: "Graph",
        KeyG: e.shiftKey ? "Ungroup" : "Group",
      };
      if (game) command.KeyP = "Play";
      if (terrain) command.Enter = "Build now";
      if (radial) command.KeyR = "Render image…";
      if (arm || e.shiftKey) command.KeyE = e.shiftKey ? "Export…" : "Extrude faces";
      if (mod) {
        if (command[e.code]) {
          e.preventDefault();
          run(command[e.code]);
        }
        return;
      }
      if (e.key === "?") return dialog("Keyboard shortcuts");
      if (e.code === "Delete" || e.code === "Backspace") return run("Delete");
      if (e.code === "KeyF") return run(terrain ? "Fit the graph" : "Frame selection");
      if (terrain) {
        if (e.code === "Digit1") run("3D view");
        if (e.code === "Digit2") run("Map");
        if (e.shiftKey && e.code === "KeyA") dialog("Add node");
        if (e.code === "KeyV") previewNode(preview ? "" : node.id);
        return;
      }
      if (arm && ["F8", "F9", "F10"].includes(e.key)) {
        e.preventDefault();
        componentMode(["Object", "Vertex", "Face"][Number(e.key.slice(1)) - 8]);
        return;
      }
      if (e.altKey && radial) {
        if (e.key === "1" || e.key === "4") {
          e.preventDefault();
          split(e.key === "4");
        }
        return;
      }
      if (game && e.code === "KeyB") {
        sculpt(!sculpting);
        return;
      }
      const hot: Record<string, string> = {
        Home: "First frame",
        End: "Last frame",
        Comma: "Previous key",
        Period: "Next key",
      };
      if (arm)
        Object.assign(hot, {
          KeyS: e.shiftKey ? "Delete key" : "Set key",
          KeyX: "Snap to grid",
          Digit4: "Wireframe",
          Digit5: "Shaded",
          Digit6: "Shaded + wire",
        });
      if (game)
        Object.assign(hot, {
          KeyG: "Grid",
          KeyS: "Snap to grid",
          KeyH: "Hide or show",
          Digit1: "Front",
          Digit3: "Side",
          Digit5: "Perspective",
          Digit7: "Top",
        });
      if (radial) Object.assign(hot, { KeyA: "Frame all", KeyK: "Key transform" });
      if (hot[e.code]) {
        e.preventDefault();
        run(hot[e.code]);
        return;
      }
      if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
        e.preventDefault();
        seek(Math.min(s.frames, Math.max(0, frame + (e.code === "ArrowLeft" ? -1 : 1))));
      }
      if (e.code === "Space" && !(e.target as Element).closest("button")) {
        e.preventDefault();
        play(!playing);
      }
      if (e.code === "KeyW") tool("translate");
      if (e.code === "KeyE") tool("rotate");
      if (e.code === "KeyR") tool("scale");
      if (e.code === "KeyQ") tool("select");
    }
    function up(e: KeyboardEvent) {
      v?.active.delete(e.code);
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  });
  return {
    history,
    report,
    run,
    selection,
    available,
    operate,
    component,
    componentMode,
    detail,
    sculpting,
    sculpt,
    brush,
    radius,
    strength,
    power,
    paused,
    allNodes,
    selectAllNodes,
    imported,
    importAsset,
    obj,
    s,
    update,
    camera,
    arm,
    radial,
    game,
    terrain,
    v,
    error,
    host,
    labels,
    cursor,
    pick,
    record,
    patch,
    amend,
    transform,
    frame,
    seek,
    playing,
    play,
    score,
    mode,
    tool,
    left,
    right,
    dock,
    toggleLeft,
    toggleRight,
    toggleDock,
    showLeft,
    showRight,
    loop,
    repeat,
    auto,
    autoKey,
    snap,
    snapping,
    local,
    inLocal,
    quad,
    split,
    view,
    changeView,
    panel,
    inspect,
    library,
    tab,
    bottom,
    openDock,
    modal,
    dialog,
    log,
    dial,
    setDial,
    cmd,
    assistant,
    render,
    renderFrame,
    file,
    heightFile,
    node,
    selectNode,
    preview,
    previewNode,
    buildTime,
    zoom,
    scale,
    graph,
    openGraph,
    keyframes,
    keyframe,
    drop,
    create,
    duplicate,
    saveJson,
    open,
    output,
    glb,
    editNode,
    addNode,
    deleteNode,
    preset,
    build,
    importHeight,
    exportHeight,
    exportGame,
  };
}
export type Editor = ReturnType<typeof useScene>;
