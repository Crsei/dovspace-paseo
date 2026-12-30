// Deterministic sample artwork, rendered at the same resolution as the user layers.
type Pen = CanvasRenderingContext2D;
function polygon(c: Pen, color: string, vertices: number[]) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < vertices.length; i += 2) c.lineTo(vertices[i], vertices[i + 1]);
  c.closePath();
  c.fill();
}
function dot(c: Pen, color: string, x: number, y: number, rx: number, ry: number, angle = 0) {
  c.beginPath();
  c.fillStyle = color;
  c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  c.fill();
}
function seed(n: number) {
  let x = n;
  return () => {
    x = (Math.imul(1664525, x) + 1013904223) | 0;
    return (x >>> 0) / 4294967296;
  };
}
export function garden(c: Pen, flowers: boolean) {
  const r = seed(flowers ? 492 : 7781);
  const ink = (colors: string[]) => colors[Math.floor(r() * colors.length)];
  const grass = [
    "#3c5640",
    "#404b31",
    "#4e5943",
    "#66733b",
    "#818650",
    "#889653",
    "#89793e",
    "#50654f",
    "#29453b",
  ];
  if (!flowers) {
    const wash = c.createLinearGradient(0, 0, 0, 1200);
    wash.addColorStop(0, "#7ca3a4");
    wash.addColorStop(0.3, "#c9cfbb");
    wash.addColorStop(0.31, "#328093");
    wash.addColorStop(0.62, "#80a69d");
    wash.addColorStop(0.64, "#6b8b77");
    wash.addColorStop(1, "#673f2a");
    c.fillStyle = wash;
    c.fillRect(0, 0, 1800, 1200);
    for (let i = 0; i < 3200; i++) {
      const x = r() * 1800,
        y = r() * 780;
      c.globalAlpha = 0.07 + r() * 0.12;
      dot(
        c,
        ink(["#faf1cc", "#547e8a", "#b6cfc9", "#6190a2"]),
        x,
        y,
        5 + r() * 100,
        2 + r() * (y < 330 ? 40 : 12),
        r() * 0.14 - 0.07,
      );
    }
    c.globalAlpha = 0.75;
    for (let i = 0; i < 195; i++) {
      const x = r() * 1800;
      dot(
        c,
        ink(grass),
        x,
        354 + 10 * r(),
        5 + r() * 56,
        (25 + r() * 84) * (Math.cos(x / 158) + 1) * 0.32,
        0,
      );
    }
    c.globalAlpha = 0.98;
    polygon(c, "#d9b762", [201, 467, 1030, 377, 1244, 500, 1244, 671, 200, 627]);
    polygon(c, "#eddfbc", [265, 354, 1160, 354, 1279, 495, 125, 492]);
    polygon(c, "#f9ecd1", [1050, 359, 1092, 341, 1144, 507, 1136, 601, 1082, 599]);
    polygon(c, "#587477", [1092, 341, 1104, 356, 1165, 491, 1145, 507]);
    for (let i = 0; i < 14; i++) {
      polygon(c, "#4d442c77", [
        1182,
        518 + i * 6,
        1237,
        516 + i * 6,
        1237,
        520 + i * 6,
        1181,
        522 + i * 6,
      ]);
      dot(c, "#978c6644", 670, 371 + i * 9, 386 + r() * 112, 2);
    }
    for (let i = 0; i < 1500; i++) {
      const x = r() * 1800,
        y = r() * 260 + 638 + Math.sin(x / 300) * 65;
      c.globalAlpha = 0.45 + r() * 0.4;
      dot(
        c,
        ink(["#7d966f", "#778c6e", "#346664", "#829c8d", "#435947"]),
        x,
        y,
        10 + r() * 50,
        5 + r() * 19,
        r() * 2,
      );
    }
    for (let i = 0; i < 36; i++) {
      const x = r() * 820 - 150,
        y = 470 + r() * 202;
      c.globalAlpha = 0.9;
      const a = r() * 2 - 1,
        b = 48 + r() * 150;
      dot(c, ink(grass), x, y, b, 20 + r() * 29, a);
      dot(c, "#ecd89a44", x, y, b, 2, a);
    }
  } else {
    for (let i = 0; i < 2200; i++) {
      const x = r() * 1800,
        y = 760 + r() * 440 + Math.sin(x / 200) * 48;
      c.globalAlpha = 0.4 + r() * 0.5;
      dot(c, ink(grass), x, y, 4 + r() * 41, 4 + r() * 14, r() * Math.PI);
    }
    for (let i = 0; i < 115; i++) {
      const x = r() * 1800,
        y = 700 + r() * 376;
      c.globalAlpha = 0.75;
      dot(c, "#364e3b", x, y + 37, 3, 71, r() * 0.2 - 0.1);
      const hue = ink(["#bd3d28", "#c45532", "#dda436", "#ee9f2d", "#ead05a", "#dd5a42"]);
      for (let a = 0; a < 11; a++) {
        c.globalAlpha = 0.46 + r() * 0.53;
        dot(
          c,
          hue,
          x - 18 + r() * 36,
          y - 14 + r() * 28,
          3 + r() * 11,
          6 + r() * 12,
          r() * Math.PI,
        );
      }
      dot(c, "#a54c2f", x, y, 7, 6);
    }
  }
  for (let i = 0; i < 30000; i++) {
    const x = r() * 1800,
      y = r() * 1200;
    if (flowers && y < 706) continue;
    c.globalAlpha = r() * 0.15;
    dot(c, ink(["#1d312e", "#f9f6d6"]), x, y, 2 + r() * 6, 1 + r() * 4, r() * 3);
  }
  c.globalAlpha = 1;
}
export function skater(c: Pen) {
  dot(c, "#061a20", 83, 48, 36, 38, 0.25);
  polygon(c, "#06252b", [20, 40, 45, 29, 60, 9, 94, 6, 118, 18, 120, 37]);
  polygon(
    c,
    "#0d2524",
    [
      75, 57, 127, 104, 201, 177, 250, 193, 279, 190, 290, 205, 260, 210, 221, 202, 148, 168, 105,
      138, 89, 231, 71, 257, 27, 232, 31, 158, 55, 111, 56, 81,
    ],
  );
  polygon(
    c,
    "#08525c",
    [
      74, 73, 95, 79, 139, 99, 157, 151, 126, 156, 145, 197, 110, 221, 36, 199, 48, 169, 25, 156,
      35, 124,
    ],
  );
  polygon(c, "#126a72", [79, 90, 57, 96, 34, 125, 27, 155, 69, 171, 80, 137]);
  polygon(
    c,
    "#092724",
    [
      26, 154, 18, 197, 19, 239, 35, 257, 110, 272, 167, 255, 191, 262, 207, 256, 153, 242, 115,
      252, 78, 239, 55, 220, 62, 165,
    ],
  );
  polygon(
    c,
    "#061713",
    [
      41, 191, 119, 191, 214, 225, 251, 251, 316, 371, 317, 394, 338, 404, 340, 421, 303, 420, 264,
      360, 206, 274, 149, 297, 75, 284, 50, 258, 105, 239, 98, 231, 33, 223,
    ],
  );
  polygon(c, "#112523", [125, 203, 223, 246, 239, 258, 201, 246, 175, 239, 154, 226]);
  polygon(
    c,
    "#0e231e",
    [
      253, 245, 263, 240, 351, 396, 356, 427, 335, 447, 312, 447, 290, 437, 297, 424, 328, 413, 334,
      403, 267, 278,
    ],
  );
  dot(c, "#293833", 343, 415, 10, 9);
  dot(c, "#283931", 270, 272, 9, 10);
}
