export const palette = [
  "#191920",
  "#2563eb",
  "#0d9488",
  "#e55024",
  "#a855f7",
  "#eab308",
  "#ffffff",
];
export type Kind =
  | "text"
  | "rectangle"
  | "ellipse"
  | "chart"
  | "donut"
  | "line"
  | "table"
  | "image"
  | "laptop"
  | "stroke";
export type Effect =
  | "None"
  | "Fade"
  | "Fly In"
  | "Zoom"
  | "Push"
  | "Wipe"
  | "Split"
  | "Cover"
  | "Appear";
export interface Piece {
  id: string;
  kind: Kind;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  color: string;
  size: number;
  font?: string;
  tracking?: number;
  bold?: boolean;
  italic?: boolean;
  under?: boolean;
  strike?: boolean;
  align?: "start" | "middle" | "end";
  highlight?: string;
  spacing?: number;
  line?: string;
  radius?: number;
  angle?: number;
  effect?: Effect;
  points?: [number, number][];
  data?: number[][];
  labels?: string[];
  legend?: string[];
  opacity?: number;
  shape?: string;
  plot?: string;
  flipX?: boolean;
  flipY?: boolean;
  hidden?: boolean;
  duration?: number;
  delay?: number;
}
export interface Slide {
  id: string;
  items: Piece[];
  notes: string;
  comments: string[];
  hidden: boolean;
  fill: string;
  transition: Effect;
  duration?: number;
  advance?: number;
  footer?: string;
  number?: boolean;
}
export interface Deck {
  name: string;
  slides: Slide[];
}
export const uid = () => crypto.randomUUID();
export function piece(
  kind: Kind,
  x: number,
  y: number,
  w: number,
  h: number,
  text = "",
  color = "#19191d",
  size = 20,
): Piece {
  return { id: uid(), kind, x, y, w, h, text, color, size };
}
export function page(items: Piece[], notes = "", fill = "#ffffff"): Slide {
  return { id: uid(), items, notes, fill, hidden: false, comments: [], transition: "None" };
}
export const titleOf = (slide: Slide) =>
  slide.items.find((o) => o.kind === "text")?.text.replaceAll("\n", " ") || "Untitled slide";
function words(
  x: number,
  y: number,
  width: number,
  text: string,
  size: number,
  bold = false,
  color = "#19191d",
  align: Piece["align"] = "start",
): Piece {
  return {
    ...piece(
      "text",
      x,
      y,
      width,
      Math.round((text.split("\n").length + 0.1) * 1.17 * size),
      text,
      color,
      size,
    ),
    bold,
    align,
  };
}
export function chart(x: number, y: number, w: number, h: number): Piece {
  return {
    ...piece("chart", x, y, w, h, "Licences sold per launch week", "#2563eb", 22),
    labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
    legend: ["2.4 launch", "2.5 launch"],
    data: [
      [842, 705, 588, 513],
      [1412, 1086, 782, 619],
    ],
  };
}
function deck(): Deck {
  const subtitle = (text: string) => words(64, 264, 1100, text, 25, false, "#555460");
  const controls = ["Discover", "Compose", "Make it yours"].flatMap((name, i) => {
    const x = 64 + i * 390;
    return [
      piece("rectangle", x, 346, 370, 245, "", "#f1f1ef"),
      words(x + 26, 373, 315, "0" + (i + 1), 18),
      words(x + 26, 433, 315, name, 31, true),
      words(
        x + 26,
        500,
        315,
        [
          "Browse a collection of\nworking screens.",
          "Connect pages in one\nshared workspace.",
          "Adjust the details to\nfit your product.",
        ][i],
        21,
      ),
    ];
  });
  const intro = (text: string) => words(64, 106, 1120, text, 57, true);
  return {
    name: "Introducing Shadcnblocks",
    slides: [
      page(
        [
          words(64, 196, 740, "Shadcnblocks.\nBuild with a head start.", 64, true),
          words(
            64,
            400,
            740,
            "Ready-made blocks for React, shadcn/ui and Tailwind CSS.",
            25,
            false,
            "#535361",
          ),
          piece("laptop", 812, 140, 402, 444, "/previews/database-studio.webp"),
          words(64, 607, 560, "Product introduction · November 2026", 17, false, "#656571"),
        ],
        "Begin with a recognizable product screen. Show the parts the team can adapt.",
      ),
      page(
        [
          intro("From a blank page\nto a working product."),
          subtitle("Pick a strong starting point and refine each part."),
          ...controls,
        ],
        "Walk through one example with the audience.",
      ),
      page(
        [
          words(550, 100, 680, "Blocks. Templates.\nAn application toolkit.", 47, true),
          words(550, 244, 675, "Cover each part of the customer journey.", 22),
          piece("rectangle", 64, 105, 430, 460, "", "#2f30ef"),
          piece("image", 88, 155, 380, 330, "/previews/interface-design.webp"),
          ...["Marketing", "Applications", "Commerce"].flatMap((name, i) => [
            words(550, 323 + i * 96, 205, name, 25, true),
            words(
              753,
              326 + i * 96,
              480,
              [
                "Landing pages and pricing.",
                "Dashboards and editors.",
                "Storefront and order management.",
              ][i],
              21,
            ),
          ]),
        ],
        "Invite teams to explore an editor.",
      ),
      page(
        [
          intro("2,636 blocks,\nand 432 more since May."),
          {
            ...chart(65, 292, 780, 315),
            text: "New blocks by month",
            labels: ["Jun", "Jul", "Aug", "Sep", "Oct"],
            data: [[83, 74, 87, 99, 89]],
            legend: [],
            color: "#19191d",
          },
          ...["2,636", "130+", "219"].flatMap((name, i) => [
            words(909, 285 + i * 115, 240, name, 40, true),
            words(
              909,
              343 + i * 115,
              300,
              ["available blocks", "categories", "application pages"][i],
              19,
            ),
          ]),
        ],
        "Call out steady month-over-month growth.",
      ),
      page(
        [
          intro("Less setup.\nMore making."),
          subtitle("Keep the workflow you already know."),
          ...[
            "Select a starting screen",
            "Bring it into your project",
            "Review it with your team",
          ].flatMap((name, i) => [
            words(66, 353 + i * 88, 1120, "0" + (i + 1) + "    " + name, 27, true),
            piece("rectangle", 66, 412 + i * 88, 1120, 2, "", "#e2e2e2"),
          ]),
        ],
        "Explain how the source fits into a project.",
      ),
      page(
        [
          words(64, 240, 512, "Your next project.\nStarts with a block.", 52, true, "#ffffff"),
          words(
            64,
            459,
            500,
            "Explore the full collection\nat shadcnblocks.com.",
            24,
            false,
            "#ccccda",
          ),
          piece("laptop", 630, 90, 600, 540, "/previews/knowledge-pages.webp"),
        ],
        "Finish with a live demonstration.",
        "#101117",
      ),
    ],
  };
}
function studioDeck(): Deck {
  const heading = (text: string) => ({
    ...words(86, 64, 1140, text, 53, false, "#202429"),
    font: "Inter, Arial, sans-serif",
    tracking: 2.1,
  });
  const body = (text: string, x = 90, y = 206, w = 1110) =>
    words(x, y, w, text, 30, false, "#272c39");
  const bullets = (lines: string[]) => lines.map((name, i) => body("•  " + name, 93, 181 + i * 62));
  const highlight = { ...piece("rectangle", 880, 230, 320, 300, "", "#f0f4f9"), radius: 48 };
  const review = page(
    [
      heading("2.5 outsold the 2.4 launch in every week"),
      chart(82, 169, 746, 478),
      highlight,
      words(880, 269, 320, "+47%", 78, true, "#2563eb", "middle"),
      words(
        884,
        364,
        312,
        "against the 2.4 launch\n3,899 licences in 30\ndays, 22% above the\n3,200 target.",
        24,
        false,
        "#20242a",
        "middle",
      ),
    ],
    "Lead with growth of 47%. Week one was the peak, and the fourth week still finished 106 licences ahead.",
  );
  review.items[1].effect = "Fade";
  const releases = [
    "2.5.1   Nov 3",
    "2.5.2   Nov 17",
    "2.5.3   Dec 1",
    "2.5.4   Dec 15",
    "2.6   Jan 12",
  ];
  const table = (x: number, y: number, w: number, h: number, data: string) =>
    piece("table", x, y, w, h, data, "#273344", 20);
  const slides = [
    page(
      [
        words(48, 253, 1184, "Admin Kit 2.5 launch review", 69, false, "#1e2330", "middle"),
        words(
          48,
          363,
          1184,
          "Shadcnblocks · Results through October 31, 2026",
          29,
          false,
          "#344259",
          "middle",
        ),
        piece("image", 615, 110, 50, 50, "/mark.svg"),
      ],
      "Review the first month together.",
    ),
    page(
      [
        heading("Today"),
        ...bullets([
          "The first 30 days of sales",
          "Highlights from 2.5",
          "    –  Workspaces, navigation and theming",
          "Growth of the block library",
          "Release calendar and owners",
        ]),
      ],
      "Agree on the topics before beginning.",
    ),
    review,
    page([
      heading("Premium upgrades drove 41% of revenue"),
      {
        ...piece("donut", 75, 175, 405, 365, "Revenue by plan", "#2563eb"),
        data: [[25, 26, 8, 41]],
        labels: ["Pro", "Premium", "Elite", "Upgrades"],
      },
      table(
        524,
        169,
        676,
        300,
        "Plan|Price|Licences|Revenue\nPro|$149|1,184|$176,416\nPremium|$299|612|$182,988\nElite|$399|143|$57,057\nUpgrades|$150|1,960|$294,000\nTotal||3,899|$710,461",
      ),
      words(
        524,
        510,
        680,
        "Premium and Elite include the full collection of\napplication screens.",
        24,
      ),
    ]),
    page([
      heading("Highlights from 2.5"),
      piece("image", 88, 178, 687, 420, "/previews/word-processor.webp"),
      words(
        813,
        195,
        410,
        "•  Editors for five disciplines\n\n•  A shared header and menus\n\n•  A smaller theme palette\n\n•  Consistent chart colors",
        25,
      ),
    ]),
    page([
      heading("The library and the Admin Kit"),
      words(90, 159, 490, "Block library", 36, true),
      words(642, 159, 520, "Admin Kit", 36, true),
      body(
        "•  2,636 reusable blocks\n•  Install with the CLI\n•  Three UI frameworks\n•  For marketing sites",
        90,
        252,
        535,
      ),
      body(
        "•  219 application screens\n•  React 19 and Tailwind 4\n•  Multiple themes\n•  For signed-in customers",
        642,
        252,
        555,
      ),
    ]),
    page([
      heading("2,636 blocks in the October library"),
      {
        ...chart(64, 210, 555, 336),
        kind: "line",
        text: "Items in the library",
        data: [[2204, 2287, 2361, 2448, 2547, 2636]],
        labels: ["May", "Jun", "Jul", "Aug", "Sep", "Oct"],
        legend: [],
      },
      {
        ...chart(663, 210, 550, 336),
        text: "Largest categories",
        data: [[334, 292, 145, 128, 127]],
        labels: ["Feature", "Hero", "Pattern", "Blog", "Gallery"],
        legend: [],
      },
    ]),
    page([
      heading("Four steps to release"),
      ...["Freeze", "Review", "Publish", "Announce"].flatMap((label, i) => [
        { ...piece("rectangle", 82 + i * 287, 268, 261, 110, "", "#2563eb"), radius: 12 },
        words(82 + i * 287, 298, 261, label, 36, true, "#ffffff", "middle"),
        words(
          82 + i * 287,
          420,
          261,
          ["Thursday · Lena", "Friday · Aiko", "Monday · Tomás", "Tuesday · Marcus"][i],
          23,
          false,
          "#273344",
          "middle",
        ),
      ]),
    ]),
    page([
      heading("The next five releases"),
      table(
        90,
        180,
        1100,
        345,
        "Release|Date|Focus|Owner|Stage\n2.5.1|Nov 3|Upgrade guide|Owen|Review\n2.5.2|Nov 17|Tables|Tomás|In progress\n2.5.3|Dec 1|Design files|Aiko|Planning\n2.5.4|Dec 15|CLI docs|Marcus|Planning\n2.6|Jan 12|New editors|Lena|Scoping",
      ),
      body("Confirm release scope at the weekly freeze.", 92, 570),
    ]),
    page([
      heading("Dates through January"),
      ...releases.flatMap((name, i) => [
        piece("ellipse", 108, 197 + i * 83, 18, 18, "", "#2563eb"),
        body(name, 151, 186 + i * 83, 422),
        body(
          [
            "Publish upgrade guide",
            "Launch retrospective",
            "Release design files",
            "Open 2.6 beta",
            "Ship 2.6",
          ][i],
          565,
          186 + i * 83,
          532,
        ),
      ]),
    ]),
    page([
      heading("Next steps"),
      ...bullets([
        "Lena · Confirm the 2.6 scope.",
        "Owen · Review the upgrade guide.",
        "Tomás · Prepare the new table layouts.",
        "Aiko · Verify the design tokens.",
        "Marcus · Share the customer update.",
      ]),
    ]),
    page([
      words(80, 241, 1120, "Questions", 78, false, "#222736", "middle"),
      words(80, 370, 1120, "Add your notes to the launch review.", 34, false, "#344259", "middle"),
    ]),
    page([
      heading("Appendix · Application screens"),
      ...bullets([
        "AI chat · 80",
        "Payments · 36",
        "Ecommerce · 34",
        "Projects · 32",
        "Shell · 19",
        "Todo · 14",
        "Developers · 4",
      ]),
    ]),
  ];
  slides[0].transition = "Fade";
  slides[3].comments = ["Verify upgrade totals against the sales report."];
  slides[4].transition = "Fade";
  slides[12].hidden = true;
  return { name: "Admin Kit 2.5 launch review", slides };
}
export function initialDeck(studio: boolean) {
  return studio ? studioDeck() : deck();
}
export function makeSlide(layout: string): Slide {
  const header = words(88, 70, 1100, "Slide title", 54);
  if (layout === "Blank") return page([]);
  if (layout === "Title Slide" || layout === "Section Header")
    return page([
      words(70, 265, 1140, "Slide title", 72, true, "#18181b", "middle"),
      words(70, 391, 1140, "Subtitle", 31, false, "#545467", "middle"),
    ]);
  if (layout === "Chart") return page([header, chart(160, 178, 905, 420)]);
  if (layout === "Title Only") return page([header]);
  if (layout === "Comparison")
    return page([
      header,
      ...[0, 1].flatMap((i) => [
        words(88 + i * 565, 194, 510, "Heading", 36, true),
        words(88 + i * 565, 270, 510, "Click to add text", 30),
      ]),
    ]);
  if (layout === "Content with Caption")
    return page([
      words(85, 145, 350, "Title", 48),
      words(85, 245, 350, "Caption", 24),
      words(486, 150, 700, "Click to add text", 30),
    ]);
  if (layout === "Two Content")
    return page([
      header,
      words(88, 210, 512, "First column", 30),
      words(650, 210, 512, "Second column", 30),
    ]);
  return page([header, words(88, 196, 1100, "Click to add text", 30)]);
}
