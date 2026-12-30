import { project } from "./director.mjs";

// A small depth-buffered software renderer for readers without a WebGL
// context. It reuses the WebGL mesh, projection, animation and picking IDs.
const stride = 13;
function screen(model, scene, points, lighting, width, height) {
  const { view, move, focus, time } = scene;
  const [ca, sa, ce, se] = project(view).rotation;
  const c = Math.cos(6 * time),
    s = Math.sin(6 * time);
  const data = model.vertices,
    scale = view.zoom * 3.005;
  for (let i = 0, j = 0; i < data.length; i += stride, j += 4) {
    const id = data[i + 12],
      motion = 4 * id;
    if (move[motion + 3]) {
      points[j + 3] = 0;
      continue;
    }
    let x = data[i],
      y = data[i + 1];
    if (id === 22) {
      const a = x - 34,
        b = y + 28;
      x = 34 + a * c - b * s;
      y = -28 + a * s + b * c;
    }
    x += move[motion] - view.x;
    y += move[motion + 1] - view.y;
    const z = data[i + 2] + move[motion + 2] - view.z;
    const dx = ca * x - sa * y,
      dy = sa * x + ca * y;
    const depth = dy * ce + z * se;
    const factor = 1 / (1 - depth / 370);
    points[j] = ((view.px + dx * scale * factor) * width) / 672;
    points[j + 1] = ((view.py + (dy * se - z * ce) * scale * factor) * height) / 382;
    points[j + 2] = depth * factor;
    points[j + 3] = factor;
    const light = Math.max(0, -0.33 * data[i + 3] - 0.21 * data[i + 4] + 0.914 * data[i + 5]);
    lighting[j / 4] =
      0.69 +
      0.105 * data[i + 5] +
      0.21 * light +
      0.065 * data[i + 9] +
      Number(id === focus && focus > 0) * 0.17;
  }
}
function triangle(frame, a, b, c) {
  const { points, width, height, world, tex, lighting } = frame;
  const i = a * 4,
    j = b * 4,
    k = c * 4;
  if (points[i + 3] === 0) return;
  const u = points[i],
    v = points[i + 1],
    ex = points[j] - u,
    ey = points[j + 1] - v,
    fx = points[k] - u,
    fy = points[k + 1] - v;
  const det = ex * fy - ey * fx;
  if (Math.abs(det) < 0.12) return;
  const x0 = Math.max(0, Math.floor(Math.min(u, points[j], points[k])));
  const y0 = Math.max(0, Math.floor(Math.min(v, points[j + 1], points[k + 1])));
  const x1 = Math.min(width, Math.ceil(Math.max(u, points[j], points[k])));
  const y1 = Math.min(height, Math.ceil(Math.max(v, points[j + 1], points[k + 1])));
  if (x0 >= x1 || y0 >= y1) return;
  const ra = a * stride,
    rb = b * stride,
    rc = c * stride;
  const textured = world[ra + 10] >= 0;
  const shade = lighting[a];
  const red = world[ra + 6] * 255 * shade,
    green = world[ra + 7] * 255 * shade,
    blue = world[ra + 8] * 255 * shade;
  const group = world[ra + 12];
  const id = frame.parent[group];
  const dx = fy / det,
    dy = -fx / det,
    rx = -ey / det,
    ry = ex / det;
  for (let y = y0; y < y1; y++) {
    let p = (x0 + 0.5 - u) * dx + (y + 0.5 - v) * dy,
      q = (x0 + 0.5 - u) * rx + (y + 0.5 - v) * ry;
    for (let x = x0; x < x1; x++, p += dx, q += rx) {
      if (p < 0 || q < 0 || p + q > 1) continue;
      const w = 1 - p - q;
      const depth = w * points[i + 2] + p * points[j + 2] + q * points[k + 2],
        idx = y * width + x;
      if (depth <= frame.depth[idx]) continue;
      const pixel = idx * 4;
      if (textured) {
        const aa = w * points[i + 3],
          bb = p * points[j + 3],
          cc = q * points[k + 3],
          uv = 2048 / (aa + bb + cc);
        const sx = Math.floor(
          (aa * world[ra + 10] + bb * world[rb + 10] + cc * world[rc + 10]) * uv,
        );
        const sy = Math.floor(
          (aa * world[ra + 11] + bb * world[rb + 11] + cc * world[rc + 11]) * uv,
        );
        const pos = (sy * 2048 + sx) * 4;
        frame.pixels[pixel] = tex[pos] * shade;
        frame.pixels[pixel + 1] = tex[pos + 1] * shade;
        frame.pixels[pixel + 2] = tex[pos + 2] * shade;
      } else {
        frame.pixels[pixel] = red;
        frame.pixels[pixel + 1] = green;
        frame.pixels[pixel + 2] = blue;
      }
      frame.pixels[pixel + 3] = 255;
      frame.depth[idx] = depth;
      frame.ids[idx] = id;
    }
  }
}
export function software(canvas, model) {
  const context = canvas.getContext("2d");
  const count = model.vertices.length / stride;
  const { texture, indices } = model;
  const frame = {
    points: new Float32Array(count * 4),
    lighting: new Float32Array(count),
    world: model.vertices,
    tex: texture.getContext("2d").getImageData(0, 0, texture.width, texture.height).data,
    parent: [...Array.from({ length: 21 }, (_, i) => i), 2, 2, 20],
  };
  function draw(scene) {
    const { width, height } = canvas;
    if (width !== frame.width || height !== frame.height) {
      frame.width = width;
      frame.height = height;
      frame.image = context.createImageData(width, height);
      frame.pixels = frame.image.data;
      frame.ids = new Uint8Array(width * height);
      frame.depth = new Float32Array(width * height);
    }
    frame.pixels.fill(0);
    frame.ids.fill(0);
    frame.depth.fill(-Infinity);
    screen(model, scene, frame.points, frame.lighting, width, height);
    for (let i = 0; i < indices.length; i += 3)
      triangle(frame, indices[i], indices[i + 1], indices[i + 2]);
    context.putImageData(frame.image, 0, 0);
  }
  function pick(_scene, x, y) {
    return (
      frame.ids[
        Math.floor((y * frame.height) / 382) * frame.width + Math.floor((x * frame.width) / 672)
      ] ?? 0
    );
  }
  return { draw, pick, kind: "Canvas 2D" };
}
