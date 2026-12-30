import * as T from "three";
import { type Assembly, box, ball, cyl, mesh, material, rod, batch, random } from "./scene-models";

export const nodeGroups: Record<string, string[]> = {
  Shapes: [
    "Mountains",
    "Noise",
    "Island",
    "Volcano",
    "Dunes",
    "Canyon",
    "Crater",
    "Cells",
    "Ridge line",
    "Gradient",
    "Flat",
  ],
  Erosion: ["River carving", "Rain erosion", "Slope collapse", "Snow cover"],
  Modifiers: ["Terraces", "Invert", "Smooth", "Sharpen", "Levels", "Clamp", "Fold", "Stretch"],
  Operations: ["Combine", "Warp", "Transform", "Curve", "Sculpt", "Heightmap"],
  Masks: [
    "Slope mask",
    "Height mask",
    "Curvature mask",
    "Facing mask",
    "Edge mask",
    "Drainage mask",
  ],
  Surface: ["Biome colour", "Colour ramp", "Output"],
};
export const presets: Record<string, string[]> = {
  "Granite Peaks": [
    "Mountains",
    "River carving",
    "Rain erosion",
    "Slope collapse",
    "Snow cover",
    "Biome colour",
    "Output",
  ],
  "Saltwind Isle": ["Island", "Noise", "River carving", "Biome colour", "Output"],
  "Amber Sea": ["Dunes", "Smooth", "Colour ramp", "Output"],
  "Ember Caldera": ["Volcano", "Crater", "Noise", "Terraces", "Colour ramp", "Output"],
  "Red Gorge": ["Canyon", "Noise", "Rain erosion", "Terraces", "Output"],
  Blank: ["Noise", "Output"],
  "Glacier Basin": ["Ridge line", "Mountains", "Smooth", "Snow cover", "Biome colour", "Output"],
};
export const rainFields = [
  "Rain",
  "Erosion",
  "Deposition",
  "Capacity",
  "Inertia",
  "Evaporation",
  "Seed",
];
export const rainValues = [0.18, 0.3, 0.3, 6, 0.3, 0.02, 1];
export interface TerrainNode {
  name: string;
  kind: string;
  id: string;
  enabled: boolean;
  params: number[];
}
export function makeNode(name: string, id: string = crypto.randomUUID()): TerrainNode {
  return {
    name,
    kind: name,
    id,
    enabled: true,
    params: name === "Rain erosion" ? rainValues : [0.65, 1, 1],
  };
}
export const makeChain = (preset = "Granite Peaks") =>
  presets[preset].map((n, i) => makeNode(n, String(i)));
const r = random(7);
const noiseTable = Float32Array.from({ length: 65536 }, () => r());
function lattice(x: number, z: number) {
  return noiseTable[(x & 255) | ((z & 255) << 8)];
}
const ease = (t: number) => t * t * (3 - 2 * t);
function noise(x: number, z: number) {
  const a = Math.floor(x),
    b = Math.floor(z);
  const u = ease(x - a),
    v = ease(z - b);
  return (
    (lattice(a, b) * (1 - u) + lattice(a + 1, b) * u) * (1 - v) +
    (lattice(a, b + 1) * (1 - u) + lattice(a + 1, b + 1) * u) * v
  );
}
function ridge(x: number, z: number) {
  let value = 0,
    weight = 0.52,
    boost = 1;
  for (let i = 0; i < 6; i++) {
    let v = 1 - Math.abs(noise(x, z) * 2 - 1);
    v = v * v * boost;
    boost = Math.min(1, v * 2.7);
    value += v * weight;
    const nx = (x * 0.81 + z * 0.63) * 2.07 + 19;
    z = (z * 0.81 - x * 0.63) * 2.07 + 11;
    x = nx;
    weight *= 0.54;
  }
  return value;
}
function applyHeight(x: number, z: number, node: TerrainNode, h: number) {
  const [strength, frequency, seed, capacity, inertia, evaporation, rainSeed] = node.params;
  const u = x * frequency + seed * 0.288,
    v = z * frequency + seed * 0.873,
    d = Math.hypot(x, z);
  const waves = noise(u, v);
  const gain = strength / 0.65;
  switch (node.kind) {
    case "Combine":
      return Math.max(h, waves * gain * 2);
    case "Warp":
      return h + Math.sin((u + v + waves) * 3) * strength * 0.3;
    case "Transform":
      return h * frequency + strength - 0.3;
    case "Curve":
      return Math.sign(h) * Math.pow(Math.abs(h), 0.5 + strength);
    case "Sculpt":
      return h + strength * 2 * Math.exp(-d * d * frequency);
    case "Mountains":
      return (
        h +
        gain *
          (ridge(u * 0.392, v * 0.392) * (1.18 + 2.46 * Math.exp(-0.086 * d * d)) +
            Math.exp(-0.135 * d * d) * 1.18)
      );
    case "Noise":
      return h + (waves - 0.34) * 1.8 * gain;
    case "Island":
      return h + (4.6 + 2 * waves - d) * 0.48 * gain;
    case "Volcano":
      return h + Math.max(0, 4.75 - Math.abs(d - 0.8) * 3.07) * gain;
    case "Dunes":
      return h + 0.46 * gain * (Math.sin(x * frequency * 5 + 3 * waves) + 1);
    case "Canyon":
      return h + Math.min(1.9, Math.abs(x + Math.sin(v) * 1.36)) * 1.46 * gain;
    case "Crater":
      return h + Math.exp(-Math.pow(d - 2, 2) * frequency * 4) * gain;
    case "Cells":
      return h + noise(Math.floor(u), Math.floor(v)) * gain;
    case "Ridge line":
      return h + Math.exp(-Math.pow(z + Math.sin(u), 2)) * gain * 1.76;
    case "Gradient":
      return h + x * 0.23 * gain;
    case "Flat":
      return strength;
    case "River carving":
      return h - gain * Math.exp(-Math.abs(u + 2 * Math.sin(v * 0.7)) * 4) * 0.52;
    case "Rain erosion":
      return (
        h * (1 - frequency * 0.16) +
        strength *
          (seed - ridge(x * (1 + inertia) + rainSeed, z + rainSeed) * capacity * 0.33) *
          (1 - evaporation)
      );
    case "Slope collapse":
      return h - gain * Math.max(0, h - 2.8) * 0.26;
    case "Terraces":
      return h + (Math.round(h * frequency * 3) / (frequency * 3) - h) * strength;
    case "Invert":
      return strength * 3 - h;
    case "Levels":
      return h * gain;
    case "Clamp":
      return Math.min(h, 4 * strength);
    case "Fold":
      return Math.abs(h - strength);
    case "Stretch":
      return h * (1 + strength);
    case "Smooth":
      return h * 0.65 + waves * strength;
    case "Sharpen":
      return h + ridge(u * 3, v * 3) * strength * 0.44;
    default:
      return h;
  }
}
export interface TerrainOptions {
  chain: TerrainNode[];
  resolution: number;
  mode: string;
  relief: number;
  contour: boolean;
  heightmap: number[];
  shadows?: boolean;
}
export function generateTerrain(opts: TerrainOptions) {
  const { resolution: n, mode, relief, contour } = opts;
  const chain = opts.chain.filter((node) => node.enabled);
  const last = chain.findIndex((node) => node.kind === "Output");
  if (last >= 0) chain.splice(last + 1);
  const snow = chain.find((node) => node.kind === "Snow cover")?.params[0] || 0;
  const sand = chain.some(
    (node) => node.kind === "Colour ramp" || node.kind === "Dunes" || node.kind === "Canyon",
  );
  const biome = chain.find((node) => ["Biome colour", "Colour ramp"].includes(node.kind));
  const masks = chain.filter((entry) => entry.kind.endsWith(" mask"));
  const geo = new T.PlaneGeometry(34, 34, n, n).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const heights = new Float32Array(p.count),
    colors = new Float32Array(p.count * 3);
  let high = 0,
    low = Infinity;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    let h = 0;
    for (const node of chain) {
      if (node.kind === "Heightmap")
        h =
          opts.heightmap[
            Math.round(((x + 17) / 34) * 127) + 128 * Math.round(((z + 17) / 34) * 127)
          ] * node.params[0];
      else h = applyHeight(x, z, node, h);
    }
    h = Math.max(-0.5, h) * relief;
    heights[i] = h;
    high = Math.max(high, h);
    low = Math.min(low, h);
    p.setY(i, h);
  }
  geo.computeVertexNormals();
  const c = new T.Color(),
    forest = new T.Color(sand ? "#b69a72" : "#394934"),
    rock = new T.Color(sand ? "#a36642" : "#736e6c"),
    ice = new T.Color("#fafbff");
  const levels = Math.max(0.01, high - low);
  for (let i = 0; i < p.count; i++) {
    const h = (heights[i] - low) / levels;
    const steep = 1 - geo.attributes.normal.getY(i);
    c.copy(forest).lerp(rock, Math.min(1, Math.max(0, (h - 0.3) * 2.2 + steep * 1.6)));
    if (snow > 0)
      c.lerp(ice, Math.min(1, Math.max(0, (h - 0.978 + snow * 0.4 - steep * 0.13) * 14)));
    if (biome) c.offsetHSL((biome.params[0] - 0.65) * 0.33, 0, 0);
    let mask = masks.length ? 1 : h;
    const normal = geo.attributes.normal;
    for (const node of masks) {
      const k =
        node.kind === "Slope mask"
          ? steep
          : node.kind === "Facing mask"
            ? (normal.getX(i) + 1) * 0.5
            : node.kind === "Edge mask"
              ? Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i))) / 17
              : node.kind === "Drainage mask"
                ? (1 - h) * (1 - steep)
                : node.kind === "Curvature mask"
                  ? Math.abs(heights[i] - (heights[i - 1] ?? heights[i])) * 6
                  : h;
      mask *= Math.min(1, Math.max(0, (k - node.params[0] + 0.35) * node.params[1] * 2));
    }
    if (masks.length) c.multiplyScalar(0.35 + 0.65 * mask);
    if (opts.shadows)
      c.multiplyScalar(0.66 + 0.34 * Math.max(0, normal.getY(i) + normal.getX(i) * 0.75));
    if (mode === "Mask") c.setRGB(mask, mask, mask);
    if (mode === "Height" || mode === "Elevation") c.setRGB(h, h, h);
    if (mode === "Slope") c.setHSL(0.38 - steep * 0.46, 0.59, 0.45);
    if (mode === "Normals")
      c.setRGB(
        (geo.attributes.normal.getX(i) + 1) / 2,
        1 - steep,
        (geo.attributes.normal.getZ(i) + 1) / 2,
      );
    if (contour && (h * 24) % 1 < 0.082) c.multiplyScalar(0.39);
    c.toArray(colors, i * 3);
  }
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  return { geo, heights, high, low };
}
export const islandPalette: Record<string, string> = {
  "Island ground": "#6e7734",
  Sea: "#235f72",
  Granite: "#766f69",
  "Far headland": "#687577",
  "Dressed granite": "#b6ae9c",
  Limewash: "#dfdcd2",
  "Red limewash": "#a54232",
  Slate: "#4d5259",
  "Weathered oak": "#8a6741",
  "Tarred board": "#332b24",
  "White gloss": "#dfd8cc",
  "Harbour green": "#405f51",
  "Pine needles": "#324026",
  "Hull blue": "#254166",
  Oilskin: "#f4b828",
};
const oak = islandPalette["Weathered oak"],
  slate = islandPalette.Slate;
export function islandHill(x: number, z: number) {
  const d = Math.hypot((x + 0.7) * 0.82, z + 0.26);
  return (
    0.28 +
    1.23 * Math.exp(-0.113 * (x * x + (z + 1.3) ** 2)) -
    0.68 * Math.max(0, d - 3.4) +
    0.13 * noise(x, z) +
    0.071 * ridge(x, z)
  );
}
export function makeIsland(m: Assembly) {
  const rand = random(33);
  const part = (n: string, x = 0, y = 0, z = 0) => m.part(n, "Island", m.root, [x, y, z]);
  const land = new T.PlaneGeometry(13, 12, 116, 116).rotateX(-Math.PI / 2);
  const pos = land.attributes.position;
  const tints = new Float32Array(pos.count * 3);
  const tint = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      h = islandHill(x, z);
    pos.setY(i, h);
    const path = Math.abs(x - 0.54 * Math.sin(z * 1.6)) < 0.185 && z > -0.99;
    tint
      .set(path || h < 0.21 ? "#c4a679" : h < 0.406 ? "#878243" : "#718342")
      .multiplyScalar(0.56 + 0.85 * rand())
      .toArray(tints, i * 3);
  }
  land.setAttribute("color", new T.BufferAttribute(tints, 3));
  land.computeVertexNormals();
  const dirt = material("#ffffff");
  dirt.vertexColors = true;
  mesh(part("Landscape"), land, dirt);
  const sea = material("#20586b", 0.18, 0.29);
  const water = new T.PlaneGeometry(80, 80, 190, 190).rotateX(-Math.PI / 2);
  const points = water.attributes.position;
  for (let i = 0; i < points.count; i++) points.setY(i, rand() * 0.059);
  water.computeVertexNormals();
  sea.flatShading = true;
  mesh(part("Sea"), water, sea).castShadow = false;
  const light = part("Lighthouse", 0, islandHill(0, -1.29) - 0.052, -1.29);
  const white = "#f4e9ce";
  cyl(light, "#a69c83", 0.43, 0.099, 0, 0, 0, 0.413);
  cyl(light, white, 0.293, 1.56, 0, 0.8, 0, 0.173);
  cyl(light, "#b64529", 0.25, 0.287, 0, 0.828, 0, 0.226);
  cyl(light, slate, 0.302, 0.065, 0, 1.636, 0);
  cyl(light, material("#ffdb72", 0.36, 0.2), 0.164, 0.238, 0, 1.77, 0);
  cyl(light, "#385344", 0.25, 0.169, 0, 1.98, 0, 0.018);
  cyl(light, slate, 0.019, 0.142, 0, 2.102, 0);
  box(light, "#3b3632", 0.11, 0.26, 0.041, 0, 0.21, 0.288);
  for (let i = 0; i < 14; i++)
    cyl(
      light,
      slate,
      0.008,
      0.198,
      0.278 * Math.cos(i * 0.449),
      1.726,
      0.278 * Math.sin(i * 0.449),
    );
  const house = part("Keeper's cottage", 1.89, islandHill(1.89, 0.8) - 0.081, 0.8);
  house.rotation.y = 0.16;
  box(house, white, 1.418, 0.595, 0.835, 0, 0.215, 0);
  for (const s of [-1, 1]) {
    box(house, slate, 1.52, 0.049, 0.642, 0, 0.666, s * 0.23).rotation.x = s * 0.645;
    box(house, slate, 0.144, 0.172, 0.038, s * 0.401, 0.245, 0.418);
  }
  box(house, "#3e5944", 0.153, 0.35, 0.038, 0, 0.186, 0.411);
  box(house, "#bca678", 0.141, 0.59, 0.131, -0.5, 0.742, 0.06);
  const jetty = part("Jetty", 0.46, 0.19, 3.58);
  for (let k = -14; k <= 14; k++) box(jetty, oak, 0.631, 0.045, 0.112, 0, 0, k * 0.12);
  for (let k = -2; k <= 2; k++)
    for (const s of [-1, 1]) cyl(jetty, "#473627", 0.033, 0.445, 0.309 * s, -0.064, k * 0.803);
  const boat = part("Dory", -0.26, 0.11, 4.1);
  boat.rotation.y = 0.16;
  box(boat, oak, 0.4, 0.055, 1.372);
  for (const s of [-1, 1]) box(boat, "#2c4562", 0.051, 0.18, 1.455, s * 0.187, 0.049, 0, 0.02);
  for (const z of [-0.411, 0.01, 0.43]) box(boat, oak, 0.369, 0.045, 0.105, 0, 0.118, z);
  const lamps = part("Harbour lamps");
  for (const z of [2.1, 1, 0.12, -0.97]) {
    const x = 0.54 * Math.sin(z * 1.6) - 0.286,
      y = islandHill(x, z);
    cyl(lamps, slate, 0.021, 0.626, x, y + 0.27, z);
    ball(lamps, "#ffebaf", 0.062, x, y + 0.573, z);
    cyl(lamps, slate, 0.096, 0.061, x, y + 0.65, z, 0);
  }
  const crates = part("Crates");
  for (let i = 0; i < 7; i++) {
    const x = 1 + rand() * 0.75,
      z = 1.34 + rand() * 0.65;
    box(crates, oak, 0.186, 0.186, 0.186, x, islandHill(x, z) + 0.089, z).rotation.y = rand();
  }
  const pine = part("Pine wood");
  const trees = [],
    trunks = [];
  for (let i = 0; i < 24; i++) {
    const x = -1.69 - rand() * 2.43,
      z = rand() * 3.31 - 2.5,
      y = islandHill(x, z),
      size = 0.4 + 0.53 * rand();
    trunks.push(
      new T.CylinderGeometry(0.028, 0.059, size * 1.42, 7).translate(x, y + size * 0.65, z),
    );
    for (let k = 0; k < 5; k++)
      trees.push(
        new T.ConeGeometry(size * (0.47 - k * 0.067), size * 0.6, 9).translate(
          x,
          y + size * (0.589 + 0.23 * k),
          z,
        ),
      );
  }
  batch(pine, "#303e23", trees);
  batch(pine, oak, trunks);
  const scrub = part("Scrub");
  for (const color of ["#82843d", "#674556", "#a4a94c"]) {
    const shrubs = [];
    for (let j = 0; j < 72; j++) {
      const x = -4.53 + rand() * 6.83,
        z = -2.74 + 4.83 * rand(),
        h = islandHill(x, z);
      if (Math.abs(x) > 0.77 && h > 0.34)
        shrubs.push(
          new T.DodecahedronGeometry(0.11 + rand() * 0.14).scale(1, 0.52, 1).translate(x, h, z),
        );
    }
    batch(scrub, color, shrubs);
  }
  const stones = part("Shore rocks");
  for (let j = 0; j < 70; j++) {
    const a = (j * Math.PI) / 35,
      x = (5 + rand() * 0.82) * Math.cos(a) - 0.62,
      z = (4 + rand() * 0.67) * Math.sin(a) - 0.24;
    mesh(stones, new T.DodecahedronGeometry(0.117 + rand() * 0.34), "#66605a", x, 0, z).scale.y =
      0.722;
  }
  for (let i = 0; i < 6; i++) {
    const z = 1.94 - 0.58 * i,
      x = 0.48 * Math.sin(z * 1.6);
    const oil = part("Lamp oil " + (i + 1), x, islandHill(x, z) + 0.095, z);
    cyl(oil, "#efb441", 0.066, 0.143);
    cyl(oil, slate, 0.039, 0.048, 0, 0.085, 0);
  }
  const keeper = part("Keeper", 0.46, 0.213, 4.836);
  cyl(keeper, "#f0b828", 0.068, 0.198, 0, 0.146, 0, 0.04);
  ball(keeper, "#f2c05f", 0.05, 0, 0.292, 0);
  for (const s of [-1, 1]) rod(keeper, slate, 0.019, [s * 0.025, 0, 0], [s * 0.024, 0.11, 0]);
}
