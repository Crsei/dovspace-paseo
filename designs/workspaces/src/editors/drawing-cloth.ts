import * as T from "three";

export const fabrics = [
  ["Heavyweight fleece", 400, 11.4],
  ["Loopback terry", 340, 12.8],
  ["Heather fleece", 360, 10.2],
  ["Garment-dyed fleece", 380, 13.6],
  ["Waffle knit", 280, 9.6],
] as const;
export const sizes = ["XS", "S", "M", "L", "XL", "XXL"];
export const colours: Record<string, string> = {
  Graphite: "#34353a",
  Bone: "#ede8db",
  "Stone grey": "#908e89",
  Forest: "#304a3b",
  Oxblood: "#5a1725",
  "Ink blue": "#202c46",
  Oat: "#eadfc9",
  Marine: "#293958",
  Sage: "#778d72",
  Clay: "#bd6446",
  Lilac: "#b9acd0",
  Onyx: "#19191a",
  Snow: "#f8f8f6",
};
export const blocks = ["Pullover hoodie", "Oversized hoodie", "Cropped hoodie", "Crew sweatshirt"];
export const initial = {
  name: "Studio hoodie",
  block: 0,
  size: 2,
  fabric: 0,
  color: colours.Graphite,
  cord: "#f2e9da",
  print: "#f9f4e7",
  badge: true,
  pocket: true,
  drawcord: true,
  fit: 1,
  length: 70,
  chest: 58,
  sleeve: 62,
  seam: 1,
  hem: 49,
  shoulder: 56,
  bicep: 24,
  cuff: 10.5,
  cuffH: 7,
  hemH: 7,
  neck: 21,
  drop: 9.5,
  hoodH: 36,
  hoodW: 26,
  pocketW: 38,
  pocketH: 20,
  sleeves: colours.Graphite,
  hood: colours.Graphite,
  pouch: colours.Graphite,
  rib: "#303136",
  stitching: "#46474d",
  printWidth: 13,
  placement: "Centre chest",
};
export type Design = typeof initial;
export function dimensions(s: Design) {
  const width = s.chest + (s.size - 2) * 2.5 + (s.fit - 1) * 4;
  const height = s.length + (s.size - 2) * 1.5;
  const length = s.sleeve + s.size - 2;
  const metres =
    (height * 2 * (width + s.seam * 2) +
      length * 51 +
      (s.block === 3 ? 0 : 1750) +
      (s.pocket ? 420 : 0)) /
    8425;
  const cost = metres * fabrics[s.fabric][2] + 13.65 + (s.badge ? 1.3 : 0) + (s.drawcord ? 0.8 : 0);
  return { width, height, length, metres, cost };
}
function shell(u: number, v: number) {
  const a = (u - 0.5) * Math.PI * 2;
  const t = Math.sin(v * Math.PI * 0.5);
  const x = 0.56 * Math.sin(a) * (1 - 0.12 * v) + 0.018 * Math.sin(5 * a + v * 4);
  const y = 0.998 + 0.475 * Math.cos(a) * (0.84 + 0.16 * v) + 0.018 * Math.sin(4 * a - v);
  const z = 0.35 - 0.85 * t - 0.04 * Math.cos(a);
  return [x * (1 - t * t * 0.82), y - 0.21 * t * t - 0.26 * Math.cos(a) * t * t, z];
}
function garment(s: Design) {
  const root = new T.Group();
  const { width, height, length } = dimensions(s);
  const w = width / 58,
    h = height / 70,
    arm = length / 62;
  const ink = new T.Color(s.color);
  const base = new T.MeshStandardMaterial({
    color: ink,
    roughness: s.fabric === 3 ? 0.68 : 0.94,
    side: T.DoubleSide,
  });
  const trim = base.clone();
  trim.color.set(s.rib);
  const sleeves = base.clone();
  sleeves.color.set(s.sleeves);
  const hoodFabric = base.clone();
  hoodFabric.color.set(s.hood);
  const pouchFabric = base.clone();
  pouchFabric.color.set(s.pouch);
  const lining = hoodFabric.clone();
  lining.color.multiplyScalar(0.49);
  const cord = new T.MeshStandardMaterial({ color: s.cord, roughness: 0.85 });
  const logo = new T.MeshStandardMaterial({ color: s.print, roughness: 0.78 });
  const line = base.clone();
  line.color.set(s.stitching);
  const tau = Math.PI * 2;
  function add(geometry: T.BufferGeometry, material = base) {
    const mesh = new T.Mesh(geometry, material);
    root.add(mesh);
    return mesh;
  }
  function surface(
    rows: number,
    cols: number,
    point: (u: number, v: number) => number[],
    material = base,
  ) {
    const points: number[] = [],
      indices: number[] = [];
    for (let y = 0; y <= rows; y++)
      for (let x = 0; x <= cols; x++) {
        points.push(...point(x / cols, y / rows));
        const i = y * (cols + 1) + x;
        if (x < cols && y < rows)
          indices.push(i, i + 1, i + cols + 1, i + cols + 1, i + 1, i + cols + 2);
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    add(g, material);
  }
  function seam(pts: number[][], mat = trim, r = 0.005) {
    const curve = new T.CatmullRomCurve3(pts.map(([x, y, z]) => new T.Vector3(x, y, z)));
    add(new T.TubeGeometry(curve, 36, r, 7), mat);
  }
  const bottom = 0.64 - 1.97 * h;
  function torso(u: number, t: number, rib = false) {
    const a = tau * u;
    const shoulders = Math.min(1, Math.max(0, (t - 0.83) / 0.17));
    const bulk = Math.sin(Math.PI * t);
    const radius =
      (0.66 + 0.07 * bulk + 0.112 * Math.exp(-((t - 0.79) ** 2) * 48)) *
      (1 - 0.47 * shoulders ** 3);
    const fold =
      0.011 * Math.sin(9 * a + 6 * t) +
      0.006 * Math.cos(17 * a - 7 * t) +
      0.026 * Math.cos(30 * t + Math.sin(a * 3) * 2) * Math.sin(a) ** 4;
    const contour =
      fold * Math.sin(t * Math.PI) +
      0.011 * Math.sin(11 * a + t * 2) * Math.exp(-t * 7) +
      (rib ? 0.0025 * Math.sin(102 * a) : 0);
    return [
      (radius + contour) * Math.sin(a) * w * (1 + (s.hem / 49 - 1) * (1 - t) ** 3),
      bottom + t * 1.97 * h + 0.013 * Math.cos(a * 2 + t * 3),
      (0.31 + 0.08 * bulk + contour) * Math.cos(a),
    ];
  }
  surface(72, 120, (u, v) => torso(u, v));
  surface(
    5,
    420,
    (u, t) => {
      const [x, y, z] = torso(u, 0, true);
      return [x * 0.99, y - (0.175 * t * s.hemH) / 7, z * 0.99];
    },
    trim,
  );
  for (const side of [-1, 1]) {
    function sleeve(u: number, v: number, rib = false) {
      const a = u * tau;
      const ripple = rib
        ? 0.003 * Math.cos(48 * a)
        : 0.019 * Math.sin(26 * v + 2 * Math.sin(a * 2) + side) * v +
          0.003 * Math.sin(9 * a + 4 * v) +
          0.012 * Math.sin(21 * v + 3 * Math.sin(a * 3)) * Math.sin(v * Math.PI);
      const radius =
        ((0.236 * s.bicep) / 24) * (1 - v) +
        (0.136 * v * s.cuff) / 10.5 +
        0.042 * Math.sin(v * Math.PI) +
        ripple;
      const x =
        side *
        ((0.658 * w * s.shoulder) / 56 + 0.278 * Math.pow(v, 0.67) + Math.sin(v * 4) * 0.044);
      return [
        x + radius * Math.sin(a),
        0.45 - 1.61 * v * arm + Math.sin(a) * 0.08 * side * (1 - v),
        radius * Math.cos(a) + 0.05 * v,
      ];
    }
    surface(66, 84, (u, v) => sleeve(u, v), sleeves);
    surface(
      6,
      196,
      (u, v) => {
        const [x, y, z] = sleeve(u, 1, true);
        return [x, y - (v * 0.203 * s.cuffH) / 7, z];
      },
      trim,
    );
    const top = sleeve(0, 0);
    const cap = add(new T.SphereGeometry(0.232, 54, 28), sleeves);
    cap.position.set(top[0] * 0.9, 0.427, 0.005);
    cap.scale.set(1.34, 1.03, 1.11);
    seam(
      [
        [side * 0.39 * w, 0.625, 0.145],
        [side * 0.65 * w, 0.569, 0.183],
        [side * 0.77 * w, 0.396, 0.23],
        [side * 0.59 * w, 0.133, 0.23],
      ],
      line,
    );
    seam(
      [
        [side * 0.55 * w, 0.23, 0.23],
        [side * 0.49 * w, 0.09, 0.25],
        [side * 0.52 * w, -0.073, 0.26],
      ],
      trim,
      0.004,
    );
  }
  if (s.block !== 3) {
    function hood(u: number, t: number) {
      const a = u * tau;
      const f = Math.sin(t * Math.PI * 0.74);
      const radius = 0.385 + 0.171 * f;
      const y =
        0.604 + t * 0.33 - Math.cos(a) * 0.115 * (1 - t) + f * 0.062 + t ** 2 * Math.cos(a) * 0.419;
      const x = radius * Math.sin(a) * (1 - 0.38 * t * t) + 0.035 * f;
      const z = -0.04 + 0.513 * Math.sin(a - Math.PI / 2) * (1 - t) + 0.37 * t * t - 0.2 * f;
      return [x, y, z];
    }
    // The hood is a hollow shell with an inset lining and stitched opening.
    surface(
      48,
      88,
      (u, v) => {
        const [x, y, z] = shell(u, v);
        return [(x * s.hoodW) / 26, 0.58 + ((y - 0.58) * s.hoodH) / 36, z];
      },
      hoodFabric,
    );
    surface(
      12,
      88,
      (u, v) => {
        const [x, y, z] = shell(u, 0);
        return [
          ((x * s.hoodW) / 26) * (1 - v * 0.062),
          0.58 + ((y - 0.58) * s.hoodH) / 36 + (1 - y) * v * 0.06,
          z - v * 0.032,
        ];
      },
      trim,
    );
    surface(
      48,
      88,
      (u, v) => {
        const [x, y, z] = shell(u, v);
        return [
          (x * 0.94 * s.hoodW) / 26,
          0.58 + ((y - 0.58) * s.hoodH) / 36 + (1 - y) * 0.06,
          z - 0.03,
        ];
      },
      lining,
    );
    surface(
      12,
      72,
      (u, v) => {
        const [x, y, z] = shell(u, 1);
        return [x * (1 - v), y + (0.78 - y) * v, z];
      },
      trim,
    );
    surface(
      16,
      72,
      (u, v) => {
        const [x, y, z] = hood(u, 0);
        const top = shell(u, 1);
        return [x * (1 - v) + top[0] * v, y * (1 - v) + top[1] * v, z * (1 - v) + top[2] * v];
      },
      trim,
    );
    if (s.drawcord)
      for (const side of [-1, 1]) {
        seam(
          [
            [side * 0.14, 0.567, 0.35],
            [side * 0.19, 0.526, 0.394],
            [side * 0.21, 0.397, 0.405],
            [side * 0.228, 0.145 + side * 0.043, 0.422],
          ],
          cord,
          0.015,
        );
        seam(
          [
            [side * 0.228, 0.145 + side * 0.043, 0.422],
            [side * 0.228, 0.064 + side * 0.043, 0.422],
          ],
          trim,
          0.014,
        );
      }
  } else {
    const neck = add(new T.TorusGeometry(0.301, 0.043, 16, 68), trim);
    neck.rotation.x = Math.PI / 2;
    neck.position.y = 0.644;
    const inside = add(new T.CircleGeometry(0.29, 48), trim);
    inside.rotation.x = -Math.PI / 2;
    inside.position.y = 0.623;
  }
  if (s.pocket) {
    function pouch(u: number, t: number) {
      const half = 0.494 - 0.113 * Math.max(0, t - 0.47) * 1.89;
      const x = ((2 * u - 1) * half * w * s.pocketW) / 38;
      const y = bottom + 0.037 + (0.728 * t * s.pocketH) / 20;
      const z = 0.358 + 0.06 * t - 0.076 * (2 * u - 1) ** 2 + 0.01 * Math.sin(9 * t + u * 2);
      return [x, y, z];
    }
    surface(25, 45, pouch, pouchFabric);
    for (const u of [0, 1])
      seam([pouch(u, 0), pouch(u, 0.46), pouch(u, 0.56), pouch(u, 1)], line, 0.009);
    seam([pouch(0, 1), pouch(0.5, 1), pouch(1, 1)], line, 0.009);
  }
  if (s.badge) {
    const y = -0.03 - (h - 1) * 0.55;
    const offset = s.placement === "Left chest" ? 0.28 : s.placement === "Right chest" ? -0.28 : 0;
    const previous = root.children.length;
    for (const radius of [0.191, 0.11]) {
      const path = Array.from({ length: 7 }, (_, i) => [
        Math.sin((i * Math.PI) / 3) * radius,
        y + Math.cos((i * Math.PI) / 3) * radius,
        0.414,
      ]);
      for (let i = 0; i < 6; i++) seam([path[i], path[i + 1]], logo, 0.019);
    }
    for (const t of [0, 2, 4])
      seam(
        [
          [0, y, 0.415],
          [Math.sin((t * Math.PI) / 3) * 0.11, y + Math.cos((t * Math.PI) / 3) * 0.11, 0.415],
        ],
        logo,
        0.016,
      );
    for (const n of root.children.slice(previous)) {
      n.scale.set(s.printWidth / 13, s.printWidth / 13, 1);
      n.position.x = offset;
      n.position.y = y * (1 - s.printWidth / 13);
    }
  }
  return root;
}

export function mountCloth(canvas: HTMLCanvasElement, s: Design) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(25, 1, 0.05, 60);
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const light = new T.DirectionalLight(0xfffbf3, 2.45);
  light.position.set(-4, 7, 3);
  const rim = new T.DirectionalLight(0xe6ecff, 2);
  rim.position.set(4, 2, -4);
  scene.add(light, rim, new T.HemisphereLight(0xffffff, 0xaaaaaa, 1.58));
  const body = garment(s);
  scene.add(body);
  function draw(angle: number, zoom: number, y: number) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0.5 + y, 9.8 / zoom / Math.min(1, (w / h) * 1.26));
    camera.lookAt(0, y, 0);
    camera.updateProjectionMatrix();
    body.rotation.y = angle;
    renderer.render(scene, camera);
  }
  function dispose() {
    body.traverse((n) => {
      if (n instanceof T.Mesh) {
        n.geometry.dispose();
        n.material.dispose();
      }
    });
    renderer.dispose();
  }
  return { draw, dispose };
}

export async function exportMesh(s: Design, format: "GLB" | "OBJ") {
  const root = garment(s);
  root.name = s.name;
  try {
    if (format === "OBJ") {
      const { OBJExporter } = await import("three/examples/jsm/exporters/OBJExporter.js");
      return new Blob([new OBJExporter().parse(root)], { type: "text/plain" });
    }
    const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
    const bytes = await new GLTFExporter().parseAsync(root, { binary: true });
    if (!(bytes instanceof ArrayBuffer)) throw Error("Binary output expected");
    return new Blob([bytes], { type: "model/gltf-binary" });
  } finally {
    root.traverse((n) => {
      if (n instanceof T.Mesh) {
        n.geometry.dispose();
        n.material.dispose();
      }
    });
  }
}
