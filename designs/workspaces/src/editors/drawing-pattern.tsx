import { useState } from "react";
import { download } from "../ui";
import { dimensions, fabrics, sizes, initial, type Design } from "./drawing-cloth";

export const measures = {
  length: ["Body length", "A"],
  chest: ["Chest width", "B"],
  hem: ["Hem width", "C"],
  shoulder: ["Across shoulder", "D"],
  sleeve: ["Sleeve length", "E"],
  bicep: ["Bicep width", "F"],
  cuff: ["Cuff width", "G"],
  cuffH: ["Cuff height", "H"],
  hemH: ["Hem rib height", "J"],
  neck: ["Neck width", "K"],
  drop: ["Front neck drop", "L"],
  hoodH: ["Hood height", "M"],
  hoodW: ["Hood width", "N"],
  pocketW: ["Pocket width", "P"],
  pocketH: ["Pocket height", "Q"],
} as const;
type Key = keyof typeof measures;
export const keys = Object.keys(measures) as Key[];
function graded(s: Design, k: Key) {
  const d = dimensions(s);
  if (k === "length") return d.height;
  if (k === "chest") return d.width;
  if (k === "sleeve") return d.length;
  return s[k];
}
function shapes(s: Design) {
  const d = dimensions(s),
    body = d.width,
    h = d.height,
    q = s.shoulder / 2,
    n = s.neck / 2;
  const shell = (drop: number) =>
    "M" +
    -n +
    " 0 Q0 " +
    2 * drop +
    " " +
    n +
    " 0L" +
    q +
    " 4Q" +
    (q - 5) +
    " 15 " +
    body / 2 +
    " " +
    s.bicep +
    "L" +
    s.hem / 2 +
    " " +
    h +
    "H" +
    -s.hem / 2 +
    "L" +
    -body / 2 +
    " " +
    s.bicep +
    "Q" +
    (5 - q) +
    " 15 " +
    -q +
    " 4Z";
  const sleeve =
    "M0 12 Q" +
    s.bicep +
    " -11 " +
    2 * s.bicep +
    " 12L" +
    (s.bicep + s.cuff) +
    " " +
    d.length +
    "h" +
    -2 * s.cuff +
    "Z";
  const hood =
    "M0 " +
    s.hoodH +
    "V10 Q0 0 9 0H" +
    (s.hoodW - 9) +
    "Q" +
    s.hoodW +
    " 0 " +
    s.hoodW +
    " 12V" +
    s.hoodH +
    "Z";
  const pocket =
    "M0 " + s.pocketH + "L5 0H" + (s.pocketW - 5) + "L" + s.pocketW + " " + s.pocketH + "Z";
  const half = Math.max(body, s.shoulder, s.hem) / 2;
  const secondRow = Math.max(h + 22, 99),
    sleeveSpan = 2 * Math.max(s.bicep, s.cuff) + 8;
  const hoodStart = 7 + 2 * sleeveSpan,
    pocketStart = secondRow + (s.block === 3 ? 0 : s.hoodH + 8);
  const ribRow = Math.max(secondRow + d.length + 22, pocketStart + s.pocketH + 20);
  const firstCuff = 17 + s.hem * 2,
    secondCuff = firstCuff + 2 * s.cuff + 8;
  const width = Math.max(
    204,
    4 * half + 24,
    hoodStart + Math.max(2 * s.hoodW + 8, s.pocketW) + 8,
    secondCuff + 2 * s.cuff + 8,
  );
  const height = ribRow + Math.max(s.cuffH, s.hemH) + 14;
  const parts: [string, number, number, string, number][] = [
    ["Front", 8 + half, 14, shell(s.drop), 0],
    ["Back", 16 + 3 * half, 14, shell(3), 0],
    ["Sleeve", 7, secondRow, sleeve, s.bicep],
    ["Sleeve", 7 + sleeveSpan, secondRow, sleeve, s.bicep],
    ["Hem rib", 9, ribRow, "M0 0h" + s.hem * 2 + "v" + s.hemH + "H0Z", s.hem],
    ["Cuff", firstCuff, ribRow, "M0 0h" + s.cuff * 2 + "v" + s.cuffH + "H0Z", s.cuff],
    ["Cuff", secondCuff, ribRow, "M0 0h" + s.cuff * 2 + "v" + s.cuffH + "H0Z", s.cuff],
  ];
  if (s.block !== 3)
    parts.push(
      ["Hood", hoodStart, secondRow, hood, s.hoodW / 2],
      ["Hood", hoodStart + s.hoodW + 8, secondRow, hood, s.hoodW / 2],
    );
  if (s.pocket) parts.push(["Pocket", hoodStart, pocketStart, pocket, s.pocketW / 2]);
  return { parts, width, height, ribRow };
}
export function exportPattern(s: Design) {
  const { parts, width, height } = shapes(s);
  const paths = parts
    .map(
      ([name, x, y, path, center]) =>
        '<g transform="translate(' +
        x +
        " " +
        y +
        ')"><path d="' +
        path +
        '" stroke="#adc2cf" stroke-width="' +
        2 * s.seam +
        '"/><path d="' +
        path +
        '" stroke="#162537" stroke-width=".25"/><text fill="#171717" text-anchor="middle" x="' +
        center +
        '" y="5" font-size="3">' +
        name +
        "</text></g>",
    )
    .join("");
  download(
    s.name + "-pattern.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      width +
      'cm" height="' +
      height +
      'cm" viewBox="0 0 ' +
      width +
      " " +
      height +
      '" fill="none"><g fill="#fff" stroke-linejoin="round">' +
      paths +
      "</g></svg>",
    "image/svg+xml",
  );
}
export function exportSpecs(s: Design) {
  download(
    s.name + "-sizes.csv",
    [
      "Measurement (cm)," + sizes.join(","),
      ...keys.map((k) =>
        [measures[k][0], ...sizes.map((_, size) => graded({ ...s, size }, k))].join(","),
      ),
    ].join("\r\n"),
    "text/csv",
  );
}
export function Pattern({ s, part, pick }: { s: Design; part: string; pick: (v: string) => void }) {
  const d = dimensions(s);
  const { parts, width, height, ribRow } = shapes(s);
  return (
    <div className="dw-cut">
      <svg viewBox={"0 0 " + width + " " + height} role="img" aria-label="Flat pattern">
        <text x="6" y="6" fontSize="3.6" fill="#565656">
          {fabrics[s.fabric][0]}, 180 cm wide, {d.metres.toFixed(2)} m
        </text>
        <rect
          x="3"
          y="9"
          width={width - 7}
          height={ribRow - 21}
          fill="#ebeae6"
          stroke="#9da4ab"
          strokeWidth=".25"
        />
        <text x="6" y={ribRow - 6} fontSize="3.6">
          Rib · 100 cm wide
        </text>
        <rect
          x="3"
          y={ribRow - 4}
          width={width - 7}
          height={height - ribRow - 2}
          fill="#ebeae6"
          stroke="#9da4ab"
          strokeWidth=".25"
        />
        {parts.map(([label, x, y, path, center]) => (
          <g
            key={label + x}
            transform={"translate(" + x + " " + y + ")"}
            role="button"
            tabIndex={0}
            aria-label={"Select " + label}
            onClick={() => pick(label)}
            onKeyDown={(e) => {
              if (e.key === "Enter") pick(label);
            }}
            style={{ cursor: "pointer" }}
          >
            <path d={path} strokeWidth={2 * s.seam} stroke="#b5c8d9" fill="none" />
            <path
              d={path}
              fill={label === part ? "#e3eeff" : "#fff"}
              stroke={label === part ? "#1458cc" : "#334155"}
              strokeWidth=".4"
            />
            <text
              textAnchor="middle"
              x={center}
              y={
                label === "Front" || label === "Back"
                  ? 34
                  : label === "Sleeve"
                    ? 24
                    : label === "Hood"
                      ? 16
                      : label === "Pocket"
                        ? 10
                        : 5
              }
              fontSize="3.5"
              fill="#172232"
            >
              {label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
export function Fields({
  s,
  update,
  part,
}: {
  s: Design;
  update: (changes: Partial<Design>) => void;
  part?: string;
}) {
  const [focus, setFocus] = useState<Key>("chest");
  const show: Record<string, Key[]> = {
    Front: ["length", "chest", "shoulder", "hem", "neck", "drop"],
    Back: ["length", "chest", "shoulder", "hem", "neck"],
    Sleeve: ["sleeve", "bicep", "cuff"],
    Hood: ["hoodH", "hoodW"],
    Pocket: ["pocketW", "pocketH"],
    Cuff: ["cuff", "cuffH"],
    "Hem rib": ["hem", "hemH"],
  };
  return (
    <div className="dw-measures">
      <b>{part ? "Measurements" : "Points of measure · " + sizes[s.size]}</b>
      {(part ? show[part] : keys).map((k) => {
        const amount = graded(s, k),
          min = Math.max(1, Math.round(initial[k] * 0.6)),
          max = Math.round(initial[k] * 1.5);
        const change = (num: number) =>
          update({ [k]: Math.max(min, Math.min(max, s[k] + num - amount)) });
        return (
          <div key={k}>
            <label className="dw-line">
              <span>{measures[k][1]}</span>
              {measures[k][0]}
              <span className="ws-spacer" />
              <input
                className="ws-input"
                key={amount}
                type="number"
                step={0.5}
                aria-label={measures[k][0]}
                defaultValue={amount}
                onFocus={() => setFocus(k)}
                onBlur={(e) => {
                  if (e.target.value && +e.target.value !== amount) change(+e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
              />
              cm
            </label>
            {focus === k && !part && (
              <input
                type="range"
                min={min}
                max={max}
                step={0.5}
                value={amount}
                aria-label={measures[k][0] + " slider"}
                onChange={(e) => change(+e.target.value)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
