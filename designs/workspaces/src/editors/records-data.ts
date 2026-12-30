export const kinds = [
  "Text",
  "Number",
  "Checkbox",
  "Choice",
  "Person",
  "Date",
  "Tags",
  "Currency",
  "Percent",
  "Rating",
  "Link",
  "Preview",
  "Notes",
] as const;
export type Kind = (typeof kinds)[number];
export interface Field {
  name: string;
  kind: Kind;
  width: number;
  choices?: string[];
}
export interface Row {
  id: string;
  values: Record<string, string>;
}
export interface Table {
  name: string;
  fields: Field[];
  rows: Row[];
}
export function field(name: string, kind: Kind = "Text", width = 164, choices?: string[]): Field {
  return { name, kind, width, choices };
}
export function makeTable(name: string, fields: Field[], cells: (string | number)[][]): Table {
  return {
    name,
    fields,
    rows: cells.map((row, i) => ({
      id: "r" + (i + 1),
      values: Object.fromEntries(fields.map(({ name: key }, j) => [key, String(row[j] ?? "")])),
    })),
  };
}
const owners = [
  "Maya Chen",
  "Aiko Tanaka",
  "Daniel Okafor",
  "Lena Fischer",
  "Priya Nair",
  "Tomás Rivera",
];
const phases = ["Before day one", "First day", "First week", "First month"];
const stages = [
  "Qualification",
  "Evaluation",
  "Negotiation",
  "Contract",
  "Closed won",
  "Closed lost",
];
const statuses = ["Shipped", "Review", "Build", "Design", "Backlog"];
const categories = [
  "Documents & Notes",
  "Sheets & Datatables",
  "Design & Illustration",
  "Media & Motion",
  "3D & Materials",
];
const versions = ["2.3", "2.4", "2.5", "2.6", "3.0"];
const person = (name: string) => field(name, "Person", 148, owners);
function date(md: number) {
  const year = md < 300 ? 2027 : 2026;
  return (
    year +
    "-" +
    String(Math.floor(md / 100)).padStart(2, "0") +
    "-" +
    String(md % 100).padStart(2, "0")
  );
}
function roadmap() {
  const people = makeTable(
    "People",
    [
      field("Name"),
      field("Role", "Choice", 135, ["Design", "Engineering", "Product"]),
      field("Capacity", "Number", 100),
      field("Email", "Text", 224),
    ],
    owners.map((owner, i) => [
      owner,
      ["Product", "Design", "Engineering", "Engineering", "Design", "Engineering"][i],
      [80, 90, 120, 60, 60, 120][i],
      owner.split(" ")[0].toLowerCase() + "@studio.example",
    ]),
  );
  const releases = makeTable(
    "Releases",
    [
      field("Release"),
      field("Ship date", "Date"),
      field("Status", "Choice", 130, ["Shipped", "In progress", "Planned"]),
      field("Theme", "Text", 250),
    ],
    [
      ["2.3", date(714), "Shipped", "Editors and canvases"],
      ["2.4", date(825), "Shipped", "Documents and audio"],
      ["2.5", date(1117), "In progress", "Workspaces and video"],
      ["2.6", date(1215), "Planned", "Sheets and datatables"],
      ["3.0", date(223), "Planned", "3D and materials"],
    ],
  );
  const specs: [string, number, number, number, number, number, number, number, number, string][] =
    [
      ["Word processor", 0, 0, 0, 1, 5, 13, 629, 807, "Rich text"],
      ["Document editor", 0, 0, 1, 1, 4, 8, 706, 811, "Rich text"],
      ["Collaborative document", 1, 0, 1, 2, 5, 13, 1005, 1105, "Rich text,Realtime"],
      ["Wiki editor", 0, 0, 3, 1, 3, 5, 713, 814, "Rich text"],
      ["Contract redlines", 0, 0, 4, 1, 3, 8, 720, 818, "Rich text"],
      ["Agreement preparation", 1, 0, 4, 2, 4, 8, 1012, 1109, "Rich text"],
      ["Knowledge pages", 2, 0, 3, 3, 4, 13, 1026, 1204, "Rich text"],
      ["PDF editor", 0, 0, 5, 1, 4, 13, 622, 821, "Canvas"],
      ["Sheets", 0, 1, 2, 0, 5, 21, 511, 703, "Grid"],
      ["Spreadsheet workbench", 2, 1, 2, 3, 3, 13, 1019, 1127, "Grid,Charts"],
      ["Database studio", 2, 1, 5, 3, 4, 21, 1012, 1208, "Grid"],
      ["Image studio", 0, 2, 0, 0, 5, 21, 427, 707, "Canvas,WebGL"],
      ["Design studio", 0, 2, 0, 0, 5, 21, 504, 708, "Canvas"],
      ["Illustration studio", 1, 2, 1, 2, 4, 13, 928, 1103, "Canvas"],
      ["Diagram studio", 0, 2, 3, 0, 3, 8, 525, 702, "Canvas"],
      ["Website editing", 0, 2, 4, 0, 4, 13, 518, 710, "Canvas"],
      ["Vector design", 1, 2, 1, 2, 3, 8, 1005, 1106, "Canvas"],
      ["Photo development", 1, 2, 5, 2, 5, 13, 921, 1104, "WebGL"],
      ["Whiteboard", 0, 2, 3, 0, 3, 8, 601, 709, "Canvas"],
      ["Drawing boards", 1, 2, 3, 2, 3, 8, 1012, 1110, "Canvas,Realtime"],
      ["Slide studio", 0, 2, 4, 1, 4, 13, 701, 820, "Canvas"],
      ["Motion design", 0, 3, 1, 1, 4, 13, 701, 824, "Canvas"],
      ["Video editing", 1, 3, 2, 2, 5, 21, 916, 1106, "Video"],
      ["Transcript editor", 1, 3, 2, 2, 4, 13, 1010, 1111, "Audio"],
      ["Short-form editor", 1, 3, 0, 2, 4, 13, 1011, 1112, "Video"],
      ["Review and approve", 1, 3, 4, 2, 4, 13, 1009, 1113, "Video"],
      ["Colour grading", 3, 3, 5, 2, 4, 13, 1012, 1114, "WebGL"],
      ["Audio editing", 0, 3, 2, 1, 4, 13, 707, 819, "Audio"],
      ["Music studio", 2, 3, 2, 3, 5, 21, 1020, 1211, "Audio"],
      ["Recording studio", 2, 3, 0, 3, 4, 13, 1014, 1130, "Video"],
      ["3D modeling", 2, 4, 5, 3, 5, 21, 1021, 1210, "WebGL"],
      ["3D editor", 2, 4, 5, 3, 5, 21, 1022, 1214, "WebGL"],
      ["Sculpting", 3, 4, 1, 4, 3, 21, 1201, 115, "WebGL"],
      ["Lighting studio", 3, 4, 1, 4, 4, 13, 1212, 122, "WebGL"],
      ["Radial scene", 4, 4, 3, 4, 2, 13, 1229, 205, "WebGL"],
      ["Terrain editor", 4, 4, 2, 4, 3, 21, 103, 212, "WebGL"],
      ["Game scene", 4, 4, 5, 4, 2, 21, 104, 219, "WebGL"],
    ];
  const screens = makeTable(
    "Screens",
    [
      field("Screen", "Text", 208),
      field("Preview", "Preview", 104),
      field("Status", "Choice", 112, statuses),
      field("Category", "Choice", 176, categories),
      person("Owner"),
      field("Release", "Link", 148, versions),
      field("Priority", "Rating", 116),
      field("Effort", "Number", 84),
      field("Start", "Date", 135),
      field("Due", "Date", 135),
      field("Tech", "Tags", 166),
      field("Pro", "Checkbox", 72),
      field("Bundle KB", "Number", 106),
      field("Ship date", "Date", 130),
      field("Feedback", "Number", 105),
      field("Votes", "Number", 88),
      field("Days left", "Number", 110),
      field("Health", "Choice", 120, ["Complete", "At risk", "On track"]),
      field("Notes", "Notes", 260),
      field("Docs", "Text", 228),
    ],
    specs.map(([name, s, c, o, v, p, e, start, due, tech]) => [
      name,
      name.toLowerCase().replaceAll(" ", "-"),
      statuses[s],
      categories[c],
      owners[o],
      versions[v],
      p,
      e,
      date(start),
      date(due),
      tech,
      s === 0 ? "1" : "",
      256 + e * 12,
      releases.rows[v].values["Ship date"],
      "",
      "",
      Math.max(0, Math.round((Date.parse(date(due)) - Date.UTC(2026, 10, 1)) / 86400000)),
      s === 0 ? "Complete" : s === 2 ? "At risk" : "On track",
      "",
      "",
    ]),
  );
  const feedback = makeTable(
    "Feedback",
    [
      field("Report", "Text", 320),
      field("Source", "Choice", 150, ["GitHub", "Client review", "Discord"]),
      field("Severity", "Choice", 120, ["High", "Medium", "Low"]),
      field("State", "Choice", 120, ["Open", "Triaged", "Fixed"]),
      field("Votes", "Number", 88),
      field(
        "Screen",
        "Link",
        215,
        specs.map((r) => r[0]),
      ),
    ],
    [
      ["Presence cursor delay", "GitHub", "Medium", "Triaged", 12, "Collaborative document"],
      ["Softer falloff for sculpt brushes", "Client review", "Medium", "Open", 13, "Sculpting"],
      ["Pin several columns together", "Discord", "Medium", "Triaged", 26, "Sheets"],
      ["More precise trim handles", "Client review", "High", "Open", 14, "Video editing"],
      ["Background exports pause", "GitHub", "High", "Triaged", 22, "Video editing"],
      ["Keep pauses when removing fillers", "Client review", "Low", "Open", 6, "Transcript editor"],
      ["Reindex corrected words", "GitHub", "Medium", "Fixed", 4, "Transcript editor"],
      ["Remember pivot inspector size", "GitHub", "Low", "Open", 3, "Spreadsheet workbench"],
      ["Add mixer sidechain support", "Discord", "Medium", "Open", 15, "Music studio"],
      ["Connector labels overlap", "GitHub", "Low", "Open", 5, "Diagram studio"],
      ["Support pressure for styluses", "Discord", "Low", "Fixed", 6, "Drawing boards"],
      ["Large masks affect brush latency", "Discord", "Medium", "Open", 10, "Image studio"],
      ["Rebuild missing waveforms", "Discord", "Medium", "Fixed", 9, "Short-form editor"],
      ["Remove clicks at transitions", "GitHub", "High", "Open", 8, "Recording studio"],
      [
        "Retain authors in pasted changes",
        "Client review",
        "High",
        "Open",
        16,
        "Contract redlines",
      ],
      ["Include themes in exported decks", "Client review", "Medium", "Fixed", 7, "Slide studio"],
      [
        "Improve PDF signature alignment",
        "Client review",
        "High",
        "Triaged",
        19,
        "Agreement preparation",
      ],
      ["Stack nearby comments", "Client review", "Low", "Open", 3, "Review and approve"],
      [
        "Confirm approval after corrections",
        "Client review",
        "Medium",
        "Fixed",
        8,
        "Review and approve",
      ],
      ["Add skin tone guide to scope", "Discord", "Low", "Fixed", 11, "Colour grading"],
      ["Offer keyboard adjustments for curves", "GitHub", "Medium", "Open", 7, "Colour grading"],
      ["Join named queries", "Client review", "High", "Open", 18, "Database studio"],
      ["Retain snapping after undo", "GitHub", "Medium", "Open", 9, "3D modeling"],
      ["Optimize shadow rendering", "Discord", "High", "Triaged", 21, "3D editor"],
    ],
  );
  for (const screen of screens.rows) {
    const attached = feedback.rows.filter((row) => row.values.Screen === screen.values.Screen);
    screen.values.Feedback = String(attached.length);
    screen.values.Votes = String(
      attached.reduce((sum, line) => sum + Number(line.values.Votes), 0),
    );
    if (screen.values.Screen === "Sheets") screen.values.Preview = "spreadsheet";
    if (screen.values.Screen === "Short-form editor") screen.values.Preview = "short-form";
    if (screen.values.Screen === "Review and approve") screen.values.Preview = "review";
  }
  return [screens, releases, people, feedback];
}
function sales() {
  const deals: [
    string,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number?,
    string?,
  ][] = [
    [
      "Northwind Studio",
      0,
      4,
      0,
      1002,
      6500,
      100,
      930,
      6750,
      "Annual package for the agency team.",
    ],
    ["Fernhill Analytics", 2, 4, 1, 1006, 7100, 100, 1005, 6890, "Annual plan with reporting."],
    ["Kestrel Health", 5, 5, 0, 1009, 8300, 0, 1001, 0, "Revisit next year."],
    ["Brightline Cabinets", 0, 2, 0, 1106, 3000, 10, 1028],
    ["Harbour & Pine", 3, 3, 0, 1109, 12500, 60, 1030, 0, "Legal review pending."],
    ["Gingerbread Labs", 1, 4, 1, 1019, 9500, 100, 1019, 9250],
    ["Nibelung Systems", 4, 4, 1, 1021, 10190, 100, 1021, 9890],
    ["Callisto Commerce", 4, 2, 0, 1113, 4500, 75, 1030],
    ["Quillmark", 4, 1, 0, 1116, 8000, 60, 1029],
    ["Hyden Ajenda", 2, 2, 0, 1117, 6200, 70, 1031],
    ["Cactus Castle Games", 0, 3, 1, 1119, 11250, 90, 1101],
    ["Lepht Aid", 0, 2, 0, 1119, 3000, 65, 1030],
    ["Chiron Farms", 3, 4, 1, 1024, 14000, 100, 1024, 14000],
    ["Morgan & Meade", 1, 2, 0, 1124, 5350, 20, 1026],
    ["Crowley Cast Iron", 2, 1, 0, 1126, 5750, 70, 1029],
    ["Hotel Abyssinia", 5, 1, 0, 1127, 2150, 90, 1030],
    ["The Sphynx Group", 3, 0, 0, 1127, 7500, 75, 1029],
    ["Albertsons & Co", 3, 1, 1, 1130, 11750, 60, 1027],
    ["United Kickball League", 4, 0, 0, 1130, 6000, 50, 1030],
    ["Savannah Hotels", 2, 0, 0, 1201, 6800, 80, 1029],
    ["Bobtail Plaza", 5, 0, 0, 1202, 5300, 70, 1027],
  ];
  return [
    makeTable(
      "Deals",
      [
        field("Company", "Text", 220),
        person("Rep"),
        field("Stage", "Choice", 136, stages),
        field("Priority", "Checkbox", 84),
        field("Expected close", "Date", 128),
        field("Forecast value", "Currency", 140),
        field("Probability", "Percent", 104),
        field("Last contact", "Date", 120),
        field("Signed value", "Currency", 130),
        field("Notes", "Notes", 270),
      ],
      deals.map(([company, r, s, p, end, value, prob, last, signed, notes]) => [
        company,
        owners[r],
        stages[s],
        p ? "1" : "",
        date(end),
        value,
        prob,
        date(last),
        signed || "",
        notes || "",
      ]),
    ),
  ];
}
function onboarding() {
  const items: [string, number, string?, string?][] = [
    [
      "Pick your laptop and screen",
      0,
      "Choose a setup using the equipment form in your inbox.",
      "Laptop setup guide",
    ],
    ["Sign and return the offer letter", 0],
    ["Send your bank and tax details", 0, "Use the private HR portal to submit the form."],
    [
      "Read about the team",
      0,
      "Browse the team directory and meet your collaborators.",
      "Team handbook",
    ],
    ["Say hello in #general", 2, "Introduce yourself and the project you are joining."],
    [
      "Get your accounts",
      2,
      "Check access to our project board, repository and design files.",
      "Laptop setup guide",
    ],
    [
      "Run the kit locally",
      5,
      "Follow the setup guide and open your first workspace.",
      "Local setup",
    ],
    [
      "Read the team handbook",
      0,
      "Find our travel policy and communication guidelines.",
      "Team handbook,Brand voice",
    ],
    ["First check-in with your lead", 2, "Agree on goals for your first month together."],
    ["Set up payroll and benefits", 0, "", "Team handbook"],
    [
      "Walk through a release",
      3,
      "Join a guided tour of the release process.",
      "How we release the kit",
    ],
    ["Pair on a review", 4, "Try reviewing a change with a teammate.", "Design review checklist"],
    ["Ship a small fix", 5, "Select a starter task from the backlog.", "Local setup"],
    ["Book a weekly 1:1", 2, "Schedule a recurring meeting."],
    [
      "Own your first screen",
      1,
      "Take a project through design and QA.",
      "Design review checklist,How we release the kit",
    ],
    [
      "Write up what confused you",
      0,
      "Share a suggestion for the next new teammate.",
      "Team handbook",
    ],
  ];
  return [
    makeTable(
      "Onboarding",
      [
        field("Task", "Text", 260),
        field("When", "Choice", 150, phases),
        field("Complete", "Checkbox", 148),
        field("Notes", "Notes", 420),
        field("Resources", "Tags", 264),
        person("Point of contact"),
      ],
      items.map(([task, contact, notes, resources], i) => [
        task,
        phases[Number(i >= 4) + Number(i >= 10) + Number(i >= 14)],
        i < 7 ? "1" : "",
        notes || "",
        resources || "",
        owners[contact],
      ]),
    ),
  ];
}
function database() {
  const customers = [
    ["Brightline Studio", "Maya Laurent", "Design Lead", "Lyon", "France"],
    ["Juniper Mountain Co", "Elias Strand", "Owner", "Bergen", "Norway"],
    ["Meridian Air", "Amir Clarke", "Operations Manager", "London", "UK"],
    ["Cedar & Stone", "Lucia Moretti", "Sales Director", "Florence", "Italy"],
    ["Forgeworks Supply", "Felix Neumann", "Account Manager", "Hamburg", "Germany"],
    ["Daybreak Coffee", "Camille Petit", "Buyer", "Nantes", "France"],
    ["Forma Design School", "Isabel Park", "Office Manager", "Seattle", "USA"],
    ["Harbor Mutual", "Theo Bennett", "Director", "Leeds", "UK"],
    ["Fieldnote Systems", "Nora Williams", "Purchasing Agent", "Austin", "USA"],
    ["Lakeside Press", "Jonas Keller", "Marketing Manager", "Basel", "Switzerland"],
    ["Moss & Paper", "Aoife Kelly", "Owner", "Cork", "Ireland"],
    ["Little Lantern Toys", "Oscar Reed", "Sales Manager", "Bath", "UK"],
    ["Signal House", "Freya Lind", "Buyer", "Gothenburg", "Sweden"],
    ["Oakwell Research", "Leo Hughes", "Research Director", "Oxford", "UK"],
    ["Solana Imports", "Clara Vidal", "Import Manager", "Valencia", "Spain"],
    ["Birchfield Finance", "Lena Baumann", "Procurement Lead", "Bern", "Switzerland"],
    ["Trailhead Outfitters", "Zoe Morgan", "Owner", "Denver", "USA"],
    ["Parcel & Post", "Anton Vogel", "Logistics Manager", "Cologne", "Germany"],
  ];
  const id = field("ID", "Number", 65);
  const products = [
    "Design library",
    "Workspace tools",
    "UI components",
    "Enterprise licence",
    "Support hours",
    "Review session",
  ];
  const prices = [129, 289, 199, 1800, 180, 360];
  const orders = Array.from({ length: 25 }, (_, i) => [
    100 + i,
    customers[i % 18][0],
    date(1001 + i),
    prices[i % 6] * (1 + (i % 4)),
    i % 3 ? "1" : "",
  ]);
  return [
    makeTable(
      "Customers",
      [
        id,
        field("Company", "Text", 230),
        field("Contact Name", "Text", 165),
        field("Job Title", "Text", 155),
        field("City", "Text", 125),
        field("Country", "Text", 115),
        field("Email", "Text", 232),
        field("Business Phone"),
        field("Active", "Checkbox", 85),
      ],
      customers.map((c, i) => [
        i + 1,
        ...c,
        c[1].split(" ")[0].toLowerCase() + "@" + c[0].split(" ")[0].toLowerCase() + ".example",
        "+1 202 555 01" + String(i + 1).padStart(2, "0"),
        i % 4 ? "1" : "",
      ]),
    ),
    makeTable(
      "Products",
      [
        id,
        field("Product", "Text", 220),
        field("Unit price", "Currency"),
        field("In stock", "Number"),
        field("Active", "Checkbox"),
      ],
      products.map((name, i) => [i + 1, name, prices[i], 50 - i * 6, "1"]),
    ),
    makeTable(
      "Orders",
      [
        id,
        field(
          "Company",
          "Link",
          230,
          customers.map((c) => c[0]),
        ),
        field("Order date", "Date"),
        field("Total", "Currency"),
        field("Paid", "Checkbox"),
      ],
      orders,
    ),
    makeTable(
      "Order Details",
      [
        id,
        field("Order ID", "Number"),
        field("Product", "Link", 230, products),
        field("Quantity", "Number"),
        field("Line total", "Currency"),
      ],
      orders.map(([num, , , total], i) => [i + 1, num, products[i % 6], 1 + (i % 4), total]),
    ),
  ];
}
export function samples(slug: string) {
  switch (slug) {
    case "database-studio":
      return database();
    case "sales-pipeline":
      return sales();
    case "onboarding-tracker":
      return onboarding();
    default:
      return roadmap();
  }
}
