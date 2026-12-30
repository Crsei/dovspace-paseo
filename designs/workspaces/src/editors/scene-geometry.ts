import * as T from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Triple } from "./scene-models";

export interface Operation {
  id?: string;
  kind: string;
  strength?: number;
  mesh?: number;
  face?: number;
  vertex?: number;
  delta?: Triple;
}

export const deformations = ["Twist", "Bend", "Taper", "Inflate", "Wave", "Noise"];
export const meshOps = [
  "Extrude faces",
  "Subdivide",
  "Triangulate",
  "Mirror",
  "Combine",
  "Smooth normals",
];
export const displays = ["Shaded", "Clay", "Shaded + wire", "Wireframe"];
export const extraShapes = ["Icosphere", "Knot", "Group", "Cloner", "Point light", "Sun", "Camera"];
export const actorKinds = [
  "Cube",
  "Sphere",
  "Cylinder",
  "Cone",
  "Plane",
  "Point light",
  "Sun",
  "Camera",
  "Coast pine",
  "Harbour lamp",
  "Crate",
  "Lamp oil",
];

function faces(geometry: T.BufferGeometry, op: Operation) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const points = geo.getAttribute("position");
  if (op.kind === "Triangulate") return geo;
  const values: number[] = [];
  const tri = (a: T.Vector3, b: T.Vector3, c: T.Vector3) => {
    values.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  };
  for (let i = 0; i < points.count; i += 3) {
    const a = new T.Vector3().fromBufferAttribute(points, i);
    const b = new T.Vector3().fromBufferAttribute(points, i + 1);
    const c = new T.Vector3().fromBufferAttribute(points, i + 2);
    if (op.kind === "Subdivide") {
      const d = a.clone().lerp(b, 0.5),
        e = b.clone().lerp(c, 0.5),
        f = c.clone().lerp(a, 0.5);
      tri(a, d, f);
      tri(d, b, e);
      tri(f, e, c);
      tri(d, e, f);
    } else if (i === (op.face ?? 0) * 3) {
      const n = T.Triangle.getNormal(a, b, c, new T.Vector3()).multiplyScalar(op.strength ?? 0.25);
      const x = a.clone().add(n),
        y = b.clone().add(n),
        z = c.clone().add(n);
      tri(x, y, z);
      tri(a, b, y);
      tri(y, x, a);
      tri(b, c, z);
      tri(z, y, b);
      tri(c, a, x);
      tri(x, z, c);
    } else tri(a, b, c);
  }
  geo.dispose();
  const next = new T.BufferGeometry();
  next.setAttribute("position", new T.Float32BufferAttribute(values, 3));
  next.computeVertexNormals();
  return next;
}

export function editGeometry(source: T.BufferGeometry, ops: Operation[], index: number) {
  let geo = source;
  for (const op of ops) {
    if (op.mesh !== undefined && index !== op.mesh) continue;
    const previous = geo;
    const points = geo.getAttribute("position");
    if (["Subdivide", "Extrude faces", "Triangulate"].includes(op.kind)) {
      if (op.kind === "Subdivide" && points.count > 45000) continue;
      geo = faces(geo, op);
    } else if (op.kind === "Smooth normals") {
      const copy = geo.clone();
      copy.deleteAttribute("normal");
      copy.deleteAttribute("uv");
      geo = mergeVertices(copy);
      copy.dispose();
      geo.computeVertexNormals();
    } else {
      geo = geo.clone();
      const p = geo.getAttribute("position");
      const pivot =
        op.vertex === undefined
          ? undefined
          : new T.Vector3().fromBufferAttribute(points, op.vertex);
      const n = op.strength ?? 1;
      for (let i = 0; i < p.count; i++) {
        const q = new T.Vector3().fromBufferAttribute(points, i);
        const { x, y, z } = q;
        switch (op.kind) {
          case "Move vertex":
            if (pivot && q.distanceToSquared(pivot) < 1e-9 && op.delta)
              q.add(new T.Vector3(...op.delta));
            break;
          case "Mirror":
            q.x = -x;
            break;
          case "Twist":
            q.applyAxisAngle(new T.Vector3(0, 1, 0), y * n);
            break;
          case "Bend":
            q.x += Math.pow(y + 0.5, 2) * n * 0.45;
            break;
          case "Taper":
            q.x *= 1 + y * n;
            q.z *= 1 + y * n;
            break;
          case "Inflate":
            q.addScaledVector(q.clone().normalize(), 0.16 * n);
            break;
          case "Wave":
            q.y += Math.sin((x + z) * 7) * 0.13 * n;
            break;
          case "Noise":
            q.multiplyScalar(1 + 0.12 * n * Math.sin(x * 42.3 + y * 21.1 + z * 9.4));
            break;
        }
        p.setXYZ(i, q.x, q.y, q.z);
      }
      if (op.kind === "Mirror") {
        const indexData = geo.index?.array || Array.from({ length: p.count }, (_, i) => i);
        for (let i = 0; i < indexData.length; i += 3)
          [indexData[i + 1], indexData[i + 2]] = [indexData[i + 2], indexData[i + 1]];
        if (!geo.index) geo.setIndex(Array.from(indexData));
      }
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
    }
    if (previous !== source && previous !== geo) previous.dispose();
  }
  return geo;
}

// Bake a set of objects into unindexed positions in a common world space.
export function packObjects(objects: T.Object3D[], normalize = false) {
  const coords: number[] = [];
  const point = new T.Vector3();
  for (const o of objects) {
    o.updateWorldMatrix(true, true);
    o.traverseVisible((child) => {
      if (!(child instanceof T.Mesh)) return;
      const g = child.geometry as T.BufferGeometry;
      const p = g.attributes.position;
      const length = g.index?.count || p.count;
      if (length > 240000 || coords.length + length * 3 > 720000)
        throw Error("Choose a smaller mesh or selection.");
      for (let i = 0; i < length; i++) {
        point.fromBufferAttribute(p, g.index?.getX(i) ?? i).applyMatrix4(child.matrixWorld);
        coords.push(...point.toArray());
      }
    });
  }
  if (!coords.length) throw Error("No visible mesh found.");
  const attr = new T.Float32BufferAttribute(coords, 3);
  const bounds = new T.Box3().setFromBufferAttribute(attr);
  const center = bounds.getCenter(new T.Vector3());
  const scale = normalize ? 2.2 / Math.max(0.001, ...bounds.getSize(new T.Vector3()).toArray()) : 1;
  for (let i = 0; i < coords.length; i++)
    coords[i] = Math.round((coords[i] - center.getComponent(i % 3)) * scale * 1e5) / 1e5;
  return { coords, center: center.toArray() };
}
export async function importGeometry(file: File) {
  if (file.size > 16 * 1024 * 1024) throw Error("Choose an OBJ or embedded glTF file under 16 MB.");
  let root: T.Object3D;
  if (/\.obj$/i.test(file.name)) {
    const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js");
    root = new OBJLoader().parse(await file.text());
  } else {
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    const manager = new T.LoadingManager();
    manager.setURLModifier((url) => {
      if (!/^(data|blob):/.test(url)) throw Error("Use a self-contained glTF or GLB.");
      return url;
    });
    root = (await new GLTFLoader(manager).parseAsync(await file.arrayBuffer(), "")).scene;
  }
  try {
    return packObjects([root], true);
  } finally {
    root.traverse((child) => {
      if (child instanceof T.Mesh) {
        child.geometry.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of materials) {
          mat.map?.dispose();
          mat.dispose();
        }
      }
    });
  }
}
