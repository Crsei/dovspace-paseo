import * as T from "three";
import { editGeometry, type Operation } from "./scene-geometry";
import { leather } from "./scene-models";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  TransformControls,
  type TransformControlsMode,
} from "three/examples/jsm/controls/TransformControls.js";
import { type Triple, type Shape, makeAssembly, rad, mesh, material } from "./scene-models";
import { generateTerrain, makeChain, makeIsland, islandHill } from "./scene-landscape";

export const sceneNames: Record<string, string> = {
  "3d-modeling": "Field 35 rangefinder",
  "3d-editor": "Palletising cell 04",
  "radial-scene": "R-9 radial engine",
  "game-scene": "Lantern Isle",
  "terrain-editor": "Granite Peaks",
};
export interface Transform {
  position: Triple;
  rotation: Triple;
  scale: Triple;
}
export interface Override extends Partial<Transform> {
  label?: string;
  locked?: boolean;
  operations?: Operation[];
  finish?: string;
  texture?: string;
  collection?: string;
  color?: string;
  visible?: boolean;
  removed?: boolean;
  roughness?: number;
  metalness?: number;
  keys?: Record<number, Transform>;
}
export const identity: Transform = { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
export type Mode = TransformControlsMode | "select";
export function initialScene(slug: string) {
  const game = slug === "game-scene";
  const terrain = slug === "terrain-editor";
  const radial = slug === "radial-scene";
  const camera = slug === "3d-modeling";
  const edits: Record<string, Override> = {};
  const frames = radial ? 300 : 192;
  for (const name of radial
    ? ["Studio floor"]
    : game
      ? ["Sea", "Distance"]
      : slug === "3d-editor"
        ? ["Floor slab", "Hazard stripes", "Walkway line"]
        : [])
    edits[name] = { locked: true };
  function keys(id: string, track: number[], axis: number) {
    const points: Record<number, Transform> = {};
    track.forEach((v, i) => {
      const rotation: Triple = [0, 0, 0];
      rotation[axis] = v;
      points[Math.round((frames * i) / (track.length - 1))] = { ...identity, rotation };
    });
    edits[id] = { keys: points };
  }
  if (radial) {
    keys("Propeller", [0, 360, 1440, 2880, 3960, 4320], 2);
    keys("Cylinder", [0, -2, 1, -1, 1, 0], 2);
    keys("Nose section", [0, -5, 2, -1, 2, 0], 2);
    keys("Ignition harness", [0, 7, -4, 3, -4, 0], 2);
    keys("Exhaust", [0, -3, 2, -1, 1, 0], 2);
  }
  if (slug === "3d-editor") {
    keys("A1 Turret", [0, 75, 75, 0, -74, -74, 0], 1);
    keys("A2 Shoulder", [0, -8, 25, 0, 7, 21, 0], 0);
    keys("A3 Elbow", [0, 14, 0, -6, 15, 4, 0], 0);
    keys("A5 Wrist", [0, -6, -25, 6, -22, -25, 0], 0);
  }
  return {
    slug,
    name: sceneNames[slug],
    display: "Shaded",
    sculpt: [] as { x: number; z: number; strength: number; radius: number }[],
    customMaterials: {} as Record<string, string>,
    prefabs: [] as string[],
    empty: false,
    output: "",
    autoBuild: true,
    collectedText: "Lamp oil",
    graphs: [
      { name: "Oil can pickup", steps: ["On pickup", "Add score", "Show message"] },
      { name: "Drying net", steps: ["On overlap", "Show message"] },
      { name: "Lighthouse lamp", steps: ["On score", "Switch light"] },
      { name: "Beacon sweep", steps: ["On start", "Rotate"] },
      { name: "Keeper’s note", steps: ["On start", "Show message"] },
    ].map((g, i) => ({
      name: g.name,
      id: String(i),
      steps: g.steps.map((kind, k) => ({ kind, id: String(k), value: "", seconds: 2 })),
    })),
    edits,
    shapes: [] as Shape[],
    hidden: [] as string[],
    background: radial ? "#131519" : game ? "#ecd3bb" : terrain ? "#b4c4d1" : "#eceef1",
    zenith: "#2f6dba",
    sun: game ? "#ffd3a0" : "#fff5ea",
    fog: game ? 0.018 : terrain ? 0.046 : 0.032,
    brightness: game ? 2.7 : radial ? 2 : 2.05,
    heading: game ? 286 : 314,
    elevation: game ? 25 : 49,
    light: 0.9,
    exposure: 1,
    shadows: true,
    grid: camera,
    wire: false,
    frames,
    fps: radial ? 30 : 24,
    linear: radial,
    chain: makeChain(),
    mode: "Material",
    water: false,
    contour: false,
    resolution: 512,
    relief: 1,
    heightmap: [] as number[],
    note: "Find the six oil cans on the island and bring light back to the lighthouse.",
    goal: 6,
    gravity: 20,
    win: "The beacon is lit! Lantern Isle is safe.",
    fall: -2.5,
  };
}
export type SceneDoc = ReturnType<typeof initialScene>;
export function transformAt(edit: Override, frame: number, linear: boolean): Transform {
  const points = edit.keys || {};
  const order = Object.keys(points)
    .map(Number)
    .toSorted((a, b) => a - b);
  if (!order.length)
    return {
      position: edit.position || identity.position,
      rotation: edit.rotation || identity.rotation,
      scale: edit.scale || identity.scale,
    };
  const end = order.find((f) => f >= frame);
  if (end === undefined) return points[order[order.length - 1]];
  if (end === order[0] || end === frame) return points[end];
  const start = order[order.indexOf(end) - 1];
  const t = (frame - start) / (end - start);
  const lerp = (prop: keyof Transform) =>
    points[start][prop].map((v, i) =>
      T.MathUtils.lerp(v, points[end][prop][i], linear ? t : t * t * (3 - 2 * t)),
    ) as Triple;
  return { position: lerp("position"), rotation: lerp("rotation"), scale: lerp("scale") };
}
const cameras: Record<string, [Triple, Triple, number]> = {
  "3d-modeling": [[5.69, 4.42, 9.66], [0, 1.57, 0.46], 32],
  "3d-editor": [[3.04, 3.24, 7.6], [0, 1.11, 0.24], 43],
  "radial-scene": [[5.61, 6.38, 8.96], [0, 2.65, 0.2], 34],
  "game-scene": [[-5.25, 4.36, 9.2], [-0.82, 1.18, 1.18], 43],
  "terrain-editor": [[7.28, 5.4, 10.21], [0, 1.83, 0], 38],
};
interface Options {
  pick: (id: string, additive?: boolean) => void;
  detail: (info: { vertex: number; face: number; mesh: number } | undefined) => void;
  sculpt: (point: { x: number; z: number; strength: number; radius: number }) => void;
  edit: (edit: Override) => void;
  score: (score: number) => void;
}
export interface PartLabel {
  name: string;
  layer: string;
  depth: number;
  parent: string;
  color: string;
  roughness: number;
  metalness: number;
  vertices: number;
  triangles: number;
}
interface MeshPaint {
  mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
  source: T.BufferGeometry;
  bump: T.Texture | null;
  map: T.Texture | null;
  finish?: string;
  texture?: string;
  wire?: T.LineSegments<T.WireframeGeometry, T.LineBasicMaterial>;
  ops?: Operation[];
  color: T.Color;
  roughness: number;
  metalness: number;
}
function disposeGroup(root: T.Object3D) {
  root.traverse((item) => {
    if (item instanceof T.Mesh || item instanceof T.Line) {
      item.geometry.dispose();
      const materials = Array.isArray(item.material) ? item.material : [item.material];
      for (const mat of materials) {
        mat.map?.dispose();
        mat.bumpMap?.dispose();
        mat.dispose();
      }
    }
  });
}
function reflection() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const sky = ctx.createLinearGradient(0, 0, 0, 128);
  for (const [i, color] of [
    "#fafaf7",
    "#c8d0da",
    "#686970",
    "#fefefe",
    "#171920",
    "#c2c1be",
    "#393a40",
  ].entries())
    sky.addColorStop(i / 6, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? "white" : "#131315";
    ctx.fillRect(i * 62, 32, 22, 55);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export class Viewer {
  scene = new T.Scene();
  model: ReturnType<typeof makeAssembly>;
  camera = new T.PerspectiveCamera(35, 1, 0.025, 145);
  renderer: T.WebGLRenderer;
  orbit: OrbitControls;
  tool: TransformControls;
  grid = new T.GridHelper(36, 36, "#818892", "#999da1");
  key = new T.DirectionalLight();
  fill = new T.HemisphereLight(0xe8f0ff, 0xebddd0);
  labels: PartLabel[] = [];
  paints = new Map<string, MeshPaint[]>();
  bases = new Map<string, T.Vector3>();
  cursor = "";
  pointer = new T.Vector2();
  redraw = 0;
  quad = false;
  map = false;
  size = new T.Vector2(1, 1);
  resize: ResizeObserver;
  controls: Options;
  slug: string;
  state: SceneDoc;
  surface?: ReturnType<typeof generateTerrain>;
  land?: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>;
  ocean?: T.Mesh;
  helper?: T.BoxHelper;
  active = new Set<string>();
  player = false;
  collected = new Set<string>();
  speed = 0;
  lastFrame = 0;
  component = "Object";
  sculpting = false;
  brush = 0.65;
  strength = 0.18;
  marker?: T.Mesh;

  layerMesh?: T.Mesh;
  layerHeight?: Float32Array;
  constructor(host: HTMLElement, state: SceneDoc, controls: Options) {
    this.controls = controls;
    this.slug = state.slug;
    this.state = state;
    const game = this.slug === "game-scene",
      terrain = this.slug === "terrain-editor",
      radial = this.slug === "radial-scene";
    this.renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    const canvas = this.renderer.domElement;
    canvas.setAttribute("aria-label", state.name + " 3D viewport");
    canvas.tabIndex = 0;
    host.appendChild(canvas);
    this.model = makeAssembly(this.slug);
    if (game) {
      makeIsland(this.model);
      const land = this.model.parts.find((p) => p.name === "Landscape")?.group.children[0];
      if (land instanceof T.Mesh) {
        this.layerMesh = land;
        this.layerHeight = Float32Array.from(land.geometry.attributes.position.array);
      }
    }
    if (terrain) {
      const mat = material("#ffffff", 0, 0.89);
      mat.vertexColors = true;
      this.land = new T.Mesh(new T.PlaneGeometry(), mat);
      this.model.root.add(this.land);
      this.ocean = mesh(
        this.model.root,
        new T.PlaneGeometry(34, 34).rotateX(-Math.PI / 2),
        "#366b89",
        0,
        0.54,
        0,
      );
    } else if (this.slug !== "3d-editor" && !game) {
      const floor = mesh(
        this.model.parts.find((p) => p.name === "Studio floor")?.group || this.scene,
        new T.PlaneGeometry(90, 90).rotateX(-Math.PI / 2),
        radial ? "#29292d" : "#dddddf",
        0,
        -0.022,
        0,
      );
      floor.castShadow = false;
    }
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.38;
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.bias = -0.0005;
    this.key.shadow.normalBias = 0.019;
    const span = game ? 7 : 4.8;
    Object.assign(this.key.shadow.camera, {
      left: -span,
      right: span,
      top: span,
      bottom: -span,
      near: 0.2,
      far: 38,
    });
    this.scene.environment = reflection();
    this.scene.add(this.key, this.fill, this.grid, this.model.root);
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.minDistance = 0.3;
    this.orbit.maxDistance = 66;
    this.orbit.addEventListener("change", this.invalidate);
    this.tool = new TransformControls(this.camera, canvas);
    this.tool.size = 0.632;
    this.scene.add(this.tool.getHelper());
    this.tool.addEventListener("change", this.invalidate);
    this.tool.addEventListener("dragging-changed", (event) => {
      this.orbit.enabled = !event.value;
    });
    this.tool.addEventListener("mouseUp", () => {
      const item = this.tool.object;
      if (!item) return;
      const offset = item.position.clone().sub(this.bases.get(this.cursor)!);
      this.controls.edit({
        position: offset.toArray(),
        rotation: [item.rotation.x / rad, item.rotation.y / rad, item.rotation.z / rad],
        scale: item.scale.toArray(),
      });
    });
    this.setView("Perspective");
    canvas.addEventListener("pointerdown", this.press);
    canvas.addEventListener("pointerup", this.click);
    this.resize = new ResizeObserver(() => {
      const w = Math.max(1, host.clientWidth),
        h = Math.max(1, host.clientHeight);
      this.size.set(w, h);
      this.renderer.setSize(w, h);
      this.camera.aspect = w / h;
      this.camera.fov = T.MathUtils.clamp(
        cameras[this.slug][2] * Math.max(1, 0.86 / this.camera.aspect),
        24,
        80,
      );
      this.camera.updateProjectionMatrix();
      this.invalidate();
    });
    this.resize.observe(host);
    this.sync(state);
  }
  press = (e: PointerEvent) => {
    this.pointer.set(e.clientX, e.clientY);
  };
  click = (e: PointerEvent) => {
    if (
      this.player ||
      this.tool.dragging ||
      this.tool.axis ||
      this.pointer.distanceTo(new T.Vector2(e.clientX, e.clientY)) > 4 ||
      e.button !== 0
    )
      return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ray = new T.Raycaster();
    const p = new T.Vector2(
      (2 * (e.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (e.clientY - rect.top)) / rect.height,
    );
    let targetCamera = this.camera;
    if (this.quad) {
      const i = (p.x >= 0 ? 1 : 0) + (p.y < 0 ? 2 : 0);
      const pos: Triple[] = [[0, 2, 9], [0, 11, 0.001], [9, 2, 0], this.camera.position.toArray()];
      targetCamera = this.camera.clone();
      targetCamera.position.set(...pos[i]);
      targetCamera.lookAt(this.orbit.target);
      targetCamera.updateMatrixWorld();
      p.set(2 * p.x + (p.x >= 0 ? -1 : 1), 2 * p.y + (p.y < 0 ? 1 : -1));
    }
    ray.setFromCamera(p, targetCamera);
    if (this.sculpting && this.layerMesh) {
      const contact = ray.intersectObject(this.layerMesh)[0];
      if (contact)
        this.controls.sculpt({
          x: contact.point.x,
          z: contact.point.z,
          radius: this.brush,
          strength: this.strength * (e.shiftKey ? -1 : 1),
        });
      return;
    }
    const hits = ray.intersectObject(this.model.root, true);
    for (const hit of hits) {
      let pick = "";
      let visible = true;
      hit.object.traverseAncestors((g) => {
        if (!pick && g.userData.part) pick = g.userData.part;
        if (!g.visible) visible = false;
      });
      if (visible && pick && hit.object instanceof T.Mesh && !this.state.edits[pick]?.locked) {
        this.controls.pick(pick, e.shiftKey);
        this.clearMarker();
        if (this.component !== "Object" && hit.face) {
          const shape = hit.object;
          const point = shape.worldToLocal(hit.point.clone());
          const vertices = [hit.face.a, hit.face.b, hit.face.c];
          const coords = vertices.map((i) =>
            new T.Vector3().fromBufferAttribute(shape.geometry.attributes.position, i),
          );
          const distances = coords.map((v) => v.distanceToSquared(point));
          const nearest = distances.indexOf(Math.min(...distances));
          const pos = this.component === "Vertex" ? coords[nearest] : point;
          this.marker = new T.Mesh(
            new T.SphereGeometry(0.04, 10, 8),
            new T.MeshBasicMaterial({ color: "#ff1778", depthTest: false }),
          );
          this.marker.renderOrder = 99;
          this.marker.position.copy(shape.localToWorld(pos.clone()));
          this.scene.add(this.marker);
          this.controls.detail({
            vertex: vertices[nearest],
            face: hit.faceIndex ?? 0,
            mesh: this.paints.get(pick)?.findIndex((v) => v.mesh === shape) ?? 0,
          });
          this.invalidate();
        }
        return;
      }
    }
    this.controls.pick("");
  };
  clearMarker() {
    if (this.marker) {
      this.scene.remove(this.marker);
      this.marker.geometry.dispose();
      (this.marker.material as T.Material).dispose();
      this.marker = undefined;
    }
    this.controls.detail(undefined);
  }
  setView(view: string) {
    const [start, center] = cameras[this.slug];
    this.map = view === "Map";
    this.orbit.enableRotate = !this.map;
    this.camera.position.set(...start);
    this.orbit.target.set(...center);
    this.camera.zoom = 1;
    if (view === "Top" || view === "Map") this.camera.position.set(0, this.map ? 32 : 11, 0.001);
    if (view === "Front") this.camera.position.set(0, center[1], 9);
    if (view === "Right" || view === "Side") this.camera.position.set(9, center[1], 0.001);
    if (view === "Left") this.camera.position.set(-9, center[1], 0);
    if (view === "Back") this.camera.position.set(0, center[1], -9);
    if (view === "Bottom") this.camera.position.set(0, -11, 0.001);
    if (view === "Wide") this.camera.position.multiplyScalar(1.5);
    if (view === "Close") this.camera.position.lerp(this.orbit.target, 0.39);
    this.camera.updateProjectionMatrix();
    this.orbit.update();
    this.invalidate();
  }
  frameSelected() {
    const g = this.model.parts.find((p) => p.name === this.cursor)?.group;
    if (!g) {
      this.setView("Perspective");
      return;
    }
    const bounds = new T.Box3().setFromObject(g);
    if (bounds.isEmpty()) return;
    bounds.getCenter(this.orbit.target);
    this.camera.position
      .copy(this.orbit.target)
      .addScaledVector(
        new T.Vector3(0.47, 0.3, 0.9),
        bounds.getSize(new T.Vector3()).length() * 1.7,
      );
    this.orbit.update();
  }
  register() {
    for (const p of this.model.parts) {
      if (this.bases.has(p.name)) continue;
      this.bases.set(p.name, p.group.position.clone());
      const paints: MeshPaint[] = [];
      let vertices = 0,
        triangles = 0;
      p.group.traverse((child) => {
        if (!(child instanceof T.Mesh)) return;
        const geometry = child.geometry as T.BufferGeometry;
        vertices += geometry.attributes.position.count;
        triangles += Math.floor((geometry.index?.count || geometry.attributes.position.count) / 3);
        let owner = "";
        child.traverseAncestors((parent) => {
          if (!owner) owner = parent.userData.part;
        });
        if (owner !== p.name) return;
        const mat: T.MeshStandardMaterial = child.material.clone();
        child.material = mat;
        paints.push({
          mesh: child,
          source: geometry,
          bump: mat.bumpMap,
          map: mat.map,
          color: mat.color.clone(),
          metalness: mat.metalness,
          roughness: mat.roughness,
        });
      });
      this.paints.set(p.name, paints);
      const first = paints[0];
      this.labels.push({
        name: p.name,
        parent: p.parent,
        layer: p.layer,
        depth: p.depth,
        vertices,
        triangles,
        color: first ? "#" + first.color.getHexString() : "#999999",
        roughness: first?.roughness ?? 0.5,
        metalness: first?.metalness ?? 0.3,
      });
    }
  }
  sync(state: SceneDoc) {
    const old = this.state;
    this.state = state;
    const game = this.slug === "game-scene";
    const terrain = this.slug === "terrain-editor";
    this.scene.background = new T.Color(state.background);
    this.scene.fog = new T.FogExp2(state.background, state.fog);
    this.fill.color.set(game ? state.zenith : "#edf3ff");
    this.fill.intensity = state.light * (game ? 1.55 : 0.85);
    this.scene.environmentIntensity = state.light * (this.slug === "radial-scene" ? 1.62 : 1.13);
    this.renderer.toneMappingExposure = state.exposure;
    this.key.color.set(state.sun);
    this.key.intensity = state.display === "Unlit" ? 0 : state.brightness;
    if (state.display === "Unlit") {
      this.fill.intensity = 2.95;
      this.fill.color.set("#ffffff");
      this.fill.groundColor.set("#ffffff");
    } else this.fill.groundColor.set(0xebddd0);
    if (
      this.layerMesh &&
      this.layerHeight &&
      (!this.layerMesh.userData.built || state.sculpt !== old.sculpt)
    ) {
      const geo = this.layerMesh.geometry;
      const positions = geo.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        let h = this.layerHeight[3 * i + 1];
        const x = positions.getX(i),
          z = positions.getZ(i);
        for (const stroke of state.sculpt)
          h +=
            stroke.strength *
            Math.max(0, 1 - Math.hypot(x - stroke.x, z - stroke.z) / stroke.radius) ** 2;
        positions.setY(i, h);
      }
      positions.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      this.layerMesh.userData.built = true;
    }
    this.key.position.setFromSphericalCoords(12, (90 - state.elevation) * rad, state.heading * rad);
    this.grid.visible = state.grid;
    this.grid.position.y = terrain ? 2.25 : 0;
    this.renderer.shadowMap.enabled = state.shadows && !terrain;
    this.key.castShadow = state.shadows && !terrain;
    if (this.land && this.ocean) {
      this.ocean.visible = state.water;
      this.land.material.wireframe = state.wire;
      this.land.material.flatShading = false;
      this.land.material.needsUpdate = true;
      if (
        !this.surface ||
        state.chain !== old.chain ||
        state.resolution !== old.resolution ||
        state.shadows !== old.shadows ||
        state.mode !== old.mode ||
        state.contour !== old.contour ||
        state.relief !== old.relief ||
        state.heightmap !== old.heightmap
      ) {
        this.land.geometry.dispose();
        this.surface = generateTerrain(state);
        this.land.geometry = this.surface.geo;
      }
    }
    for (const shape of state.shapes) if (!this.bases.has(shape.id)) this.model.buildShape(shape);
    this.register();
    for (const p of this.model.parts) {
      const patch = state.edits[p.name] || {};
      p.group.visible =
        (!state.empty || p.layer === "Custom") &&
        !patch.removed &&
        patch.visible !== false &&
        !state.hidden.includes(p.layer) &&
        (p.layer !== "Custom" || state.shapes.some((s) => s.id === p.name));
      for (const [i, paint] of (this.paints.get(p.name) || []).entries()) {
        if (paint.ops !== patch.operations) {
          if (paint.mesh.geometry !== paint.source) paint.mesh.geometry.dispose();
          paint.mesh.geometry = editGeometry(paint.source, patch.operations || [], i);
          paint.ops = patch.operations;
          const info = this.labels.find((label) => label.name === p.name);
          if (info) {
            info.vertices = 0;
            info.triangles = 0;
            for (const { mesh: part } of this.paints.get(p.name) || []) {
              info.vertices += part.geometry.attributes.position.count;
              info.triangles += Math.floor(
                (part.geometry.index?.count || part.geometry.attributes.position.count) / 3,
              );
            }
          }
          if (paint.wire) {
            paint.mesh.remove(paint.wire);
            paint.wire.geometry.dispose();
            paint.wire.material.dispose();
            paint.wire = undefined;
          }
        }
        if (!paint.wire && state.display === "Shaded + wire" && p.group.visible) {
          paint.wire = new T.LineSegments(
            new T.WireframeGeometry(paint.mesh.geometry),
            new T.LineBasicMaterial({ color: 0x162840, transparent: true, opacity: 0.55 }),
          );
          paint.mesh.add(paint.wire);
        }
        if (paint.wire) paint.wire.visible = state.display === "Shaded + wire";
        const mat = paint.mesh.material;
        mat.wireframe = state.wire;
        mat.color.set(state.display === "Clay" ? "#c3b8ae" : patch.color || paint.color);
        if (paint.finish !== patch.finish) {
          if (mat.bumpMap !== paint.bump) mat.bumpMap?.dispose();
          mat.bumpMap =
            patch.finish === "Leatherette" ? leather().bumpMap : patch.finish ? null : paint.bump;
          mat.bumpScale = 0.15;
          mat.needsUpdate = true;
          paint.finish = patch.finish;
        }
        if (paint.texture !== patch.texture) {
          if (mat.map !== paint.map) mat.map?.dispose();
          mat.map = patch.texture
            ? new T.TextureLoader().load(patch.texture, this.invalidate)
            : paint.map;
          if (mat.map) mat.map.colorSpace = T.SRGBColorSpace;
          mat.needsUpdate = true;
          paint.texture = patch.texture;
        }
        mat.roughness = patch.roughness ?? paint.roughness;
        mat.metalness = patch.metalness ?? paint.metalness;
      }
    }
    this.animate(this.lastFrame);
  }
  select(cursor: string, mode: Mode, snap: boolean, space: boolean, quad: boolean) {
    this.cursor = cursor;
    this.quad = quad;
    const part = this.model.parts.find((p) => p.name === cursor);
    this.tool.detach();
    if (this.helper) {
      this.scene.remove(this.helper);
      this.helper.dispose();
      this.helper = undefined;
    }
    if (
      !part ||
      this.player ||
      !part.group.visible ||
      quad ||
      this.state.edits[cursor]?.locked ||
      this.sculpting
    ) {
      this.invalidate();
      return;
    }
    if (mode !== "select" && this.component === "Object") {
      this.tool.space = space ? "local" : "world";
      this.tool.setMode(mode);
      this.tool.setTranslationSnap(snap ? 0.1 : null);
      this.tool.setScaleSnap(snap ? 0.1 : null);
      this.tool.setRotationSnap(snap ? 15 * rad : null);
      this.tool.attach(part.group);
    } else {
      this.helper = new T.BoxHelper(part.group, 0xffad32);
      this.scene.add(this.helper);
    }
    this.invalidate();
  }
  animate(frame: number) {
    this.lastFrame = frame;
    if (this.player) return;
    for (const p of this.model.parts) {
      const edit = this.state.edits[p.name] || {};
      const value = transformAt(edit, frame, this.state.linear);
      p.group.position.set(...value.position).add(this.bases.get(p.name)!);
      p.group.rotation.set(
        value.rotation[0] * rad,
        value.rotation[1] * rad,
        value.rotation[2] * rad,
      );
      p.group.scale.set(...value.scale);
    }
    if (this.slug === "3d-modeling")
      this.model.root.rotation.y = (frame / this.state.frames) * 2 * Math.PI;
    this.invalidate();
  }
  playGame(play: boolean) {
    this.player = play;
    this.active.clear();
    this.collected.clear();
    this.controls.score(0);
    this.speed = 0;
    this.sync(this.state);
    if (!play) {
      this.setView("Perspective");
      return;
    }
    this.tool.detach();
    this.renderer.domElement.focus();
    this.tick(0);
  }
  tick(dt: number) {
    const keeper = this.model.parts.find((p) => p.name === "Keeper")?.group;
    if (!keeper) return;
    const pos = keeper.position;
    const held = (code: string) => Number(this.active.has(code));
    const direction = new T.Vector3(
      held("KeyD") + held("ArrowRight") - held("KeyA") - held("ArrowLeft"),
      0,
      held("KeyS") + held("ArrowDown") - held("KeyW") - held("ArrowUp"),
    ).normalize();
    pos.addScaledVector(direction, dt * 1.62);
    const dock = Math.abs(pos.x - 0.46) < 0.346 && pos.z > 1.92 && pos.z < 5.26;
    let hill = islandHill(pos.x, pos.z);
    for (const stroke of this.state.sculpt)
      hill +=
        stroke.strength *
        Math.max(0, 1 - Math.hypot(pos.x - stroke.x, pos.z - stroke.z) / stroke.radius) ** 2;
    const ground = Math.max(dock ? 0.214 : -10, hill);
    if (pos.y <= ground + 0.05 && this.active.has("Space")) this.speed = 4.73;
    this.speed -= this.state.gravity * dt;
    pos.y += dt * this.speed;
    if (pos.y < ground) {
      pos.y = ground;
      this.speed = 0;
    }
    if (pos.y < this.state.fall) pos.copy(this.bases.get("Keeper")!);
    for (const p of this.model.parts)
      if (
        p.name.startsWith("Lamp oil") &&
        p.group.visible &&
        p.group.position.distanceTo(pos) < 0.482
      ) {
        p.group.visible = false;
        this.collected.add(p.name);
        this.controls.score(this.collected.size);
      }
    this.camera.position.copy(pos).add(new T.Vector3(0.24, 1.18, 1.79));
    this.orbit.target.copy(pos).add(new T.Vector3(0, 0.19, -0.52));
    this.orbit.update();
    this.invalidate();
  }
  invalidate = () => {
    if (!this.redraw) this.redraw = requestAnimationFrame(this.draw);
  };
  draw = () => {
    this.redraw = 0;
    const { renderer, scene, camera } = this;
    this.helper?.update();
    if (!this.quad) {
      renderer.render(scene, camera);
      return;
    }
    const w = this.size.x / 2,
      h = this.size.y / 2;
    renderer.setScissorTest(true);
    const views: Triple[] = [[0, 2, 9], [0, 11, 0.001], [9, 2, 0], camera.position.toArray()];
    views.forEach((pos, i) => {
      const view = camera.clone();
      view.position.set(...pos);
      view.lookAt(this.orbit.target);
      const x = (i % 2) * w,
        y = i < 2 ? h : 0;
      renderer.setScissor(x, y, w - 1, h - 1);
      renderer.setViewport(x, y, w - 1, h - 1);
      renderer.render(scene, view);
    });
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, this.size.x, this.size.y);
  };
  async exportGLB() {
    const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
    const bytes = await new GLTFExporter().parseAsync(this.model.root, { binary: true });
    if (!(bytes instanceof ArrayBuffer)) throw new Error("GLB encoding failed");
    return new Blob([bytes], { type: "model/gltf-binary" });
  }
  dispose() {
    this.resize.disconnect();
    for (const set of this.paints.values())
      for (const paint of set) {
        if (paint.source !== paint.mesh.geometry) paint.source.dispose();
        if (paint.bump !== paint.mesh.material.bumpMap) paint.bump?.dispose();
        if (paint.map !== paint.mesh.material.map) paint.map?.dispose();
      }
    this.orbit.dispose();
    this.tool.detach();
    this.scene.remove(this.tool.getHelper());
    this.tool.dispose();
    cancelAnimationFrame(this.redraw);
    disposeGroup(this.scene);
    this.key.shadow.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
