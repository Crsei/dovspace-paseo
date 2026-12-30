// A z-buffered CPU display for browsers with WebGL disabled. It uses the
// same two meshes, MuJoCo worker and scoring as the WebGL path.
function raster(frame, x0, y0, x1, y1, x2, y2, a, b, c) {
  const { w, h, color, depth, p } = frame;
  const ux = x1 - x0,
    uy = y1 - y0,
    vx = x2 - x0,
    vy = y2 - y0;
  const det = ux * vy - uy * vx;
  if (det >= -0.0001) return;
  const minX = Math.max(0, Math.ceil(Math.min(x0, x1, x2)));
  const maxX = Math.min(w - 1, Math.floor(Math.max(x0, x1, x2)));
  const minY = Math.max(0, Math.ceil(Math.min(y0, y1, y2)));
  const maxY = Math.min(h - 1, Math.floor(Math.max(y0, y1, y2)));
  const dx = vy / det,
    dy = -uy / det;
  for (let y = minY; y <= maxY; y++) {
    let u = ((minX - x0) * vy - (y - y0) * vx) / det;
    let v = ((y - y0) * ux - (minX - x0) * uy) / det;
    for (let x = minX; x <= maxX; x++, u += dx, v += dy) {
      const t = 1 - u - v;
      if (u < -0.000001 || v < -0.000001 || t < -0.000001) continue;
      const j = y * w + x;
      const z = t * p[a + 2] + u * p[b + 2] + v * p[c + 2];
      if (depth[j] <= z) continue;
      depth[j] = z;
      let red = t * p[a + 3] + u * p[b + 3] + v * p[c + 3];
      let green = t * p[a + 4] + u * p[b + 4] + v * p[c + 4];
      let blue = t * p[a + 5] + u * p[b + 5] + v * p[c + 5];
      if (p[a + 6] !== 999) {
        const s = t * p[a + 6] + u * p[b + 6] + v * p[c + 6];
        const k = Math.abs(s);
        if (k > 94 || Math.abs(k - 88.5) < 1 || Math.abs(k - 85) < 0.48) {
          red = green = blue = s > 94 ? red * 0.15 + 7 : red * 0.9 + 18;
        }
      }
      color[j * 4] = red;
      color[j * 4 + 1] = green;
      color[j * 4 + 2] = blue;
      color[j * 4 + 3] = 255;
    }
  }
}

function project(frame, vertices, { bones, mm, mask, hull, view }) {
  const { w, h, p } = frame;
  const vp = view.matrix.elements;
  for (let i = 0, j = 0; i < vertices.length; i += 8, j += 7) {
    const bone = vertices[i + 6],
      o = bone * 16,
      kind = vertices[i + 7];
    const scale = bone === 24 ? mm / 16 : 1;
    const x = vertices[i],
      y = vertices[i + 1] * scale,
      z = vertices[i + 2] * scale;
    const wx = bones[o] * x + bones[o + 4] * y + bones[o + 8] * z + bones[o + 12];
    const wy = bones[o + 1] * x + bones[o + 5] * y + bones[o + 9] * z + bones[o + 13];
    const wz = bones[o + 2] * x + bones[o + 6] * y + bones[o + 10] * z + bones[o + 14];
    p[j] = (1 + vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12]) * w * 0.5;
    p[j + 1] = (1 - vp[1] * wx - vp[5] * wy - vp[9] * wz - vp[13]) * h * 0.5;
    p[j + 2] = vp[2] * wx + vp[6] * wy + vp[10] * wz + vp[14];
    const a = vertices[i + 3],
      b = vertices[i + 4],
      c = vertices[i + 5];
    const nx = bones[o] * a + bones[o + 4] * b + bones[o + 8] * c;
    const ny = bones[o + 1] * a + bones[o + 5] * b + bones[o + 9] * c;
    const nz = bones[o + 2] * a + bones[o + 6] * b + bones[o + 10] * c;
    const sun = Math.max(0, -nx * 0.28 + ny * 0.3 + nz * 0.9);
    const diffuse =
      0.56 + 0.22 * nz + 0.28 * sun + 0.18 * Math.max(0, nx * 0.8 - ny * 0.26 + nz * 0.4);
    const shine = 49 * Math.max(0, nz * 0.97 + ny * 0.23) ** 14;
    const glow = kind === 0 ? shine : shine * 0.56;
    const tint = hull && mask & (1 << bone);
    let pigment = kind === 0 ? [221, 227, 235] : [64, 71, 82];
    if (kind === 2 || tint) pigment = [266, 90, 24];
    p[j + 3] = pigment[0] * diffuse + glow;
    p[j + 4] = pigment[1] * diffuse + glow;
    p[j + 5] = pigment[2] * diffuse + glow;
    p[j + 6] = kind === 2 ? x * 1000 : 999;
  }
}

export function createSoftware(canvas, { vertices, indices }) {
  const ctx = canvas.getContext("2d", { alpha: true });
  const p = new Float32Array((vertices.length * 7) / 8);
  let buffer;
  return (data) => {
    const w = canvas.width,
      h = canvas.height;
    if (!buffer || w !== buffer.w || h !== buffer.h) {
      const image = ctx.createImageData(w, h);
      buffer = { w, h, p, image, color: image.data, depth: new Float32Array(w * h) };
    }
    buffer.depth.fill(Infinity);
    buffer.color.fill(0);
    project(buffer, vertices, data);
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 7,
        b = indices[i + 1] * 7,
        c = indices[i + 2] * 7;
      raster(buffer, p[a], p[a + 1], p[b], p[b + 1], p[c], p[c + 1], a, b, c);
    }
    ctx.putImageData(buffer.image, 0, 0);
  };
}
