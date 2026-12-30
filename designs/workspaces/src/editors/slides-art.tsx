import { useId, type PointerEvent as Pointer } from "react";
import type { Piece, Slide } from "./slides-model";

const keyFor = (label: string, pos: number) => label + pos;
const format = (n: number) => n.toLocaleString("en-US");
function Plot({ item: o }: { item: Piece }) {
  const { w, h, labels = [], data = [], color } = o;
  const max = Math.max(...data.flat(), 1);
  const ceiling = max <= 100 ? 100 : Math.ceil(max / 500) * 500;
  const palette = data.length > 1 ? ["#334155", color] : [color];
  const height = h - 98,
    width = w - 52;
  const band = width / Math.max(1, labels.length),
    bw = (band * 0.62) / data.length;
  const y = (n: number) => 39 + height * (1 - n / ceiling);
  const tick = ceiling <= 100 ? 4 : 3;
  if (o.plot === "Bar")
    return (
      <g fill="#344258" fontSize={17}>
        <text x={w / 2} y={25} textAnchor="middle" fontSize={o.size}>
          {o.text}
        </text>
        {labels.map((label, i) => (
          <g key={keyFor(label, i)} transform={`translate(0 ${50 + (i * height) / labels.length})`}>
            <text x={0} y={height / labels.length / 2}>
              {label}
            </text>
            {data.map((row, k) => (
              <rect
                key={palette[k]}
                x={90}
                width={((w - 100) * row[i]) / ceiling}
                y={(k * height) / labels.length / data.length}
                height={height / labels.length / data.length - 5}
                fill={palette[k]}
              />
            ))}
          </g>
        ))}
      </g>
    );
  return (
    <g fill="#344258">
      <text x={w / 2} y={24} textAnchor="middle" fontSize={o.size}>
        {o.text}
      </text>
      {Array.from({ length: tick + 1 }, (_, i) => Math.round((ceiling * i) / tick)).map((n) => (
        <g key={n}>
          <text x={43} y={y(n) + 5} textAnchor="end" fontSize={16}>
            {format(n)}
          </text>
          <path stroke={n ? "#d9dbdf" : "#a3a3a3"} d={"M51 " + y(n) + "h" + width} />
        </g>
      ))}
      {labels.map((label, i) => (
        <text
          key={keyFor(label, i)}
          x={51 + (i + 0.5) * band}
          y={h - 39}
          fontSize={16}
          textAnchor="middle"
        >
          {label}
        </text>
      ))}
      {data.map((series, k) => (
        <g key={palette[k]}>
          {o.kind === "line" && (
            <polyline
              fill={o.plot === "Area" ? palette[k] : "none"}
              fillOpacity={0.3}
              stroke={palette[k]}
              strokeWidth="5"
              points={
                (o.plot === "Area" ? `${51 + band / 2},${y(0)} ` : "") +
                series.map((v, i) => 51 + (i + 0.5) * band + "," + y(v)).join(" ") +
                (o.plot === "Area" ? ` ${51 + width - band / 2},${y(0)}` : "")
              }
            />
          )}
          {series.map((n, i) => {
            const x =
              51 + band * (i + 0.5) + (o.kind === "line" ? 0 : (k - (data.length - 1) / 2) * bw);
            return (
              <g key={x}>
                {o.kind === "line" ? (
                  <circle cx={x} cy={y(n)} r="7" fill={palette[k]} />
                ) : (
                  <rect
                    x={x - bw / 2 + 1}
                    width={Math.max(1, bw - 2)}
                    y={y(n)}
                    height={height + 39 - y(n)}
                    fill={palette[k]}
                  />
                )}
                <text x={x} y={y(n) - 6} fontSize={14} textAnchor="middle">
                  {format(n)}
                </text>
              </g>
            );
          })}
          {o.legend?.[k] && (
            <g transform={"translate(" + (w / 2 - 104 + k * 104) + " " + (h - 19) + ")"}>
              <rect width="12" height="12" fill={palette[k]} />
              <text x={18} y={11} fontSize={14}>
                {o.legend[k]}
              </text>
            </g>
          )}
        </g>
      ))}
    </g>
  );
}
function Donut({ item: o }: { item: Piece }) {
  const colors = [o.color, "#564bea", "#0d9488", "#087088"];
  const numbers = o.data?.[0] || [];
  const total = numbers.reduce((a, b) => a + b, 0) || 1;
  return (
    <svg width={o.w} height={o.h} viewBox="0 0 405 365">
      <text x={202} y={25} textAnchor="middle" fontSize={o.size} fill="#344258">
        {o.text}
      </text>
      {numbers.map((n, i) => {
        const angle = (n / total) * 100,
          start = (numbers.slice(0, i).reduce((a, b) => a + b, 0) * 100) / total;
        const r = ((start + angle * 0.5) * Math.PI) / 50;
        return (
          <g key={keyFor(o.labels?.[i] || "", i)}>
            <circle
              cx="202"
              cy="183"
              r={o.plot === "Pie" ? 67 : 103}
              strokeWidth={o.plot === "Pie" ? 134 : 62}
              stroke={colors[i]}
              fill="none"
              pathLength="100"
              strokeDasharray={angle + " 100"}
              strokeDashoffset={-start}
            />
            <text
              x={202 + 103 * Math.cos(r)}
              y={188 + 103 * Math.sin(r)}
              fill="white"
              fontSize="17"
              textAnchor="middle"
            >
              {Math.round(angle)}%
            </text>
            <rect x={20 + i * 95} y={340} width="10" height="10" fill={colors[i]} />
            <text x={36 + i * 95} y={350} fontSize="13" fill="#344258">
              {o.labels?.[i]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
function Table({ item: o }: { item: Piece }) {
  const rows = o.text.split("\n");
  const height = o.h / rows.length;
  return (
    <g fontSize={o.size}>
      {rows.map((row, i) => {
        const cells = row.split("|"),
          width = o.w / cells.length;
        return (
          <g key={keyFor(row, i)} transform={"translate(0 " + height * i + ")"}>
            <rect
              width={o.w}
              height={height}
              fill={i ? (i % 2 ? "#f1f3f5" : "#e2e6ea") : o.color}
            />
            {cells.map((cell, j) => (
              <text
                key={keyFor(cell, j)}
                x={width * j + 12}
                y={height / 2 + o.size * 0.35}
                fill={i ? "#272e39" : "white"}
              >
                {cell}
              </text>
            ))}
          </g>
        );
      })}
    </g>
  );
}
function Laptop({ item: o }: { item: Piece }) {
  const id = useId();
  return (
    <svg width={o.w} height={o.h} viewBox="0 0 402 444" preserveAspectRatio="none">
      <defs>
        <linearGradient id={id + "w"} x2="90%" y2="50%">
          <stop stopColor="#ecece5" />
          <stop offset="1" stopColor="#dcdcd4" />
        </linearGradient>
        <linearGradient id={id + "d"} x2="0" y2="100%">
          <stop stopColor="#cbb598" />
          <stop offset=".5" stopColor="#f4ebda" />
          <stop offset="1" stopColor="#dbc8aa" />
        </linearGradient>
        <linearGradient id={id + "a"} x2="100%" y2="50%">
          <stop stopColor="#aaa9a4" />
          <stop offset=".25" stopColor="#e4e3dd" />
          <stop offset="1" stopColor="#a5a39f" />
        </linearGradient>
        <pattern id={id + "wood"} width={96} height={19} patternUnits="userSpaceOnUse">
          <path
            d="M0 4q40 3 96 0M0 7q20 -3 96 1M0 11q80 -2 96 2"
            stroke="#aa8b65"
            opacity=".26"
            fill="none"
          />
        </pattern>
      </defs>
      <rect width="402" height="444" fill={"url(#" + id + "w)"} />
      <path d="M0 249H402V444H0Z" fill={"url(#" + id + "d)"} />
      <path d="M0 249H402V444H0Z" fill={"url(#" + id + "wood)"} />
      <path
        d="M0 294h402M0 352h402M0 407h402M125 407v37"
        stroke="#a5885c"
        strokeWidth="3"
        opacity=".55"
      />
      <ellipse cx="203" cy="362" rx="179" ry="16" fill="#66543c" opacity=".57" />
      <rect x="49" y="81" width="304" height="206" rx="10" fill="#25272c" />
      <rect x="55" y="91" width="292" height="184" fill="white" />
      <image x="55" y="91" width="292" height="184" href={o.text} />
      <path d="M49 287H353L384 356Q384 367 371 367H31Q18 367 18 356Z" fill="#858481" />
      <path d="M49 286H353L384 356H18Z" fill={"url(#" + id + "a)"} />
      {Array.from({ length: 5 }, (_, r) => r).map((r) => (
        <g
          key={r}
          transform={
            "translate(" + (64 - r * 3) + " " + (292 + r * 7) + ") scale(" + (1 + 0.022 * r) + " 1)"
          }
        >
          {Array.from({ length: 16 }, (_, i) => i).map((i) => (
            <rect key={i} x={i * 17} width="15" height="5.5" rx="1.5" fill="#292a2c" />
          ))}
        </g>
      ))}
      <rect x="150" y="329" width="102" height="24" rx="3" fill="#c4c3bf" stroke="#a2a1a0" />
    </svg>
  );
}
export const paths: Record<string, string> = {
  Line: "M0 100L100 0",
  Arrow: "M0 100L98 2M76 2H98V24",
  Triangle: "M50 0L100 100H0Z",
  "Right Triangle": "M0 0L100 100H0Z",
  Diamond: "M50 0L100 50 50 100 0 50Z",
  Parallelogram: "M20 0H100L80 100H0Z",
  Trapezoid: "M20 0H80L100 100H0Z",
  Pentagon: "M50 0L100 40 80 100H20L0 40Z",
  Hexagon: "M25 0H75L100 50 75 100H25L0 50Z",
  Octagon: "M30 0H70L100 30V70L70 100H30L0 70V30Z",
  Plus: "M35 0H65V35H100V65H65V100H35V65H0V35H35Z",
  Heart: "M50 100C-62 24 40 -28 50 20C60 -28 162 24 50 100Z",
  "Right Arrow": "M0 25H58V0L100 50 58 100V75H0Z",
  "Left Arrow": "M100 25H42V0L0 50 42 100V75H100Z",
  "Up Arrow": "M25 100V42H0L50 0 100 42H75V100Z",
  "Down Arrow": "M25 0V58H0L50 100 100 58H75V0Z",
  Chevron: "M0 0H65L100 50 65 100H0L35 50Z",
  "Pentagon Arrow": "M0 0H65L100 50 65 100H0Z",
  Star: "M50 0L61 35H100L69 59 81 96 50 74 19 96 31 59 0 35H39Z",
  "Speech Callout": "M0 0H100V80H36L15 100 20 80H0Z",
};
function Shape({ item: o }: { item: Piece }) {
  const { w, h, color, size } = o;
  if (o.shape && Object.hasOwn(paths, o.shape)) {
    const line = ["Line", "Arrow"].includes(o.shape);
    return (
      <path
        transform={`scale(${w / 100} ${h / 100})`}
        d={paths[o.shape]}
        fill={line ? "none" : color}
        stroke={o.line || (line ? color : "none")}
        strokeWidth="1.5"
      />
    );
  }
  switch (o.kind) {
    case "chart":
    case "line":
      return <Plot item={o} />;
    case "donut":
      return <Donut item={o} />;
    case "table":
      return <Table item={o} />;
    case "image":
      return <image width={w} height={h} href={o.text} />;
    case "laptop":
      return <Laptop item={o} />;
    case "stroke":
      return (
        <polyline
          points={o.points?.map((pair) => pair.join(",")).join(" ")}
          stroke={color}
          strokeWidth={size}
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="none"
        />
      );
    case "rectangle":
      return (
        <rect
          width={w}
          height={h}
          rx={o.radius || 0}
          fill={color}
          stroke={o.line || "none"}
          strokeWidth="3"
        />
      );
    case "ellipse":
      return (
        <ellipse
          cx={w / 2}
          cy={h / 2}
          rx={w / 2}
          ry={h / 2}
          fill={color}
          stroke={o.line || "none"}
          strokeWidth="3"
        />
      );
    default: {
      const x = o.align === "middle" ? w / 2 : o.align === "end" ? w : 0;
      return (
        <>
          {o.highlight && <rect width={w} height={h} fill={o.highlight} />}
          <text
            fontSize={size}
            xmlSpace="preserve"
            fontFamily={o.font || "Arial, sans-serif"}
            letterSpacing={o.tracking}
            textAnchor={o.align || "start"}
            fontWeight={o.bold ? 700 : 400}
            fontStyle={o.italic ? "italic" : "normal"}
            textDecoration={o.under ? "underline" : o.strike ? "line-through" : "none"}
            fill={color}
          >
            {o.text.split("\n").map((line, i) => (
              <tspan key={keyFor(line, i)} x={x} y={size * (0.98 + i * (o.spacing || 1.18))}>
                {line}
              </tspan>
            ))}
          </text>
        </>
      );
    }
  }
}
type Handlers = {
  pick: (e: Pointer<SVGGElement>, o: Piece) => void;
  edit: (o: Piece) => void;
  selected?: string;
};
export function PageArt({
  slide,
  studio,
  n,
  handlers,
  play = false,
}: {
  slide: Slide;
  studio: boolean;
  n: number;
  handlers?: Handlers;
  play?: boolean;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="sl-art"
      width="100%"
      height="100%"
      viewBox="0 0 1280 720"
      fontFamily="Arial, sans-serif"
      data-effect={play ? slide.transition : undefined}
      style={play ? { animationDuration: (slide.duration ?? 0.65) + "s" } : undefined}
    >
      <rect width="1280" height="720" fill={slide.fill} />
      {!studio && slide.fill === "#ffffff" && (
        <g fill="#19191d">
          <image href="/mark.svg" x="64" y="40" width="34" height="34" />
          <text x={112} y={65} fontSize={23} fontWeight={700}>
            Shadcnblocks
          </text>
          <text x={1164} y={62} fontSize={17} fill="#616170">
            {String(n).padStart(2, "0")}
          </text>
          <path d="M64 671H1215" stroke="#d9d9d7" />
          <text x="64" y="698" fontSize="13" fill="#666673">
            SHADCNBLOCKS.COM　/　BUILD YOUR NEXT IDEA
          </text>
        </g>
      )}
      {studio && (n !== 1 || slide.footer !== undefined || slide.number) && (
        <g fontSize={16} fill="#525f75" textAnchor="middle">
          <text x="640" y="688">
            {slide.footer ?? "Shadcnblocks · Admin Kit 2.5 launch review"}
          </text>
          <text x="1196" y="688">
            {slide.number === false ? "" : n}
          </text>
        </g>
      )}
      {slide.items
        .filter((o) => !o.hidden)
        .map((o) => (
          <g
            key={o.id}
            transform={
              "translate(" +
              o.x +
              " " +
              o.y +
              ") rotate(" +
              (o.angle || 0) +
              " " +
              o.w / 2 +
              " " +
              o.h / 2 +
              ")" +
              (o.flipX || o.flipY
                ? ` translate(${o.flipX ? o.w : 0} ${o.flipY ? o.h : 0}) scale(${o.flipX ? -1 : 1} ${o.flipY ? -1 : 1})`
                : "")
            }
            data-id={o.id}
            className="sl-node"
            onPointerDown={handlers && ((e) => handlers.pick(e, o))}
            onDoubleClick={handlers && (() => handlers.edit(o))}
          >
            <g
              opacity={(o.opacity ?? 100) / 100}
              data-effect={play ? o.effect : undefined}
              style={
                play
                  ? {
                      animationDelay: (o.delay || 0) + "s",
                      animationDuration: (o.duration ?? 0.65) + "s",
                    }
                  : undefined
              }
            >
              <Shape item={o} />
            </g>
            {handlers && <rect width={o.w} height={o.h} fill="transparent" />}
            {handlers?.selected === o.id && (
              <g stroke="#2563eb" strokeWidth={2} fill="#ffffff">
                <rect width={o.w} height={o.h} fill="none" strokeDasharray="6 3" />
                {[
                  [0, 0],
                  [o.w, 0],
                  [0, o.h],
                ].map(([x, y]) => (
                  <rect key={x + "-" + y} x={x - 5} y={y - 5} width="10" height="10" />
                ))}
                <rect
                  x={o.w - 9}
                  y={o.h - 9}
                  width={18}
                  height={18}
                  data-resize="true"
                  style={{ cursor: "nwse-resize" }}
                />
              </g>
            )}
          </g>
        ))}
    </svg>
  );
}
