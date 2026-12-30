import {
  ExportPanel,
  SignaturePanel,
  ExtraToolbox,
  Organize,
  StylePanel,
  StampMenu,
} from "./legal-extras";
import type { Format } from "./legal-output";
import { Library } from "./legal-library";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  AlignLeft,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Crop,
  Download,
  Ellipsis,
  FilePlus2,
  FileText,
  Grid2x2,
  Info,
  Keyboard,
  Layers,
  Maximize,
  MessageSquare,
  Minus,
  MousePointer2,
  PanelLeft,
  PanelRight,
  Paperclip,
  PenLine,
  Plus,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  Search,
  Send,
  Signature,
  Trash2,
  Type,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import { Header, Button, Tool, Modal, Menu, useHistory, notify, download } from "../ui";
import {
  blank,
  defaults,
  fields,
  PrintedPage,
  size,
  tools,
  type Mark,
  type Paper,
  type Person,
  type Point,
  type Project,
  type ToolName,
} from "./legal-content";

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const initials = (p: Person) =>
  p.name
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
function makeMark(
  kind: ToolName,
  where: Point,
  color: string,
  person?: Person,
  owner?: number,
): Mark {
  let w = 124,
    h = 24;
  if (kind === "Signature") {
    w = 168;
    h = 42;
  }
  if (kind === "Initials") {
    w = 44;
    h = 21;
  }
  if (["Comment", "Checkbox"].includes(kind)) w = h = 24;
  if (["Rectangle", "Ellipse"].includes(kind)) h = 72;
  if (kind === "Highlight") h = 16;
  const text =
    kind === "Initials" && person
      ? initials(person)
      : kind === "Stamp"
        ? "APPROVED"
        : kind === "Comment"
          ? ""
          : kind;
  return {
    id: crypto.randomUUID(),
    ...where,
    w,
    h,
    color: person?.color ?? (kind === "Comment" ? "#f59e0b" : color),
    kind,
    text,
    owner,
    required: !!person,
  };
}
function usePaper(slug: string) {
  const agreement = slug === "agreement-preparation";
  const book = slug === "pdf-workbench";
  const pdf = !agreement && !book;
  const { w, h } = size(book);
  const seed = useMemo(() => defaults(agreement, book), [agreement, book]);
  const history = useHistory(seed);
  const { state, set, save } = history;
  const { pages, people } = state;
  const [index, setIndex] = useState(0);
  const n = Math.min(index, pages.length - 1);
  const p = pages[n];
  const [recipient, setRecipient] = useState(0);
  const who = Math.min(recipient, people.length - 1);
  const person = people[who];
  const [zoom, setZoom] = useState(book ? 88 : pdf ? 105 : 100);
  const [tool, setTool] = useState<ToolName>("Select");
  const [color, setColor] = useState("#1e293b");
  const [selected, select] = useState("");
  const [dialog, open] = useState("");
  const [left, setLeft] = useState(window.innerWidth > 1000);
  const [right, setRight] = useState(!book && window.innerWidth > 1000);
  const [panel, setPanel] = useState(agreement ? "Prepare" : "Details");
  const [outline, setOutline] = useState(false);
  const [category, setCategory] = useState("All tools");
  const [query, setQuery] = useState("");
  const [find, setFind] = useState(false);
  const [upload, setUpload] = useState<"page" | "image" | "project" | "pdf">("page");
  const file = useRef<HTMLInputElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const mark = p.marks.find((m) => m.id === selected);
  const annotations = pages.flatMap((page, i) => page.marks.map((m) => ({ m, i })));
  const comments = annotations.filter(({ m }) => m.kind === "Comment");
  const assigned = annotations.filter(({ m }) => m.owner !== undefined);
  const missing = people.filter(
    (user, i) => user.role !== "Gets a copy" && !assigned.some(({ m }) => m.owner === i),
  );
  const ready = !missing.length && assigned.length > 0;
  const [view, layout] = useState("Continuous pages");
  const [whole, all] = useState(false);
  const [stroke, changeStroke] = useState(2);
  const [font, fontSize] = useState(14);
  const [output, format] = useState<Format>("PDF");
  const [range, extract] = useState("");
  const [library, browse] = useState(false);
  const after = useRef<number | undefined>(undefined);
  const locked = agreement && state.sent;
  function setPanelForReview() {
    setPanel("Activity");
    setTool("Select");
  }
  function outputDialog(value: Format = "PDF", selection = "") {
    format(value);
    extract(selection);
    open("Export PDF");
  }

  function addMark(kind: ToolName, text: string, done = false) {
    const object = makeMark(kind, { x: w / 2 - 68, y: h / 2 - 16 }, color);
    insert({ ...object, done, text, stroke, font });
  }
  function numbers(text?: string) {
    const intent = text ? "watermark" : "number";
    const next = pages.map((page, i) => {
      const marks = page.marks.filter((m) => m.intent !== intent);
      const box = text
        ? { x: 30, y: h / 2 - 34, w: w - 60, h: 68 }
        : { x: w / 2 - 45, y: h - 36, w: 90, h: 24 };
      marks.push({
        ...box,
        id: crypto.randomUUID(),
        kind: "Text",
        intent,
        color: "#454545",
        text: text || String(i + 1) + " / " + pages.length,
        font: text ? 48 : 12,
      });
      return Object.assign({}, page, { marks });
    });
    update({ pages: next }, text ? "Watermark applied" : "Numbered pages");
  }
  function pageNumbers() {
    numbers();
  }
  function selectedObjects() {
    return p.marks.filter((item) => whole || item === mark);
  }
  function arrange(front: boolean) {
    const others = p.marks.filter((item) => !whole && item !== mark);
    patch({ marks: front ? [...others, ...selectedObjects()] : [...selectedObjects(), ...others] });
  }
  function selectAll() {
    all(true);
    select(p.marks[0]?.id || "");
  }
  function insertPages(i: number) {
    after.current = i + 1;
    pickFile("page", true);
  }
  function update(changes: Partial<Project>, note?: string) {
    if (locked && (changes.pages || changes.people)) {
      notify("Fields are locked after sending");
      return;
    }
    set((prev) => ({
      ...prev,
      ...changes,
      activity: note ? [note, ...prev.activity].slice(0, 60) : prev.activity,
    }));
  }
  function patch(changes: Partial<Paper>, i = n, note?: string) {
    update({ pages: pages.map((v, pos) => (pos === i ? { ...v, ...changes } : v)) }, note);
  }
  function navigate(i: number) {
    i = clamp(i, 0, (stack.current?.children.length ?? pages.length) - 1);
    setIndex(i);
    select("");
    all(false);
    const el = stack.current?.children[i] as HTMLElement | undefined;
    if (el && stack.current && view !== "Single page")
      stack.current.scrollTop = el.offsetTop - (agreement ? 28 : book ? 18 : 6);
  }
  function toggleLeft() {
    if (!left && window.innerWidth <= 1000) setRight(false);
    setLeft(!left);
  }
  function inspector(section: string, allowClose = false) {
    setRight(!allowClose || !right || panel !== section);
    setPanel(section);
    if (window.innerWidth <= 1000) setLeft(false);
  }
  function fit(toHeight = false) {
    if (!stack.current) return;
    const { clientWidth, clientHeight } = stack.current;
    const width = p.turn % 2 ? h : w;
    const height = p.turn % 2 ? w : h;
    setZoom(
      clamp(
        Math.floor(
          Math.min((clientWidth - 28) / width, toHeight ? (clientHeight - 40) / height : 4) * 100,
        ),
        20,
        400,
      ),
    );
  }
  useEffect(() => {
    if (window.innerWidth <= 1000 && stack.current)
      setZoom(clamp(Math.floor(((stack.current.clientWidth - 28) * 100) / w), 20, 100));
  }, [w]);
  function pageAction(action: string, i = n) {
    const next = pages.slice();
    const at = next[i];
    let target = i;
    if (action === "Duplicate" || action === "Add page") {
      target = i + 1;
      next.splice(
        target,
        0,
        action === "Add page"
          ? blank()
          : {
              ...at,
              id: crypto.randomUUID(),
              marks: at.marks.map((m) => ({ ...m, id: crypto.randomUUID() })),
            },
      );
    } else if (action === "Delete") {
      if (pages.length <= 1) return;
      next.splice(i, 1);
      target = Math.min(i, next.length - 1);
    } else if (action === "Move up" || action === "Move down") {
      target = clamp(i + (action === "Move up" ? -1 : 1), 0, pages.length - 1);
      next.splice(i, 1);
      next.splice(target, 0, at);
    } else if (action === "Rotate left" || action === "Rotate right") {
      next[i] = { ...at, turn: (at.turn + (action === "Rotate left" ? 3 : 1)) % 4 };
    }
    update({ pages: next }, action + " · Page " + (target + 1));
    requestAnimationFrame(() => navigate(target));
  }
  function pageItems(i = n) {
    return [
      { label: "Rotate right", onClick: () => pageAction("Rotate right", i) },
      { label: "Rotate left", onClick: () => pageAction("Rotate left", i) },
      {
        label: "Crop…",
        onClick: () => {
          navigate(i);
          choose("Crop page");
        },
      },
      {
        label: "Remove crop",
        disabled: !pages[i].crop,
        onClick: () => patch({ crop: undefined }, i),
      },
      { label: "Insert blank page after", onClick: () => pageAction("Add page", i) },
      { label: "Insert PDF after…", onClick: () => insertPages(i) },
      { label: "Duplicate", onClick: () => pageAction("Duplicate", i) },
      { label: "Move up", disabled: i === 0, onClick: () => pageAction("Move up", i) },
      {
        label: "Move down",
        disabled: i >= pages.length - 1,
        onClick: () => pageAction("Move down", i),
      },
      {
        label: pages[i].bookmark ? "Remove bookmark" : "Add bookmark",
        onClick: () => patch({ bookmark: !pages[i].bookmark }, i),
      },
      { label: "Extract as PDF", onClick: () => outputDialog("PDF", String(i + 1)) },
      {
        label: "Delete page",
        disabled: pages.length === 1,
        onClick: () => pageAction("Delete", i),
      },
    ];
  }
  function changeView(value: string) {
    layout(value);
    requestAnimationFrame(() => {
      if (value === "Two-page view" && stack.current)
        setZoom(clamp(Math.floor(((stack.current.clientWidth - 60) / w) * 50), 20, 200));
      else fit(value === "Single page");
      navigate(n);
    });
  }
  function insert(m: Mark, i = n) {
    if (locked) return;
    all(false);
    m = { stroke, font, ...m, x: clamp(m.x, 0, w - m.w), y: clamp(m.y, 0, h - m.h) };
    patch({ marks: [...pages[i].marks, m] }, i, "Added " + m.kind + " · Page " + (i + 1));
    select(m.id);
    setIndex(i);
    setTool("Select");
  }
  function changeMark(change: Partial<Mark>) {
    if (!mark) return;
    const updated = { ...mark, ...change };
    updated.x = clamp(updated.x, 0, w - updated.w);
    updated.y = clamp(updated.y, 0, h - updated.h);
    patch({ marks: p.marks.map((m) => (m.id === selected ? updated : m)) });
  }
  function remove() {
    patch(
      { marks: whole ? [] : p.marks.filter((m) => m.id !== selected) },
      n,
      "Removed " + mark?.kind,
    );
    select("");
  }
  function duplicate() {
    if (!mark) return;
    const copies = selectedObjects().map((m) =>
      Object.assign({}, m, {
        id: crypto.randomUUID(),
        x: Math.min(w - m.w, m.x + 12),
        y: Math.min(h - m.h, m.y + 28),
      }),
    );
    patch({ marks: [...p.marks, ...copies] });
    all(false);
    select(copies[0].id);
  }
  function choose(kind: ToolName) {
    all(false);
    if (locked) return;
    if (!agreement && kind === "Signature" && !book) {
      open("Add a signature");
      return;
    }
    if (kind === "Stamp") {
      open("Custom stamp");
      return;
    }

    if (kind === "Image") {
      pickFile("image");
      return;
    }
    select("");
    setTool(kind);
    if (window.innerWidth <= 1000 && kind !== "Select") {
      setLeft(false);
      setRight(false);
    }
  }
  function addField(kind: ToolName) {
    if (locked) return;
    const occupied = p.marks.map((m) => m.y);
    let y = 110;
    while (occupied.some((v) => Math.abs(v - y) < 36) && y < h - 90) y += 44;
    const added = makeMark(kind, { x: 64, y }, color, person, who);
    insert(added);
    navigate(n);
    select(added.id);
  }
  function findText(term = query) {
    const value = term.trim().toLowerCase();
    if (!value) return;
    const matches = pages
      .map((page, i) => {
        const body = stack.current?.children[i]?.querySelector(".lg-page")?.textContent ?? "";
        return [page.title, page.summary, body, ...page.marks.map((m) => m.text)]
          .join(" ")
          .toLowerCase()
          .includes(value)
          ? i
          : -1;
      })
      .filter((i) => i >= 0);
    if (!matches.length) {
      notify("No matching pages");
      return;
    }
    const next = matches.find((i) => i > n) ?? matches[0];
    navigate(next);
    notify(
      matches.length +
        " matching page" +
        (matches.length === 1 ? "" : "s") +
        " · Page " +
        (next + 1),
    );
  }
  function startFind() {
    setFind(true);
    requestAnimationFrame(() => search.current?.focus());
  }
  function exportProject() {
    save();
    download(
      state.title + ".json",
      JSON.stringify({ ...state, shelf: undefined }, null, 2),
      "application/json",
    );
  }
  function pickFile(type: typeof upload, place = false) {
    if (!place) after.current = undefined;
    setUpload(type);
    requestAnimationFrame(() => file.current?.click());
  }
  async function importFile(input: File) {
    if (upload === "pdf" || (upload === "page" && input.type === "application/pdf")) {
      if (input.size > 12000000) {
        notify("Choose a PDF under 12 MB.");
        return;
      }
      notify("Opening local PDF…");
      try {
        const { importPdf } = await import("./legal-import");
        const imported = await importPdf(input);
        if (upload === "pdf") {
          const old = Object.assign({}, state, { shelf: undefined });
          set({
            ...seed,
            ...(book
              ? {
                  shelf: {
                    docs: [old, ...(state.shelf?.docs || [])],
                    templates: [],
                    contacts: [],
                    profile: state.author,
                  },
                  documentId: crypto.randomUUID(),
                }
              : {}),
            title: input.name.replace(/\.pdf$/i, ""),
            pages: imported,
            activity: ["Opened " + input.name],
          });
          navigate(0);
        } else {
          const next = pages.slice();
          const at = after.current ?? pages.length;
          next.splice(at, 0, ...imported);
          update({ pages: next }, "Added " + input.name);
          requestAnimationFrame(() => navigate(at));
        }
        open("");
        browse(false);
        notify(imported.length + " PDF pages ready for annotation");
      } catch (error) {
        notify(
          error instanceof RangeError
            ? error.message
            : "Could not open this PDF. Choose an unencrypted document.",
        );
      }
      return;
    }
    if (input.size > 2500000) {
      notify("Choose a file smaller than 2.5 MB for local storage.");
      return;
    }
    if (upload === "project") {
      try {
        const data: Project = JSON.parse(await input.text());
        if (
          !data.people?.length ||
          !Array.isArray(data.activity) ||
          !data.pages?.length ||
          typeof data.title !== "string" ||
          data.pages.some(
            (v) =>
              (v.image !== undefined && !/^data:image\/(?:png|webp|jpeg);base64,/.test(v.image)) ||
              !Number.isInteger(v.turn) ||
              v.turn < 0 ||
              v.turn > 3 ||
              !Number.isInteger(v.layout) ||
              v.layout < -1 ||
              v.layout >= seed.pages.length ||
              !Array.isArray(v.marks) ||
              v.marks.some(
                (m) =>
                  !Object.hasOwn(tools, m.kind) ||
                  (m.kind === "Image" && !/^data:image\/(?:png|webp|jpeg);base64,/.test(m.text)) ||
                  ![m.x, m.y, m.w, m.h].every(Number.isFinite) ||
                  m.w <= 0 ||
                  m.h <= 0 ||
                  typeof m.text !== "string" ||
                  (m.owner !== undefined && !data.people[m.owner]),
              ),
          ) ||
          data.people.some((v) => typeof v.name !== "string")
        )
          throw Error();
        set({ ...data, shelf: state.shelf });
        navigate(0);
        browse(false);
        notify("Project opened");
      } catch {
        notify("Choose an editable workspace JSON exported from this editor.");
      }
      return;
    }
    if (!["image/png", "image/jpeg", "image/webp"].includes(input.type)) {
      notify("Choose a PNG, JPG or WebP image.");
      return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (upload === "image") {
        insert({
          ...makeMark("Image", { x: 60, y: 90 }, color),
          text: String(reader.result),
          w: 225,
          h: 150,
        });
      } else {
        update(
          { pages: [...pages, { ...blank(), image: String(reader.result), title: input.name }] },
          "Attached " + input.name,
        );
        requestAnimationFrame(() => navigate(pages.length));
      }
      open("");
    });
    reader.readAsDataURL(input);
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        library ||
        dialog ||
        (e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable=true]")
      )
        return;
      if (e.ctrlKey || e.metaKey) {
        const k = e.key.toLowerCase();
        const shortcuts: Record<string, () => void> = {
          o: () => pickFile("pdf"),
          s: () => (agreement ? save() : exportProject()),
          e: () => outputDialog(),
          b: toggleLeft,
          i: () => setRight(!right),
          a: selectAll,
          "+": () => setZoom(Math.min(400, zoom + 10)),
          "=": () => setZoom(Math.min(400, zoom + 10)),
          "-": () => setZoom(Math.max(20, zoom - 10)),
          "0": () => fit(),
        };
        if (book) shortcuts.n = () => open("Create a PDF");
        if (shortcuts[k] && !(k === "e" && !e.shiftKey)) {
          e.preventDefault();
          shortcuts[k]();
          return;
        }
      } else if (!agreement) {
        const hot: Record<string, ToolName> = {
          t: "Text",
          c: "Comment",
          i: "Image",
          s: "Signature",
          f: "Text field",
          x: "Checkbox",
          k: "Crop page",
          v: "Select",
          h: "Pan",
        };
        const next = hot[e.key.toLowerCase()];
        if (next) {
          e.preventDefault();
          choose(next);
          return;
        }
        if (e.key === "?") {
          e.preventDefault();
          open("Keyboard shortcuts");
          return;
        }
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "f") {
        e.preventDefault();
        startFind();
        return;
      }
      if (e.key === "Escape") {
        setTool("Select");
        all(false);
        select("");
        setFind(false);
      }
      if (e.key === "PageDown" || e.key === "PageUp") {
        e.preventDefault();
        navigate(n + (e.key === "PageDown" ? 1 : -1));
      }
      if (!mark || locked) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "d") {
        e.preventDefault();
        duplicate();
      }
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const k = e.shiftKey ? 10 : 1;
        changeMark({
          x: mark.x + (e.key === "ArrowLeft" ? -k : e.key === "ArrowRight" ? k : 0),
          y: mark.y + (e.key === "ArrowUp" ? -k : e.key === "ArrowDown" ? k : 0),
        });
      }
    }
    window.addEventListener("keydown", keys, true);
    return () => window.removeEventListener("keydown", keys, true);
  });
  return {
    setPanelForReview,
    view,
    changeView,
    whole,
    all,
    selectAll,
    locked,
    arrange,
    stroke,
    width: changeStroke,
    font,
    fontSize,
    numbers,
    pageNumbers,
    addMark,
    output,
    range,
    outputDialog,
    print: () => window.print(),
    library,
    browse,
    agreement,
    pdf,
    book,
    seed,
    history,
    state,
    update,
    pages,
    people,
    p,
    n,
    person,
    who,
    setRecipient,
    zoom,
    setZoom,
    tool,
    choose,
    color,
    setColor,
    selected,
    select,
    dialog,
    open,
    left,
    toggleLeft,
    right,
    setRight,
    panel,
    inspector,
    outline,
    setOutline,
    category,
    setCategory,
    query,
    setQuery,
    find,
    setFind,
    upload,
    file,
    stack,
    search,
    mark,
    annotations,
    comments,
    assigned,
    missing,
    ready,
    patch,
    navigate,
    fit,
    pageAction,
    pageItems,
    insert,
    changeMark,
    remove,
    duplicate,
    addField,
    findText,
    startFind,
    exportProject,
    pickFile,
    importFile,
    setIndex,
    w,
    h,
  };
}
const Editor = createContext<ReturnType<typeof usePaper> | null>(null);
export function useEditor() {
  return useContext(Editor)!;
}

export function PaperEditor({ slug }: { slug: string }) {
  const editor = usePaper(slug);
  const {
    agreement,
    book,
    pdf,
    file,
    upload,
    importFile,
    left,
    right,
    stack,
    pages,
    n,
    setIndex,
    zoom,
    panel,
    setRight,
    select,
    mark,
    open,
  } = editor;
  return (
    <Editor.Provider value={editor}>
      {!editor.library && <PaperHeader />}
      <div
        className={"lg-editor ws-column " + (agreement ? "lg-prep" : book ? "lg-book" : "lg-pdf")}
      >
        <input
          ref={file}
          hidden
          type="file"
          accept={
            {
              project: ".json",
              pdf: "application/pdf",
              page: "image/png,image/jpeg,image/webp,application/pdf",
              image: "image/png,image/jpeg,image/webp",
            }[upload]
          }
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importFile(f);
            e.target.value = "";
          }}
        />
        {editor.library ? (
          <Library />
        ) : (
          <div className="ws-split lg-main" data-locked={editor.locked}>
            {left && (book ? <BookTools /> : <Thumbnails />)}
            {book && <ToolStrip />}
            <div className="lg-center ws-column">
              {pdf && <ToolStrip />}
              <div
                className="lg-stack ws-scroll"
                data-view={editor.view}
                ref={stack}
                onScroll={(e) => {
                  if (editor.view !== "Continuous pages") return;
                  const el = e.currentTarget;
                  const y = el.scrollTop + el.clientHeight * 0.46;
                  const i = Array.from(el.children).findIndex((node) => {
                    const page = node as HTMLElement;
                    return page.offsetTop + page.offsetHeight >= y;
                  });
                  if (i >= 0 && i !== n) {
                    setIndex(i);
                    select("");
                  }
                }}
              >
                {pages.map((p, i) => (
                  <PageFrame key={p.id} p={p} i={i} zoom={zoom} />
                ))}
              </div>
              {pdf && (
                <div className="lg-floating lg-row">
                  <PageControls />
                  <span className="ws-divider" />
                  <Zoom />
                </div>
              )}
              {mark && !editor.locked && (
                <div className="lg-popover lg-row">
                  <Button variant="ghost" onClick={() => open("Object properties")}>
                    {mark.kind}
                  </Button>
                  <Tool icon={Copy} label="Duplicate" onClick={editor.duplicate} />
                  <Tool icon={Trash2} label="Delete" onClick={editor.remove} />
                  <Tool icon={X} label="Deselect" onClick={() => select("")} />
                </div>
              )}
            </div>
            {right && (
              <aside className="lg-panel ws-column">
                {book && (
                  <div className="lg-heading">
                    {panel}
                    <span className="ws-spacer" />
                    <Tool icon={X} label="Close panel" onClick={() => setRight(false)} />
                  </div>
                )}
                {agreement ? <Prepare /> : panel === "Thumbnails" ? <Thumbnails /> : <Inspector />}
              </aside>
            )}
            {book && <BookRail />}
          </div>
        )}
        {!agreement && !editor.library && <Status />}
      </div>
      <Dialogs />
    </Editor.Provider>
  );
}
function PaperHeader() {
  const e = useEditor();
  const { history, book, agreement, state, open, toggleLeft, right, setRight } = e;
  const { dirty, save } = history;
  const openProject = { label: "Open project…", onClick: () => e.pickFile("project") };
  const openPdf = { label: "Open PDF", shortcut: "Ctrl O", onClick: () => e.pickFile("pdf") };
  const pageViews = ["Continuous pages", "Single page", "Two-page view"].map((label) => ({
    label,
    checked: e.view === label,
    onClick: () => e.changeView(label),
  }));
  const fileMenu = book
    ? [
        { label: "Document library", onClick: () => e.browse(true) },
        { label: "Close document", onClick: () => e.browse(true) },
        { ...openPdf, label: "Open…" },
        { label: "New PDF", onClick: () => open("Create a PDF"), shortcut: "Ctrl N" },
        { label: "Save workspace", onClick: e.exportProject, shortcut: "Ctrl S" },
        { label: "Export PDF…", onClick: () => e.outputDialog() },
        { label: "Print…", onClick: e.print, shortcut: "Ctrl P" },
        ...pageViews,
        { label: "Fit to width", onClick: () => e.fit() },
        { label: "About and keyboard shortcuts", onClick: () => open("Keyboard shortcuts") },
      ]
    : [
        openPdf,
        { label: "Add pages from a PDF…", onClick: () => e.pickFile("page") },
        { label: "Start over", onClick: () => open("Start over") },
        openProject,
        { label: "Save project", onClick: e.exportProject, shortcut: "Ctrl S" },
        { label: "Export…", onClick: () => e.outputDialog(), shortcut: "Shift Ctrl E" },
        { label: "Properties…", onClick: () => open("Document properties") },
      ];
  const menus = [
    { name: "File", items: fileMenu },
    {
      name: "Edit",
      items: [
        {
          label: "Undo",
          disabled: !history.undo,
          onClick: () => history.undo?.(),
          shortcut: "Ctrl Z",
        },
        {
          label: "Redo",
          disabled: !history.redo,
          onClick: () => history.redo?.(),
          shortcut: "Shift Ctrl Z",
        },
        { label: "Duplicate", disabled: !e.mark, onClick: e.duplicate, shortcut: "Ctrl D" },
        { label: "Delete", disabled: !e.mark, onClick: e.remove, shortcut: "⌫" },
        { label: "Bring to front", disabled: !e.mark, onClick: () => e.arrange(true) },
        { label: "Send to back", disabled: !e.mark, onClick: () => e.arrange(false) },
        {
          label: "Select all on this page",
          onClick: e.selectAll,
          shortcut: "Ctrl A",
          disabled: !e.p.marks.length,
        },
        { label: "Select none", onClick: () => e.choose("Select") },
        { label: "Find", onClick: e.startFind, shortcut: "Ctrl F" },
      ],
    },
    {
      name: "Insert",
      items: [
        ...(
          ["Text", "Comment", "Image", "Signature", "Stamp", "Text field", "Checkbox"] as const
        ).map((label) => ({ label, onClick: () => e.choose(label) })),
        { label: "Page numbers", onClick: e.pageNumbers },
        { label: "Watermark…", onClick: () => open("Watermark") },
        {
          label: "Bookmark this page",
          checked: !!e.p.bookmark,
          onClick: () => e.patch({ bookmark: !e.p.bookmark }),
        },
      ],
    },
    {
      name: "Page",
      items: [
        {
          label: "Previous page",
          onClick: () => e.navigate(e.n - 1),
          disabled: e.n === 0,
          shortcut: "PgUp",
        },
        {
          label: "Next page",
          onClick: () => e.navigate(e.n + 1),
          disabled: e.n === e.pages.length - 1,
          shortcut: "PgDn",
        },
        ...e.pageItems(),
      ],
    },
    {
      name: "View",
      items: [
        { label: "Pages", onClick: () => e.changeView("Continuous pages") },
        { label: "Organize pages", onClick: () => open("Organize pages") },
        {
          label: "Zoom in",
          onClick: () => e.setZoom(Math.min(400, e.zoom + 10)),
          shortcut: "Ctrl +",
        },
        {
          label: "Zoom out",
          onClick: () => e.setZoom(Math.max(20, e.zoom - 10)),
          shortcut: "Ctrl −",
        },
        { label: "Fit width", onClick: () => e.fit(), shortcut: "Ctrl 0" },
        { label: "Fit page", onClick: () => e.fit(true) },
        { label: "Actual size", onClick: () => e.setZoom(100) },
        { label: "Pages and outline", checked: e.left, onClick: toggleLeft, shortcut: "Ctrl B" },
        {
          label: "Details and comments",
          checked: right,
          onClick: () => setRight(!right),
          shortcut: "Ctrl I",
        },
      ],
    },
    {
      name: "Help",
      items: [
        { label: "Keyboard shortcuts", onClick: () => open("Keyboard shortcuts"), shortcut: "?" },
      ],
    },
  ];
  const actions = book ? (
    <Menu trigger={<Ellipsis size={16} />} label="File menu" items={fileMenu} />
  ) : agreement ? null : (
    <>
      <Tool icon={Keyboard} label="Keyboard shortcuts" onClick={() => open("Keyboard shortcuts")} />
      <Tool icon={Download} label="Save project" onClick={e.exportProject} />
    </>
  );
  return (
    <>
      <Header
        icon={FileText}
        undo={history.undo}
        redo={history.redo}
        subtitle={
          agreement ? (
            state.title
          ) : book ? (
            state.title + ".pdf"
          ) : (
            <span className="lg-row lg-filemenu">
              {menus.map((m) => (
                <Menu key={m.name} trigger={m.name} items={m.items} />
              ))}
            </span>
          )
        }
        actions={actions}
        saveLabel={agreement ? "Review & send" : book ? "Export PDF" : "Export"}
        onSave={() => (agreement ? open("Review & send") : e.outputDialog())}
      />
      {agreement && (
        <div className="ws-toolbar lg-prep-top" data-locked={e.locked}>
          <Tool icon={ArrowLeft} label="Back to agreements" onClick={() => e.browse(true)} />
          <Tool icon={PanelLeft} label="Toggle pages" onClick={toggleLeft} />
          <span className="lg-chip">{state.sent ? "Sent locally" : "Draft"}</span>
          <span className="lg-muted">{dirty ? "Unsaved changes" : "Saved"}</span>
          <span className="ws-spacer" />
          <span className="lg-muted">
            Page {e.n + 1} of {e.pages.length}
          </span>
          <span className="ws-spacer" />
          <Zoom />
          <Tool icon={Maximize} label="Fit to width" onClick={() => e.fit()} />
          <Tool icon={Download} label="Download" onClick={() => open("Export PDF")} />
          <Tool icon={Save} label="Save" onClick={save} />
          <Tool icon={PanelRight} label="Toggle panel" onClick={() => setRight(!right)} />
        </div>
      )}
      {book && (
        <div className="ws-toolbar lg-top-tabs">
          <Tool icon={FileText} label="Documents" onClick={() => e.browse(true)} />
          <Tool icon={PanelLeft} label="Tools" onClick={toggleLeft} />
          {["All tools", "Edit", "Convert", "E-Sign"].map((label) => (
            <button
              className="lg-tab"
              key={label}
              aria-pressed={label === e.category && e.left}
              onClick={() => {
                e.setCategory(label);
                if (!e.left) toggleLeft();
              }}
            >
              {label}
            </button>
          ))}
          <span className="ws-spacer" />
          <Find />
        </div>
      )}
    </>
  );
}
function Find() {
  const { search, query, setQuery, findText, setFind } = useEditor();
  return (
    <input
      ref={search}
      className="ws-input lg-search"
      type="search"
      value={query}
      placeholder="Find text in document"
      aria-label="Find text in document"
      onChange={(e) => setQuery(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") findText();
        if (e.key === "Escape") setFind(false);
      }}
    />
  );
}
function Zoom() {
  const { zoom, setZoom, fit } = useEditor();
  return (
    <>
      <Tool
        icon={Minus}
        label="Zoom out"
        disabled={zoom <= 20}
        onClick={() => setZoom(Math.max(20, zoom - 10))}
      />
      <Menu
        trigger={zoom + "%"}
        items={[
          { label: "Fit page", onClick: () => fit(true) },
          { label: "Fit to width", onClick: () => fit() },
          ...[50, 75, 100, 125, 150, 200].map((v) => ({
            label: v + "%",
            onClick: () => setZoom(v),
          })),
        ]}
      />
      <Tool
        icon={Plus}
        label="Zoom in"
        disabled={zoom >= 400}
        onClick={() => setZoom(Math.min(400, zoom + 10))}
      />
    </>
  );
}
function PageControls() {
  const { n, pages, book, navigate } = useEditor();
  return (
    <>
      <Tool
        icon={book ? ChevronUp : ChevronLeft}
        label="Previous page"
        disabled={!n}
        onClick={() => navigate(n - 1)}
      />
      <input
        key={n}
        className="ws-input lg-page-number"
        aria-label="Page number"
        defaultValue={n + 1}
        inputMode="numeric"
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const page = Number.parseInt(e.target.value, 10);
          navigate(Number.isNaN(page) ? n : page - 1);
          e.target.value = String(n + 1);
        }}
      />
      <span className="lg-muted">
        {book ? n + 1 : ""} / {pages.length}
      </span>
      <Tool
        icon={book ? ChevronDown : ChevronRight}
        label="Next page"
        disabled={n + 1 === pages.length}
        onClick={() => navigate(n + 1)}
      />
    </>
  );
}
function Status() {
  const {
    book,
    pages,
    n,
    state,
    annotations,
    zoom,
    setZoom,
    toggleLeft,
    right,
    setRight,
    tool,
    fit,
    open,
  } = useEditor();
  return (
    <div className="ws-status lg-foot">
      {book ? (
        <>
          <span>{tool === "Select" ? "Ready" : tool}</span>
          <div className="ws-spacer" />
          <span>
            {pages.length} pages · {annotations.length} annotations
          </span>
          <Tool icon={Maximize} label="Fit page" onClick={() => fit(true)} />
          <Tool icon={Minus} label="Zoom out" onClick={() => setZoom(Math.max(20, zoom - 10))} />
          <input
            type="range"
            min="20"
            max="400"
            aria-label="Set zoom"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
          <Tool icon={Plus} label="Zoom in" onClick={() => setZoom(Math.min(400, zoom + 10))} />
          <span>{zoom}%</span>
        </>
      ) : (
        <>
          <Tool icon={PanelLeft} label="Pages and outline" onClick={toggleLeft} />
          <button className="lg-file" onClick={() => open("Document properties")}>
            {state.title}.pdf
          </button>
          <span>
            Page {n + 1} of {pages.length} · 8.50 × 11.00 in
          </span>
          <span className="ws-spacer" />
          <span>{zoom}%</span>
          <Tool icon={PanelRight} label="Details and comments" onClick={() => setRight(!right)} />
        </>
      )}
    </div>
  );
}
function ToolStrip() {
  const { book, tool, choose, find, setFind, startFind, open, color } = useEditor();
  const basic: ToolName[] = [
    "Select",
    "Pan",
    "Text",
    "Highlight",
    "Comment",
    "Draw",
    "Rectangle",
    "Ellipse",
    "Line",
    "Text field",
    "Checkbox",
    "Redact",
    "Crop page",
    "Image",
    "Signature",
    "Stamp",
  ];
  const main: ToolName[] = book
    ? ["Select", "Pan", "Highlight", "Comment", "Draw", "Text", "Signature"]
    : basic;
  const more = basic.filter((kind) => !main.includes(kind));
  return (
    <div className={book ? "lg-tools-column" : "lg-tools ws-toolbar"}>
      {find && !book ? (
        <>
          <Find />
          <Tool icon={X} label="Close find" onClick={() => setFind(false)} />
        </>
      ) : (
        <>
          {main.map((kind, i) => (
            <div key={kind} className="lg-row">
              {!book && [2, 6, 9, 13].includes(i) && <span className="ws-divider" />}
              {kind === "Stamp" ? (
                <StampMenu />
              ) : (
                <Tool
                  icon={tools[kind]}
                  label={kind}
                  active={tool === kind}
                  onClick={() => choose(kind)}
                />
              )}
              {!book && kind === "Crop page" && (
                <Menu
                  label="More tools"
                  trigger={<ChevronDown size={12} />}
                  items={["Strikethrough", "Underline", "Arrow", "Measure"].map((name) => ({
                    label: name,
                    onClick: () => choose(name as ToolName),
                  }))}
                />
              )}
            </div>
          ))}
          <span className="ws-divider" />
          {book ? (
            <Menu
              label="More drawing tools"
              trigger={<Ellipsis size={16} />}
              items={more.map((label) => ({ label, onClick: () => choose(label) }))}
            />
          ) : (
            <>
              <button
                type="button"
                className="lg-row"
                aria-label="Style for new marks"
                onClick={() => open("Style for new marks")}
              >
                <span className="lg-color" style={{ background: color }} />
                <ChevronDown size={12} />
              </button>
              <span className="ws-spacer" />
              <Tool icon={Search} label="Find" onClick={startFind} />
            </>
          )}
        </>
      )}
    </div>
  );
}
function BookRail() {
  const { panel, right, inspector, pageAction, fit } = useEditor();
  return (
    <div className="lg-rail">
      {(
        [
          ["Comments", MessageSquare],
          ["Bookmarks", Bookmark],
          ["Thumbnails", Layers],
          ["Properties", Info],
        ] as const
      ).map(([name, icon]) => (
        <Tool
          key={name}
          label={name === "Thumbnails" ? "Page thumbnails" : name}
          icon={icon}
          active={panel === name && right}
          onClick={() => inspector(name, true)}
        />
      ))}
      <span className="ws-spacer" />
      <div className="lg-pager">
        <PageControls />
      </div>
      <span className="ws-divider" />
      <Tool icon={RotateCw} label="Rotate clockwise" onClick={() => pageAction("Rotate right")} />
      <Tool icon={Maximize} label="Fit page" onClick={() => fit(true)} />
    </div>
  );
}
function BookTools() {
  const e = useEditor();
  const { category, toggleLeft, choose, open, inspector, pickFile } = e;
  const actions: [LucideIcon, string, () => void, string][] = [
    [Grid2x2, "Prepare a form", () => choose("Text field"), "E-Sign"],
    [
      MousePointer2,
      "Edit objects",
      () => {
        choose("Select");
        inspector("Properties");
      },
      "Edit",
    ],
    [Type, "Edit original text", () => open("Edit original text"), "Edit"],
    [PenLine, "Edit a PDF", () => choose("Text"), "Edit"],
    [Upload, "Export a PDF", () => open("Export PDF"), "Convert"],
    [Layers, "Organize pages", () => inspector("Thumbnails"), "Edit"],
    [MessageSquare, "Add comments", () => choose("Comment"), "Edit"],
    [Signature, "Fill & sign", () => choose("Signature"), "E-Sign"],
    [FilePlus2, "Create a PDF", () => open("Create a PDF"), "Convert"],
    [Copy, "Combine files", () => pickFile("page"), "Convert"],
    [Crop, "Crop pages", () => choose("Crop page"), "Edit"],
    [Ruler, "Measure distance", () => choose("Measure"), "Edit"],
    [Save, "Save editable workspace", e.exportProject, "Convert"],
    [Search, "Find in document", e.startFind, "Edit"],
    [Paperclip, "Browse attachments", () => open("Attachments"), "Convert"],
  ];
  return (
    <aside className="lg-side lg-book-menu ws-column">
      <div className="lg-heading">
        {category}
        <span className="ws-spacer" />
        <Tool label="Close tools panel" icon={X} onClick={toggleLeft} />
      </div>
      <div className="ws-scroll">
        {actions
          .filter(
            (row) =>
              category === "All tools" ||
              (row[3] === category && !(category === "Convert" && row[1] !== "Browse attachments")),
          )
          .map(([Icon, label, run]) => (
            <div key={label}>
              {label === "Save editable workspace" && <hr />}
              <button onClick={run}>
                <Icon size={16} />
                {label}
              </button>
            </div>
          ))}
        <ExtraToolbox />
      </div>
    </aside>
  );
}

type Gesture = { start: Point; initial: Mark; action: "move" | "draw" | "resize" | "pan" };
function PageFrame({
  p,
  i,
  zoom,
  thumb = false,
}: {
  p: Paper;
  i: number;
  zoom: number;
  thumb?: boolean;
}) {
  const e = useEditor();
  const {
    w,
    h,
    book,
    agreement,
    n,
    choose,
    tool,
    select,
    selected,
    open,
    insert,
    people,
    who,
    person,
    color,
    stack,
    patch,
  } = e;
  const [preview, setPreview] = useState<Mark>();
  const gesture = useRef<Gesture | null>(null);
  const scale = zoom / 100;
  const bounds = p.crop ?? { x: 0, y: 0, w, h };
  const width = p.turn % 2 ? bounds.h : bounds.w;
  const height = p.turn % 2 ? bounds.w : bounds.h;
  const shiftX = [0, bounds.h, bounds.w, 0][p.turn];
  const shiftY = [0, 0, bounds.h, bounds.w][p.turn];
  function pos(el: HTMLElement, cx: number, cy: number) {
    const rect = el.getBoundingClientRect();
    const left = (cx - rect.left) / scale;
    const top = (cy - rect.top) / scale;
    const x = [left, top, w - left, w - top][p.turn];
    const y = [top, h - left, h - top, left][p.turn];
    return { x: Math.round(clamp(x, 0, w - 2)), y: Math.round(clamp(y, 0, h - 2)) };
  }
  function begin(ev: PointerEvent<HTMLDivElement>) {
    if (thumb || ev.button !== 0 || e.locked) return;
    e.all(false);
    ev.currentTarget.setPointerCapture(ev.pointerId);
    const start = pos(ev.currentTarget, ev.clientX, ev.clientY);
    const node = (ev.target as HTMLElement).closest<HTMLElement>("[data-mark]");
    const hit = p.marks.find((m) => m.id === node?.dataset.mark);
    if (tool === "Pan") {
      gesture.current = {
        start: {
          x: ev.clientX + (stack.current?.scrollLeft ?? 0),
          y: ev.clientY + (stack.current?.scrollTop ?? 0),
        },
        initial: makeMark("Pan", start, color),
        action: "pan",
      };
      return;
    }
    e.setIndex(i);
    if (tool === "Select") {
      select(hit?.id ?? "");
      if (hit) {
        const resize = (ev.target as Element).classList.contains("lg-grip");
        gesture.current = { start, initial: hit, action: resize ? "resize" : "move" };
      }
    } else {
      const isField = agreement && fields.includes(tool);
      const initial = makeMark(
        tool,
        start,
        color,
        isField ? person : undefined,
        isField ? who : undefined,
      );
      if (tool === "Draw" || (tool === "Signature" && !agreement)) initial.points = [start];
      gesture.current = { start, initial, action: "draw" };
      setPreview(initial);
    }
  }
  function dragging(ev: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!drag) return;
    const { initial, start, action } = drag;
    if (action === "pan") {
      stack.current?.scrollTo(start.x - ev.clientX, start.y - ev.clientY);
      return;
    }
    const pt = pos(ev.currentTarget, ev.clientX, ev.clientY);
    const dx = pt.x - start.x,
      dy = pt.y - start.y;
    if (Math.abs(dx) + Math.abs(dy) < 3) return;
    if (action === "move") {
      setPreview({
        ...initial,
        x: clamp(initial.x + dx, 0, w - initial.w),
        y: clamp(initial.y + dy, 0, h - initial.h),
      });
    } else if (action === "resize") {
      setPreview({
        ...initial,
        w: clamp(initial.w + dx, 8, w - initial.x),
        h: clamp(initial.h + dy, 6, h - initial.y),
      });
    } else if (initial.points) {
      setPreview((old) => {
        const points = [...(old?.points ?? [start]), pt];
        const x = Math.min(old?.x ?? start.x, pt.x),
          y = Math.min(old?.y ?? start.y, pt.y);
        return {
          ...initial,
          x,
          y,
          w: Math.max(...points.map((q) => q.x)) - x + 2,
          h: Math.max(...points.map((q) => q.y)) - y + 2,
          points,
        };
      });
    } else {
      const line = ["Line", "Measure", "Arrow"].includes(initial.kind);
      setPreview({
        ...initial,
        x: Math.min(start.x, pt.x),
        y: Math.min(start.y, pt.y),
        w: Math.max(2, Math.abs(dx)),
        h: Math.max(2, Math.abs(dy)),
        points: line ? [start, pt] : undefined,
        text: initial.kind === "Measure" ? Math.round(Math.hypot(dx, dy)) + " pt" : initial.text,
      });
    }
  }
  function end() {
    const drag = gesture.current;
    gesture.current = null;
    setPreview(undefined);
    if (!drag || drag.action === "pan") return;
    const m = preview ?? drag.initial;
    if (drag.action === "draw") {
      if (m.kind === "Crop page") {
        if (m.w >= 64 && m.h >= 64) patch({ crop: { x: m.x, y: m.y, w: m.w, h: m.h } }, i);
        else notify("Drag a rectangle at least 64 pt wide and high to crop the page.");
        choose("Select");
      } else {
        insert(m, i);
        if (!agreement && ["Text", "Text field", "Comment", "Stamp"].includes(m.kind))
          open("Object properties");
        if (agreement && m.kind === "Comment") open("Object properties");
      }
    } else if (preview) patch({ marks: p.marks.map((item) => (item.id === m.id ? m : item)) }, i);
  }
  function drop(kind: string, where: Point) {
    if (e.locked || !agreement || !fields.includes(kind as ToolName)) return;
    insert(makeMark(kind as ToolName, where, color, person, who), i);
  }
  const shown =
    preview && !p.marks.some((m) => m.id === preview.id) ? [...p.marks, preview] : p.marks;
  return (
    <div
      className={"lg-frame " + (thumb ? "lg-mini" : "")}
      data-current={n === i}
      style={{ width: width * scale, height: height * scale }}
    >
      <div className="lg-transform" style={{ width, height, transform: "scale(" + scale + ")" }}>
        <div
          className="lg-page"
          data-tool={tool}
          style={{
            width: w,
            height: h,
            transform:
              "translate(" +
              shiftX +
              "px," +
              shiftY +
              "px) rotate(" +
              p.turn * 90 +
              "deg) translate(" +
              -bounds.x +
              "px," +
              -bounds.y +
              "px)",
          }}
          onPointerDown={begin}
          onPointerMove={dragging}
          onPointerUp={end}
          onPointerCancel={() => {
            gesture.current = null;
            setPreview(undefined);
          }}
          onDragOver={(ev) => {
            if (agreement) ev.preventDefault();
          }}
          onDrop={(ev) => {
            ev.preventDefault();
            drop(
              ev.dataTransfer.getData("text/plain"),
              pos(ev.currentTarget, ev.clientX, ev.clientY),
            );
          }}
          onDoubleClick={(ev) => {
            if (thumb || e.locked) return;
            const node = (ev.target as Element).closest<HTMLElement>("[data-mark]");
            if (node) {
              select(node.dataset.mark ?? "");
              open("Object properties");
            } else if (!agreement && p.layout >= 0) open("Edit original text");
          }}
        >
          <PrintedPage p={p} book={book} agreement={agreement} />
          {shown.map((item) => {
            const m = preview?.id === item.id ? preview : item;
            const picked = !thumb && (e.whole || m.id === selected) && n === i;
            const isField = m.owner !== undefined;
            const Icon = tools[m.kind];
            const type = m.kind.toLowerCase().replace(" ", "-");
            const xs = m.points?.map((q) => q.x) ?? [0],
              ys = m.points?.map((q) => q.y) ?? [0];
            const left = Math.min(...xs),
              top = Math.min(...ys);
            const path = m.points && m.points.length > 1;
            const title = isField
              ? people[m.owner!]?.name + " · " + m.text
              : m.kind === "Image"
                ? "Image"
                : m.text;
            return (
              <div
                key={m.id}
                data-mark={m.id}
                className={
                  "lg-markbox " +
                  (isField ? "lg-field" : "lg-" + type) +
                  (picked ? " lg-current" : "")
                }
                title={title}
                style={{
                  left: m.x,
                  top: m.y,
                  width: m.w,
                  height: m.h,
                  color: m.color,
                  opacity: m.intent === "watermark" ? 0.22 : m.done ? 0.5 : 1,
                  transform: m.intent === "watermark" ? "rotate(-36deg)" : undefined,
                  fontSize: !isField && m.font && m.kind !== "Signature" ? m.font : undefined,
                  borderWidth: !isField ? m.stroke : undefined,
                }}
                tabIndex={thumb ? -1 : 0}
                role={thumb ? undefined : "button"}
                aria-label={title}
                onKeyDown={(ev) => {
                  if (!thumb && !e.locked && ev.key === "Enter") {
                    e.setIndex(i);
                    select(m.id);
                    open("Object properties");
                  }
                }}
              >
                {isField ? (
                  <>
                    {m.kind !== "Initials" && <Icon size={12} />}
                    <span>{m.text}</span>
                    {m.kind !== "Initials" && m.required && <i />}
                  </>
                ) : path ? (
                  <>
                    <svg
                      viewBox={
                        "0 0 " + (Math.max(...xs) - left + 2) + " " + (Math.max(...ys) - top + 2)
                      }
                      preserveAspectRatio="none"
                    >
                      <polyline
                        points={m
                          .points!.map((q) => q.x - left + 1 + "," + (q.y - top + 1))
                          .join(" ")}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={m.stroke || 2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {m.kind === "Arrow" && m.points && (
                        <path
                          d="M-9 -4L0 0L-9 4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          transform={
                            "translate(" +
                            (m.points[1].x - left + 1) +
                            " " +
                            (m.points[1].y - top + 1) +
                            ") rotate(" +
                            (Math.atan2(
                              m.points[1].y - m.points[0].y,
                              m.points[1].x - m.points[0].x,
                            ) *
                              180) /
                              Math.PI +
                            ")"
                          }
                        />
                      )}
                    </svg>
                    {m.kind === "Measure" && <b>{m.text}</b>}
                  </>
                ) : m.kind === "Image" ? (
                  <img src={m.text} alt="Inserted" />
                ) : m.kind === "Comment" ? (
                  <AlignLeft size={16} color="#713f12" />
                ) : m.kind === "Link" ? (
                  <span>{m.text}</span>
                ) : m.kind === "Checkbox" ? (
                  m.done ? (
                    <Check size={16} />
                  ) : null
                ) : ["Text", "Text field", "Stamp", "Signature"].includes(m.kind) ? (
                  m.text
                ) : null}
                {picked && <i className="lg-grip" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
function Thumbnails() {
  const {
    agreement,
    outline,
    setOutline,
    state,
    pages,
    n,
    navigate,
    open,
    pageItems,
    w,
    h,
    toggleLeft,
  } = useEditor();
  return (
    <aside className="ws-column lg-side lg-thumbs">
      {agreement ? (
        <div className="lg-heading">
          Pages
          <span className="ws-spacer" />
          <Tool icon={Plus} label="Add document" onClick={() => open("Add document")} />
        </div>
      ) : (
        <div className="lg-heading">
          <button className="lg-tab" aria-pressed={!outline} onClick={() => setOutline(false)}>
            Pages <span>{pages.length}</span>
          </button>
          <button className="lg-tab" aria-pressed={outline} onClick={() => setOutline(true)}>
            Outline
          </button>
        </div>
      )}
      <div className="ws-scroll">
        {agreement && (
          <div className="lg-filehead">
            <span>{state.title}.pdf</span>
            <Tool
              icon={X}
              label={"Remove document " + state.title + ".pdf"}
              onClick={() => open("Remove document")}
            />
          </div>
        )}
        {pages.map((p, i) => (
          <div className="lg-thumbnail" key={p.id}>
            <button
              className={outline ? "lg-outline" : "lg-preview"}
              title={p.title}
              aria-label={"Go to page " + (i + 1) + " of " + state.title + ".pdf"}
              aria-pressed={i === n}
              onClick={() => {
                navigate(i);
                if (window.innerWidth <= 1000) toggleLeft();
              }}
            >
              {outline ? (
                <>
                  {i + 1}. {p.title}
                </>
              ) : (
                <>
                  <PageFrame
                    p={p}
                    i={i}
                    thumb
                    zoom={((agreement ? 139 : 112) * 100) / (p.turn % 2 ? h : w)}
                  />
                  <span>
                    {i + 1}
                    {agreement && <span>{p.marks.length} fields</span>}
                  </span>
                </>
              )}
            </button>
            <div className="lg-page-menu">
              <Menu
                label={"Page " + (i + 1) + " actions"}
                trigger={<Ellipsis size={14} />}
                items={pageItems(i)}
              />
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}
function Inspector() {
  const {
    panel,
    book,
    comments,
    inspector,
    p,
    pages,
    n,
    w,
    h,
    annotations,
    state,
    pageAction,
    choose,
    patch,
    navigate,
    mark,
    select,
    open,
    update,
  } = useEditor();
  return (
    <>
      {!book && (
        <div className="lg-heading">
          <button
            className="lg-tab"
            aria-pressed={panel === "Details"}
            onClick={() => inspector("Details")}
          >
            Details
          </button>
          <button
            className="lg-tab"
            aria-pressed={panel === "Comments"}
            onClick={() => inspector("Comments")}
          >
            Comments <b>{comments.length}</b>
          </button>
        </div>
      )}
      <div className="ws-scroll">
        {panel === "Comments" ? (
          <Comments />
        ) : panel === "Bookmarks" ? (
          <div className="lg-section lg-form">
            <Button onClick={() => patch({ bookmark: !p.bookmark })}>
              <Bookmark size={14} />
              {p.bookmark ? "Remove bookmark" : "Bookmark this page"}
            </Button>
            {pages.map(
              (page, i) =>
                page.bookmark && (
                  <button className="lg-outline" key={page.id} onClick={() => navigate(i)}>
                    {i + 1}. {page.title}
                  </button>
                ),
            )}
          </div>
        ) : (
          <>
            {mark && (
              <div className="lg-section">
                <Button onClick={() => open("Object properties")}>{mark.kind} properties</Button>
              </div>
            )}
            <div className="lg-section">
              <h3>Page {n + 1}</h3>
              <div className="lg-details">
                <span>Size</span>
                <span>
                  {p.crop?.w ?? w} × {p.crop?.h ?? h} pt {!book && <em>· 8.50 × 11.00 in</em>}
                </span>
                <span>From</span>
                <span>{p.layout < 0 ? p.title : state.title + ".pdf, page " + (p.layout + 1)}</span>
                <span>Objects</span>
                <span>{p.marks.length}</span>
              </div>
              <div className="lg-row lg-rotate">
                <Button onClick={() => pageAction("Rotate left")}>
                  <RotateCcw size={14} />
                  Left
                </Button>
                <Button onClick={() => pageAction("Rotate right")}>
                  <RotateCw size={14} />
                  Right
                </Button>
                <Button onClick={() => (p.crop ? patch({ crop: undefined }) : choose("Crop page"))}>
                  <Crop size={14} />
                  {p.crop ? "Reset" : "Crop"}
                </Button>
              </div>
            </div>
            <div className="lg-section lg-form">
              <h3>Document</h3>
              {(["title", "author", "subject"] as const).map((key) => (
                <label key={key}>
                  {key[0].toUpperCase() + key.slice(1)}
                  <input
                    className="ws-input"
                    value={state[key]}
                    onChange={(event) => update({ [key]: event.target.value })}
                  />
                </label>
              ))}
              <div className="lg-details">
                <span>Pages</span>
                <span>{pages.length}</span>
                <span>Objects</span>
                <span>{annotations.length}</span>
                <span>Originals</span>
                <span>{state.title}.pdf</span>
              </div>
            </div>
            {p.marks
              .filter((m) => m.kind !== "Comment")
              .map((m) => (
                <button
                  className="lg-outline"
                  key={m.id}
                  onClick={() => {
                    select(m.id);
                    open("Object properties");
                  }}
                >
                  {m.kind} · {m.x}, {m.y}
                </button>
              ))}
          </>
        )}
      </div>
    </>
  );
}
function Comments() {
  const { comments, choose, select, navigate, patch, pages } = useEditor();
  return (
    <div className="lg-section lg-form">
      <Button onClick={() => choose("Comment")}>
        <MessageSquare size={14} />
        Add a comment
      </Button>
      {!comments.length && <p className="lg-muted">No comments yet.</p>}
      {comments.map(({ m, i }) => (
        <div key={m.id} className="lg-note">
          <button
            onClick={() => {
              navigate(i);
              select(m.id);
            }}
          >
            <b>Page {i + 1}</b>
            <p style={{ textDecoration: m.done ? "line-through" : undefined }}>
              {m.text || "New comment"}
            </p>
          </button>
          <Button
            variant="ghost"
            onClick={() =>
              patch(
                {
                  marks: pages[i].marks.map((v) =>
                    v.id === m.id ? Object.assign({}, v, { done: !v.done }) : v,
                  ),
                },
                i,
              )
            }
          >
            {m.done ? "Reopen" : "Resolve"}
          </Button>
        </div>
      ))}
    </div>
  );
}
function Prepare() {
  const {
    panel,
    inspector,
    open,
    people,
    person,
    who,
    setRecipient,
    assigned,
    ready,
    missing,
    tool,
    choose,
    addField,
    pages,
    state,
  } = useEditor();
  return (
    <>
      <div className="lg-heading">
        <div className="lg-tabs">
          {["Prepare", "Comments", "Activity", "AI chat"].map((label) => (
            <button key={label} aria-pressed={panel === label} onClick={() => inspector(label)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="ws-scroll">
        {panel === "Comments" ? (
          <TeamComments />
        ) : panel === "Activity" ? (
          <div className="lg-section lg-form">
            {state.activity.map((note, i) => (
              <p key={note + (state.activity.length - i)} className="lg-row">
                <CheckCircle2 size={14} />
                {note}
              </p>
            ))}
          </div>
        ) : panel === "AI chat" ? (
          <Assistant />
        ) : (
          <>
            <div className="lg-section">
              <div className="lg-row lg-label">
                Recipients
                <span className="ws-spacer" />
                <Button variant="ghost" onClick={() => open("Manage recipients")}>
                  Manage
                </Button>
              </div>
              {people.map((recipient, i) => {
                const count = assigned.filter(({ m }) => m.owner === i).length;
                return (
                  <button
                    key={recipient.color}
                    aria-pressed={who === i}
                    className="lg-person"
                    onClick={() => {
                      setRecipient(i);
                      choose("Select");
                    }}
                  >
                    <span style={{ color: recipient.color }}>{initials(recipient)}</span>
                    <div>
                      <b>{recipient.name}</b>
                      <p className="lg-muted">
                        {i + 1}. {recipient.role}
                        {count ? " · " + count + " fields" : ""}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="lg-section">
              <div className="lg-row lg-label">
                Fields for {person.name}
                <span className="ws-spacer" />
                <Button
                  variant="ghost"
                  onClick={() => addField(person.role === "Approver" ? "Name" : "Signature")}
                >
                  Auto-place
                </Button>
              </div>
              <div className="lg-fields">
                {fields.map((kind) => {
                  const Icon = tools[kind];
                  return (
                    <Button
                      key={kind}
                      draggable
                      aria-label={"Add " + kind.toLowerCase() + " field"}
                      aria-pressed={tool === kind}
                      onDragStart={(ev) => ev.dataTransfer.setData("text/plain", kind)}
                      onClick={() => choose(tool === kind ? "Select" : kind)}
                    >
                      <Icon size={16} color={person.color} />
                      {kind}
                    </Button>
                  );
                })}
              </div>
              <p className="lg-muted">
                {tool === "Select"
                  ? "Drag a field onto a page or choose one and click to place it."
                  : "Click the page to place " + tool.toLowerCase() + "."}
              </p>
            </div>
            <div className="lg-section">
              <div className="lg-row lg-label">Before you send</div>
              <div className="lg-row lg-muted">
                <CheckCircle2 size={14} />
                {ready
                  ? "Ready to send. " +
                    assigned.length +
                    " fields across " +
                    pages.length +
                    " pages."
                  : "Add fields for " + missing.map((v) => v.name).join(", ")}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
function TeamComments() {
  const { state, update } = useEditor();
  const notes = state.notes || [];
  return (
    <div className="lg-section lg-form">
      <strong>Team comments</strong>
      <p>Comments stay with this agreement on this device.</p>
      {notes.length === 0 && <p className="lg-muted">No notes yet.</p>}
      {notes.map((note) => (
        <div className="lg-note" key={note.id}>
          <b>{note.author}</b>
          <p>{note.text}</p>
          <Button
            variant="ghost"
            onClick={() =>
              update({ notes: notes.filter((n) => n.id !== note.id) }, "Deleted a note")
            }
          >
            Delete
          </Button>
        </div>
      ))}
      <form
        className="lg-form"
        onSubmit={(ev) => {
          ev.preventDefault();
          const text = String(new FormData(ev.currentTarget).get("note")).trim();
          if (!text) return;
          update(
            {
              notes: [
                ...notes,
                { text, id: crypto.randomUUID(), author: state.shelf?.profile || "Alex Morgan" },
              ],
            },
            "Posted a comment",
          );
          ev.currentTarget.reset();
        }}
      >
        <textarea
          className="ws-input"
          placeholder="Add a comment"
          aria-label="Add a comment"
          name="note"
          required
        />
        <Button variant="primary" type="submit">
          Post comment
        </Button>
      </form>
    </div>
  );
}
function Assistant() {
  const { person, who, people, setRecipient, addField, locked, pages, assigned, update } =
    useEditor();
  const [action, show] = useState("");
  const [name, input] = useState("");
  const [reply, answer] = useState("");
  function preview(value: string) {
    if (locked) return;
    show(value);
    input(person.name);
    answer("");
  }
  return (
    <div className="lg-section lg-form">
      <strong>Local assistant</strong>
      <p>Preview a signature field or a recipient name change before applying it.</p>
      <select
        aria-label="Assistant recipient"
        value={who}
        className="ws-input"
        onChange={(ev) => {
          setRecipient(+ev.target.value);
          show("");
        }}
      >
        {people.map((p, i) => (
          <option value={i} key={p.color}>
            {p.name}
          </option>
        ))}
      </select>
      <Button disabled={locked} onClick={() => preview("Insert signature")}>
        Insert signature
      </Button>
      <Button disabled={locked} onClick={() => preview("Rename recipient")}>
        Rename recipient
      </Button>
      {action && (
        <div className="lg-note lg-form">
          <b>
            {action} · {person.name}
          </b>
          {action === "Rename recipient" && (
            <input
              className="ws-input"
              value={name}
              aria-label="New recipient name"
              onChange={(ev) => input(ev.target.value)}
            />
          )}
          <section>
            <Button onClick={() => show("")}>Cancel</Button>
            <Button
              disabled={!name.trim()}
              variant="primary"
              onClick={() => {
                if (action === "Insert signature") addField("Signature");
                else {
                  const next = people.slice();
                  next[who] = { ...person, name: name.trim() };
                  const revised = pages.map((page) =>
                    Object.assign({}, page, {
                      marks: page.marks.map((m) =>
                        m.owner === who && m.kind === "Initials"
                          ? Object.assign({}, m, { text: initials(next[who]) })
                          : m,
                      ),
                    }),
                  );
                  update({ people: next, pages: revised }, "Renamed " + person.name);
                }
                answer("Applied locally.");
                show("");
              }}
            >
              Apply
            </Button>
          </section>
        </div>
      )}
      {reply && <p role="status">{reply}</p>}
      <form
        className="lg-row"
        onSubmit={(ev) => {
          ev.preventDefault();
          const text = String(new FormData(ev.currentTarget).get("query"));
          if (/rename/i.test(text)) preview("Rename recipient");
          else if (/signature/i.test(text)) preview("Insert signature");
          else answer(assigned.length + " fields across " + pages.length + " pages.");
          ev.currentTarget.reset();
        }}
      >
        <input
          className="ws-input"
          name="query"
          aria-label="What would you change?"
          placeholder="What would you change?"
          required
        />
        <Button type="submit" aria-label="Send message">
          <Send size={14} />
        </Button>
      </form>
    </div>
  );
}
function FieldEditor({ mark }: { mark: Mark }) {
  const { people, changeMark, open, w, h, remove } = useEditor();
  const isField = mark.owner !== undefined;
  const editable =
    ["Link", "Text", "Comment", "Stamp", "Signature", "Text field"].includes(mark.kind) || isField;
  return (
    <form
      className="lg-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const owner = isField ? Number(form.get("owner")) : undefined;
        const color =
          owner !== undefined ? people[owner].color : String(form.get("color") || mark.color);
        const text = String(form.get("text") ?? mark.text);
        changeMark({
          text,
          color,
          owner,
          required: form.has("required"),
          done: form.has("done"),
          x: Number(form.get("x")),
          y: Number(form.get("y")),
          w: Number(form.get("w")),
          h: Number(form.get("h")),
        });
        open("");
      }}
    >
      {editable && (
        <label>
          {isField ? "Field label" : mark.kind}
          <textarea
            name="text"
            className="ws-input"
            placeholder={mark.kind === "Comment" ? "Add a comment" : "Text"}
            defaultValue={mark.text}
          />
        </label>
      )}
      {isField ? (
        <>
          <label>
            Recipient
            <select className="ws-input" name="owner" defaultValue={mark.owner}>
              {people.map((v, i) => (
                <option key={v.color} value={i}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label className="lg-check">
            <input type="checkbox" name="required" defaultChecked={mark.required} />
            Required
          </label>
        </>
      ) : (
        <label>
          Color
          <input type="color" name="color" defaultValue={mark.color} />
        </label>
      )}
      {["Comment", "Checkbox"].includes(mark.kind) && (
        <label className="lg-check">
          <input type="checkbox" name="done" defaultChecked={mark.done} />
          {mark.kind === "Comment" ? "Resolved" : "Checked"}
        </label>
      )}
      <section>
        {(["x", "y", "w", "h"] as const).map((key, i) => (
          <label key={key}>
            {["X", "Y", "Width", "Height"][i]}
            <input
              className="ws-input"
              type="number"
              name={key}
              min={i >= 2 ? 1 : 0}
              max={i % 2 ? h : w}
              defaultValue={mark[key]}
              required
            />
          </label>
        ))}
      </section>
      <section>
        <Button
          variant="danger"
          onClick={() => {
            remove();
            open("");
          }}
        >
          Delete
        </Button>
        <span className="ws-spacer" />
        <Button type="submit" variant="primary">
          Apply
        </Button>
      </section>
    </form>
  );
}
function Manage() {
  const { people, open, update, pages, assigned } = useEditor();
  const [rows, setRows] = useState(people);
  function change(i: number, props: Partial<Person>) {
    setRows(rows.map((v, j) => (i === j ? { ...v, ...props } : v)));
  }
  return (
    <form
      className="lg-form"
      onSubmit={(ev) => {
        ev.preventDefault();
        const next = pages.map((page) =>
          Object.assign({}, page, {
            marks: page.marks.map((m) => {
              if (m.owner === undefined) return m;
              const owner = Math.max(
                0,
                rows.findIndex((v) => v.color === people[m.owner!].color),
              );
              return {
                ...m,
                owner,
                color: rows[owner].color,
                text: m.kind === "Initials" ? initials(rows[owner]) : m.text,
              };
            }),
          }),
        );
        update({ people: rows, pages: next }, "Recipients updated");
        open("");
      }}
    >
      {rows.map((person, i) => {
        const used = assigned.some(({ m }) => people[m.owner!].color === person.color);
        return (
          <div key={person.color} className="lg-form lg-note">
            <section>
              <input
                className="ws-input"
                required
                aria-label={"Recipient " + (i + 1)}
                value={person.name}
                onChange={(e) => change(i, { name: e.target.value })}
              />
              <select
                aria-label="Role"
                className="ws-input"
                value={person.role}
                onChange={(e) => change(i, { role: e.target.value })}
              >
                {["Signer", "Approver", "Gets a copy"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <Tool
                icon={ArrowUp}
                label="Move recipient up"
                disabled={!i}
                onClick={() => {
                  const next = rows.slice();
                  next.splice(i, 1);
                  next.splice(i - 1, 0, person);
                  setRows(next);
                }}
              />
              <Tool
                icon={Trash2}
                disabled={rows.length === 1 || used}
                label={used ? "Remove assigned fields first" : "Remove recipient"}
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
              />
            </section>
            <input
              className="ws-input"
              type="email"
              aria-label="Email"
              value={person.email}
              required
              onChange={(e) => change(i, { email: e.target.value })}
            />
          </div>
        );
      })}
      <section>
        <Button
          onClick={() =>
            setRows([
              ...rows,
              { name: "", email: "", role: "Signer", color: "#" + crypto.randomUUID().slice(0, 6) },
            ])
          }
        >
          <Plus size={14} />
          Add recipient
        </Button>
        <Button onClick={() => setRows([{ ...rows[0], role: "Signer" }])}>
          Only I need to sign
        </Button>
        <span className="ws-spacer" />
        <Button type="submit" variant="primary">
          Save recipients
        </Button>
      </section>
    </form>
  );
}
function Dialogs() {
  const e = useEditor();
  const {
    dialog,
    open,
    p,
    state,
    mark,
    people,
    assigned,
    missing,
    ready,
    patch,
    update,
    pages,
    pickFile,
    history,
    navigate,
    pageAction,
  } = e;
  const close = () => open("");

  let content: ReactNode = null;
  if (dialog === "Organize pages") content = <Organize />;
  if (dialog === "Style for new marks") content = <StylePanel />;
  if (dialog === "Add a signature") content = <SignaturePanel />;
  if (dialog === "Start over")
    content = (
      <div className="lg-form">
        <Button
          onClick={() => {
            history.reset();
            navigate(0);
            close();
          }}
        >
          With the sample
        </Button>
        <Button
          onClick={() => {
            update({ pages: [blank()], title: "Untitled" });
            navigate(0);
            close();
          }}
        >
          With a blank page
        </Button>
      </div>
    );
  if (dialog === "Links")
    content = (
      <div className="lg-form">
        {e.annotations
          .filter((a) => a.m.kind === "Link")
          .map(({ m, i }) => (
            <Button
              key={m.id}
              onClick={() => {
                navigate(i);
                e.select(m.id);
                close();
              }}
            >
              {i + 1} · {m.text}
            </Button>
          ))}
        <Button onClick={() => open("Add link")}>Add link</Button>
      </div>
    );
  if (["Watermark", "Add link", "Custom stamp"].includes(dialog))
    content = (
      <form
        className="lg-form"
        onSubmit={(ev) => {
          ev.preventDefault();
          const value = String(new FormData(ev.currentTarget).get("text"));
          if (dialog === "Watermark") e.numbers(value);
          else e.addMark(dialog === "Add link" ? "Link" : "Stamp", value);
          close();
        }}
      >
        <input
          className="ws-input"
          name="text"
          aria-label={dialog}
          required
          type={dialog === "Add link" ? "url" : "text"}
          placeholder={dialog === "Add link" ? "https://…" : dialog}
        />
        <Button type="submit" variant="primary">
          Apply
        </Button>
      </form>
    );
  if (dialog === "Object properties" && mark) content = <FieldEditor mark={mark} />;
  if (dialog === "Manage recipients") content = <Manage />;
  if (dialog === "Review & send")
    content = (
      <form
        className="lg-form"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (state.sent) {
            close();
            return;
          }
          const form = new FormData(ev.currentTarget);
          update(
            {
              title: String(form.get("title")),
              message: String(form.get("message")),
              expires: String(form.get("expires")),
              sent: true,
              status: "Waiting for others",
            },
            "Signature request simulated locally",
          );
          e.select("");
          e.setPanelForReview();
          close();
          notify("Waiting for others · local simulation only");
        }}
      >
        <b>
          {pages.length} pages ready · {people.length} recipients · Sequential signing order
        </b>
        {people.map((who, i) => (
          <section key={who.color}>
            <b>
              {i + 1}. {who.name}
            </b>
            {who.role}
            <span className="ws-spacer" />
            {assigned.filter((a) => a.m.owner === i).length} fields
          </section>
        ))}
        <label>
          Agreement name
          <input
            className="ws-input"
            name="title"
            defaultValue={state.title}
            disabled={state.sent}
            required
          />
        </label>
        <label>
          Message to recipients
          <textarea
            name="message"
            className="ws-input"
            defaultValue={state.message}
            disabled={state.sent}
          />
        </label>
        <label>
          Expiration date (optional)
          <input
            type="date"
            className="ws-input"
            name="expires"
            defaultValue={state.expires}
            disabled={state.sent}
          />
        </label>
        <p>
          {ready
            ? "This simulation locks the fields on this device. No email is sent."
            : "Missing fields for " + missing.map((v) => v.name).join(", ")}
        </p>
        <section>
          <Button onClick={close}>Back</Button>
          <span className="ws-spacer" />
          <Button type="submit" variant="primary" disabled={!ready}>
            {state.sent ? "Done" : "Send for signature"}
          </Button>
        </section>
      </form>
    );
  if (dialog === "Add document" || dialog === "Attachments")
    content = (
      <div className="lg-form">
        {pages.map(
          (page, i) =>
            page.image && (
              <Button
                key={page.id}
                onClick={() => {
                  navigate(i);
                  close();
                }}
              >
                {page.title}
              </Button>
            ),
        )}
        <Button onClick={() => pickFile("page")}>Attach image page</Button>
        <Button
          onClick={() => {
            pageAction("Add page");
            close();
          }}
        >
          Add blank page
        </Button>
      </div>
    );
  if (dialog === "Remove document" || dialog === "Create a PDF")
    content = (
      <div className="lg-form">
        <p>Replace the current project with a blank document? You can undo this action.</p>
        <Button
          variant="primary"
          onClick={() => {
            update({ pages: [blank()], title: "Untitled", sent: false }, "Blank document created");
            navigate(0);
            close();
          }}
        >
          Create blank document
        </Button>
      </div>
    );
  if (dialog === "Edit original text")
    content = (
      <form
        className="lg-form"
        onSubmit={(ev) => {
          ev.preventDefault();
          const data = new FormData(ev.currentTarget);
          patch({
            title: String(data.get("title")),
            summary: String(data.get("summary")),
            layout: p.layout === -1 ? 1 : p.layout,
            image: undefined,
          });
          close();
        }}
      >
        <label>
          Heading
          <textarea name="title" defaultValue={p.title} className="ws-input" />
        </label>
        <label>
          Summary
          <textarea name="summary" defaultValue={p.summary} className="ws-input" />
        </label>
        {p.layout < 0 && (
          <p>This replaces the current blank or image page with an editable sample.</p>
        )}
        <Button type="submit" variant="primary">
          Apply
        </Button>
      </form>
    );
  if (dialog === "Keyboard shortcuts")
    content = (
      <div className="lg-form">
        {[
          ["Undo / Redo", "Ctrl + Z / Ctrl + Shift + Z"],
          ["Save", "Ctrl + S"],
          ["Find", "Ctrl + F"],
          ["Move object", "Arrow keys"],
          ["Duplicate object", "Ctrl + D"],
          ["Delete selection", "Delete"],
          ["Clear selection", "Escape"],
          ["Navigate pages", "Page Up / Page Down"],
        ].map(([name, key]) => (
          <section key={name}>
            {name}
            <span className="ws-spacer" />
            <kbd>{key}</kbd>
          </section>
        ))}
      </div>
    );
  if (dialog === "Document properties")
    content = (
      <form
        className="lg-form"
        onSubmit={(ev) => {
          ev.preventDefault();
          const data = new FormData(ev.currentTarget);
          update({
            title: String(data.get("title")),
            author: String(data.get("author")),
            subject: String(data.get("subject")),
          });
          close();
        }}
      >
        {(["title", "author", "subject"] as const).map((key) => (
          <label key={key}>
            {key[0].toUpperCase() + key.slice(1)}
            <input className="ws-input" name={key} defaultValue={state[key]} />
          </label>
        ))}
        <Button type="submit" variant="primary">
          Save changes
        </Button>
      </form>
    );
  if (dialog === "Export PDF") content = <ExportPanel />;
  return (
    <Modal
      title={
        dialog === "Export PDF" && e.pdf
          ? "Export"
          : dialog === "Review & send"
            ? "Review your agreement"
            : dialog
      }
      open={!!dialog}
      onClose={close}
    >
      {content}
    </Modal>
  );
}
