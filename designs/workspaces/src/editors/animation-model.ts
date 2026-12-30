export interface Transform {
  x: number;
  y: number;
  angle: number;
  opacity: number;
  scale: number;
}
export interface Pose extends Transform {
  time: number;
}
export type Shape = "text" | "rect" | "circle" | "line" | "ring" | "pen";
export interface Track {
  image?: string;
  symbol?: string;
  group?: string;
  flipX?: boolean;
  flipY?: boolean;
  hue?: number;
  saturation?: number;
  exposure?: number;
  id: string;
  label: string;
  kind: Shape;
  keys: Pose[];
  color: string;
  hidden?: boolean;
  locked?: boolean;
  width: number;
  height: number;
  content: string;
  size: number;
  ease: string;
  start: number;
  end: number;
  points?: number[][];
  blur: number;
  glow: number;
}
export interface Project {
  width?: number;
  height?: number;
  transparent?: boolean;
  markers?: number[];
  inPoint?: number;
  outPoint?: number;
  name: string;
  fps: number;
  frames: number;
  background: string;
  layers: Track[];
}
export function pose(
  time: number,
  x: number,
  y: number,
  angle = 0,
  opacity = 100,
  scale = 100,
): Pose {
  return { time, x, y, angle, opacity, scale };
}
export function makeLayer(
  kind: Shape,
  label: string,
  color: string,
  width: number,
  height: number,
  keys: Pose[],
  size = 48,
  content = "",
): Track {
  return {
    id: crypto.randomUUID(),
    label,
    color,
    kind,
    width,
    height,
    keys,
    size,
    content,
    ease: "Smooth",
    start: 0,
    end: 360,
    blur: 0,
    glow: 0,
  };
}
export function seed(vector: boolean): Project {
  const text = (
    name: string,
    x: number,
    y: number,
    width: number,
    size: number,
    message: string,
    delay = 0,
  ) =>
    makeLayer(
      "text",
      name,
      "#f6f4ff",
      width,
      size * 1.25,
      [pose(delay, x, y + 35, 0, 0), pose(delay + 30, x, y)],
      size,
      message,
    );
  const hero = makeLayer("rect", "Hero block", "#ff875f", 84, 84, [
    pose(0, -60, 320),
    pose(20, 160, 110, 95),
    pose(40, 390, 410, 235),
    pose(54, 540, 192, 326),
    pose(66, 770, 410, 455),
    pose(78, 910, 240, 540),
    pose(89, 1050, 410, 635),
    pose(105, 1300, 140, 790, 0),
  ]);
  hero.ease = "Bounce";
  const vectorLayers = [
    text("Pointer", 660, 315, 100, 55, "↖", 120),
    makeLayer("rect", "Button", "#16161d", 220, 62, [
      pose(111, 640, 418, 0, 0),
      pose(129, 640, 390),
    ]),
    text("Tagline", 640, 314, 300, 22, "DESIGN IN MOTION", 104),
    makeLayer("rect", "Wordmark block", "#a18af8", 90, 90, [
      pose(90, 435, 175, 0, 0),
      pose(104, 435, 210, 25),
    ]),
    text("Wordmark shadow", 705, 220, 395, 58, "Workspaces", 89),
    makeLayer("circle", "Impact ring", "#9abfb5", 186, 186, [
      pose(36, 390, 410, 0, 0, 15),
      pose(40, 390, 410, 0, 45, 60),
      pose(57, 390, 410, 0, 0, 110),
    ]),
    hero,
    makeLayer("rect", "Blue block", "#5f5ad7", 94, 87, [
      pose(0, 1300, 360, 240),
      pose(29, 520, 422, 55),
      pose(54, 98, 203, 20),
      pose(75, -125, 550, -80),
    ]),
    makeLayer("line", "Floor", "#33465d", 1110, 2, [pose(0, 640, 457)]),
  ];
  vectorLayers.slice(0, 5).forEach((l, i) => {
    l.start = l.keys[0].time;
    if (i === 2 || i === 4) l.color = "#24212c";
  });
  const heading = text("Build with blocks", 435, 345, 740, 96, "BUILD WITH\nBLOCKS.");
  heading.height = 214;
  const launch = [
    text("Studio / wordmark", 216, 85, 278, 27, "⬡  Workspaces"),
    text("Design in motion", 255, 197, 350, 12, "D E S I G N   I N   M O T I O N"),
    heading,
    text("Your next product starts here", 322, 508, 495, 24, "Your next product starts here.", 12),
    text("Edition / 2026", 255, 643, 360, 12, "STUDIO  /  PRODUCT DESIGN  /  2026"),
    text("001 / Infinite possibilities", 1115, 643, 126, 12, "WORKSPACES"),
    makeLayer("circle", "Signal / warm amber", "#fdb967", 8, 8, [pose(0, 70, 198)]),
    makeLayer("ring", "Prismatic torus", "#9162f5", 590, 470, [
      pose(0, 945, 430, -24, 5, 55),
      pose(72, 880, 345, -22),
      pose(184, 831, 369, 29),
      pose(360, 940, 350, -55, 90, 75),
    ]),
    ...[1, 2, 3].map((n) =>
      makeLayer("circle", "Orbit " + n, "#9189b6", 780 + 40 * n, 298 + n * 24, [
        pose(0, 880, 346, -15, 32),
        pose(360, 880, 346, -36, 32),
      ]),
    ),
    makeLayer("circle", "Ambient light", "#574179", 470, 470, [pose(0, 795, 392, 0, 52)]),
  ];
  launch.at(-1)!.blur = 145;
  return {
    name: vector ? "Studio · Logo sting" : "Workspaces — Launch Film",
    fps: vector ? 24 : 30,
    frames: vector ? 144 : 360,
    background: vector ? "#faf9fb" : "#0e0d1b",
    layers: vector ? vectorLayers : launch,
  };
}
export function interpolate(layer: Track, time: number): Pose {
  const keys = layer.keys;
  const next = keys.findIndex((k) => k.time >= time);
  if (next <= 0) return { ...keys[next === 0 ? 0 : keys.length - 1], time };
  const a = keys[next - 1],
    b = keys[next];
  const t = (time - a.time) / (b.time - a.time);
  let ratio = t;
  if (layer.ease === "Smooth") ratio = t * t * (3 - 2 * t);
  if (layer.ease === "Hold") ratio = t === 1 ? 1 : 0;
  const lerp = (s: number, e: number) => s + (e - s) * ratio;
  const y =
    layer.ease === "Bounce"
      ? a.y + (b.y - a.y) * (b.y > a.y ? t * t : 1 - (1 - t) ** 2)
      : lerp(a.y, b.y);
  return pose(
    time,
    lerp(a.x, b.x),
    y,
    lerp(a.angle, b.angle),
    lerp(a.opacity, b.opacity),
    lerp(a.scale, b.scale),
  );
}
export const stamp = (frames: number, fps: number) =>
  [
    Math.floor(frames / (fps * 3600)),
    Math.floor(frames / (fps * 60)) % 60,
    Math.floor(frames / fps) % 60,
    frames % fps,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
export function withKey(track: Track, key: Pose) {
  return {
    ...track,
    keys: [...track.keys.filter((k) => k.time !== key.time), key].toSorted(
      (a, b) => a.time - b.time,
    ),
  };
}
