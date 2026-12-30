export type Kind =
  | "Text"
  | "Rectangle"
  | "Ellipse"
  | "Line"
  | "Frame"
  | "Image"
  | "Pen"
  | "Art"
  | "Arrow"
  | "Star"
  | "Polygon"
  | "Comment";
export type Layer = {
  id: string;
  name: string;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  text?: string;
  children?: Layer[];
  size?: number;
  bold?: boolean;
  italic?: boolean;
  align?: "start" | "middle" | "end";
  font?: string;
  radius?: number;
  angle?: number;
  opacity?: number;
  locked?: boolean;
  hidden?: boolean;
  url?: string;
  path?: number[][];
  link?: string;
  tracking?: number;
  leading?: number;
  flipX?: boolean;
  flipY?: boolean;
  stroke?: string;
  strokeWidth?: number;
  blend?: string;
  shadow?: boolean;
  gradient?: string;
  secondary?: string;
  component?: boolean;
  instance?: string;
  composite?: string;
  autoLayout?: boolean;
  thread?: string;
  fit?: boolean;
  replies?: string[];
  resolved?: boolean;
};
export type Board = {
  id: string;
  name: string;
  w: number;
  h: number;
  fill: string;
  layers: Layer[];
  notes: string;
  seconds: number;
};
export const inks = ["#1e1c31", "#605ce4", "#edeaff", "#fcfaf6", "#caefe1", "#ff8967"];
export const inkNames = ["Ink", "Indigo", "Lavender", "Surface", "Mint", "Coral"];
const paper = "#fbfaf7",
  ink = inks[0],
  purple = inks[1],
  stone = "#636079";
export function layer(
  kind: Kind,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  extra: Partial<Layer> = {},
): Layer {
  return { kind, name, x, y, w, h, color, id: crypto.randomUUID(), ...extra };
}
export function board(
  name: string,
  w: number,
  h: number,
  fill: string,
  layers: Layer[] = [],
): Board {
  return { id: crypto.randomUUID(), name, w, h, fill, layers, notes: "", seconds: 5 };
}
export function box(
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  radius = 0,
  name = "Rectangle",
) {
  return layer("Rectangle", name, x, y, w, h, color, { radius });
}
export function label(
  text: string,
  x: number,
  y: number,
  size = 12,
  color = ink,
  bold = false,
  extra: Partial<Layer> = {},
) {
  const lines = text.split("\n");
  return layer(
    "Text",
    lines[0].slice(0, 28),
    x,
    y,
    Math.max(...lines.map((l) => l.length)) * size * 0.59,
    lines.length * size * 1.16,
    color,
    { text, size, bold, ...extra },
  );
}
export function group(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  children: Layer[],
  color = "#ffffff",
  radius = 0,
) {
  return layer("Frame", name, x, y, w, h, color, { children, radius });
}
export function clone(l: Layer): Layer {
  return { ...l, id: crypto.randomUUID(), children: l.children?.map(clone) };
}
export function flatten(items: Layer[]): Layer[] {
  return items.flatMap((l) => [l, ...flatten(l.children || [])]);
}
export function updateLayers(items: Layer[], id: string, apply: (l: Layer) => Layer[]): Layer[] {
  return items.flatMap((l) =>
    l.id === id
      ? apply(l)
      : l.children
        ? [{ ...l, children: updateLayers(l.children, id, apply) }]
        : [l],
  );
}
export const templates = [
  ["Summer launch deck", "Ship your\nnext site\nthis week.", "#f5f3e9", "#263f35", "Campaigns"],
  ["Block of the week", "Pricing,\nperfected.", "#eee8d9", "#2b372d", "Sales"],
  ["Admin is here", "Ship admin\nfaster.", "#ddff67", "#141118", "Sales"],
  ["Fresh blocks weekly", "Fresh blocks\nevery week.", "#ed7051", "#211c19", "Social"],
  ["Built on shadcn/ui", "BUILT ON\nshadcn/ui.", "#ede9fd", "#452c8e", "Social"],
  ["Ship it Friday", "Ship it\nFriday.", "#101613", "#ffffff", "Campaigns"],
];

export function socialBoard(i = 0) {
  const [name, headline, background, green] = templates[i];
  return board(i === 0 ? "Ship your next site" : name, 1200, 675, background, [
    layer("Art", "Product mockup", 590, 0, 610, 675, "#f1efe9", {
      text: i === 0 || i === 5 ? "Laptop" : "Promo " + i,
    }),
    label("STUDIO   /   SUMMER DROP", 66, 55, 15, green, false, { tracking: 3 }),
    box(68, 493, 54, 2, green),
    label(
      "1,000+ blocks for your next site.\nCopy, paste, and make them yours.",
      68,
      516,
      20,
      green,
      false,
      { leading: 1.52, opacity: 82 },
    ),
    label("DESIGN STUDIO   /   SUMMER 2026", 68, 633, 12, green, false, { tracking: 2 }),
    label(headline, 65, 172, 70, green, i === 2, {
      font: i === 2 || i === 4 ? "Arial" : "Georgia",
      leading: 1.02,
      w: 520,
      h: 276,
      tracking: -2,
      italic: i === 5,
    }),
  ]);
}

function social() {
  const b = socialBoard();
  const second = board("Copy, paste, ship", 1200, 675, b.fill, [
    layer("Art", "Laptop", 0, 0, 544, 675, paper, { text: "Laptop" }),
    label("Copy, paste,\nship.", 616, 123, 70, "#263f35", false, { font: "Georgia" }),
    label("Start with a simple layout.\nAdd your voice and colors.", 616, 440, 23, "#263f35"),
  ]);
  const third = board("Make it yours", 1200, 675, "#263f35", [
    label("Start with blocks.\nMake it yours.", 80, 143, 78, paper, false, { font: "Georgia" }),
    label("DESIGN STUDIO   /   2026", 80, 590, 14, paper, false, { tracking: 3 }),
  ]);
  return [b, second, third];
}

function journal() {
  const bg = "#f4f2e8",
    text = "#364332",
    serif = { font: "Georgia", leading: 1.04, tracking: -2 };
  const art = layer("Art", "Courtyard facade", 0, 0, 600, 846, bg, { text: "Courtyard" });
  const tag = (s: string, y: number, c = text) => label(s, 40, y, 8, c, true, { tracking: 1.6 });
  const title = (s: string, y: number, c = text) => label(s, 37, y, 65, c, false, serif);
  const caption = (s: string, y: number) =>
    label(s, 40, y, 20, "#617151", false, { font: "Georgia", leading: 1.33 });
  const body = (s: string, x: number, y: number) =>
    label(s, x, y, 13, text, false, {
      font: "Georgia",
      leading: 1.39,
      w: 241,
      h: 205,
      name: "Text column",
    });
  const a =
    "Each project needs a strong starting\npoint. A simple grid gives us a way\nto make room for the details and\nnotice where an edge or a line\ncan do more of the work.\n\nBegin with the space around the\nwords, then place a few objects\nwith a clear relation to one another.";
  const b =
    "A good design system leaves space\nfor the unexpected. It welcomes\nthe little differences that make\na set of parts feel like a whole.\n\nTake time to edit the sequence,\nthe rhythm and the size of the\nspaces between them.";
  const strip = layer("Art", "Arch detail", 40, 650, 520, 124, bg, { text: "Strip" });
  return [
    board("Cover", 600, 846, bg, [
      clone(art),
      title("Blocks.", 55, paper),
      tag("THE DESIGN ISSUE   /   VOL. 1", 800, paper),
    ]),
    board("A place to begin", 600, 846, bg, [
      art,
      tag("DESIGN STUDIO   /   SYSTEMS", 31, paper),
      title("A place\nto begin.", 623, paper),
      label("A study of light, shadow and the spaces between.", 40, 784, 11, paper, false, {
        italic: true,
        font: "Georgia",
      }),
      tag("02", 819, paper),
    ]),
    board("Less effort", 600, 846, bg, [
      tag("PATTERNS   /   THE CONSIDERED INTERFACE", 35),
      box(40, 70, 520, 1, "#afafa1"),
      title("Less effort.\nMore intent.", 94),
      caption("Start with a considered foundation.\nMake every detail your own.", 287),
      box(40, 373, 53, 1, "#9f9e8c"),
      tag("             THE DESIGN JOURNAL", 367),
      body(a, 40, 415),
      body(b, 307, 415),
      strip,
      tag("01  /  LIGHT ACROSS THE COURTYARD", 787),
      tag("03", 818),
    ]),
    board("Built to belong", 600, 846, bg, [
      tag("SYSTEMS   /   SPACES", 39),
      title("Built to\nbelong.", 104),
      { ...clone(strip), y: 310, h: 326 },
      caption("Notice what happens at the edges.", 683),
      tag("04", 818),
    ]),
    board("A better starting point", 600, 846, bg, [
      tag("ESSAY   /   FORM AND SPACE", 39),
      title("A better\nstarting point.", 100),
      body(b, 40, 336),
      body(a, 305, 336),
      caption("The shape of things to come.", 655),
      tag("05", 818),
    ]),
    board("Back cover", 600, 846, text, [
      title("Blocks.", 60, paper),
      caption("Until next time.", 593),
      tag("STUDIO   /   2026", 796, paper),
    ]),
  ];
}

function chart(
  x: number,
  y: number,
  w: number,
  h: number,
  series: "paired" | "single" | "stack",
  color: string,
  amount: number,
) {
  const bars: Layer[] = [];
  const ratio = w / amount;
  for (let i = 0; i < amount; i++) {
    const value = h * (0.46 + ((i * 53) % 97) / 340 + (i / amount) * 0.24);
    const left = i * ratio;
    if (series === "stack") {
      const colors = ["#91c4ff", "#5895f8", "#406bec", "#2146d7"];
      const total = h * (0.7 + (i / amount) * 0.27);
      colors.forEach((c, j) =>
        bars.push(
          box(
            x + left,
            y + h - total * [0.55, 0.7, 0.87, 1][j],
            ratio * 0.52,
            total * [0.55, 0.15, 0.17, 0.13][j],
            c,
            1.5,
            "Channel " + j,
          ),
        ),
      );
    } else if (series === "paired") {
      bars.push(box(x + left, y + h - value, ratio * 0.37, value, color, 2, "Current month"));
      bars.push(
        box(
          x + left + ratio * 0.44,
          y + h - value * 0.85,
          ratio * 0.37,
          value * 0.85,
          "#9fcbff",
          2,
          "Prior month",
        ),
      );
    } else bars.push(box(x + left, y + h - value, ratio * 0.5, value, color, 1.5, "Data point"));
  }
  return bars;
}
function dashboard(project = false) {
  const blue = project ? "#8554e6" : "#4286ff";
  const name = project ? "Projects" : "Ecommerce App";
  const metrics = project
    ? ["Open tasks", "Completed", "Issues", "In progress"]
    : ["Monthly revenue", "Orders fulfilled", "New customers", "Refunds issued"];
  const sidebar = [
    "Dashboard",
    "Products",
    "Orders",
    "Customers",
    "Shipments",
    "Projects",
    "Teams",
    "Settings",
  ];
  const gray = "#74747e";
  const panel = (title: string, x: number, y: number, w: number, h: number, children: Layer[]) =>
    group(
      title,
      x,
      y,
      w,
      h,
      [label(title, 19, 16, 13, "#161619", true), ...children],
      "#ffffff",
      10,
    );
  const root: Layer[] = [
    group(
      "Navigation",
      0,
      0,
      189,
      900,
      [
        label("◉  Workspaces", 18, 24, 14, ink, true),
        box(9, 93, 171, 30, "#f1f2f5", 5),
        ...sidebar.map((s, i) => label(s, 25, 102 + i * 39, 12, i === 0 ? ink : gray, i === 0)),
      ],
      "#fafafa",
    ),
    label(name, 216, 24, 14, ink, true),
    box(0, 66, 1200, 1, "#e7e7ea"),
    box(1024, 18, 151, 32, "#f6f6f6", 6),
    label("Default theme", 1047, 26, 12, "#333333"),
    group(
      "Metrics",
      214,
      88,
      960,
      153,
      metrics.flatMap((m, i) => {
        const x = 20 + i * 238;
        return [
          label(m, x, 20, 12, gray),
          label(
            ["$148,230.00", "18,452", "4,120", "$9,821.00"][i] + " previous month",
            x,
            44,
            11,
            gray,
          ),
          label(
            (project
              ? ["187", "352", "39", "84"]
              : ["$189,540.75", "21,847", "4,975", "$8,473.00"])[i],
            x,
            73,
            25,
            "#171717",
            true,
          ),
          label(
            ["+27.9%", "+18.4%", "+20.8%", "−13.7%"][i] + "   vs last month",
            x,
            115,
            11,
            i === 3 ? "#ef4444" : "#199270",
          ),
        ];
      }),
      "#ffffff",
      10,
    ),
    panel(project ? "Activity" : "Total Revenue", 214, 263, 585, 338, [
      label(project ? "1,280" : "$633,000.00", 19, 61, 26, ink, true),
      label("THIS YEAR VS LAST YEAR", 19, 95, 10, gray),
      ...[0, 1, 2, 3].map((n) => box(45, 143 + 45 * n, 520, 1, "#e6e6eb")),
      ...chart(54, 125, 516, 171, "paired", blue, 12),
      ..."Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec"
        .split(" ")
        .map((m, i) => label(m, 55 + 43 * i, 316, 9, gray)),
    ]),
    panel("Revenue by Channel", 817, 263, 357, 338, [
      ...["Online", "In-store", "Wholesale", "Marketplace"].flatMap((s, i) => [
        box(18 + (i % 2) * 151, 64 + Math.floor(i / 2) * 22, 7, 7, blue, 3),
        label(s, 30 + (i % 2) * 151, 62 + Math.floor(i / 2) * 22, 10, gray),
      ]),
      ...chart(19, 127, 311, 166, "stack", blue, 6),
      ..."Jan Feb Mar Apr May Jun".split(" ").map((m, i) => label(m, 19 + i * 52, 315, 9, gray)),
    ]),
    ...["Average Order Value", "Average Sales"].map((t, i) =>
      panel(t, 214 + 326 * i, 623, 307, 247, [
        label(i ? "837" : "$959.00", 19, 50, 22, ink, true),
        ...chart(18, 91, 273, 108, "single", i ? blue : "#94c5ff", 16),
        label("Last 28 days", 18, 222, 11, gray),
      ]),
    ),
    panel("Product Categories", 868, 623, 306, 247, [
      label("Electronics 38%", 19, 50, 19, ink, true),
      ...["Electronics", "Clothing", "Home & Garden", "Sports"].flatMap((s, i) => [
        label(s, 18, 90 + i * 33, 11, gray),
        box(150, 90 + i * 33, 97 - 19 * i, 9, ["#94c5ff", "#5595fa", "#4067ea", "#2045d4"][i], 4),
        label(["38%", "27%", "21%", "14%"][i], 253, 90 + i * 33, 10, gray),
      ]),
    ]),
  ];
  return group(name, 0, 0, 1200, 900, root, "#fdfdfd", 9);
}

function marketing(isPricing: boolean) {
  const nav = [
    label("▪ Workspaces", 18, 8, 4, ink, true),
    label("Blocks       Admin Kit       Pricing       Journal", 101, 8, 3, ink, true),
    box(220, 6, 32, 8, purple, 2),
    label("Get started →", 224, 8, 3, "#ffffff"),
  ];
  if (isPricing)
    return [
      ...nav,
      label("Simple plans for every team", 55, 30, 10, ink, true),
      label(
        "One payment, ongoing updates. Use these components in your projects.",
        59,
        46,
        3.7,
        stone,
      ),
      ...["Free", "Pro", "Team"].map((n, i) =>
        group(
          n,
          17 + 80 * i,
          58,
          74,
          92,
          [
            label(n, 5, 5, 4),
            label(["$0", "$149", "$399"][i], 5, 14, 12, ink, true),
            label("For your projects", 5, 30, 3, stone),
            label(
              "✓  Component library\n✓  Design templates\n✓  Community\n✓  Product updates",
              6,
              38,
              3.5,
              ink,
              false,
              { leading: 1.5 },
            ),
            box(5, 78, 63, 10, i === 1 ? purple : paper, 2),
            label("Get " + n + "  →", 24, 81, 3, i === 1 ? "#ffffff" : ink),
          ],
          "#ffffff",
          3,
        ),
      ),
      box(17, 158, 231, 22, "#141321", 3),
      label(
        "1,000+                       64                          12k                        4.9",
        29,
        165,
        6,
        paper,
        true,
      ),
    ];
  return [
    ...nav,
    box(20, 39, 62, 4, inks[2], 2),
    label("Admin screens,\nready to ship.", 18, 48, 13, ink, true),
    label(
      "Explore thoughtfully crafted dashboards and\nproduction-ready tools for your next product.",
      18,
      84,
      4,
      stone,
    ),
    box(18, 105, 31, 8, purple, 2),
    label("Browse →", 21, 107, 3, paper),
    label("See the admin kit →", 58, 107, 3, ink, true),
    layer("Ellipse", "Glow", 155, 34, 89, 83, "#edecfa"),
    group(
      "Release note",
      169,
      49,
      68,
      45,
      [
        label("Admin Kit 2.5", 6, 7, 6, ink, true),
        label("✓  Dashboard\n✓  Projects\n✓  Design system", 6, 20, 4, stone),
      ],
      "#ffffff",
      4,
    ),
    box(214, 83, 31, 24, "#f4e5a2", 2),
    layer("Ellipse", "Mint accent", 143, 91, 19, 19, inks[4]),
    ...["Copy, paste, ship", "Fully customizable", "Crafted for teams"].map((s, i) =>
      group(
        s,
        18 + i * 80,
        139,
        75,
        34,
        [
          box(5, 6, 6, 6, inks[2], 3),
          label(s, 4, 15, 4, ink, true),
          label("Open blocks for your next project.", 4, 24, 3.5, stone),
        ],
        "#ffffff",
        2,
      ),
    ),
  ];
}
function miniature(admin: boolean) {
  return [
    box(0, 0, 45, 191, admin ? "#171525" : paper),
    label("◉ Studio", 5, 6, 4, admin ? paper : ink, true),
    label(
      "Dashboard\nBlocks\nProducts\nOrders\nReviews\nProfile\nAccount",
      6,
      23,
      4,
      admin ? paper : ink,
      false,
      { leading: 2 },
    ),
    label(admin ? "Dashboard" : "Block library", 54, 10, 7, ink, true),
    ...(admin
      ? [
          ...["$48,200", "1,284", "3.4%", "37"].map((s, i) =>
            group(s, 53 + i * 53, 22, 48, 23, [label("Total", 3, 3, 4, stone), label(s, 3, 11, 6)]),
          ),
          ...chart(53, 57, 147, 42, "single", purple, 14),
          layer("Ellipse", "Sales", 212, 56, 30, 30, purple),
          layer("Ellipse", "Donut", 217, 61, 20, 20, "#ffffff"),
          ...Array.from({ length: 8 }, (_, i) =>
            label(
              "INV-0" +
                i +
                "                Customer                Paid                     $159                       Card",
              54,
              112 + i * 9,
              4,
              stone,
            ),
          ),
        ]
      : Array.from({ length: 6 }, (_, i) =>
          group(
            "Preview " + i,
            54 + (i % 3) * 70,
            33 + Math.floor(i / 3) * 73,
            64,
            65,
            [
              ...(i % 3 === 1
                ? chart(5, 7, 53, 38, "single", purple, 8)
                : [
                    box(8, 6, 42, 5, ink, 1),
                    box(13, 14, 33, 3, purple, 1),
                    box(8, 22, 49, 21, inks[2]),
                  ]),
              label("Layout " + (i + 1), 5, 53, 4, ink, true),
            ],
            "#ffffff",
            3,
          ),
        )),
  ];
}
function website() {
  const frames = ["Landing", "Pricing", "Blocks", "Admin dashboard", "Sign in", "Menu"];
  const layers: Layer[] = [];
  frames.slice(0, 4).forEach((n, i) => {
    const x = (i % 2) * 312,
      y = 48 + Math.floor(i / 2) * 259;
    layers.push(
      label("Desktop · " + n, x, y - 17, 11, stone),
      group(
        "Desktop · " + n,
        x,
        y,
        278,
        198,
        i < 2 ? marketing(!!i) : miniature(i === 3),
        i < 2 ? paper : "#f4f4f9",
      ),
    );
  });
  frames.forEach((n, i) => {
    const x = i * 103,
      light = i > 0 && i < 5,
      c = light ? ink : paper;
    layers.push(
      label("Mobile · " + n.slice(0, 1) + "…", x, 547, 11, stone),
      group(
        "Mobile · " + n,
        x,
        565,
        75,
        162,
        [
          label("▪ Studio", 5, 5, 4, c, true),
          label(
            [
              "Admin screens,\nready to ship.",
              "Simple pricing",
              "Block library",
              "Dashboard",
              "Welcome back",
              "Blocks",
            ][i],
            5,
            18,
            7,
            c,
            true,
          ),
          ...(i === 3 || i === 2
            ? chart(6, 33, 64, 42, "single", purple, 11)
            : [
                label("Useful building blocks\nfor every team.", 5, 42, 4, c),
                box(5, 60, 65, 8, purple, 1),
              ]),
          ...[0, 1, 2].flatMap((k) => [
            box(5, 80 + k * 27, 65, 24, light ? "#efeff4" : "#232135", 3),
            label(["Features", "Projects", "Design"][k], 9, 87 + k * 27, 4, c, true),
          ]),
        ],
        light ? paper : "#151423",
      ),
    );
  });
  ["Marketing site", "Block library and admin kit", "Mobile"].forEach((section, i) => {
    layers.push(label(section, 0, i * 259, 12, ink, true));
  });
  layers.push(
    layer("Comment", "AK", 137, 71, 27, 27, "#762afe", {
      text: "Can we increase the headline spacing?",
      replies: ["The heading has more room now."],
    }),
    layer("Comment", "AK", 539, 102, 27, 27, "#762afe", {
      text: "Can we make the middle plan stand out?",
    }),
    layer("Comment", "JL", 62, 607, 27, 27, "#762afe", { text: "Review the narrow layout." }),
  );
  return layers;
}
function palette() {
  return [
    label("Color styles", 35, 35, 28, ink, true),
    ...inks.flatMap((color, i) => [
      box(34 + (i % 3) * 179, 105 + Math.floor(i / 3) * 200, 167, 152, color, 11),
      label(inkNames[i], 34 + (i % 3) * 179, 265 + Math.floor(i / 3) * 200, 13),
    ]),
    label("Typography", 35, 528, 28, ink, true),
    label("Display   Heading   Body", 35, 591, 32, ink),
  ];
}
export function initialDesign(slug: string) {
  const studio = slug === "design-studio",
    ui = slug === "interface-design";
  let pages: Board[];
  if (studio)
    pages = [
      board("Website", 590, 732, "#f0eff4", website()),
      board("Components", 590, 732, "#f0eff4", palette()),
      board("Onboarding", 590, 732, "#f0eff4", [
        group("Welcome", 60, 184, 444, 242, [
          label("Welcome to Studio", 45, 43, 26, ink, true),
          label("Choose a template and make it your own.", 45, 105, 16),
          box(45, 161, 147, 38, purple, 7),
          label("Get started", 73, 171, 16, paper),
        ]),
      ]),
    ];
  else if (ui)
    pages = [
      board("Ecommerce · Dashboard 1", 1200, 900, "#ffffff", [dashboard()]),
      board("Projects · Dashboard 1", 1200, 900, "#ffffff", [dashboard(true)]),
      board("Design system", 590, 732, "#ffffff", palette()),
      board("Theme library", 590, 732, "#f5f3ff", palette()),
    ];
  else if (slug === "social-design") pages = social();
  else pages = journal();
  const names: Record<string, string> = {
    "design-studio": "Shadcnblocks · Website refresh",
    "interface-design": "Shadcnblocks · Application dashboards",
    "social-design": "Summer launch deck",
    "editorial-layout": "Blocks — The Design Issue",
  };
  return {
    pages,
    title: names[slug],
    styles: inks.slice(),
    typography: ["Display", "Heading", "Body", "Caption"],
    shadow: true,
    spacing: 16,
    radius: 8,
  };
}
