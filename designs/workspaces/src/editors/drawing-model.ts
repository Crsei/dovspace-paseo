export type Kind =
  | "Rectangle"
  | "Text"
  | "Note"
  | "Card"
  | "Line"
  | "Arrow"
  | "Ellipse"
  | "Polygon"
  | "Diamond"
  | "Star"
  | "Path"
  | "Artboard"
  | "Image"
  | "Contour"
  | "Rings"
  | "Dashboard"
  | "Pricing"
  | "Sticker"
  | "Sketch"
  | "Chart";
export type Piece = {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  stroke: string;
  weight: number;
  text: string;
  font: number;
  rotation: number;
  opacity: number;
  votes?: number;
  hidden?: boolean;
  locked?: boolean;
  flipX?: boolean;
  flipY?: boolean;
  fx?: string;
  gradient?: string[];
  locations?: number[];
  alphas?: number[];
  groupId?: string;
  closed?: boolean;
  paths?: number[][][];
  operation?: string;
  angle?: number;
  points?: number[][];
  src?: string;
  links?: string[];
  variant?: number;
  blend?: "normal" | "multiply" | "screen" | "overlay";
};
export type Sheet = {
  id: string;
  name: string;
  nodes: Piece[];
  group: string;
  trash?: boolean;
  background?: string;
  versions: { date: string; nodes: Piece[] }[];
};
export type Workspace = {
  parents?: Record<string, string>;
  sheets: Sheet[];
  groups: string[];
  events: string[];
};
export function piece(
  kind: Kind,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  text = "",
  font = 13,
  overrides: Partial<Piece> = {},
): Piece {
  return {
    id: crypto.randomUUID(),
    kind,
    x,
    y,
    w,
    h,
    fill,
    text,
    font,
    stroke: "none",
    weight: 1,
    rotation: 0,
    opacity: 100,
    ...overrides,
  };
}
export function sheet(name: string, nodes: Piece[] = [], group = ""): Sheet {
  return { id: crypto.randomUUID(), name, nodes, group, versions: [] };
}
const green = "#304537",
  warm = "#f3a379",
  cream = "#f2eee3";
function label(x: number, y: number, w: number, font: number, s: string, c: string, heavy = 0) {
  return piece("Text", x, y, w, font * 1.2 * s.split("\n").length, c, s, font, { variant: heavy });
}
function illustration() {
  const nodes = [
    piece("Artboard", 155, 38, 522, 696, "#0b0a0d", "Launch poster", 11, {
      variant: 1,
      locked: true,
    }),
    label(187, 61, 131, 12, "⬡  Workspaces", "#f5f5f8", 1),
    label(507, 64, 135, 8, "Design   /   React 19   /   Tailwind 4", "#b2afb9"),
    label(186, 78, 454, 62, "Admin Kit 2.5", "#fff", 1),
    label(188, 157, 361, 16, "An interface, one block at a time.", "#b2afb9"),
    piece("Dashboard", 168, 297, 496, 330, "#ed8864", "Data dashboard"),
    piece("Pricing", 389, 182, 184, 106, "#ee6a43", "Pricing cards", 12, {
      gradient: ["#f88455", "#ee6a43", "#d44e2d"],
    }),
    piece("Pricing", 195, 204, 132, 77, "#222124", "Navigation card", 9, { variant: 1 }),
    piece("Pricing", 159, 293, 100, 56, "#1e1e23", "Settings card", 8, { variant: 1 }),
    piece("Pricing", 271, 294, 105, 62, "#1c1b20", "Filter card", 8, { variant: 1 }),
    piece("Artboard", 724, 38, 358, 350, "#eeedec", "Launch sticker", 11, { locked: true }),
    piece("Sticker", 741, 57, 318, 314, "#ec603b", "Admin Kit"),
    piece("Artboard", 724, 417, 358, 317, "#eeedec", "Block spots", 11, { locked: true }),
    label(739, 432, 145, 14, "Block spots", "#17171b", 1),
  ];
  for (const [index, n] of ["2,636", "219", "$149"].entries()) {
    const x = 186 + index * 160;
    nodes.push(
      label(x, 658, 125, 26, n, "#fff", 1),
      label(
        x,
        696,
        145,
        9,
        ["Reusable UI building blocks", "Ready-made screens", "Individual licence"][index],
        "#b2afb9",
      ),
    );
  }
  for (let i = 0; i < 4; i++) {
    const x = 738 + (i % 2) * 166,
      y = 475 + Math.floor(i / 2) * 121;
    nodes.push(
      piece("Rectangle", x, y, 151, 110, "#ffffff"),
      piece(
        "Pricing",
        x + 22,
        y + 8,
        102,
        63,
        ["#ef6b37", "#239a95", "#fdb375", "#7e81f1"][i],
        "Card",
      ),
      label(x + 10, y + 83, 90, 10, ["Hero", "Overview", "Testimonials", "Pricing"][i], "#17171b"),
    );
  }
  return nodes;
}
function vector() {
  return [
    piece("Artboard", 40, 145, 386, 450, cream, "01 — Editorial poster", 10, { locked: true }),
    piece("Artboard", 464, 145, 204, 209, "#354d3e", "02 — Social / Olive", 10, { locked: true }),
    piece("Artboard", 464, 386, 204, 209, warm, "03 — Social / Apricot", 10, { locked: true }),
    label(63, 161, 22, 16, "⬡", green, 1),
    label(218, 168, 190, 5.5, "FORM    /    INTERFACE    /    FUNCTION", green),
    piece("Rectangle", 63, 188, 340, 0.5, green),
    label(61, 204, 325, 56, "BUILD &\nSHIP.", green, 1),
    label(65, 329, 149, 9, "From first idea\nto your next launch.", green),
    label(330, 330, 68, 5.5, "EXPERIMENT\nNO. 001", green),
    piece("Contour", 117, 368, 255, 184, "#f47137", "Contour lines"),
    piece("Rectangle", 63, 550, 340, 0.5, green),
    label(64, 561, 185, 6, "MAKE EVERY DETAIL COUNT.", green, 1),
    label(341, 561, 60, 5, "VOL. 01 / 2026", green),
    label(478, 158, 18, 15, "⬡", cream, 1),
    label(565, 161, 91, 5, "DESIGN    /    UI", cream),
    label(479, 193, 179, 19, "New ideas.\nReal products.", cream, 1),
    label(478, 328, 155, 5, "MADE WITH BUILDING BLOCKS.", cream),
    piece("Star", 591, 261, 60, 60, warm, "Starburst", 9, { variant: 13 }),
    label(478, 398, 16, 15, "⬡", green, 1),
    label(566, 402, 91, 5, "MAKE IT YOURS", green),
    piece("Rings", 492, 426, 147, 110, "#ffffff", "Interlocking circles"),
    label(479, 534, 180, 15, "Less setup.\nMore creating.", green, 1),
  ];
}
const pastels = ["#ffe37e", "#ffb9cb", "#acdaff", "#b5edc1", "#d5c3ff"];
function whiteboard() {
  const dark = "#272732";
  const nodes = [
    piece("Artboard", 21, 57, 381, 418, "#f5f5f6", "What we heard", 10, { locked: true }),
    piece("Artboard", 424, 57, 426, 418, "#f5f5f6", "Sketches", 10, { locked: true }),
    piece("Artboard", 872, 57, 386, 418, "#f5f5f6", "Decide and ship", 10, { locked: true }),
    label(37, 84, 119, 7, "Getting started", dark, 1),
    label(37, 243, 110, 7, "Workspaces", dark, 1),
    label(186, 84, 90, 7, "Theming", dark, 1),
    label(1055, 84, 75, 7, "Parking lot", dark, 1),
    label(1055, 243, 87, 7, "Risks", dark, 1),
    piece("Rectangle", 185, 98, 201, 129, "#ffffff", "", 7, { stroke: "#eeeeee" }),
    piece("Rectangle", 185, 307, 201, 128, "#ffffff", "", 7, { stroke: "#eeeeee" }),
    piece("Chart", 186, 101, 198, 124, "#ffffff", "Metrics", 7),
    piece("Chart", 186, 308, 199, 126, "#ffffff", "Product list", 7, { variant: 1 }),
    piece(
      "Card",
      36,
      400,
      134,
      57,
      "#ffffff",
      "Customer call\nThe dashboard was great. We stayed for the editors.\nMaya Chen",
      6.5,
    ),
  ];
  const note = (x: number, y: number, text: string, color: number, votes = 0) =>
    nodes.push(
      piece("Note", x, y, 62, 61, pastels[color], text, 6.5, {
        votes,
        rotation: Math.cos(x + y) * 1.2,
      }),
    );
  [
    "Setup took four minutes. Login took two days.",
    "I lose the thread after the first tutorial.",
    "A starter with login and one table would be great.",
    "Sample empty states could save hours.",
    "The menu is crowded after thirty items.",
    "Clients always ask for a spreadsheet.",
    "Can I skip the AI key?",
    "Fitting a video timeline on a laptop is hard.",
  ].forEach((text, i) =>
    note(
      37 + (i % 2) * 70,
      99 + Math.floor((i % 4) / 2) * 67 + Math.floor(i / 4) * 160,
      text,
      Math.floor(i / 4),
      [5, 2, 4, 3, 4, 3, 1, 2][i],
    ),
  );
  note(185, 233, "Dark charts need stronger contrast.", 2, 3);
  note(254, 233, "More compact table rows please.", 2, 2);
  note(322, 199, "One colour change affects six files.", 2, 6);
  ["Guided first table", "Starter picker", "Compact sidebar", "One-file theme"].forEach((text, i) =>
    nodes.push(
      piece(
        "Sketch",
        436 + (i % 2) * 201,
        87 + Math.floor(i / 2) * 194,
        194,
        184,
        "#fff",
        text,
        7,
        { variant: i, votes: [3, 9, 2, 7][i] },
      ),
    ),
  );
  note(591, 208, "How do we help new teams?", 3);
  note(591, 405, "Apply tokens to charts too?", 3);
  nodes.push(
    piece(
      "Note",
      890,
      92,
      136,
      66,
      "#ffc88f",
      "Ship the starter picker and the new theme in 2.5.",
      11,
    ),
  );
  [
    "Design\nBuild starter picker\nAna Reyes · Nov 12",
    "Engineering\nConsolidate theme tokens\nKofi Mensah · Nov 14",
    "Docs\nRewrite the setup guide\nLena Chen · Nov 17",
    "Release\nPublish the release\nTom Baker · Nov 20",
  ].forEach((t, i) => nodes.push(piece("Card", 890, 177 + i * 58, 136, 45, "#fff", t, 5.8)));
  note(1055, 99, "Export themes to Figma", 4);
  note(1128, 99, "Compact table rows", 4);
  note(1055, 166, "Local editors without AI", 4);
  note(1055, 259, "What about custom sidebars?", 1);
  note(1128, 259, "Docs need to go live at launch.", 1);
  nodes.push(piece("Sketch", 890, 406, 334, 58, "#fff", "Release week", 7, { variant: 4 }));
  for (let i = 0; i < 4; i++) nodes.push(piece("Arrow", 958, 158 + i * 59, 0, 17, "#5379d1"));
  for (const p of [
    [
      [831, 181],
      [854, 181],
      [875, 129],
      [890, 125],
    ],
    [
      [831, 372],
      [869, 353],
      [879, 149],
      [890, 125],
    ],
    [
      [350, 198],
      [365, 171],
      [376, 106],
      [364, 105],
    ],
    [
      [184, 385],
      [165, 360],
      [167, 328],
      [163, 311],
    ],
  ]) {
    nodes.push(
      piece("Path", 0, 0, 0, 0, p[0][0] < 400 ? "#fb6356" : "#657abf", "", 7, {
        points: p,
        weight: 0.9,
        variant: 1,
      }),
    );
  }
  return nodes;
}
function flow() {
  const ink = "#33333b";
  const box = (x: number, y: number, message: string, index: number, kind: Kind = "Rectangle") =>
    piece(
      kind,
      x,
      y,
      kind === "Diamond" ? 75 : 85,
      kind === "Diamond" ? 63 : 38,
      ["#e9ecef", "#a5d8ff", "#ffc9c9", "#ffe89d", "#b5efbc", "#cfc4ff", "#ffd8a8"][index],
      message,
      8.4,
      { stroke: ink, weight: 0.85, variant: 1 },
    );
  const nodes = [
    label(112, 310, 302, 16, "Registry release pipeline", ink, 2),
    label(112, 331, 243, 8, "From reviewed block to published package", "#697386", 2),
    box(112, 364, "Block branch", 0),
    box(237, 364, "Pull request\n+ design review", 1),
    box(362, 364, "CI checks", 1),
    box(487, 364, "Preview deploy", 1),
    box(362, 446, "Fix and push", 2),
    box(493, 439, "Visual\ndiff\nclean?", 3, "Diamond"),
    box(612, 446, "Merge to main", 4),
    box(112, 529, "Install in\nclient apps", 4),
    box(237, 529, "Changelog\n+ announcement", 6),
    box(362, 529, "Publish to CDN", 5),
    box(487, 529, "Build registry\nJSON", 5),
    box(612, 529, "Version PR\n+ changesets", 5),
    piece("Note", 732, 374, 85, 52, "#ffec99", "Rollback: restore the previous tag.", 8.5),
    piece("Note", 732, 525, 85, 52, "#ffc9c9", "Friday freeze: no releases after 15:00 UTC.", 8.5),
  ];
  [
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 7],
    [7, 6],
    [6, 4],
    [7, 8],
    [8, 13],
    [13, 12],
    [12, 11],
    [11, 10],
    [10, 9],
  ].forEach(([a, b]) =>
    nodes.push(piece("Arrow", 0, 0, 0, 0, "#565659", "", 8, { links: [nodes[a].id, nodes[b].id] })),
  );
  return nodes;
}
export function initialWorkspace(slug: string): Workspace {
  const make =
    slug === "illustration-studio" ? illustration : slug === "vector-design" ? vector : whiteboard;
  if (slug !== "drawing-boards") {
    const title =
      slug === "illustration-studio"
        ? "Admin Kit 2.5 launch"
        : slug === "whiteboard"
          ? "Admin kit 2.5 launch workshop"
          : "Studio Vector";
    return { sheets: [sheet(title, make())], events: ["Opened " + title], groups: [] };
  }
  const groups = ["Engineering", "Product", "Research", "Design", "Planning"];
  const sheets = [sheet("Release pipeline", flow(), groups[0])];
  [
    ["Registry architecture", 0],
    ["Customer journey", 2],
    ["Library sitemap", 1],
    ["Pricing wireframe", 3],
    ["Mobile checkout flow", 3],
    ["Launch plan", 4],
    ["Sprint 42 retro", -1],
  ].forEach(([name, g]) => {
    const terms: Record<string, string[]> = {
      "Registry architecture": ["Client", "Registry API", "Storage"],
      "Customer journey": ["Discover", "Join", "Activate"],
      "Library sitemap": ["Home", "Components", "Editor"],
      "Pricing wireframe": ["Basic · $19", "Pro · $49", "Teams · $99"],
      "Mobile checkout flow": ["Cart", "Payment", "Confirmation"],
      "Launch plan": ["Design", "Build", "Launch"],
      "Sprint 42 retro": ["Keep", "Change", "Try"],
    };
    const pieces = terms[name].map((term, i) =>
      piece("Rectangle", 110 + i * 248, 390, 199, 135, pastels[i], term, 16, { stroke: "#252529" }),
    );
    for (const p of [0, 1])
      pieces.push(
        piece("Arrow", 0, 0, 0, 0, "#565659", "", 8, { links: [pieces[p].id, pieces[p + 1].id] }),
      );
    sheets.push(
      sheet(
        String(name),
        [label(110, 315, 640, 32, String(name), "#151515", 2), ...pieces],
        groups[Number(g)] || "",
      ),
    );
  });
  return { sheets, groups, parents: { Research: "Product" }, events: ["Opened Release pipeline"] };
}
