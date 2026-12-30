import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as PE,
  type WheelEvent as WE,
} from "react";
import { download, notify, useHistory } from "../ui";
import {
  initialWorkspace,
  piece,
  sheet,
  type Piece,
  type Kind,
  type Workspace,
} from "./drawing-model";

import {
  copies,
  readBoard,
  excalidraw,
  operations,
  bounds,
  combine,
  contour,
} from "./drawing-files";
const sizes: Record<string, number[]> = {
  whiteboard: [1184, 764, 38],
  "drawing-boards": [928, 884, 50],
  "illustration-studio": [832, 772, 58],
  "vector-design": [706, 740, 54],
};
const toolKinds: Record<string, Kind> = {
  Note: "Note",
  Card: "Card",
  Shape: "Rectangle",
  Rectangle: "Rectangle",
  Text: "Text",
  Type: "Text",
  Polygon: "Polygon",
  Ellipse: "Ellipse",
  Star: "Star",
  Diamond: "Diamond",
  Pen: "Path",
  Pencil: "Path",
  Paintbrush: "Path",
  Brush: "Path",
  Arrow: "Arrow",
  Line: "Line",
  "Line Segment": "Line",
  Artboard: "Artboard",
};
export const drawingKeys = [
  "Selection",
  "Rectangle",
  "Diamond",
  "Ellipse",
  "Arrow",
  "Line",
  "Pencil",
  "Text",
  "Image",
  "Eraser",
];
const whiteColors = ["#ffe37e", "#ffb9cb", "#b5edc1", "#acdaff", "#d5c3ff"];
const fx: Record<string, string> = {
  Blur: "blur(3px)",
  "Outer glow": "drop-shadow(0px 0px 8px #ffc064)",
  "Drop shadow": "drop-shadow(3px 6px 4px #1115)",
};
export function transform(p: Piece) {
  const tx = p.flipX ? -1 : 1,
    ty = p.flipY ? -1 : 1;
  return (
    "translate(" +
    p.x +
    " " +
    p.y +
    ") translate(" +
    p.w / 2 +
    " " +
    p.h / 2 +
    ") rotate(" +
    p.rotation +
    ") scale(" +
    tx +
    " " +
    ty +
    ") translate(" +
    -p.w / 2 +
    " " +
    -p.h / 2 +
    ")"
  );
}
export function linked(p: Piece, nodes: Piece[]) {
  if (!p.links) return p;
  const [a, b] = p.links.map((id) => nodes.find((n) => n.id === id));
  if (!a || !b) return p;
  const ax = a.x + a.w / 2,
    ay = a.y + a.h / 2;
  const bx = b.x + b.w / 2,
    by = b.y + b.h / 2;
  const dx = bx - ax,
    dy = by - ay;
  function hit(obj: Piece, sign: number) {
    const n = Math.max(Math.abs(dx) / (obj.w / 2 + 3), Math.abs(dy) / (obj.h / 2 + 3), 0.01);
    return [obj.x + obj.w / 2 + (dx * sign) / n, obj.y + obj.h / 2 + (dy * sign) / n];
  }
  const [x, y] = hit(a, 1),
    [x2, y2] = hit(b, -1);
  return { ...p, x, y, w: x2 - x, h: y2 - y };
}
export function styled(p: Piece) {
  return { opacity: p.opacity / 100, filter: p.fx ? fx[p.fx] : undefined, mixBlendMode: p.blend };
}
type Drag = {
  id: string;
  x: number;
  y: number;
  ox: number;
  oy: number;
  action: string;
  item?: Piece;
};
const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export function useCanvas(slug: string) {
  const initial = useMemo(() => initialWorkspace(slug), [slug]);
  const history = useHistory<Workspace>(initial);
  const { state: s, set } = history;
  const illustration = slug === "illustration-studio",
    vector = slug === "vector-design",
    white = slug === "whiteboard",
    drawing = slug === "drawing-boards";
  const [W, H, base] = sizes[slug];
  const [sheetId, activate] = useState(
    () => new URLSearchParams(location.search).get("board") || "",
  );
  const board =
    s.sheets.find((b) => b.id === sheetId && !b.trash) ||
    s.sheets.find((b) => !b.trash) ||
    s.sheets[0];
  const nodes = board.nodes;
  const boards = nodes.filter((n) => n.kind === "Artboard");
  const [boardId, switchBoard] = useState("");
  const artboard = boards.find((n) => n.id === boardId) || boards[0];
  const [selected, choose] = useState<string[]>(illustration && nodes[6] ? [nodes[6].id] : []);
  const chosen = nodes.find((n) => n.id === selected[0]);
  const [panel, show] = useState(
    innerWidth < 850 ? "" : vector ? "AI chat" : illustration ? "Properties" : "",
  );
  const [tree, setTree] = useState(innerWidth > 860);
  const [zoom, changeZoom] = useState(base);
  const [tool, pick] = useState("Selection");
  const [pinned, pin] = useState(false);
  const buffer = useRef<Piece[]>([]);
  const [outline, toggleOutline] = useState(false);
  const [snap, showGrid] = useState(false);
  const [rulers, rule] = useState(true);
  const [fill, setFill] = useState(illustration ? "#ee6a43" : vector ? "#ed743a" : "#a5d8ff");
  const [dialog, open] = useState("");
  const [value, input] = useState("");
  const [forId, focus] = useState("");
  const [zen, quiet] = useState(false);
  const [mark, draft] = useState<Piece>();
  const [group, folder] = useState("");
  const [colorIndex, cycle] = useState(0);
  const [pan, move] = useState({ x: 0, y: 0 });
  const drag = useRef<Drag | null>(null);
  const [startLink, link] = useState("");
  const [feedback, preview] = useState<Partial<Piece>>();
  const file = useRef<HTMLInputElement>(null);
  const openMode = useRef(false);
  const ref = useRef<SVGSVGElement>(null);
  const scale = zoom / base;
  const view = [
    W / 2 - W / (2 * scale) - pan.x,
    H / 2 - H / (2 * scale) - pan.y,
    W / scale,
    H / scale,
  ].join(" ");
  function event(changes: Partial<Workspace>, name: string) {
    set({ ...s, ...changes, events: [name, ...s.events].slice(0, 45) });
  }
  function update(next: Piece[], action: string) {
    const sheets = s.sheets.slice();
    sheets[sheets.indexOf(board)] = { ...board, nodes: next };
    event({ sheets }, action);
  }
  function patch(changes: Partial<Piece>, ids = selected, name = "Edit properties") {
    const next = nodes.slice();
    nodes.forEach((n, i) => {
      if (ids.includes(n.id)) next[i] = { ...n, ...changes };
    });
    update(next, name);
  }
  function select(ids: string[]) {
    choose(ids);
    preview(undefined);
    if ((white || drawing) && ids.length) show("Style");
    if (!ids.length && panel === "Style") show("");
  }
  function add(p: Piece) {
    update([...nodes, p], "Add " + p.kind);
    select([p.id]);
  }
  function remove(ids = selected) {
    const idsToDelete = new Set(ids.filter((id) => !nodes.find((n) => n.id === id)?.locked));
    update(
      nodes.filter((n) => !idsToDelete.has(n.id) && !n.links?.some((id) => idsToDelete.has(id))),
      "Delete object",
    );
    select([]);
  }
  function paste(items: Piece[], offset = 20) {
    const next = copies(items, offset);
    if (!next.length) return notify("Copy a selection first");
    update([...nodes, ...next], "Paste artwork");
    select(next.map((n) => n.id));
  }
  function duplicate() {
    paste(nodes.filter((n) => selected.includes(n.id)));
  }
  function zoomTo(n: number) {
    changeZoom(limit(Math.round(n), 5, 500));
  }
  function fit() {
    if (white) {
      zoomTo(34);
      move({ x: -45, y: 0 });
      return;
    }
    changeZoom(base);
    move({ x: 0, y: 0 });
  }
  function fitBoard(p: Piece) {
    switchBoard(p.id);
    zoomTo(base * Math.min((W - 84) / p.w, (H - 84) / p.h));
    move({ x: W / 2 - p.x - p.w / 2, y: H / 2 - p.y - p.h / 2 });
  }
  function switchSheet(id: string) {
    activate(id);
    select([]);
    fit();
    if (innerWidth < 860) setTree(false);
  }
  function edit(name: string, v = "", id = "") {
    input(v);
    focus(id);
    open(name);
  }
  function saveVersion() {
    const sheets = s.sheets.slice();
    const version = { date: new Date().toLocaleString(), nodes };
    sheets[sheets.indexOf(board)] = {
      ...board,
      versions: [version, ...board.versions].slice(0, 8),
    };
    event({ sheets }, "Saved snapshot");
    notify("Version added");
  }
  function confirm() {
    const text = value.trim();
    const sheets = s.sheets.slice();
    if (dialog === "Edit text") {
      patch({ text }, [forId], "Edit text");
    }
    if (dialog === "New board" || dialog === "Duplicate board") {
      const source = sheets.find((b) => b.id === forId);
      const next = sheet(text, source?.nodes || [], source?.group || group);
      event({ sheets: [...sheets, next] }, "Add board");
      switchSheet(next.id);
    }
    if (dialog === "Rename board") {
      const i = sheets.findIndex((b) => b.id === forId);
      if (i >= 0) {
        sheets[i] = { ...sheets[i], name: text };
        event({ sheets }, "Rename board");
      }
    }
    if (dialog === "Move board") {
      const i = sheets.findIndex((b) => b.id === forId);
      if (i >= 0) {
        sheets[i] = { ...sheets[i], group: value };
        event({ sheets }, "Move board");
      }
    }
    if (dialog === "New folder" || dialog === "Rename folder") {
      if (s.groups.includes(text)) return notify("A folder with this name already exists");
      const groups =
        dialog === "New folder"
          ? [...s.groups, text]
          : s.groups.map((g) => (g === forId ? text : g));
      if (forId)
        sheets.forEach((b, i) => {
          if (b.group === forId) sheets[i] = { ...b, group: text };
        });
      const parents: Record<string, string> = { ...s.parents };
      if (dialog === "New folder" && group) parents[text] = group;
      if (dialog === "Rename folder") {
        if (parents[forId]) parents[text] = parents[forId];
        delete parents[forId];
        for (const g of groups) if (parents[g] === forId) parents[g] = text;
        if (group === forId) folder(text);
      }
      event({ groups, sheets, parents }, "Update folders");
    }
    if (dialog === "Clear board") update([], "Clear board");
    if (dialog === "Reset example") {
      history.reset();
      select([]);
      fit();
    }
    open("");
  }
  function trash(id: string) {
    const sheets = s.sheets.slice(),
      i = sheets.findIndex((b) => b.id === id);
    if (i < 0) return;
    if (!sheets[i].trash && sheets.filter((b) => !b.trash).length === 1)
      return notify("Keep at least one board");
    sheets[i] = { ...sheets[i], trash: !sheets[i].trash };
    event({ sheets }, sheets[i].trash ? "Trash board" : "Restore board");
    if (board.id === id) select([]);
  }
  function exportFile(format: string, scope = "", embed = false) {
    if (format === "excalidraw") {
      download(board.name + ".excalidraw", JSON.stringify(excalidraw(board)), "application/json");
      return;
    }
    if (format === "JSON") {
      download(
        board.name + (illustration ? ".illustration.json" : ".json"),
        JSON.stringify(board, null, 2),
        "application/json",
      );
      return;
    }
    const svg = ref.current?.cloneNode(true) as SVGSVGElement;
    if (!svg) return;
    svg.querySelectorAll("[data-overlay]").forEach((el) => el.remove());
    const picked = nodes.filter(
      (n) => !n.hidden && (scope !== "selection" || selected.includes(n.id)),
    );
    const target = boards.find((n) => n.id === scope) || artboard;
    const area =
      scope === "all" || scope === "selection" || white || drawing || !target
        ? picked.length
          ? bounds(picked.map((n) => linked(n, nodes)))
          : [0, 0, W, H]
        : [target.x, target.y, target.w, target.h];
    if (scope === "selection")
      svg.querySelectorAll("[data-piece]").forEach((el) => {
        if (!selected.includes(el.getAttribute("data-piece")!)) el.remove();
      });
    if (embed) {
      const data = document.createElementNS("http://www.w3.org/2000/svg", "metadata");
      data.textContent = JSON.stringify(board);
      svg.append(data);
    }
    if (white || drawing) {
      area[0] -= 16;
      area[1] -= 16;
      area[2] += 32;
      area[3] += 32;
    }
    if (format === "PNG" && (area[2] * area[3] > 16e6 || Math.max(area[2], area[3]) > 8192))
      return notify("Choose a smaller export area");
    svg.setAttribute("viewBox", area.join(" "));
    svg.setAttribute("width", String(area[2]));
    svg.setAttribute("height", String(area[3]));
    svg.style.background = vector || illustration ? "transparent" : board.background || "#fff";
    const serialized = new XMLSerializer().serializeToString(svg);
    if (format === "SVG") {
      download(board.name + ".svg", serialized, "image/svg+xml");
      return;
    }
    const src = URL.createObjectURL(new Blob([serialized], { type: "image/svg+xml" }));
    const image = new Image();
    image.addEventListener("load", () => {
      const canvas = document.createElement("canvas");
      canvas.width = area[2] * 2;
      canvas.height = area[3] * 2;
      const context = canvas.getContext("2d");
      if (context) {
        context.fillStyle = "white";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
      }
      URL.revokeObjectURL(src);
      canvas.toBlob((b) => {
        if (b) download(board.name + ".png", b);
      });
    });
    image.addEventListener("error", () => {
      notify("Could not render this image");
      URL.revokeObjectURL(src);
    });
    image.src = src;
  }
  async function importFile(f: File) {
    if (
      /\.(json|excalidraw)$/i.test(f.name) ||
      (vector && openMode.current && f.type === "image/svg+xml")
    ) {
      try {
        if (f.size > 15000000) throw Error("Too large");
        const imported = await readBoard(f);
        if (drawing) {
          event({ sheets: [...s.sheets, imported] }, "Open board");
          switchSheet(imported.id);
        } else {
          event({ sheets: [imported] }, "Open document");
          switchSheet(imported.id);
        }
      } catch {
        notify("Cannot read this drawing file");
      }
      return;
    }
    if (
      !["image/jpeg", "image/png", "image/webp", "image/svg+xml"].includes(f.type) ||
      f.size > 1600000
    )
      return notify("Use a JPEG, PNG, SVG or WebP smaller than 1.6 MB");
    const reader = new FileReader();
    reader.addEventListener("load", () =>
      add(
        piece("Image", W / 2 - 110 - pan.x, H / 2 - 80 - pan.y, 220, 160, "none", f.name, 10, {
          src: String(reader.result),
        }),
      ),
    );
    reader.readAsDataURL(f);
  }
  function toolChange(name: string) {
    if (name === "Image") {
      openMode.current = false;
      file.current?.click();
      return;
    }
    pick(name);
    link("");
  }
  function command(cmd: string) {
    open("");
    const items = nodes.filter((n) => selected.includes(n.id)),
      ids = nodes.filter((n) => !n.hidden && !n.locked);
    if (
      cmd === "Open" ||
      cmd === "Place SVG" ||
      cmd === "Open board JSON" ||
      cmd === "Open a file"
    ) {
      openMode.current = cmd === "Open";
      file.current?.click();
    } else if (cmd === "New") {
      event({ sheets: [sheet("Untitled", artboard ? [artboard] : [])] }, "New");
      select([]);
      fit();
    } else if (cmd === "Save board JSON" || cmd === "Document (.illustration.json)")
      exportFile("JSON");
    else if (cmd === "Copy board link") {
      const url = new URL(location.href);
      url.searchParams.set("board", board.id);
      void navigator.clipboard.writeText(url.href).then(
        () => notify("Board link copied"),
        () => notify("Clipboard unavailable"),
      );
    } else if (cmd === ".excalidraw file") exportFile("excalidraw");
    else if (cmd === "PNG image" || cmd.includes("as PNG")) exportFile("PNG");
    else if (cmd === "SVG image" || cmd.includes("as SVG") || cmd === "Export SVG")
      exportFile(
        "SVG",
        cmd.startsWith("All") ? "all" : cmd.startsWith("Selection") ? "selection" : "",
      );
    else if (cmd === "Copy" || cmd === "Cut") {
      buffer.current = items;
      if (cmd === "Cut") remove();
      else notify(items.length + " copied");
    } else if (cmd.startsWith("Paste")) paste(buffer.current, cmd === "Paste" ? 20 : 0);
    else if (cmd === "Group" || cmd === "Ungroup")
      patch({ groupId: cmd === "Group" ? crypto.randomUUID() : undefined });
    else if (cmd === "Lock Selection" || cmd === "Hide Selection") {
      patch(cmd === "Lock Selection" ? { locked: true } : { hidden: true });
      select([]);
    } else if (cmd === "Show All" || cmd === "Unlock All")
      patch(
        cmd === "Show All" ? { hidden: false } : { locked: false },
        nodes.filter((n) => n.kind !== "Artboard").map((n) => n.id),
      );
    else if (cmd === "Inverse")
      select(ids.filter((n) => !selected.includes(n.id)).map((n) => n.id));
    else if (cmd === "Same fill color" || cmd === "Same stroke color")
      select(
        ids
          .filter((n) =>
            cmd === "Same fill color" ? n.fill === chosen?.fill : n.stroke === chosen?.stroke,
          )
          .map((n) => n.id),
      );
    else if (cmd === "All on active artboard" && artboard)
      select(
        ids
          .filter(
            (n) =>
              n.x >= artboard.x &&
              n.y >= artboard.y &&
              n.x < artboard.x + artboard.w &&
              n.y < artboard.y + artboard.h,
          )
          .map((n) => n.id),
      );
    else if (cmd === "Outline") toggleOutline(!outline);
    else if (cmd === "Actual size") zoomTo(100);
    else if (cmd === "Fit all" || cmd === "Zoom to selection") {
      const subset = cmd === "Fit all" ? nodes : items;
      if (!subset.length) return;
      const [x, y, w, h] = bounds(subset);
      const box = piece("Rectangle", x, y, w, h, "none");
      fitBoard({ ...box, id: artboard?.id || "" });
    } else if (cmd === "Fit artboard in window" || cmd.endsWith(" Artboard")) {
      if (artboard)
        fitBoard(
          boards[
            (boards.indexOf(artboard) +
              boards.length +
              (cmd === "Next Artboard" ? 1 : cmd === "Previous Artboard" ? -1 : 0)) %
              boards.length
          ],
        );
    } else if (cmd === "Swap Fill and Stroke" && chosen)
      patch({ stroke: chosen.fill, fill: chosen.stroke, gradient: undefined });
    else if (cmd === "Default Fill and Stroke")
      patch({ fill: "#ffffff", stroke: "#000000", gradient: undefined });
    else if (cmd === "None") patch({ fill: "none", gradient: undefined });
    else if (cmd === "Expand Shape" && chosen)
      patch({ kind: "Path", closed: true, points: contour(chosen) });
    else if (cmd === "Reverse Path Direction" && chosen?.points)
      patch({ points: chosen.points.toReversed() });
    else if (cmd === "Offset Path" && chosen)
      patch({ x: chosen.x - 5, y: chosen.y - 5, w: chosen.w + 10, h: chosen.h + 10 });
    else if (cmd === "Pathfinder" || cmd === "Shape Builder") show("Pathfinder");
    else if (operations.includes(cmd)) {
      if (items.length < 2) return notify("Shift-select two or more shapes");
      const joined = combine(items, cmd);
      update([...nodes.filter((n) => !items.includes(n)), joined], cmd);
      select([joined.id]);
    } else if (cmd === "Save") history.save();
    else if (cmd === "Undo") history.undo?.();
    else if (cmd === "Redo") history.redo?.();
    else if (cmd === "Duplicate") duplicate();
    else if (cmd === "Delete") remove();
    else if (cmd === "Select all")
      select(nodes.filter((n) => !n.hidden && !n.locked).map((n) => n.id));
    else if (cmd === "Deselect") select([]);
    else if (cmd === "Bring to front" || cmd === "Send to back") {
      const inside = nodes.filter((n) => selected.includes(n.id)),
        outside = nodes.filter((n) => !selected.includes(n.id));
      update(
        cmd === "Bring to front"
          ? [...outside, ...inside]
          : [...outside, ...inside].toSorted(
              (a, b) =>
                Number(a.kind !== "Artboard") - Number(b.kind !== "Artboard") ||
                Number(selected.includes(b.id)) - Number(selected.includes(a.id)),
            ),
        cmd,
      );
    } else if (cmd === "Rotate 90°") patch({ rotation: (chosen?.rotation || 0) + 90 });
    else if (cmd === "Flip horizontal") patch({ flipX: !chosen?.flipX });
    else if (cmd === "Flip vertical") patch({ flipY: !chosen?.flipY });
    else if (cmd === "Zoom in") zoomTo(zoom * 1.2);
    else if (cmd === "Zoom out") zoomTo(zoom / 1.2);
    else if (cmd === "Fit") fit();
    else if (cmd === "Grid") showGrid(!snap);
    else if (cmd === "Rulers") rule(!rulers);
    else if (cmd === "Edit text" && chosen) edit(cmd, chosen.text, chosen.id);
    else if (cmd === "Save version") saveVersion();
    else if (cmd === "Zen mode") quiet(!zen);
    else if (cmd === "New board") edit(cmd, "Untitled board");
    else if (cmd === "Join paths") {
      const paths = nodes.filter((n) => selected.includes(n.id) && n.points);
      if (paths.length < 2) return notify("Select two pen lines with Shift");
      const joined = piece("Path", 0, 0, 0, 0, paths[0].fill, "", 12, {
        points: paths.flatMap((n) => n.points!.map(([x, y]) => [n.x + x, n.y + y])),
      });
      update([...nodes.filter((n) => !paths.includes(n)), joined], cmd);
      select([joined.id]);
    } else if (cmd === "Simplify path" && chosen?.points)
      patch({
        points: chosen.points.filter((_, i) => i % 2 === 0 || i === chosen.points!.length - 1),
      });
    else if (
      [
        "Properties",
        "Inspector",
        "Layers",
        "History",
        "Artboards",
        "Libraries",
        "AI chat",
      ].includes(cmd)
    )
      show(cmd);
    else if (cmd in fx) patch({ fx: chosen?.fx === cmd ? "" : cmd });
    else if (cmd === "Image" || cmd in toolKinds) toolChange(cmd);
    else if (
      [
        "Edit text",
        "Simplify path",
        "Offset Path",
        "Expand Shape",
        "Reverse Path Direction",
        "Swap Fill and Stroke",
      ].includes(cmd)
    )
      notify("Choose a compatible object first");
    else if (
      [
        "Export",
        "Search commands",
        "Clear board",
        "Keyboard shortcuts",
        "Renderer diagnostics",
        "Reset example",
        "Background",
      ].includes(cmd)
    )
      edit(cmd);
    else notify("Select a compatible object or artboard first");
  }
  function align(i: number) {
    if (!chosen || !artboard) return;
    const pos = [0, 0.5, 1][i % 3];
    patch(
      i > 2
        ? { y: artboard.y + (artboard.h - chosen.h) * pos }
        : { x: artboard.x + (artboard.w - chosen.w) * pos },
    );
  }
  function point(e: PE | WE) {
    const svg = ref.current!;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    const round = (n: number) => (snap ? Math.round(n / 10) * 10 : Math.round(n * 100) / 100);
    return { x: round(pt.x), y: round(pt.y) };
  }
  function down(e: PE<SVGSVGElement>) {
    const svg = ref.current!;
    const target = e.target as SVGElement;
    const id = target.closest("[data-piece]")?.getAttribute("data-piece") || "";
    const item = nodes.find((n) => n.id === id);
    const { x, y } = point(e);
    svg.focus();
    svg.setPointerCapture(e.pointerId);
    const begin = (action: string, p?: Piece) => {
      drag.current = { x, y, id, action, item: p, ox: e.clientX, oy: e.clientY };
    };
    if (tool === "Hand" || e.button === 1) {
      begin("pan");
      return;
    }
    if (tool === "Zoom") {
      zoomTo(zoom * (e.altKey ? 0.8 : 1.25));
      return;
    }
    if (target.dataset.point && chosen) {
      begin("point:" + target.dataset.point, chosen);
      return;
    }
    if (target.dataset.resize && chosen) {
      begin("resize:" + target.dataset.resize, chosen);
      return;
    }
    if (item && tool === "Reflect") {
      patch({ flipX: !item.flipX }, [id]);
      select([id]);
      return;
    }
    if (item && (tool === "Add Anchor Point" || tool === "Delete Anchor Point")) {
      const pts = contour(item).slice(),
        anchor = [x - item.x, y - item.y];
      const distance = ([a, b]: number[]) => Math.hypot(a - anchor[0], b - anchor[1]);
      const i = pts.reduce(
        (best, pt, index) => (distance(pt) < distance(pts[best]) ? index : best),
        0,
      );
      if (tool === "Add Anchor Point") pts.splice(i + 1, 0, anchor);
      else if (pts.length > 2) pts.splice(i, 1);
      patch({ kind: "Path", points: pts, closed: item.kind !== "Path" || item.closed }, [id]);
      select([id]);
      return;
    }
    if (tool === "Eraser") {
      if (item) remove([id]);
      return;
    }
    if (tool === "Eyedropper" && item) {
      setFill(item.fill);
      patch({ fill: item.fill, gradient: item.gradient });
      return;
    }
    if (tool === "Connect" && item) {
      if (startLink && startLink !== id) {
        add(piece("Arrow", x, y, 0, 0, "#4c6aaf", "", 10, { links: [startLink, id], weight: 1.3 }));
        link("");
      } else {
        link(id);
        select([id]);
        notify("Select the other endpoint");
      }
      return;
    }
    if (tool === "Vote" && item) {
      patch({ votes: Math.max(0, (item.votes || 0) + (e.shiftKey ? -1 : 1)) }, [id], "Cast vote");
      return;
    }
    const kind = toolKinds[tool];
    if (kind) {
      const path = kind === "Path";
      const size =
        kind === "Note"
          ? [85, 85]
          : kind === "Card"
            ? [138, 72]
            : kind === "Text"
              ? [115, 26]
              : kind === "Artboard"
                ? [220, 280]
                : kind === "Line" || kind === "Arrow"
                  ? [98, 0]
                  : [93, 65];
      const ink = path || kind === "Text" || kind === "Line" || kind === "Arrow";
      const paint = ink
        ? drawing || white
          ? "#23252c"
          : fill
        : kind === "Note"
          ? whiteColors[colorIndex % whiteColors.length]
          : kind === "Artboard" || kind === "Card"
            ? "#fff"
            : fill;
      const text =
        kind === "Note"
          ? "New note"
          : kind === "Card"
            ? "New card"
            : kind === "Text"
              ? "Your text"
              : kind === "Artboard"
                ? "Artboard " + (boards.length + 1)
                : "";
      const next = piece(kind, x, y, size[0], size[1], paint, text, kind === "Text" ? 20 : 10, {
        points: path ? [[0, 0]] : undefined,
        weight: path ? (tool === "Pencil" || tool === "Pen" ? 2 : 5) : 1,
        stroke: drawing && !ink ? "#28282b" : "none",
      });
      if (kind === "Note") cycle(colorIndex + 1);
      begin("add", next);
      draft(next);
      return;
    }
    if (!item || item.locked) {
      select([]);
      if (item?.kind === "Artboard") switchBoard(id);
      return;
    }
    if (e.shiftKey) {
      select(selected.includes(id) ? selected.filter((v) => v !== id) : [id, ...selected]);
      return;
    }
    if (!selected.includes(id))
      select(
        item.groupId ? nodes.filter((n) => n.groupId === item.groupId).map((n) => n.id) : [id],
      );
    if (tool === "Gradient") {
      begin("gradient", item);
      draft({ ...item, gradient: [item.fill, "#ffb163"] });
    } else begin(tool === "Rotate" ? "rotate" : tool === "Scale" ? "resize" : "move", item);
  }
  function motion(e: PE<SVGSVGElement>) {
    const d = drag.current;
    if (!d) return;
    if (d.action === "pan") {
      const size = ref.current!.getScreenCTM()!.a;
      const dx = (e.clientX - d.ox) / size,
        dy = (e.clientY - d.oy) / size;
      d.ox = e.clientX;
      d.oy = e.clientY;
      move((p) => ({ x: p.x + dx, y: p.y + dy }));
      return;
    }
    const p = d.item;
    if (!p) return;
    const { x, y } = point(e),
      dx = x - d.x,
      dy = y - d.y;
    if (d.action.startsWith("point:") && p.points) {
      const points = p.points.slice();
      points[Number(d.action.split(":")[1])] = [x - p.x, y - p.y];
      draft({ ...p, points, paths: p.paths?.with(0, points) });
      return;
    }
    if (d.action === "add") {
      if (p.points) draft((prev) => ({ ...p, points: [...(prev?.points || []), [dx, dy]] }));
      else if (p.kind === "Arrow" || p.kind === "Line") draft({ ...p, w: dx, h: dy });
      else if (Math.abs(dx) + Math.abs(dy) > 5)
        draft({
          ...p,
          x: Math.min(d.x, x),
          y: Math.min(d.y, y),
          w: Math.max(5, Math.abs(dx)),
          h: Math.max(5, Math.abs(dy)),
        });
    } else if (d.action === "move") draft({ ...p, x: p.x + dx, y: p.y + dy });
    else if (d.action.startsWith("resize")) {
      const [a, b] = (d.action.split(":")[1] || "1,1").split(",").map(Number);
      const w = Math.max(3, p.w + dx * (a * 2 - 1)),
        h = Math.max(3, p.h + dy * (b * 2 - 1));
      const resize = (pts: number[][]) =>
        pts.map(([u, v]) => [(u * w) / (p.w || 1), (v * h) / (p.h || 1)]);
      draft({
        ...p,
        x: p.x + (a === 0 ? p.w - w : 0),
        y: p.y + (b === 0 ? p.h - h : 0),
        w,
        h,
        points: p.points && resize(p.points),
        paths: p.paths?.map(resize),
      });
    } else if (d.action === "rotate") draft({ ...p, rotation: Math.round(p.rotation + dx) });
    else
      draft({ ...p, gradient: [p.fill, "#ffb163"], angle: (Math.atan2(dy, dx) * 180) / Math.PI });
  }
  function up() {
    if (drag.current && mark) {
      if (drag.current.action === "add") {
        if (mark.points?.length) {
          const minX = Math.min(...mark.points.map((v) => v[0])),
            minY = Math.min(...mark.points.map((v) => v[1]));
          add({
            ...mark,
            x: mark.x + minX,
            y: mark.y + minY,
            w: Math.max(1, ...mark.points.map((v) => v[0] - minX)),
            h: Math.max(1, ...mark.points.map((v) => v[1] - minY)),
            points: mark.points.map(([a, b]) => [a - minX, b - minY]),
          });
        } else add(mark);
        if (!pinned) pick("Selection");
        if (mark.text && mark.kind !== "Artboard") edit("Edit text", mark.text, mark.id);
      } else if (drag.current.action === "move" && selected.length > 1) {
        const item = drag.current.item!;
        const next = nodes.slice();
        nodes.forEach((n, i) => {
          if (selected.includes(n.id))
            next[i] = { ...n, x: n.x + mark.x - item.x, y: n.y + mark.y - item.y };
        });
        update(next, "Move selection");
      } else patch(mark, [mark.id], "Transform " + mark.kind);
    }
    draft(undefined);
    drag.current = null;
  }
  function dbl(e: React.MouseEvent<SVGSVGElement>) {
    const id = (e.target as SVGElement).closest("[data-piece]")?.getAttribute("data-piece");
    const p = nodes.find((n) => n.id === id);
    if (p && !p.locked) edit("Edit text", p.text, p.id);
  }
  function key(e: React.KeyboardEvent) {
    if ((e.target as Element).closest("input,textarea,select,button")) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      const shortcuts: Record<string, string> = {
        c: "Copy",
        x: "Cut",
        v: "Paste",
        g: e.shiftKey ? "Ungroup" : "Group",
        o: "Open",
        s: white ? "Save board JSON" : "Save",
        2: e.altKey ? "Unlock All" : "Lock Selection",
        3: e.altKey ? "Show All" : "Hide Selection",
      };
      if (shortcuts[k]) {
        e.preventDefault();
        command(shortcuts[k]);
        return;
      }
      if (k === "d" || k === "a" || k === "1") {
        e.preventDefault();
        if (k === "1") zoomTo(100);
        else command(k === "d" ? "Duplicate" : "Select all");
      }
      return;
    }
    if (drawing && /^\d$/.test(k)) toolChange(drawingKeys[(Number(k) + 9) % 10]);
    if (k === "delete" || k === "backspace") remove();
    if (k === "escape") {
      select([]);
      pick("Selection");
      quiet(false);
    }
    if (k === "v") pick("Selection");
    if (k === "h") pick("Hand");
    if (k === "t") pick("Text");
    if (k === "enter" && chosen) edit("Edit text", chosen.text, chosen.id);
    if (k === "x" && e.shiftKey && chosen)
      patch({ fill: chosen.stroke, stroke: chosen.fill, gradient: undefined });
    if (k === "d") patch({ fill: "#ffffff", stroke: "#000000", gradient: undefined });
    if (k === "/") patch({ fill: "none", gradient: undefined });
    if (chosen && k.startsWith("arrow")) {
      const step = e.shiftKey ? 10 : 1;
      const dx = k === "arrowleft" ? -step : k === "arrowright" ? step : 0,
        dy = k === "arrowup" ? -step : k === "arrowdown" ? step : 0;
      e.preventDefault();
      update(
        nodes.map((n) =>
          selected.includes(n.id) && !n.locked
            ? Object.assign({}, n, { x: n.x + dx, y: n.y + dy })
            : n,
        ),
        "Nudge selection",
      );
    }
  }
  useEffect(() => {
    function cmd(e: KeyboardEvent) {
      if (e.altKey && e.key.toLowerCase() === "q") {
        e.preventDefault();
        input("");
        open("Search commands");
      }
    }
    window.addEventListener("keydown", cmd);
    return () => window.removeEventListener("keydown", cmd);
  }, []);
  const actual = nodes.slice();
  if (mark) {
    const i = actual.findIndex((n) => n.id === mark.id);
    actual[i < 0 ? actual.length : i] = mark;
  }
  if (feedback && chosen) actual[nodes.indexOf(chosen)] = { ...chosen, ...feedback };
  return {
    slug,
    outline,
    s,
    board,
    nodes,
    artboard,
    boards,
    illustration,
    vector,
    white,
    drawing,
    history,
    selected,
    select,
    chosen,
    tree,
    setTree,
    zoom,
    zoomTo,
    fit,
    fitBoard,
    panel,
    show,
    tool,
    toolChange,
    pinned,
    pin,
    snap,
    showGrid,
    rulers,
    rule,
    fill,
    setFill,
    dialog,
    open,
    edit,
    confirm,
    value,
    input,
    forId,
    zen,
    quiet,
    group,
    folder,
    feedback,
    preview,
    file,
    ref,
    view,
    command,
    patch,
    duplicate,
    remove,
    align,
    add,
    down,
    motion,
    up,
    dbl,
    key,
    actual,
    exportFile,
    importFile,
    trash,
    saveVersion,
    switchSheet,
    event,
    update,
  };
}
export type CanvasModel = ReturnType<typeof useCanvas>;
