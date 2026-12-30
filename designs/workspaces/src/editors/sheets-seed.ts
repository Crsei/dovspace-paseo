import {
  col,
  range,
  ref,
  seq,
  type Book,
  type Sheet,
  type CellStyle,
  type Page,
} from "./sheets-engine";
export function blank(name: string, w = 20, h = 48): Sheet {
  return {
    name,
    cols: Array(w).fill(96),
    rows: Array(h).fill(24),
    cells: {},
    styles: {},
    merges: {},
    charts: [],
    grid: true,
  };
}
type Row = (string | number)[];
function assign(t: Sheet, row: number, values: Row, c = 0) {
  values.forEach((v, i) => {
    t.cells[ref(c + i, row - 1)] = String(v);
  });
}
function paint(t: Sheet, region: string, style: CellStyle) {
  for (const key of range(region)) t.styles[key] = { ...t.styles[key], ...style };
}
const money = { format: "Currency" };
const percent = { format: "Percent" };
const bold = { bold: true };
function simple(name: string, first: Row, values: Row[]): Sheet {
  const t = blank(name);
  t.cols[0] = 210;
  first.forEach((_, c) => {
    if (c) t.cols[c] = 132;
  });
  [first, ...values].forEach((v, i) => assign(t, i + 1, v));
  paint(t, "A1:" + col(first.length - 1) + "1", { bold: true, fill: "#176827", color: "white" });
  return t;
}
const wrap = (t: Sheet): Page => ({ name: t.name, tables: [t] });
function overview(): Book {
  const t = blank("Product overview");
  t.cols.splice(0, 10, 24, 174, 98, 97, 97, 97, 113, 110, 102, 95);
  t.rows.fill(27);
  t.rows.splice(0, 11, 15, 39, 25, 20, 24, 38, 17, 24, 16, 32, 30);
  t.rows[19] = 31;
  t.rows[20] = 16;
  t.rows[21] = 31;
  t.rows[22] = 26;
  const labels = [
    "UI Blocks",
    "Admin Kit",
    "Templates",
    "Dashboards",
    "Marketing",
    "Commerce",
    "Portfolios",
    "Components",
  ];
  const numbers = [
    [168, 182, 205, 525, 24.2],
    [124, 136, 148, 390, 18.7],
    [92, 108, 119, 300, 29.4],
    [78, 85, 96, 255, 16.2],
    [68, 74, 79, 225, 12.8],
    [54, 59, 63, 168, 14.3],
    [41, 47, 56, 135, 31.7],
    [32, 35, 38, 108, 9.3],
  ];
  const row = (i: number, v: Row) => assign(t, i, v, 1);
  row(2, ["Product overview"]);
  row(3, ["Shadcnblocks · Product planning workbook"]);
  row(5, ["TOTAL REVENUE", "", "", "TARGET ATTAINMENT", "", "", "REVENUE GROWTH"]);
  row(6, ["=G20", "", "", "=G20/H20", "", "", "=J20"]);
  row(8, [
    "↑ 15.6% vs. previous quarter",
    "",
    "",
    "On track for a strong year",
    "",
    "",
    "↑ Across all collections",
  ]);
  row(10, ["COLLECTION PERFORMANCE"]);
  row(11, [
    "Collection",
    "Region",
    "January",
    "February",
    "March",
    "Q1 actual",
    "Q1 target",
    "Variance",
    "Growth",
  ]);
  numbers.forEach(([a, b, c, d, g], i) => {
    const r = i + 12;
    row(r, [
      labels[i],
      ["North Am.", "Europe", "Global", "Asia Pac.", "North Am.", "Europe", "Global", "LatAm"][i],
      a * 1000,
      b * 1000,
      c * 1000,
      "=SUM(D" + r + ":F" + r + ")",
      d * 1000,
      "=G" + r + "-H" + r,
      g / 100,
    ]);
    if (i % 2) paint(t, "B" + r + ":J" + r, { fill: "var(--surface)" });
  });
  row(20, ["Total", "", ..."DEFGHI".split("").map((c) => "=SUM(" + c + "12:" + c + "19)"), 0.196]);
  row(22, ["THE QUARTER, AT A GLANCE"]);
  row(23, ["Blocks lead the plan. Explore the assumptions and compare collections."]);
  t.merges = { B2: 9, B3: 9, B10: 9, B22: 9, B23: 9 };
  for (const r of [5, 6, 7, 8]) for (const c of "BEH") t.merges[c + r] = 3;
  paint(t, "B2", { size: 27, bold: true });
  paint(t, "B3", { color: "var(--muted)" });
  paint(t, "B5:J8", { fill: "var(--hover)", size: 10, color: "var(--muted)" });
  paint(t, "B5:J5", bold);
  paint(t, "B6:J6", { size: 26, bold: true, align: "left", color: "var(--fg)" });
  paint(t, "B6", money);
  paint(t, "E6", percent);
  paint(t, "H6", percent);
  paint(t, "B10", { ...bold, size: 10 });
  paint(t, "B11:J11", { ...bold, size: 11, fill: "var(--border)", border: "bottom" });
  paint(t, "D11:J11", { align: "right" });
  paint(t, "D12:I20", money);
  paint(t, "B12:B20", bold);
  paint(t, "G12:G20", bold);
  paint(t, "I12:J19", { bold: true, condition: true });
  paint(t, "J12:J20", percent);
  paint(t, "B20:J20", { ...bold, fill: "var(--border)", border: "bottom" });
  paint(t, "B22", { ...bold, size: 10 });
  paint(t, "B23", { color: "var(--muted)" });
  t.charts = [
    {
      title: "Revenue momentum",
      subtitle: "Monthly revenue · USD",
      range: "D20:F20",
      labels: "D11:F11",
      kind: "bar",
      left: 24,
      top: 628,
      width: 594,
      height: 230,
    },
    {
      title: "A balanced portfolio",
      subtitle: "Q1 plan by collection",
      range: "G12:G19",
      labels: "B12:B19",
      kind: "row",
      left: 700,
      top: 628,
      width: 527,
      height: 230,
    },
  ];
  const sales = simple(
    "Sales data",
    ["Collection", "January", "February", "March", "Q1 actual"],
    labels.map((label, i) =>
      [label].concat("DEFG".split("").map((c) => "='Product overview'!" + c + (i + 12))),
    ),
  );
  paint(sales, "B2:E9", money);
  const assumptions = simple(
    "Assumptions",
    ["Input", "Value"],
    [
      ["Target revenue", "='Product overview'!H20"],
      ["Baseline revenue", 1828595],
      ["Growth rate", "='Product overview'!J20"],
    ],
  );
  paint(assumptions, "B2:B3", money);
  paint(assumptions, "B4", percent);
  return { name: "Shadcnblocks Sheets", pages: [t, sales, assumptions].map(wrap) };
}
function plan(): Book {
  const t = blank("Revenue");
  t.cols.splice(0, 12, 96, 80, 104, 108, 104, 96, 96, 104, 88, 16, 160, 96);
  t.rows.fill(22);
  t.rows[0] = 30;
  t.rows[3] = 34;
  t.cells.A1 = "Shadcnblocks · 2027 revenue plan";
  t.cells.A2 = "Monthly view. Edit the drivers on Assumptions and the plan recalculates.";
  t.merges = {};
  paint(t, "A1", { size: 21, bold: true, color: "light-dark(#122f46,#d1e7fb)" });
  paint(t, "A2", { italic: true, color: "light-dark(#66786a,#abd1b8)" });
  assign(t, 4, [
    "Month",
    "Licences",
    "Revenue",
    "Cost of sales",
    "Gross profit",
    "Marketing",
    "Fixed costs",
    "Net income",
    "Net margin",
    "",
    "Highlights",
  ]);
  paint(t, "A4:I4", { fill: "#196a25", color: "white", bold: true, align: "center" });
  paint(t, "K4", { fill: "#196a25", color: "white", bold: true, align: "center" });
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  months.forEach((month, i) => {
    const n = i + 5;
    assign(t, n, [
      month + " 2027",
      i === 0 ? "=Assumptions!$B$6" : "=ROUND(B" + (n - 1) + "*(1+Assumptions!$B$7),0)",
      "=B" + n + "*Assumptions!$B$2",
      "=C" + n + "*Assumptions!$B$3",
      "=C" + n + "-D" + n,
      "=C" + n + "*Assumptions!$B$4",
      "=Assumptions!$B$5",
      "=E" + n + "-F" + n + "-G" + n,
      "=H" + n + "/C" + n,
    ]);
    paint(t, "A" + n, { ...bold, align: "right" });
  });
  paint(t, "H5", { fill: "#ffc9c9", color: "#9e1010" });
  assign(t, 17, [
    "Year",
    ..."BCDEFGH".split("").map((c) => "=SUM(" + c + "5:" + c + "16)"),
    "=H17/C17",
  ]);
  paint(t, "A17:I17", { ...bold, fill: "light-dark(#e7f3e8,#203628)", border: "top" });
  paint(t, "C5:H17", money);
  paint(t, "B5:B17", { format: "Number" });
  paint(t, "I5:I17", percent);
  assign(t, 5, ["Best month", "December"], 10);
  assign(t, 6, ["Break-even month", "February"], 10);
  assign(t, 7, ["Average margin", "=AVERAGE(I5:I16)"], 10);
  assign(t, 8, ["Months above $400k", '=COUNTIF(C5:C16,">400000")'], 10);
  paint(t, "K5:K8", bold);
  paint(t, "K6", { comment: "The first month when net income becomes positive." });
  paint(t, "L5:L8", { align: "right" });
  paint(t, "L7", percent);
  t.charts = [
    {
      kind: "combo",
      range: "C5:C16",
      other: "I5:I16",
      labels: "A5:A16",
      title: "Revenue and net margin",
      left: 8,
      top: 424,
      width: 620,
      height: 280,
    },
  ];
  const assumptions = simple(
    "Assumptions",
    ["Driver", "Value"],
    [
      ["Average order value", 240],
      ["Cost of sales", 0.08],
      ["Marketing", 0.12],
      ["Fixed costs", 275000],
      ["Starting licences", 1400],
      ["Growth", 0.035],
    ],
  );
  paint(assumptions, "B2", money);
  paint(assumptions, "B3:B4", percent);
  paint(assumptions, "B5", money);
  paint(assumptions, "B7", percent);
  const orders = simple(
    "Orders",
    ["Month", "Quantity", "Avg. order", "Revenue"],
    months.map((m, i) => [
      m,
      "=Revenue!B" + (i + 5),
      "=Assumptions!B2",
      "=B" + (i + 2) + "*C" + (i + 2),
    ]),
  );
  paint(orders, "C2:D13", money);
  const summary = simple(
    "Summary",
    ["Measure", "Year total"],
    [
      "Revenue",
      "Cost of sales",
      "Gross profit",
      "Marketing",
      "Fixed costs",
      "Net income",
      "Net margin",
    ].map((v, i) => [v, "=Revenue!" + col(i + 2) + "17"]),
  );
  paint(summary, "B2:B7", money);
  paint(summary, "B8", percent);
  const read = simple(
    "Read me",
    ["Model guide"],
    [
      ["Start on Assumptions to change the input values."],
      ["Double-click a cell or press F2 to edit the formula."],
      ["Drag to select a range, then use the Home toolbar."],
    ],
  );
  read.cols[0] = 510;
  return {
    name: "Shadcnblocks 2027 plan",
    names: {
      Start: { sheet: "Assumptions", range: "B6" },
      Growth: { sheet: "Assumptions", range: "B7" },
      Price: { sheet: "Assumptions", range: "B2" },
      CostRate: { sheet: "Assumptions", range: "B3" },
      Fixed: { sheet: "Assumptions", range: "B5" },
      Marketing: { sheet: "Assumptions", range: "B4" },
    },
    pages: [t, orders, summary, assumptions, read].map(wrap),
  };
}
export function canvasTable(name: string, rows: Row[], widths: number[]) {
  const t = blank(name, widths.length, rows.length);
  t.cols = widths;
  t.rows.fill(28);
  t.grid = false;
  rows.forEach((row, i) => assign(t, i + 1, row));
  paint(t, "A1:" + col(widths.length - 1) + "1", { ...bold, border: "bottom" });
  paint(t, "B1:" + col(widths.length - 1) + "1", { align: "right" });
  return t;
}
function report(): Book {
  const main = canvasTable(
    "Key numbers",
    [
      ["Measure", "30 days"],
      ["Gross revenue", "=Plans!D6"],
      ["Refunds", -16739],
      ["Net revenue", "=B2+B3"],
      ["Launch spend", "=Budget!C8"],
      ["Return on spend", "=B4/B5"],
      ["Licences sold", "=Plans!C6"],
    ],
    [184, 116],
  );
  paint(main, "A1:B1", { color: "var(--muted)", bold: false, border: "" });
  paint(main, "B2:B5", money);
  paint(main, "B6", { format: "Multiple", decimals: 1 });
  paint(main, "B7", { format: "Number" });
  const budget = canvasTable(
    "Budget",
    [
      ["Line", "Budget", "Actual", "Variance", "Used"],
      ...[
        "Component audit",
        "Block production",
        "Documentation",
        "Launch video",
        "Paid social",
        "Affiliate payouts",
      ].map((v, i) => [
        v,
        [18000, 64000, 14500, 22000, 30000, 12000][i],
        [16400, 71250, 12900, 24800, 26350, 13640][i],
        "=B" + (i + 2) + "-C" + (i + 2),
        "=C" + (i + 2) + "/B" + (i + 2),
      ]),
      ["Total", "=SUM(B2:B7)", "=SUM(C2:C7)", "=B8-C8", "=C8/B8"],
    ],
    [160, 88, 88, 88, 64],
  );
  budget.heading = "Where the money went";
  paint(budget, "B2:C8", money);
  paint(budget, "D2:D8", { format: "Variance" });
  paint(budget, "E2:E8", { format: "Percent", decimals: 0 });
  paint(budget, "A8:E8", { ...bold, border: "top" });
  const plans = canvasTable(
    "Plans",
    [
      ["Plan", "Price", "Licences", "Revenue", "Share"],
      ...["Solo", "Team", "Agency", "Upgrades from 2.4"].map((v, i) => [
        v,
        [149, 449, 1199, 89][i],
        [1184, 612, 143, 1960][i],
        "=B" + (i + 2) + "*C" + (i + 2),
        "=D" + (i + 2) + "/D6",
      ]),
      ["Total", "", "=SUM(C2:C5)", "=SUM(D2:D5)", "=SUM(E2:E5)"],
    ],
    [188, 116, 120, 140, 112],
  );
  plans.heading = "What sold";
  paint(plans, "B2:B5", money);
  paint(plans, "C2:C6", { format: "Number" });
  paint(plans, "D2:D6", money);
  paint(plans, "E2:E6", percent);
  paint(plans, "A6:E6", { ...bold, border: "top" });
  main.charts = [
    {
      title: "Revenue by plan",
      kind: "row",
      range: "D2:D5",
      labels: "A2:A5",
      left: 0,
      top: 0,
      width: 488,
      height: 216,
      other: "Plans",
    },
  ];
  budget.charts = [
    {
      title: "Budget against actual",
      kind: "pair",
      range: "B2:B7",
      labels: "A2:A7",
      left: 0,
      top: 0,
      width: 300,
      height: 248,
      other: "C2:C7",
    },
  ];
  const channel = canvasTable(
    "Channels",
    [
      ["Channel", "Visits", "Sales", "Conversion"],
      ...["Search", "Affiliates", "Direct", "Paid social"].map((v, i) => [
        v,
        [21280, 14233, 8304, 4600][i],
        [1729, 1160, 739, 271][i],
        "=C" + (i + 2) + "/B" + (i + 2),
      ]),
    ],
    [176, 110, 110, 128],
  );
  paint(channel, "D2:D5", percent);
  const assumptions = canvasTable(
    "Assumptions",
    [
      ["Plan", "Unit price"],
      ...seq(4).map((i) => [plans.cells["A" + (i + 2)], plans.cells["B" + (i + 2)]]),
    ],
    [220, 116],
  );
  paint(assumptions, "B2:B5", money);
  seq(4).forEach((i) => {
    plans.cells["B" + (i + 2)] = "=Assumptions!B" + (i + 2);
  });
  return {
    name: "Launch report",
    pages: [
      {
        name: "Launch report",
        title: "Admin Kit 2.5 launch report",
        intro:
          "The first 30 days of the release, through October 31, 2026. Revenue, spend and where the buyers came from.",
        description:
          "Production expanded during the final review. Paid social spending stayed below its target, leaving room to grow the affiliate programme.",
        tables: [main, budget, plans],
      },
      { ...wrap(channel), title: "Acquisition channels" },
      {
        ...wrap(assumptions),
        title: "Pricing assumptions",
        intro: "The launch report uses these unit prices.",
      },
    ],
  };
}
export function seed(slug: string) {
  if (slug === "sheet-canvas") return report();
  return slug === "spreadsheet" ? overview() : plan();
}
