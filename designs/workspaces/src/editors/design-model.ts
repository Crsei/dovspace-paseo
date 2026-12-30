import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useHistory, notify, download } from "../ui";
import {
  board,
  clone,
  flatten,
  initialDesign,
  inks,
  label,
  layer,
  socialBoard,
  updateLayers,
  type Board,
  type Layer,
  type Kind,
} from "./design-data";
import { exportArt, exportPublication } from "./design-art";
import {
  arrange,
  arrangeLayers,
  blankDoc,
  family,
  groupLayers,
  pasted,
  readDesign,
  resolve,
  resizeLayer,
  siblings,
  ungroup,
  type DesignDoc,
} from "./design-operations";
import { readLocal, writeLocal } from "../history";
import { useContext } from "react";
import { Shell } from "../shell";

type Drag = {
  id: string;
  boardId: string;
  sx: number;
  sy: number;
  original: Layer;
  matrix: DOMMatrix;
  edge?: string;
  side?: string;
  creating?: boolean;
  rotate?: number;
};
function fresh(name: string, x: number, y: number, ink: string) {
  const kind = (name === "Pencil" ? "Pen" : name) as Kind;
  if (kind === "Polygon" || kind === "Star" || kind === "Arrow")
    return layer(kind, name, x, y, 180, kind === "Arrow" ? 2 : 160, ink);
  if (name === "Image frame") return layer("Image", "Image frame", x, y, 220, 168, "#dfdfdf");
  if (kind === "Text") return label("Your text", x, y, 38, ink, false, { w: 270, h: 54 });
  if (kind === "Line") return layer(kind, name, x, y, 194, 0, ink, { size: 3 });
  if (kind === "Pen") return layer(kind, name, x, y, 1, 1, ink, { size: 6, path: [[0, 0]] });
  if (kind === "Comment") return layer(kind, "Y", x, y, 27, 27, "#762afe", { text: "" });
  if (kind === "Frame") return layer(kind, name, x, y, 300, 220, "#ffffff", { children: [] });
  if (name === "Badge")
    return layer("Frame", name, x, y, 138, 54, "#e1e7fe", {
      children: [label("NEW", 37, 13, 24, "#354ad2", true)],
      radius: 25,
    });
  if (name === "Button")
    return layer("Frame", name, x, y, 175, 55, "#1a1925", {
      children: [label("Continue", 38, 14, 21, "#fff", true)],
      radius: 11,
    });
  return layer(kind === "Ellipse" ? kind : "Rectangle", name, x, y, 200, 124, ink, {
    radius: name === "Card" ? 12 : 0,
  });
}
function pos(x: number, y: number, matrix: DOMMatrix) {
  return new DOMPoint(x, y).matrixTransform(matrix);
}
function adjusted(l: Layer, sx: number, sy: number, x: number, y: number) {
  if (l.kind === "Pen")
    return {
      ...l,
      x: sx,
      y: sy,
      w: Math.max(l.w, x - sx),
      h: Math.max(l.h, y - sy),
      path: [...(l.path || []), [x - sx, y - sy]],
    };
  if (l.kind === "Line")
    return {
      ...l,
      x: sx,
      y: sy,
      w: Math.hypot(x - sx, y - sy),
      h: 1,
      angle: (Math.atan2(y - sy, x - sx) * 180) / Math.PI,
    };
  return { ...l, x: Math.min(x, sx), y: Math.min(y, sy), w: Math.abs(x - sx), h: Math.abs(y - sy) };
}
export function useEditor(slug: string) {
  const studio = slug === "design-studio",
    social = slug === "social-design",
    editorial = slug === "editorial-layout",
    ui = slug === "interface-design";
  const initial = useMemo(() => initialDesign(slug), [slug]);
  const { state, set, save, dirty, undo, redo, reset } = useHistory(initial);
  const [current, go] = useState(editorial ? 1 : 0);
  const { pages, title } = state;
  const index = Math.min(current, pages.length - 1);
  const page = pages[index];
  const { changeTheme } = useContext(Shell);
  const [multiple, mark] = useState<string[]>([]);
  const [facing, both] = useState(true);
  const [grid, mesh] = useState(false);
  const [outline, outlineMode] = useState(false);
  const [comments, pins] = useState(true);
  const [rulers, measure] = useState(editorial);
  const [proof, proofing] = useState(false);
  const [strip, showStrip] = useState(true);
  const [parentRule, rule] = useState(false);
  const [targetPage, choosePage] = useState(0);
  const [id, activate] = useState(social ? page.layers.at(-1)?.id || "" : "");
  const [expanded, expand] = useState<string[]>([]);
  const [tab, switchTab] = useState(studio ? "Design" : social ? "Design" : "AI chat");
  const [leftTab, leftMode] = useState(studio ? "File" : "Layers");
  const [panel, sidebar] = useState(innerWidth >= 900);
  const [right, inspector] = useState(innerWidth >= 900);
  const [modal, open] = useState("");
  const [field, input] = useState("");
  const [tool, pick] = useState("Move");
  const [snap, snapping] = useState(true);
  const [guides, guide] = useState(true);
  const [query, find] = useState("");
  const [filter, category] = useState("All categories");
  const [color, tint] = useState(inks[1]);
  const [pan, move] = useState({ x: 0, y: 0 });
  const [zoom, scale] = useState(100);
  const [preview, display] = useState(false);
  const [suggestion, suggest] = useState("");
  const [draft, stage] = useState<Layer>();
  const file = useRef<HTMLInputElement>(null);
  const [copied, copy] = useState<Layer[]>([]);
  const [properties, styles] = useState<Partial<Layer>>();
  const documentInput = useRef<HTMLInputElement>(null);
  const versionKey = "ws:ds:versions:" + slug;
  const [versions, store] = useState(() =>
    readLocal<{ at: string; data: DesignDoc }[]>(versionKey, []),
  );
  const [brush, penSize] = useState(6);
  const drag = useRef<Drag | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const panRef = useRef<{ x: number; y: number } | null>(null);
  const space = useRef(false);
  const layers = flatten(page.layers);
  const selected = layers.find((l) => l.id === id);
  const selection = layers.filter((l) => l.id === id || multiple.includes(l.id));
  const available = selection.filter((l) => !l.locked);
  function select(value: string) {
    activate(value);
    mark([]);
  }
  function selectMany(list: Layer[]) {
    activate(list[0]?.id || "");
    mark(list.slice(1).map((l) => l.id));
  }
  function toggle(l: Layer) {
    const choices = family(page.layers, l.id) || [];
    const retained = selection.filter(
      (selectedLayer) => choices.includes(selectedLayer) && selectedLayer !== l,
    );
    selectMany(selection.includes(l) ? retained : [l, ...retained]);
  }
  const leftIndex = editorial && facing && index ? index - ((index + 1) % 2) : index;
  const spread =
    editorial && facing && leftIndex > 0 ? pages.slice(leftIndex, leftIndex + 2) : [page];
  const fit = studio ? 19 : editorial ? 59 : ui ? 46 : 65;
  function change(boardId: string, changes: Partial<Board>) {
    set((s) => ({
      ...s,
      pages: s.pages.map((p) => (p.id === boardId ? { ...p, ...changes } : p)),
    }));
  }
  function update(changes: Partial<Board>) {
    change(page.id, changes);
  }
  function patch(up: Partial<Layer>, target = selected) {
    if (!target || (target.locked && up.locked === undefined)) return;
    update({ layers: updateLayers(page.layers, target.id, (l) => [{ ...l, ...up }]) });
  }
  function focus(l: Layer) {
    select(l.id);
    if (l.kind === "Comment") {
      input(l.text || "");
      open("Comment");
    }
    if (ui && l.kind !== "Comment") switchTab("Inspector");
  }
  function navigate(n: number) {
    const i = Math.min(Math.max(0, n), pages.length - 1);
    go(i);
    select("");
    suggest("");
    expand([]);
    move({ x: 0, y: 0 });
  }
  function turn(by: number) {
    navigate(!facing ? index + by : leftIndex === 0 ? 1 : leftIndex + by * 2);
  }
  function addPage(duplicatePage = false) {
    const next = duplicatePage
      ? {
          ...page,
          id: crypto.randomUUID(),
          name: page.name + " copy",
          layers: page.layers.map(clone),
        }
      : board("Page " + (pages.length + 1), page.w, page.h, "#ffffff");
    const list = pages.slice();
    list.splice(index + 1, 0, next);
    set({ ...state, pages: list });
    go(index + 1);
    select("");
  }
  function removePage() {
    if (pages.length <= 1) return;
    set({ ...state, pages: pages.filter((p) => p !== page) });
    navigate(Math.min(index, pages.length - 2));
  }
  function reorder(by: number) {
    if (!pages[index + by]) return;
    const list = pages.slice();
    list.splice(index, 1);
    list.splice(index + by, 0, page);
    go(index + by);
    set({ ...state, pages: list });
  }
  function mutate(fn: (l: Layer) => Layer, locked = false) {
    let result = page.layers;
    for (const l of locked ? selection : available)
      result = updateLayers(result, l.id, (old) => [fn(old)]);
    if (selection.length) update({ layers: result });
  }
  function rearrange(name: string) {
    if (!selected || !available.length) return;
    const parent = layers.find((l) => l.children?.includes(selected));
    update({
      layers: siblings(page.layers, id, (list) =>
        arrangeLayers(list, available, name, parent || page),
      ),
    });
  }
  function combine(name: string) {
    if (!selected || !available.length) return;
    let next: Layer | undefined;
    const result = siblings(page.layers, id, (list) => {
      const resultGroup = groupLayers(
        list,
        list.filter((l) => available.includes(l)),
        name,
      );
      next = resultGroup.collection;
      return resultGroup.next;
    });
    update({ layers: result });
    if (next) focus(next);
  }
  function split() {
    if (!selected?.children || selected.locked) return;
    const children = ungroup(selected);
    update({ layers: updateLayers(page.layers, id, () => children) });
    selectMany(children);
  }
  function place(items: Layer[]) {
    if (!items.length) return;
    const next = pasted(items),
      layersToAdd = selected
        ? siblings(page.layers, id, (list) => [...list, ...next])
        : [...page.layers, ...next];
    update({ layers: layersToAdd });
    selectMany(next);
  }
  function pageAction(actionName: string, i: number) {
    choosePage(i);
    if (actionName === "Rename") {
      input(pages[i].name);
      open("Rename page");
      return;
    }
    const next = pages.slice();
    if (actionName === "Delete page") {
      if (next.length < 2) return;
      next.splice(i, 1);
      navigate(Math.min(index, next.length - 1));
    } else {
      next.splice(i + 1, 0, {
        ...pages[i],
        id: crypto.randomUUID(),
        name: pages[i].name + " copy",
        layers: pages[i].layers.map(clone),
      });
      go(i + 1);
      select("");
    }
    set({ ...state, pages: next });
  }
  function load(doc: DesignDoc) {
    set(doc);
    navigate(0);
    scale(100);
    open("");
  }
  async function openFile(f?: File) {
    if (!f) return;
    try {
      load(await readDesign(f));
    } catch {
      notify("Choose a project saved by this editor.");
    }
  }
  function saveVersion() {
    const list = [{ at: new Date().toISOString(), data: state }, ...versions].slice(0, 8);
    if (writeLocal(versionKey, list)) {
      store(list);
      save();
    }
  }
  function zoomSelection() {
    const stageEl = canvas.current;
    const art = stageEl?.querySelector<SVGGraphicsElement>('[data-ds="' + id + '"]');
    if (!stageEl || !art) return;
    const rect = art.getBoundingClientRect(),
      area = stageEl.getBoundingClientRect();
    const next = Math.min(
      1600,
      zoom *
        0.78 *
        Math.min(area.width / Math.max(1, rect.width), area.height / Math.max(1, rect.height)),
    );
    const frame = art.closest(".ds-fit")!.getBoundingClientRect();
    move({
      x:
        pan.x +
        area.left +
        area.width / 2 -
        frame.x -
        frame.width / 2 -
        ((rect.x + rect.width / 2 - frame.x - frame.width / 2) * next) / zoom,
      y:
        pan.y +
        area.top +
        area.height / 2 -
        frame.y -
        frame.height / 2 -
        ((rect.y + rect.height / 2 - frame.y - frame.height / 2) * next) / zoom,
    });
    scale(next);
  }
  function scaleDesign(w: number, h: number, content: boolean) {
    set({
      ...state,
      pages: pages.map((p) => ({
        ...p,
        w,
        h,
        layers: content ? p.layers.map((l) => resizeLayer(l, w / p.w, h / p.h)) : p.layers,
      })),
    });
  }
  function thread() {
    const frames = available.filter((l) => l.kind === "Text");
    if (frames.length < 2) return notify("Shift-select two text frames on the page.");
    const lines = frames.flatMap((l) => (l.text || "").split("\n"));
    let result = page.layers;
    for (const [i, l] of frames.entries()) {
      const max =
        i === frames.length - 1
          ? lines.length
          : Math.max(1, Math.floor(l.h / ((l.size || 14) * (l.leading || 1.16))));
      const text = lines.splice(0, max).join("\n");
      result = updateLayers(result, l.id, (old) => [{ ...old, text, thread: frames[0].id }]);
    }
    update({ layers: result });
  }
  function insert(l: Layer) {
    update({ layers: [...page.layers, l] });
    focus(l);
    pick("Move");
    if (social && innerWidth < 900) sidebar(false);
  }
  function add(kind: string) {
    const preset: Record<string, number> = {
      "Add a heading": 70,
      "Add a subtitle": 44,
      "Add body text": 26,
    };
    if (kind in preset)
      insert(
        label(kind, page.w * 0.2, page.h * 0.3, preset[kind], color, kind === "Add a heading"),
      );
    else insert(fresh(kind, page.w * 0.35, page.h * 0.32, color));
  }
  function applyTemplate(i: number) {
    const template = socialBoard(i);
    update({ ...template, id: page.id });
    focus(template.layers.at(-1)!);
  }
  function upload(f?: File) {
    if (!f) return;
    if (
      !["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(f.type) ||
      f.size > 1500000
    ) {
      notify("Choose an SVG, PNG, WebP or JPEG smaller than 1.5 MB.");
      return;
    }
    const placeImage = (url: string) => {
      if (editorial && selected?.kind === "Image") patch({ url, name: f.name });
      else insert(layer("Image", f.name, 40, 60, page.w * 0.5, page.h * 0.5, "#ffffff", { url }));
    };
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      const url = String(reader.result);
      if (f.type !== "image/svg+xml") return placeImage(url);
      const img = new Image();
      img.addEventListener("load", () => {
        const c = document.createElement("canvas");
        const ratio = Math.min(1, 1600 / Math.max(img.width, img.height));
        c.width = Math.max(1, img.width * ratio);
        c.height = Math.max(1, img.height * ratio);
        c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
        placeImage(c.toDataURL("image/png"));
      });
      img.addEventListener("error", () => notify("Unable to read this SVG."));
      img.src = url;
    });
    reader.readAsDataURL(f);
  }
  function duplicate() {
    place(selection);
  }
  function remove() {
    if (!available.length) return;
    let result = page.layers;
    for (const l of available) result = updateLayers(result, l.id, () => []);
    update({ layers: result });
    select("");
  }
  function side(active: boolean) {
    sidebar(active);
    if (active && innerWidth < 900) inspector(false);
  }
  function show(active: boolean) {
    inspector(active);
    if (active && innerWidth < 900) sidebar(false);
  }
  function clickTool(name: string) {
    if (name === "Image") file.current?.click();
    else if (name === "Commands") open("Quick actions");
    else if (name === "Zoom") pick(name);
    else if (name === "Guides") guide(!guides);
    else if (name === "Snap") snapping(!snap);
    else pick(name);
  }
  function action(labelName: string) {
    const name = resolve(labelName);
    if (arrange.includes(name)) {
      rearrange(name);
      return;
    }
    switch (name) {
      case "Fit selection":
        zoomSelection();
        break;
      case "Zoom to 100%":
        scale(10000 / fit);
        break;
      case "Next page":
        navigate(index + 1);
        break;
      case "Previous page":
        navigate(index - 1);
        break;
      case "Frame group":
      case "Group":
      case "Create component":
      case "Combine as variants":
      case "Union selection":
      case "Subtract selection":
      case "Intersect selection":
      case "Exclude selection":
        combine(name);
        break;
      case "Ungroup":
        split();
        break;
      case "Add auto layout":
      case "Remove auto layout": {
        if (!selected?.children) return notify("Select a frame or a group.");
        let x = state.spacing || 16;
        const children = selected.children.map((l) => {
          const next = { ...l, x, y: state.spacing || 16 };
          x += l.w + (state.spacing || 16);
          return next;
        });
        if (name.startsWith("Add"))
          patch({
            autoLayout: true,
            children,
            w: x,
            h: Math.max(1, ...children.map((l) => l.h)) + 2 * (state.spacing || 16),
          });
        else patch({ autoLayout: false });
        break;
      }
      case "Flatten": {
        const el = canvas.current?.querySelector<SVGGElement>('[data-ds="' + id + '"]');
        if (!selected || !el) return;
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 " + selected.w + " " + selected.h);
        const fragment = el.cloneNode(true) as SVGGElement;
        fragment.removeAttribute("transform");
        fragment.querySelector("[data-ds-decoration]")?.remove();
        svg.append(fragment);
        const img = new Image();
        img.addEventListener("load", () => {
          const c = document.createElement("canvas");
          c.width = Math.min(4096, Math.max(1, selected.w * 2));
          c.height = Math.min(4096, Math.max(1, selected.h * 2));
          c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
          patch({ kind: "Image", children: undefined, url: c.toDataURL() });
        });
        img.src =
          "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
        break;
      }
      case "Add variant":
        if (selected)
          insert({
            ...clone(selected),
            instance: selected.instance || selected.id,
            component: false,
            x: selected.x + selected.w + 18,
          });
        break;
      case "Detach instance":
        patch({ instance: undefined });
        break;
      case "Go to main component": {
        const source = layers.find((l) => l.id === selected?.instance);
        if (source) focus(source);
        break;
      }
      case "Reset instance": {
        const source = layers.find((l) => l.id === selected?.instance);
        if (source && selected)
          patch({
            ...clone(source),
            id,
            x: selected.x,
            y: selected.y,
            instance: source.id,
            component: false,
          });
        break;
      }
      case "Select all":
        selectMany(page.layers.filter((l) => !l.hidden && l.kind !== "Comment"));
        break;
      case "Deselect all":
        select("");
        break;
      case "Select matching layers":
        if (selected)
          selectMany(family(page.layers, id)?.filter((l) => l.kind === selected.kind) || []);
        break;
      case "Copy properties":
        if (selected) {
          const {
            color: fill,
            opacity,
            radius,
            stroke,
            strokeWidth,
            gradient,
            secondary,
            bold,
            italic,
            font,
            size,
          } = selected;
          styles({
            color: fill,
            opacity,
            radius,
            stroke,
            strokeWidth,
            gradient,
            secondary,
            bold,
            italic,
            font,
            size,
          });
        }
        break;
      case "Paste properties":
        if (properties) mutate((l) => ({ ...l, ...properties }));
        break;
      case "Pixel grid":
      case "Baseline grid":
        mesh(!grid);
        break;
      case "Outlines":
      case "Frame edges":
        outlineMode(!outline);
        break;
      case "Toggle rulers":
        measure(!rulers);
        break;
      case "Comments":
        pins(!comments);
        break;
      case "Facing pages":
        both(!facing);
        break;
      case "Parent rule":
        rule(!parentRule);
        break;
      case "Pages panel":
        showStrip(!strip);
        break;
      case "Properties panel":
        show(!right);
        switchTab("Properties");
        break;
      case "Show/Hide UI":
        sidebar(!panel);
        inspector(!panel);
        break;
      case "New document":
        load(blankDoc(initial));
        break;
      case "Open":
        documentInput.current?.click();
        break;
      case "Save a version":
        saveVersion();
        break;
      case "Switch light / dark theme":
        changeTheme(document.documentElement.classList.contains("dark") ? "light" : "dark");
        break;
      case "Edit text":
        editText();
        break;
      case "Rename layer":
        input(selected?.name || "");
        open(name);
        break;
      case "Edit path":
        input(selected?.path?.map((pair) => pair.join(",")).join(" ") || "");
        open(name);
        break;
      case "Thread selected frames":
        thread();
        break;
      case "Unlink text thread":
        mutate((l) => ({ ...l, thread: undefined }));
        break;
      case "Fill frame":
      case "Fit content":
        patch({ fit: name === "Fit content" });
        break;
      case "Unlock all": {
        let result = page.layers;
        for (const l of layers.filter((layerItem) => layerItem.locked))
          result = updateLayers(result, l.id, (old) => [{ ...old, locked: false }]);
        update({ layers: result });
        break;
      }
      case "PDF":
        void exportPublication(pages, "PDF", title);
        break;
      case "Create 5,000-shape stress test": {
        const test = board(
          "5,000 shapes",
          1200,
          900,
          "#ffffff",
          Array.from({ length: 5000 }, (_, i) =>
            layer(
              "Rectangle",
              "Rectangle " + (i + 1),
              (i % 100) * 12,
              Math.floor(i / 100) * 18,
              10,
              14,
              inks[i % inks.length],
            ),
          ),
        );
        set({ ...state, pages: [...pages, test] });
        go(pages.length);
        select("");
        break;
      }
      case "Undo":
        undo?.();
        break;
      case "Redo":
        redo?.();
        break;
      case "New page":
        addPage();
        break;
      case "Duplicate page":
        addPage(true);
        break;
      case "Delete page":
        removePage();
        break;
      case "Save":
        save();
        break;
      case "Reset":
        reset();
        navigate(0);
        break;
      case "Delete":
        remove();
        break;
      case "Duplicate":
        duplicate();
        break;
      case "Present":
      case "Preview":
        if (editorial) proofing(!proof);
        else display(true);
        break;
      case "Cut":
        copy(selection);
        remove();
        break;
      case "Copy":
        copy(selection);
        notify("Layer copied");
        break;
      case "Paste":
        place(copied);
        break;
      case "Fit":
        scale(100);
        move({ x: 0, y: 0 });
        break;
      case "Zoom in":
        scale(Math.min(400, zoom + 15));
        break;
      case "Zoom out":
        scale(Math.max(20, zoom - 15));
        break;
      case "Bold":
        patch({ bold: !selected?.bold });
        break;
      case "Italic":
        patch({ italic: !selected?.italic });
        break;
      case "Lock":
        mutate((l) => ({ ...l, locked: !selected?.locked }), true);
        break;
      case "Hide":
        mutate((l) => ({ ...l, hidden: !selected?.hidden }));
        break;
      case "JPEG":
      case "PNG":
      case "SVG":
        void exportArt(page, name);
        break;
      case "Project JSON":
        download(
          title + (studio ? ".dstudio" : editorial ? ".folio" : social ? ".social.json" : ".json"),
          JSON.stringify(state, null, 2),
          "application/json",
        );
        break;
      case "Image":
      case "Guides":
      case "Snap":
        clickTool(name);
        break;
      case "Text":
      case "Rectangle":
      case "Ellipse":
      case "Frame":
      case "Button":
      case "Badge":
        add(name);
        break;
      case "Rename page":
        choosePage(index);
        input(page.name);
        open(name);
        break;
      case "Rename":
        input(title);
        open(name);
        break;
      default:
        open(name);
    }
  }
  function menu(strings: string[]) {
    return strings.map((labelName) => {
      const name = resolve(labelName);
      const flags: Record<string, boolean> = {
        Snap: snap,
        Outlines: outline,
        Comments: comments,
        "Pixel grid": grid,
        "Baseline grid": grid,
        "Facing pages": facing,
        "Parent rule": parentRule,
        "Frame edges": outline,
        "Pages panel": strip,
        "Properties panel": right,
        Preview: proof,
        Guides: guides,
        "Toggle rulers": rulers,
      };
      return {
        label: labelName,
        checked: flags[name],
        onClick: () => action(labelName),
        disabled:
          (!selected &&
            [
              "Delete",
              "Duplicate",
              "Copy",
              "Cut",
              "Lock",
              "Hide",
              "Italic",
              "Bold",
              "Bring to front",
              "Send to back",
            ].includes(name)) ||
          (name === "Delete page" && pages.length === 1) ||
          (name === "Paste" && !copied.length) ||
          (name === "Undo" && !undo) ||
          (name === "Redo" && !redo) ||
          (name === "Paste properties" && !properties) ||
          (name === "Ungroup" && !selected?.children) ||
          (name === "Edit text" && selected?.kind !== "Text") ||
          (name === "Edit path" && selected?.kind !== "Pen") ||
          (["Go to main component", "Reset instance", "Detach instance"].includes(name) &&
            !selected?.instance) ||
          ((arrange.includes(name) ||
            [
              "Group",
              "Frame group",
              "Create component",
              "Flatten",
              "Add variant",
              "Select matching layers",
              "Copy properties",
              "Fit selection",
              "Rename layer",
              "Inspect CSS",
            ].includes(name)) &&
            !selected) ||
          ((name.endsWith(" selection") ||
            name.startsWith("Distribute") ||
            name === "Combine as variants") &&
            available.length < 2),
      };
    });
  }
  function start(e: PointerEvent<HTMLDivElement>, b: Board) {
    const root = e.currentTarget.querySelector("svg")!;
    const el = (e.target as Element).closest<SVGGElement>("[data-ds]");
    const l = flatten(b.layers).find((n) => n.id === el?.dataset.ds);
    if (proof) return;
    if (tool === "Zoom") {
      scale(Math.min(400, Math.max(20, zoom + (e.altKey ? -20 : 20))));
      return;
    }
    if (preview) {
      if (l?.link) {
        const i = pages.findIndex((p) => p.id === l.link);
        if (i >= 0) navigate(i);
        else notify("The linked page was removed.");
      }
      return;
    }
    if (page !== b) {
      go(pages.indexOf(b));
      select("");
    }
    if (tool === "Hand" || space.current) {
      e.currentTarget.setPointerCapture(e.pointerId);
      panRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
      return;
    }
    const drawing = !["Move", "Scale", "Direct selection"].includes(tool);
    if (!drawing && l && (e.shiftKey || e.metaKey || e.ctrlKey)) {
      toggle(l);
      return;
    }
    const base = drawing ? root : (el?.parentElement as SVGGraphicsElement | null);
    if (!base) {
      select("");
      return;
    }
    const matrix = base.getScreenCTM()?.inverse();
    if (!matrix) return;
    const { x: sx, y: sy } = pos(e.clientX, e.clientY, matrix);
    const next = drawing
      ? fresh(tool, sx, sy, studio && tool === "Rectangle" ? "#d9d9d9" : color)
      : l;
    if (drawing && next?.kind === "Pen") next.size = brush;
    if (!next) return;
    if (drawing || !selection.includes(next) || selection.length < 2) focus(next);
    if (next.locked) return;
    const { edge, resize } = (e.target as SVGElement).dataset;
    drag.current = {
      original: next,
      id: next.id,
      boardId: b.id,
      sx,
      sy,
      matrix,
      edge,
      side: resize || (tool === "Scale" ? "right" : undefined),
      rotate:
        resize === "rotate"
          ? Math.atan2(sy - next.y - next.h / 2, sx - next.x - next.w / 2)
          : undefined,
      creating: drawing,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (drawing) stage(next);
  }
  function moving(e: PointerEvent<HTMLDivElement>) {
    if (panRef.current) {
      move({ x: e.clientX - panRef.current.x, y: e.clientY - panRef.current.y });
      return;
    }
    const d = drag.current;
    if (!d) return;
    const { original: l, sx, sy, edge, side: anchor } = d;
    const { x, y } = pos(e.clientX, e.clientY, d.matrix);
    const dx = x - sx,
      dy = y - sy;
    const round = (n: number) => (snap ? Math.round(n / 4) * 4 : n);
    if (d.creating) {
      if (l.kind === "Comment" || Math.hypot(dx, dy) < 4) return;
      stage((old) => adjusted(old || l, sx, sy, x, y));
    } else if (d.rotate !== undefined) {
      const angle =
        ((Math.atan2(y - l.y - l.h / 2, x - l.x - l.w / 2) - d.rotate) * 180) / Math.PI +
        (l.angle || 0);
      stage({ ...l, angle: e.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle) });
    } else if (anchor) {
      let left = l.x,
        top = l.y,
        w = l.w,
        h = l.h;
      if (anchor === "left") {
        left += dx;
        w -= dx;
      }
      if (anchor === "right") w += dx;
      if (edge === "top") {
        top += dy;
        h -= dy;
      }
      if (edge === "bottom") h += dy;
      if (tool === "Scale" || e.shiftKey) h = (w * l.h) / Math.max(1, l.w);
      const nextLayer = resizeLayer(
        l,
        Math.max(2, w) / Math.max(1, l.w),
        Math.max(2, h) / Math.max(1, l.h),
      );
      stage({
        ...nextLayer,
        x: left,
        y: top,
        w: Math.max(2, w),
        h: Math.max(2, h),
        size: l.kind === "Text" ? Math.max(4, ((l.size || 12) * w) / l.w) : l.size,
      });
    } else if (Math.hypot(dx, dy) > 1) stage({ ...l, x: round(l.x + dx), y: round(l.y + dy) });
  }
  function end() {
    const d = drag.current;
    if (draft && d) {
      const b = pages.find((p) => p.id === d.boardId)!;
      change(b.id, { layers: draftLayers(b, d, draft) });
      if (d.creating && draft.kind === "Text") {
        input(draft.text || "");
        open("Edit text");
      }
      if (d.creating && tool !== "Pen") pick("Move");
    }
    drag.current = null;
    panRef.current = null;
    stage(undefined);
  }
  function draftLayers(b: Board, d: Drag, next: Layer) {
    if (d.creating) return [...b.layers, next];
    const selectedRows = selection.some((l) => l.id === d.id) ? available : [d.original];
    let result = b.layers;
    for (const l of selectedRows)
      result = updateLayers(result, l.id, (old) => [
        l.id === d.id
          ? next
          : { ...old, x: l.x + next.x - d.original.x, y: l.y + next.y - d.original.y },
      ]);
    return result;
  }
  function boardWithDraft(b: Board) {
    if (!draft || b.id !== drag.current?.boardId) return b;
    return {
      ...b,
      layers: draftLayers(b, drag.current, draft),
    };
  }
  function editText() {
    if (selected?.kind === "Text") {
      input(selected.text || "");
      open("Edit text");
    }
  }
  function cancel() {
    open("");
    display(false);
    pick("Move");
    stage(undefined);
    drag.current = null;
    panRef.current = null;
  }
  function applySuggestion(cmd: string) {
    const num = Number(cmd.match(/\d+/)?.[0]) || 12;
    if (!selected) {
      notify("Select a layer first.");
      return;
    }
    if (/bold/i.test(cmd)) patch({ bold: true });
    else if (/corner/i.test(cmd)) patch({ radius: num });
    else if (/balan/i.test(cmd)) {
      const cols = page.layers.filter((l) => l.name === "Text column");
      if (cols.length === 2) {
        const left = cols[0],
          rightCol = cols[1];
        const lines = (left.text + "\n" + rightCol.text).split("\n");
        const mid = Math.ceil(lines.length / 2);
        update({
          layers: page.layers.map((l) =>
            l === left
              ? { ...l, text: lines.slice(0, mid).join("\n") }
              : l === rightCol
                ? { ...l, text: lines.slice(mid).join("\n") }
                : l,
          ),
        });
      } else patch({ leading: 1.4 });
    } else if (/spacing/i.test(cmd)) patch({ x: num, y: num });
    else if (/rotate/i.test(cmd)) patch({ angle: num });
    else if (/size/i.test(cmd)) patch({ size: num });
    else if (selected.kind === "Text") patch({ text: cmd.replace(/^replace with /i, "") });
    else {
      notify("Try a corner radius or rotation.");
      return;
    }
    suggest("");
    notify("Applied to " + selected.name);
  }
  useEffect(() => {
    const keys: Record<string, string> = {
      v: "Move",
      r: "Rectangle",
      t: "Text",
      f: editorial ? "Image frame" : "Frame",
      k: "Scale",
      o: "Ellipse",
      p: "Pen",
      e: "Ellipse",
      c: "Comment",
      a: "Direct selection",
      h: "Hand",
      z: "Zoom",
      l: "Line",
    };
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,[contenteditable],select,[role=dialog]"))
      )
        return;
      const k = e.key.toLowerCase();
      if (k === "escape") {
        cancel();
        return;
      }
      if (preview) {
        if (k === "arrowright") navigate(index + 1);
        if (k === "arrowleft") navigate(index - 1);
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        const shortcuts: Record<string, string> = {
          c: "Copy",
          x: "Cut",
          v: "Paste",
          d: "Duplicate",
          a: "Select all",
          g: "Group",
          o: "Open",
          "=": "Zoom in",
          "-": "Zoom out",
          "]": "Bring forward",
          "[": "Send backward",
          "\\": "Show/Hide UI",
        };
        if (studio) shortcuts.s = "Project JSON";
        const cmd = e.altKey
          ? (
              {
                c: "Copy properties",
                v: "Paste properties",
                g: "Frame group",
                h: "Distribute horizontally",
                j: "Distribute vertically",
                k: "Create component",
                enter: "Present",
              } as Record<string, string>
            )[k]
          : e.shiftKey
            ? (
                { g: "Ungroup", e: "Export", k: "Image", h: "Hide", l: "Lock" } as Record<
                  string,
                  string
                >
              )[k]
            : shortcuts[k];
        if (cmd) {
          e.preventDefault();
          action(cmd);
        }
        return;
      }
      if (k === " ") {
        space.current = true;
        e.preventDefault();
      }
      if (k === "delete" || k === "backspace") remove();
      if (k === "enter" && selected?.kind === "Comment") focus(selected);
      if (k === "[" || k === "]") action(k === "[" ? "Send to back" : "Bring to front");
      if (e.altKey) {
        const cmd = (
          {
            a: "Align left",
            h: "Align horizontal centers",
            d: "Align right",
            w: "Align top",
            v: "Align vertical centers",
            s: "Align bottom",
          } as Record<string, string>
        )[k];
        if (cmd) {
          e.preventDefault();
          action(cmd);
          return;
        }
      }
      if (e.shiftKey && ["!", "@", ")", "1", "2", "0", "c", "h", "v"].includes(k)) {
        const cmd: Record<string, string> = {
          "!": "Fit",
          "1": "Fit",
          "@": "Fit selection",
          "2": "Fit selection",
          ")": "Zoom to 100%",
          "0": "Zoom to 100%",
          c: "Comments",
          h: "Flip horizontal",
          v: "Flip vertical",
        };
        action(cmd[k]);
        return;
      }
      if (k === "pagedown") action("Next page");
      if (k === "pageup") action("Previous page");
      if (k in keys)
        clickTool(e.shiftKey && k === "l" ? "Arrow" : e.shiftKey && k === "p" ? "Pencil" : keys[k]);
      if (selected && k.startsWith("arrow")) {
        e.preventDefault();
        const n = e.shiftKey ? 10 : 1;
        mutate((l) => ({
          ...l,
          x: l.x + (k === "arrowleft" ? -n : k === "arrowright" ? n : 0),
          y: l.y + (k === "arrowup" ? -n : k === "arrowdown" ? n : 0),
        }));
      }
    }
    function up(e: KeyboardEvent) {
      if (e.key === " ") space.current = false;
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", up);
    };
  });
  return {
    documentInput,
    openFile,
    selection,
    toggle,
    grid,
    outline,
    comments,
    rulers,
    proof,
    proofing,
    strip,
    parentRule,
    versions,
    load,
    store,
    versionKey,
    brush,
    penSize,
    targetPage,
    pageAction,
    scaleDesign,
    saveVersion,
    studio,
    editorial,
    social,
    ui,
    state,
    set,
    save,
    dirty,
    undo,
    redo,
    index,
    page,
    pages,
    layers,
    spread,
    leftIndex,
    title,
    id,
    selected,
    select,
    expanded,
    expand,
    tab,
    switchTab,
    leftTab,
    leftMode,
    panel,
    side,
    right,
    show,
    modal,
    open,
    field,
    input,
    tool,
    pick,
    snap,
    guides,
    query,
    find,
    filter,
    category,
    color,
    tint,
    pan,
    zoom,
    scale,
    fit,
    preview,
    display,
    suggestion,
    suggest,
    file,
    canvas,
    update,
    patch,
    focus,
    navigate,
    turn,
    addPage,
    removePage,
    reorder,
    add,
    applyTemplate,
    upload,
    clickTool,
    action,
    menu,
    start,
    moving,
    end,
    boardWithDraft,
    editText,
    cancel,
    applySuggestion,
  };
}
export type Editor = ReturnType<typeof useEditor>;
