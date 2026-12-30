import { Matrix4, Vector3, Quaternion } from "three";
import { penAxis, STRIDE } from "./policy.mjs";

const origin = new Vector3();
const up = new Vector3(0, 0, 1);
const identityScale = new Vector3(1, 1, 1);
const radians = Math.PI / 180;
const quat = (v) => new Quaternion(v[1], v[2], v[3], v[0]).normalize();

// Joint origins coincide with the link origins in both source models.
// The free pen uses exactly its MuJoCo qpos, including rotation around X.
export function kinematics(links) {
  const bones = links.map(({ parent, pos, rotation, axis }) => ({
    parent,
    t: new Vector3(...pos),
    r: quat(rotation),
    axis: axis ? new Vector3(...axis).normalize() : null,
  }));
  const transforms = Array.from({ length: 25 }, () => new Matrix4());
  const matrices = new Float32Array(25 * 16);
  const turn = new Quaternion(),
    local = new Quaternion(),
    center = new Vector3();
  return (frames, step) => {
    const f = step * STRIDE;
    for (let i = 1; i < 24; i++) {
      const bone = bones[i - 1];
      local.copy(bone.r);
      if (bone.axis) local.multiply(turn.setFromAxisAngle(bone.axis, frames[f + i - 2]));
      transforms[i].compose(bone.t, local, identityScale).premultiply(transforms[bone.parent]);
      transforms[i].toArray(matrices, i * 16);
    }
    center.fromArray(frames, f + 22);
    local.set(frames[f + 26], frames[f + 27], frames[f + 28], frames[f + 25]).normalize();
    transforms[24].compose(center, local, identityScale).toArray(matrices, 24 * 16);
    return matrices;
  };
}

// Single indexed draw per material pass. Normals and positions live in each
// link's local frame. The solver sees the original uncompressed MJB only.
export function geometry({ parts }, bytes, low) {
  const vertices = [],
    indices = [];
  function vertex(x, y, z, nx, ny, nz, bone, material) {
    vertices.push(x, y, z, nx, ny, nz, bone, material);
  }
  for (const [bone, off, count, faces, dark, hull] of parts) {
    if (Boolean(hull) !== low) continue;
    const base = vertices.length / 8;
    const coords = new Int16Array(bytes.buffer, bytes.byteOffset + off, count * 3);
    const tris = new Uint16Array(bytes.buffer, bytes.byteOffset + off + 6 * count, faces);
    const normals = new Int8Array(
      bytes.buffer,
      bytes.byteOffset + off + count * 6 + faces * 2,
      count * 3,
    );
    for (let i = 0; i < count * 3; i += 3)
      vertex(
        coords[i] / 250000,
        coords[i + 1] / 250000,
        coords[i + 2] / 250000,
        normals[i] / 127,
        normals[i + 1] / 127,
        normals[i + 2] / 127,
        bone,
        dark,
      );
    for (const i of tris) indices.push(i + base);
  }
  // The barrel has a 230 mm envelope; the shader scales its radius for
  // the 17.6 mm scene. Small bevels are visual only.
  const rim = low ? 24 : 80;
  const profile = [
    [-115, 0, -1, 0],
    [-115, 7.18, -1, 0],
    [-114.8, 7.7, -0.7, 0.7],
    [-114.35, 7.98, -0.24, 0.97],
    [-114, 8, 0, 1],
    [-94.4, 8, 0, 1],
    [-94.25, 7.86, 0, 1],
    [-94.1, 8, 0, 1],
    [94.1, 8, 0, 1],
    [94.25, 7.86, 0, 1],
    [94.4, 8, 0, 1],
    [114, 8, 0, 1],
    [114.35, 7.98, 0.24, 0.97],
    [114.8, 7.7, 0.7, 0.7],
    [115, 7.18, 1, 0],
    [115, 0, 1, 0],
  ];
  const first = vertices.length / 8;
  for (let i = 0; i < profile.length; i++) {
    const [x, r, nx, nr] = profile[i];
    for (let k = 0; k < rim; k++) {
      const a = (k * 2 * Math.PI) / rim,
        y = Math.cos(a),
        z = Math.sin(a);
      vertex(x / 1000, (r * y) / 1000, (r * z) / 1000, nx, nr * y, nr * z, 24, 2);
      if (i === 0) continue;
      const a0 = first + (i - 1) * rim + k,
        b = first + (i - 1) * rim + ((k + 1) % rim);
      indices.push(a0, b, a0 + rim, b, b + rim, a0 + rim);
    }
  }
  return { vertices: Float32Array.from(vertices), indices: Uint32Array.from(indices) };
}

function projection(az, el, focus, span, width, height) {
  const aspect = width / height;
  const r = span / 2;
  const w = r * Math.max(1, aspect),
    h = r * Math.max(1, 1 / aspect);
  const axis = new Vector3(Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el));
  const camera = new Matrix4().lookAt(axis, origin, up);
  camera.setPosition(focus.clone().add(axis));
  const matrix = new Matrix4().makeOrthographic(-w, w, h, -h, 0.01, 3).multiply(camera.invert());
  return { matrix, axis };
}

export const light = projection(
  145 * radians,
  62 * radians,
  new Vector3(-0.092, 0, 0.1),
  0.45,
  1,
  1,
);
export const presets = {
  angle: [37, 49],
  top: [0, 89.99],
  side: [87, 12],
  front: [6, 22],
};
export function setupCamera() {
  const focus = new Vector3(-0.08, 0, 0.11);
  const camera = {
    az: 37,
    el: 49,
    zoom: 1,
    preset: "angle",
    fit(name = "angle") {
      this.preset = name;
      [this.az, this.el] = presets[name];
      this.zoom = 1;
    },
    project(width, height, q, step) {
      const point = new Vector3().fromArray(q, step * STRIDE + 22);
      // Frame the whole fall or an escaping pen, without moving the
      // camera on each ordinary rotation over the stationary palm.
      const offset = point.clone().sub(focus);
      const extra = Math.max(0, offset.length() - 0.091);
      const target = focus.clone().addScaledVector(offset.normalize(), extra * 0.5);
      return projection(
        this.az * radians,
        this.el * radians,
        target,
        (0.32 + extra * 1.18) / this.zoom,
        width,
        height,
      );
    },
  };
  return camera;
}

export function trail(frames, step, floor) {
  const strip = [];
  const end = Math.min(step, floor ?? step);
  const begin = Math.max(0, end - 104);
  let prev;
  for (let i = end; i >= begin; i -= 2) {
    const j = i * STRIDE + 22;
    const axis = penAxis(frames, j + 3);
    const point = axis.map((n, k) => frames[j + k] + 0.115 * n);
    if (prev && Math.hypot(...point.map((v, k) => v - prev[k])) > 0.028) break;
    strip.push(point);
    prev = point;
  }
  return strip;
}
