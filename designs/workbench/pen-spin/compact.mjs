import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const env = new URL("../../../.plans/pen-spin/", import.meta.url);
const optimizer = createRequire(import.meta.url)(
  new URL("env/meshoptimizer/meshopt_simplifier.js", env).pathname,
);

function remap(source, map, n) {
  const result = new source.constructor(n * 3);
  for (let j = 0; j < map.length; j++)
    if (map[j] < n) result.set(source.subarray(j * 3, j * 3 + 3), map[j] * 3);
  return result;
}
function simplify(points, normals, indices, ratio) {
  const raw = Uint32Array.from(indices);
  const n = 3 * Math.max(110, Math.floor((ratio * indices.length) / 3));
  const [faces] = optimizer.simplifyWithAttributes(
    raw,
    Float32Array.from(points, (x) => x / 250000),
    3,
    Float32Array.from(normals, (x) => x / 127),
    3,
    [0.25, 0.25, 0.25],
    null,
    n,
    0.04,
  );
  const [remapping, kept] = optimizer.compactMesh(faces);
  return [remap(points, remapping, kept), remap(normals, remapping, kept), Uint16Array.from(faces)];
}

// Remove redundant visual vertices only. All 47 collision meshes are
// preserved for inspection, and neither scene binary is processed here.
export async function compact(ratio = 0.12) {
  await optimizer.ready;
  const { links, parts } = JSON.parse(readFileSync(new URL("baked/parts.json", env)));
  const raw = new Uint8Array(readFileSync(new URL("baked/hand.bin", env)));
  const output = Buffer.alloc(raw.byteLength * 2);
  let cursor = 0;
  const cache = new Map();
  const groups = [];
  for (const [body, offset, count, length, dark, hull] of parts) {
    if (!cache.has(offset)) {
      const pts = new Int16Array(raw.buffer, offset, count * 3);
      const idx = new Uint16Array(raw.buffer, offset + count * 6, length);
      const norm = new Int8Array(raw.buffer, offset + count * 6 + length * 2, count * 3);
      const [p, n, faces] =
        hull || length <= 480
          ? [pts, norm, idx]
          : simplify(pts, norm, idx, body === 1 ? ratio * 2 : ratio);
      cache.set(offset, [cursor, p.length / 3, faces.length]);
      for (const section of [p, faces, n]) {
        output.set(new Uint8Array(section.buffer, section.byteOffset, section.byteLength), cursor);
        cursor += section.byteLength;
      }
      cursor = Math.ceil(cursor / 4) * 4;
    }
    groups.push([body, ...cache.get(offset), dark, hull]);
  }
  return { layout: { links, parts: groups }, data: output.subarray(0, cursor) };
}
