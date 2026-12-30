import { materials } from "./r2-r6-scene.mjs";

// Software depth, selection and shadow buffers keep both HTML files usable
// in an isolated reader, including machines without WebGL. No external assets.
const { cos, sin, PI, min, max, floor, ceil } = Math;
const meshCache = new Map();
const saturate = (x) => max(0, min(1, x));
const rad = PI / 180;

function mesh([, , , , w, d, h, r, front], moving) {
  const key = [w, d, h, r, front, moving].join(",");
  if (meshCache.has(key)) return meshCache.get(key);
  const points = [],
    faces = [];
  const bevel = min(1.45, r * 0.48, h * 0.32);
  // Use fewer subdivisions only while dragging or replaying. The full mesh
  // is restored when interaction stops, including at the final sample.
  const steps = r < 0.6 ? 1 : min(moving ? 3 : 8, ceil(r / 3) + 1);
  const ring = 4 * (steps + 1);
  const point = (x, y, z) => (front ? [x, -z, y] : [x, y, z]);
  // Three bands on the rounded extrusion, with a narrow machined bevel.
  for (const band of [-2, -1, 1, 2]) {
    const cap = Math.abs(band) === 2;
    for (let i = 0; i < 4; i++)
      for (let j = 0; j <= steps; j++) {
        const a = ((i + j / steps) * PI) / 2;
        const u = cos(a),
          v = sin(a);
        const radius = r - (cap ? bevel : 0);
        const x = (i === 0 || i === 3 ? 1 : -1) * (w / 2 - r) + radius * u;
        const y = (i < 2 ? 1 : -1) * (d / 2 - r) + radius * v;
        const k = Math.sign(band);
        points.push([
          ...point(x, y, k * (h / 2 - (cap ? 0 : bevel))),
          ...point(cap ? 0 : u, cap ? 0 : v, cap ? k : 0),
        ]);
      }
  }
  for (let i = 0; i < ring; i++) {
    const j = (i + 1) % ring;
    for (let row = 0; row < 3 * ring; row += ring) {
      faces.push([row + i, row + j, row + j + ring], [row + i, row + j + ring, row + i + ring]);
    }
    if (i > 0 && j > 0) faces.push([0, j, i], [ring * 3, ring * 3 + i, ring * 3 + j]);
  }
  const result = { points, faces };
  meshCache.set(key, result);
  return result;
}

// Triangle attributes vary linearly in screen space. Reciprocal distance
// increases towards the camera. The light uses an orthogonal projection.
function raster(a, b, c, buffer, material, group) {
  const { width, height, depth, data, ids } = buffer;
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    ex = c[0] - a[0],
    ey = c[1] - a[1];
  const area = dx * ey - dy * ex;
  if (area >= -0.001) return;
  const l = max(0, ceil(min(a[0], b[0], c[0])));
  const r = min(width - 1, floor(max(a[0], b[0], c[0])));
  const top = max(0, ceil(min(a[1], b[1], c[1])));
  const bot = min(height - 1, floor(max(a[1], b[1], c[1])));
  const du = ey / area,
    dv = -dy / area;
  for (let y = top; y <= bot; y++) {
    let u = ((l - a[0]) * ey - (y - a[1]) * ex) / area;
    let v = ((y - a[1]) * dx - (l - a[0]) * dy) / area;
    for (let x = l, p = y * width + l; x <= r; x++, p++, u += du, v += dv) {
      const t = 1 - u - v;
      if (u < -0.000001 || v < -0.000001 || t < -0.000001) continue;
      const z = t * a[2] + u * b[2] + v * c[2];
      if (z <= depth[p]) continue;
      depth[p] = z;
      if (!data) continue;
      ids[p] = group;
      const light = t * a[3] + u * b[3] + v * c[3];
      const gloss = t * a[4] + u * b[4] + v * c[4];
      const i = p * 4;
      data[i] = material[0] * light + gloss;
      data[i + 1] = material[1] * light + gloss;
      data[i + 2] = material[2] * light + gloss * 1.05;
    }
  }
}

export function render(scene, view, width, height, dark = false, selected, moving = false) {
  const {
    groups,
    target: [ox, oy, oz],
    span,
    grid,
    floor: ground,
  } = scene;
  const { yaw, pitch, zoom, panX, panY } = view;
  const s = sin(yaw * rad),
    c = cos(yaw * rad),
    p = sin(pitch * rad),
    q = cos(pitch * rad);
  const scale = min(width / (span * 1.12), height / span) * zoom;
  const distance = span * (view.mode === "free" || view.mode === "iso" ? 2.2 : 100);
  const cx = width * (0.5 + panX),
    cy = height * (0.5 + panY);
  const focal = scale * distance;
  function project(x, y, z) {
    x -= ox;
    y -= oy;
    z -= oz;
    const back = y * c - x * s;
    const depth = 1 / (distance + back * q - z * p);
    return [cx + (x * c + y * s) * focal * depth, cy - (p * back + q * z) * focal * depth, depth];
  }
  const size = width * height;
  const data = new Uint8ClampedArray(size * 4);
  const ids = new Uint8Array(size);
  const depth = new Float32Array(size);
  const camera = { width, height, data, ids, depth };
  const n = moving ? 320 : 576;
  const shadow = new Float32Array(n * n);
  shadow.fill(-Infinity);
  const light = { width: n, height: n, depth: shadow };
  const unit = n / (span * 1.9);
  const sx = (x, z) => n * 0.5 + unit * (x - ox + 0.42 * (z - oz));
  const sy = (y, z) => n * 0.5 - unit * (y - oy + 0.32 * (z - oz));
  let focus = 0;
  for (const [index, { id, world, hidden, pieces }] of groups.entries()) {
    if (hidden) continue;
    const { x: bx, y: by, z: bz, angle, scale: factor } = world;
    const u = cos(angle),
      v = sin(angle);
    const group = index + 1;
    if (id === selected) focus = group;
    for (const piece of pieces) {
      const [material, tx, ty, tz] = piece;
      const { points, faces } = mesh(piece, moving);
      const image = [],
        cast = [];
      for (const [lx, ly, lz, i, j, k] of points) {
        const wx = bx + ((lx + tx) * u - (ly + ty) * v) * factor;
        const wy = by + ((lx + tx) * v + (ly + ty) * u) * factor;
        const wz = bz + (lz + tz) * factor;
        cast.push([sx(wx, wz), sy(wy, wz), wz]);
        const nx = i * u - j * v,
          ny = i * v + j * u;
        const side = nx * c + ny * s,
          up = (ny * c - nx * s) * p + q * k;
        const facing = (nx * s - ny * c) * q + p * k;
        const lit = 0.49 + 0.21 * k + 0.18 * facing + 0.26 * max(0, k - 0.52 * nx - 0.44 * ny);
        const reflection = 2 * facing * up;
        const shine =
          12 * (1 - saturate(facing)) ** 2 +
          61 * max(0, 1 - 1.6 * Math.abs(reflection - 0.63)) ** 4 +
          36 * max(0, 1 - 2 * Math.abs(side + 0.56)) ** 6;
        const vertex = project(wx, wy, wz);
        vertex.push(lit, shine);
        image.push(vertex);
      }
      for (const [a, b, end] of faces) {
        raster(cast[a], cast[b], cast[end], light);
        raster(image[a], image[b], image[end], camera, materials[material], group);
      }
    }
  }
  finish();
  // Composite the table grid and shadows after visibility is resolved. The
  // same camera inversion works for the floor and each rendered fragment.
  function finish() {
    const eyeX = ox + distance * s * q,
      eyeY = oy - distance * c * q,
      eyeZ = oz + distance * p;
    for (let y = 0; y < height; y++) {
      const v = (cy - y) / focal;
      const plane = p - v * q > 0 ? (eyeZ - ground) / (p - v * q) : Infinity;
      const fade = saturate(1.3 - (plane - distance) / (span * 1.4));
      const gap = plane / focal;
      const sky = dark ? 39 : 237;
      for (let x = 0, i = width * y; x < width; x++, i++) {
        const at = i * 4;
        data[at + 3] = 255;
        const t = ids[i] ? 1 / depth[i] : plane;
        const u = (x - cx) / focal;
        const wx = eyeX + t * (-s * q + u * c - v * s * p);
        const wy = eyeY + t * (c * q + u * s + v * c * p);
        const wz = ids[i] ? eyeZ + t * (-p + v * q) : ground;
        if (!ids[i]) {
          const gx = Math.abs(wx - grid * Math.round(wx / grid));
          const gy = Math.abs(wy - grid * Math.round(wy / grid));
          const stripe = fade ? saturate(1 - (min(gx, gy) * 0.95) / gap) : 0;
          const shade = sky + fade * (dark ? 12 + stripe * 17 : -12 - stripe * 21);
          data[at] = shade;
          data[at + 1] = shade + 2;
          data[at + 2] = shade + 5;
        }
        const a = floor(sx(wx, wz)),
          b = floor(sy(wy, wz));
        if (a > 1 && b > 1 && a < n - 2 && b < n - 2) {
          const j = b * n + a;
          const hz = wz + (ids[i] ? 6.2 : 1.5) / unit;
          const dim =
            1 -
            0.066 *
              ((shadow[j - 1] > hz) +
                (shadow[j + 1] > hz) +
                (shadow[j - n] > hz) +
                (shadow[j + n] > hz));
          data[at] *= dim;
          data[at + 1] *= dim;
          data[at + 2] *= dim;
        }
        if (focus && ids[i] === focus && outline(i)) {
          data[at] = 252;
          data[at + 1] = 148;
          data[at + 2] = 36;
        }
      }
    }
  }
  function outline(i) {
    const stride = width > 580 ? 2 : 1;
    const row = stride * width;
    return (
      ids[i - stride] !== focus ||
      ids[i + stride] !== focus ||
      ids[i - row] !== focus ||
      ids[i + row] !== focus
    );
  }
  return { data, width, height, ids, project };
}
