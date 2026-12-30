import { memo } from "react";
import { interpolate, type Track, type Project, type Pose } from "./animation-model";

function torusImage() {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 650;
  const c = canvas.getContext("2d")!;
  const pixels = c.createImageData(800, 650);
  const zbuffer = new Float32Array(800 * 650).fill(-500);
  // A ring with a warm back light, two rim lights and a violet fill. Rotate
  // the surface normals together with the mesh before computing the lighting.
  const cos = 0.686,
    sin = Math.sqrt(1 - cos * cos);
  const stops = [
    [233, 130, 58],
    [183, 85, 85],
    [147, 81, 187],
    [87, 45, 201],
    [66, 31, 149],
  ];
  for (let i = 0; i < 2048; i++) {
    const u = (Math.PI * 2 * i) / 2048,
      x = Math.cos(u),
      y = Math.sin(u);
    const t = (y + 1) * 1.999,
      k = Math.floor(t);
    const base = stops[k].map((v, j) => v + (stops[k + 1][j] - v) * (t - k));
    for (let j = 0; j < 768; j++) {
      const a = (Math.PI * 2 * j) / 768,
        n = Math.cos(a),
        m = Math.sin(a),
        r = 278 + 117 * n;
      const px = Math.round(400 + x * r),
        py = Math.round(325 + r * y * cos + 117 * m * sin);
      const offset = py * 800 + px,
        z = 117 * m * cos - r * y * sin;
      if (z < zbuffer[offset]) continue;
      zbuffer[offset] = z;
      const nx = n * x,
        ny = n * y * cos + m * sin,
        nz = m * cos - n * y * sin;
      const diffuse = Math.max(0, -0.49 * nx - 0.69 * ny + 0.52 * nz);
      const gleam =
        Math.pow(Math.max(0, -0.29 * nx - 0.53 * ny + 0.798 * nz), 22) * 0.55 +
        Math.exp(-((x + 0.94) ** 2 + (y + 0.31) ** 2) * 18) * Math.max(0, nz) * 0.9;
      const weave = i % 6 === 0 || j % 5 === 0 ? 0.935 : 1;
      const brightness = 0.18 + 0.6 * diffuse + 0.33 * Math.max(0, nz);
      for (let channel = 0; channel < 3; channel++)
        pixels.data[offset * 4 + channel] = (brightness * base[channel] + gleam * 255) * weave;
      pixels.data[offset * 4 + 3] = 255;
    }
  }
  c.putImageData(pixels, 0, 0);
  return canvas.toDataURL("image/webp", 0.95);
}
let ring = "";
const Ring = memo(function Ring() {
  if (!ring) ring = torusImage();
  return <image x={-295} y={-235} width="590" height="470" href={ring} />;
});
function Artwork({ layer: l }: { layer: Track }) {
  const { width: w, height: h, content, kind, color, size } = l;
  if (l.image) return <image href={l.image} width={w} height={h} x={-w / 2} y={-h / 2} />;
  if (kind === "ring") return <Ring />;
  if (kind === "circle")
    return (
      <ellipse
        rx={w / 2}
        ry={h / 2}
        fill={l.label.startsWith("Orbit") ? "none" : color}
        stroke={color}
        strokeWidth="2"
      />
    );
  if (kind === "line") return <path d={"M" + -w / 2 + " 0h" + w} stroke={color} strokeWidth={h} />;
  if (kind === "pen")
    return (
      <polyline
        points={l.points?.map(([x, y]) => x + "," + y).join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={h}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    );
  if (kind === "text")
    return (
      <text
        fontSize={size}
        fontFamily="Arial,sans-serif"
        fontWeight={size >= 28 ? 700 : 400}
        fill={color}
        letterSpacing={size >= 70 ? -3 : 0}
      >
        {content.split("\n").map((line, i) => (
          <tspan key={line + (i * size).toString()} x={-w / 2} y={-h / 2 + size * (0.84 + i)}>
            {line}
          </tspan>
        ))}
      </text>
    );
  return <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="16" fill={color} />;
}
function transform(p: Pose) {
  return "translate(" + p.x + " " + p.y + ") rotate(" + p.angle + ") scale(" + p.scale / 100 + ")";
}
function animate(l: Track, project: Project) {
  // A short sampled track keeps the exported SVG independent of the editor runtime.
  const positions = Array.from({ length: project.frames + 1 }, (_, i) => interpolate(l, i));
  const timing = { dur: project.frames / project.fps + "s", repeatCount: "indefinite" };
  return (
    <>
      <animate
        attributeName="opacity"
        values={positions
          .map((p) => (p.time < l.start || p.time > l.end ? 0 : p.opacity / 100))
          .join(";")}
        {...timing}
      />
      <animateTransform
        attributeName="transform"
        type="translate"
        values={positions.map((p) => p.x + " " + p.y).join(";")}
        {...timing}
      />
      <animateTransform
        attributeName="transform"
        type="rotate"
        additive="sum"
        values={positions.map((p) => p.angle).join(";")}
        {...timing}
      />
      <animateTransform
        attributeName="transform"
        type="scale"
        additive="sum"
        values={positions.map((p) => p.scale / 100).join(";")}
        {...timing}
      />
    </>
  );
}
export function Stage({
  project,
  vector,
  time,
  select,
  selected,
  path,
  onion,
  grid,
  preview,
  exportMotion = false,
}: {
  project: Project;
  vector: boolean;
  time: number;
  selected: string;
  select?: (l: Track, e: React.PointerEvent) => void;
  path?: boolean;
  onion?: boolean;
  grid?: boolean;
  preview: boolean;
  exportMotion?: boolean;
}) {
  const active = project.layers.find((l) => l.id === selected);
  const pathPoints = active
    ? Array.from({ length: project.frames + 1 }, (_, i) => interpolate(active, i))
    : [];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1280 720"
      role="img"
      aria-label={project.name}
      className="an-svg"
    >
      <defs>
        <pattern id="an-grid" width="80" height="80" patternUnits="userSpaceOnUse">
          <path d="M80 0H0V80" fill="none" stroke="#9997c7" strokeWidth="1.5" opacity=".18" />
        </pattern>
        <linearGradient id="an-haze" x2="0" y2="1">
          <stop stopColor={project.background} />
          <stop offset="1" stopColor={vector ? "#efedf7" : project.background} />
        </linearGradient>
      </defs>
      {!project.transparent && <rect width="1280" height="720" fill="url(#an-haze)" />}
      {grid && !preview && <rect width="1280" height="720" fill="url(#an-grid)" />}
      {onion &&
        !preview &&
        project.layers
          .filter((l) => l.kind === "rect" && !l.hidden && l.start < time)
          .map((l) => (
            <g key={l.id} opacity=".2">
              {[-22, -14, -6, 5, 12, 20].map((n) => (
                <g key={n} transform={transform(interpolate(l, time + n))}>
                  <Artwork layer={l} />
                </g>
              ))}
            </g>
          ))}
      {project.layers.toReversed().map((l) => {
        if (l.hidden || (!exportMotion && (time < l.start || time > l.end))) return null;
        const p = interpolate(l, time);
        const effect = l.blur ? "blur(" + l.blur + "px)" : "";
        const glow = l.glow ? " drop-shadow(0 0 " + l.glow + "px " + l.color + ")" : "";
        return (
          <g
            key={l.id}
            transform={transform(p)}
            opacity={p.opacity / 100}
            style={{
              filter:
                effect +
                glow +
                (l.hue ? " hue-rotate(" + l.hue + "deg)" : "") +
                (l.saturation !== undefined ? " saturate(" + l.saturation + "%)" : "") +
                (l.exposure ? " brightness(" + 2 ** l.exposure + ")" : ""),
              cursor: preview ? "auto" : "move",
            }}
            onPointerDown={(e) => select?.(l, e)}
          >
            {exportMotion && animate(l, project)}
            <g transform={"scale(" + (l.flipX ? -1 : 1) + " " + (l.flipY ? -1 : 1) + ")"}>
              <Artwork layer={l} />
            </g>
            {!preview && l.id === selected && (
              <g stroke="#3478fd" strokeWidth="2" fill="white">
                <rect
                  fill="transparent"
                  x={-l.width / 2}
                  y={-l.height / 2}
                  width={l.width}
                  height={l.height}
                />
                <path d={"M0 " + -l.height / 2 + "v-35"} />
                <circle r="7" cy={-l.height / 2 - 35} />
                {[-1, 1].map((x) => (
                  <g key={x}>
                    {[-1, 1].map((y) => (
                      <rect
                        key={y}
                        x={(x * l.width) / 2 - 6}
                        y={(y * l.height) / 2 - 6}
                        width="12"
                        height="12"
                      />
                    ))}
                  </g>
                ))}
              </g>
            )}
          </g>
        );
      })}
      {path && !preview && active && (
        <g fill="white" stroke="#3478fd" strokeWidth="2" pointerEvents="none">
          <polyline points={pathPoints.map((p) => p.x + "," + p.y).join(" ")} fill="none" />
          {active.keys.map((k) => (
            <circle key={k.time} cx={k.x} cy={k.y} r="7" />
          ))}
        </g>
      )}
    </svg>
  );
}
