import { useEffect, useRef, useState, useMemo } from "react";
import {
  Group,
  Paintbrush,
  Pentagon,
  Dot,
  CloudRain,
  Axis3d,
  Box,
  Camera,
  ChartSpline,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Cone,
  Cylinder,
  Diamond,
  DiamondMinus,
  Download,
  Expand,
  Focus,
  FolderOpen,
  Grid2X2,
  Grid3X3,
  Hammer,
  Keyboard,
  Magnet,
  Maximize2,
  Minus,
  Mountain,
  MousePointer2,
  Move,
  Orbit,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pause,
  Pill,
  Play,
  Plus,
  Redo2,
  Repeat,
  Rotate3D,
  RotateCcw,
  Save,
  Scaling,
  SkipBack,
  SkipForward,
  Square,
  Sun,
  Torus,
  Undo2,
  Video,
  Waves,
  X,
} from "lucide-react";
import { Button, Header, Menu, Modal, Tool, notify } from "../ui";
import { terrainFormats, terrainFile } from "./scene-export";
import { type Editor, useScene } from "./scene-state";
import { Objects, Inspector, Palette, Tabs } from "./scene-panels";
import { shapes } from "./scene-models";
import { deformations, meshOps, displays } from "./scene-geometry";
import { nodeGroups, generateTerrain } from "./scene-landscape";
import "./scene.css";

function Menus({ m }: { m: Editor }) {
  const { camera, arm, game, terrain, radial } = m;
  const common = ["New scene…", "Open…", "Save scene"];
  const items: Record<string, string[]> = {
    File: camera
      ? ["Open scene", "Save scene", "Export PNG"]
      : terrain
        ? ["New from preset", "Open project…", "Download project", "Import heightmap…", "Export…"]
        : game
          ? ["New scene…", "Open…", "Download scene", "Export…", "Import mesh or image…"]
          : arm
            ? [
                "New scene…",
                "Open sample scene",
                "Open…",
                "Save scene",
                "Import OBJ…",
                "Export OBJ",
                "Save viewport image",
              ]
            : [...common, "Import glTF / GLB…", "Export GLB", "Render image…"],
    Edit: [
      "Undo",
      "Redo",
      ...(camera
        ? ["Duplicate object", "Delete object"]
        : arm
          ? ["Duplicate", "Delete", "Group", "Ungroup", "Reset transforms"]
          : terrain
            ? ["Duplicate", "Delete", "Select all", "Select none"]
            : game
              ? ["Duplicate", "Delete", "Select all", "Deselect", "Snap to grid"]
              : ["Duplicate", "Group", "Delete", "Select all", "Deselect"]),
    ],
    Create: m.available,
    Actor: [
      "Add",
      "Group",
      "Ungroup",
      "Make prefab…",
      "Hide or show",
      "Lock or unlock",
      "Frame scene",
    ],
    View: game
      ? [
          "Outliner",
          "Details",
          "Content and graphs",
          "Perspective",
          "Top",
          "Front",
          "Side",
          "Lit",
          "Unlit",
          "Wireframe",
          "Grid",
        ]
      : terrain
        ? [
            "3D view",
            "Map",
            "Shading",
            "Show the output",
            "Library",
            "Graph",
            "Details",
            "Fit the graph",
          ]
        : [
            "One view",
            "Four views",
            ...displays,
            "Frame selection",
            "Frame all",
            "Grid",
            "Objects",
            "Attributes",
            "Timeline and materials",
          ],
    Select: ["Select all", "Deselect"],
    Mesh: meshOps,
    Deform: deformations,
    Animate: [
      m.playing ? "Pause" : "Play",
      ...(arm
        ? [
            "First frame",
            "Last frame",
            "Set key",
            "Delete key",
            "Clear keys",
            "Spin",
            "Bounce",
            "Graph editor…",
          ]
        : [
            "Key transform",
            "Delete keys at this frame",
            "Auto key animated values",
            "Loop playback",
          ]),
    ],
    Play: ["Play", "Pause", "Step one frame", "Restart", "Stop", "Export playable game…"],
    Build: ["Build now", "Build on every change", "Resolution", "Clear the cache and rebuild"],
    Help: [radial ? "Shortcuts" : "Keyboard shortcuts"],
  };
  const disabled: Record<string, boolean> = {
    Undo: !m.history.undo,
    Redo: !m.history.redo,
    Pause: !m.playing,
    Stop: !m.playing,
    "Step one frame": !m.playing,
    "Delete key": !m.keyframes.includes(m.frame),
  };
  const check: Record<string, boolean> = {
    "One view": !m.quad,
    "Four views": m.quad,
    Grid: m.s.grid,
    "Loop playback": m.loop,
    "Auto key animated values": m.auto,
    "Snap to grid": m.snap,
    "Build on every change": m.s.autoBuild,
    Library: m.left,
    Objects: m.left,
    Outliner: m.left,
    Details: m.right,
    Attributes: m.right,
    Graph: m.dock,
    "Content and graphs": m.dock,
    "Timeline and materials": m.dock,
  };
  const shortcuts: Record<string, string> = {
    "Open…": "⌘O",
    "Save scene": "⌘S",
    "Download scene": "⌘S",
    "Download project": "⌘S",
    Duplicate: "⌘D",
    Undo: "⌘Z",
    Redo: "⇧⌘Z",
    "Select all": "⌘A",
    Deselect: "Esc",
    Group: "⌘G",
    Ungroup: "⇧⌘G",
    Play: game ? "⌘P" : "Space",
    "Set key": "S",
    "Key transform": "K",
    "Build now": "⌘↵",
    "Extrude faces": "⌘E",
    "Render image…": "⌘R",
    "Keyboard shortcuts": "?",
  };
  const names = camera
    ? "File Edit"
    : arm
      ? "File Edit Create Select Mesh Animate Help"
      : game
        ? "File Edit Actor View Play Help"
        : terrain
          ? "File Edit View Build Help"
          : "File Edit Create Deform View Animate Help";
  return (
    <div className="sc-menus">
      {names.split(" ").map((key) => (
        <Menu
          key={key}
          trigger={
            <>
              {key}
              {camera && <ChevronDown size={13} />}
            </>
          }
          items={items[key].map((label) => ({
            label,
            onClick: () => (key === "Create" ? m.create(label) : m.run(label)),
            disabled:
              disabled[label] ??
              (!terrain &&
                !m.cursor &&
                (key === "Deform" ||
                  key === "Mesh" ||
                  [
                    "Delete",
                    "Delete object",
                    "Duplicate",
                    "Duplicate object",
                    "Make prefab…",
                    "Hide or show",
                    "Lock or unlock",
                    "Ungroup",
                    "Key transform",
                    "Set key",
                    "Reset transforms",
                  ].includes(label))),
            checked: check[label] ?? (label === m.view || label === m.s.display ? true : undefined),
            shortcut: camera || key === "Create" ? undefined : shortcuts[label],
          }))}
        />
      ))}
    </div>
  );
}
function PanelSwitches({ m, all = false }: { m: Editor; all?: boolean }) {
  return (
    <>
      {(all || !m.radial) && (
        <Tool label="Objects panel" icon={PanelLeft} onClick={m.showLeft} active={m.left} />
      )}
      {!m.camera && (
        <Tool
          label="Toggle dock"
          icon={PanelBottom}
          onClick={() => m.toggleDock(!m.dock)}
          active={m.dock}
        />
      )}
      <Tool label="Inspector panel" icon={PanelRight} onClick={m.showRight} active={m.right} />
    </>
  );
}
function Top({ m }: { m: Editor }) {
  const { s, game, arm, camera, terrain, radial, history } = m;
  const embedded = game || radial || terrain;
  return (
    <>
      <Header
        icon={terrain ? Mountain : radial ? Orbit : Axis3d}
        hideHistory={camera}
        undo={history.undo}
        redo={history.redo}
        subtitle={arm ? s.name : embedded ? <Menus m={m} /> : null}
        actions={
          <>
            {(game || terrain || radial) && (
              <Tool
                label="Keyboard shortcuts"
                icon={Keyboard}
                onClick={() => m.dialog("Keyboard shortcuts")}
              />
            )}
            {radial && (
              <Tool icon={FolderOpen} label="Open" onClick={() => m.file.current?.click()} />
            )}
            {(radial || arm) && (
              <Tool label="Save scene" icon={Save} onClick={() => m.run("Save scene")} />
            )}
            {(game || terrain) && (
              <Tool icon={Download} label="Download project" onClick={m.saveJson} />
            )}
            {game && (
              <Button onClick={() => m.play(!m.playing)}>
                {m.playing ? <Square size={14} /> : <Play size={14} color="#039866" />}
                {m.playing ? "Stop" : "Play"}
              </Button>
            )}
            {terrain && (
              <Button onClick={m.build}>
                <Hammer size={14} />
                Build
              </Button>
            )}
            <Button
              variant="primary"
              onClick={() =>
                camera ? m.run("Save scene") : radial ? m.glb() : arm ? m.obj() : m.dialog("Export")
              }
            >
              {radial ? <Box size={15} /> : <Download size={15} />}
              {camera ? "Save scene" : radial ? "Export GLB" : "Export"}
            </Button>
          </>
        }
      />
      <div className={"ws-toolbar sc-top " + (embedded ? "sc-mobile" : "")}>
        <Menus m={m} />
        <span className="ws-spacer" />
        {camera && (
          <>
            <span>{s.name}</span>
            <Tool label="Undo" icon={Undo2} disabled={!history.undo} onClick={history.undo} />
            <Tool label="Redo" icon={Redo2} disabled={!history.redo} onClick={history.redo} />
          </>
        )}
        <div className={arm ? "sc-tools" : "sc-tools sc-mobile"}>
          <PanelSwitches m={m} all />
        </div>
      </div>
    </>
  );
}
function Modes({ m }: { m: Editor }) {
  return (
    <>
      {(
        [
          { name: "Select", value: "select", icon: MousePointer2 },
          { name: "Move", value: "translate", icon: Move },
          { name: "Rotate", value: "rotate", icon: Rotate3D },
          { name: "Scale", value: "scale", icon: Scaling },
        ] as const
      ).map(({ name, icon, value }) => (
        <Tool
          label={name}
          key={name}
          icon={icon}
          active={m.mode === value}
          onClick={() => m.tool(value)}
        />
      ))}
    </>
  );
}
function Shelf({ m }: { m: Editor }) {
  const { arm, radial } = m;
  if (arm)
    return (
      <div className="ws-toolbar">
        <Tabs items={["Polygons", "Modeling", "Animation"]} active={m.dial} select={m.setDial} />
        <span className="ws-divider" />
        {m.dial === "Polygons" &&
          shapes.map((kind, i) => {
            const Icon = [Box, Circle, Cylinder, Cone, Torus, Square, Pill, Box][i];
            return (
              <Button key={kind} variant="ghost" onClick={() => m.create(kind)}>
                <Icon size={15} />
                {kind}
              </Button>
            );
          })}
        {(m.dial === "Modeling"
          ? [
              "Extrude faces",
              "Subdivide",
              "Mirror",
              "Combine",
              "Triangulate",
              "Smooth normals",
              "Group",
              "Ungroup",
            ]
          : m.dial === "Animation"
            ? ["Set key", "Delete key", "Spin", "Bounce", "Clear keys", "Graph editor…"]
            : []
        ).map((label) => (
          <Button
            variant="ghost"
            key={label}
            disabled={!m.cursor && label !== "Graph editor…"}
            onClick={() => m.run(label)}
          >
            {label.replace(" faces", "").replace(" normals", "")}
          </Button>
        ))}
      </div>
    );
  if (radial)
    return (
      <div className="ws-toolbar">
        <Tool icon={PanelLeft} label="Objects" onClick={m.showLeft} active={m.left} />
        <span className="ws-divider" />
        <Modes m={m} />
        <Tabs
          items={["World", "Local"]}
          active={m.local ? "Local" : "World"}
          select={(t) => m.inLocal(t === "Local")}
        />
        <Button variant={m.snap ? "outline" : "ghost"} onClick={() => m.snapping(!m.snap)}>
          <Magnet size={14} />
          Snap
        </Button>
        <span className="ws-divider" />
        <Button variant="ghost" onClick={() => m.create("Cube")}>
          <Box size={15} />
          Cube
        </Button>
        <Tool icon={Circle} label="Sphere" onClick={() => m.create("Sphere")} />
        <Menu
          label="More shapes and objects"
          trigger={<ChevronDown size={15} />}
          items={m.available.map((label) => ({ label, onClick: () => m.create(label) }))}
        />
        <Button variant="ghost" onClick={() => m.create("Cloner")}>
          Cloner
        </Button>
        <Tool label="Sun" icon={Sun} onClick={() => m.create("Sun")} />
        <Tool label="Camera" icon={Camera} onClick={() => m.create("Camera")} />
        <span className="ws-spacer" />
        <Tool label="One view" icon={Square} active={!m.quad} onClick={() => m.split(false)} />
        <Tool label="Four views" icon={Grid2X2} active={m.quad} onClick={() => m.split(true)} />
        <Button onClick={m.renderFrame}>
          <Camera size={15} />
          Render
        </Button>
        <PanelSwitches m={m} />
      </div>
    );
  return null;
}
function ViewMenu({ m }: { m: Editor }) {
  return (
    <Menu
      label="Camera views"
      trigger={
        <>
          {m.terrain ? (
            <>
              <Video size={14} />
              Views
            </>
          ) : (
            m.view
          )}
          <ChevronDown size={12} />
        </>
      }
      items={(m.game
        ? ["Perspective", "Top", "Front", "Side", "Lit", "Unlit", "Wireframe"]
        : ["Perspective", "Front", "Right", "Top", "Left", "Bottom", "Back", "Close", "Wide"]
      ).map((name) => ({
        label: name,
        onClick: () => (m.game ? m.run(name) : m.changeView(name)),
        checked: m.view === name || m.s.display === name,
      }))}
    />
  );
}
function CanvasTools({ m }: { m: Editor }) {
  const { s, update } = m;
  if (m.camera)
    return (
      <div className="ws-toolbar">
        <Menu
          trigger={
            <>
              <Plus size={15} />
              Add object
              <ChevronDown size={12} />
            </>
          }
          items={m.available.map((label) => ({ label, onClick: () => m.create(label) }))}
        />
        <Button variant="ghost" onClick={() => m.changeView("Perspective")}>
          <Maximize2 size={14} />
          Frame all
        </Button>
        <Button variant={s.wire ? "outline" : "ghost"} onClick={() => update({ wire: !s.wire })}>
          <Grid3X3 size={14} />
          Wireframe
        </Button>
        <span className="ws-spacer" />
        <small>Drag to orbit · Scroll to zoom · Click to select</small>
      </div>
    );
  if (m.arm)
    return (
      <div className="ws-toolbar">
        <ViewMenu m={m} />
        <span className="ws-divider" />
        {["Object", "Vertex", "Face"].map((mode, i) => (
          <Tool
            key={mode}
            icon={[Box, Dot, Pentagon][i]}
            label={mode + " mode (F" + (8 + i) + ")"}
            active={m.component === mode}
            onClick={() => m.componentMode(mode)}
          />
        ))}
        <Menu
          label="Shading"
          trigger={
            <>
              {s.display}
              <ChevronDown size={12} />
            </>
          }
          items={displays
            .filter((t) => t !== "Clay")
            .map((label) => ({ label, onClick: () => m.run(label), checked: s.display === label }))}
        />
        <span className="ws-spacer" />
        <Tool icon={Magnet} label="Snap" active={m.snap} onClick={() => m.snapping(!m.snap)} />
        <Tool
          icon={Grid3X3}
          label="Grid"
          active={s.grid}
          onClick={() => update({ grid: !s.grid })}
        />
        <span className="ws-divider" />
        <Tool icon={Focus} label="Frame selected" onClick={() => m.v?.frameSelected()} />
        <Tool icon={Grid2X2} label="Four views" onClick={() => m.split(!m.quad)} active={m.quad} />
      </div>
    );
  if (m.terrain)
    return (
      <div className="ws-toolbar">
        <Tabs
          items={["3D view", "Map"]}
          active={m.view === "Map" ? "Map" : "3D view"}
          select={(t) => m.changeView(t === "Map" ? "Map" : "Perspective")}
        />
        <Menu
          label="Shading"
          trigger={
            <>
              {s.mode}
              <ChevronDown size={14} />
            </>
          }
          items={["Material", "Elevation", "Slope", "Normals", "Mask"].map((mode) => ({
            label: mode,
            onClick: () => update({ mode }),
          }))}
        />
        <span className="ws-divider" />
        <Tool
          label="Water"
          icon={Waves}
          active={s.water}
          onClick={() => update({ water: !s.water })}
        />
        <Tool
          label="Contours"
          icon={ChartSpline}
          active={s.contour}
          onClick={() => update({ contour: !s.contour })}
        />
        <Tool
          label="Kilometre grid"
          icon={Grid3X3}
          active={s.grid}
          onClick={() => update({ grid: !s.grid })}
        />
        <Tool
          label="Shadows"
          icon={Sun}
          active={s.shadows}
          onClick={() => update({ shadows: !s.shadows })}
        />
        <span className="ws-spacer" />
        <small>
          {Math.round((m.v?.surface?.low || 0) * 380)}–{Math.round((m.v?.surface?.high || 0) * 380)}{" "}
          m
        </small>
      </div>
    );
  return null;
}
function Viewport({ m }: { m: Editor }) {
  const { game, terrain, radial, camera, s, playing } = m;
  const inPlay = game && playing;
  function hold(code: string, pressed: boolean) {
    if (pressed) m.v?.active.add(code);
    else m.v?.active.delete(code);
  }
  return (
    <div className="sc-view">
      <div className="sc-host" ref={m.host} />
      {m.error && <p role="alert">{m.error}</p>}
      {game && !inPlay && (
        <div className="sc-overlay sc-vertical">
          <Modes m={m} />
          <Tool
            label="Sculpt the landscape"
            active={m.sculpting}
            icon={Paintbrush}
            onClick={() => m.sculpt(!m.sculpting)}
          />
          {m.sculpting && (
            <div className="sc-brush">
              Radius
              <input
                aria-label="Brush radius"
                type="range"
                min=".2"
                max="2"
                step=".05"
                value={m.brush}
                onChange={(e) => m.radius(+e.target.value)}
              />
              Strength
              <input
                aria-label="Brush strength"
                type="range"
                min=".05"
                max=".5"
                step=".01"
                value={m.strength}
                onChange={(e) => m.power(+e.target.value)}
              />
              Click to raise · Shift to lower
            </div>
          )}
        </div>
      )}
      {radial && (
        <div className="sc-overlay sc-view-menu">
          <ViewMenu m={m} />
          <Menu
            trigger={
              <>
                {s.display}
                <ChevronDown size={12} />
              </>
            }
            items={displays.map((label) => ({
              label,
              onClick: () => m.run(label),
              checked: s.display === label,
            }))}
          />
        </div>
      )}
      {(terrain || game || radial) && !inPlay && (
        <div className="sc-overlay sc-float">
          {(game || terrain) && <ViewMenu m={m} />}
          {game && (
            <>
              <Tool
                label="Snap"
                icon={Magnet}
                active={m.snap}
                onClick={() => m.snapping(!m.snap)}
              />
              <Tool
                label="Grid"
                icon={Grid3X3}
                active={s.grid}
                onClick={() => m.update({ grid: !s.grid })}
              />
            </>
          )}
          {radial && (
            <Tool label="Frame selected" icon={Focus} onClick={() => m.v?.frameSelected()} />
          )}
          <Tool
            label={terrain ? "Reset camera" : "Frame scene"}
            icon={terrain ? RotateCcw : Expand}
            onClick={() => m.changeView("Perspective")}
          />
        </div>
      )}
      {(camera || game || terrain || radial) && (
        <div className="sc-tag">
          {camera
            ? "Perspective · " + (s.wire ? "Wireframe" : "Shaded")
            : terrain
              ? "≈ 2 km"
              : radial
                ? m.labels.length + " objects · frame " + m.frame
                : inPlay
                  ? "WASD to move · Space to jump · Esc to stop"
                  : m.cursor || "Click something to select it"}
        </div>
      )}
      {inPlay && (
        <>
          <strong className="sc-overlay sc-score">
            {m.score >= s.goal
              ? s.win
              : (m.paused ? "Paused · " : "") + s.collectedText + " · " + m.score + " / " + s.goal}
          </strong>
          <div className="sc-overlay sc-gamepad">
            {["KeyA", "KeyW", "KeyS", "KeyD", "Space"].map((key, i) => (
              <button
                type="button"
                key={key}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  hold(key, true);
                }}
                onLostPointerCapture={() => hold(key, false)}
              >
                {["←", "↑", "↓", "→", "Jump"][i]}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
function KeyTools({ m }: { m: Editor }) {
  return (
    <>
      <Button variant="ghost" onClick={() => m.keyframe()} disabled={!m.cursor}>
        <Diamond size={14} />
        Set key
      </Button>
      <Button
        variant="ghost"
        onClick={() => m.keyframe(true)}
        disabled={!m.keyframes.includes(m.frame)}
      >
        <DiamondMinus size={14} />
        Delete key
      </Button>
      <Button onClick={() => m.autoKey(!m.auto)} variant={m.auto ? "primary" : "outline"}>
        Auto
      </Button>
      <Button onClick={() => m.dialog("Graph editor")} variant="ghost">
        <ChartSpline size={15} />
        Graph editor
      </Button>
    </>
  );
}
function Transport({ m }: { m: Editor }) {
  const { frame, s, arm, radial, camera } = m;
  const jump = (n: number) => {
    m.play(false);
    m.seek(Math.min(s.frames, Math.max(0, n)));
  };
  return (
    <div className="ws-toolbar sc-transport">
      {arm && (
        <>
          <small>{m.cursor ? m.selection.length + " selected" : "Nothing selected"}</small>
          <span className="ws-spacer" />
        </>
      )}
      {!camera && (
        <>
          <Tool label="First frame" icon={SkipBack} onClick={() => jump(0)} />
          {arm && (
            <Tool icon={DiamondMinus} label="Previous key" onClick={() => m.run("Previous key")} />
          )}
          <Tool label="Previous frame" icon={ChevronLeft} onClick={() => jump(frame - 1)} />
        </>
      )}
      <Tool
        className={camera ? "" : "sc-play"}
        label={m.playing ? "Pause" : "Play animation"}
        icon={m.playing ? Pause : Play}
        onClick={() => m.play(!m.playing)}
      />
      {!camera && (
        <>
          <Tool label="Next frame" icon={ChevronRight} onClick={() => jump(frame + 1)} />
          {arm && <Tool icon={Diamond} label="Next key" onClick={() => m.run("Next key")} />}
          <Tool label="Last frame" icon={SkipForward} onClick={() => jump(s.frames)} />
        </>
      )}
      {camera && (
        <>
          <small>{String(frame).padStart(3, "0")} f</small>
          <input
            type="range"
            min={0}
            max={s.frames}
            value={frame}
            onChange={(e) => jump(+e.target.value)}
            aria-label="Frame"
          />
          <Button onClick={() => m.keyframe()}>Set key</Button>
        </>
      )}
      {radial && (
        <>
          <input
            aria-label="Frame"
            className="ws-input"
            type="number"
            value={frame}
            onChange={(e) => jump(+e.target.value)}
          />
          <small>
            / {s.frames} · {(frame / s.fps).toFixed(2)}s
          </small>
          <span className="ws-spacer" />
        </>
      )}
      {!camera && (
        <Tool label="Loop" icon={Repeat} active={m.loop} onClick={() => m.repeat(!m.loop)} />
      )}
      {radial && (
        <>
          <Button variant="ghost" onClick={() => m.autoKey(!m.auto)}>
            {m.auto ? "● Auto key" : "Auto key"}
          </Button>
          <Button disabled={!m.cursor} onClick={() => m.keyframe(m.keyframes.includes(frame))}>
            <Diamond size={13} />
            Key
          </Button>
        </>
      )}
      {arm && (
        <>
          <span className="ws-spacer" />
          <small>
            {m.transform.position.map((x, i) => "XYZ"[i] + " " + x.toFixed(2)).join(" ")}
          </small>
        </>
      )}
    </div>
  );
}
function Timeline({ m }: { m: Editor }) {
  const { s, frame, arm, cursor } = m;
  const channels = Object.entries(s.edits).filter(
    ([, value]) => Object.keys(value.keys || {}).length,
  );
  const keys = Array.from(
    new Set(channels.flatMap(([, value]) => Object.keys(value.keys || {}).map(Number))),
  );
  const selected = Object.entries(m.patch.keys || {});
  function markers(frames: number[]) {
    return frames
      .filter((n) => n <= s.frames)
      .map((n) => (
        <button
          title={"Frame " + n}
          aria-label={"Go to key " + n}
          key={n}
          type="button"
          style={{ left: (100 * n) / s.frames + "%" }}
          onClick={() => m.seek(n)}
        />
      ));
  }
  return (
    <div className={"sc-timeline " + (arm ? "sc-arm-time" : "")}>
      <div className="ws-scroll">
        <div className="sc-track">
          <div className="sc-track-name">
            {arm ? (
              <input
                className="ws-input"
                type="number"
                aria-label="Current frame"
                value={frame}
                min={0}
                max={s.frames}
                onChange={(e) => m.seek(Math.min(s.frames, Math.max(0, +e.target.value)))}
              />
            ) : (
              "ANIMATED"
            )}
          </div>
          <div className="sc-marks">
            {Array.from({ length: arm ? 16 : 6 }, (_, i) => i * (arm ? 12 : 50)).map((n) => (
              <span key={n}>{n}</span>
            ))}
            <input
              type="range"
              min={0}
              max={s.frames}
              aria-label="Timeline position"
              value={frame}
              onChange={(e) => m.seek(+e.target.value)}
            />
          </div>
        </div>
        {!arm &&
          channels.map(([name, edit]) => (
            <div className="sc-track" key={name}>
              <button type="button" className="sc-track-name" onClick={() => m.pick(name)}>
                <ChevronRight size={13} />
                {edit.label || name}
              </button>
              <div className="sc-line">{markers(Object.keys(edit.keys || {}).map(Number))}</div>
            </div>
          ))}
        {arm && (
          <div className="sc-track">
            <div className="sc-track-name" />
            <div className="sc-line">{markers(keys)}</div>
          </div>
        )}
        {arm && m.graph && (
          <div className="sc-chart">
            {cursor} · Rotation
            <svg viewBox="0 0 500 64" preserveAspectRatio="none">
              {["red", "green", "blue"].map((color, i) => (
                <polyline
                  key={color}
                  fill="none"
                  stroke={color}
                  strokeWidth="1.3"
                  points={selected
                    .map(([n, p]) =>
                      [(Number(n) * 500) / s.frames, 32 - p.rotation[i] * 0.36].join(","),
                    )
                    .join(" ")}
                />
              ))}
            </svg>
          </div>
        )}
      </div>
      {arm && (
        <div className="ws-toolbar">
          <KeyTools m={m} />
          <span className="ws-spacer" />
          Range 0 to{" "}
          <input
            aria-label="Last frame"
            className="ws-input"
            type="number"
            value={s.frames}
            onChange={(e) => m.update({ frames: Math.max(1, Math.min(600, +e.target.value)) })}
          />
          <select
            aria-label="Frames per second"
            className="ws-input"
            value={s.fps}
            onChange={(e) => m.update({ fps: +e.target.value })}
          >
            {[12, 24, 30, 60].map((n) => (
              <option value={n} key={n}>
                {n} fps
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
function NodeGraph({ m }: { m: Editor }) {
  const { s, zoom, scale } = m;
  const wrap = useRef<HTMLDivElement>(null);
  const images = useMemo(
    () =>
      s.chain.map((_, i) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 45;
        const ctx = canvas.getContext("2d")!;
        const image = ctx.createImageData(45, 45);
        const { geo, heights, high, low } = generateTerrain({
          chain: s.chain.slice(0, i + 1),
          resolution: 44,
          relief: 1,
          contour: false,
          mode: "Height",
          heightmap: s.heightmap,
        });
        heights.forEach((h, k) => {
          const level = (255 * (h - low)) / Math.max(0.001, high - low);
          image.data.set([level, level, level, 255], 4 * k);
        });
        ctx.putImageData(image, 0, 0);
        geo.dispose();
        return canvas.toDataURL();
      }),
    [s.chain, s.heightmap],
  );
  useEffect(() => {
    wrap.current
      ?.querySelector("[aria-current=true]")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [m.node.id]);
  function reorder(source: string, index: number) {
    const chain = [...s.chain];
    const previous = chain.findIndex((n) => n.id === source);
    if (previous < 0) return;
    const [item] = chain.splice(previous, 1);
    chain.splice(index, 0, item);
    m.update({ chain });
  }
  return (
    <div className="sc-graph">
      <div className="ws-toolbar">
        Graph{" "}
        <small>{s.chain.length} nodes · Drag nodes to reorder · Double-click to preview</small>
        <span className="ws-spacer" />
        <Tool label="Close graph" icon={ChevronDown} onClick={() => m.toggleDock(false)} />
      </div>
      <div
        ref={wrap}
        className="sc-nodes"
        onDoubleClick={(e) => {
          if (e.target === e.currentTarget) m.dialog("Add node");
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          const kind = e.dataTransfer.getData("text/plain");
          if (Object.values(nodeGroups).flat().includes(kind)) m.addNode(kind);
        }}
      >
        {s.chain.map((node, index) => (
          <button
            key={node.id}
            type="button"
            aria-current={node === m.node || m.allNodes}
            style={{ zoom, opacity: node.enabled ? 1 : 0.48 }}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("application/x-node", node.id)}
            onDrop={(e) => reorder(e.dataTransfer.getData("application/x-node"), index)}
            onClick={() => {
              m.selectAllNodes(false);
              m.selectNode(node.id);
              m.inspect("Node");
            }}
            onDoubleClick={() => m.previewNode(m.preview ? "" : node.id)}
          >
            <b>
              <CloudRain size={16} />
              {node.name}
            </b>
            <span>
              Terrain
              <i
                style={{ backgroundImage: "url(" + images[index] + ")", backgroundSize: "cover" }}
              />
              Height
            </span>
          </button>
        ))}
      </div>
      <div className="sc-zoom">
        <Tool label="Zoom out" icon={Minus} onClick={() => scale(Math.max(0.35, zoom - 0.1))} />
        {Math.round(zoom * 100)}%
        <Tool label="Zoom in" icon={Plus} onClick={() => scale(Math.min(1.4, zoom + 0.1))} />
        <Tool
          label="Fit graph"
          icon={Expand}
          onClick={() =>
            scale(Math.max(0.28, (wrap.current?.clientWidth || 600) / (222 * s.chain.length)))
          }
        />
      </div>
    </div>
  );
}
function Gameplay({ m }: { m: Editor }) {
  const { s, update } = m;
  const [active, choose] = useState("0");
  const [selected, select] = useState("0");
  const [scale, resize] = useState(1);
  const graph = s.graphs.find((g) => g.id === active) || s.graphs[0];
  const step = graph?.steps.find((n) => n.id === selected);
  const change = (patch: Partial<typeof graph>) =>
    update({ graphs: s.graphs.map((g) => (g === graph ? { ...g, ...patch } : g)) });
  const edit = (patch: Partial<NonNullable<typeof step>>) =>
    change({ steps: graph.steps.map((n) => (n === step ? { ...n, ...patch } : n)) });
  function add(kind: string) {
    const entry = { kind, id: crypto.randomUUID(), value: "", seconds: 2 };
    change({ steps: [...graph.steps, entry] });
    select(entry.id);
  }
  function test() {
    const lines = graph.steps.map((n) => n.value || n.kind);
    for (const n of graph.steps) {
      if (n.kind === "Show message" && n.value) notify(n.value);
      if (n.kind === "Switch light") update({ brightness: s.brightness > 0 ? 0 : 2.7 });
      if (n.kind === "Rotate" && m.cursor) m.run("Spin");
    }
    m.report((previous) => ["Test " + graph.name + " · " + lines.join(" → "), ...previous]);
    notify(lines.join(" → ") || "Add a node");
  }
  return (
    <>
      <div className="ws-toolbar">
        <Button
          onClick={() => {
            const id = crypto.randomUUID();
            update({
              graphs: [...s.graphs, { id, name: "Graph " + (s.graphs.length + 1), steps: [] }],
            });
            choose(id);
            select("");
          }}
        >
          New graph
        </Button>
        {graph && (
          <>
            <Menu
              trigger="Add node"
              items={[
                "On start",
                "On pickup",
                "On overlap",
                "On score",
                "Add score",
                "Show message",
                "Switch light",
                "Rotate",
              ].map((label) => ({ label, onClick: () => add(label) }))}
            />
            <Tool
              icon={Expand}
              label="Fit graph"
              onClick={() =>
                resize(
                  scale === 1
                    ? Math.max(0.4, Math.min(0.9, 3 / Math.max(1, graph.steps.length)))
                    : 1,
                )
              }
            />
            <Tool
              icon={X}
              label="Delete selected nodes"
              disabled={!step}
              onClick={() => change({ steps: graph.steps.filter((n) => n !== step) })}
            />
            <Button onClick={test}>Test</Button>
            <input
              aria-label="Graph name"
              className="ws-input"
              value={graph.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          </>
        )}
      </div>
      <div className="sc-gameflow">
        <div className="ws-scroll">
          {s.graphs.map((g) => (
            <div key={g.id} className="sc-row">
              <Button
                variant={g === graph ? "outline" : "ghost"}
                onClick={() => {
                  choose(g.id);
                  select(g.steps[0]?.id || "");
                }}
              >
                {g.name}
              </Button>
              <Tool
                icon={X}
                label={"Delete " + g.name}
                onClick={() => update({ graphs: s.graphs.filter((other) => other !== g) })}
              />
            </div>
          ))}
        </div>
        {graph && (
          <>
            <div className="sc-flow" style={{ zoom: scale }}>
              {graph.steps.map((n) => (
                <Button
                  variant={step === n ? "primary" : "outline"}
                  key={n.id}
                  onClick={() => select(n.id)}
                >
                  {n.kind}
                </Button>
              ))}
            </div>
            {step && (
              <div className="ws-scroll">
                <b>{step.kind}</b>
                <label>
                  Text
                  <input
                    className="ws-input"
                    aria-label="Text"
                    value={step.value}
                    onChange={(e) => edit({ value: e.target.value })}
                  />
                </label>
                <label>
                  Seconds
                  <input
                    className="ws-input"
                    aria-label="Seconds"
                    type="number"
                    min={0}
                    value={step.seconds}
                    onChange={(e) => edit({ seconds: +e.target.value })}
                  />
                </label>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
function OutputLog({ m }: { m: Editor }) {
  const [output, set] = useState("Editor");
  return (
    <>
      <Tabs items={["Editor", "Game"]} active={output} select={set} />
      <pre className="ws-scroll">
        {(output === "Editor" ? m.log : m.log.filter((line) => line.startsWith("Test"))).join("\n")}
      </pre>
    </>
  );
}
function Dock({ m }: { m: Editor }) {
  if (m.camera || m.arm) return <Transport m={m} />;
  if (!m.dock || (m.game && m.playing)) return null;
  if (m.terrain) return <NodeGraph m={m} />;
  return (
    <div className="sc-dock ws-column">
      <div className="ws-toolbar">
        <Tabs
          active={m.bottom}
          items={m.game ? ["Content", "Gameplay graph", "Output"] : ["Timeline", "Materials"]}
          select={m.openDock}
        />
        <span className="ws-spacer" />
        <Tool label="Close dock" icon={X} onClick={() => m.toggleDock(false)} />
      </div>
      {m.bottom === "Timeline" ? (
        <>
          <Transport m={m} />
          <Timeline m={m} />
        </>
      ) : m.bottom === "Output" ? (
        <OutputLog m={m} />
      ) : m.bottom === "Gameplay graph" ? (
        <Gameplay m={m} />
      ) : (
        <Palette m={m} />
      )}
    </div>
  );
}
function Curves({ m }: { m: Editor }) {
  const [channel, set] = useState<"position" | "rotation" | "scale">("position");
  const values = m.keyframes.map((f) => m.patch.keys![f][channel]);
  const min = Math.min(0, ...values.flat()),
    max = Math.max(1, ...values.flat());
  const y = (v: number) => 160 - (140 * (v - min)) / (max - min);
  const x = (frame: number) => 24 + (392 * frame) / m.s.frames;
  return (
    <>
      <p>{m.cursor || "Select an object to see its curves."}</p>
      <Tabs
        items={["Move", "Rotate", "Scale"]}
        active={channel === "position" ? "Move" : channel === "scale" ? "Scale" : "Rotate"}
        select={(t) => set(t === "Move" ? "position" : t === "Rotate" ? "rotation" : "scale")}
      />
      <svg
        viewBox="0 0 448 182"
        onClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          m.seek(
            Math.round(
              m.s.frames *
                Math.max(0, Math.min(1, (((e.clientX - b.left) * 448) / b.width - 24) / 392)),
            ),
          );
        }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <path d={"M24 " + (160 - 140 * t) + "h392"} stroke="currentColor" opacity=".14" />
            <text x="0" y={160 - 140 * t} fontSize="10" fill="currentColor">
              {+(min + t * (max - min)).toFixed(2)}
            </text>
          </g>
        ))}
        {["#f35a56", "#16b47b", "#2987ec"].map((color, i) => (
          <g key={color} stroke={color}>
            <polyline
              fill="none"
              strokeWidth="1.5"
              points={values.map((p, j) => [x(m.keyframes[j]), y(p[i])].join(",")).join(" ")}
            />
            {values.map((p, j) => (
              <circle key={m.keyframes[j]} cx={x(m.keyframes[j])} cy={y(p[i])} r="3" fill={color} />
            ))}
          </g>
        ))}
        <path d={"M" + x(m.frame) + " 0v170"} stroke="currentColor" />
        <text x={x(m.frame)} y="181" fontSize="10" fill="currentColor">
          {m.frame}
        </text>
      </svg>
      <div className="sc-row">
        <Button onClick={() => m.keyframe()}>Set key</Button>
        <Button onClick={() => m.keyframe(true)}>Delete key</Button>
      </div>
    </>
  );
}
function TerrainDownload({ m }: { m: Editor }) {
  const [format, choose] = useState(terrainFormats[0]);
  const [resolution, size] = useState(m.s.resolution);
  const [saving, save] = useState(false);
  return (
    <>
      <p>12 km tile · elevations in metres</p>
      <div className="sc-export">
        {terrainFormats.map((label, i) => (
          <Button
            variant={label === format ? "primary" : "outline"}
            key={label}
            onClick={() => choose(label)}
          >
            {label}{" "}
            <small>
              {[".PNG", ".R16", ".R32", ".EXR", ".PNG", ".PNG", ".PNG", ".OBJ", ".GLB", ".ZIP"][i]}
            </small>
          </Button>
        ))}
      </div>
      <label>
        Resolution{" "}
        <select value={resolution} onChange={(e) => size(+e.target.value)}>
          {[128, 192, 256, 384, 512].map((n) => (
            <option key={n} value={n}>
              {n} × {n} · {(12000 / (n - 1)).toFixed(1)} m cells
            </option>
          ))}
        </select>
      </label>
      <div className="sc-row">
        <Button onClick={() => m.dialog("")}>Cancel</Button>
        <Button
          variant="primary"
          disabled={saving}
          onClick={async () => {
            save(true);
            try {
              await terrainFile(m.s, resolution, format);
              m.dialog("");
            } catch {
              notify("Could not save terrain. Try a smaller resolution.");
            } finally {
              save(false);
            }
          }}
        >
          {saving ? "Building…" : "Save " + format}
        </Button>
      </div>
    </>
  );
}
function Dialogs({ m }: { m: Editor }) {
  const close = () => m.dialog("");
  return (
    <>
      <input
        type="file"
        hidden
        ref={m.imported}
        aria-label="Import mesh or image"
        accept={m.arm ? ".obj" : m.game ? ".obj,.gltf,.glb,image/*" : ".glb,.gltf"}
        onChange={(e) => {
          m.importAsset(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        type="file"
        ref={m.file}
        hidden
        accept=".json"
        aria-label="Import scene JSON"
        onChange={(e) => {
          m.open(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        type="file"
        ref={m.heightFile}
        hidden
        accept="image/*"
        aria-label="Height map file"
        onChange={(e) => {
          m.importHeight(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Modal
        title={m.terrain && m.modal === "Export" ? "Export terrain" : m.modal}
        open={!!m.modal}
        onClose={close}
      >
        <div className="sc-dialog">
          {m.modal === "Graph editor" && <Curves m={m} />}
          {m.modal === "Add node" && (
            <div className="sc-node-list">
              {Object.values(nodeGroups)
                .flat()
                .map((name) => (
                  <Button
                    key={name}
                    onClick={() => {
                      m.addNode(name);
                      close();
                    }}
                  >
                    {name}
                  </Button>
                ))}
            </div>
          )}
          {m.modal === "Add" && (
            <div className="sc-node-list">
              {m.available.map((name) => (
                <Button
                  key={name}
                  onClick={() => {
                    m.create(name);
                    close();
                  }}
                >
                  {name}
                </Button>
              ))}
            </div>
          )}
          {m.modal === "Shading" &&
            ["Material", "Elevation", "Slope", "Normals", "Mask"].map((mode) => (
              <Button
                key={mode}
                onClick={() => {
                  m.update({ mode });
                  close();
                }}
              >
                {mode}
              </Button>
            ))}
          {m.modal === "Export" &&
            (m.terrain ? (
              <TerrainDownload m={m} />
            ) : (
              <>
                {m.game && <Button onClick={m.exportGame}>Playable game</Button>}
                <Button onClick={m.saveJson}>Scene file</Button>
                <Button onClick={m.obj}>Wavefront OBJ</Button>
                <Button onClick={m.output}>Screenshot</Button>
              </>
            ))}
          {m.modal === "Reset project" && (
            <>
              <p>Restore the sample scene? Undo is available.</p>
              <Button
                variant="primary"
                onClick={() => {
                  m.history.reset();
                  m.pick("");
                  m.seek(0);
                  m.play(false);
                  m.previewNode("");
                  close();
                }}
              >
                Restore sample
              </Button>
            </>
          )}
          {m.modal === "Render" && (
            <>
              <img alt="Frame preview" src={m.render} />
              <a download={m.s.name + ".png"} href={m.render}>
                Save PNG
              </a>
            </>
          )}
          {m.modal === "Keyboard shortcuts" && (
            <>
              <p>Drag to orbit. Scroll to zoom. Right-drag to pan.</p>
              <p>Ctrl / ⌘ + S　 Save project</p>
              <p>Ctrl / ⌘ + Z　 Undo</p>
              <p>Delete　 Remove selection</p>
              {m.terrain ? (
                <p>Ctrl / ⌘ + Enter　 Build terrain</p>
              ) : (
                <>
                  <p>Q, W, E, R　 Select, move, rotate, scale</p>
                  <p>F　 Frame selection</p>
                  <p>Space　 Play or pause</p>
                  <p>Ctrl / ⌘ + D　 Duplicate</p>
                </>
              )}
              {m.game && <p>WASD or arrows to move. Space to jump. Esc to return.</p>}
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
export default function Scene({ slug }: { slug: string }) {
  const m = useScene(slug);
  const { s, game, terrain, camera, arm } = m;
  const playing = game && m.playing;
  return (
    <div
      className={"sc-app ws-column sc-" + slug}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          m.importAsset(e.dataTransfer.files[0]);
        }
      }}
    >
      <Top m={m} />
      <Shelf m={m} />
      <div className="ws-split sc-main">
        {arm && (
          <div className="sc-strip">
            <Modes m={m} />
            <Tool label="Group selection" icon={Group} onClick={() => m.run("Group")} />
          </div>
        )}
        {m.left && !playing && <Objects m={m} />}
        <div className="ws-column sc-center">
          <CanvasTools m={m} />
          <Viewport m={m} />
          <Dock m={m} />
        </div>
        {m.right && !playing && <Inspector m={m} />}
      </div>
      {arm && m.dock && <Timeline m={m} />}
      {!arm && (
        <div className="ws-status sc-footer">
          {(game || terrain) && (
            <Tool icon={PanelLeft} label="Toggle objects" onClick={m.showLeft} />
          )}
          <b>
            {camera ? "WebGL 2" : game || terrain ? s.name : "Frame " + m.frame + " / " + s.frames}
          </b>
          {game && <>{m.labels.length} actors</>}
          {terrain && <>12 × 12 km</>}
          {m.radial && <>{m.cursor || "Nothing selected"}</>}
          <span className="ws-spacer" />
          {terrain
            ? s.resolution + "² · built in " + m.buildTime
            : game
              ? m.mode + (m.snap ? " · Snap" : "")
              : m.labels.length +
                " objects · " +
                (m.v?.renderer.info.render.triangles || 0).toLocaleString() +
                " triangles"}
          {(game || terrain) && (
            <>
              <Tool icon={PanelBottom} label="Dock" onClick={() => m.toggleDock(!m.dock)} />
              <Tool icon={PanelRight} label="Inspector" onClick={m.showRight} />
            </>
          )}
        </div>
      )}
      <Dialogs m={m} />
    </div>
  );
}
