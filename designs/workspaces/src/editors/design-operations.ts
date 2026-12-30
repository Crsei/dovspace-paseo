import {
  board,
  clone,
  group,
  flatten,
  type Layer,
  type Board,
  type initialDesign,
} from "./design-data";

export const alignments = [
  "Align left",
  "Align horizontal centers",
  "Align right",
  "Align top",
  "Align vertical centers",
  "Align bottom",
  "Distribute horizontally",
  "Distribute vertically",
];
export const arrange = [
  "Bring to front",
  "Bring forward",
  "Send backward",
  "Send to back",
  ...alignments,
  "Flip horizontal",
  "Flip vertical",
];
export const viewCommands = [
  "Zoom in",
  "Zoom out",
  "Zoom to 100%",
  "Zoom to fit",
  "Zoom to selection",
  "Pixel grid",
  "Snap to geometry",
  "Outlines",
  "Comments",
];
export const mainMenu: Record<string, string[]> = {
  File: [
    "Add page",
    "New design file",
    "Open the sample file",
    "Open…",
    "Place image or SVG…",
    "Save as .dstudio",
    "Export…",
  ],
  Edit: [
    "Undo",
    "Redo",
    "Copy",
    "Cut",
    "Paste",
    "Duplicate",
    "Delete",
    "Select all",
    "Deselect all",
    "Copy properties",
    "Paste properties",
    "Rename layer",
    "Select matching layers",
    "Local variables",
  ],
  View: [...viewCommands, "Show/Hide UI", "Next page", "Previous page"],
  Object: [
    "Frame selection",
    "Group selection",
    "Ungroup",
    "Add auto layout",
    "Remove auto layout",
    "Union selection",
    "Subtract selection",
    "Intersect selection",
    "Exclude selection",
    "Flatten",
    "Edit path",
    "Show/Hide selection",
    "Lock/Unlock selection",
  ],
  Arrange: arrange,
  Components: [
    "Create component",
    "Combine as variants",
    "Add variant",
    "Detach instance",
    "Go to main component",
    "Reset instance",
  ],
  Prototype: ["Present"],
  Help: ["Keyboard shortcuts", "Quick actions"],
};
export const uiMenu = [
  "New document",
  "Undo",
  "Redo",
  "Place image…",
  "Editor settings",
  "Open document…",
  "Save portable document",
  "Design tokens",
  "Keyboard shortcuts",
];
export const interfaceActions = [
  ...uiMenu,
  "Fit all to view",
  "Fit selection",
  "Zoom to 100%",
  "Duplicate selection",
  "Group selection",
  "Ungroup selection",
  "Frame selection",
  "Create component",
  ...arrange,
  "Export PNG",
  "Export SVG",
  "Present frames",
  "Toggle canvas grid",
  "Toggle rulers",
  "Toggle smart snapping",
  "Inspect CSS",
  "Add a page",
  "Rendering settings",
  "Create 5,000-shape stress test",
  "Restore starter document",
];
export const edMenus: Record<string, string[]> = {
  File: [
    "New publication…",
    "Open publication…",
    "Rename publication…",
    "Save publication",
    "Place images…",
    "Export…",
    "Print / Save as PDF…",
  ],
  Edit: [
    "Undo",
    "Redo",
    "Cut",
    "Copy",
    "Paste",
    "Duplicate",
    "Delete",
    "Select all on spread",
    "Find & replace…",
  ],
  Layout: [
    "Add page",
    "Duplicate page",
    "Delete page",
    "Go to page…",
    "Document setup…",
    "Facing pages",
    "Parent rule",
  ],
  Type: ["Edit story…", "Thread selected frames", "Unlink text thread", "Bold", "Italic"],
  Object: [
    "Group",
    "Ungroup",
    "Bring to front",
    "Send to back",
    "Lock selection",
    "Unlock all",
    "Fill frame",
    "Fit content",
    ...alignments.slice(0, 6),
  ],
  View: [
    "Fit spread",
    "Actual size",
    "Margin guides",
    "Baseline grid",
    "Frame edges",
    "Smart snapping",
    "Preview",
    "Pages panel",
    "Properties panel",
  ],
  Help: ["Preflight…", "Keyboard shortcuts…", "Renderer diagnostics…", "About…"],
};
export const aliases: Record<string, string> = {
  "Add page": "New page",
  "Add a page": "New page",
  "Frame selection": "Frame group",
  "Group selection": "Group",
  "Ungroup selection": "Ungroup",
  "Duplicate selection": "Duplicate",
  "Zoom to fit": "Fit",
  "Fit all to view": "Fit",
  "Zoom to selection": "Fit selection",
  "Fit spread": "Fit",
  "Actual size": "Zoom to 100%",
  "Toggle canvas grid": "Pixel grid",
  "Toggle smart snapping": "Snap",
  "Snap to geometry": "Snap",
  "Smart snapping": "Snap",
  "Margin guides": "Guides",
  "Place image": "Image",
  "Place images": "Image",
  "Place an image": "Image",
  "Place image or SVG": "Image",
  "Local variables": "Variables",
  "Design tokens": "Variables",
  "Present frames": "Present",
  "Rendering settings": "Editor settings",
  "Show/Hide selection": "Hide",
  "Lock/Unlock selection": "Lock",
  "Lock selection": "Lock",
  "New design file": "New document",
  "New publication": "New document",
  "Open document": "Open",
  "Open publication": "Open",
  "Open the sample file": "Reset",
  "Restore starter document": "Reset",
  "Rename publication": "Rename",
  "Select all on spread": "Select all",
  "Document setup": "Resize",
  "Edit story": "Edit text",
  "Renderer diagnostics": "Rendering information",
  About: "Rendering information",
  "Export PNG": "PNG",
  "Export SVG": "SVG",
  "Save as .dstudio": "Project JSON",
  "Save portable document": "Project JSON",
  "Save publication": "Project JSON",
  Download: "Export",
  "Import editable design": "Open",
  "Print / Save as PDF": "PDF",
  "Create a new design": "New document",
  "Open designs": "Version history",
};
export function resolve(label: string) {
  const key = label.replace(/…$/, "");
  return aliases[key] || key;
}
export function siblings(layers: Layer[], id: string, apply: (list: Layer[]) => Layer[]): Layer[] {
  if (layers.some((l) => l.id === id)) return apply(layers);
  return layers.map((l) => (l.children ? { ...l, children: siblings(l.children, id, apply) } : l));
}
export function family(items: Layer[], id: string): Layer[] | undefined {
  if (items.some((l) => l.id === id)) return items;
  for (const l of items) {
    if (l.children) {
      const found = family(l.children, id);
      if (found) return found;
    }
  }
}
export function bounds(layers: Layer[]) {
  const x = Math.min(...layers.map((l) => l.x)),
    y = Math.min(...layers.map((l) => l.y));
  return {
    x,
    y,
    w: Math.max(...layers.map((l) => l.x + l.w)) - x,
    h: Math.max(...layers.map((l) => l.y + l.h)) - y,
  };
}
export function resizeLayer(l: Layer, x: number, y: number): Layer {
  const next = { ...l, x: l.x * x, y: l.y * y, w: l.w * x, h: l.h * y };
  if (l.size) next.size = l.size * Math.min(x, y);
  if (l.children) next.children = l.children.map((child) => resizeLayer(child, x, y));
  if (l.path) next.path = l.path.map(([a, b]) => [x * a, y * b]);
  return next;
}
export function groupLayers(items: Layer[], target: Layer[], cmd: string) {
  const b = bounds(target);
  const children = target.map((l) => ({ ...l, x: l.x - b.x, y: l.y - b.y }));
  const kind =
    cmd === "Frame group"
      ? "Frame"
      : cmd === "Create component"
        ? "Component"
        : cmd === "Combine as variants"
          ? "Variants"
          : "Group";
  const collection = group(
    kind,
    b.x,
    b.y,
    b.w,
    b.h,
    children,
    cmd === "Frame group" ? "#fff" : "transparent",
  );
  if (cmd.endsWith(" selection")) collection.composite = cmd.split(" ")[0];
  if (cmd === "Create component" || cmd === "Combine as variants") collection.component = true;
  const next = items.filter((l) => !target.includes(l));
  next.splice(items.indexOf(target[0]), 0, collection);
  return { next, collection };
}
export function ungroup(item: Layer) {
  return item.children?.map((l) => ({ ...l, x: l.x + item.x, y: l.y + item.y })) || [item];
}
export function arrangeLayers(items: Layer[], chosen: Layer[], cmd: string, page: Board | Layer) {
  const list = items.slice();
  const active = items.filter((l) => chosen.includes(l));
  const fixed = items.filter((l) => !chosen.includes(l));
  if (cmd === "Bring to front") return [...fixed, ...active];
  if (cmd === "Send to back") return [...active, ...fixed];
  if (cmd === "Bring forward" || cmd === "Send backward") {
    const step = cmd === "Bring forward" ? 1 : -1;
    for (const l of step > 0 ? active.toReversed() : active) {
      const i = list.indexOf(l);
      if (list[i + step] && !active.includes(list[i + step])) {
        list.splice(i, 1);
        list.splice(i + step, 0, l);
      }
    }
    return list;
  }
  const b = chosen.length === 1 ? { x: 0, y: 0, w: page.w, h: page.h } : bounds(chosen);
  const dim = cmd.endsWith("vertically") ? "y" : "x";
  const length = dim === "x" ? "w" : "h";
  const sorted = chosen.toSorted((a, c) => a[dim] - c[dim]);
  const gap =
    (b[length] - chosen.reduce((sum, l) => sum + l[length], 0)) / Math.max(1, chosen.length - 1);
  let cursor = b[dim];
  for (const l of sorted) {
    const next = { ...l };
    switch (cmd) {
      case "Align left":
        next.x = b.x;
        break;
      case "Align right":
        next.x = b.x + b.w - l.w;
        break;
      case "Align horizontal centers":
        next.x = b.x + (b.w - l.w) / 2;
        break;
      case "Align top":
        next.y = b.y;
        break;
      case "Align bottom":
        next.y = b.y + b.h - l.h;
        break;
      case "Align vertical centers":
        next.y = b.y + (b.h - l.h) / 2;
        break;
      case "Flip horizontal":
        next.flipX = !l.flipX;
        break;
      case "Flip vertical":
        next.flipY = !l.flipY;
        break;
      default:
        next[dim] = cursor;
        cursor += l[length] + gap;
    }
    list[list.indexOf(l)] = next;
  }
  return list;
}
export function shapePath(l: Layer) {
  const { w, h } = l;
  if (l.kind === "Arrow") return "M0 0H" + (w - 12) + "V-7L" + w + " 0L" + (w - 12) + " 7V2H0Z";
  const n = l.kind === "Star" ? 10 : 6;
  return (
    Array.from({ length: n }, (_, i) => {
      const a = (i * Math.PI * 2) / n - Math.PI / 2;
      const r = l.kind === "Star" && i % 2 ? 0.23 : 0.5;
      return (i ? "L" : "M") + w * (0.5 + Math.cos(a) * r) + " " + h * (0.5 + Math.sin(a) * r);
    }).join(" ") + "Z"
  );
}
export function preflight(pages: Board[]) {
  const issues: { page: Board; item: Layer; reason: string }[] = [];
  for (const page of pages)
    for (const item of page.layers) {
      let reason = "";
      if (
        item.x < -1 ||
        item.y < -1 ||
        item.x + item.w > page.w + 1 ||
        item.y + item.h > page.h + 1
      )
        reason = "Outside page";
      if (item.kind === "Image" && !item.url) reason = "Missing image";
      if (
        item.kind === "Text" &&
        item.text &&
        item.text.split("\n").length * (item.size || 12) * (item.leading || 1.16) > item.h + 12
      )
        reason = "Overset text";
      if (item.link && !pages.some((p) => p.id === item.link)) reason = "Missing link";
      if (reason) issues.push({ page, item, reason });
    }
  return issues;
}
export type DesignDoc = ReturnType<typeof initialDesign>;
const invalid = () => {
  throw Error("Choose a project saved by this local editor.");
};
export async function readDesign(file: File): Promise<DesignDoc> {
  if (file.size > 12000000) throw Error("Choose a design under 12 MB.");
  const doc: DesignDoc = JSON.parse(await file.text());

  if (
    !Array.isArray(doc.pages) ||
    !doc.pages.length ||
    !Array.isArray(doc.styles) ||
    !Array.isArray(doc.typography) ||
    typeof doc.title !== "string"
  )
    invalid();
  for (const p of doc.pages) {
    if (
      !Array.isArray(p.layers) ||
      ![p.w, p.h].every((n) => n > 0 && n <= 8192) ||
      typeof p.id !== "string" ||
      !/^[-\w]+$/.test(p.id)
    )
      invalid();
    for (const l of flatten(p.layers)) {
      if (
        ![l.x, l.y, l.w, l.h].every(Number.isFinite) ||
        !/^[-\w]+$/.test(l.id) ||
        typeof l.name !== "string" ||
        typeof l.color !== "string"
      )
        invalid();
      if (l.url && !/^data:image\/(png|webp|jpeg);base64,/.test(l.url)) invalid();
    }
  }
  return doc;
}
export function blankDoc(base: DesignDoc) {
  return {
    ...base,
    title: "Untitled",
    pages: [board("Page 1", base.pages[0].w, base.pages[0].h, "#ffffff")],
  };
}
export function pasted(items: Layer[]) {
  return items.map((l) => ({ ...clone(l), x: l.x + 16, y: l.y + 16, locked: false }));
}
