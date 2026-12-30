import { BufferGeometry, Mesh, MeshStandardMaterial } from "three";
import { strToU8, zipSync, zlibSync } from "fflate";
import { download } from "../ui";
import { generateTerrain } from "./scene-landscape";
import type { SceneDoc, Viewer } from "./scene-view";

export const terrainFormats = [
  "Heightmap PNG",
  "Heightmap RAW",
  "Heights in metres",
  "OpenEXR",
  "Colour map",
  "Normal map",
  "Splat map",
  "OBJ mesh",
  "glTF binary",
  "Everything",
];
const ascii = (s: string) => strToU8(s);
function concat(...chunks: Uint8Array[]) {
  const data = new Uint8Array(chunks.reduce((sum, bytes) => sum + bytes.length, 0));
  let offset = 0;
  for (const bytes of chunks) {
    data.set(bytes, offset);
    offset += bytes.byteLength;
  }
  return data;
}
function u32(n: number, littleEndian = false) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, n, littleEndian);
  return bytes;
}
function pngChunk(id: string, payload: Uint8Array) {
  const buffer = concat(ascii(id), payload);
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return concat(u32(payload.length), buffer, u32(crc ^ 0xffffffff));
}
function png(n: number, mode: number, source: Uint8Array) {
  const stride = source.length / n;
  const scan = new Uint8Array(n * (stride + 1));
  for (let i = 0; i < n; i++)
    scan.set(source.subarray(i * stride, (i + 1) * stride), i * (stride + 1) + 1);
  return concat(
    Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10),
    pngChunk("IHDR", concat(u32(n), u32(n), Uint8Array.of(mode ? 8 : 16, mode, 0, 0, 0))),
    pngChunk("IDAT", zlibSync(scan)),
    pngChunk("IEND", new Uint8Array()),
  );
}
// Single-channel, uncompressed OpenEXR in increasing scanline order.
function exr(n: number, heights: Uint8Array) {
  const int = (value: number) => u32(value, true);
  const attribute = (id: string, type: string, value: Uint8Array) =>
    concat(ascii(id + "\0" + type + "\0"), int(value.length), value);
  const bounds = concat(int(0), int(0), int(n - 1), int(n - 1));
  const header = concat(
    int(20000630),
    int(2),
    attribute(
      "channels",
      "chlist",
      concat(ascii("Y\0"), int(2), int(0), int(1), int(1), Uint8Array.of(0)),
    ),
    attribute("compression", "compression", Uint8Array.of(0)),
    attribute("dataWindow", "box2i", bounds),
    attribute("displayWindow", "box2i", bounds),
    attribute("lineOrder", "lineOrder", Uint8Array.of(0)),
    attribute("pixelAspectRatio", "float", int(0x3f800000)),
    attribute("screenWindowCenter", "v2f", new Uint8Array(8)),
    attribute("screenWindowWidth", "float", int(0x3f800000)),
    Uint8Array.of(0),
  );
  const file = new Uint8Array(header.length + n * 8 + n * (n * 4 + 8));
  file.set(header);
  for (let row = 0; row < n; row++) {
    const offset = header.length + n * 8 + row * (4 * n + 8);
    file.set(int(offset), header.length + row * 8);
    file.set(int(row), offset);
    file.set(int(4 * n), offset + 4);
    file.set(heights.subarray(row * 4 * n, (row + 1) * 4 * n), offset + 8);
  }
  return file;
}
export async function terrainFile(s: SceneDoc, n: number, format: string) {
  const end = s.chain.findIndex((node) => node.id === s.output);
  const { geo, heights, high, low } = generateTerrain({
    ...s,
    resolution: n - 1,
    mode: "Material",
    chain: end >= 0 ? s.chain.slice(0, end + 1) : s.chain,
  });
  const data: Record<string, Uint8Array> = {};
  const all = format === "Everything";
  const { normal, color } = geo.attributes;
  const maxHeight = Math.max(0.0001, high - low);
  for (const [mode, label] of terrainFormats.entries()) {
    if (!all && format !== label) continue;
    if (mode <= 6) {
      const stride = [2, 2, 4, 4, 3, 3, 4][mode];
      const bytes = new Uint8Array(n * n * stride);
      const view = new DataView(bytes.buffer);
      for (let i = 0; i < n * n; i++) {
        const v = (heights[i] - low) / maxHeight;
        const offset = i * stride;
        if (mode < 2) view.setUint16(offset, Math.round(65535 * v), mode === 1);
        if (mode === 2 || mode === 3)
          view.setFloat32(offset, Math.min(2400, (heights[i] * 12000) / 34), true);
        if (mode === 4)
          for (let k = 0; k < 3; k++)
            bytes[offset + k] = Math.round(
              255 * Math.min(1, Math.max(0, color.getComponent(i, k)) ** (1 / 2.2)),
            );
        if (mode === 5)
          bytes.set(
            [normal.getX(i), -normal.getZ(i), normal.getY(i)].map((x) =>
              Math.round((x + 1) * 127.5),
            ),
            offset,
          );
        if (mode === 6) {
          const snow = Math.min(1, Math.max(0, (v - 0.63) * 5)),
            shore = Math.min(1, Math.max(0, (0.19 - v) * 6)),
            rock = (1 - normal.getY(i)) * (1 - snow - shore);
          bytes.set(
            [1 - rock - snow - shore, rock, snow, shore].map((x) => Math.round(255 * x)),
            offset,
          );
        }
      }
      data[
        [
          "height.png",
          "height.r16",
          "height.r32",
          "height.exr",
          "colour.png",
          "normal.png",
          "splat.png",
        ][mode]
      ] =
        mode === 3
          ? exr(n, bytes)
          : mode === 0 || mode >= 4
            ? png(n, mode === 0 ? 0 : mode === 6 ? 6 : 2, bytes)
            : bytes;
    }
  }
  if (all || format === "OBJ mesh" || format === "glTF binary") {
    geo.scale(12000 / 34, 12000 / 34, 12000 / 34);
    const mesh = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true }));
    if (all || format === "OBJ mesh") {
      const { OBJExporter } = await import("three/examples/jsm/exporters/OBJExporter.js");
      data["terrain.obj"] = ascii(new OBJExporter().parse(mesh));
    }
    if (all || format === "glTF binary") {
      const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
      data["terrain.glb"] = new Uint8Array(
        (await new GLTFExporter().parseAsync(mesh, { binary: true })) as ArrayBuffer,
      );
    }
    mesh.material.dispose();
  }
  geo.dispose();
  if (all) data["project.json"] = ascii(JSON.stringify(s));
  const [name, content] = Object.entries(data)[0];
  download(
    s.name + (all ? ".zip" : "-" + name),
    new Blob([(all ? zipSync(data, { level: 2 }) : content).slice().buffer]),
  );
}

export async function playFile(v: Viewer) {
  const [{ default: engine }, { default: license }, { default: player }] = await Promise.all([
    import("../../node_modules/three/build/three.cjs?raw"),
    import("../../node_modules/three/LICENSE?raw"),
    import("./scene-player.js?raw"),
  ]);
  const root = v.model.root.clone();
  root.traverse((node) => {
    // Preserve sculpted vertices and custom geometry types in the portable scene.
    if (node instanceof Mesh) node.geometry = new BufferGeometry().copy(node.geometry);

    for (const child of node.children.filter((item) => !item.visible)) node.remove(child);
  });
  const { name, background, zenith, note, win, gravity, fall, goal, collectedText } = v.state;
  const payload = JSON.stringify({
    root: root.toJSON(),
    name,
    background,
    zenith,
    note,
    win,
    gravity,
    fall,
    goal,
    collectedText,
  }).replaceAll("<", "\\u003c");
  const html =
    '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#15212d;color:white;font:16px system-ui}canvas{display:block}div{position:absolute;top:18px;left:18px;max-width:min(85%,480px);padding:14px;background:#10131bc2;border-radius:10px}p{margin:8px 0}</style><div><b></b><p></p>WASD · Arrows · Space to jump · R to restart</div><script>const exports={};(function(){/*' +
    license +
    "*/\n" +
    engine.replaceAll("</script", "<\\/script") +
    "\n})();const island=" +
    payload +
    ";\n" +
    player +
    "</script>";
  download(name + ".html", html, "text/html");
}
