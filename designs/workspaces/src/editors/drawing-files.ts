import { piece, sheet, type Piece, type Sheet } from "./drawing-model";
export function bounds(items: Piece[]) {
  const xs = items.flatMap((p) => [p.x, p.x + p.w]),
    ys = items.flatMap((p) => [p.y, p.y + p.h]);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return [x, y, Math.max(1, Math.max(...xs) - x), Math.max(1, Math.max(...ys) - y)];
}
export function copies(items: Piece[], offset = 20) {
  const ids = new Map(items.map((p) => [p.id, crypto.randomUUID()])),
    groups = new Map(items.filter((p) => p.groupId).map((p) => [p.groupId, crypto.randomUUID()]));
  return items.map((n) =>
    Object.assign({}, n, {
      id: ids.get(n.id)!,
      x: n.x + offset,
      y: n.y + offset,
      groupId: groups.get(n.groupId),
      links: n.links?.map((id) => ids.get(id) || id),
      locked: false,
    }),
  );
}
export function excalidraw(b: Sheet) {
  return {
    type: "excalidraw",
    version: 2,
    source: location.origin,
    elements: b.nodes.map((n, index) => {
      const type =
        n.kind === "Path"
          ? "freedraw"
          : ["Rectangle", "Text", "Arrow", "Ellipse", "Line", "Diamond"].includes(n.kind)
            ? n.kind.toLowerCase()
            : "rectangle";
      return {
        type,
        id: n.id,
        x: n.x,
        y: n.y,
        width: n.w,
        height: n.h,
        angle: (n.rotation * Math.PI) / 180,
        strokeColor: n.stroke === "none" ? n.fill : n.stroke,
        backgroundColor: n.stroke === "none" ? "transparent" : n.fill,
        fillStyle: "solid",
        strokeWidth: n.weight,
        strokeStyle: "solid",
        roughness: 1,
        opacity: n.opacity,
        groupIds: n.groupId ? [n.groupId] : [],
        seed: index + 1,
        version: 1,
        versionNonce: index + 1,
        isDeleted: false,
        locked: !!n.locked,
        text: n.text,
        originalText: n.text,
        fontSize: n.font,
        fontFamily: 1,
        points: n.points || [
          [0, 0],
          [n.w, n.h],
        ],
        customData: { art: n },
      };
    }),
    appState: { viewBackgroundColor: b.background || "#ffffff" },
    files: {},
  };
}
const kinds = [
  "Rectangle",
  "Text",
  "Arrow",
  "Ellipse",
  "Line",
  "Diamond",
  "Note",
  "Card",
  "Polygon",
  "Star",
  "Path",
  "Artboard",
  "Image",
  "Contour",
  "Rings",
  "Dashboard",
  "Pricing",
  "Sticker",
  "Sketch",
  "Chart",
];
function validPoints(points?: number[][]) {
  return (
    points === undefined ||
    (Array.isArray(points) &&
      points.length < 50000 &&
      points.every((pt) => Array.isArray(pt) && pt.length === 2 && pt.every(Number.isFinite)))
  );
}
export async function readBoard(file: File) {
  const text = await file.text();
  const source =
    file.type === "image/svg+xml"
      ? new DOMParser().parseFromString(text, "image/svg+xml").querySelector("metadata")
          ?.textContent
      : text;
  if (!source) throw Error("No embedded artwork");
  const data = JSON.parse(source);
  const raw: unknown[] =
    data.type === "excalidraw"
      ? data.elements.filter((e: { isDeleted?: boolean }) => !e.isDeleted)
      : data.nodes;
  if (!Array.isArray(raw) || raw.length > 10000) throw Error("Invalid board");
  const nodes: Piece[] = raw.map((obj) => {
    const el = obj as {
      customData?: { art?: Piece };
      type: string;
      x: number;
      y: number;
      width: number;
      height: number;
      strokeColor: string;
      backgroundColor: string;
      text: string;
      fontSize: number;
      points?: number[][];
    };
    let p = el.customData?.art || (obj as Piece);
    if (data.type === "excalidraw" && !el.customData?.art) {
      const kind = (kinds.find((k) => k.toLowerCase() === el.type) ||
        (el.type === "freedraw" ? "Path" : "Rectangle")) as Piece["kind"];
      p = piece(
        kind,
        el.x,
        el.y,
        el.width,
        el.height,
        ["Line", "Arrow", "Path", "Text"].includes(kind) ? el.strokeColor : el.backgroundColor,
        el.text,
        el.fontSize,
        { stroke: el.strokeColor, points: el.points },
      );
    }
    if (
      !kinds.includes(p.kind) ||
      typeof p.id !== "string" ||
      !/^[-\w]+$/.test(p.id) ||
      ![p.w, p.h, p.x, p.y, p.weight, p.font, p.rotation, p.opacity].every(Number.isFinite) ||
      typeof p.text !== "string" ||
      ![p.stroke, p.fill, ...(p.gradient || [])].every(
        (v) => typeof v === "string" && !/url\s*\(/i.test(v),
      ) ||
      (p.src && !/^data:image\/(png|jpeg|webp|svg\+xml);base64,/i.test(p.src)) ||
      [p.locations, p.alphas, p.gradient, p.links, p.points].some(
        (v) => v != null && !Array.isArray(v),
      ) ||
      !validPoints(p.points) ||
      (p.paths !== undefined &&
        (!Array.isArray(p.paths) ||
          !p.paths.length ||
          p.paths.some((points) => !Array.isArray(points) || !validPoints(points)))) ||
      (p.gradient !== undefined && (p.gradient.length < 2 || p.gradient.length > 256)) ||
      [p.locations, p.alphas].some((values) => values?.some((v) => !Number.isFinite(v))) ||
      (p.variant !== undefined && (!Number.isFinite(p.variant) || p.variant > 512)) ||
      (p.angle !== undefined && !Number.isFinite(p.angle)) ||
      (p.groupId !== undefined && typeof p.groupId !== "string") ||
      (p.fx !== undefined && typeof p.fx !== "string") ||
      (p.links !== undefined && p.links.some((id) => typeof id !== "string"))
    )
      throw Error("Invalid shape");
    return p;
  });
  if (new Set(nodes.map((n) => n.id)).size !== nodes.length) throw Error("Duplicate shape ID");
  const result = sheet(
    typeof data.name === "string" ? data.name : file.name.replace(/\.[^.]+$/, ""),
    nodes,
  );
  const bg = data.appState?.viewBackgroundColor || data.background;
  if (/^#[0-9a-f]{3,8}$/i.test(bg)) result.background = bg;
  return result;
}
export const operations = ["Unite", "Minus Front", "Intersect", "Exclude", "Divide"];
export function contour(n: Piece) {
  if (n.kind === "Path" && n.points) return n.points;
  if (n.kind === "Ellipse" || n.kind === "Polygon" || n.kind === "Star" || n.kind === "Diamond") {
    const count =
      n.kind === "Ellipse" ? 52 : n.kind === "Polygon" ? 6 : n.kind === "Diamond" ? 4 : 10;
    return Array.from({ length: count }, (_, i) => {
      const a = (2 * Math.PI * i) / count,
        r = n.kind === "Star" && i % 2 ? 0.46 : 1;
      return [(n.w * (1 + Math.sin(a) * r)) / 2, (n.h * (1 - Math.cos(a) * r)) / 2];
    });
  }
  return [
    [0, 0],
    [n.w, 0],
    [n.w, n.h],
    [0, n.h],
  ];
}
export function combine(items: Piece[], op: string) {
  const [x, y, w, h] = bounds(items);
  const paths = items.map((n) => contour(n).map(([a, b]) => [n.x + a - x, n.y + b - y]));
  return piece("Path", x, y, w, h, items[0].fill, "", 12, {
    operation: op,
    paths,
    points: paths[0],
    closed: true,
  });
}
