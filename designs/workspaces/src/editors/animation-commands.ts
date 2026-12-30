import { notify } from "../ui";
import { interpolate, type Track, type Project } from "./animation-model";
export const shortcuts: Record<string, string> = {
  "New composition": "Ctrl N",
  "Open project": "Ctrl O",
  "Save project": "Ctrl S",
  "Import media": "Ctrl I",
  "Export composition": "Ctrl M",
  "Save frame as PNG": "Ctrl Alt S",
  Undo: "Ctrl Z",
  Redo: "Ctrl Shift Z",
  "Duplicate layer": "Ctrl D",
  "Delete layer / keyframe": "Delete",
  "Rename layer": "Enter",
  "Command palette": "Ctrl K",
  "Composition settings": "Ctrl Shift K",
  "Preview / stop": "Space",
  "Set work area start": "B",
  "Set work area end": "N",
  "Add marker": "*",
  "Move up": "Ctrl ]",
  "Move down": "Ctrl [",
  "Add keyframe": "K",
  "Easy ease": "F9",
  "Graph editor": "Shift F3",
  "Fit composition": "Shift /",
  "Maximize viewer": "`",
  "Show animated properties": "U",
};
export const motionMenus: Record<string, string[]> = {
  File: [
    "New composition",
    "Open project",
    "Save project",
    "Import media",
    "Export composition",
    "Save frame as PNG",
    "Open demo project",
  ],
  Edit: [
    "Undo",
    "Redo",
    "Duplicate layer",
    "Delete layer / keyframe",
    "Rename layer",
    "Command palette",
  ],
  Composition: [
    "Composition settings",
    "Preview / stop",
    "Set work area start",
    "Set work area end",
    "Add marker",
  ],
  Layer: [
    "New text",
    "New rectangle",
    "New ellipse",
    "New solid",
    "New chromatic orbit",
    "New null object",
    "Move up",
    "Move down",
  ],
  Effect: ["Glow", "Soft Blur", "Exposure", "Hue / Saturation", "Reset all effects"],
  Animation: [
    "Add keyframe",
    "Easy ease",
    "Linear interpolation",
    "Hold interpolation",
    "Graph editor",
    "Fade in",
    "Slide up",
    "Pulse",
  ],
  View: [
    "Default workspace",
    "Animation workspace",
    "Effects workspace",
    "Review workspace",
    "Fit composition",
    "Title / action safe",
    "Composition grid",
    "Transparency grid",
    "Maximize viewer",
    "Show animated properties",
  ],
  Help: ["Keyboard shortcuts", "About Motion design"],
};
export const vectorMenus: Record<string, string[]> = {
  File: [
    "New animation",
    "Open / import",
    "Save project",
    "Rename",
    "Open sample project",
    "Export",
  ],
  Edit: ["Undo", "Redo", "Cut", "Copy", "Paste", "Duplicate", "Delete", "Select all"],
  View: [
    "Fit stage",
    "Actual size",
    "Zoom in",
    "Zoom out",
    "Toggle grid",
    "Toggle snapping",
    "Onion skin",
    "Motion paths",
  ],
  Insert: [
    "Keyframe",
    "Blank keyframe",
    "Remove keyframe",
    "New layer",
    "New symbol",
    "Import artwork",
  ],
  Modify: [
    "Group",
    "Ungroup",
    "Convert to symbol",
    "Edit symbol",
    "Bring to front",
    "Send to back",
    "Flip horizontal",
    "Flip vertical",
    "Reset transform",
  ],
  Animate: [
    "Play / pause",
    "First frame",
    "Last frame",
    "Motion tween",
    "Shape tween",
    "Remove tween",
    "Extend by 24 frames",
    "Auto keyframe",
    "Loop playback",
  ],
  Help: ["Keyboard shortcuts", "About"],
};
export const aliases: Record<string, string> = {
  "New animation": "New composition",
  "Open / import": "Open project",
  "Open sample project": "Open demo project",
  "Export composition": "Export",
  Delete: "Delete layer",
  Duplicate: "Duplicate layer",
  "Play / pause": "Play",
  "Preview / stop": "Play",
  "Add keyframe": "Keyframe",
  "New text": "Text",
  "New rectangle": "Rectangle",
  "New ellipse": "Ellipse",
  "Move up": "Move layer up",
  "Move down": "Move layer down",
  "Composition grid": "Toggle grid",
  "Fit composition": "Fit stage",
  "Motion tween": "Create tween",
  "Import artwork": "Import media",
  "Linear interpolation": "Linear",
  "Easy ease": "Smooth",
  "Hold interpolation": "Hold",
  "About Motion design": "About",
};

export function loadArtwork(
  insert: (url: string, width: number, height: number, name: string) => void,
) {
  const file = document.createElement("input");
  file.type = "file";
  file.accept = "image/jpeg,image/png,image/webp,image/svg+xml";
  file.addEventListener(
    "change",
    async () => {
      const f = file.files?.[0];
      if (!f) return;
      const url = URL.createObjectURL(f);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const canvas = document.createElement("canvas");
        const ratio = Math.min(1024 / img.naturalWidth, 768 / img.naturalHeight, 1);
        canvas.width = Math.max(1, img.naturalWidth * ratio);
        canvas.height = Math.max(1, img.naturalHeight * ratio);
        canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
        insert(canvas.toDataURL("image/webp", 0.92), canvas.width, canvas.height, f.name);
      } catch {
        notify("Choose a PNG, JPEG, WebP or SVG image that the browser can open.");
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    { once: true },
  );
  file.click();
}
export function curve(layer: Track, project: Project, key: "x" | "y" | "angle" | "opacity") {
  const samples = Array.from(
    { length: 201 },
    (_, i) => interpolate(layer, (project.frames * i) / 200)[key],
  );
  const low = Math.min(...samples),
    high = Math.max(...samples);
  return samples
    .map((n, i) => i * 3 + "," + (104 - (96 * (n - low)) / (high - low || 1)))
    .join(" ");
}
