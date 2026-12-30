import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as Point,
  type ReactNode,
} from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  ClipboardPaste,
  Copy,
  Cpu,
  Download,
  Grid2X2,
  Highlighter,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Layers,
  List,
  ListOrdered,
  Maximize,
  Menu as Bars,
  MessageSquare,
  Minus,
  Notebook,
  PaintRoller,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  Presentation,
  Printer,
  Redo2,
  RemoveFormatting,
  Scissors,
  Shapes,
  Search,
  Square,
  Star,
  Strikethrough,
  Type,
  Underline,
  Undo2,
  Upload,
  X,
  LetterText,
  LayoutPanelTop,
  MoveVertical,
  BringToFront,
  TextCursorInput,
  Table2,
  ChartColumn,
  Hash,
  PanelBottom,
  Eye,
  EyeOff,
  Monitor,
  FilePlus,
  FolderOpen,
  Save,
  Info,
  ArrowLeft,
} from "lucide-react";
import { Header, Button, Tool, Modal, Menu, useHistory, notify } from "../ui";
import { PageArt, paths } from "./slides-art";
import { exportSlides, parseDeck } from "./slides-export";
import {
  chart,
  initialDeck,
  makeSlide,
  piece,
  uid,
  titleOf,
  palette,
  type Slide,
  type Piece,
  type Effect,
} from "./slides-model";
import "./slides.css";

const layouts = [
  "Title Slide",
  "Title and Content",
  "Section Header",
  "Two Content",
  "Comparison",
  "Title Only",
  "Blank",
  "Content with Caption",
  "Chart",
];
const transitions = ["None", "Fade", "Push", "Wipe", "Split", "Cover"];
const effects = ["None", "Appear", "Fade", "Fly In", "Zoom", "Wipe"];
const formats: Record<string, string> = {
  "PowerPoint (.pptx)": "PowerPoint (.pptx)",
  "Web presentation (.html)": "Offline presentation",
  "Slide artwork (.svg)": "Current slide SVG",
  "Slide studio deck (.deck.json)": "Export JSON",
  "Current slide as PNG": "Current slide PNG",
  "PDF (print)": "Print",
};
const pens: Record<string, string> = {
  Black: "#171717",
  Red: "#ef4444",
  Blue: "#2563eb",
  Green: "#16a34a",
  Purple: "#9333ea",
  White: "#ffffff",
};
const markers: Record<string, string> = {
  Yellow: "#fde047",
  Green: "#86efac",
  Aqua: "#67e8f9",
  Pink: "#f9a8d4",
};
const themes: Record<string, string[]> = {
  Office: ["#ffffff", "#202429", "#2563eb"],
  Harbor: ["#f0f9ff", "#083344", "#0891b2"],
  Slate: ["#1e293b", "#f1f5f9", "#60a5fa"],
  Meadow: ["#f0fdf4", "#052e16", "#16a34a"],
  Ember: ["#fff7ed", "#431407", "#ea580c"],
};
const variants: Record<string, string> = {
  Original: "#2563eb",
  Ocean: "#0284c7",
  Sunset: "#ea580c",
  Forest: "#15803d",
};
const actions = [
  "Duplicate slide",
  "Move slide up",
  "Move slide down",
  "Hide slide",
  "Delete slide",
];
const fonts = ["Theme Body", "Arial", "Georgia", "Verdana", "Courier New", "Times New Roman"];
const tools: Record<string, string[]> = {
  File: ["Open", "Save", "Export", "Print", "Rename", "Reset deck"],
  Insert: ["New Slide", "Text box", "Picture", "Rectangle", "Ellipse", "Chart", "Table"],
  Draw: ["Select", "Pen", "Highlighter", "Eraser", "Erase strokes", "Ink color"],
  Design: ["Format Background"],
  Transitions: ["Preview", ...transitions, "Apply To All"],
  Animations: ["Preview", ...effects, "Animation Pane"],
  "Slide Show": [
    "From Beginning",
    "From Current Slide",
    "Presenter View",
    "Hide Slide",
    "Rehearse",
  ],
  Review: ["New Comment", "Show Comments", "Find", "Replace", "Language"],
  View: [
    "Normal",
    "Outline View",
    "Slide Sorter",
    "Reading View",
    "Notes",
    "Ruler",
    "Gridlines",
    "Smart Guides",
    "Zoom",
    "Fit to Window",
    "Selection Pane",
    "Format Pane",
    "Animation Pane",
    "Keyboard Shortcuts",
  ],
};
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b));
const formKeys = new Set([
  "Rename",
  "Find",
  "Replace",
  "New comment",
  "Edit text",
  "Edit chart",
  "Header & Footer",
]);
const marker = (s: string, i: number) => s + i;
function Block({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="sl-block">
      <div>{children}</div>
      <small>{name}</small>
    </div>
  );
}
function Color({
  name,
  value,
  onChange,
}: {
  name: string;
  value: string;
  onChange: (n: string) => void;
}) {
  return (
    <label className="sl-color" title={name} style={{ background: value }}>
      <input
        type="color"
        aria-label={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function fresh(item: Piece) {
  return { ...item, id: uid(), x: item.x + 22, y: item.y + 22 };
}
const backgrounds: Record<string, string> = {
  "White background": "#ffffff",
  "Light gray background": "#f4f4f5",
  "Charcoal background": "#27272a",
  "Warm gray background": "#e7e5e4",
  "Gray background": "#d4d4d8",
};
const menus: Record<string, string[]> = {
  Home: [
    "New slide",
    "Duplicate slide",
    "Bold",
    "Align left",
    "Align center",
    "Align right",
    "Bring to front",
    "Send back",
    ...actions.slice(1),
  ],
  Insert: ["Text box", "Rectangle", "Ellipse", "Picture", "Table", "Chart"],
  Design: [...Object.keys(backgrounds), "Slide properties…"],
  View: [
    "Notes",
    "Inspector",
    "AI chat",
    "Slide Sorter",
    "From beginning",
    "From current slide",
    "Save",
  ],
};
function PresentationTools({ command, item }: { command: (cmd: string) => void; item?: Piece }) {
  const [group, show] = useState("");
  const pop = useRef<HTMLDivElement>(null);
  return (
    <>
      <button
        type="button"
        className="ws-tool"
        aria-label="Presentation tools"
        title="Presentation tools"
        aria-haspopup="menu"
        popoverTarget="sl-tools"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          show("");
          if (pop.current) {
            pop.current.style.left = clamp(rect.left, 4, innerWidth - 342) + "px";
            pop.current.style.top = rect.bottom + "px";
          }
        }}
      >
        <Bars size={15} />
      </button>
      <div
        ref={pop}
        popover="auto"
        id="sl-tools"
        role="menu"
        aria-label="Presentation tools"
        className="ws-menu"
        onKeyDown={(e) => {
          const target = e.target as HTMLButtonElement;
          const opts = Array.from(
            target.parentElement?.querySelectorAll<HTMLButtonElement>(":scope > button:enabled") ||
              [],
          );
          const i = opts.indexOf(target);
          if (e.key === "ArrowRight" && target.parentElement === pop.current) {
            show(target.innerText);
            requestAnimationFrame(() =>
              pop.current?.querySelector<HTMLButtonElement>("div button:enabled")?.focus(),
            );
          } else if (e.key === "ArrowLeft") {
            pop.current?.querySelector<HTMLButtonElement>("[aria-expanded=true]")?.focus();
            show("");
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp")
            opts[(i + opts.length + (e.key === "ArrowDown" ? 1 : -1)) % opts.length]?.focus();
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {Object.keys(menus).map((key) => (
          <button
            key={key}
            role="menuitem"
            type="button"
            aria-haspopup="menu"
            aria-expanded={key === group}
            onMouseEnter={() => show(key)}
            onClick={() => show(key)}
          >
            {key}
            <ChevronRight size={14} />
          </button>
        ))}
        {group && (
          <div
            role="menu"
            aria-label={group}
            className="ws-menu"
            style={{ top: Object.keys(menus).indexOf(group) * 30 }}
          >
            {menus[group].map((cmd) => (
              <button
                type="button"
                key={cmd}
                role="menuitem"
                disabled={
                  ((cmd === "Bold" || cmd.startsWith("Align")) && item?.kind !== "text") ||
                  (["Send back", "Bring to front"].includes(cmd) && !item)
                }
                onClick={() => {
                  pop.current?.hidePopover();
                  command(cmd);
                }}
              >
                {cmd}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
export default function Slides({ slug }: { slug: string }) {
  const studio = slug === "slide-studio";
  const start = useMemo(() => initialDeck(studio), [studio]);
  const { state: s, set, undo, redo, save, reset } = useHistory(start);
  const [number, go] = useState(studio ? 2 : 0);
  const n = Math.min(number, s.slides.length - 1),
    slide = s.slides[n];
  const [selection, select] = useState("");
  const item = slide.items.find((o) => o.id === selection);
  const text = item?.kind === "text" ? item : undefined;
  const [ghost, drag] = useState<Piece>();
  const [left, showLeft] = useState(innerWidth > 800);
  const [right, panel] = useState(!studio && innerWidth > 1040 ? "AI chat" : "");
  const [ribbon, tab] = useState("Home");
  const [collapsed, collapse] = useState(false);
  const [notes, showNotes] = useState(true);
  const [view, mode] = useState("Normal");
  const [zoom, scale] = useState(0);
  const [fit, measure] = useState(0.65);
  const [dialog, open] = useState("");
  const [field, write] = useState("");
  const [second, extra] = useState("");
  const [assistant, ask] = useState("");
  const [proposal, propose] = useState("");
  const [ink, draw] = useState("");
  const [inkColor, tint] = useState("#2563eb");
  const [markerColor, highlight] = useState("#fde047");
  const [thickness, weight] = useState(0);
  const [presenter, setPresenter] = useState(false);
  const [black, blackout] = useState(false);
  const [guides, setGuides] = useState<string[]>([]);
  const [preview, setPreview] = useState(0);
  const [prompt, setPrompt] = useState("");
  const [currentTheme, setTheme] = useState("Office");
  const [language, lang] = useState("English (United States)");
  const [player, present] = useState(-1);
  const [elapsed, tick] = useState(-1);
  const [buffer, copy] = useState<Piece>();
  const [painter, paint] = useState<Piece>();
  const [focus, mark] = useState(-1);
  const source = useRef<{ piece: Piece; x: number; y: number; size: boolean } | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const printing = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLInputElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const thumbnails = useRef<HTMLDivElement>(null);
  const factor = zoom || fit;
  const frame = ghost
    ? {
        ...slide,
        items: slide.items.some((o) => o.id === ghost.id)
          ? slide.items.map((o) => (o.id === ghost.id ? ghost : o))
          : [...slide.items, ghost],
      }
    : slide;
  const active = player >= 0 ? s.slides[player] : null;
  const visible = s.slides.filter((o) => !o.hidden);
  const hidden = s.slides.length - visible.length;
  const slideLabel = "Slide " + (n + 1);
  const title = slide.items.find((o) => o.kind === "text");
  const editing = right === "Inspector";
  const sorting = view === "Slide Sorter";
  function choose(i: number) {
    go(i);
    select("");
    propose("");
    ask("");
    drag(undefined);
    draw("");
    if (innerWidth <= 800) showLeft(false);
  }
  function patch(changes: Partial<Slide>) {
    const slides = s.slides.slice();
    slides[n] = { ...slide, ...changes };
    set({ ...s, slides });
  }
  function change(o: Piece, updates: Partial<Piece>) {
    const items = slide.items.slice();
    items[items.findIndex((p) => p.id === o.id)] = { ...o, ...updates };
    patch({ items });
  }
  function format(updates: Partial<Piece>) {
    if (item) change(item, updates);
  }
  function add(o: Piece) {
    patch({ items: [...slide.items, o] });
    select(o.id);
    draw("");
    if (!studio && innerWidth > 900) panel("Inspector");
  }
  function remove() {
    patch({ items: slide.items.filter((o) => o !== item) });
    select("");
  }
  function insert(page: Slide) {
    const slides = s.slides.slice();
    slides.splice(n + 1, 0, page);
    set({ ...s, slides });
    choose(n + 1);
  }
  function move(from: number, to: number) {
    if (to < 0 || to >= s.slides.length || to === from) return;
    const slides = s.slides.slice();
    slides.splice(to, 0, ...slides.splice(from, 1));
    set({ ...s, slides });
    choose(to);
  }
  function step(delta: number) {
    if (!active) return;
    const page = visible[visible.indexOf(active) + delta];
    if (page) present(s.slides.indexOf(page));
  }
  function play(first = false, timer = false) {
    const target = first ? visible[0] : s.slides.slice(n).find((p) => !p.hidden) || visible[0];
    present(s.slides.indexOf(target));
    tick(timer ? 0 : -1);
  }
  function closePlayer() {
    setPresenter(false);
    blackout(false);
    choose(player);
    present(-1);
    tick(-1);
  }
  function form(name: string, value = "") {
    open(name);
    write(value);
    extra("");
  }
  function edit(o: Piece) {
    select(o.id);
    if (o.data) {
      form(
        "Edit chart",
        o.labels
          ?.map((label, i) => [label, ...(o.data || []).map((row) => row[i])].join(", "))
          .join("\n"),
      );
      extra(o.text);
    } else if (o.kind === "text" || o.kind === "table") form("Edit text", o.text);
    else panel("Inspector");
  }
  function align(value: Piece["align"]) {
    format({ align: value });
  }
  function command(cmd: string) {
    if (Object.hasOwn(backgrounds, cmd)) {
      patch({ fill: backgrounds[cmd] });
      return;
    }
    switch (cmd) {
      case "New slide":
        command("New Slide");
        break;
      case "Align left":
        align("start");
        break;
      case "Align center":
        align("middle");
        break;
      case "Align right":
        align("end");
        break;
      case "Bold":
        format({ bold: !text?.bold });
        break;
      case "Send back":
        command("Send to back");
        break;
      case "Slide properties…":
        select("");
        panel("Inspector");
        break;
      case "Keyboard Shortcuts":
        open(cmd);
        break;
      case "Header & Footer":
        form(cmd, slide.footer ?? "Shadcnblocks · Admin Kit 2.5 launch review");
        break;
      case "Slide Number":
        patch({ number: !(slide.number ?? n > 0) });
        break;
      case "Preview":
        setPreview((v) => v + 1);
        break;
      case "Apply To All":
        set({
          ...s,
          slides: s.slides.map((p) => ({
            ...p,
            transition: slide.transition,
            duration: slide.duration,
            advance: slide.advance,
          })),
        });
        break;
      case "Gridlines":
      case "Ruler":
      case "Smart Guides":
        setGuides((g) => (g.includes(cmd) ? g.filter((k) => k !== cmd) : [...g, cmd]));
        break;
      case "Format Pane":
      case "Selection Pane":
      case "Selection Pane…":
        panel("Inspector");
        break;
      case "Animation Pane":
        panel(right === "Animations" ? "" : "Animations");
        break;
      case "Show Comments":
        command("Comments");
        break;
      case "New Comment":
        form("New comment");
        break;
      case "New":
        set({ name: "Presentation", slides: [makeSlide("Title Slide")] });
        choose(0);
        tab("Home");
        break;
      case "Save a Copy":
        output("Export JSON");
        break;
      case "Back":
        tab("Home");
        break;
      case "Info":
        tab("File");
        break;
      case "Format Background":
        open("Background");
        break;
      case "Presenter View":
        setPresenter(true);
        play(false, true);
        break;
      case "Zoom":
        if (ribbon === "View") {
          open("Zoom");
          break;
        }
        if (item) format({ effect: "Zoom" });
        break;
      case "Bring Forward":
      case "Send Backward": {
        if (!item) break;
        const items = slide.items.slice(),
          index = items.indexOf(item),
          to = clamp(index + (cmd === "Bring Forward" ? 1 : -1), 0, items.length - 1);
        items.splice(to, 0, ...items.splice(index, 1));
        patch({ items });
        break;
      }
      case "Rotate Right 90°":
      case "Rotate Left 90°":
        format({ angle: (item?.angle || 0) + (cmd.includes("Right") ? 90 : -90) });
        break;
      case "Flip Horizontal":
        format({ flipX: !item?.flipX });
        break;
      case "Flip Vertical":
        format({ flipY: !item?.flipY });
        break;
      case "New Slide":
      case "Add slide":
        insert(makeSlide("Title and content"));
        break;
      case "Duplicate slide":
        insert({
          ...slide,
          id: uid(),
          hidden: false,
          items: slide.items.map((o) => ({ ...o, id: uid() })),
        });
        break;
      case "Delete slide":
        if (s.slides.length > 1) {
          const slides = s.slides.filter((p) => p !== slide);
          if (slides.every((p) => p.hidden)) slides[0] = { ...slides[0], hidden: false };
          set({ ...s, slides });
          choose(Math.min(n, slides.length - 1));
        } else notify("Keep at least one slide");
        break;
      case "Hide slide":
      case "Hide Slide":
      case "Unhide slide":
        if (!slide.hidden && visible.length === 1) notify("Keep one visible slide");
        else patch({ hidden: !slide.hidden });
        break;
      case "Move slide up":
        move(n, n - 1);
        break;
      case "Move slide down":
        move(n, n + 1);
        break;
      case "Reset": {
        const original =
          start.slides.find((p) => p.id === slide.id) || makeSlide("Title and content");
        patch({ items: original.items, fill: original.fill });
        select("");
        break;
      }
      case "Reset deck":
        open(cmd);
        break;
      case "Rename":
        form(cmd, s.name);
        break;
      case "Open":
        upload.current?.click();
        break;
      case "Save":
        save();
        break;
      case "Print":
        window.print();
        break;
      case "Export":
        open(cmd);
        break;
      case "Inspector":
      case "Comments":
      case "AI chat":
        panel(right === cmd ? "" : cmd);
        break;
      case "Language":
        open(cmd);
        break;
      case "New comment":
      case "Find":
      case "Replace":
        form(cmd);
        break;
      case "Select":
        draw("");
        break;
      case "Pen":
      case "Eraser":
      case "Highlighter":
        draw(cmd);
        break;
      case "Erase strokes":
        patch({ items: slide.items.filter((o) => o.kind !== "stroke") });
        break;
      case "Ink color":
      case "Background":
        open(cmd);
        break;
      case "Light":
      case "Midnight":
      case "Ocean":
      case "Warm": {
        const fill = { Light: "#ffffff", Midnight: "#15253d", Ocean: "#d7f3f2", Warm: "#fff1de" }[
          cmd
        ];
        const items = slide.items.map((o) =>
          o.kind === "text"
            ? Object.assign({}, o, { color: cmd === "Midnight" ? "#f4f4f4" : "#20232a" })
            : o,
        );
        patch({ fill, items });
        break;
      }
      case "Text Box":
      case "Text box":
        add(piece("text", 368, 310, 536, 75, "Your text", "#20242a", 42));
        break;
      case "Chart":
        add(chart(240, 160, 780, 440));
        break;
      case "Table":
        add(
          piece(
            "table",
            270,
            240,
            740,
            230,
            "Team|Status|Owner\nDesign|Ready|Sam\nRelease|Open|Lee",
            "#253043",
            25,
          ),
        );
        break;
      case "Rectangle":
      case "Ellipse":
        add(piece(cmd === "Rectangle" ? "rectangle" : "ellipse", 480, 268, 320, 185, "", inkColor));
        break;
      case "Picture":
        picture.current?.click();
        break;
      case "Bring to front":
      case "Bring to Front":
      case "Send to Back":
      case "Send to back":
        if (item) {
          const items = slide.items.filter((o) => o !== item);
          if (cmd.toLowerCase() === "bring to front") items.push(item);
          else items.unshift(item);
          patch({ items });
        }
        break;
      case "Duplicate object":
        if (item) add(fresh(item));
        break;
      case "Remove object":
        if (item) remove();
        break;
      case "From beginning":
      case "From Beginning":
        play(true);
        break;
      case "From current slide":
      case "From Current Slide":
        play();
        break;
      case "Rehearse":
        play(false, true);
        break;
      case "Notes":
        showNotes(!notes);
        break;
      case "Normal":
      case "Outline View":
      case "Slide Sorter":
      case "Reading View":
        mode(cmd);
        break;
      case "Fit":
      case "Fit to Window":
        scale(0);
        break;
      case "Zoom in":
      case "Zoom out":
        scale(clamp(factor + (cmd === "Zoom in" ? 0.1 : -0.1), 0.1, 2));
        break;
      case "Cut":
      case "Copy":
        if (item) {
          copy(item);
          if (cmd === "Cut") remove();
        }
        break;
      case "Paste":
        if (buffer) add(fresh(buffer));
        break;
      case "Format Painter":
        paint(item);
        break;
      default:
        if (effects.includes(cmd) || transitions.includes(cmd)) {
          if (ribbon === "Transitions") patch({ transition: cmd as Effect });
          else if (item) format({ effect: cmd as Effect });
          else notify("Select an object to animate");
        }
    }
  }
  function submit() {
    if (dialog === "Header & Footer") patch({ footer: field });
    if (dialog === "Edit text") format({ text: field });
    if (dialog === "Rename" && field.trim()) set({ ...s, name: field.trim() });
    if (dialog === "Edit chart" && item?.data) {
      const rows = field
        .trim()
        .split("\n")
        .map((row) => row.split(",").map((c) => c.trim()));
      if (
        rows.some(
          (r) =>
            r.length !== (item.data?.length || 0) + 1 ||
            !r[0] ||
            r.slice(1).some((a) => !a || !Number.isFinite(+a) || +a < 0),
        )
      ) {
        notify("Each row needs a label followed by one value per series");
        return;
      }
      format({
        text: second,
        labels: rows.map((r) => r[0]),
        data: item.data.map((_, i) => rows.map((r) => +r[i + 1])),
      });
    }
    if (dialog === "New comment" && field.trim()) {
      patch({ comments: [...slide.comments, field.trim()] });
      panel("Comments");
    }
    if (dialog === "Find" || dialog === "Replace") {
      const matches = s.slides.flatMap((p, i) =>
        p.items
          .filter(
            (o) =>
              ["text", "table"].includes(o.kind) &&
              o.text.toLowerCase().includes(field.toLowerCase()),
          )
          .map((o) => ({ i, o })),
      );
      if (!field || !matches.length) {
        notify("No matching text");
        return;
      }
      const index = (focus + 1) % matches.length,
        { i, o } = matches[index];
      if (dialog === "Replace") {
        const slides = structuredClone(s.slides);
        for (const match of matches) {
          const node = slides[match.i].items.find((t) => t.id === match.o.id)!;
          node.text = node.text.replaceAll(field, () => second);
        }
        set({ ...s, slides });
      }
      choose(i);
      select(o.id);
      mark(index);
    }
    if (dialog === "Reset deck") {
      reset();
      choose(studio ? 2 : 0);
    }
    open("");
  }
  function position(e: Point) {
    const rect = paper.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.x) * 1280) / rect.width,
      y: ((e.clientY - rect.y) * 720) / rect.height,
    };
  }
  function pick(e: Point<SVGGElement>, o: Piece) {
    if (ink === "Eraser" && o.kind === "stroke") {
      e.stopPropagation();
      patch({ items: slide.items.filter((p) => p !== o) });
      return;
    }
    if (ink) return;
    e.stopPropagation();
    if (painter) {
      change(o, {
        color: painter.color,
        size: painter.size,
        bold: painter.bold,
        italic: painter.italic,
        font: painter.font,
      });
      paint(undefined);
      return;
    }
    select(o.id);
    if (!studio && innerWidth > 900) panel("Inspector");
    e.currentTarget.setPointerCapture(e.pointerId);
    source.current = {
      ...position(e),
      piece: o,
      size: (e.target as Element).hasAttribute("data-resize"),
    };
  }
  function down(e: Point) {
    select("");
    if (!ink || ink === "Eraser") return;
    const { x, y } = position(e);
    const stroke = {
      ...piece(
        "stroke",
        0,
        0,
        0,
        0,
        "",
        ink === "Pen" ? inkColor : markerColor,
        thickness || (ink === "Pen" ? 5 : 23),
      ),
      points: [[x, y] as [number, number]],
      opacity: ink === "Pen" ? 100 : 55,
    };
    paper.current?.setPointerCapture(e.pointerId);
    drag(stroke);
    source.current = { x, y, piece: stroke, size: false };
  }
  function shift(e: Point) {
    const previous = source.current;
    if (!previous) return;
    const a = previous.piece,
      p = position(e),
      dx = p.x - previous.x,
      dy = p.y - previous.y;
    if (ink) {
      drag((last) => ({ ...a, points: [...(last?.points || []), [p.x, p.y]] }));
      return;
    }
    if (Math.abs(dx) + Math.abs(dy) < 2) return;
    if (previous.size) drag({ ...a, w: Math.max(20, a.w + dx), h: Math.max(15, a.h + dy) });
    else {
      const snap = (v: number, center: number) =>
        guides.includes("Smart Guides") && Math.abs(v - center) < 10 ? center : v;
      drag({
        ...a,
        x: snap(clamp(a.x + dx, 10 - a.w, 1270), 640 - a.w / 2),
        y: snap(clamp(a.y + dy, 10 - a.h, 710), 360 - a.h / 2),
      });
    }
  }
  function drop() {
    if (ghost) {
      if (ink) patch({ items: [...slide.items, ghost] });
      else change(ghost, ghost);
    }
    source.current = null;
    drag(undefined);
  }
  async function load(file: File, deck: boolean) {
    try {
      if (file.size > (deck ? 30000000 : 1500000)) throw Error();
      if (deck) {
        const { readWorkspaceDeck } = await import("./slides-pptx");
        set(parseDeck(await readWorkspaceDeck(file)));
        tab("Home");
        choose(0);
      } else {
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw Error();
        const reader = new FileReader();
        reader.addEventListener("load", () =>
          add(piece("image", 260, 130, 760, 460, String(reader.result))),
        );
        reader.readAsDataURL(file);
      }
    } catch {
      notify(
        deck
          ? "Select a JSON or PowerPoint file exported here under 30 MB"
          : "Choose a PNG, JPG or WebP up to 1.5 MB",
      );
    }
  }
  function output(name: string) {
    open("");
    if (printing.current)
      void exportSlides(s, printing.current, n, name).catch(() =>
        notify("Export failed. Check the images in this slide."),
      );
  }
  function suggestion(value: string) {
    setPrompt(value || "Make this headline more concise");
    const replacement = value.match(/["“](.+)["”]/)?.[1];
    propose(
      replacement ||
        [
          "Start with a block.",
          "From sketch to screen.",
          "A toolkit for every page.",
          "432 new blocks.",
          "Spend less time on setup.",
          "Build your next idea.",
        ][n] ||
        "A clearer starting point.",
    );
    ask("");
  }
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const pad = entry.contentRect.width < 500 ? 18 : studio ? 80 : 72;
      measure(
        Math.max(
          0.08,
          Math.min((entry.contentRect.width - pad) / 1280, (entry.contentRect.height - pad) / 720),
        ),
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [studio, sorting]);
  useEffect(() => {
    thumbnails.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest" });
  }, [n, left]);
  const timed = elapsed >= 0;
  useEffect(() => {
    if (!active?.advance) return;
    const next = s.slides.slice(player + 1).findIndex((p) => !p.hidden);
    if (next < 0) return;
    const task = setTimeout(() => present(player + 1 + next), active.advance * 1000);
    return () => clearTimeout(task);
  }, [player, s.slides, active]);
  useEffect(() => {
    if (!timed) return;
    const timer = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [timed]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        dialog ||
        e.defaultPrevented ||
        (e.target as HTMLElement)?.closest("input,textarea,select,[role=menu]")
      )
        return;
      const k = e.key;
      if (active) {
        if (k === "Escape") closePlayer();
        else if (k.toLowerCase() === "b" || k === ".") blackout(!black);
        else if ([" ", "ArrowRight", "ArrowDown", "PageDown"].includes(k)) step(1);
        else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(k)) step(-1);
        else if (k === "Home") play(true);
        else if (k === "End") present(s.slides.indexOf(visible.at(-1)!));
        else return;
      } else if (k === "F5") play(!e.shiftKey);
      else if (k === "Escape") {
        if (ribbon === "File") tab("Home");
        select("");
        draw("");
        mode("Normal");
      } else if (e.metaKey || e.ctrlKey) {
        if (text && ["b", "u", "i"].includes(k)) {
          e.preventDefault();
          format(
            k === "b"
              ? { bold: !text.bold }
              : k === "u"
                ? { under: !text.under }
                : { italic: !text.italic },
          );
          return;
        }
        const commandKey: Record<string, string> = {
          c: "Copy",
          v: "Paste",
          x: "Cut",
          d: item ? "Duplicate object" : "Duplicate slide",
          m: "New Slide",
          f: "Find",
          h: "Replace",
          p: "Print",
        };
        if (!commandKey[k]) return;
        command(commandKey[k]);
      } else if (k === "Delete" || k === "Backspace") {
        if (item) remove();
        else if ((e.target as HTMLElement)?.closest(".sl-thumb")) command("Delete slide");
        else return;
      } else if (k === "Enter" && item) edit(item);
      else if (k.startsWith("Arrow")) {
        const dx = Number(k === "ArrowRight") - Number(k === "ArrowLeft"),
          dy = Number(k === "ArrowDown") - Number(k === "ArrowUp");
        if (item)
          format({
            x: item.x + dx * (e.shiftKey ? 12 : 2),
            y: item.y + dy * (e.shiftKey ? 12 : 2),
          });
        else choose(clamp(n + dx + dy, 0, s.slides.length - 1));
      } else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const actionMenu = (keys: string[]) =>
    keys.map((label) => ({
      label: label === "Hide slide" && slide.hidden ? "Unhide slide" : label,
      onClick: () => command(label),
    }));
  const undoBar = (
    <>
      <Tool icon={Undo2} label="Undo" disabled={!undo} onClick={undo} />
      <Tool icon={Redo2} label="Redo" disabled={!redo} onClick={redo} />
    </>
  );
  function list(style: string) {
    if (!text) return;
    format({
      text: text.text
        .split("\n")
        .map((line, i) =>
          style === "Bullets"
            ? line.startsWith("• ")
              ? line.slice(2)
              : "• " + line
            : i + 1 + ". " + line.replace(/^\d+\. /, ""),
        )
        .join("\n"),
    });
  }
  const layoutItems = (create = false) =>
    layouts.map((label) => ({
      label,
      onClick: () => {
        const layout = makeSlide(label);
        if (create) insert(layout);
        else {
          const old = slide.items.filter((o) => o.kind === "text");
          layout.items.forEach((o, i) => {
            if (o.kind === "text" && old[i]) o.text = old[i].text;
          });
          patch({ items: layout.items });
          select("");
        }
      },
    }));
  const fontRow = (
    <>
      <Tool
        icon={Bold}
        label="Bold"
        disabled={!text}
        active={text?.bold}
        onClick={() => format({ bold: !text?.bold })}
      />
      <Tool
        icon={Italic}
        label="Italic"
        disabled={!text}
        active={text?.italic}
        onClick={() => format({ italic: !text?.italic })}
      />
      <Tool
        icon={Underline}
        label="Underline"
        disabled={!text}
        active={text?.under}
        onClick={() => format({ under: !text?.under })}
      />
      <Tool
        icon={Strikethrough}
        label="Strikethrough"
        disabled={!text}
        active={text?.strike}
        onClick={() => format({ strike: !text?.strike })}
      />
      <Tool
        icon={Highlighter}
        label="Text Highlight Color"
        disabled={!text}
        active={!!text?.highlight}
        onClick={() => format({ highlight: text?.highlight ? undefined : "#fff18c" })}
      />
      <Color
        name="Font Color"
        value={item?.color || "#ce3547"}
        onChange={(color) => (item ? format({ color }) : tint(color))}
      />
    </>
  );
  const shapeMenu = (
    <Menu
      label="Shapes"
      trigger={
        <span>
          <Shapes size={16} />
          Shapes⌄
        </span>
      }
      items={[
        "Line",
        "Arrow",
        "Text Box",
        "Rectangle",
        "Rounded Rectangle",
        "Oval",
        ...Object.keys(paths).slice(2),
      ].map((label) => ({
        label,
        onClick: () => {
          if (label === "Text Box") command(label);
          else
            add({
              ...piece(
                label === "Oval" ? "ellipse" : "rectangle",
                480,
                268,
                320,
                185,
                "",
                inkColor,
              ),
              shape: label,
              radius: label === "Rounded Rectangle" ? 28 : 0,
            });
        },
      }))}
    />
  );
  const newMenu = (
    <Menu
      label="New Slide layouts"
      trigger={
        <>
          New Slide
          <ChevronDown size={12} />
        </>
      }
      items={[
        ...layoutItems(true),
        { label: "Duplicate Selected Slides", onClick: () => command("Duplicate slide") },
      ]}
    />
  );
  const insertBar = (
    <div className="sl-home sl-insert">
      <Block name="Slides">
        <div>
          <Tool label="New Slide" icon={Plus} onClick={() => command("New Slide")} />
          {newMenu}
        </div>
      </Block>
      <Block name="Tables">
        <button type="button" onClick={() => open("Insert Table")} aria-label="Table">
          <Table2 size={16} />
          Table⌄
        </button>
      </Block>
      <Block name="Images">
        <button type="button" onClick={() => command("Picture")}>
          <ImagePlus size={16} />
          Pictures
        </button>
      </Block>
      <Block name="Illustrations">
        {shapeMenu}
        <Menu
          label="Chart"
          trigger={
            <span>
              <ChartColumn size={16} />
              Chart⌄
            </span>
          }
          items={["Column", "Bar", "Line", "Area", "Pie", "Doughnut"].map((label) => ({
            label,
            onClick: () =>
              add({
                ...chart(240, 160, 780, 440),
                kind: ["Pie", "Doughnut"].includes(label)
                  ? "donut"
                  : ["Line", "Area"].includes(label)
                    ? "line"
                    : "chart",
                plot: label,
              }),
          }))}
        />
      </Block>
      <Block name="Text">
        <button type="button" onClick={() => command("Text box")}>
          <Type size={16} />
          Text Box
        </button>
        <button type="button" onClick={() => command("Header & Footer")}>
          <PanelBottom size={16} />
          Header &amp; Footer
        </button>
        <Tool icon={Hash} label="Slide Number" onClick={() => command("Slide Number")} />
      </Block>
      <Block name="Comments">
        <button type="button" onClick={() => command("New comment")}>
          <MessageSquare size={16} />
          Comment
        </button>
      </Block>
    </div>
  );
  function design(theme: string, variant?: string) {
    const [fill, color, accent] = themes[theme];
    setTheme(theme);
    set({
      ...s,
      slides: s.slides.map((p) => ({
        ...p,
        fill,
        items: p.items.map((o) => ({
          ...o,
          color:
            o.data || o.kind === "table" || Object.values(variants).includes(o.color)
              ? variant || accent
              : o.kind === "text"
                ? o.bold
                  ? variant || accent
                  : color
                : o.color,
        })),
      })),
    });
  }
  const home = (
    <div className="sl-home">
      <Block name="Clipboard">
        <button type="button" disabled={!buffer} onClick={() => command("Paste")}>
          <ClipboardPaste size={16} />
          Paste
        </button>
        <div>
          <Tool icon={Scissors} label="Cut" disabled={!item} onClick={() => command("Cut")} />
          <Tool icon={Copy} label="Copy" disabled={!item} onClick={() => command("Copy")} />
          <Tool
            icon={PaintRoller}
            label="Format Painter"
            active={!!painter}
            disabled={!item}
            onClick={() => paint(painter ? undefined : item)}
          />
        </div>
      </Block>
      <Block name="Slides">
        <div>
          <Tool icon={Plus} label="New Slide" onClick={() => command("New Slide")} />
          {newMenu}
        </div>
        <div>
          <Menu label="Layout" trigger={<LayoutPanelTop size={16} />} items={layoutItems()} />
          <Tool label="Reset" icon={Undo2} onClick={() => command("Reset")} />
        </div>
      </Block>
      <Block name="Font">
        <div>
          <div>
            <select
              aria-label="Font"
              disabled={!text}
              value={text?.font || "Theme Body"}
              onChange={(e) =>
                format({ font: e.target.value === "Theme Body" ? undefined : e.target.value })
              }
            >
              {fonts.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <input
              aria-label="Font Size"
              type="number"
              min={5}
              max={196}
              disabled={!text}
              value={text?.size || 18}
              onChange={(e) => format({ size: clamp(+e.target.value, 5, 196) })}
            />
            <Tool
              icon={LetterText}
              label="Increase Font Size"
              disabled={!text}
              onClick={() => format({ size: (text?.size || 18) + 2 })}
            />
            <Tool
              icon={TextCursorInput}
              label="Decrease Font Size"
              disabled={!text}
              onClick={() => format({ size: Math.max(5, (text?.size || 18) - 2) })}
            />
            <Tool
              icon={RemoveFormatting}
              label="Clear All Formatting"
              disabled={!text}
              onClick={() =>
                format({
                  size: 24,
                  font: undefined,
                  color: palette[0],
                  bold: false,
                  italic: false,
                  under: false,
                  strike: false,
                  highlight: undefined,
                })
              }
            />
          </div>
          <div>{fontRow}</div>
        </div>
      </Block>
      <Block name="Paragraph">
        <div>
          <div>
            <Tool icon={List} label="Bullets" disabled={!text} onClick={() => list("Bullets")} />
            <Tool
              icon={ListOrdered}
              label="Numbering"
              disabled={!text}
              onClick={() => list("Numbering")}
            />
            <Tool
              icon={IndentDecrease}
              label="Decrease List Level"
              disabled={!text}
              onClick={() => format({ x: (item?.x || 0) - 20 })}
            />
            <Tool
              icon={IndentIncrease}
              label="Increase List Level"
              disabled={!text}
              onClick={() => format({ x: (item?.x || 0) + 20 })}
            />
            <Menu
              label="Line Spacing"
              trigger={<MoveVertical size={15} />}
              items={[1, 1.18, 1.5, 2].map((spacing) => ({
                label: String(spacing),
                disabled: !text,
                onClick: () => format({ spacing }),
              }))}
            />
          </div>
          <div>
            <Tool
              icon={AlignLeft}
              label="Align Left"
              disabled={!text}
              onClick={() => align("start")}
            />
            <Tool
              icon={AlignCenter}
              label="Center"
              disabled={!text}
              onClick={() => align("middle")}
            />
            <Tool
              icon={AlignRight}
              label="Align Right"
              disabled={!text}
              onClick={() => align("end")}
            />
            <Tool
              icon={AlignJustify}
              label="Justify"
              disabled={!text}
              onClick={() => {
                if (text) format({ x: 65, w: 1150, align: "start" });
              }}
            />
            <Menu
              label="Align Text"
              trigger={<ChevronDown size={14} />}
              items={["Top", "Middle", "Bottom"].map((label, i) => ({
                label,
                disabled: !item,
                onClick: () => format({ y: (i * (720 - (item?.h || 0))) / 2 }),
              }))}
            />
          </div>
        </div>
      </Block>
      <Block name="Drawing">
        {shapeMenu}
        <Menu
          label="Arrange"
          trigger={
            <span>
              <BringToFront size={16} />
              Arrange⌄
            </span>
          }
          items={[
            ...actionMenu([
              "Bring to Front",
              "Bring Forward",
              "Send Backward",
              "Send to Back",
              "Rotate Right 90°",
              "Rotate Left 90°",
              "Flip Horizontal",
              "Flip Vertical",
              "Duplicate object",
              "Remove object",
            ]).map((a) => Object.assign(a, { disabled: !item })),
            ...["Left", "Center", "Right", "Top", "Middle", "Bottom"].map((side, i) => ({
              label: "Align " + side,
              disabled: !item,
              onClick: () =>
                format(
                  i < 3
                    ? { x: (i * (1280 - (item?.w || 0))) / 2 }
                    : { y: ((i - 3) * (720 - (item?.h || 0))) / 2 },
                ),
            })),
            ...actionMenu(["Selection Pane…"]),
          ]}
        />
        <div>
          <Color
            name="Shape Fill"
            value={item?.color || inkColor}
            onChange={(color) => (item ? format({ color }) : tint(color))}
          />
          <Color
            name="Shape Outline"
            value={item?.line || "#888888"}
            onChange={(line) => format({ line })}
          />
        </div>
      </Block>
      <Block name="Editing">
        <Menu
          label="Editing"
          trigger={
            <span>
              <Search size={16} />
              Editing⌄
            </span>
          }
          items={actionMenu(["Find", "Replace", "Selection Pane…"])}
        />
      </Block>
    </div>
  );
  const quick = (
    <div className="ws-toolbar sl-quick">
      <Tool
        icon={PanelLeft}
        className="sl-mini"
        label="Show slides"
        onClick={() => showLeft(!left)}
      />
      <span>
        {slideLabel} / {s.slides.length}
      </span>
      <span className="ws-spacer" />
      <PresentationTools command={command} item={item} />
      <span className="ws-divider" />
      <Tool icon={Type} label="Text box" onClick={() => command("Text box")} />
      <Tool icon={Square} label="Rectangle" onClick={() => command("Rectangle")} />
      <Tool icon={Circle} label="Ellipse" onClick={() => command("Ellipse")} />
      <Tool icon={ImagePlus} label="Picture" onClick={() => command("Picture")} />
      <span className="ws-divider" />
      <Tool icon={Copy} label="Duplicate slide" onClick={() => command("Duplicate slide")} />
      <span className="ws-spacer" />
      <Menu
        label="Canvas zoom"
        trigger={
          <>
            {zoom ? Math.round(factor * 100) + "%" : "Fit"} <ChevronDown size={14} />
          </>
        }
        items={[0, 25, 50, 75, 100, 125, 150, 200].map((z) => ({
          label: z ? z + "%" : "Fit",
          checked: zoom === z / 100,
          onClick: () => scale(z / 100),
        }))}
      />
      {!right && (
        <Tool label="Show inspector" icon={PanelRight} onClick={() => panel("Inspector")} />
      )}
    </div>
  );
  const ribbonBar = (
    <>
      <div className="ws-toolbar sl-tabs">
        <Tool
          icon={PanelLeft}
          className="sl-mini"
          label="Show slides"
          onClick={() => showLeft(!left)}
        />
        {["File", "Home", ...Object.keys(tools).slice(1)].map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={ribbon === name}
            onClick={() => {
              tab(name);
              collapse(false);
              draw("");
            }}
          >
            {name}
          </button>
        ))}
        <span className="ws-spacer" />
        {undoBar}
        <Tool
          icon={collapsed ? ChevronDown : ChevronUp}
          label={collapsed ? "Expand ribbon" : "Collapse ribbon"}
          onClick={() => collapse(!collapsed)}
        />
      </div>
      {!collapsed &&
        (ribbon === "Insert" ? (
          insertBar
        ) : ribbon === "Home" ? (
          home
        ) : (
          <div className="ws-toolbar sl-other">
            {ribbon === "Design" && (
              <>
                {Object.entries(themes).map(([label, [bg, fg]]) => (
                  <button
                    type="button"
                    key={label}
                    aria-label={label + " theme"}
                    className="sl-theme"
                    style={{ background: bg, color: fg }}
                    onClick={() => design(label)}
                  >
                    Aa<small>{label}</small>
                  </button>
                ))}
                {Object.entries(variants).map(([label, color]) => (
                  <button
                    type="button"
                    className="sl-theme"
                    aria-label={label + " variant"}
                    style={{ color }}
                    key={label}
                    onClick={() => design(currentTheme, color)}
                  >
                    Aa<small>{label}</small>
                  </button>
                ))}
              </>
            )}
            {tools[ribbon]?.map((k) => (
              <Button
                disabled={ribbon === "Animations" && effects.includes(k) && !item}
                variant={
                  ink === k ||
                  guides.includes(k) ||
                  (slide.transition === k && ribbon === "Transitions") ||
                  (item?.effect === k && ribbon === "Animations")
                    ? "primary"
                    : "ghost"
                }
                key={k}
                onClick={() => command(k)}
              >
                {k === "Hide Slide" && slide.hidden ? "Unhide Slide" : k}
              </Button>
            ))}
            {ribbon === "Home" || ribbon === "File" ? null : <span className="ws-spacer" />}
            {ribbon === "Draw" && (
              <>
                {[pens, markers].map((colors) =>
                  Object.entries(colors).map(([name, color]) => (
                    <button
                      type="button"
                      key={color}
                      className="sl-pen"
                      style={{ background: color }}
                      aria-label={(colors === pens ? "Pen: " : "Highlighter: ") + name}
                      onClick={() => {
                        if (colors === pens) {
                          tint(color);
                          draw("Pen");
                        } else {
                          highlight(color);
                          draw("Highlighter");
                        }
                      }}
                    />
                  )),
                )}
                <Menu
                  label="Thickness"
                  trigger="Thickness⌄"
                  items={[1, 2, 3, 5, 8, 14, 20].map((v) => ({
                    label: v + " px",
                    checked: thickness === v,
                    onClick: () => weight(v),
                  }))}
                />
              </>
            )}
            {(ribbon === "Transitions" || ribbon === "Animations") && (
              <>
                <label>
                  Duration
                  <input
                    type="number"
                    aria-label="Duration"
                    min={0}
                    max={60}
                    step={0.1}
                    disabled={ribbon === "Animations" && !item}
                    value={(ribbon === "Animations" ? item : slide)?.duration ?? 0.65}
                    onChange={(e) => {
                      const duration = clamp(+e.target.value, 0, 60);
                      if (ribbon === "Animations") format({ duration });
                      else patch({ duration });
                    }}
                  />
                </label>
                {ribbon === "Transitions" ? (
                  <label>
                    Advance after
                    <input
                      type="number"
                      min={0}
                      max={600}
                      value={slide.advance || 0}
                      onChange={(e) => patch({ advance: clamp(+e.target.value, 0, 600) })}
                    />
                  </label>
                ) : (
                  <label>
                    Delay
                    <input
                      type="number"
                      min={0}
                      disabled={!item}
                      value={item?.delay || 0}
                      onChange={(e) => format({ delay: clamp(+e.target.value, 0, 600) })}
                    />
                  </label>
                )}
              </>
            )}
          </div>
        ))}
    </>
  );
  const side = (
    <aside className="sl-panel ws-column">
      <div className="ws-toolbar">
        <div className="sl-switch">
          {(studio ? ["Inspector", "Comments"] : ["Inspector", "AI chat"]).map((k) => (
            <button type="button" key={k} aria-pressed={k === right} onClick={() => panel(k)}>
              {k === "Inspector" ? <Layers size={14} /> : <Cpu size={14} />}
              {k}
            </button>
          ))}
        </div>
        <Tool
          icon={X}
          className={studio ? "" : "sl-mini"}
          label="Close panel"
          onClick={() => panel("")}
        />
      </div>
      {right === "AI chat" && <div className="sl-id">{slideLabel}</div>}
      {right === "Animations" && (
        <div className="ws-scroll sl-fields">
          <strong>Animations</strong>
          {slide.items
            .filter((o) => o.effect && o.effect !== "None")
            .map((o) => (
              <Button
                key={o.id}
                onClick={() => {
                  select(o.id);
                  tab("Animations");
                }}
              >
                {o.effect} · {o.kind}
              </Button>
            ))}
        </div>
      )}
      {editing && (
        <div className="ws-scroll sl-fields">
          {!item && (
            <>
              <strong>Slide properties</strong>
              <label htmlFor="sl-name">Presentation name</label>
              <input
                id="sl-name"
                className="ws-input"
                value={s.name}
                onChange={(e) => set({ ...s, name: e.target.value })}
              />
            </>
          )}
          <label>
            Background
            <Color name="Slide color" value={slide.fill} onChange={(fill) => patch({ fill })} />
          </label>
          {item ? (
            <>
              <strong>{item.kind.toUpperCase()}</strong>
              {text && (
                <>
                  <textarea
                    aria-label="Object text"
                    value={text.text}
                    onChange={(e) => format({ text: e.target.value })}
                  />
                  <div>{fontRow}</div>
                  <div>
                    <Tool
                      label="Align Left"
                      icon={AlignLeft}
                      active={text.align === "start"}
                      onClick={() => align("start")}
                    />
                    <Tool
                      label="Align Center"
                      icon={AlignCenter}
                      active={text.align === "middle"}
                      onClick={() => align("middle")}
                    />
                    <Tool
                      label="Align Right"
                      icon={AlignRight}
                      active={text.align === "end"}
                      onClick={() => align("end")}
                    />
                  </div>
                </>
              )}
              {(item.data || item.kind === "table") && (
                <Button onClick={() => edit(item)}>Edit data</Button>
              )}
              <div className="sl-dim">
                {(["x", "y", "w", "h", "angle", "opacity", "size"] as const).map((key) => (
                  <label key={key}>
                    {key.toUpperCase()}
                    <input
                      aria-label={key}
                      type="number"
                      className="ws-input"
                      value={Math.round(item[key] ?? (key === "opacity" ? 100 : 0))}
                      onChange={(e) =>
                        format({
                          [key]: clamp(
                            +e.target.value,
                            key === "opacity" ? 0 : ["x", "y", "angle"].includes(key) ? -1280 : 1,
                            key === "opacity" ? 100 : 2400,
                          ),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <label>
                Fill
                <Color name="Fill" value={item.color} onChange={(color) => format({ color })} />
              </label>
              <label>
                Border
                <Color
                  name="Outline"
                  value={item.line || "#000000"}
                  onChange={(line) => format({ line })}
                />
              </label>
              {["Bring to front", "Send to back", "Duplicate object", "Remove object"].map((k) => (
                <Button key={k} onClick={() => command(k)}>
                  {k}
                </Button>
              ))}
            </>
          ) : (
            <Button
              variant="ghost"
              disabled={s.slides.length === 1}
              onClick={() => command("Delete slide")}
            >
              Delete slide
            </Button>
          )}
          <strong>Layers　{slide.items.length}</strong>
          {slide.items.toReversed().map((o) => (
            <div key={o.id} className="sl-layer">
              <Button
                aria-label={
                  "Select layer " + (o.kind === "text" ? o.text.replaceAll("\n", " ") : o.kind)
                }
                variant={item === o ? "primary" : "ghost"}
                onClick={() => select(o.id)}
              >
                {o.kind === "text" ? <Type size={14} /> : <Square size={14} />}
                <span>{o.kind === "text" ? o.text : o.kind}</span>
              </Button>
              {studio && (
                <Tool
                  icon={o.hidden ? EyeOff : Eye}
                  label={(o.hidden ? "Show " : "Hide ") + o.kind}
                  onClick={() => change(o, { hidden: !o.hidden })}
                />
              )}
            </div>
          ))}
        </div>
      )}
      {right === "Comments" && (
        <div className="ws-scroll sl-fields">
          <Button onClick={() => form("New comment")}>New comment</Button>
          {slide.comments.map((c, i) => (
            <div key={marker(c, i)}>
              <p>{c}</p>
              <Button onClick={() => patch({ comments: slide.comments.filter((_, j) => j !== i) })}>
                Resolve
              </Button>
            </div>
          ))}
        </div>
      )}
      {right === "AI chat" && (
        <div className="sl-chat ws-column">
          <div className="ws-scroll">
            <p>
              Create an introduction to Shadcnblocks. Show how teams can build a product and get
              started.
            </p>
            <span>
              The six slides are ready. Choose a shape or a text box to edit. To try a new title,
              send it in quotes and review the suggestion before keeping or discarding it.
            </span>
            {proposal && (
              <article>
                <p>{prompt}</p>
                <b>Proposed headline</b>
                {title ? (
                  <PageArt
                    studio={false}
                    slide={{
                      ...slide,
                      items: slide.items.map((o) => (o === title ? { ...o, text: proposal } : o)),
                    }}
                    n={n + 1}
                  />
                ) : (
                  <p>{proposal}</p>
                )}
                <Button
                  variant="primary"
                  onClick={() => {
                    if (title) change(title, { text: proposal });
                    else add(piece("text", 65, 80, 1100, 130, proposal, "#19191d", 56));
                    propose("");
                  }}
                >
                  Keep changes
                </Button>{" "}
                <Button onClick={() => propose("")}>Discard</Button>
              </article>
            )}
          </div>
          <Button disabled={!!proposal} onClick={() => suggestion("")}>
            Tighten the headline
          </Button>
          <div>
            <textarea
              placeholder="What would you change?"
              aria-label="Ask about this slide"
              disabled={!!proposal}
              value={assistant}
              onChange={(e) => ask(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  suggestion(assistant);
                }
              }}
            />
            <div>
              {slideLabel}
              <Button
                variant="primary"
                aria-label="Send message"
                disabled={!assistant.trim()}
                onClick={() => suggestion(assistant)}
              >
                <ArrowUp size={15} />
              </Button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
  const filmstrip = (
    <div className={sorting ? "sl-sort ws-scroll" : "sl-left ws-column"}>
      {!studio && !sorting && (
        <div className="ws-toolbar">
          Slides　{s.slides.length}
          <span className="ws-spacer" />
          <Tool icon={Plus} label="Add slide" onClick={() => command("Add slide")} />
        </div>
      )}
      <div ref={thumbnails} className="sl-film ws-scroll">
        {s.slides.map((page, i) => (
          <div
            key={page.id}
            className={"sl-thumb " + (page.hidden ? "sl-hidden" : "")}
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const index = Number(e.dataTransfer.getData("text/plain"));
              if (Number.isInteger(index) && s.slides[index]) move(index, i);
            }}
          >
            {studio && (
              <span>
                {i + 1}
                {page.comments.length > 0 ? (
                  <MessageSquare size={12} />
                ) : page.items.some((o) => o.effect) || page.transition !== "None" ? (
                  <Star size={12} />
                ) : null}
              </span>
            )}
            <button
              type="button"
              aria-label={"Select slide " + (i + 1)}
              aria-pressed={i === n}
              onClick={() => {
                choose(i);
                if (sorting) mode("Normal");
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                choose(i);
                open("Slide actions");
              }}
            >
              {view === "Outline View" ? (
                <span>{titleOf(page)}</span>
              ) : (
                <PageArt slide={page} n={i + 1} studio={studio} />
              )}
            </button>
            {(!studio || sorting) && (
              <div>
                <small>
                  {i + 1} · {titleOf(page)}
                </small>
                {i === n && (
                  <>
                    <Tool
                      icon={ArrowUp}
                      label="Move slide up"
                      disabled={!i}
                      onClick={() => move(i, i - 1)}
                    />
                    <Tool
                      icon={ArrowDown}
                      label="Move slide down"
                      disabled={i === s.slides.length - 1}
                      onClick={() => move(i, i + 1)}
                    />
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
  const presentation = (
    <Button variant={studio ? "outline" : "primary"} onClick={() => play()}>
      {studio ? <Presentation size={15} /> : <Play size={15} />}Present
    </Button>
  );
  const exportMenu = (
    <span className={"sl-export" + (studio ? " sl-primary" : "")}>
      <Menu
        label="Export"
        trigger={
          <>
            <Download size={15} />
            Export{studio && <ChevronDown size={13} />}
          </>
        }
        items={(studio
          ? [
              "PowerPoint (.pptx)",
              "Slide studio deck (.deck.json)",
              "Current slide as PNG",
              "PDF (print)",
            ]
          : [
              "PowerPoint (.pptx)",
              "Web presentation (.html)",
              "Slide artwork (.svg)",
              "Current slide as PNG",
              "Slide studio deck (.deck.json)",
              "PDF (print)",
            ]
        ).map((label) => ({ label, onClick: () => output(formats[label]) }))}
      />
    </span>
  );
  const headerActions = studio ? (
    <>
      {presentation}
      <Button variant="ghost" onClick={() => window.print()}>
        <Printer size={16} />
        Print
      </Button>
      {exportMenu}
    </>
  ) : (
    <>
      <Tool icon={Upload} label="Open" onClick={() => upload.current?.click()} />
      {exportMenu}
      {presentation}
    </>
  );
  const read = view === "Reading View";
  const nextPage = active ? visible[visible.indexOf(active) + 1] : undefined;
  const objects = s.slides.flatMap((o) => o.items);
  const bottom = (
    <div className="ws-status sl-status">
      <span>
        {slideLabel} of {s.slides.length}
      </span>
      {hidden > 0 && <span>{hidden} hidden</span>}
      <button type="button" onClick={() => open("Language")}>
        {language}
      </button>
      <span className="ws-spacer" />
      <Button variant="ghost" onClick={() => showNotes(!notes)}>
        <Notebook size={14} />
        Notes
      </Button>
      <Button variant="ghost" onClick={() => command("Comments")}>
        <MessageSquare size={14} />
        Comments
      </Button>
      <span className="ws-divider" />
      <Tool
        icon={PanelLeft}
        label="Normal"
        active={view === "Normal"}
        onClick={() => {
          mode("Normal");
          showLeft(true);
        }}
      />
      <Tool
        icon={Grid2X2}
        label="Slide Sorter"
        active={sorting}
        onClick={() => mode(sorting ? "Normal" : "Slide Sorter")}
      />
      <Tool
        icon={BookOpen}
        label="Reading View"
        active={read}
        onClick={() => mode(read ? "Normal" : "Reading View")}
      />
      <Tool icon={Presentation} label="Slide Show (Shift+F5)" onClick={() => play()} />
      <span className="ws-divider" />
      <Tool icon={Minus} label="Zoom out" onClick={() => command("Zoom out")} />
      <input
        type="range"
        aria-label="Zoom"
        value={Math.round(factor * 100)}
        min={10}
        max={200}
        onChange={(e) => scale(+e.target.value / 100)}
      />
      <Tool icon={Plus} label="Zoom in" onClick={() => command("Zoom in")} />
      {Math.round(factor * 100)}%
      <Tool icon={Maximize} label="Fit slide to current window" onClick={() => scale(0)} />
    </div>
  );
  return (
    <>
      <Header
        icon={Presentation}
        title={studio ? "Slide studio" : s.name}
        subtitle={
          studio ? (
            <input
              value={s.name}
              aria-label="Presentation title"
              onChange={(e) => set({ ...s, name: e.target.value })}
            />
          ) : undefined
        }
        hideHistory={studio}
        undo={undo}
        redo={redo}
        actions={headerActions}
      />
      <div className={"sl-sheet ws-column " + (studio ? "sl-studio" : "sl-basic")}>
        <input
          hidden
          ref={upload}
          type="file"
          accept=".json,.pptx"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f, true);
            e.target.value = "";
          }}
        />
        <input
          hidden
          ref={picture}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f, false);
            e.target.value = "";
          }}
        />
        {studio && !read && ribbonBar}
        <div className="ws-split">
          {(sorting || (left && !read)) && filmstrip}
          {sorting ? (
            <Tool label="Close sorter" icon={X} onClick={() => mode("Normal")} />
          ) : (
            <>
              <div className="ws-column sl-work">
                {!studio && quick}
                <div
                  className="sl-stage ws-scroll"
                  ref={container}
                  onPointerDown={(e) => {
                    if (e.target === container.current) select("");
                  }}
                >
                  <div
                    ref={paper}
                    className={"sl-paper " + (ink ? "sl-ink " : "") + guides.join(" ")}
                    style={{ width: 1280 * factor, height: 720 * factor }}
                    onPointerDown={down}
                    onPointerMove={shift}
                    onPointerUp={drop}
                    onPointerCancel={() => {
                      source.current = null;
                      drag(undefined);
                    }}
                  >
                    <PageArt
                      slide={frame}
                      key={preview}
                      play={preview > 0}
                      studio={studio}
                      n={n + 1}
                      handlers={read ? undefined : { pick, edit, selected: item?.id }}
                    />
                  </div>
                </div>
                {notes && !read && (
                  <textarea
                    className="sl-notes"
                    aria-label={studio ? "Notes for slide " + (n + 1) : "Speaker notes"}
                    placeholder="Click to add notes"
                    value={slide.notes}
                    onChange={(e) => patch({ notes: e.target.value })}
                  />
                )}
              </div>
              {right && !read && side}
            </>
          )}
          {left && !sorting && !read && (
            <button
              type="button"
              aria-label="Close slides"
              className="sl-shade"
              onClick={() => showLeft(false)}
            />
          )}
        </div>
        {studio && bottom}
        {studio && ribbon === "File" && (
          <div className="sl-backstage ws-scroll">
            <nav>
              {[ArrowLeft, Info, FilePlus, FolderOpen, Save, Printer].map((Icon, i) => {
                const label = ["Back", "Info", "New", "Open", "Save a Copy", "Print"][i];
                return (
                  <Button key={label} variant="ghost" onClick={() => command(label)}>
                    <Icon size={16} />
                    {label}
                  </Button>
                );
              })}
            </nav>
            <section>
              <h2>{s.name}</h2>
              <p>Save a copy to keep a portable version of your work.</p>
              <dl>
                <dt>Slides</dt>
                <dd>
                  {s.slides.length} ({hidden} hidden)
                </dd>
                <dt>Words</dt>
                <dd>
                  {objects
                    .filter((o) => o.kind === "text")
                    .reduce((a, o) => a + o.text.split(/\s+/).filter(Boolean).length, 0)}
                </dd>
                <dt>Pictures, tables, charts</dt>
                <dd>
                  {[
                    objects.filter((o) => o.kind === "image").length,
                    objects.filter((o) => o.kind === "table").length,
                    objects.filter((o) => o.data).length,
                  ].join(", ")}
                </dd>
                <dt>Animations</dt>
                <dd>{objects.filter((o) => o.effect && o.effect !== "None").length}</dd>
                <dt>Comments</dt>
                <dd>{s.slides.flatMap((o) => o.comments).length}</dd>
                <dt>Slide size</dt>
                <dd>13.33″ × 7.5″</dd>
                <dt>Theme</dt>
                <dd>{currentTheme}</dd>
              </dl>
            </section>
          </div>
        )}
      </div>
      {active && (
        <div
          className={"sl-player" + (presenter ? " sl-presenter" : "") + (black ? " sl-black" : "")}
          role="dialog"
          aria-label="Slideshow"
        >
          <div key={active.id} onClick={() => step(1)}>
            <PageArt slide={active} studio={studio} n={player + 1} play />
          </div>
          {presenter && (
            <aside>
              <h3>Next slide</h3>
              {nextPage ? (
                <PageArt slide={nextPage} n={s.slides.indexOf(nextPage) + 1} studio={studio} />
              ) : (
                <p>End of slide show</p>
              )}
              <h3>Speaker notes</h3>
              <p>{active.notes}</p>
            </aside>
          )}
          <nav>
            <Tool icon={ChevronLeft} label="Previous slide" onClick={() => step(-1)} />
            {visible.indexOf(active) + 1} / {visible.length}
            <Tool icon={ChevronRight} label="Next slide" onClick={() => step(1)} />
            {timed && (
              <span>
                {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
              </span>
            )}
            {studio && (
              <>
                <Tool
                  icon={Monitor}
                  label="Presenter view"
                  active={presenter}
                  onClick={() => {
                    setPresenter(!presenter);
                    if (!timed) tick(0);
                  }}
                />
                <Tool
                  icon={Square}
                  label="Black Screen"
                  active={black}
                  onClick={() => blackout(!black)}
                />
              </>
            )}
            <Tool
              icon={X}
              label={studio ? "End Slide Show" : "End presentation"}
              onClick={closePlayer}
            />
          </nav>
        </div>
      )}
      <Modal
        open={!!dialog}
        title={dialog}
        onClose={() => open("")}
        footer={
          (formKeys.has(dialog) || dialog === "Reset deck") && (
            <>
              <Button onClick={() => open("")}>Cancel</Button>
              <Button variant="primary" onClick={submit}>
                {dialog === "Reset deck" ? "Reset" : "Apply"}
              </Button>
            </>
          )
        }
      >
        <div className="sl-fields">
          {dialog === "Export" &&
            Object.keys(formats).map((name) => (
              <Button key={name} onClick={() => output(formats[name])}>
                {name}
              </Button>
            ))}
          {dialog === "Insert Table" && (
            <div className="sl-table">
              {Array.from({ length: 80 }, (_, i) => [(i % 10) + 1, Math.floor(i / 10) + 1]).map(
                ([cols, rows]) => (
                  <button
                    type="button"
                    key={cols + "x" + rows}
                    aria-label={cols + " by " + rows + " table"}
                    title={cols + " × " + rows}
                    onClick={() => {
                      add(
                        piece(
                          "table",
                          160,
                          160,
                          960,
                          rows * 45,
                          Array.from({ length: rows }, (_, r) =>
                            Array.from({ length: cols }, (_cell, c) =>
                              r ? " " : "Col " + (c + 1),
                            ).join("|"),
                          ).join("\n"),
                          "#26374c",
                          20,
                        ),
                      );
                      open("");
                    }}
                  />
                ),
              )}
            </div>
          )}
          {dialog === "Zoom" &&
            [25, 50, 75, 100, 125, 150, 200].map((v) => (
              <Button
                key={v}
                onClick={() => {
                  scale(v / 100);
                  open("");
                }}
              >
                {v}%
              </Button>
            ))}
          {dialog === "Keyboard Shortcuts" && (
            <p>
              Ctrl + M　New slide
              <br />
              Ctrl + D　Duplicate
              <br />
              Ctrl + B / I / U　Format text
              <br />
              Ctrl + F / H　Find / Replace
              <br />
              F5　From beginning
              <br />
              Shift + F5　From current slide
              <br />
              B　Black screen
              <br />
              Esc　End slide show
            </p>
          )}
          {dialog === "Slide actions" &&
            actions.map((name) => (
              <Button
                key={name}
                onClick={() => {
                  command(name);
                  open("");
                }}
              >
                {name}
              </Button>
            ))}
          {dialog === "Language" &&
            [
              "English (United States)",
              "English (United Kingdom)",
              "中文 (简体)",
              "Deutsch",
              "Français",
            ].map((name) => (
              <Button
                key={name}
                onClick={() => {
                  lang(name);
                  open("");
                }}
              >
                {name}
              </Button>
            ))}
          {dialog === "Reset deck" && (
            <p>Restore the original deck and discard the current edits?</p>
          )}
          {["Background", "Ink color"].includes(dialog) && (
            <div>
              {palette.map((c) => (
                <button
                  type="button"
                  key={c}
                  aria-label={c}
                  style={{
                    width: 38,
                    height: 38,
                    margin: 4,
                    borderRadius: 8,
                    background: c,
                    border: "1px solid var(--border)",
                  }}
                  onClick={() => {
                    if (dialog === "Background") patch({ fill: c });
                    else tint(c);
                    open("");
                  }}
                />
              ))}
            </div>
          )}
          {dialog === "Edit chart" && (
            <>
              <input
                aria-label="Chart title"
                className="ws-input"
                value={second}
                onChange={(e) => extra(e.target.value)}
              />
              <p>One category per line. Separate the label and the values with commas.</p>
            </>
          )}
          {formKeys.has(dialog) && (
            <textarea aria-label={dialog} value={field} onChange={(e) => write(e.target.value)} />
          )}
          {dialog === "Replace" && (
            <input
              aria-label="Replacement"
              className="ws-input"
              value={second}
              onChange={(e) => extra(e.target.value)}
            />
          )}
        </div>
      </Modal>
      <div className="sl-print" ref={printing} aria-hidden="true">
        {s.slides.map((p, i) => (
          <div key={p.id} hidden={p.hidden}>
            <PageArt studio={studio} n={i + 1} slide={p} />
          </div>
        ))}
      </div>
    </>
  );
}
