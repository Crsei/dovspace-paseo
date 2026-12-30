import { parts } from "./director.mjs";
const pi = Math.PI;
const tau = 2 * pi;
const atlasWidth = 2048,
  atlasHeight = 2048;
const boardWidth = 2040,
  boardHeight = 1414;
const brass = "#d4a24c",
  nickel = "#b8b9b8",
  dark = "#252527",
  ink = "#191a1e";
const ceramic = "#f0eeeb",
  die = "#226847",
  mask = "#1f804c",
  gold = "#dfbb64";
const vec = (a, b) => a.map((x, i) => x - b[i]);
function normal(a, b, c) {
  const [x, y, z] = vec(b, a),
    [u, v, w] = vec(c, a);
  const n = [y * w - z * v, z * u - x * w, x * v - y * u];
  const d = Math.hypot(...n) || 1;
  return n.map((h) => h / d);
}
function unit(hex) {
  const i = parseInt(hex.slice(1), 16);
  return [(i >> 16) / 255, ((i >> 8) & 255) / 255, (i & 255) / 255];
}
function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function paintSubstrate(g) {
  const random = randomGenerator(47);
  const rect = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x - w / 2, y - h / 2, w, h);
  };
  const hole = (x, y, r = 0.42) => {
    g.beginPath();
    g.arc(x, y, r, 0, tau);
    g.fillStyle = "#bca45e";
    g.fill();
    g.beginPath();
    g.arc(x, y, r * 0.53, 0, tau);
    g.fillStyle = "#183b24";
    g.fill();
  };
  g.save();
  g.scale(boardWidth / 150, boardHeight / 104);
  g.translate(75, 52);
  const grad = g.createLinearGradient(-75, -52, 75, 52);
  grad.addColorStop(0, "#267749");
  grad.addColorStop(0.4, "#267849");
  grad.addColorStop(0.7, "#25794d");
  grad.addColorStop(1, "#1d6942");
  g.fillStyle = grad;
  g.fillRect(-75, -52, 150, 104);
  function traces() {
    // Layered etched routes, with fan-outs and chamfered turns.
    for (let i = 0; i < 155; i++) {
      g.save();
      g.translate(random() * 146 - 73, random() * 99 - 49);
      g.rotate((Math.floor(random() * 4) * pi) / 2);
      const run = 4 + random() * 15,
        turn = 2 + random() * 6,
        dir = random() > 0.5 ? 1 : -1;
      const n = 2 + Math.floor(random() * 8);
      for (let j = 0; j < n; j++) {
        const pos = (j - n / 2) * 0.41,
          r = run - pos * dir * 0.42;
        g.strokeStyle = i % 8 === 0 ? "#9ab070" : ["#1d603d", "#3f9757"][i % 2];
        g.lineWidth = i % 8 === 0 ? 0.175 : 0.242;
        g.beginPath();
        g.moveTo(0, pos);
        g.lineTo(r, pos);
        g.lineTo(r + turn, pos + turn * dir);
        g.lineTo(r + turn + 5, pos + turn * dir);
        g.stroke();
        if (j % 3 === 0) hole(r + turn + 5, pos + turn * dir, 0.19);
      }
      g.restore();
    }
    for (const [x, y, dx, dy, count] of [
      [-4, 1, 18, 18, 25],
      [30, 2, 9, 9, 14],
      [-55, 7, 10, 10, 18],
      [-29, -5, 5, 10, 12],
      [-29, 17, 5, 10, 12],
    ]) {
      for (let a = 0; a < 4; a++) {
        g.save();
        g.translate(x, y);
        g.rotate((a * pi) / 2);
        for (let k = 0; k < count; k++) {
          const s = (k - (count - 1) / 2) * 0.93;
          const edge = a % 2 ? dx : dy;
          const u = s + Math.sign(s) * Math.min(4, Math.abs(s) * 0.49);
          g.beginPath();
          g.moveTo(s, edge - 0.2);
          g.lineTo(s, edge + 2);
          g.lineTo(u, edge + 2 + Math.abs(u - s));
          g.lineTo(u, edge + 6 + Math.abs(u - s));
          g.strokeStyle = k % 2 ? "#70b07e" : "#9eb96a";
          g.lineWidth = 0.165;
          g.stroke();
          hole(u, edge + 6 + Math.abs(u - s), 0.235);
        }
        g.restore();
      }
    }
  }
  traces();
  g.strokeStyle = "#cbe1c1";
  g.lineWidth = 0.2;
  g.strokeRect(-73.8, -50.85, 147.6, 101.7);
  function footprint(id) {
    const { x, y, w, h } = parts[id - 1];
    g.lineWidth = 0.17;
    g.strokeStyle = "#c4dcbe";
    g.strokeRect(x - w / 2 - 0.67, y - h / 2 - 0.67, w + 1.34, h + 1.34);
    g.save();
    g.translate(x, y);
    g.font = "bold 1.12px monospace";
    g.fillStyle = "#d6daba";
    g.fillText("U" + id, -w / 2, -h / 2 - 1.13);
    rect(0, 0, w + 0.52, h + 0.52, id === 2 ? "#2f9b5a" : "#245a39");
    if ([20, 17, 18, 11].includes(id)) {
      const [nx, ny] = { 20: [20, 20], 11: [10, 10] }[id] ?? [5, 11];
      for (let i = 0; i < nx; i++) {
        for (let k = 0; k < ny; k++) {
          g.beginPath();
          g.arc((i - (nx - 1) / 2) * 1.55, (k - (ny - 1) / 2) * 1.55, 0.42, 0, tau);
          g.fillStyle = "#e1bd75";
          g.fill();
        }
      }
    } else if (id === 13) {
      for (let i = 0; i < 20; i++) for (const a of [-1, 1]) hole((i - 9.5) * 2.35, a * 1.25, 0.92);
    } else if (id === 2) {
      rect(0, 0, 16, 16, "#cda450");
      rect(0, 0, 13.5, 13.5, "#47a567");
    } else {
      rect(0, 0, w * 0.38, h * 0.38, "#cfaf62");
      for (const sign of [-1, 1]) {
        for (let j = 0; j < Math.floor(w - 0.3); j++)
          rect(j - (Math.floor(w - 0.3) - 1) / 2, sign * (h / 2 - 0.2), 0.55, 1.67, "#cfad5b");
        if ([3, 5].includes(id))
          for (let j = 0; j < Math.floor(h); j++)
            rect(sign * (w / 2 - 0.2), j - h / 2 + 0.5, 1.67, 0.55, "#cfad5b");
      }
    }
    g.restore();
  }
  for (const part of parts) footprint(part.id);
  for (let i = 0; i < 773; i++) {
    const x = random() * 145 - 72.5,
      y = random() * 101 - 50.5;
    if (parts.some((p) => Math.abs(x - p.x) < p.w / 2 + 1 && Math.abs(y - p.y) < p.h / 2 + 1))
      continue;
    g.save();
    g.translate(x, y);
    g.rotate((Math.round(random() * 2) * pi) / 2);
    if (i % 3 === 2) {
      hole(0, 0, 0.43);
      hole(1, 0, 0.43);
    } else {
      rect(0, 0, 2.2, 1.04, "#497c49");
      rect(0, 0, 1.8, 0.78, "#d3b371");
      rect(0, 0, 1, 0.83, i % 4 ? "#bb855c" : "#222c28");
      if (i % 3 === 0) {
        g.font = ".81px monospace";
        g.fillStyle = "#cfdfba";
        g.fillText("C" + i, -1.02, 1.43);
      }
    }
    g.restore();
  }
  g.fillStyle = "#d9e2c9";
  g.font = "bold 1.6px monospace";
  g.fillText("DOVSPACE  /  O56 • RC1", -27, 50.5);
  g.font = "1.05px monospace";
  g.fillText("ROBOTICS   ////   REV A       +3.3V      SDA       SCL       GND", 18, 50);
  g.restore();
}
function atlas() {
  const texture = document.createElement("canvas");
  texture.width = atlasWidth;
  texture.height = atlasHeight;
  const ctx = texture.getContext("2d", { alpha: false });
  paintSubstrate(ctx);
  let left = 1,
    top = boardHeight + 4,
    row = 0;
  function patch(width, height, paint) {
    if (left + width + 3 > atlasWidth) {
      left = 1;
      top += row + 4;
      row = 0;
    }
    if (top + height > atlasHeight) throw Error("PCB label atlas is full.");
    ctx.save();
    ctx.translate(left, top);
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    paint(ctx, width, height);
    ctx.restore();
    const coords = [left + 1, top + 1, left + width - 1, top + height - 1];
    left += width + 4;
    row = Math.max(row, height);
    return coords;
  }
  function label(lines, color = "#252527", fg = "#f1f3f3", isCore = false) {
    const chipSize = lines.length === 1 ? [112, 76] : [222, 142];
    const size = isCore ? [448, 353] : chipSize;
    return patch(...size, (g, w, h) => {
      g.fillStyle = color;
      g.fillRect(0, 0, w, h);
      g.fillStyle = fg;
      if (!isCore && lines.length > 1) {
        g.beginPath();
        g.arc(15, 13, 3.3, 0, tau);
        g.fill();
      }
      g.textAlign = isCore || lines.length === 1 ? "center" : "left";
      g.textBaseline = "middle";
      const chipFont =
        lines.length > 1 ? "bold 29px Arial,sans-serif" : "bold 30px Arial,sans-serif";
      g.font = isCore ? "78px Georgia,serif" : chipFont;
      g.fillText(
        lines[0],
        g.textAlign === "left" ? 20 : w / 2,
        h * (lines.length === 1 ? 0.5 : 0.424),
        w * 0.86,
      );
      g.font = "15px monospace";
      for (let i = 1; i < lines.length; i++)
        g.fillText(lines[i], isCore ? w / 2 : 20, h * (0.59 + (i - 1) * 0.13), w * 0.86);
    });
  }
  return { texture, patch, label };
}

// All meshes use the same atlas and one interleaved buffer. Several thousand
// small details then require only one depth pass and one shaded draw call.
export function makeBoard() {
  const { texture, patch, label } = atlas();
  const mesh = [],
    indices = [],
    colors = new Map(),
    random = randomGenerator(313);
  let group = 0;
  function vertex(p, n, col, k, uv) {
    const rgb = colors.get(col) ?? unit(col);
    colors.set(col, rgb);
    mesh.push(...p, ...n, ...rgb, k, ...(uv ?? [-1, -1]), group);
  }
  function face(points, col, k = 0.24, uvs = null, normals = null) {
    const base = mesh.length / 13;
    const n = normals ? null : normal(...points);
    for (let i = 0; i < points.length; i++)
      vertex(points[i], normals ? normals[i] : n, col, k, uvs?.[i]);
    for (let i = 2; i < points.length; i++) indices.push(base, base + i - 1, base + i);
  }
  function side(a, b, c, d, col, k, normals = null) {
    face([a, b, c, d], col, k, null, normals);
  }
  function ring(x, y, w, h, z, r = 0, n = 3) {
    if (r <= 0.001)
      return [
        [x - w / 2, y - h / 2, z],
        [x + w / 2, y - h / 2, z],
        [x + w / 2, y + h / 2, z],
        [x - w / 2, y + h / 2, z],
      ];
    r = Math.min(w / 2, h / 2, r);
    const path = [];
    for (let i = 0; i < 4; i++) {
      const cx = x + (i === 0 || i === 3 ? -1 : 1) * (w / 2 - r),
        cy = y + (i < 2 ? -1 : 1) * (h / 2 - r);
      for (let j = 0; j <= n; j++) {
        const t = pi + ((i + j / n) * pi) / 2;
        path.push([cx + r * Math.cos(t), cy + r * Math.sin(t), z]);
      }
    }
    return path;
  }
  function extrude(lower, upper, col, k) {
    for (let i = 0; i < lower.length; i++) {
      const j = (i + 1) % lower.length;
      side(lower[i], lower[j], upper[j], upper[i], col, k);
    }
  }
  function box(x, y, z, w, h, d, col, r = 0, k = 0.24, bevel = 0) {
    const low = ring(x, y, w, h, z, r),
      high = ring(x, y, w, h, z + d - bevel, r);
    extrude(low, high, col, k);
    let cap = high;
    if (bevel > 0) {
      cap = ring(x, y, w - 2 * bevel, h - 2 * bevel, z + d, r > 0 ? Math.max(0.01, r - bevel) : 0);
      extrude(high, cap, col, k);
    }
    face(cap, col, k);
    if (group > 0) face(low.toReversed(), col, k);
  }
  function plate(x, y, z, w, h, uv, k = 0.2, a = 0) {
    const [x1, y1, x2, y2] = uv;
    const map = [
      [x1, y1],
      [x2, y1],
      [x2, y2],
      [x1, y2],
    ].map(([u, v]) => [u / atlasWidth, v / atlasHeight]);
    face(
      ring(0, 0, w, h, z).map(([i, j]) => [
        x + i * Math.cos(a) - j * Math.sin(a),
        y + j * Math.cos(a) + i * Math.sin(a),
        z,
      ]),
      "#ffffff",
      k,
      map,
    );
  }
  function cylinder(x, y, z, r, d, col, k = 0.42, n = 28, r2 = r) {
    const low = [],
      high = [],
      norm = [];
    for (let i = 0; i < n; i++) {
      const t = (tau * i) / n,
        a = Math.cos(t),
        b = Math.sin(t);
      low.push([x + r * a, y + r * b, z]);
      high.push([x + r2 * a, y + r2 * b, z + d]);
      norm.push([a, b, (r - r2) / d]);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      side(low[i], low[j], high[j], high[i], col, k, [norm[i], norm[j], norm[j], norm[i]]);
    }
    face(high, col, k);
    if (group) face(low.toReversed(), col, k);
  }
  function screw(x, y, z, r, cross = true) {
    cylinder(x, y, z, r, 0.67 * r, "#989da1", 0.62, 20);
    cylinder(x, y, z + 0.67 * r, r, 0.19 * r, "#e1e1dd", 0.62, 20, 0.83 * r);
    box(x, y, z + 0.861 * r, r * 1.32, 0.21 * r, 0.045, "#414245");
    if (cross) box(x, y, z + 0.861 * r, r * 0.21, r * 1.32, 0.045, "#414245");
  }
  function lens(x, y, z, r) {
    cylinder(x, y, z, r, 0.45, "#b7b9bb", 0.62);
    cylinder(x, y, z + 0.45, r * 0.88, 0.3, "#101019", 0.65);
    cylinder(x, y, z + 0.75, r * 0.73, 0.38, "#152037", 0.82, 24, r * 0.56);
    cylinder(x, y, z + 1.13, r * 0.48, 0.22, "#0f1625", 0.65, 20, r * 0.31);
    cylinder(x - 0.25 * r, y - 0.34 * r, z + 1.29, r * 0.15, 0.06, "#ccd9eb", 0.3, 12);
    cylinder(x + 0.35 * r, y + 0.29 * r, z + 1.35, r * 0.07, 0.03, "#87a1ca", 0.46, 8);
  }
  function chip(x, y, w, h, lines, count, axis = false, height = 1.8) {
    box(x, y, 0.46, w, h, height, dark, 0.29, 0.23, 0.16);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < count; i++) {
        box(
          x + ((i + 0.5) / count - 0.5) * (w - 1),
          y + sign * (h / 2 + 0.45),
          0.08,
          0.31,
          1.2,
          0.88,
          nickel,
          0,
          0.58,
        );
        if (axis)
          box(
            x + sign * (w / 2 + 0.45),
            y + ((i + 0.5) / count - 0.5) * (h - 1),
            0.08,
            1.25,
            0.31,
            0.88,
            nickel,
            0,
            0.58,
          );
      }
    }
    plate(x, y, height + 0.476, w - 0.65, h - 0.65, label(lines));
  }
  function substrate() {
    // FR-4 core, laminated edge, grounding holes and brass standoffs.
    box(0, 0, -2.2, 150, 104, 2.2, mask, 3.25, 0.36, 0.11);
    box(0, 0, -1.9, 150.08, 104.08, 1.13, "#cebd83", 3.25);
    plate(0, 0, 0.01, 149.07, 103.08, [1, 1, boardWidth - 1, boardHeight - 1], 0.17);
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const x = i * 70.7,
          y = j * 47.6;
        cylinder(x, y, -7, 2.42, 4.94, brass, 0.62, 6);
        cylinder(x, y, 0.03, 3.2, 0.14, gold, 0.42);
        screw(x, y, 0.16, 2.37);
      }
    // Discrete components are staggered against the same artwork throughout.
    for (let i = 0; i < 466; i++) {
      const x = random() * 141 - 70.5,
        y = random() * 96 - 48;
      if (parts.some((p) => Math.abs(x - p.x) < p.w / 2 + 1.7 && Math.abs(y - p.y) < p.h / 2 + 1.7))
        continue;
      if (x < -64 || x > 67 || y > 42 || (x < -55 && y < -19) || (x > -29 && x < 20 && y < -22))
        continue;
      const dir = i % 2 === 0;
      box(x, y, 0.055, dir ? 2 : 0.91, dir ? 0.91 : 2, 0.38, nickel, 0, 0.41);
      box(
        x,
        y,
        0.249,
        dir ? 1.1 : 0.95,
        dir ? 0.95 : 1.1,
        0.31,
        ["#b38261", "#b6845b", "#201f20", "#e4e0d1"][i % 4],
      );
    }
    for (let j = 0; j < 3; j++) {
      const y = -33 + 7.9 * j;
      box(-70, y, 0, 7, 7, 1.2, ink, 0.45);
      cylinder(-70, y, 1.19, 3.25, 5.6, nickel, 0.53, 24);
      cylinder(-70, y, 6.75, 3.29, 0.5, dark, 0.36, 24);
      cylinder(-70, y, 7.24, 3.03, 0.21, "#c4c6c8", 0.45, 24);
      box(-70, y, 7.46, 5.8, 0.18, 0.01, "#68686d");
      box(-70, y, 7.47, 0.2, 5.8, 0.01, "#68686d");
    }
    const inductor = label(["4R7"], "#808486");
    for (let i = 0; i < 4; i++) {
      const x = -20 + 8.2 * i;
      box(x, -28, 0, 6.62, 6.6, 1, nickel, 0.3);
      box(x, -28, 0.93, 6.8, 6.8, 2.6, "#7f8181", 0.94, 0.18, 0.42);
      plate(x, -28, 3.55, 5.3, 4.9, inductor);
    }
    box(-69, -1.6, 0.12, 5.4, 5.4, 1.55, nickel, 0.41);
    cylinder(-69, -1.6, 1.67, 1.62, 1.9, ink, 0.11, 16);
    cylinder(-43, 35, 0.03, 6.1, 1.2, dark, 0.37, 28);
    cylinder(-43, 35, 1.23, 5.9, 1.06, "#d8d9d6", 0.59, 28, 5.64);
    plate(-43, 35, 2.34, 7.1, 3.9, label(["CR2032"], "#d8d9d6", "#343435"), 0.38);
    box(-43, 38.5, 2.4, 1.23, 5.7, 0.39, brass);
    for (let i = 0; i < 4; i++) {
      box(14 + i * 2.45, 31, 0.23, 1.92, 1.4, 1, "#cebd70");
      box(14 + i * 2.45, 31, 1.21, 1.21, 1.17, 0.34, "#edf6dd");
    }
  }
  substrate();
  function power({ id, x, y, w, h }) {
    switch (id) {
      case 1:
        box(x, y, 0.04, w, h, 7.5, "#52b77d", 0.6, 0.22, 0.27);
        box(x, y - 2, 7.53, w, 6.3, 1.65, "#66c889", 0.5, 0.2, 0.15);
        for (let j = 0; j < 4; j++) {
          const u = x - 9 + 6 * j;
          box(u, y + 5, 1.53, 4.85, 0.11, 4.6, "#0f241a", 0.3);
          box(u, y + 5.033, 1.79, 4.26, 0.18, 1.04, "#75817e");
          box(u, y, -1, 1.34, 1.32, 1, brass);
          screw(u, y - 2, 8.99, 1.48, false);
        }
        break;
      case 2: {
        // Actual fins, a through-hole shroud and a separate rotating impeller.
        box(x, y, 0.22, 24.84, 24.84, 1.55, "#2b58bb", 0.37, 0.52, 0.22);
        for (let j = 0; j < 14; j++)
          box(x - 11.64 + j * 1.79, y, 1.71, 0.93, 24.7, 6.88, "#294fb8", 0.09, 0.51, 0.058);
        group = 21;
        const outer = [],
          inner = [],
          bottom = [],
          rim = [];
        for (let i = 0; i < 64; i++) {
          const t = (i * tau) / 64,
            c = Math.cos(t),
            s = Math.sin(t);
          const r = Math.min(12.46 / Math.max(Math.abs(c), Math.abs(s)), 16.71);
          outer.push([x + c * r, y + s * r, 13.23]);
          inner.push([x + c * 10.26, y + s * 10.26, 13.23]);
          bottom.push([x + c * r, y + s * r, 8.69]);
          rim.push([x + c * 10.26, y + s * 10.26, 8.69]);
        }
        extrude(bottom, outer, ink, 0.38);
        extrude(inner, rim, dark, 0.3);
        for (let i = 0; i < 64; i++) {
          const j = (i + 1) % 64;
          side(outer[i], outer[j], inner[j], inner[i], "#222225", 0.26);
          side(rim[i], rim[j], bottom[j], bottom[i], dark, 0.3);
        }
        for (const i of [-1, 1])
          for (const j of [-1, 1]) screw(x + 10.37 * i, y + 10.37 * j, 13.25, 0.94);
        group = 22;
        cylinder(x, y, 8.9, 4.3, 4.39, ink, 0.42);
        cylinder(x, y, 13.225, 3.61, 0.27, "#de966c", 0.33);
        plate(x, y, 13.53, 3.95, 2.66, label(["56"], "#de966c", "#f6dcce"));
        for (let j = 0; j < 9; j++) {
          const t = (j * tau) / 9;
          const blade = (u, r, height) => [
            x + Math.cos(t + u) * r,
            y + Math.sin(t + u) * r,
            height,
          ];
          side(
            blade(0.15, 3.9, 12.4),
            blade(-0.09, 9.63, 12.91),
            blade(0.38, 9.94, 10.68),
            blade(0.6, 4.12, 10.34),
            "#2e3134",
            0.46,
          );
        }
        break;
      }
      case 3:
        chip(x, y, w, h, ["DRV–56", "MOTOR BRIDGE", "60A   VM"], 18, true);
        break;
      case 4:
        box(x, y, 0.24, 11, 7.62, 3.5, "#d5d5d5", 0.78, 0.53, 0.38);
        box(x - 5.51, y, 0.91, 0.1, 6.6, 2.1, dark, 0.04);
        box(x - 5.57, y, 1.48, 0.1, 5.6, 0.59, nickel, 0.04);
        break;
    }
  }
  function control({ id, x, y, w, h }) {
    switch (id) {
      case 5:
        chip(x, y, w, h, ["RTOS–H7", "480 MHz", "LQFP-100"], 25, true, 2.15);
        break;
      case 6:
        box(x, y, 0.02, 19.24, 25.36, 1.1, die, 0.32);
        box(x, y + 3.8, 1.08, 18.55, 17.66, 2.16, "#cacccc", 0.39, 0.53, 0.33);
        plate(x, y + 3.8, 3.25, 15.4, 10.38, label(["WROOM-S3"], "#cacccc", "#383733"), 0.51);
        box(x, y - 8.61, 1.12, 18.36, 7.65, 0.1, ink);
        for (let i = 0; i < 14; i++) {
          box(x - 8.3 + i * 1.27, y - 8.76, 1.23, 0.67, 5.21, 0.11, gold);
          if (i !== 13)
            box(
              x - 7.68 + i * 1.27,
              y - 8.76 + 2.52 * (i % 2 ? 1 : -1),
              1.23,
              1.36,
              0.64,
              0.11,
              gold,
            );
        }
        break;
      case 7:
        chip(x, y, w, h, ["ROM 64M", "QSPI"], 8);
        break;
      case 8:
        for (let j = 0; j < 3; j++) {
          const u = x + 10 * (j - 1);
          box(u, y, 0.03, 9.71, 9, 1.04, ceramic, 0.3);
          for (const a of [-1, 1]) {
            box(u + a * 4.51, y, 1, 0.72, 9, 6.6, ceramic, 0.16);
            box(u + a * 3.24, y + 4.14, 1, 2.64, 0.74, 6.6, ceramic);
          }
          box(u, y - 4.14, 1, 9.64, 0.74, 6.6, ceramic);
          for (let k = -1; k < 2; k++) box(u + k * 2.2, y, 1, 0.73, 0.74, 5.26, brass, 0, 0.57);
        }
        break;
    }
  }
  function vision({ id, x, y, w, h }) {
    switch (id) {
      case 9:
        box(x, y, 0.18, 49.35, 10, 5, "#24242a", 2, 0.48, 1.1);
        for (const k of [-1, 1]) {
          lens(x + 18 * k, y, 5.18, 2.84);
          lens(x + 5.97 * k, y, 5.18, 1.98);
        }
        break;
      case 10:
        box(x, y, 0.12, 14.4, 14.4, 1.29, die, 0.45);
        for (const i of [-1, 1])
          for (const j of [-1, 1])
            cylinder(x + i * 6.06, y + j * 6.06, 1.4, 0.61, 0.29, nickel, 0.56, 12);
        box(x, y, 1.4, 10.31, 10.31, 3.9, ink, 0.57, 0.22, 0.12);
        cylinder(x, y, 5.22, 4.28, 4.05, "#17181b", 0.44, 48);
        for (let i = 0; i < 30; i++) {
          const t = (i * tau) / 30;
          cylinder(x + Math.cos(t) * 4.24, y + Math.sin(t) * 4.24, 5.6, 0.16, 3.07, dark, 0.24, 5);
        }
        lens(x, y, 9.27, 3.67);
        break;
      case 11:
        box(x, y, 0.21, 18.69, 18.69, 1.26, die, 0.47);
        box(x, y, 1.45, 14.05, 14.05, 1.82, brass, 0.48, 0.46, 0.38);
        plate(
          x,
          y,
          3.293,
          12.79,
          12.79,
          label(["NPU", "48 TOPS", "REV B"], "#e2c176", "#523908"),
          0.47,
        );
        break;
      case 12:
        box(x, y, 0.45, w, h, 2.41, ink, 0.4, 0.22, 0.23);
        box(x - 2.16, y, 2.866, 5.12, 5.65, 0.12, "#202c42", 0.24, 0.64);
        lens(x + 2.23, y, 2.86, 1.33);
        break;
    }
  }
  function motion({ id, x, y, w, h }) {
    switch (id) {
      case 13:
        box(x, y, 0.08, w, h, 2.47, "#17171a", 0.14, 0.3, 0.08);
        for (let i = 0; i < 20; i++)
          for (const sign of [-1, 1]) {
            const xx = x + (i - 9.5) * 2.35,
              yy = y + 1.25 * sign;
            box(xx, yy, -1, 0.78, 0.78, 10.2, "#d0a149", 0, 0.66, 0.19);
          }
        break;
      case 14:
        box(x, y, 0, 15.25, 15.25, 3.77, "#ede7d8", 0.81, 0.3, 0.32);
        box(x, y, 3.76, 12.96, 12.96, 0.14, "#c6c5c0", 0.46, 0.44);
        cylinder(x, y, 3.89, 0.56, 0.31, nickel, 0.52, 12);
        break;
      case 15:
        chip(x, y, w, h, ["PWM16", "SERVO"], 16);
        break;
      case 16:
        box(x, y, 0.22, w, h, 1.1, ceramic, 0.52);
        box(x, y, 1.31, w - 0.84, h - 0.86, 1.71, gold, 0.4, 0.32, 0.27);
        plate(x, y, 3.05, w - 1.7, h - 1.83, label(["IMU"], "#d2af60", "#5c481c"), 0.42);
        break;
    }
  }
  function learning({ id, x, y, w, h }) {
    switch (id) {
      case 17:
      case 18:
        box(x, y, 0.6, w, h, 1.66, dark, 0.23, 0.16, 0.12);
        plate(
          x,
          y,
          2.29,
          h - 0.61,
          w - 0.73,
          label(["LPDDR5X", id === 17 ? "16 GB  /  A" : "16 GB  /  B"]),
          0.24,
          -pi / 2,
        );
        break;
      case 19:
        box(x, y, 1.86, w, h, 1.01, die, 0.41);
        box(x - w / 2, y, 0.17, 3, h + 1.5, 4.92, ink, 0.28);
        for (let i = -1; i <= 1; i += 2) {
          box(x + 7.1 * i, y, 2.94, 13.13, 11.54, 1.67, dark, 0.32, 0.24, 0.14);
          plate(x + 7.1 * i, y, 4.63, 12.08, 10.81, label(["NAND", "1 TB"]), 0.22);
        }
        box(x + 17.06, y, 2.91, 4, 6, 1, ink);
        cylinder(x + 18.57, y, 2.98, 1.09, 1.52, nickel, 0.42, 20);
        break;
      case 20: {
        box(x, y, 0.39, w, h, 1.21, "#1d6d46", 0.35, 0.22, 0.19);
        for (let i = 0; i < 18; i++)
          for (const sign of [-1, 1]) {
            const k = (i - 8.5) * 1.84;
            box(x + k, y + sign * 17.2, 1.56, 1.13, 0.81, 0.29, ceramic);
            box(x + sign * 17.2, y + k, 1.56, 0.81, 1.13, 0.29, ceramic);
          }
        box(x, y, 1.6, 15, 14, 0.65, "#152536");
        const silicon = patch(180, 152, (g, width, height) => {
          const color = g.createLinearGradient(0, 0, width, height);
          color.addColorStop(0, "#fadfa7");
          color.addColorStop(0.42, "#bedbe9");
          color.addColorStop(1, "#b890a2");
          g.fillStyle = color;
          g.fillRect(0, 0, width, height);
          g.strokeStyle = "#463f6760";
          g.lineWidth = 0.85;
          for (let i = 0; i < 12; i++)
            for (let j = 0; j < 10; j++) g.strokeRect(i * 15, j * 15, 14, 14);
        });
        plate(x, y, 2.269, 14.7, 13.7, silicon, 0.66);
        group = 23;
        box(x, y, 2.29, 32.4, 32.4, 0.82, "#cbcdcd", 0.45, 0.48, 0.19);
        box(x, y, 3.06, 27.7, 27.7, 1.69, "#cfcecc", 0.61, 0.58, 0.46);
        plate(
          x,
          y,
          4.76,
          26.64,
          26.64,
          label(["Opus 5.6", "ROBOTICS  /  CORE", "O56 • RC1"], "#d7d6d3", "#484740", true),
          0.38,
        );
        break;
      }
    }
  }
  const buildPart = [power, control, vision, motion, learning];
  for (const part of parts) {
    group = part.id;
    buildPart[part.stage](part);
  }
  return { texture, vertices: new Float32Array(mesh), indices: new Uint32Array(indices) };
}
