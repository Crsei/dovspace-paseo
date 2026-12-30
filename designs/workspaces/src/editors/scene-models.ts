import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Triple = [number, number, number];
export interface Part {
  name: string;
  group: T.Group;
  layer: string;
  depth: number;
  parent: string;
}
export interface Shape {
  id: string;
  kind: string;
  source?: string;
  coords?: number[];
  children?: string[];
}
export const shapes = [
  "Cube",
  "Sphere",
  "Cylinder",
  "Cone",
  "Torus",
  "Plane",
  "Capsule",
  "Soft box",
];
export type Paint = string | T.MeshStandardMaterial;
const pi = Math.PI;
export const rad = pi / 180;
const axis = new T.Vector3(0, 1, 0);
export function material(color: string, metalness = 0.04, roughness = 0.62) {
  return new T.MeshStandardMaterial({ color, metalness, roughness });
}
export function mesh(g: T.Object3D, geom: T.BufferGeometry, c: Paint, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geom, typeof c === "string" ? material(c) : c);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}
export function box(
  g: T.Object3D,
  c: Paint,
  w: number,
  h: number,
  d: number,
  x = 0,
  y = 0,
  z = 0,
  r = 0,
) {
  return mesh(
    g,
    r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d),
    c,
    x,
    y,
    z,
  );
}
export function cyl(
  g: T.Object3D,
  c: Paint,
  r: number,
  h: number,
  x = 0,
  y = 0,
  z = 0,
  top = r,
  n = 36,
) {
  return mesh(g, new T.CylinderGeometry(top, r, h, n), c, x, y, z);
}
export function ball(g: T.Object3D, c: Paint, r: number, x = 0, y = 0, z = 0) {
  return mesh(g, new T.SphereGeometry(r, 28, 20), c, x, y, z);
}
function torus(g: T.Object3D, c: Paint, r: number, d: number, x = 0, y = 0, z = 0) {
  return mesh(g, new T.TorusGeometry(r, d, 10, 60), c, x, y, z);
}
export function rod(g: T.Object3D, c: Paint, r: number, p: Triple, q: Triple, top = r, n = 16) {
  const a = new T.Vector3(...p),
    b = new T.Vector3(...q);
  const m = cyl(g, c, r, a.distanceTo(b), ...a.clone().lerp(b, 0.5).toArray(), top, n);
  m.quaternion.setFromUnitVectors(axis, b.sub(a).normalize());
  return m;
}
export function group(g: T.Object3D, x = 0, y = 0, z = 0) {
  const h = new T.Group();
  h.position.set(x, y, z);
  g.add(h);
  return h;
}
export class Assembly {
  root = new T.Group();
  parts: Part[] = [];
  part(name: string, layer: string, parent: T.Group = this.root, position: Triple = [0, 0, 0]) {
    const g = group(parent, ...position);
    g.name = name;
    const parentPart = this.parts.find((p) => p.group === parent);
    this.parts.push({
      group: g,
      name,
      layer,
      parent: parentPart?.name || "",
      depth: parentPart ? parentPart.depth + 1 : 0,
    });
    g.userData.part = name;
    return g;
  }
  buildShape({ kind, id, source, coords }: Shape) {
    const g = this.part(id, "Custom");
    const original = source && this.parts.find((p) => p.name === source);
    if (original) {
      const clone = original.group.clone();
      clone.position.set(0, 0, 0);
      clone.rotation.set(0, 0, 0);
      clone.scale.setScalar(1);
      clone.traverse((c) => {
        c.userData.part = id;
        if (c instanceof T.Mesh) c.material = c.material.clone();
      });
      g.add(clone);
    } else {
      const c = material("#76addd", 0.35, 0.32);
      if (coords) {
        const geometry = new T.BufferGeometry();
        geometry.setAttribute("position", new T.Float32BufferAttribute(coords, 3));
        geometry.computeVertexNormals();
        mesh(g, geometry, c);
      } else if (kind === "Icosphere") mesh(g, new T.IcosahedronGeometry(0.6, 2), c);
      else if (kind === "Knot") mesh(g, new T.TorusKnotGeometry(0.44, 0.12, 112, 12), c);
      else if (kind === "Point light" || kind === "Sun") {
        const lamp =
          kind === "Sun"
            ? new T.DirectionalLight("#fff1ce", 1.3)
            : new T.PointLight("#ffe4ba", 8, 14);
        g.add(lamp);
        ball(g, "#ffbd3b", 0.09);
      } else if (kind === "Camera") {
        const camera = new T.PerspectiveCamera(46, 1, 0.1, 10);
        g.add(camera);
        box(g, "#323238", 0.35, 0.2, 0.24);
        cyl(g, "#414754", 0.11, 0.15, 0, 0, -0.18).rotation.x = Math.PI / 2;
      } else if (kind === "Coast pine") {
        cyl(g, "#7b4c25", 0.06, 1.1, 0, 0.55, 0);
        for (let i = 0; i < 4; i++)
          cyl(g, "#314932", 0.56 - i * 0.102, 0.8, 0, 0.77 + i * 0.29, 0, 0, 9);
      } else if (kind === "Harbour lamp") {
        cyl(g, "#362f31", 0.035, 0.72, 0, 0.36);
        ball(g, "#ffe1a5", 0.11, 0, 0.73);
        cyl(g, "#1c2126", 0.16, 0.09, 0, 0.84, 0, 0);
      } else if (kind === "Crate") box(g, "#be925e", 0.5, 0.5, 0.5, 0, 0.25);
      else if (kind === "Lamp oil") {
        cyl(g, "#efb441", 0.066, 0.143);
        cyl(g, "#222433", 0.039, 0.048, 0, 0.085);
      } else if (kind === "Cloner") {
        for (let k = 0; k < 12; k++)
          box(
            g,
            c,
            0.18,
            0.46,
            0.18,
            0.6 * Math.sin((k * Math.PI) / 6),
            0,
            0.6 * Math.cos((k * Math.PI) / 6),
          ).rotation.y = (k * Math.PI) / 6;
      } else if (kind === "Group") return g;
      else if (kind === "Sphere") ball(g, c, 0.55);
      else if (kind === "Cylinder" || kind === "Cone")
        cyl(g, c, 0.52, 1, 0, 0, 0, kind === "Cone" ? 0 : 0.52);
      else if (kind === "Torus") torus(g, c, 0.42, 0.15);
      else if (kind === "Capsule") mesh(g, new T.CapsuleGeometry(0.32, 0.6, 10, 24), c);
      else if (kind === "Plane") box(g, c, 1.3, 0.025, 1.3);
      else if (kind === "Soft box") box(g, c, 1, 1, 1, 0, 0, 0, 0.18);
      else mesh(g, new T.BoxGeometry(1, 1, 1, 4, 4, 4), c);
    }
    return g;
  }
}
export function random(seed = 19) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
// Combine repeating details (teeth, rollers, rails) into one draw per material.
export function batch(g: T.Object3D, paint: Paint, geos: T.BufferGeometry[]) {
  const merged = mergeGeometries(geos);
  for (const geo of geos) geo.dispose();
  return mesh(g, merged, paint);
}
function knurl(g: T.Object3D, c: Paint, r: number, height: number, steps = 68) {
  const geos = [];
  for (let i = 0; i < steps; i++) {
    geos.push(
      new T.BoxGeometry(0.018, height, 0.015).translate(0, 0, r).rotateY((2 * pi * i) / steps),
    );
  }
  batch(g, c, geos);
}
export function leather() {
  const m = material("#25252a", 0.12, 0.82);
  const rand = random();
  const arr = new Uint8Array(256 * 256);
  for (let i = 0; i < arr.length; i++) arr[i] = rand() * 255;
  const bump = new T.DataTexture(arr, 256, 256, T.RedFormat);
  bump.wrapS = bump.wrapT = T.RepeatWrapping;
  bump.repeat.set(0.7, 0.7);
  bump.needsUpdate = true;
  m.bumpMap = bump;
  m.bumpScale = 0.19;
  return m;
}
function markings(g: T.Group, r: number, title: string, front = false) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = front ? 1024 : 72;
  const pen = c.getContext("2d")!;
  pen.fillStyle = "#151519";
  pen.fillRect(0, 0, c.width, c.height);
  pen.fillStyle = "#ede8d5";
  pen.textAlign = "center";
  if (front) {
    pen.font = "36px sans-serif";
    for (let i = 0; i < title.length; i++) {
      pen.save();
      pen.translate(512, 512);
      pen.rotate(((i + 0.5) / title.length - 0.5) * 2.0);
      pen.fillText(title[i], 0, -455);
      pen.restore();
    }
  } else {
    pen.font = "46px sans-serif";
    pen.fillText(title, 512, 48);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const coat = material("#eeeeee", 0.1, 0.5);
  coat.map = map;
  if (front) mesh(g, new T.RingGeometry(r * 0.86, r, 72), coat);
  else mesh(g, new T.CylinderGeometry(r, r, 0.098, 72, 1, true), coat).rotation.x = pi / 2;
}
export function makeCamera(model: Assembly) {
  const silver = material("#d4d2cc", 0.84, 0.3),
    black = material("#16161b", 0.54, 0.41),
    glass = material("#10161e", 0.52, 0.08);
  function part(name: string, x: number, y: number, z: number, layer = "Body") {
    return model.part(name, layer, model.root, [x, y, z]);
  }
  function shell(name: string, y: number, h: number, c: Paint, depth = 1.17) {
    const g = part(name, 0, y, 0);
    const shape = new T.Shape();
    const x = 2.18,
      z = depth / 2,
      b = 0.45;
    shape.moveTo(-x + b, -z);
    shape.lineTo(x - b, -z);
    shape.quadraticCurveTo(x, -z, x, -z + b);
    shape.lineTo(x, z - b);
    shape.quadraticCurveTo(x, z, x - b, z);
    shape.lineTo(-x + b, z);
    shape.quadraticCurveTo(-x, z, -x, z - b);
    shape.lineTo(-x, -z + b);
    shape.quadraticCurveTo(-x, -z, -x + b, -z);
    mesh(
      g,
      new T.ExtrudeGeometry(shape, {
        depth: h - 0.06,
        bevelThickness: 0.03,
        bevelSize: 0.028,
        bevelSegments: 3,
      })
        .rotateX(-pi / 2)
        .translate(0, -h / 2 + 0.03, 0),
      c,
    );
  }
  shell("Bottom plate", 0.195, 0.19, silver);
  shell("Body covering", 1.255, 1.93, leather());
  shell("Top plate", 2.535, 0.63, silver);
  const bezels = part("Window bezels", 0, 2.55, 0.614);
  for (const [x, w] of [
    [1.27, 0.78],
    [-1.43, 0.37],
    [0.57, 0.46],
  ]) {
    box(bezels, silver, w + 0.07, 0.472, 0.076, x, 0, 0, 0.04);
    box(
      part(
        x > 1 ? "Viewfinder glass" : x < 0 ? "Rangefinder glass" : "Frame line window",
        x,
        2.55,
        0.66,
      ),
      x === 0.57 ? "#eee7d4" : glass,
      w,
      0.421,
      0.047,
      0,
      0,
      0,
      0.04,
    );
  }
  const studio = part("Studio light", 0, 4, 4, "Studio");
  studio.add(new T.PointLight("#fff3df", 5, 12));
  const hardware = part("Plate screws", 0, 2.865, 0);
  const strap = part("Strap lugs", 0, 2.27, 0);
  for (const sign of [1, -1]) {
    cyl(hardware, silver, 0.054, 0.02, 1.49 * sign, 0, 0.39);
    torus(strap, silver, 0.082, 0.023, 2.28 * sign, 0, 0);
  }
  cyl(part("Lens release", 0.91, 1.78, 0.68), silver, 0.12, 0.12).rotation.x = pi / 2;
  const lever = part("Self-timer lever", -1.59, 1.97, 0.69);
  cyl(lever, silver, 0.114, 0.12).rotation.x = pi / 2;
  rod(lever, silver, 0.039, [0, 0, 0.065], [0.045, -0.48, 0.12]);
  box(part("Back door", 0, 1.27, -0.63), black, 3.7, 1.83, 0.12, 0, 0, 0, 0.04);
  cyl(part("Door hinge", -1.86, 1.27, -0.64), black, 0.08, 1.87);
  cyl(part("Eyepiece", 1.3, 2.49, -0.68), black, 0.23, 0.18).rotation.x = pi / 2;
  cyl(part("Eyepiece glass", 1.3, 2.49, -0.78), glass, 0.17, 0.04).rotation.x = pi / 2;
  box(part("Film reminder", 0, 1.26, -0.72), silver, 0.97, 0.97, 0.058);
  cyl(part("Film speed scale", 0, 1.26, -0.76), black, 0.42, 0.063).rotation.x = pi / 2;
  const controls = (name: string, x: number, y: number, z: number) =>
    part(name, x, y, z, "Controls");
  function dial(name: string, x: number, y: number, r: number, h: number, z = 0) {
    const g = controls(name, x, y, z);
    cyl(g, silver, r, h, 0, 0, 0, r, 64);
    knurl(g, silver, r, h * 0.9);
  }
  dial("Shutter dial", -1.04, 2.982, 0.43, 0.215);
  cyl(controls("Speed scale", -1.04, 3.1, 0), black, 0.37, 0.018);
  box(controls("Speed index", -0.68, 2.89, 0.32), black, 0.018, 0.02, 0.132);
  cyl(controls("Shutter release", -1.68, 2.96, 0.024), silver, 0.122, 0.18);
  box(controls("Advance lever", -1.47, 2.9, -0.21), silver, 0.71, 0.1, 0.16).rotation.y = -0.48;
  box(controls("Lever tip", -1.11, 2.91, -0.39), black, 0.36, 0.1, 0.19, 0, 0, 0, 0.048);
  dial("Rewind knob", 1.56, 3.09, 0.3, 0.21);
  const shoe = controls("Accessory shoe", -0.09, 2.9, -0.02);
  box(shoe, silver, 0.55, 0.05, 0.68);
  for (const sign of [1, -1]) box(shoe, silver, 0.087, 0.1, 0.68, 0.26 * sign, 0.019, 0);
  cyl(controls("Counter ring", 1.56, 2.935, 0), silver, 0.113, 0.18);
  cyl(controls("Flash contact", -0.09, 2.937, 0), "#ab894d", 0.06, 0.024);
  cyl(controls("Counter disc", 1.56, 2.87, 0), silver, 0.31, 0.05);
  cyl(controls("Counter figures", -0.04, 2.87, 0.433), silver, 0.1, 0.022);
  box(controls("Top plate engraving", 0.62, 2.859, 0.37), "#898987", 0.53, 0.012, 0.014);
  function lens(name: string, z: number) {
    return part(name, -0.19, 1.32, z, "Lens");
  }
  function ring(name: string, r: number, z: number, h: number, c: Paint, ridges = false) {
    const g = lens(name, z);
    const sub = group(g);
    sub.rotation.x = pi / 2;
    cyl(sub, c, r, h, 0, 0, 0, r, 80);
    if (ridges) knurl(sub, c, r, h * 0.9, 96);
  }
  ring("Lens mount", 0.884, 0.702, 0.199, silver);
  ring("Depth of field ring", 0.86, 0.87, 0.17, black);
  markings(
    lens("Depth of field scale", 0.862),
    0.864,
    "22    16    11    8    5.6    4    2.8    2    1.4",
  );
  box(lens("Focus index", 0.977), "#df4d35", 0.041, 0.023, 0.1, 0, 0.852, 0);
  ring("Focus ring", 0.846, 1.107, 0.29, black, true);
  markings(
    lens("Distance scale", 1.31),
    0.832,
    "∞     30     15     10     7     5     3     2     1",
  );
  ring("Aperture ring", 0.832, 1.426, 0.348, black);
  markings(
    lens("Aperture scale", 1.526),
    0.835,
    "22     16     11     8     5.6     4     2.8     2",
  );
  ring("Front barrel", 0.822, 1.663, 0.126, black, true);
  box(lens("Aperture index", 1.67), "#f0ebca", 0.031, 0.016, 0.07, 0, 0.825, 0);
  markings(lens("Filter rim lettering", 1.756), 0.828, "FIELD 35   •   35mm  f / 2.0", true);
  const baffle = lens("Light baffle", 1.758);
  for (let i = 0; i < 6; i++) torus(baffle, black, 0.685 - i * 0.031, 0.022, 0, 0, i * 0.006);
  const element = lens("Front element", 1.794);
  ball(element, material("#302b48", 0.58, 0.11), 0.53).scale.z = 0.18;
  torus(element, black, 0.537, 0.029);
}

function factory(model: Assembly) {
  const steel = material("#858c95", 0.54, 0.48),
    yellow = "#ffd829",
    dark = "#27282d",
    orange = material("#ed5a08", 0.41, 0.29);
  const cell = model.part("Cell", "Cell");
  const item = (name: string, parent = cell, at: Triple = [0, 0, 0]) =>
    model.part(name, "Cell", parent, at);
  box(item("Floor slab"), "#bdbdbd", 24, 0.12, 24, 0, -0.071, 0);
  const line = item("Walkway line");
  for (const z of [-3, 3]) box(line, yellow, 9, 0.006, 0.07, 0, 0, z);
  const stripes = item("Hazard stripes");
  for (let j = 0; j < 34; j++)
    box(
      stripes,
      j % 2 === 0 ? dark : yellow,
      0.34,
      0.01,
      0.198,
      (-17 + j) * 0.29,
      0.002,
      3.25,
    ).rotation.y = -0.49;
  const posts = item("Fence posts");
  for (let j = -4; j <= 4; j++) box(posts, yellow, 0.05, 1.55, 0.056, j * 1.28, 0.775, -3);
  const grid = [];
  for (let j = -74; j <= 74; j++)
    grid.push(new T.BoxGeometry(0.009, 1.38, 0.01).translate(j * 0.069, 0.81, -3));
  for (let j = 0; j <= 20; j++)
    grid.push(new T.BoxGeometry(10.24, 0.009, 0.01).translate(0, 0.12 + j * 0.069, -3));
  batch(item("Fence mesh"), dark, grid);
  const conveyor = item("Roller conveyor", cell, [1.8, 0, -0.14]);
  const rails = item("Conveyor frame", conveyor);
  for (const s of [1, -1]) {
    box(rails, steel, 0.084, 0.12, 4.8, s * 0.43, 0.7, 0);
    box(rails, yellow, 0.025, 0.058, 4.72, s * 0.4, 0.88, 0);
    for (const z of [-2, -0.8, 0.8, 2]) box(rails, steel, 0.066, 0.73, 0.073, s * 0.39, 0.36, z);
  }
  batch(
    item("Rollers", conveyor),
    material("#dee1e6", 0.62, 0.35),
    Array.from({ length: 49 }, (_, j) =>
      new T.CylinderGeometry(0.04, 0.04, 0.82, 12)
        .rotateZ(pi / 2)
        .translate(0, 0.739, (j - 24) * 0.097),
    ),
  );
  const stack = item("Pallet stack", cell, [-1.65, 0, 1.09]);
  const planks = item("Pallet", stack);
  for (const x of [-0.683, 0, 0.683]) box(planks, "#be9359", 0.105, 0.16, 1.5, x, 0.08, 0);
  for (let j = -3; j <= 3; j++) box(planks, "#d6b171", 1.51, 0.07, 0.186, 0, 0.187, j * 0.218);
  function carton(parent: T.Group, x: number, y: number, z: number) {
    box(parent, "#c79c65", 0.339, 0.306, 0.42, x, y, z);
    box(parent, "#e7c390", 0.068, 0.315, 0.426, x, y, z);
    box(parent, "#faf8e8", 0.185, 0.099, 0.009, x, y, z + 0.218);
    const ink = [];
    for (let i = 0; i < 12; i++)
      ink.push(
        new T.BoxGeometry(0.002 + (i % 3) * 0.001, 0.045, 0.003).translate(
          x - 0.06 + i * 0.01,
          y,
          z + 0.224,
        ),
      );
    batch(parent, "#272727", ink);
  }
  const cartons = item("Stacked cartons", stack);
  for (let j = 0; j < 4; j++)
    for (let k = 0; k < 3; k++)
      for (let l = 0; l < 2; l++)
        if (j + k + l !== 6) carton(cartons, j * 0.363 - 0.54, 0.381 + l * 0.313, k * 0.467 - 0.45);
  const controls = item("Controller", cell, [-2, 0, -0.86]);
  box(item("Cabinet", controls), "#eeeff2", 0.81, 1.59, 0.59, 0, 0.8, 0, 0.04);
  box(item("Operator panel", controls), dark, 0.254, 0.174, 0.06, -0.12, 1.3, 0.308);
  cyl(item("Lamp post", controls), dark, 0.026, 0.33, 0.2, 1.72, 0);
  for (const [i, color] of ["#2aaf77", "#f99e0a", "#d54539"].entries())
    cyl(
      item(["Green lamp", "Amber lamp", "Red lamp"][i], controls),
      color,
      0.043,
      0.058,
      0.2,
      1.735 + i * 0.07,
      0,
    );
  carton(item("Carton on conveyor", conveyor, [0, 0.94, -1.8]), 0, 0, 0);
  const robot = (name: string, parent = model.root, pos: Triple = [0, 0, 0]) =>
    model.part(name, "Robot", parent, pos);
  const base = robot("Robot");
  const fixed = robot("Base", base);
  box(robot("Floor plate", fixed), steel, 1.324, 0.086, 1.25, 0, 0.045, 0, 0.025);
  cyl(robot("Pedestal", fixed), orange, 0.552, 0.4, 0, 0.27, 0, 0.325);
  const motor = robot("A1 Turret", base, [0, 0.49, 0]);
  cyl(robot("Slew ring", motor), dark, 0.395, 0.09);
  cyl(robot("Turret casting", motor), orange, 0.36, 0.377, 0, 0.213, 0, 0.27);
  const shoulder = robot("A2 Shoulder", motor, [0, 0.32, 0.04]);
  const pivot = (p: T.Group, y: number, z: number, r: number) => {
    cyl(p, orange, r, 0.56, 0, y, z).rotation.z = pi / 2;
    cyl(p, dark, r * 0.691, 0.572, 0, y, z).rotation.z = pi / 2;
  };
  pivot(robot("Shoulder caps", shoulder), 0, 0, 0.32);
  rod(robot("Upper arm casting", shoulder), orange, 0.241, [0, 0, 0], [0, 1.49, -0.098], 0.176, 36);
  rod(robot("Dress pack", shoulder), dark, 0.042, [0.243, 0.15, -0.08], [0.232, 1.45, -0.184]);
  const elbow = robot("A3 Elbow", shoulder, [0, 1.49, -0.098]);
  pivot(robot("Forearm casting", elbow), 0, 0, 0.266);
  for (const x of [-0.146, 0.146])
    rod(
      robot(x > 0 ? "Wrist motor" : "Roll motor", elbow),
      dark,
      0.096,
      [x, 0, 0],
      [x, 0.178, -0.516],
    );
  const arm = robot("A4 Roll", elbow);
  rod(robot("Forearm tube", arm), orange, 0.216, [0, 0, 0], [0, -0.65, 1.36], 0.14, 32);
  const hand = robot("A5 Wrist", arm, [0, -0.65, 1.36]);
  pivot(robot("Wrist body", hand), 0, 0, 0.192);
  cyl(robot("A6 Flange", hand), dark, 0.117, 0.264, 0, -0.18, 0);
  const gripper = robot("Gripper", hand, [0, -0.337, 0]);
  box(robot("Gripper body", gripper), dark, 0.7, 0.107, 0.252);
  for (const x of [-0.291, 0.291])
    box(robot(x < 0 ? "Jaw left" : "Jaw right", gripper), dark, 0.097, 0.35, 0.16, x, -0.115, 0);
}
function radialEngine(model: Assembly) {
  const gray = material("#8a8b8e", 0.84, 0.33),
    rim = material("#bebcbb", 0.86, 0.31),
    black = material("#25252a", 0.72, 0.35);
  const brass = material("#bc9460", 0.76, 0.31),
    dark = material("#40464d", 0.64, 0.36);
  model.part("Studio floor", "Studio");
  const stand = model.part("Test stand", "Stand");
  for (const s of [-1, 1]) {
    const n = s > 0 ? "Right" : "Left";
    const leg = model.part(n + " upright", "Stand", stand, [s * 1.388, 0, -0.46]);
    box(leg, dark, 0.135, 2.878, 0.146, 0, 1.702, 0);
    box(model.part(n + " cap", "Stand", stand), gray, 0.214, 0.04, 0.214, 1.388 * s, 3.136, -0.46);
    box(model.part(n + " rail", "Stand", stand), dark, 0.192, 0.166, 3.05, s * 1.388, 0.256, 0);
    for (const z of [-1.235, 1.239]) {
      rod(leg, dark, 0.044, [0, 1.88, 0], [0, 0.28, z + 0.46]);
      cyl(leg, black, 0.123, 0.109, 0, 0.124, z + 0.46).rotation.z = pi / 2;
      cyl(leg, gray, 0.059, 0.124, 0, 0.124, z + 0.46).rotation.z = pi / 2;
    }
  }
  for (const s of [-1, 1])
    box(
      model.part(s < 0 ? "Rear cross rail" : "Front cross rail", "Stand", stand),
      dark,
      2.68,
      0.152,
      0.127,
      0,
      0.24,
      s * 1.2,
    );
  box(model.part("Engine supports", "Stand", stand), dark, 2.82, 0.18, 0.208, 0, 2.816, -0.464);
  const engine = model.part("R-9 radial", "Engine", model.root, [0, 2.82, 0.03]);
  const radial = (name: string, parent = engine, p: Triple = [0, 0, 0]) =>
    model.part(name, "Engine", parent, p);
  cyl(radial("Crankcase"), gray, 0.597, 0.68).rotation.x = pi / 2;
  torus(radial("Exhaust"), brass, 1.145, 0.061, 0, 0, -0.309);
  const rotor = radial("Cylinder");
  const rods = radial("Push rods", rotor);
  const leads = radial("Ignition leads", rotor);
  for (let i = 0; i < 9; i++) {
    const angle = (2 * pi * i) / 9,
      dx = Math.cos(angle),
      dy = Math.sin(angle);
    for (const sign of [-1, 1]) {
      const name = i + 1 + (sign === -1 ? " A" : " B");
      rod(
        radial("Valve rod " + name, rods),
        rim,
        0.017,
        [dx * 0.47 - dy * sign * 0.09, dy * 0.47 + dx * sign * 0.09, 0.276],
        [dx * 1.08 - dy * sign * 0.15, dy * 1.08 + dx * sign * 0.15, 0.178],
      );
      const lead = radial("Ignition lead " + name, leads);
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(dx * 0.51, dy * 0.51, 0.37),
        new T.Vector3(dx * 0.8 - dy * sign * 0.19, dy * 0.8 + dx * sign * 0.19, 0.31),
        new T.Vector3(dx * 1.06 - dy * sign * 0.21, dy * 1.06 + dx * sign * 0.21, 0.1),
      ]);
      mesh(lead, new T.TubeGeometry(curve, 14, 0.011, 6), black);
    }
  }
  for (let k = 0; k < 9; k++) {
    const next = radial("Cylinder " + (k + 1), rotor);
    const g = group(next);
    g.rotation.z = (k * 2 * pi) / 9;
    const fins = [];
    for (let j = 0; j < 13; j++)
      fins.push(new T.CylinderGeometry(0.223, 0.223, 0.024, 28).translate(0, 0.606 + j * 0.041, 0));
    batch(g, gray, fins);
    cyl(g, black, 0.185, 0.612, 0, 0.817, 0);
    box(g, rim, 0.336, 0.169, 0.367, 0, 1.126, 0, 0.065);
    for (const s of [-1, 1]) {
      ball(g, rim, 0.09, 0.124 * s, 1.151, 0.078);
      rod(g, gray, 0.024, [s * 0.073, 0.342, 0.373], [s * 0.18, 1.068, 0.17]);
      rod(g, brass, 0.038, [0, 1.018, -0.24], [s * 0.21, 0.94, -0.484]);
    }
  }
  const nose = radial("Nose section");
  ball(nose, material("#65809b", 0.72, 0.32), 0.572, 0, 0, 0.324);
  torus(nose, rim, 0.557, 0.033, 0, 0, 0.392);
  const harness = radial("Ignition harness");
  torus(harness, brass, 0.633, 0.016, 0, 0, 0.403);
  for (let j = 0; j < 18; j++) {
    const a = (pi * j) / 9;
    cyl(
      harness,
      rim,
      0.036,
      0.081,
      0.527 * Math.cos(a),
      0.527 * Math.sin(a),
      0.568,
      0.036,
      6,
    ).rotation.x = pi / 2;
  }
  const prop = radial("Propeller", engine, [0, 0, 0.958]);
  ball(prop, gray, 0.218).scale.z = 1.38;
  for (let j = 0; j < 3; j++) {
    const blade = radial("Blade " + (j + 1), prop);
    const spin = group(blade);
    spin.rotation.z = (j * 2 * pi) / 3;
    spin.rotation.y = 0.24;
    cyl(spin, rim, 0.079, 0.42, 0, 0.26, 0);
    ball(spin, black, 1, 0.08, 1.365, 0).scale.set(0.254, 1.043, 0.052);
    ball(spin, "#e5bf27", 1, 0.08, 2.282, 0).scale.set(0.127, 0.137, 0.043);
  }
}

export function makeAssembly(slug: string) {
  const m = new Assembly();
  if (slug === "3d-modeling") makeCamera(m);
  if (slug === "3d-editor") factory(m);
  if (slug === "radial-scene") radialEngine(m);
  return m;
}
