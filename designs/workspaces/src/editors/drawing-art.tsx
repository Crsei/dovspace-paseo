import type { Piece } from "./drawing-model";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const inks = ["#915af5", "#f4a704", "#2798fa", "#049ea6", "#fb4551"];
function star(n: number) {
  return range(n * 2)
    .map((i) => {
      const r = i % 2 ? 24 : 50,
        t = (i * Math.PI) / n - Math.PI / 2;
      return [50 + Math.cos(t) * r, 50 + Math.sin(t) * r].join(",");
    })
    .join(" ");
}
function Pricing({ dark, color }: { dark: boolean; color: string }) {
  return (
    <g transform="matrix(.64 -.37 .42 .25 0 62)">
      <rect width="180" height="174" y="14" rx="4" fill={dark ? "#111117" : "#f6894a"} />
      <rect width="180" height="174" y="7" rx="4" fill={dark ? "#45454b" : "#f7b285"} />
      <rect width="180" height="174" rx="4" fill={color} />
      {dark ? (
        <>
          <rect x="12" y="18" width="50" height="7" fill="#eee" />
          <rect x="12" y="38" width="56" height="6" fill="#ccc" />
          <rect x="12" y="60" width="46" height="6" fill="#888" />
          <rect x="12" y="113" rx="4" width="48" height="18" fill="#fff" />
          <rect x="90" y="19" width="78" height="134" rx="6" fill="#292930" />
          <circle cx="142" cy="48" r="9" fill="#fd9755" />
          <path d="M96 125H156" stroke="#53535c" strokeWidth="10" />
        </>
      ) : (
        <>
          <text x="10" y="24" fill="#fff" fontSize="12">
            Pricing
          </text>
          {[149, 299, 399].map((v, i) => (
            <g key={v} transform={"translate(" + (9 + i * 55) + " 30)"}>
              <rect y="6" width="50" height="129" rx="4" fill="#4b3b39" />
              <rect width="50" height="129" rx="4" fill={i === 1 ? "#171719" : "#f7f4f0"} />
              <text x="7" y="27" fontWeight="700" fontSize="15" fill={i === 1 ? "white" : "black"}>
                {"$" + v}
              </text>
              {range(5).map((n) => (
                <path
                  key={n}
                  d={"M7 " + (43 + 10 * n) + "h" + (n === 4 ? 23 : 36)}
                  stroke="#9a9491"
                  strokeWidth="2"
                />
              ))}
              <rect
                x="6"
                y="98"
                width="38"
                height="18"
                rx="3"
                fill={i === 1 ? "white" : "#19191c"}
              />
            </g>
          ))}
        </>
      )}
    </g>
  );
}
function Dashboard({ color }: { color: string }) {
  return (
    <>
      <defs>
        <linearGradient id="dw-edge" x2="0" y2="1">
          <stop stopColor="#17171b" />
          <stop offset="1" stopColor="#63646d" />
        </linearGradient>
        <radialGradient id="dw-glow">
          <stop stopColor="white" />
          <stop offset=".7" stopColor={color} />
          <stop offset="1" stopColor="#642f1a" />
        </radialGradient>
      </defs>
      <ellipse cx="276" cy="159" rx="220" ry="130" fill={color} opacity=".33" filter="blur(40px)" />
      <g transform="matrix(.866 -.5 .866 .5 4 179)">
        {range(13).map((i) => (
          <rect
            key={i}
            width="354"
            height="216"
            y={26 - i * 2}
            x={-26 + i * 2}
            rx="5"
            fill="#26272d"
            stroke="#525359"
            strokeWidth=".4"
          />
        ))}
        <rect width="354" height="216" rx="3" fill="#1e1c22" />
        <rect x="193" y="32" width="157" height="88" fill="url(#dw-glow)" />
        <path d="M203 43h131v61H203z" fill="none" stroke="#fff" strokeDasharray="4 3" />
        {[
          [5, 5, 55, 206],
          [66, 5, 284, 22],
          [66, 33, 58, 54],
          [130, 33, 58, 54],
          [66, 94, 133, 57],
          [206, 126, 44, 26],
          [256, 126, 44, 26],
          [306, 126, 44, 26],
          [66, 158, 183, 52],
          [256, 158, 94, 52],
        ].map(([x, y, w, h], i) => (
          <g key={x + "-" + y} transform={"translate(" + x + "," + y + ")"}>
            <rect x="-6" y="6" width={w} height={h} rx="3" fill="url(#dw-edge)" />
            <rect x="-3" y="3" width={w} height={h} rx="3" fill="#a8a8ab" />
            <rect width={w} height={h} rx="3" fill="#fbf9f5" />
            {i === 0 && (
              <>
                <rect x="5" y="22" width="45" height="12" rx="2" fill="#151516" />
                {range(9).map((j) => (
                  <g key={j} transform={"translate(6 " + (44 + j * 13) + ")"}>
                    <rect width="6" height="6" fill="#837e79" />
                    <rect x="11" y="1" width={23 - 5 * (j % 3)} height="3.5" fill="#837e79" />
                  </g>
                ))}
                <rect x="5" y="172" width="45" height="25" rx="2" fill="#151516" />
              </>
            )}
            <text x="6" y="12" fontSize="6.5" fill="#11111b">
              {
                [
                  "⬡ Studio",
                  "Overview",
                  "Visitors",
                  "Customers",
                  "Live statistics",
                  "Weekly",
                  "Monthly",
                  "All time",
                  "Recent orders",
                  "Channels",
                ][i]
              }
            </text>
            {(i === 2 || i === 3) && (
              <text x="5" y="28" fontSize="13" fontWeight="700">
                {i === 2 ? "2,636" : "219"}
              </text>
            )}
            {i === 1 && (
              <>
                <rect x="209" y="5" width="47" height="11" rx="3" fill="#232026" />
                <circle fill={color} cx="271" cy="11" r="5" />
              </>
            )}
            {i === 4 && (
              <>
                {[color, "#3dadaf"].map((line, k) => (
                  <polyline
                    key={line}
                    points={range(23)
                      .map(
                        (j) =>
                          6 + 5.4 * j + "," + (47 - k * 5 - j * 1.05 + 5 * Math.sin(k + j * 1.42)),
                      )
                      .join(" ")}
                    fill="none"
                    stroke={line}
                    strokeWidth=".7"
                  />
                ))}
                <rect x="73" y="4" width="26" height="22" rx="4" fill="#1f2025" />
              </>
            )}
            {i === 8 &&
              range(5).map((j) => (
                <g key={j} transform={"translate(5 " + (20 + j * 6) + ")"}>
                  {[0, 43, 82, 123].map((pos) => (
                    <rect
                      key={pos}
                      x={pos}
                      width={j % 3 === 0 ? 31 : 25}
                      height="2"
                      fill="#969292"
                    />
                  ))}
                </g>
              ))}
            {i === 9 && (
              <>
                <circle cx="21" cy="30" r="11" fill="none" stroke={color} strokeWidth="5" />
                <circle
                  cx="21"
                  cy="30"
                  r="11"
                  fill="none"
                  stroke="#258d84"
                  strokeDasharray="23 55"
                  strokeWidth="5"
                />
              </>
            )}
          </g>
        ))}
      </g>
    </>
  );
}
function Chart({ table }: { table: boolean }) {
  return (
    <g>
      {range(9).map((i) => (
        <path key={i} d={"M6 " + (22 + 9 * i) + "h25"} stroke="#9b9b9d" strokeWidth="2" />
      ))}
      <rect x="38" y="9" width="100" height="4" fill="#4c5258" />
      {table ? (
        range(9).map((i) => (
          <g key={i} transform={"translate(46 " + (23 + i * 12) + ")"}>
            <rect width="9" height="8" rx="1.5" fill={["#1a2529", "#a9b3b5", "#98765b"][i % 3]} />
            <path d="M15 4h40m9 0h23m30 0h9" stroke="#a1a5aa" strokeWidth="2" />
            <rect x="92" y="1" width="20" height="6" rx="2" fill={i % 3 ? "#c2e9d4" : "#f3c2c6"} />
          </g>
        ))
      ) : (
        <>
          {range(3).map((j) => (
            <rect key={j} x={44 + 47 * j} y="25" width="38" height="8" fill="#cfcfce" />
          ))}
          {range(18).map((i) => (
            <rect
              key={i}
              x={46 + i * 7.7}
              y={60 + 19 * Math.cos(i * 1.59)}
              width="6"
              height={58 - 19 * Math.cos(i * 1.59)}
              fill="#3a393a"
            />
          ))}
        </>
      )}
      <ellipse
        cx={table ? 19 : 176}
        cy={table ? 70 : 7}
        rx={table ? 21 : 25}
        ry={table ? 59 : 7}
        fill="none"
        stroke="#ef343a"
        strokeWidth="1"
      />
    </g>
  );
}
function Wire({ type }: { type: number }) {
  const squiggle = (x: number, y: number, w: number) => (
    <polyline
      points={range(36)
        .map((k) =>
          [x + (k * w) / 35, y + 0.83 * Math.sin(k * 0.66) + 0.65 * Math.cos(k * 4.7)].join(","),
        )
        .join(" ")}
    />
  );
  return (
    <g stroke="#2c354b" strokeWidth=".78" fill="none">
      {type === 0 && (
        <>
          <path d="M14 36H170M13 52H181V153H13ZM47 53v100M106 53v100M145 52v100" />
          {[25, 88, 157].map((x) => (
            <circle key={x} cx={x} cy="36" r="7" fill="#fff" />
          ))}
          {range(6).map((i) => (
            <g key={i} transform={"translate(13 " + (69 + i * 16) + ")"}>
              <path d="M0 0H168" />
              {squiggle(6, -8, 25)}
              {squiggle(41, -8, 42)}
              {squiggle(99, -8, 29)}
              <circle cx="149" cy="-8" r="4" />
            </g>
          ))}
        </>
      )}
      {type === 1 && (
        <>
          <path d="M9 25H186V174H9ZM9 39H186" />
          {[17, 71, 125].map((x) => (
            <g key={x} transform={"translate(" + x + " 45)"}>
              {[0, 52].map((y) => (
                <g key={y} transform={"translate(0 " + y + ")"}>
                  <path d="M0 0H48V31H0ZM0 0L48 31M0 31L48 0" />
                  {squiggle(0, 35, 41)}
                  {squiggle(0, 41, 26)}
                </g>
              ))}
            </g>
          ))}
        </>
      )}
      {type === 2 && (
        <>
          <path d="M10 21L183 23V170L10 169ZM39 22V170M48 44L165 45V65H48Z" />
          {range(6).map((i) => (
            <g key={i}>
              <rect x="18" y={30 + i * 19} width="11" height="11" />
              {squiggle(54, 77 + i * 14, 99 - i * 5)}
            </g>
          ))}
        </>
      )}
      {type === 3 && (
        <>
          <path d="M11 22H85V172H11ZM110 22H181V172H110ZM85 92H108M105 89L108 92L105 95M112 41H180V56H111M118 107L126 81L131 104L141 63L148 95L158 75L168 103" />
          {range(7).map((i) => (
            <g key={i}>
              <circle cx="19" cy={34 + i * 20} r="5" />
              {squiggle(28, 34 + i * 20, 44)}
            </g>
          ))}
        </>
      )}
      {type === 4 && (
        <>
          <path d="M8 35H325M25 30V40M150 30V40M255 30V40" />
          <circle cx="278" cy="35" r="9" />
        </>
      )}
    </g>
  );
}
function wrap(input: string, columns: number) {
  const lines: string[] = [];
  for (const part of input.split("\n")) {
    let line = "";
    for (const word of part.split(" ")) {
      if (line && line.length + word.length >= columns) {
        lines.push(line);
        line = "";
      }
      line += (line ? " " : "") + word;
    }
    lines.push(line);
  }
  return lines;
}
export function Artwork({ p, white, hand }: { p: Piece; white: boolean; hand: boolean }) {
  const { kind, w, h, stroke, weight, text, font, variant, gradient } = p;
  const fill = gradient ? "url(#g" + p.id + ")" : p.fill;
  const panel = kind === "Note" || kind === "Card" || kind === "Sketch" || kind === "Chart";
  const centered = hand || kind === "Rectangle" || kind === "Diamond" || kind === "Ellipse";
  const lines =
    kind === "Text"
      ? text.split("\n")
      : wrap(text, Math.max(4, Math.floor((w - 8) / (font * 0.54))));
  const props = { fill, stroke, strokeWidth: weight };
  return (
    <>
      {gradient && (
        <defs>
          <linearGradient
            id={"g" + p.id}
            gradientTransform={"rotate(" + (p.angle || 0) + " .5 .5)"}
          >
            {gradient.map((color, i) => (
              <stop
                key={color + ":" + i.toString()}
                offset={p.locations?.[i] != null ? p.locations[i] / 100 : i / (gradient.length - 1)}
                stopOpacity={(p.alphas?.[i] ?? 100) / 100}
                stopColor={color}
              />
            ))}
          </linearGradient>
        </defs>
      )}
      {kind === "Artboard" && (
        <>
          <rect
            width={w}
            height={h}
            rx={white ? 6 : 0}
            fill={fill}
            stroke={white ? "#dedede" : "none"}
            strokeWidth=".5"
            style={{ filter: white ? "none" : "drop-shadow(0px 4px 6px #0004)" }}
          />
          {variant === 1 && (
            <>
              <defs>
                <pattern id="dw-lines" width="22" height="13" patternUnits="userSpaceOnUse">
                  <path d="M0 0L22 13M0 13L22 0" stroke="#09090e" strokeWidth=".8" />
                </pattern>
                <radialGradient id="dw-dark">
                  <stop stopColor="#372c30" />
                  <stop offset="1" stopColor="#16151a" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect width={w} height={h} fill="url(#dw-dark)" />
              <rect y="92" width={w} height={h - 92} fill="url(#dw-lines)" />
            </>
          )}
          <text
            x={white ? 10 : 0}
            y={white ? 15 : -11}
            fill={white ? "#6e6e6e" : "#52525a"}
            fontSize={font}
          >
            {text}
          </text>
        </>
      )}
      {panel && (
        <rect
          width={w}
          height={h}
          rx="2"
          {...props}
          style={{ filter: "drop-shadow(0 1px 1px #0002)" }}
        />
      )}
      {kind === "Rectangle" && (
        <rect width={w} height={h} rx={hand ? Math.min(8, w / 6) : 0} {...props} />
      )}
      {kind === "Ellipse" && <ellipse rx={w / 2} ry={h / 2} cx={w / 2} cy={h / 2} {...props} />}
      {kind === "Diamond" && (
        <polygon
          points={w / 2 + ",0 " + w + "," + h / 2 + " " + w / 2 + "," + h + " 0," + h / 2}
          {...props}
        />
      )}
      {kind === "Polygon" && (
        <polygon
          points="50,0 100,27 100,75 50,100 0,75 0,27"
          transform={"scale(" + w / 100 + " " + h / 100 + ")"}
          {...props}
        />
      )}
      {kind === "Star" && (
        <polygon
          points={star(variant || 5)}
          transform={"scale(" + w / 100 + " " + h / 100 + ")"}
          {...props}
        />
      )}
      {kind === "Image" && <image href={p.src} width={w} height={h} />}
      {kind === "Chart" && (
        <g transform={"scale(" + w / 201 + " " + h / 130 + ")"}>
          <Chart table={variant === 1} />
        </g>
      )}
      {kind === "Sketch" && (
        <>
          <text x="8" y="13" fontSize={font}>
            {text}
          </text>
          <g
            transform={
              "scale(" +
              w / (variant === 4 ? 334 : 194) +
              " " +
              h / (variant === 4 ? 58 : 184) +
              ")"
            }
          >
            <Wire type={variant || 0} />
          </g>
        </>
      )}
      {(kind === "Arrow" || kind === "Line") && (
        <line
          x2={w}
          y2={h}
          stroke={fill}
          strokeWidth={weight}
          markerEnd={kind === "Arrow" ? "url(#dw-end)" : undefined}
        />
      )}
      {p.paths && <Compound p={p} fill={fill} />}
      {kind === "Path" && !p.paths && (
        <polyline
          stroke={p.closed ? stroke : fill}
          fill={p.closed ? fill : "none"}
          strokeWidth={weight}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={p.points?.map((pt) => pt.join(",")).join(" ")}
          markerEnd={variant ? "url(#dw-end)" : undefined}
        />
      )}
      {kind === "Contour" && (
        <g transform={"scale(" + w / 255 + " " + h / 184 + ")"}>
          {range(7).map((i) => (
            <path
              key={i}
              d="M19 87 C -6 21 46 4 105 19 S185 -26 234 28 S225 90 185 115 S154 188 91 176 S5 135 19 87Z"
              transform={"translate(121 93) scale(" + (1 - i * 0.113) + ") translate(-121 -93)"}
              stroke={fill}
              strokeWidth="6"
              vectorEffect="non-scaling-stroke"
              fill="none"
            />
          ))}
          <circle cx="121" cy="93" r="30" fill={fill} />
          <circle cx="121" cy="93" r="8" fill="#f2eee3" />
        </g>
      )}
      {kind === "Rings" && (
        <g transform={"scale(" + w / 147 + " " + h / 110 + ")"}>
          {range(6).map((i) => (
            <ellipse
              cx={52 + 8 * i}
              cy={47 + 3 * i}
              key={i}
              rx="51"
              ry="39"
              fill="none"
              stroke={fill}
              transform={"rotate(-25 " + (52 + i * 8) + " " + (47 + 3 * i) + ")"}
            />
          ))}
        </g>
      )}
      {kind === "Pricing" && (
        <g transform={"scale(" + w / 188 + " " + h / 106 + ")"}>
          <Pricing dark={!!variant} color={fill} />
        </g>
      )}
      {kind === "Dashboard" && (
        <g transform={"scale(" + w / 496 + " " + h / 330 + ")"}>
          <Dashboard color={fill} />
        </g>
      )}
      {kind === "Sticker" && (
        <g transform={"scale(" + w / 318 + " " + h / 314 + ")"}>
          <circle cx="159" cy="157" r="150" fill="#1e1e22" stroke="#fff" strokeWidth="9" />
          <circle
            cx="159"
            cy="157"
            r="122"
            fill="none"
            stroke="#fefefe"
            strokeWidth="5"
            strokeDasharray="4 8"
          />
          <circle cx="159" cy="157" r="86" fill={fill} />
          <text x="159" y="171" fontWeight="bold" fontSize="32" textAnchor="middle" fill="white">
            {text}
          </text>
        </g>
      )}
      {text && ["Rectangle", "Diamond", "Note", "Card", "Text", "Ellipse"].includes(kind) && (
        <text
          fill={kind === "Text" ? fill : "#131820"}
          fontFamily={hand ? "Comic Sans MS, Segoe Print, cursive" : "Inter,Arial,sans-serif"}
          fontSize={font}
          fontWeight={variant === 1 && !hand ? 700 : 400}
          letterSpacing={variant === 1 && kind === "Text" ? -font * 0.042 : 0}
          textAnchor={centered && kind !== "Text" ? "middle" : "start"}
        >
          {lines.map((line, i) => (
            <tspan
              key={line + "-" + i.toString()}
              x={kind === "Text" ? 0 : centered ? w / 2 : 6}
              y={
                kind === "Text"
                  ? font * (0.9 + i * 1.02)
                  : centered
                    ? h / 2 + font * (0.35 + (i - (lines.length - 1) / 2) * 1.22)
                    : 6 + font * (1 + 1.19 * i)
              }
            >
              {line}
            </tspan>
          ))}
        </text>
      )}
      {p.votes
        ? range(p.votes).map((i) => (
            <circle
              key={i}
              r={kind === "Sketch" ? 5 : 3.5}
              fill={inks[i % 5]}
              stroke="white"
              strokeWidth=".35"
              cx={w - 9 - i * (kind === "Sketch" ? 9 : 6)}
              cy={kind === "Sketch" ? 10 : h - 9}
            />
          ))
        : null}
    </>
  );
}

function Compound({ p, fill }: { p: Piece; fill: string }) {
  const [first, ...rest] = p.paths!.map(
    (pts) => "M" + pts.map((pt) => pt.join(",")).join("L") + "Z",
  );
  const id = "mask-" + p.id;
  if (p.operation === "Intersect" || p.operation === "Minus Front")
    return (
      <>
        <defs>
          <mask id={id}>
            <rect width={p.w} height={p.h} fill={p.operation === "Intersect" ? "black" : "white"} />
            <path d={rest.join("")} fill={p.operation === "Intersect" ? "white" : "black"} />
          </mask>
        </defs>
        <path d={first} fill={fill} mask={"url(#" + id + ")"} />
      </>
    );
  return (
    <path
      d={first + rest.join("")}
      fill={fill}
      fillRule={p.operation === "Exclude" ? "evenodd" : "nonzero"}
      stroke={p.operation === "Divide" ? "white" : "none"}
    />
  );
}
