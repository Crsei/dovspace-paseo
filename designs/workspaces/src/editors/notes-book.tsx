import {
  useState,
  useContext,
  useRef,
  useEffect,
  useLayoutEffect,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  Clock as ClockIcon,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownUp,
  Bold,
  BookOpen,
  BookPlus,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleHelp,
  Clipboard,
  Copy,
  Download,
  Droplet,
  Eraser,
  FilePlus,
  Grid2X2,
  GripHorizontal,
  Highlighter,
  Image,
  Italic,
  List,
  ListOrdered,
  Maximize,
  Minus,
  MousePointer,
  MoveDiagonal2,
  NotebookPen,
  PanelLeft,
  Paperclip,
  Pencil,
  Plus,
  Redo2,
  Scissors,
  SquareCheckBig,
  Star,
  Strikethrough,
  Table2,
  Tag,
  Trash2,
  Type,
  Underline,
  Undo2,
  Calendar,
  ChevronLeft,
  Circle,
  Columns3,
  History,
  IndentDecrease,
  IndentIncrease,
  Keyboard,
  LayoutTemplate,
  Link,
  Moon,
  Omega,
  PanelTop,
  Replace,
  Rows3,
  Save,
  Search,
  Slash,
  Square,
  Subscript,
  Superscript,
  type LucideIcon,
} from "lucide-react";
import { Button, Header, Menu, Modal, Tool, download, notify, useHistory } from "../ui";
import { Shell } from "../shell";
import "./notes-book.css";

function makeItem(x: number, y: number, html: string, w = 490, kind = "text") {
  return {
    id: crypto.randomUUID(),
    x,
    y,
    w,
    html,
    kind,
    check: false,
    done: false,
    tag: "",
    source: "",
    filename: "",
    spacing: 1.45,
    indent: 0,
  };
}
type Item = ReturnType<typeof makeItem>;
type Stroke = { id?: string; d: string; color: string; width: number };
function blank(
  title: string,
  section: string,
  items = [makeItem(48, 126, "")],
  book = "Shadcnblocks Admin",
  ink: Stroke[] = [],
) {
  return {
    id: crypto.randomUUID(),
    section,
    title,
    items,
    book,
    ink,
    paper: "Plain",
    date: "Monday, October 26, 2026　 6:30 PM",
  };
}
type Page = ReturnType<typeof blank> & {
  favorite?: boolean;
  modified?: number;
  created?: number;
  deleted?: boolean;
  versions?: { at: string; snapshot: Page }[];
};
const red = "#f44242";
const tasks = [
  "Sidebar groups for all workspaces",
  "Add a starter picker to setup",
  "Consolidate the theme tokens",
  "Check three editors on mobile",
  "Apply brand colors to charts",
  "Release notes and upgrade guide",
];
const release = [
  ["Area", "Owner", "Status"],
  ["Workspaces", "Ana", "Ready"],
  ["Theme file", "Kofi", "In review"],
  ["Phone layouts", "Ana", "Two days left"],
  ["Docs", "Lena", "Blocked on theme"],
  ["Release notes", "Tom", "Drafted"],
];
function table(rows: string[][]) {
  return (
    "<table><tbody>" +
    rows
      .map((row) => "<tr>" + row.map((cell) => "<td>" + cell + "</td>").join("") + "</tr>")
      .join("") +
    "</tbody></table>"
  );
}
const sample = [
  blank(
    "Launch review",
    "Roadmap",
    [
      makeItem(48, 128, "Ana, Kofi, Lena and Tom attended. Maya joined at the end.", 500, "muted"),
      makeItem(48, 170, "<h2>Where we are</h2>"),
      makeItem(
        48,
        212,
        "The workspace tools are ready. Give us <mark>two more days</mark> to review phone layouts and colors, then we’ll check the docs one last time and prepare the release.",
        482,
      ),
      makeItem(48, 308, "<h2>Before we ship</h2>"),
      ...tasks.map((s, i) => ({
        ...makeItem(48, 352 + i * 38, s, 500),
        check: true,
        done: i < 2,
        tag: i === 2 ? "★" : i === 4 ? "?" : "",
      })),
      makeItem(48, 593, "<h2>Release table</h2>"),
      makeItem(48, 628, table(release), 488),
      makeItem(596, 124, "", 458, "chart"),
      makeItem(584, 432, "Dashboard 2 with the theme switcher in the header", 308, "muted"),
      makeItem(812, 465, "Can this come from one file?", 262, "red"),
      makeItem(584, 504, "<h2>Open questions</h2>", 456),
      makeItem(
        584,
        548,
        "<ul><li>Will charts use the shared palette or do we need to adjust them separately?</li><li>Who will review the upgrade guide?</li><li>Can an agency hand the site to its client?</li></ul>",
        462,
      ),
      makeItem(584, 673, "<h2>Decided</h2>", 462),
      makeItem(
        584,
        718,
        "<ol><li>Bring the starter picker and theme updates to 2.5.</li><li>Move the compact layout to 2.6.</li><li>Set the release for Friday, November 20.</li></ol>",
        458,
      ),
      {
        ...makeItem(584, 835, "", 466, "file"),
        filename: "Release notes draft.md",
        source:
          "data:text/markdown;charset=utf-8,%23%20Admin%20Kit%202.5%0A%0AWorkspace%20editors%20and%20theme%20updates.",
      },
    ],
    undefined,
    [
      { d: "M45 335 Q122 336 210 332", color: "#2563eb", width: 2.5 },
      { d: "M947 137 C976 105 1082 114 1079 137 C1075 162 957 165 947 137", color: red, width: 2 },
      { d: "M1001 160 Q1018 270 951 450", color: red, width: 2 },
      { d: "M950 438 L951 451 L962 443", color: red, width: 2 },
      { d: "M378 816 C390 790 537 788 536 815 C530 844 374 843 378 816", color: red, width: 2 },
      { d: "M531 823 L537 815", color: red, width: 2 },
    ],
  ),
  blank("Release plan", "Roadmap", [
    makeItem(
      48,
      125,
      "<h2>Milestones</h2><ol><li>Test the phone layout</li><li>Review the launch guide</li><li>Publish the changelog</li></ol>",
    ),
    makeItem(575, 125, table(release)),
  ]),
  blank(
    "Backlog",
    "Roadmap",
    tasks
      .slice(2)
      .map((text, i) => Object.assign(makeItem(48, 132 + i * 40, text), { check: true })),
  ),
  blank("Ideas", "Blocks", [
    makeItem(
      48,
      125,
      "<h2>New blocks</h2><ul><li>Team activity table</li><li>Pricing comparison</li><li>Account profile</li></ul>",
    ),
  ]),
  blank("October", "Releases", [
    makeItem(48, 125, "<h2>October release notes</h2>New templates and editor improvements."),
  ]),
];
const panes = ["File", "Home", "Insert", "Draw", "Format", "Table", "Page", "View"];

// Persist only the editable formatting produced by the ribbon. Pasted content is plain text.
function clean(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const allowed = new Set([
    "P",
    "BR",
    "DIV",
    "SPAN",
    "B",
    "STRONG",
    "I",
    "EM",
    "U",
    "S",
    "STRIKE",
    "FONT",
    "MARK",
    "UL",
    "OL",
    "LI",
    "TABLE",
    "THEAD",
    "TBODY",
    "TR",
    "TH",
    "TD",
    "H1",
    "H2",
    "H3",
    "HR",
    "SUP",
    "SUB",
    "A",
  ]);
  for (const element of template.content.querySelectorAll<HTMLElement>("*")) {
    if (!allowed.has(element.tagName)) {
      element.replaceWith(document.createTextNode(element.textContent || ""));
      continue;
    }
    for (const { name } of Array.from(element.attributes)) {
      if (
        name === "href" &&
        element.tagName === "A" &&
        /^(https?:|mailto:)/i.test(element.getAttribute(name) || "")
      )
        continue;
      if (name === "style") {
        for (const prop of Array.from(element.style))
          if (
            ![
              "color",
              "background-color",
              "font-family",
              "font-size",
              "text-align",
              "font-weight",
              "font-style",
              "text-decoration",
              "text-decoration-line",
            ].includes(prop)
          )
            element.style.removeProperty(prop);
      } else if (!["color", "face", "size", "align"].includes(name)) element.removeAttribute(name);
    }
  }
  return template.innerHTML;
}
function escapeText(text: string) {
  const node = document.createElement("span");
  node.textContent = text;
  return node.innerHTML;
}
function textOf(html: string) {
  const node = document.createElement("template");
  node.innerHTML = clean(html);
  return node.content.textContent || "";
}

function Chart() {
  return (
    <div className="nb-chart" role="img" aria-label="Dashboard example">
      <div>
        <strong>◈  Shadcnblocks</strong>
        {[
          "Dashboard",
          "Products",
          "Orders",
          "Customers",
          "Shipments",
          "Projects",
          "Issues",
          "Teams",
          "Members",
          "Inbox",
          "Transactions",
          "Invoices",
          "Settings",
          "Documents",
        ].map((s) => (
          <span key={s}>◻   {s}</span>
        ))}
      </div>
      <div>
        <header>
          Dashboard <span>⌕   ☼    Default   ▾</span>
        </header>
        <h3>Welcome Back, John!</h3>
        <div>
          {["$124,650", "3,421", "2,194", "$4,231"].map((v, i) => (
            <section key={v}>
              {["Total Revenue", "Customers", "Orders", "Refunds"][i]}
              <strong>{v}</strong>+{i + 3}.4% last month
            </section>
          ))}
        </div>
        <div>
          <section>
            <strong>Revenue</strong>$82,140
            <div>
              {[18, 45, 55, 35, 27, 75, 65, 42, 68, 49, 81, 56, 94].map((h) => (
                <i key={h} style={{ height: h + "%" }} />
              ))}
            </div>
          </section>
          <section>
            <strong>Top channels</strong>
            {["Direct", "Social media", "Email", "Search"].map((s, i) => (
              <span key={s}>
                {s}
                <b>{33 - i * 6}%</b>
              </span>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}

type Action = {
  name: string;
  icon: LucideIcon;
  action: () => void;
  active?: boolean;
  disabled?: boolean;
  big?: boolean;
};
type Group = { name: string; buttons: Action[] };
function act(
  name: string,
  icon: LucideIcon,
  action: () => void,
  disabled = false,
  active?: boolean,
): Action {
  return { name, icon, action, disabled, active };
}
function ribbonGroup(name: string, ...buttons: Action[]): Group {
  return { name, buttons };
}

export default function Notebook({ compact }: { compact: boolean }) {
  const { state: all, set, undo, redo, save } = useHistory<Page[]>(sample);
  const pages = all.filter((p) => !p.deleted);
  const { changeTheme } = useContext(Shell);
  const [trail, record] = useState<string[]>([pages[0].id]);
  const [pointer, pointTo] = useState(0);
  const [previews, preview] = useState(false);
  const [dates, showDates] = useState(false);
  const [selectionTools, tools] = useState(false);
  const [tabs, sections] = useState(false);
  const [box, setBox] = useState([0, 0, 0]);
  const [substitution, substitute] = useState("");
  const [scope, searchIn] = useState("All notebooks");
  const [content, include] = useState("All content");
  const [sensitive, matchCase] = useState(false);
  const [whole, words] = useState(false);
  const [savedStyle, copyStyle] = useState<Item>();
  const shapeStart = useRef([0, 0]);
  const [current, go] = useState<string>(
    () => sessionStorage.getItem("note-current-" + compact) || pages[0].id,
  );
  const page = pages.find((p) => p.id === current) || pages[0];
  const [selected, choose] = useState("");
  const target = page.items.find((i) => i.id === selected);
  const [tab, switchTab] = useState("Home");
  const [ribbon, expand] = useState(true);
  const [hide, full] = useState(false);
  const [nav, showNav] = useState(() => innerWidth > 900);
  const [sorted, sort] = useState("Manual order");
  const [closed, fold] = useState<string[]>([
    "Shadcnblocks Admin:Blocks",
    "Shadcnblocks Admin:Releases",
  ]);
  const [dialog, show] = useState("");
  const [entry, setEntry] = useState("");
  const [zoom, scale] = useState(79);
  const [mode, draw] = useState("Select");
  const [color, paint] = useState("#2563eb");
  const [width, size] = useState(3);
  const [stroke, trace] = useState<Stroke | null>(null);
  const [ghost, drag] = useState<Item | null>(null);
  const [lines, rule] = useState("Plain");
  const [font, family] = useState("Inter");
  const [point, points] = useState(3);
  const [inkVisible, displayInk] = useState(true);
  const board = useRef<HTMLDivElement>(null),
    view = useRef<HTMLDivElement>(null),
    upload = useRef<HTMLInputElement>(null);
  const cursor = useRef<{ item: Item; x: number; y: number; resize: boolean } | null>(null);
  const editors = useRef(new Map<string, HTMLDivElement>());
  const range = useRef<Range | null>(null);
  const initialScale = useRef(true);
  const ratio = zoom / 100;
  const books = [...new Set(pages.map((p) => p.book))];
  const lastY = Math.max(
    110,
    ...page.items.map((i) => i.y + Math.max(48, editors.current.get(i.id)?.offsetHeight || 0)),
  );
  const height = Math.max(960, lastY + 140);
  const extent = Math.max(1130, ...page.items.map((n) => n.x + n.w + 36));
  function fit() {
    if (view.current)
      scale(Math.max(25, Math.min(120, Math.round(view.current.clientWidth / 11.68))));
  }
  useLayoutEffect(() => {
    const resize = new ResizeObserver(() => {
      if (initialScale.current) fit();
    });
    if (view.current) resize.observe(view.current);
    return () => resize.disconnect();
  }, []);
  useLayoutEffect(() => {
    for (const item of page.items) {
      const node = editors.current.get(item.id);
      if (node && node.innerHTML !== item.html) node.innerHTML = clean(item.html);
    }
  }, [page]);
  useEffect(() => {
    function remember() {
      const s = window.getSelection();
      if (s?.rangeCount && board.current?.contains(s.anchorNode))
        range.current = s.getRangeAt(0).cloneRange();
    }
    document.addEventListener("selectionchange", remember);
    return () => document.removeEventListener("selectionchange", remember);
  }, []);
  function changeZoom(value: number) {
    initialScale.current = false;
    scale(Math.min(200, Math.max(25, value)));
  }
  useEffect(() => {
    sessionStorage.setItem("note-current-" + compact, page.id);
  }, [page.id, compact]);
  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if (e.key === "Escape" && !dialog) {
        draw("Select");
        full(false);
        if (tab === "File") switchTab("Home");
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const name = e.key.toLowerCase();
      if (name === "f" || name === "h") {
        e.preventDefault();
        show(name === "f" ? "Search" : "Replace");
        setEntry("");
      }
    }
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, [dialog, tab]);
  const pageText = page.items.map((i) => textOf(i.html)).join(" ");
  function step(delta: number) {
    const next = pointer + delta;
    pointTo(next);
    jump(trail[next], false);
  }
  function jump(id: string, remember = true) {
    if (remember && page.id !== id) {
      record([...trail.slice(0, pointer + 1), id]);
      pointTo(pointer + 1);
    }
    choose("");
    go(id);
    draw("Select");
    range.current = null;
    if (innerWidth <= 900) showNav(false);
    view.current?.scrollTo(0, 0);
  }
  function toggle(item: string) {
    fold(closed.includes(item) ? closed.filter((i) => i !== item) : [...closed, item]);
  }
  function patch(changes: Partial<Page>) {
    set(all.map((p) => (p.id === page.id ? { ...p, ...changes, modified: Date.now() } : p)));
  }
  function alter(item: Item, update: Partial<Item>) {
    patch({ items: page.items.map((i) => (i.id === item.id ? { ...i, ...update } : i)) });
  }
  function makePage(section = page.section, book = page.book, title = "Untitled", items?: Item[]) {
    const added: Page = blank(title, section, items, book);
    added.created = Date.now();
    switchTab("Home");
    added.date = new Date().toLocaleString();
    set([...all, added]);
    fold(closed.filter((c) => c !== book && c !== book + ":" + section));
    jump(added.id);
    requestAnimationFrame(() => board.current?.querySelector("input")?.select());
  }
  function duplicate() {
    const copy = { ...page, id: crypto.randomUUID(), title: page.title + " copy" };
    set([...all, copy]);
    jump(copy.id);
  }
  function trash() {
    const rest = pages.find((p) => p.id !== page.id);
    patch({ deleted: true });
    if (rest) jump(rest.id);
    show("");
  }
  function add(html = "", kind = "text", extra: Partial<Item> = {}) {
    const added = { ...makeItem(48, lastY + 12, html, 490, kind), ...extra };
    draw("Select");
    patch({ items: [...page.items, added] });
    choose(added.id);
    requestAnimationFrame(() => {
      const node = editors.current.get(added.id);
      node?.focus();
      (node || document.getElementById("nb-" + added.id))?.scrollIntoView({ block: "nearest" });
    });
  }
  function command(action: string, arg?: string) {
    const node = target && editors.current.get(target.id);
    if (!node) {
      notify("Select text in a note first");
      return;
    }
    const selection = window.getSelection();
    const saved = range.current;
    node.focus();
    if (saved && node.contains(saved.startContainer) && node.contains(saved.endContainer)) {
      selection?.removeAllRanges();
      selection?.addRange(saved);
    }
    if (action === "fontSize" && arg === undefined) {
      document.execCommand("fontName", false, font);
      arg = String(point);
    }
    if (!document.execCommand(action, false, arg)) return;
    alter(target, { html: clean(node.innerHTML) });
  }
  async function clipboard(action: string) {
    try {
      if (action === "Paste") {
        const value = await navigator.clipboard.readText();
        if (target && editors.current.has(target.id)) command("insertText", value);
        else add(escapeText(value));
      } else if (target) {
        const text = window.getSelection()?.toString();
        await navigator.clipboard.writeText(text || textOf(target.html) || target.filename);
        if (action === "Cut") {
          if (text) command("delete");
          else remove();
        }
      }
    } catch {
      notify("Clipboard unavailable. Use a keyboard shortcut in the note.");
    }
  }
  function remove() {
    patch({ items: page.items.filter((i) => i !== target) });
    choose("");
  }
  function tag(value: string) {
    if (!target) {
      add("", "text", { check: value === "To-do", tag: value === "To-do" ? "" : value });
      return;
    }
    if (value === "To-do") alter(target, { check: !target.check, done: false });
    else alter(target, { tag: target.tag === value ? "" : value });
  }
  function open(title: string) {
    show(title);
    setEntry("");
  }
  function pick(title: string) {
    open(title);
    setTimeout(() => upload.current?.click(), 0);
  }
  async function attach(file: File) {
    if (file.size > 600000) {
      notify("Choose a file smaller than 600 KB.");
      return;
    }
    const kind = file.type.startsWith("image/") ? "image" : "file";
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string")
        add("", kind, { source: reader.result, filename: file.name });
    });
    reader.readAsDataURL(file);
  }
  function selectedCell() {
    const editor = target && editors.current.get(target.id);
    const grid = editor?.querySelector("table");
    if (!grid || !editor || !target) return;
    const node = range.current?.startContainer;
    const cell = (node instanceof Element ? node : node?.parentElement)?.closest("td");
    const focusCell = cell && grid.contains(cell) ? cell : grid.rows[0].cells[0];
    return {
      grid,
      item: target,
      editor,
      cell: focusCell,
      row: (focusCell.parentElement as HTMLTableRowElement).rowIndex,
      col: focusCell.cellIndex,
    };
  }
  function modifyTable(action: string) {
    const t = selectedCell();
    if (!t) {
      notify("Select a table cell first");
      return;
    }
    const { grid, cell, row, col, item, editor } = t;
    const rows = Array.from(grid.rows, (r) => Array.from(r.cells, (c) => c.textContent || ""));
    if (action === "Edit cell") {
      open(action);
      setEntry(cell.textContent || "");
      return;
    }
    if (action === "Clear cell") cell.innerHTML = "<br>";
    if (action === "Edit table" || action === "Paste cells") {
      open(action);
      setEntry(action === "Edit table" ? rows.map((r) => r.join("\t")).join("\n") : "");
      return;
    }
    if (action === "Copy as text") {
      void navigator.clipboard
        .writeText(rows.map((r) => r.join("\t")).join("\n"))
        .catch(() => notify("Clipboard unavailable"));
      return;
    }
    if (action === "Swap rows and columns") {
      const transposed = rows[0].map((_, i) => rows.map((r) => escapeText(r[i] || "")));
      grid.outerHTML = table(transposed);
    }
    if (action.startsWith("Row ")) {
      const r = grid.insertRow(row + (action === "Row below" ? 1 : 0));
      for (let j = 0; j < rows[0].length; j++) r.insertCell().innerHTML = "<br>";
    }
    if (action.startsWith("Column ")) {
      for (const r of grid.rows)
        r.insertCell(col + (action === "Column right" ? 1 : 0)).innerHTML = "<br>";
    }
    if (action === "Delete row" && rows.length > 1) grid.deleteRow(row);
    if (action === "Delete column" && rows[0].length > 1)
      for (const r of grid.rows) r.deleteCell(col);
    alter(item, { html: clean(editor.innerHTML) });
  }
  function writeTable() {
    const rows = entry
      .split("\n")
      .slice(0, 100)
      .map((r) => r.split("\t").slice(0, 25));
    if (dialog === "Paste cells") {
      const t = selectedCell();
      if (!t) return;
      rows.forEach((r, y) => {
        const dest = t.grid.rows[t.row + y] || t.grid.insertRow();
        for (let i = dest.cells.length; i < t.col + r.length; i++) dest.insertCell();
        r.forEach((s, x) => (dest.cells[t.col + x].textContent = s));
      });
      const w = Math.max(...Array.from(t.grid.rows, (r) => r.cells.length));
      for (const r of t.grid.rows) while (r.cells.length < w) r.insertCell();
      alter(t.item, { html: clean(t.editor.innerHTML) });
    } else {
      const w = Math.max(...rows.map((r) => r.length));
      const html = table(
        rows.map((r) => Array.from({ length: w }, (_, i) => escapeText(r[i] || ""))),
      );
      if (dialog === "Edit table" && target) alter(target, { html });
      else add(html);
    }
    show("");
  }
  function reviseGrid(action: string) {
    const rows = entry.split("\n").map((r) => r.split("\t"));
    if (action === "Add row") rows.push(rows[0].map(() => ""));
    if (action === "Remove row" && rows.length > 1) rows.pop();
    if (action === "Add column") for (const row of rows) row.push("");
    if (action === "Remove column") for (const row of rows) if (row.length > 1) row.pop();
    setEntry(rows.map((r) => r.join("\t")).join("\n"));
  }
  function saveVersion() {
    const snapshot = { ...page, versions: undefined };
    patch({
      versions: [{ at: new Date().toLocaleString(), snapshot }, ...(page.versions || [])].slice(
        0,
        25,
      ),
    });
    notify("Version saved");
  }
  function exportBackup(native = true) {
    download(
      native ? "Studio-notebook.notebook" : "notebooks.json",
      JSON.stringify(pages, null, 2),
      "application/json",
    );
  }
  async function importBook(f: File) {
    try {
      const parsed = JSON.parse(await f.text());
      if (!Array.isArray(parsed) || !parsed.some((p) => !p.deleted)) throw Error();
      const imported: Page[] = parsed.map((p: Page) => {
        if (
          typeof p.title !== "string" ||
          typeof p.section !== "string" ||
          typeof p.book !== "string" ||
          !Array.isArray(p.items) ||
          !Array.isArray(p.ink)
        )
          throw Error();
        return Object.assign(blank(p.title, p.section, [], p.book), {
          date: String(p.date),
          paper: p.paper,
          items: p.items.map((i) => {
            if (
              ![i.x, i.y, i.w].every(Number.isFinite) ||
              typeof i.html !== "string" ||
              typeof i.source !== "string" ||
              (i.source && !i.source.startsWith("data:"))
            )
              throw Error();
            return Object.assign(makeItem(i.x, i.y, clean(i.html), i.w, String(i.kind)), {
              source: i.source,
              filename: String(i.filename || ""),
              check: !!i.check,
              done: !!i.done,
              tag: String(i.tag || ""),
            });
          }),
          ink: p.ink.filter(
            (l) =>
              typeof l.d === "string" && typeof l.color === "string" && Number.isFinite(l.width),
          ),
          favorite: !!p.favorite,
          deleted: !!p.deleted,
        });
      });
      set(imported);
      jump(imported.find((p) => !p.deleted)!.id);
      switchTab("Home");
    } catch {
      notify("Choose a notebook backup created in this demo.");
    }
  }
  function markdown() {
    const body = page.items
      .map((i) => (i.check ? (i.done ? "- [x] " : "- [ ] ") : "") + textOf(i.html) + i.filename)
      .join("\n\n");
    download(
      (page.title || "Untitled") + ".md",
      "# " + page.title + "\n\n" + body,
      "text/markdown",
    );
  }
  async function png() {
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(3400, extent);
    canvas.height = Math.min(8000, height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = /^#[a-fA-F0-9]{6}$/.test(page.paper) ? page.paper : "#fff";
    ctx.fillRect(0, 0, extent, height);
    ctx.fillStyle = "#171717";
    ctx.font = "32px Arial";
    ctx.fillText(page.title, 48, 72);
    for (const i of page.items) {
      if (i.kind === "image") {
        const img = document.createElement("img");
        img.src = i.source;
        await img.decode().catch(() => {});
        if (img.naturalWidth)
          ctx.drawImage(img, i.x, i.y, i.w, (i.w * img.naturalHeight) / img.naturalWidth);
        continue;
      }
      const node = editors.current.get(i.id);
      ctx.font = i.html.startsWith("<h") ? "bold 20px Arial" : "16px Arial";
      const rowsOfText = (
        (i.check ? (i.done ? "☑ " : "☐ ") : "") + (node?.innerText || i.filename || i.kind)
      ).split("\n");
      let y = i.y + 16;
      for (const line of rowsOfText) {
        let text = "";
        for (const word of line.split(" ")) {
          if (ctx.measureText(text + word).width > i.w) {
            ctx.fillText(text, i.x, y);
            y += 22;
            text = "";
          }
          text += word + " ";
        }
        ctx.fillText(text, i.x, y);
        y += 22;
      }
    }
    for (const line of page.ink) {
      ctx.strokeStyle = line.color;
      ctx.lineWidth = line.width;
      ctx.stroke(new Path2D(line.d));
    }
    canvas.toBlob((blob) => {
      if (blob) download((page.title || "Notebook") + ".png", blob);
    });
  }
  function findInPages() {
    const matches = (text: string) => {
      const a = sensitive ? text : text.toLowerCase(),
        b = sensitive ? entry : entry.toLowerCase();
      return whole ? a.split(/[^\p{L}\p{N}]+/u).includes(b) : a.includes(b);
    };
    const scoped = pages.filter(
      (p) =>
        scope === "All notebooks" ||
        (scope === "This notebook" ? p.book === page.book : p === page),
    );
    const results: { p: Page; id: string; summary: string }[] = [];
    for (const p of scoped) {
      if (content !== "Note text" && matches(p.title))
        results.push({ p, id: "", summary: p.title });
      if (content !== "Titles")
        for (const i of p.items) {
          const summary = textOf(i.html);
          if (matches(summary)) results.push({ p, id: i.id, summary });
        }
    }
    return results;
  }
  function replaceAll() {
    if (!entry) return;
    const changed = findInPages();
    const replacement = (value: string) =>
      value.replace(
        new RegExp(entry.replace(/[.*+?^$()|[\]\\]/g, "\\$&"), sensitive ? "g" : "gi"),
        () => substitution,
      );
    set(
      all.map((p) => {
        const ids = changed.filter((hit) => hit.p === p).map((hit) => hit.id);
        if (!ids.length) return p;
        const items = p.items.map((i) => {
          if (!ids.includes(i.id)) return i;
          const template = document.createElement("template");
          template.innerHTML = clean(i.html);
          const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
          while (walker.nextNode())
            walker.currentNode.nodeValue = replacement(walker.currentNode.nodeValue || "");
          return { ...i, html: template.innerHTML };
        });
        return { ...p, items, title: ids.includes("") ? replacement(p.title) : p.title };
      }),
    );
    notify(changed.length + " results updated");
    show("");
  }
  function visit(p: Page, id = "") {
    if (p.id !== page.id) jump(p.id);
    show("");
    choose(id);
    requestAnimationFrame(() =>
      document.getElementById("nb-" + id)?.scrollIntoView({ block: "center" }),
    );
  }
  function arrange(delta: number) {
    if (!target) return;
    const items = page.items.slice(),
      pos = items.indexOf(target);
    items.splice(pos, 1);
    items.splice(Math.max(0, pos + delta), 0, target);
    patch({ items });
  }
  function sizeDialog() {
    if (!target) return;
    setBox([target.x, target.y, target.w]);
    open("Size and position");
  }
  function output() {
    const text = page.items
      .map(
        (i) =>
          (i.check ? (i.done ? "[x] " : "[ ] ") : "") +
          textOf(i.html) +
          (i.filename ? " " + i.filename : ""),
      )
      .join("\n\n");
    const ink = page.ink
      .map(
        (line) =>
          '<path d="' +
          line.d.replace(/[^MLQCHVZa0-9 .-]/g, "") +
          '" stroke="' +
          line.color.replace(/[^0-9a-f#]/gi, "") +
          '" stroke-width="' +
          Number(line.width) +
          '" fill="none"/>',
      )
      .join("");
    const body = page.items
      .map(
        (i) =>
          '<div style="position:absolute;left:' +
          Number(i.x) +
          "px;top:" +
          Number(i.y) +
          "px;width:" +
          Number(i.w) +
          'px">' +
          (i.check ? (i.done ? "☑ " : "☐ ") : "") +
          clean(i.html) +
          " " +
          escapeText(i.tag || i.filename) +
          (i.kind === "image" &&
          /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(i.source)
            ? '<img style="max-width:100%" src="' + i.source + '">'
            : "") +
          "</div>",
      )
      .join("");
    download(
      (page.title || "Notebook") + ".html",
      '<!doctype html><meta charset="utf-8"><title>' +
        escapeText(page.title) +
        '</title><style>body{font:16px/1.45 Arial}h2,ul,ol{margin:0}table{border-collapse:collapse;width:100%}td{padding:8px;border:1px solid #ddd}</style><h1 style="position:absolute;left:48px;top:12px">' +
        escapeText(page.title) +
        "</h1>" +
        body +
        '<svg style="position:absolute;inset:0;pointer-events:none" width="' +
        extent +
        '" height="' +
        height +
        '">' +
        ink +
        '</svg><details style="position:absolute;top:' +
        height +
        'px"><summary>Plain text</summary><pre>' +
        escapeText(text) +
        "</pre></details>",
      "text/html",
    );
  }
  function start(e: PointerEvent<HTMLButtonElement>, item: Item, resize: boolean) {
    e.currentTarget.setPointerCapture(e.pointerId);
    cursor.current = { item, x: e.clientX, y: e.clientY, resize };
    choose(item.id);
  }
  function position(e: PointerEvent) {
    const origin = cursor.current;
    if (!origin) return;
    const i = origin.item,
      dx = Math.round((e.clientX - origin.x) / ratio),
      dy = Math.round((e.clientY - origin.y) / ratio);
    drag(
      origin.resize
        ? { ...i, w: Math.min(1600, Math.max(80, i.w + dx)) }
        : { ...i, x: Math.max(20, i.x + dx), y: Math.max(12, i.y + dy) },
    );
  }
  function end() {
    if (ghost) alter(ghost, ghost);
    cursor.current = null;
    drag(null);
  }
  function coord(e: PointerEvent) {
    const rect = board.current!.getBoundingClientRect();
    return (
      Math.round((e.clientX - rect.left) / ratio) + " " + Math.round((e.clientY - rect.top) / ratio)
    );
  }
  function finishLine() {
    if (stroke) patch({ ink: [...page.ink, stroke] });
    trace(null);
  }
  function modeChange(value: string) {
    draw(value);
    displayInk(true);
  }
  function viewFull() {
    full(!hide);
    showNav(hide && innerWidth > 900);
  }
  const noTarget = !target;
  const style = (name: string, icon: LucideIcon, cmd: string, arg?: string): Action => ({
    name,
    icon,
    action: () => command(cmd, arg),
  });
  const clipboardGroup: Group = {
    name: "Clipboard",
    buttons: [
      { name: "Paste", icon: Clipboard, action: () => clipboard("Paste"), big: true },
      { name: "Cut", icon: Scissors, action: () => clipboard("Cut"), disabled: noTarget },
      { name: "Copy", icon: Copy, action: () => clipboard("Copy"), disabled: noTarget },
      { name: "Delete", icon: Trash2, action: remove, disabled: noTarget },
    ],
  };
  const format: Group[] = [
    {
      name: "Text",
      buttons: [
        { name: "Font and size", icon: Type, action: () => open("Font and size") },
        style("Bold", Bold, "bold"),
        style("Italic", Italic, "italic"),
        style("Underline", Underline, "underline"),
        style("Strikethrough", Strikethrough, "strikeThrough"),
        {
          name: "Larger text",
          icon: Type,
          action: () =>
            command(
              "fontSize",
              String(Math.min(7, +document.queryCommandValue("fontSize") + 1 || 4)),
            ),
        },
        {
          name: "Smaller text",
          icon: Type,
          action: () =>
            command(
              "fontSize",
              String(Math.max(1, +document.queryCommandValue("fontSize") - 1 || 2)),
            ),
        },
        { name: "Text color", icon: Droplet, action: () => open("Text color") },
        style("Highlight", Highlighter, "hiliteColor", "#fde68a"),
      ],
    },
    {
      name: "Lists and alignment",
      buttons: [
        style("Bulleted list", List, "insertUnorderedList"),
        style("Numbered list", ListOrdered, "insertOrderedList"),
        style("Left", AlignLeft, "justifyLeft"),
        style("Center", AlignCenter, "justifyCenter"),
        style("Right", AlignRight, "justifyRight"),
      ],
    },
    {
      name: "Styles",
      buttons: [
        style("Title", Type, "formatBlock", "h1"),
        style("Heading", Type, "formatBlock", "h2"),
        style("Body text", Type, "formatBlock", "p"),
        style("Clear formatting", Eraser, "removeFormat"),
      ],
    },
  ];
  const tags: Group = {
    name: "Tags",
    buttons: [
      {
        name: "To-do",
        icon: SquareCheckBig,
        action: () => tag("To-do"),
        big: true,
        active: target?.check,
      },
      {
        name: "Important",
        icon: Star,
        action: () => tag("★"),
        active: target?.tag === "★",
        disabled: noTarget,
      },
      {
        name: "Question",
        icon: CircleHelp,
        action: () => tag("?"),
        active: target?.tag === "?",
        disabled: noTarget,
      },
      { name: "All tags", icon: Tag, action: () => open("All tags") },
    ],
  };
  function dialogButton(name: string, icon: LucideIcon, disabled = false): Action {
    return act(name, icon, () => open(name), disabled);
  }
  const canTable = !selectedCell();
  function tableActions(name: string, labels: string[], icon: LucideIcon) {
    return ribbonGroup(
      name,
      ...labels.map((label) => act(label, icon, () => modifyTable(label), canTable)),
    );
  }
  function drawing(name: string, icon: LucideIcon) {
    return act(name, icon, () => modeChange(name), false, mode === name);
  }
  const undoActions = [
    act("Undo", Undo2, () => undo?.(), !undo),
    act("Redo", Redo2, () => redo?.(), !redo),
  ];
  const sets: Record<string, Group[]> = {
    Home: [clipboardGroup, ...format, tags],
    Insert: [
      ribbonGroup(
        "Page",
        act("New page", FilePlus, () => makePage()),
        act("Text box", Type, () => add()),
        dialogButton("From template", LayoutTemplate),
        act("Divider", Minus, () => add("<hr>")),
      ),
      ribbonGroup(
        "Notebook",
        act("Section", Plus, () => open("New section")),
        act("Section group", BookPlus, () => open("New section group")),
      ),
      ribbonGroup(
        "Content",
        act("Table", Table2, () => {
          open("Insert table");
          setEntry("Column 1\tColumn 2\tColumn 3\n\t\t\n\t\t");
        }),
        act("Image", Image, () => pick("Image")),
        act("File", Paperclip, () => pick("Attachment")),
        dialogButton("Link", Link),
        dialogButton("Symbol", Omega),
      ),
      ribbonGroup(
        "Date and time",
        act("Date", Calendar, () => add(new Date().toLocaleDateString())),
        act("Time", ClockIcon, () => add(new Date().toLocaleTimeString())),
        act("Date and time", ClockIcon, () => add(new Date().toLocaleString())),
      ),
    ],
    Draw: [
      ribbonGroup(
        "Tools",
        drawing("Select", MousePointer),
        drawing("Text", Type),
        drawing("Eraser", Eraser),
      ),
      ribbonGroup(
        "Pens",
        drawing("Pen", Pencil),
        drawing("Highlighter", Highlighter),
        dialogButton("Ink color", Droplet),
        dialogButton("Stroke width", Minus),
      ),
      ribbonGroup(
        "Shapes",
        drawing("Rectangle", Square),
        drawing("Ellipse", Circle),
        drawing("Line", Slash),
      ),
      ribbonGroup(
        "Ink",
        ...undoActions,
        act("Clear ink", Trash2, () => patch({ ink: [] }), !page.ink.length),
      ),
    ],
    Format: [
      ribbonGroup(
        "Character",
        style("Superscript", Superscript, "superscript"),
        style("Subscript", Subscript, "subscript"),
      ),
      ribbonGroup(
        "Copy style",
        act(
          "Copy style",
          Copy,
          () => {
            if (target) copyStyle(target);
          },
          noTarget,
        ),
        act(
          "Apply style",
          Clipboard,
          () => {
            if (target && savedStyle)
              alter(target, {
                spacing: savedStyle.spacing,
                kind: savedStyle.kind,
                indent: savedStyle.indent,
              });
          },
          !savedStyle || noTarget,
        ),
      ),
      ribbonGroup(
        "Paragraph",
        act(
          "Indent",
          IndentIncrease,
          () => target && alter(target, { indent: (target.indent || 0) + 16 }),
          noTarget,
        ),
        act(
          "Outdent",
          IndentDecrease,
          () => target && alter(target, { indent: Math.max(0, (target.indent || 0) - 16) }),
          noTarget,
        ),
        ...["Single spacing", "Normal spacing", "Double spacing"].map((s, i) =>
          act(s, AlignLeft, () => target && alter(target, { spacing: [1, 1.45, 2][i] }), noTarget),
        ),
        dialogButton("Paragraph settings…", AlignLeft, noTarget),
      ),
      ribbonGroup(
        "Arrange",
        act("Size and position", MoveDiagonal2, sizeDialog, noTarget),
        act("Bring forward", ChevronUp, () => arrange(1), noTarget),
        act("Send backward", ChevronDown, () => arrange(-1), noTarget),
      ),
    ],
    Table: [
      tableActions("Cells", ["Edit cell", "Clear cell", "Edit table"], Table2),
      tableActions("Rows", ["Row above", "Row below", "Delete row"], Rows3),
      tableActions("Columns", ["Column left", "Column right", "Delete column"], Columns3),
      tableActions("Data", ["Copy as text", "Paste cells", "Swap rows and columns"], Clipboard),
    ],
    Page: [
      ribbonGroup(
        "History",
        ...undoActions,
        act("Save version", Save, saveVersion),
        dialogButton("Version history", History),
      ),
      ribbonGroup(
        "Find",
        dialogButton("Search", Search),
        dialogButton("Replace", Replace),
        act("Tags", Tag, () => open("All tags")),
      ),
      ribbonGroup(
        "This page",
        act("Rename", Pencil, () => {
          open("Rename");
          setEntry(page.title);
        }),
        act("Favorite", Star, () => patch({ favorite: !page.favorite }), false, page.favorite),
        dialogButton("Word count", Type),
      ),
      ribbonGroup(
        "Notebook",
        dialogButton("Recent changes", History),
        dialogButton("Deleted pages", Trash2),
      ),
    ],
    View: [
      ribbonGroup(
        "Layout",
        act("Focus mode", Maximize, viewFull),
        act("Section tabs", PanelTop, () => sections(!tabs), false, tabs),
        act("Navigation", PanelLeft, () => showNav(!nav), false, nav),
        act("Hide ribbon", ChevronUp, () => expand(false)),
      ),
      ribbonGroup(
        "Paper",
        ...["Plain", "Ruled", "Grid", "Dots"].map((s) =>
          act(s, Grid2X2, () => rule(s), false, lines === s),
        ),
        dialogButton("Paper color", Droplet),
      ),
      ribbonGroup(
        "Zoom",
        act("Zoom out", Minus, () => changeZoom(zoom - 10)),
        act("Zoom in", Plus, () => changeZoom(zoom + 10)),
        act("100%", Maximize, () => changeZoom(100)),
        act("Fit width", MoveDiagonal2, () => {
          initialScale.current = true;
          fit();
        }),
      ),
      ribbonGroup(
        "Page list",
        act("Previews", BookOpen, () => preview(!previews), false, previews),
        act("Dates", Calendar, () => showDates(!dates), false, dates),
        act("Selection toolbar", Type, () => tools(!selectionTools), false, selectionTools),
      ),
      ribbonGroup(
        "Go",
        act("Back", ChevronLeft, () => step(-1), pointer === 0),
        act("Forward", ChevronRight, () => step(1), pointer >= trail.length - 1),
        act("Reset panes", PanelLeft, () => {
          showNav(true);
          sections(false);
          initialScale.current = true;
          fit();
        }),
      ),
      ribbonGroup(
        "Appearance",
        act("Dark mode", Moon, () =>
          changeTheme(document.documentElement.classList.contains("dark") ? "light" : "dark"),
        ),
      ),
      ribbonGroup(
        "Help",
        dialogButton("Shortcuts", Keyboard),
        dialogButton("About", CircleHelp),
        act("Download backup", Download, () => exportBackup()),
      ),
    ],
  };
  const backstage: Record<string, () => void> = {
    Back: () => switchTab("Home"),
    "New notebook": () => open("New notebook"),
    "Open / Import": () => pick("Open / Import"),
    Save: save,
    "Export notebook": () => exportBackup(),
    "Export native backup": () => exportBackup(),
    "Export recovery copy": () => exportBackup(false),
    "Export Markdown": markdown,
    "Export HTML": output,
    "Export PNG": () => void png(),
    "About Notebook": () => open("About"),
  };
  function render(action: Action) {
    const Icon = action.icon;
    return (
      <button
        key={action.name}
        className={action.big || tab === "Draw" ? "big" : ""}
        title={action.name}
        aria-label={action.name}
        aria-pressed={action.active}
        disabled={action.disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={action.action}
      >
        <Icon size={16} />
        {(!compact || action.name === "Font and size") && (compact ? "Font / size" : action.name)}
      </button>
    );
  }
  function noteContent(i: Item): ReactNode {
    if (i.kind === "chart") return <Chart />;
    if (i.kind === "image") return <img src={i.source} alt={i.filename} />;
    if (i.kind === "file")
      return (
        <a className="nb-file" download={i.filename} href={i.source}>
          <Paperclip size={22} />
          <div>
            <strong>{i.filename}</strong>
            {Math.ceil((i.source.length * 0.75) / 1024)} KB · Download attachment
          </div>
          <Download size={15} />
        </a>
      );
    return (
      <>
        {i.check && (
          <input
            type="checkbox"
            aria-label={"Complete " + textOf(i.html)}
            checked={i.done}
            onChange={() => alter(i, { done: !i.done })}
          />
        )}
        <div
          className="nb-edit"
          aria-label="Note text"
          role="textbox"
          contentEditable
          suppressContentEditableWarning
          ref={(node) => {
            if (node) editors.current.set(i.id, node);
            else editors.current.delete(i.id);
          }}
          onInput={(e) => alter(i, { html: clean(e.currentTarget.innerHTML) })}
          onPaste={(e) => {
            e.preventDefault();
            document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
          }}
          onDrop={(e) => e.preventDefault()}
        />
        {i.tag && <span>{i.tag}</span>}
      </>
    );
  }
  return (
    <>
      <Header
        hideHistory
        icon={NotebookPen}
        subtitle={page.title}
        actions={
          <Button variant="primary" onClick={() => exportBackup()}>
            <Download size={15} />
            Export
          </Button>
        }
      />
      <div className={"ws-column nb-root" + (compact ? " nb-mini" : "")}>
        <input
          ref={upload}
          type="file"
          hidden
          accept={dialog === "Image" ? "image/*" : undefined}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              if (dialog === "Open / Import") void importBook(f);
              else void attach(f);
            }
            e.target.value = "";
            show("");
          }}
        />
        {tab === "File" && (
          <div className="nb-backstage ws-split">
            <aside>
              {Object.entries(backstage).map(([label, action]) => (
                <button key={label} onClick={action}>
                  {label === "Back" && <ChevronLeft size={16} />}
                  {label}
                </button>
              ))}
            </aside>
            <section className="ws-scroll">
              <h2>Your notebooks</h2>
              <p>Open a notebook to continue editing.</p>
              {books.map((book) => (
                <button
                  key={book}
                  onClick={() => {
                    jump(pages.find((p) => p.book === book)!.id);
                    switchTab("Home");
                  }}
                >
                  <BookOpen size={17} />
                  <div>
                    {book}
                    <small>
                      {new Set(pages.filter((p) => p.book === book).map((p) => p.section)).size}{" "}
                      sections · {pages.filter((p) => p.book === book).length} pages · Stored on
                      this device
                    </small>
                  </div>
                </button>
              ))}
              <p>Save a .notebook backup to open your notes on another device.</p>
            </section>
          </div>
        )}
        {!hide && tab !== "File" && (
          <>
            <div className="ws-toolbar nb-tabs">
              <Tool
                className="nb-show"
                icon={PanelLeft}
                label="Notebooks"
                onClick={() => showNav(!nav)}
              />
              {panes.map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    switchTab(t);
                    expand(true);
                    if (t !== "Draw") draw("Select");
                  }}
                >
                  {t}
                </button>
              ))}
              <div className="ws-spacer" />
              <Tool
                label={ribbon ? "Collapse ribbon" : "Expand ribbon"}
                icon={ribbon ? ChevronUp : ChevronDown}
                onClick={() => expand(!ribbon)}
              />
            </div>
            {ribbon && (
              <div className="nb-ribbon">
                {sets[tab].map((group) => (
                  <div key={group.name} className="nb-group">
                    <div>{group.buttons.map(render)}</div>
                    <span>{group.name}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
        {tab !== "File" && (
          <>
            {tabs && !hide && (
              <div className="ws-toolbar">
                {[...new Set(pages.filter((p) => p.book === page.book).map((p) => p.section))].map(
                  (section) => (
                    <Button
                      variant={section === page.section ? "outline" : "ghost"}
                      key={section}
                      onClick={() =>
                        jump(pages.find((p) => p.book === page.book && p.section === section)!.id)
                      }
                    >
                      {section}
                    </Button>
                  ),
                )}
              </div>
            )}
            <div className="ws-split nb-work">
              {nav && (
                <>
                  <button
                    className="nk-shade"
                    aria-label="Close notebooks"
                    onClick={() => showNav(false)}
                  />
                  <aside className="ws-column nb-tree">
                    <div className="ws-toolbar">
                      Notebooks
                      <span className="ws-spacer" />
                      <Menu
                        label="Sort pages"
                        trigger={<ArrowDownUp size={15} />}
                        items={[
                          ...[
                            "Manual order",
                            "Title (A–Z)",
                            "Title (Z–A)",
                            "Date modified (newest first)",
                            "Date created (newest first)",
                          ].map((label) => ({
                            label,
                            checked: sorted === label,
                            onClick: () => sort(label),
                          })),
                          {
                            label: "Show page previews",
                            checked: previews,
                            onClick: () => preview(!previews),
                          },
                          {
                            label: "Show page dates",
                            checked: dates,
                            onClick: () => showDates(!dates),
                          },
                        ]}
                      />
                      <Menu
                        trigger={<Plus size={15} />}
                        label="New page, section or notebook"
                        items={[
                          { label: "New page", onClick: () => makePage() },
                          { label: "New section group", onClick: () => open("New section group") },
                          { label: "New section", onClick: () => open("New section") },
                          { label: "New notebook", onClick: () => open("New notebook") },
                        ]}
                      />
                    </div>
                    <div className="ws-scroll">
                      {books.map((book) => (
                        <div key={book}>
                          <button
                            onClick={() => toggle(book)}
                            aria-expanded={!closed.includes(book)}
                          >
                            {closed.includes(book) ? (
                              <ChevronRight size={14} />
                            ) : (
                              <ChevronDown size={14} />
                            )}
                            <BookOpen size={14} />
                            {book}
                          </button>
                          {!closed.includes(book) &&
                            [
                              ...new Set(
                                pages.filter((p) => p.book === book).map((p) => p.section),
                              ),
                            ].map((section, i) => {
                              const key = book + ":" + section;
                              const list = pages.filter(
                                (p) => p.book === book && p.section === section,
                              );
                              if (sorted.startsWith("Title"))
                                list.sort(
                                  (a, b) =>
                                    (sorted.includes("A–Z") ? 1 : -1) *
                                    a.title.localeCompare(b.title),
                                );
                              if (sorted.startsWith("Date")) {
                                const prop = sorted.includes("modified") ? "modified" : "created";
                                list.sort((a, b) => (b[prop] || 0) - (a[prop] || 0));
                              }

                              return (
                                <div key={section}>
                                  <button
                                    className="nb-section"
                                    onContextMenu={(e) => {
                                      e.preventDefault();
                                      jump(list[0].id);
                                      show("Section actions");
                                    }}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={(e) => {
                                      const id = e.dataTransfer.getData("application/x-note-page");
                                      if (id) {
                                        set(
                                          all.map((item) =>
                                            item.id === id ? { ...item, book, section } : item,
                                          ),
                                        );
                                        fold(closed.filter((t) => t !== key));
                                      }
                                    }}
                                    aria-expanded={!closed.includes(key)}
                                    onClick={() => toggle(key)}
                                  >
                                    <i
                                      style={{
                                        background: ["#955db5", "#459adb", "#65b172", "#e6924b"][
                                          i % 4
                                        ],
                                      }}
                                    />
                                    {section}
                                  </button>
                                  {!closed.includes(key) && (
                                    <>
                                      {list.map((p) => (
                                        <button
                                          className="nb-page"
                                          draggable
                                          onDragStart={(e) =>
                                            e.dataTransfer.setData("application/x-note-page", p.id)
                                          }
                                          onContextMenu={(e) => {
                                            e.preventDefault();
                                            jump(p.id);
                                            show("Page actions");
                                          }}
                                          onDragOver={(e) => e.preventDefault()}
                                          onDrop={(e) => {
                                            const id =
                                              e.dataTransfer.getData("application/x-note-page");
                                            const source = all.find((d) => d.id === id);
                                            if (source && source !== p) {
                                              const next = all.filter((d) => d !== source);
                                              next.splice(next.indexOf(p), 0, {
                                                ...source,
                                                section: p.section,
                                                book: p.book,
                                              });
                                              set(next);
                                              sort("Manual order");
                                            }
                                          }}
                                          key={p.id}
                                          aria-current={page === p}
                                          onClick={() => jump(p.id)}
                                        >
                                          {p.favorite && <Star size={12} />}
                                          <span>
                                            {p.title || "Untitled"}
                                            {previews && (
                                              <small>{textOf(p.items[0]?.html || "")}</small>
                                            )}
                                            {dates && <small>{p.date}</small>}
                                          </span>
                                        </button>
                                      ))}
                                      <button
                                        className="nb-page nb-new"
                                        onClick={() => makePage(section, book)}
                                      >
                                        <Plus size={14} />
                                        Add page
                                      </button>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      ))}
                    </div>
                  </aside>
                </>
              )}
              <div
                ref={view}
                style={{ backgroundColor: page.paper.startsWith("#") ? page.paper : undefined }}
                className={"ws-scroll nb-viewport nb-" + lines}
                data-paper={page.paper}
              >
                <div
                  style={{
                    width: extent * ratio,
                    height: height * ratio,
                    position: "relative",
                    overflow: "hidden",
                  }}
                >
                  <div
                    className="nb-canvas"
                    style={{ width: extent, height, transform: "scale(" + ratio + ")" }}
                    ref={board}
                    onPointerDown={(e) => {
                      if (e.currentTarget === e.target) choose("");
                    }}
                    onDoubleClick={(e) => {
                      if (e.currentTarget === e.target)
                        add("", "text", { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY });
                    }}
                  >
                    <input
                      className="nb-title"
                      aria-label="Page title"
                      placeholder="Untitled"
                      value={page.title}
                      onChange={(e) => patch({ title: e.target.value })}
                    />
                    <div className="nb-date">{page.date}</div>
                    {page.items.map((original) => {
                      const i = ghost?.id === original.id ? ghost : original;
                      return (
                        <div
                          key={i.id}
                          id={"nb-" + i.id}
                          data-type={i.kind}
                          className={
                            "nb-item" +
                            (i.done ? " done" : "") +
                            (i.id === selected ? " selected" : "")
                          }
                          style={{
                            left: i.x,
                            top: i.y,
                            width: i.w,
                            lineHeight: i.spacing || 1.45,
                            paddingLeft: i.indent || 0,
                          }}
                          onFocus={() => choose(i.id)}
                          onPointerDown={() => choose(i.id)}
                        >
                          {noteContent(i)}
                          {selectionTools && selected === i.id && (
                            <div className="nb-floating">
                              {format[0].buttons.slice(1, 5).map(render)}
                            </div>
                          )}
                          {[false, true].map((resize) => (
                            <button
                              key={String(resize)}
                              className={resize ? "nb-resize" : "nb-move"}
                              aria-label={resize ? "Resize note" : "Move note"}
                              onPointerDown={(e) => start(e, i, resize)}
                              onPointerMove={position}
                              onPointerUp={end}
                              onPointerCancel={() => {
                                cursor.current = null;
                                drag(null);
                              }}
                              onKeyDown={(e) => {
                                if (!e.key.startsWith("Arrow")) return;
                                e.preventDefault();
                                const dx =
                                    e.key === "ArrowLeft" ? -8 : e.key === "ArrowRight" ? 8 : 0,
                                  dy = e.key === "ArrowUp" ? -8 : e.key === "ArrowDown" ? 8 : 0;
                                alter(
                                  i,
                                  resize
                                    ? { w: Math.max(80, i.w + dx) }
                                    : { x: Math.max(0, i.x + dx), y: Math.max(0, i.y + dy) },
                                );
                              }}
                            >
                              {resize ? <MoveDiagonal2 size={16} /> : <GripHorizontal size={18} />}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                    {inkVisible && (
                      <svg
                        className="nb-ink"
                        width={extent}
                        height={height}
                        style={{
                          pointerEvents: mode === "Select" ? "none" : "auto",
                          cursor: mode === "Eraser" ? "cell" : "crosshair",
                        }}
                        onPointerDown={(e) => {
                          if (mode === "Eraser") return;
                          shapeStart.current = coord(e).split(" ").map(Number);
                          if (mode === "Text") {
                            add("", "text", { x: shapeStart.current[0], y: shapeStart.current[1] });
                            return;
                          }
                          e.currentTarget.setPointerCapture(e.pointerId);
                          choose("");
                          trace({
                            id: crypto.randomUUID(),
                            d: "M" + coord(e) + " L" + coord(e),
                            color: mode === "Highlighter" ? "#facc1577" : color,
                            width: mode === "Highlighter" ? width * 6 : width,
                          });
                        }}
                        onPointerMove={(e) => {
                          if (stroke) {
                            const [x, y] = shapeStart.current,
                              [dx, dy] = coord(e).split(" ").map(Number);
                            let d = stroke.d + " L" + dx + " " + dy;
                            if (mode === "Line") d = "M" + x + " " + y + " L" + dx + " " + dy;
                            if (mode === "Rectangle")
                              d = "M" + x + " " + y + " H" + dx + " V" + dy + " H" + x + " Z";
                            if (mode === "Ellipse") {
                              const rx = Math.abs(x - dx) / 2,
                                ry = Math.abs(y - dy) / 2;
                              d =
                                "M" +
                                x +
                                " " +
                                (y + dy) / 2 +
                                " a" +
                                rx +
                                " " +
                                ry +
                                " 0 1 0 " +
                                (dx - x) +
                                " 0 a" +
                                rx +
                                " " +
                                ry +
                                " 0 1 0 " +
                                (x - dx) +
                                " 0";
                            }
                            trace({ ...stroke, d });
                          }
                        }}
                        onPointerUp={finishLine}
                        onPointerCancel={() => trace(null)}
                      >
                        {(stroke ? [...page.ink, stroke] : page.ink).map((s) => (
                          <path
                            key={s.id || s.d}
                            d={s.d}
                            fill="none"
                            stroke={s.color}
                            strokeWidth={s.width}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            onClick={() => {
                              if (mode === "Eraser")
                                patch({ ink: page.ink.filter((v) => v !== s) });
                            }}
                          />
                        ))}
                      </svg>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className="ws-status nb-status">
              <span>
                Saved · {page.items.length} notes · {page.ink.length} strokes
              </span>
              <div className="ws-spacer" />
              <Tool label="Zoom out" icon={Minus} onClick={() => changeZoom(zoom - 10)} />
              <input
                type="range"
                min="25"
                max="200"
                value={zoom}
                aria-label="Zoom"
                onChange={(e) => changeZoom(+e.target.value)}
              />
              <Tool label="Zoom in" icon={Plus} onClick={() => changeZoom(zoom + 10)} />
              <button
                onClick={() => {
                  initialScale.current = true;
                  fit();
                }}
              >
                {zoom}%
              </button>
              <Tool label="Full page view" icon={Maximize} active={hide} onClick={viewFull} />
            </div>
          </>
        )}
      </div>
      <Modal
        title={dialog}
        open={!!dialog && !["Image", "Attachment", "Open / Import"].includes(dialog)}
        onClose={() => show("")}
      >
        {dialog === "Page actions" && (
          <div className="nb-box">
            <Button
              onClick={() => {
                open("Rename");
                setEntry(page.title);
              }}
            >
              Rename
            </Button>
            <Button
              onClick={() => {
                duplicate();
                show("");
              }}
            >
              Duplicate
            </Button>
            <Button
              onClick={() => {
                patch({ favorite: !page.favorite });
                show("");
              }}
            >
              {page.favorite ? "Remove favorite" : "Favorite"}
            </Button>
            <Button
              disabled={pages.length < 2}
              variant="danger"
              onClick={() => show("Delete page?")}
            >
              Delete page
            </Button>
          </div>
        )}
        {dialog === "Section actions" && (
          <div className="nb-box">
            <Button
              onClick={() => {
                makePage();
                show("");
              }}
            >
              New page
            </Button>
            <Button
              onClick={() => {
                open("Rename section");
                setEntry(page.section);
              }}
            >
              Rename section
            </Button>
            <Button onClick={() => open("New section")}>New section</Button>
          </div>
        )}
        {dialog === "Version history" && (
          <div className="nb-box">
            {!page.versions?.length && "No saved versions"}
            {page.versions?.map((v) => (
              <Button
                key={v.at}
                onClick={() => {
                  patch({ ...v.snapshot, versions: page.versions });
                  show("");
                }}
              >
                Restore · {v.at}
              </Button>
            ))}
          </div>
        )}
        {dialog === "Deleted pages" && (
          <div className="nb-box">
            {all.length === pages.length && "The recycle bin is empty."}
            {all
              .filter((p) => p.deleted)
              .map((p) => (
                <Button
                  key={p.id}
                  onClick={() => {
                    set(all.map((v) => (v === p ? { ...p, deleted: false } : v)));
                    jump(p.id);
                    show("");
                  }}
                >
                  Restore {p.title}
                </Button>
              ))}
          </div>
        )}
        {dialog === "Recent changes" && (
          <div className="nb-box">
            {pages
              .toSorted((a, b) => (b.modified || 0) - (a.modified || 0))
              .map((p) => (
                <Button key={p.id} onClick={() => visit(p)}>
                  {p.title} · {p.modified ? new Date(p.modified).toLocaleString() : p.date}
                </Button>
              ))}
          </div>
        )}
        {dialog === "Word count" && (
          <div className="nb-box">
            <p>
              {pageText.trim().split(/\s+/).filter(Boolean).length} words · {pageText.length}{" "}
              characters
            </p>
            <p>
              {page.items.length} note containers · {page.ink.length} ink strokes and shapes
            </p>
          </div>
        )}
        {dialog === "From template" && (
          <div className="nb-box">
            {["Blank page", "Meeting notes", "Project checklist", "Ideas and sketches"].map(
              (t, i) => (
                <Button
                  key={t}
                  onClick={() => {
                    const pageItems = [makeItem(48, 130, i ? "<h2>" + t + "</h2>" : "")];
                    if (i)
                      for (const [idx, v] of [
                        ["Agenda", "Discussion", "Next steps"],
                        ["Plan", "Review", "Deliver"],
                        ["Ideas", "Sketches", "References"],
                      ][i - 1].entries())
                        pageItems.push({ ...makeItem(48, 184 + idx * 65, v), check: i === 2 });
                    makePage(page.section, page.book, t, pageItems);
                    show("");
                  }}
                >
                  {t}
                </Button>
              ),
            )}
          </div>
        )}
        {["Search", "Replace"].includes(dialog) && (
          <div className="nb-box">
            <input
              className="ws-input"
              autoFocus
              placeholder="Find what"
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
            />
            {dialog === "Replace" && (
              <input
                className="ws-input"
                placeholder="Replace with"
                value={substitution}
                onChange={(e) => substitute(e.target.value)}
              />
            )}
            <select
              className="ws-input"
              aria-label="Search in"
              value={scope}
              onChange={(e) => searchIn(e.target.value)}
            >
              {["All notebooks", "This notebook", "This page"].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <select
              className="ws-input"
              aria-label="Content"
              value={content}
              onChange={(e) => include(e.target.value)}
            >
              {["All content", "Titles", "Note text"].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <label>
              <input
                type="checkbox"
                checked={sensitive}
                onChange={(e) => matchCase(e.target.checked)}
              />{" "}
              Match case
            </label>
            <label>
              <input type="checkbox" checked={whole} onChange={(e) => words(e.target.checked)} />{" "}
              Whole words
            </label>
            {dialog === "Replace" && (
              <Button variant="primary" disabled={!entry} onClick={replaceAll}>
                Replace All
              </Button>
            )}
            {entry &&
              findInPages().map(({ p, id, summary }) => (
                <Button variant="ghost" key={p.id + id} onClick={() => visit(p, id)}>
                  {p.title} · {summary.slice(0, 58)}
                </Button>
              ))}
          </div>
        )}
        {["Rename", "Rename section", "Link", "Symbol", "Edit cell"].includes(dialog) && (
          <form
            className="nb-box"
            onSubmit={(e) => {
              e.preventDefault();
              if (dialog === "Rename") patch({ title: entry });
              if (dialog === "Rename section" && entry.trim())
                set(
                  all.map((p) =>
                    p.section === page.section && p.book === page.book
                      ? Object.assign({}, p, { section: entry.trim() })
                      : p,
                  ),
                );
              if (dialog === "Link") {
                if (!/^(https?:\/\/|mailto:)/i.test(entry)) {
                  notify("Enter a web or mailto address");
                  return;
                }
                if (target && range.current && !range.current.collapsed)
                  command("createLink", entry);
                else
                  add(
                    '<a href="' +
                      encodeURI(entry).replaceAll('"', "%22") +
                      '">' +
                      escapeText(entry) +
                      "</a>",
                  );
              }
              if (dialog === "Symbol") {
                if (target) command("insertText", entry);
                else add(escapeText(entry));
              }
              if (dialog === "Edit cell") {
                const t = selectedCell();
                if (t) {
                  t.cell.textContent = entry;
                  alter(t.item, { html: clean(t.editor.innerHTML) });
                }
              }
              show("");
            }}
          >
            <input
              autoFocus
              className="ws-input"
              aria-label={dialog}
              placeholder={dialog === "Link" ? "Web address or mailto: address" : dialog}
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
            />
            {dialog === "Symbol" && (
              <div>
                {["→", "✓", "✦", "©", "±", "∆", "↗", "∞"].map((s) => (
                  <Button key={s} onClick={() => setEntry(entry + s)}>
                    {s}
                  </Button>
                ))}
              </div>
            )}
            <Button type="submit" variant="primary">
              OK
            </Button>
          </form>
        )}
        {["Insert table", "Edit table", "Paste cells"].includes(dialog) && (
          <div className="nb-box">
            <textarea
              autoFocus
              aria-label="Table data (TSV)"
              className="ws-input"
              rows={8}
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
            />
            <div>
              {["Add row", "Add column", "Remove row", "Remove column"].map((n) => (
                <Button key={n} onClick={() => reviseGrid(n)}>
                  {n}
                </Button>
              ))}
            </div>
            <Button variant="primary" onClick={writeTable}>
              Save
            </Button>
          </div>
        )}
        {dialog === "Size and position" && target && (
          <div className="nb-box">
            {["X", "Y", "Width"].map((n, index) => (
              <label key={n}>
                {n}{" "}
                <input
                  type="number"
                  className="ws-input"
                  value={box[index]}
                  onChange={(e) => setBox(box.with(index, +e.target.value))}
                />
              </label>
            ))}
            <Button
              onClick={() => {
                alter(target, {
                  x: Math.max(0, box[0]),
                  y: Math.max(0, box[1]),
                  w: Math.max(80, box[2]),
                });
                show("");
              }}
            >
              Apply
            </Button>
          </div>
        )}
        {dialog === "Paragraph settings…" && target && (
          <div className="nb-box">
            <label>
              Line spacing
              <input
                type="range"
                min="1"
                max="3"
                step=".1"
                value={target.spacing || 1.45}
                onChange={(e) => alter(target, { spacing: +e.target.value })}
              />
            </label>
            <label>
              Indent
              <input
                type="number"
                className="ws-input"
                value={target.indent || 0}
                onChange={(e) => alter(target, { indent: Math.max(0, +e.target.value) })}
              />
            </label>
            <Button onClick={() => show("")}>Done</Button>
          </div>
        )}
        {dialog === "Paper color" && (
          <label>
            Page color{" "}
            <input
              type="color"
              value={page.paper.startsWith("#") ? page.paper : "#ffffff"}
              onChange={(e) => patch({ paper: e.target.value })}
            />
          </label>
        )}
        {dialog === "Shortcuts" && (
          <p>
            Double-click the canvas to add a text box. Ctrl + S saves, Ctrl + F searches, Ctrl + H
            replaces text. Ctrl + Z and Ctrl + Y undo and redo. Right-click a page or section for
            more options.
          </p>
        )}
        {dialog === "About" && (
          <p>
            Write, organize, and draw on this device. Download a backup from the File menu to keep a
            portable copy.
          </p>
        )}
        {dialog === "Delete page?" && (
          <Button variant="danger" onClick={trash}>
            Delete {page.title}
          </Button>
        )}
        {dialog.startsWith("New ") && (
          <form
            className="nb-box"
            onSubmit={(e) => {
              e.preventDefault();
              if (!entry.trim()) return;
              if (dialog === "New section group") makePage(entry.trim() + " / Notes");
              else if (dialog === "New section") makePage(entry.trim());
              else makePage("Notes", entry.trim());
              show("");
            }}
          >
            <input
              className="ws-input"
              autoFocus
              placeholder="Name"
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
            />
            <Button variant="primary" type="submit">
              Create
            </Button>
          </form>
        )}
        {dialog === "All tags" && (
          <div className="nb-box">
            {pages.flatMap((p) =>
              p.items
                .filter((i) => i.check || i.tag)
                .map((i) => (
                  <Button key={p.id + i.id} variant="ghost" onClick={() => visit(p, i.id)}>
                    {p.title} · {i.tag || (i.done ? "☑" : "☐")} {textOf(i.html)}
                  </Button>
                )),
            )}
          </div>
        )}
        {dialog === "Font and size" && (
          <div className="nb-box">
            <select
              aria-label="Font"
              className="ws-input"
              value={font}
              onChange={(e) => family(e.target.value)}
            >
              {["Inter", "Arial", "Georgia", "Times New Roman", "Courier New"].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <select
              aria-label="Size"
              className="ws-input"
              value={point}
              onChange={(e) => points(+e.target.value)}
            >
              {[10, 13, 16, 18, 24, 32, 48].map((s, i) => (
                <option value={i + 1} key={s}>
                  {s} px
                </option>
              ))}
            </select>
            <Button
              variant="primary"
              onClick={() => {
                show("");
                command("fontSize");
              }}
            >
              Apply
            </Button>
          </div>
        )}
        {["Ink color", "Stroke width", "Text color"].includes(dialog) && (
          <div className="nb-box">
            <input
              aria-label="Color"
              type="color"
              value={color}
              onChange={(e) => paint(e.target.value)}
            />
            {dialog === "Stroke width" && (
              <label>
                Width{" "}
                <input
                  aria-label="Stroke width"
                  type="range"
                  value={width}
                  min={1}
                  max={30}
                  onChange={(e) => size(+e.target.value)}
                />
              </label>
            )}
            <Button
              variant="primary"
              onClick={() => {
                if (dialog === "Text color") command("foreColor", color);
                else if (mode === "Select") modeChange("Pen");
                show("");
              }}
            >
              Apply
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}
