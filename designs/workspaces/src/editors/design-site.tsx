import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowUpRight,
  BarChart3,
  Bold,
  Check,
  Clipboard,
  ClipboardList,
  Code,
  Copy,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  Globe,
  Grid2X2,
  Home,
  Image,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  Monitor,
  Network,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  RemoveFormatting,
  Scissors,
  Search,
  SlidersHorizontal,
  Smartphone,
  Table,
  Tablet,
  Underline,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button, Header, Menu, Modal, Tool, download, notify, useHistory } from "../ui";
import { Chat, SelectBar } from "./design-panels";

const css = `* {box-sizing:border-box}
body {margin:0;color:#18181b;background:#fff;font-family:Inter,Arial,sans-serif}
header {display:flex;align-items:center;gap:16px;border-bottom:1px solid #e4e4e7;padding:24px 5%}
header strong {font-size:15px;letter-spacing:-.5px;margin-right:auto}
a {color:inherit;font-size:10px;text-decoration:none}
main {padding:40px 6%}
small {display:block;font-size:10px;color:#70707a;letter-spacing:2px}
h1 {font-size:38px;font-weight:600;line-height:1.03;letter-spacing:-1.9px;margin:21px 0}
h1 span {color:#a1a1aa}
p {font-size:14px;color:#71717a;line-height:24px;max-width:470px}
nav {display:flex;gap:10px;margin:24px 0 44px}
nav a {font-size:12px;font-weight:600;padding:13px 18px;border-radius:6px;border:1px solid #e5e5e5}
nav a:first-child {background:#18181b;color:white}
figure {margin:0;border:1px solid #e5e5e5;border-radius:9px;overflow:hidden}
figcaption {padding:13px;color:#72727b;background:#fafafa;font-size:10px}
img {width:100%;display:block}
td {border:1px solid #d9d9d9;padding:8px}
@media(max-width:470px){h1{font-size:32px}header{gap:8px}nav{flex-wrap:wrap}}
`;
function html(heading: string, sub: string) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Studio — ${heading}</title></head>
<body>
<header><strong>◈　Shadcnblocks</strong><a href="projects.html">Blocks</a><a href="about.html">Workflow</a><a href="contact.html">Contact ↗</a></header>
<main>
<section class="hero">
<small>A BETTER STARTING POINT</small>
<h1>${heading}<br><span>${sub}</span></h1>
<p>Start with a thoughtful layout. Refine the details and give your next product a distinctive voice.</p>
<nav><a href="projects.html">Explore the blocks ↗</a><a href="about.html">See the workflow</a></nav>
</section>
<figure><figcaption>Featured layout / 01　　　　　　　　　　　　　　　　 Admin Kit dashboard</figcaption>
<img alt="Dashboard sample" src="assets/feature.svg"></figure>
</main>
</body>
</html>`;
}
function sampleDashboard() {
  const stats = ["$189,540.75", "21,847", "4,975", "$8,473.00"];
  const cards = stats
    .map(
      (v, i) =>
        '<g transform="translate(' +
        (163 + 218 * i) +
        ' 70)"><rect width="205" height="100" rx="7" stroke="#ddd" fill="#fff"/><text x="13" y="26" font-size="13">' +
        ["Revenue", "Orders", "Customers", "Refunds"][i] +
        '</text><text x="13" y="62" font-size="23" font-weight="bold">' +
        v +
        '</text><text x="13" y="85" font-size="10" fill="#197e55">+12.5% over last month</text></g>',
    )
    .join("");
  const bars = Array.from(
    { length: 15 },
    (_, i) =>
      '<rect x="' +
      (200 + 32 * i) +
      '" y="' +
      (426 - i * 8 - (i % 3) * 24) +
      '" width="24" height="' +
      (110 + i * 8 + (i % 3) * 24) +
      '" rx="3"/>',
  ).join("");
  const sidebar = ["Dashboard", "Orders", "Customers", "Products", "Settings"]
    .map((name, i) => '<text x="16" y="' + (94 + 34 * i) + '" font-size="13">' + name + "</text>")
    .join("");
  const raw =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1050" height="580"><rect width="1050" height="580" fill="#fff"/><rect width="140" height="580" fill="#f8f8f8"/><g font-family="Arial" fill="#202022"><text x="16" y="31" font-weight="bold">◈ Workspaces</text><text x="166" y="32" font-weight="bold">Ecommerce App</text>' +
    sidebar +
    cards +
    '<text x="184" y="222" font-size="15">Total revenue</text><text x="184" y="259" font-size="24" font-weight="bold">$633,000.00</text>' +
    bars +
    '<circle cx="865" cy="385" r="96" stroke="#ccc" stroke-width="30" fill="none"/><circle cx="865" cy="385" r="96" stroke="#19191b" stroke-width="30" stroke-dasharray="220 36 115 320" fill="none"/></g></svg>';
  return "data:image/svg+xml," + encodeURIComponent(raw);
}
const startFiles: Record<string, string> = {
  "assets/feature.svg": sampleDashboard(),
  "assets/inter-latin.woff2": "/inter-normal-latin.woff2",
  "assets/logo.svg": "/mark.svg",
  "assets/pricing.svg": sampleDashboard(),
  "scripts/site.js": "// Website interaction scripts\n",
  "styles/site.css": css,
  "about.html": html("A design process.", "From idea to launch."),
  "contact.html": html("Start a conversation.", "Tell us about your project."),
  "index.html": html("Build something great.", "Make it your own."),
  "projects.html": html("Selected projects.", "Browse the collection."),
};
const menus: Record<string, string[]> = {
  File: [
    "New page",
    "Import files",
    "Save",
    "Export current file",
    "Export website",
    "Rename current file",
    "Delete current file",
    "Page properties",
  ],
  Edit: [
    "Undo",
    "Redo",
    "Cut",
    "Copy",
    "Paste",
    "Select all",
    "Duplicate element",
    "Delete element",
    "Find and replace",
  ],
  View: [
    "Design",
    "Split",
    "Code",
    "Preview",
    "Folder list",
    "Task pane",
    "Element boundaries",
    "Layout grid",
    "Website folders",
    "Navigation",
    "Hyperlinks",
  ],
  Insert: [
    "New page",
    "Insert hyperlink",
    "Insert image",
    "Insert table",
    "Heading",
    "Paragraph",
    "Horizontal line",
    "Contact form",
    "HTML fragment",
    "Component library",
  ],
  Format: [
    "Bold",
    "Italic",
    "Underline",
    "Align left",
    "Align center",
    "Align right",
    "Justify",
    "Bulleted list",
    "Numbered list",
    "Clear formatting",
    "Format HTML source",
  ],
  Table: [
    "Insert table",
    "Insert row after selection",
    "Insert column after selection",
    "Delete selected row",
    "Delete selected column",
  ],
  Tools: [
    "Website reports",
    "Check local hyperlinks",
    "Tasks",
    "Page properties",
    "Preferences",
    "Export for publishing",
  ],
  Window: ["Next document", "Close file", "Reset workspace layout"],
  Help: ["Website editor guide", "Keyboard shortcuts", "About website editor", "Reset website"],
};
function parsePage(value: string) {
  return new DOMParser().parseFromString(value, "text/html");
}
const tableActions = new Set(menus.Table.slice(1));
function changeTable(doc: Document, el: HTMLElement | null, action: string) {
  const table = el?.closest("table") || doc.querySelector("table");
  if (!table?.rows.length) return notify("Select a table first.");
  const row = el?.closest("tr") || table.rows[table.rows.length - 1];
  const at = el?.closest("td,th") as HTMLTableCellElement | null;
  const isColumn = action.includes("column");
  const remove = action.startsWith("Delete");
  if (!isColumn) {
    if (remove) {
      if (table.rows.length === 1) table.remove();
      else row.remove();
      return;
    }
    const next = table.insertRow(row.rowIndex + 1);
    for (let i = 0; i < row.cells.length; i++) next.insertCell().textContent = "Cell";
    return;
  }
  if (remove && table.rows[0].cells.length === 1) {
    table.remove();
    return;
  }
  for (const r of Array.from(table.rows)) {
    const col = Math.min(r.cells.length - 1, at?.cellIndex ?? r.cells.length - 1);
    if (remove && col >= 0) r.deleteCell(col);
    else if (!remove) r.insertCell(col + 1).textContent = "Cell";
  }
}
const commands: Record<string, string> = {
  Bold: "bold",
  Italic: "italic",
  Underline: "underline",
  "Align left": "justifyLeft",
  "Align right": "justifyRight",
  "Align center": "justifyCenter",
  Justify: "justifyFull",
  "Bulleted list": "insertUnorderedList",
  "Numbered list": "insertOrderedList",
  "Decrease indent": "outdent",
  "Increase indent": "indent",
  "Clear formatting": "removeFormat",
};
const topTools: [string, LucideIcon][] = [
  ["New page", FilePlus2],
  ["Import files", FolderOpen],
  ["Cut", Scissors],
  ["Copy", Copy],
  ["Paste", Clipboard],
  ["Undo", Undo2],
  ["Redo", Redo2],
  ["Find and replace", Search],
  ["Insert hyperlink", Link2],
  ["Insert image", Image],
  ["Insert table", Table],
  ["Preview", Globe],
  ["Website reports", BarChart3],
  ["Element boundaries", Grid2X2],
];
const barIcons = [
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  IndentDecrease,
  IndentIncrease,
  RemoveFormatting,
];
const rail: [string, LucideIcon][] = [
  ["Page", FileCode2],
  ["Folders", Folder],
  ["Reports", BarChart3],
  ["Navigation", Network],
  ["Hyperlinks", Link2],
  ["Tasks", ClipboardList],
];
const viewModes = ["Design", "Split", "Code", "Preview"];
const assets = (name: string) => /\.(svg|gif|png|jpe?g|webp)$/i.test(name);
const policy =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; font-src 'self'; base-uri 'none'; form-action 'none'\">";
function inline(source: string, files: Record<string, string>) {
  const body = source.replaceAll(/src="(assets\/[^"]+)"/g, (match, path) =>
    files[path] ? 'src="' + files[path] + '"' : match,
  );
  const styles = "<style data-base>" + files["styles/site.css"] + "</style>";
  if (body.includes("</head>")) return body.replace("</head>", styles + "</head>");
  return styles + body;
}
function localSource(source: string, files: Record<string, string>) {
  const markup = inline(source, files);
  const safe = markup.includes("<head>")
    ? markup.replace("<head>", "<head>" + policy)
    : policy + markup;
  return safe;
}
function fileLabel(name: string) {
  return name.split("/").pop()!;
}
function asData(f: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.addEventListener("load", () => resolve(String(r.result)));
    r.addEventListener("error", reject);
    r.readAsDataURL(f);
  });
}
async function websiteExport(files: Record<string, string>) {
  const { zipSync, strToU8 } = await import("fflate");
  const archive: Record<string, Uint8Array> = {};
  for (const [path, source] of Object.entries(files)) {
    if (!path || path.startsWith("/") || path.includes("\\") || path.split("/").includes(".."))
      continue;
    if (path.endsWith(".html")) {
      archive[path] = strToU8(inline(source, files));
    } else if (
      source.startsWith("data:") ||
      source === "/mark.svg" ||
      source === "/inter-normal-latin.woff2"
    ) {
      archive[path] = new Uint8Array(await (await fetch(source)).arrayBuffer());
    } else {
      archive[path] = strToU8(source);
    }
  }
  const zip = zipSync(archive, { level: 5 });
  download("website.zip", new Blob([Uint8Array.from(zip)], { type: "application/zip" }));
}

async function pageExport(name: string, files: Record<string, string>) {
  const data = { ...files };
  for (const path of Object.keys(files).filter(assets)) {
    if (!files[name].includes(path) || !data[path].startsWith("/")) continue;
    const response = await fetch(data[path]);
    if (response.ok) data[path] = await asData(await response.blob());
  }
  download(name, inline(files[name], data), "text/html");
}
function selectInput(
  key: string,
  options: string[],
  value: string,
  setValue: (value: string) => void,
) {
  return (
    <select
      key={key}
      aria-label={key}
      className="ws-input"
      value={value}
      onChange={(e) => setValue(e.target.value)}
    >
      {options.map((op) => (
        <option key={op}>{op}</option>
      ))}
    </select>
  );
}

export default function Sites() {
  const { state, set, undo, redo, save, dirty, reset } = useHistory({
    files: startFiles,
    tasks: [] as string[],
    title: "Shadcnblocks website",
  });
  const { files } = state;
  const [chosen, choose] = useState("index.html");
  const name = files[chosen] === undefined ? "index.html" : chosen;
  const [tabs, openTabs] = useState(["index.html", "styles/site.css"]);
  const [query, find] = useState("");
  const [closed, collapse] = useState<string[]>([]);
  const [mode, view] = useState("Preview");
  const [panel, sidebar] = useState(innerWidth > 900);
  const [right, inspector] = useState(innerWidth > 900);
  const [section, show] = useState("AI chat");
  const [width, resize] = useState("Responsive");
  const [zoom, scale] = useState(100);
  const [lines, boundaries] = useState(false);
  const [grid, mesh] = useState(false);
  const [spell, spelling] = useState(true);
  const [spellDraft, checkSpell] = useState(true);
  const [meta, properties] = useState({ title: "", description: "", language: "en", project: "" });
  const [crumbs, trail] = useState<HTMLElement[]>([]);
  const [tree, outline] = useState<HTMLElement[]>([]);
  const [caret, cursor] = useState("Ln 1, Col 1");
  const [modal, open] = useState("");
  const [input, enter] = useState("");
  const [other, second] = useState("");
  const [tag, select] = useState("h1");
  const [font, family] = useState("Inter");
  const [size, point] = useState(38);
  const [ink, tint] = useState("#18181b");
  const [bg, highlight] = useState("#000000");
  const [measure, dimensions] = useState("525 × 78");
  const frame = useRef<HTMLIFrameElement>(null);
  const item = useRef<HTMLElement | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  const code = useRef<HTMLTextAreaElement>(null);
  const pending = useRef("");
  const copy = useRef("");
  const isPage = /\.html?$/.test(name);
  const pages = Object.keys(files).filter((f) => f.endsWith(".html"));
  const pageName = isPage ? name : "index.html";
  const markup = localSource(files[pageName], files);
  const source = pending.current || markup;
  function update(value: string, key = name) {
    set((s) => ({ ...s, files: { ...s.files, [key]: value } }));
  }
  function openFile(path: string) {
    pending.current = "";
    choose(path);
    openTabs((old) => (old.includes(path) ? old : [...old, path]));
    view(path.endsWith(".html") ? "Preview" : "Code");
  }
  function closeFile(path: string) {
    const next = tabs.filter((t) => t !== path);
    openTabs(next.length ? next : ["index.html"]);
    if (path === name) openFile(next[0] || "index.html");
  }
  function pick(el: HTMLElement) {
    item.current?.removeAttribute("data-picked");
    item.current = el;
    if (mode !== "Preview") el.setAttribute("data-picked", "");
    select(el.tagName.toLowerCase());
    const ancestry = [el];
    while (ancestry[0].parentElement && ancestry[0].tagName !== "BODY")
      ancestry.unshift(ancestry[0].parentElement!);
    trail(ancestry);
    outline(
      Array.from(el.ownerDocument.body?.querySelectorAll<HTMLElement>("*") || [])
        .filter((node) => !["SCRIPT", "STYLE", "BR"].includes(node.tagName))
        .slice(0, 250),
    );
    dimensions(Math.round(el.offsetWidth) + " × " + Math.round(el.offsetHeight));
  }
  function commit() {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    const output = doc.body.cloneNode(true) as HTMLElement;
    output.querySelectorAll("[data-picked]").forEach((el) => el.removeAttribute("data-picked"));
    output.removeAttribute("contenteditable");
    output.removeAttribute("spellcheck");
    output.querySelectorAll("img").forEach((img) => {
      const path = Object.keys(files).find((k) => files[k] === img.getAttribute("src"));
      if (path) img.setAttribute("src", path);
    });
    const htmlText = files[pageName];
    const next = /<body\b/i.test(htmlText)
      ? htmlText.replace(/<body\b[\s\S]*<\/body>/i, output.outerHTML)
      : output.innerHTML;
    update(next, pageName);
  }
  function loaded() {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    const lineStyles = doc.createElement("style");
    lineStyles.textContent =
      "[data-picked]{outline:1px solid #2680eb;outline-offset:2px}" +
      (lines ? "main *{outline:1px dashed #b4bad8}" : "") +
      (grid
        ? "body{background-image:linear-gradient(#6594ff22 1px,transparent 1px),linear-gradient(90deg,#6594ff22 1px,transparent 1px);background-size:16px 16px}"
        : "");
    doc.head.append(lineStyles);
    if (mode !== "Preview") {
      doc.body.contentEditable = "true";
      doc.body.spellcheck = spell;
      doc.body.addEventListener("input", () => {
        pending.current = frame.current?.srcdoc || "";
        commit();
      });
    }
    const first = doc.querySelector<HTMLElement>("h1") || doc.body;
    doc.addEventListener("keydown", shortcut);
    doc.addEventListener("dragover", (e) => e.preventDefault());
    doc.addEventListener("drop", (e) => {
      e.preventDefault();
      const file = e.dataTransfer?.getData("text/plain");
      if (file && assets(file) && files[file]) insert("img", files[file]);
    });
    pick(first);
    doc.addEventListener("click", (e) => {
      const target = e.target as HTMLElement;
      const link = target.closest("a");
      if (link) {
        e.preventDefault();
        const path = link.getAttribute("href") || "";
        if (mode === "Preview" && files[path]) {
          openFile(path);
          return;
        }
      }
      pick(target);
    });
  }
  function format(cmd: string, value?: string) {
    const doc = frame.current?.contentDocument,
      l = item.current;
    if (!doc || !l) return;
    if (mode === "Preview") {
      view("Design");
      doc.body.contentEditable = "true";
    }
    const selection = doc.getSelection();
    if (!selection || selection.isCollapsed) {
      const range = doc.createRange();
      range.selectNodeContents(l);
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    doc.execCommand(cmd, false, value);
    commit();
  }
  function style(key: string, value: string) {
    item.current?.style.setProperty(key, value);
    commit();
  }
  function insert(type: string, value = "") {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    const el = doc.createElement(type);
    if (type === "table") {
      for (let i = 0; i < 3; i++) {
        const row = (el as HTMLTableElement).insertRow();
        for (let j = 0; j < 3; j++) row.insertCell().textContent = "Cell " + (j + 1);
      }
    } else if (type === "img") {
      el.setAttribute("src", value);
      el.setAttribute("alt", "Inserted image");
    } else if (type === "a") {
      el.setAttribute("href", value);
      el.textContent = value;
    } else if (type === "form") {
      const email = doc.createElement("input");
      email.type = "email";
      email.placeholder = "Email";
      const message = doc.createElement("textarea");
      message.placeholder = "Message";
      const button = doc.createElement("button");
      button.type = "button";
      button.textContent = "Send";
      el.append(email, message, button);
    } else if (type === "section" && value) {
      const snippet = parsePage(value);
      snippet
        .querySelectorAll("script,style,iframe,object,embed,link")
        .forEach((node) => node.remove());
      snippet.querySelectorAll("*").forEach((node) => {
        for (const a of Array.from(node.attributes))
          if (a.name.startsWith("on") || a.value.trim().toLowerCase().startsWith("javascript:"))
            node.removeAttribute(a.name);
      });
      el.append(...Array.from(snippet.body.children));
    } else if (type !== "hr") el.textContent = "New " + type;
    const target = item.current || doc.body;
    if (target === doc.body) target.append(el);
    else target.after(el);
    pick(el);
    commit();
    view("Design");
  }
  function command(action: string) {
    if (viewModes.includes(action)) {
      pending.current = "";
      view(action);
      return;
    }
    if (commands[action]) {
      format(commands[action]);
      return;
    }
    const el = item.current;
    const doc = frame.current?.contentDocument;
    if (tableActions.has(action) && doc) {
      changeTable(doc, el, action);
      commit();
      return;
    }
    switch (action) {
      case "New file":
        enter("");
        open("New file");
        return;
      case "Delete current file":
        open(action);
        return;
      case "Rename current file":
        enter(fileLabel(name));
        open(action);
        return;
      case "Export current file":
        if (isPage) void pageExport(name, files);
        else if (assets(name) || name.endsWith(".woff2"))
          void fetch(files[name])
            .then((r) => r.blob())
            .then((blob) => download(fileLabel(name), blob))
            .catch(() => notify("File could not be exported"));
        else download(fileLabel(name), files[name]);
        return;
      case "Page properties": {
        const parsed = parsePage(files[pageName]);
        properties({
          project: state.title,
          language: parsed.documentElement.lang || "en",
          title: parsed.title,
          description:
            parsed.querySelector('meta[name="description"]')?.getAttribute("content") || "",
        });
        open(action);
        return;
      }
      case "Preferences":
        checkSpell(spell);
        open(action);
        return;
      case "Folder list":
      case "Website folders":
        sidebar(!panel);
        return;
      case "Task pane":
        inspector(!right);
        return;
      case "Layout grid":
        mesh(!grid);
        return;
      case "Select all":
        if (code.current) {
          code.current.focus();
          code.current.select();
        } else if (doc) {
          doc.getSelection()?.selectAllChildren(doc.body);
        }
        return;
      case "Duplicate element":
      case "Delete element":
        if (!el || el === doc?.body) return;
        if (action === "Delete element") {
          const parent = el.parentElement;
          el.remove();
          if (parent) pick(parent);
        } else {
          const clone = el.cloneNode(true) as HTMLElement;
          el.after(clone);
          pick(clone);
        }
        commit();
        return;
      case "Contact form":
        insert("form");
        return;
      case "Horizontal line":
        insert("hr");
        return;
      case "Component library":
        open(action);
        return;
      case "Format HTML source":
        pending.current = "";
        update(files[pageName].replace(/>\s*</g, ">\n<"), pageName);
        view("Split");
        return;
      case "Export for publishing":
        open("Export website");
        return;
      case "Check local hyperlinks":
        open("Hyperlinks");
        return;
      case "Next document":
        openFile(tabs[(tabs.indexOf(name) + 1) % tabs.length]);
        return;
      case "Reset workspace layout":
        view("Preview");
        sidebar(true);
        inspector(true);
        show("AI chat");
        resize("Responsive");
        scale(100);
        boundaries(false);
        mesh(false);
        return;
      case "Reset website":
        open(action);
        return;
      case "Undo":
        pending.current = "";
        undo?.();
        return;
      case "Redo":
        pending.current = "";
        redo?.();
        return;
      case "Save":
        save();
        return;
      case "Cut":
      case "Copy":
        copy.current = el?.textContent || "";
        if (action === "Cut" && el) {
          el.textContent = "";
          commit();
        }
        notify("Text copied");
        return;
      case "Paste":
        if (el && copy.current) {
          el.textContent = copy.current;
          commit();
        } else notify("Copy text from this page first.");
        return;
      case "Element boundaries":
        boundaries(!lines);
        return;
      case "Page":
        openFile(pageName);
        return;
      case "Close file":
        closeFile(name);
        return;
      case "Folders":
        sidebar(!panel);
        return;
      case "Inspector":
        inspector(!right);
        return;
      case "Reports":
        open("Website reports");
        return;
      case "Import files":
        upload.current?.click();
        return;
      case "Paragraph":
        insert("p");
        return;
      case "Heading":
        insert("h2");
        return;
      case "Insert table":
        insert("table");
        return;
      case "Add row":
      case "Delete row": {
        const table =
          el?.closest("table") || frame.current?.contentDocument?.querySelector("table");
        if (!table) {
          notify("Insert a table first.");
          return;
        }
        if (action === "Delete row" && table.rows.length) table.deleteRow(-1);
        if (action === "Add row") {
          const count = table.rows[0]?.cells.length || 3;
          const row = table.insertRow();
          for (let j = 0; j < count; j++) row.insertCell().textContent = "Cell";
        }
        commit();
        return;
      }
      default:
        enter(action === "Page properties" ? state.title : "");
        second("");
        open(action);
    }
  }
  function shortcut(e: KeyboardEvent) {
    if (e.defaultPrevented || modal) return;
    const key = e.key.toLowerCase();
    const cmd =
      e.ctrlKey || e.metaKey
        ? (
            {
              n: "New page",
              o: "Import files",
              f: "Find and replace",
              d: "Duplicate element",
              k: "Insert hyperlink",
              s: "Save",
            } as Record<string, string>
          )[key]
        : key === "f5"
          ? "Preview"
          : key === "f1"
            ? "Website editor guide"
            : "";
    if (!cmd) return;
    e.preventDefault();
    e.stopPropagation();
    command(cmd);
  }
  useEffect(() => {
    document.addEventListener("keydown", shortcut, true);
    return () => document.removeEventListener("keydown", shortcut, true);
  });
  const fileNames = Object.keys(files);
  async function importFiles(entries: File[]) {
    const next = { ...files };
    for (const f of entries) {
      if (f.size > 1300000 || !/\.(html?|css|js|png|jpe?g|webp|txt)$/i.test(f.name)) {
        notify("Use supported files under 1.3 MB");
        continue;
      }
      const path = assets(f.name) ? "assets/" + f.name : f.name;
      next[path] = assets(path) ? await asData(f) : await f.text();
    }
    set({ ...state, files: next });
  }
  function confirm() {
    if (modal === "New file" || modal === "Rename current file") {
      if (!/^[\w-]+\.(html|css|js|txt|webp|png|jpe?g|svg)$/i.test(input))
        return notify("Use a valid file extension");
      const path = modal === "Rename current file" ? name.replace(/[^/]+$/, input) : input;
      if (files[path] !== undefined) return notify("That file already exists.");
      const changed = { ...files };
      if (modal === "Rename current file") {
        if (name.split(".").pop() !== path.split(".").pop())
          return notify("Keep the original file type.");
        changed[path] = files[name];
        delete changed[name];
        for (const page of pages)
          if (changed[page]) changed[page] = changed[page].replaceAll(name, path);
        closeFile(name);
      } else changed[path] = input.endsWith(".html") ? html("New page", "Your content here.") : "";
      set({ ...state, files: changed });
      openFile(path);
    }
    if (modal === "New page") {
      const path = input.endsWith(".html") ? input : input + ".html";
      if (!/^[a-z0-9_-]+\.html$/i.test(path) || files[path])
        return notify("Use a unique page name with letters, numbers or dashes.");
      update(html("New page", "Your content here."), path);
      openFile(path);
    }
    if (modal === "Insert hyperlink") {
      if (!/^(https?:\/\/|#|[a-z0-9_-]+\.html)/i.test(input))
        return notify("Enter an HTTPS link or local HTML filename.");
      insert("a", input);
    }
    if (modal === "HTML fragment") insert("section", input);
    if (modal === "Page properties") {
      const parsed = parsePage(files[pageName]);
      parsed.title = meta.title;
      parsed.documentElement.lang = meta.language;
      const description =
        parsed.querySelector('meta[name="description"]') || parsed.createElement("meta");
      description.setAttribute("name", "description");
      description.setAttribute("content", meta.description);
      parsed.head.append(description);
      pending.current = "";
      set({
        ...state,
        title: meta.project,
        files: { ...files, [pageName]: "<!doctype html>\n" + parsed.documentElement.outerHTML },
      });
    }
    if (modal === "Preferences") spelling(spellDraft);
    if (modal === "Reset website") {
      reset();
      openTabs(["index.html", "styles/site.css"]);
      openFile("index.html");
    }
    if (modal === "Delete current file") {
      const changed = { ...files };
      delete changed[name];
      set({ ...state, files: changed });
      closeFile(name);
    }
    if (modal === "Tasks") set({ ...state, tasks: [...state.tasks, input] });
    if (modal === "Find and replace") {
      pending.current = "";
      update(files[name].split(input).join(other));
    }
    open("");
  }
  function assistant(cmd: string) {
    const n = Number(cmd.match(/\d+/)?.[0]) || 12;
    if (/bold/i.test(cmd)) style("font-weight", "800");
    else if (/padding/i.test(cmd)) style("padding", n + "px");
    else if (/corner|radius/i.test(cmd)) style("border-radius", n + "px");
    else if (item.current) {
      item.current.textContent = cmd.replace(/^replace with /i, "");
      commit();
    }
  }
  const group = (folder: string) => {
    const entries = fileNames.filter(
      (n) =>
        (n.split("/").length === 1 ? "" : n.split("/")[0]) === folder &&
        n.toLowerCase().includes(query.toLowerCase()),
    );
    if (!entries.length) return null;
    return (
      <div key={folder} className="ds-site-group">
        {folder && (
          <button
            onClick={() =>
              collapse(
                closed.includes(folder) ? closed.filter((s) => s !== folder) : [...closed, folder],
              )
            }
          >
            {closed.includes(folder) ? "▸" : "▾"}
            <FolderOpen size={14} />
            {folder}
          </button>
        )}
        {!closed.includes(folder) &&
          entries.map((path) => (
            <button
              className={name === path ? "is-on" : ""}
              key={path}
              aria-label={path}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", path)}
              onClick={() => openFile(path)}
            >
              {assets(path) ? (
                <Image size={14} />
              ) : folder ? (
                <Code size={14} />
              ) : (
                <FileCode2 size={14} />
              )}
              {fileLabel(path)}
              {path === "index.html" && <Home size={12} />}
            </button>
          ))}
      </div>
    );
  };
  function barIcon([action, Icon]: [string, LucideIcon]) {
    return (
      <Tool
        key={action}
        icon={Icon}
        label={action}
        onClick={() => command(action)}
        active={action === "Element boundaries" ? lines : undefined}
        disabled={
          (action === "Undo" && !undo) ||
          (action === "Redo" && !redo) ||
          (action in commands && (mode === "Preview" || mode === "Code"))
        }
      />
    );
  }
  function siteMenu(label: string) {
    return (
      <Menu
        key={label}
        trigger={label}
        items={menus[label].map((action) => ({
          label: action,
          onClick: () => command(action),
          disabled:
            (["Delete current file", "Rename current file"].includes(action) &&
              ["index.html", "styles/site.css"].includes(name)) ||
            (action === "Undo" && !undo) ||
            (action === "Redo" && !redo),
          checked: viewModes.includes(action) ? action === mode : undefined,
        }))}
      />
    );
  }
  const tools = (
    <div className="ws-toolbar ds-site-tools">
      {selectInput(
        "Paragraph style",
        ["H1", "H2", "H3", "P", "BLOCKQUOTE", "PRE"],
        tag.toUpperCase(),
        (v) => format("formatBlock", v),
      )}
      {selectInput("Font family", ["Inter", "Arial", "Georgia", "monospace"], font, (v) => {
        family(v);
        style("font-family", v);
      })}
      {selectInput(
        "Font size",
        ["12", "14", "16", "18", "24", "32", "38", "48", "64"],
        String(size),
        (v) => {
          point(+v);
          style("font-size", v + "px");
        },
      )}
      {Object.keys(commands).map((k, i) => barIcon([k, barIcons[i]]))}
      <input
        aria-label="Text color"
        type="color"
        value={ink}
        onChange={(e) => {
          tint(e.target.value);
          style("color", e.target.value);
        }}
      />
      <span className="ws-input">{ink}</span>
      <input
        aria-label="Highlight color"
        type="color"
        value={bg}
        onChange={(e) => {
          highlight(e.target.value);
          style("background-color", e.target.value);
        }}
      />
      <span className="ws-input">{bg}</span>
      <span className="ws-spacer" />
      <Button variant="ghost" onClick={() => command("Page properties")}>
        Page properties
      </Button>
    </div>
  );
  const inputDialog = [
    "New page",
    "Find and replace",
    "New file",
    "Rename current file",
    "HTML fragment",
    "Insert hyperlink",
    "Tasks",
  ].includes(modal);
  function options(labels: string[]): ReactNode {
    return labels.map((k) => (
      <Button key={k} onClick={() => command(k)}>
        {k}
      </Button>
    ));
  }
  const field = (
    <textarea
      ref={code}
      className="ds-code"
      aria-label="Website source"
      value={files[name]}
      spellCheck={false}
      onSelect={(e) => {
        const a = e.currentTarget,
          linesBefore = a.value.slice(0, a.selectionStart).split("\n");
        cursor("Ln " + linesBefore.length + ", Col " + (linesBefore.at(-1)!.length + 1));
      }}
      onChange={(e) => {
        pending.current = "";
        update(e.target.value);
      }}
    />
  );
  return (
    <>
      <Header
        icon={Globe}
        hideHistory
        subtitle={Object.keys(menus).map(siteMenu)}
        actions={<small className="ds-muted">{state.title}</small>}
      />
      <div className="ds-app ds-sites ws-column">
        <input
          type="file"
          multiple
          hidden
          ref={upload}
          onChange={(e) => {
            void importFiles([...(e.target.files || [])]);
            e.target.value = "";
          }}
        />
        <div className="ws-toolbar">
          <Tool
            icon={PanelLeft}
            label="Toggle files"
            className="ds-mobile"
            onClick={() => sidebar(!panel)}
          />
          <Tool
            icon={PanelRight}
            label="Toggle inspector"
            className="ds-mobile"
            onClick={() => inspector(!right)}
          />
          {topTools.map(barIcon)}
          <span className="ws-spacer" />
          <Button variant="primary" onClick={() => command("Export website")}>
            <Globe size={15} />
            Export website
          </Button>
        </div>
        {tools}
        <div className="ws-split ds-frame">
          <div className="ds-rail">
            {rail.map(barIcon)}
            <span className="ws-spacer" />
            {barIcon(["Preferences", SlidersHorizontal])}
          </div>
          {panel && (
            <div className="ds-pane ds-files ws-column">
              <div className="ds-row">
                Files
                <span className="ws-spacer" />
                <Tool label="Hide files" icon={PanelLeft} onClick={() => sidebar(false)} />
              </div>
              <input
                className="ws-input"
                type="search"
                placeholder="Find a file…"
                value={query}
                onChange={(e) => find(e.target.value)}
              />
              <div className="ws-scroll">{["assets", "scripts", "styles", ""].map(group)}</div>
              <div className="ds-row">
                <Tool label="New file" icon={Plus} onClick={() => command("New file")} />
                <span className="ws-spacer" />
                <Tool icon={FolderOpen} label="Import" onClick={() => command("Import files")} />
              </div>
            </div>
          )}
          <div className="ds-work ws-column">
            <div className="ws-toolbar ds-sites-tabs">
              <button onClick={() => openFile(pageName)}>Website</button>
              {tabs.map((path) => (
                <span key={path}>
                  <button onClick={() => openFile(path)}>{fileLabel(path)}</button>
                  <Tool label={"Close " + path} icon={X} onClick={() => closeFile(path)} />
                </span>
              ))}
              <Tool label="Add file" icon={Plus} onClick={() => command("New file")} />
            </div>
            <div className="ws-toolbar">
              <span className="ds-muted">{name}</span>
              <span className="ws-spacer" />
              {[Monitor, Tablet, Smartphone].map((Icon, i) => (
                <Tool
                  key={["desktop", "tablet", "phone"][i]}
                  icon={Icon}
                  label={["Responsive desktop", "Tablet", "Phone"][i]}
                  active={width === ["Responsive", "768", "390"][i]}
                  onClick={() => resize(["Responsive", "768", "390"][i])}
                />
              ))}
              {selectInput(
                "Viewport width",
                ["Responsive", "1440", "1024", "768", "390", "320"],
                width,
                resize,
              )}
              {selectInput("Canvas zoom", ["50%", "75%", "100%", "125%", "150%"], zoom + "%", (v) =>
                scale(parseInt(v)),
              )}
            </div>
            {assets(name) ? (
              <img className="ds-asset" src={files[name]} alt={name} />
            ) : (
              <>
                {(mode === "Split" || mode === "Code") && (
                  <>
                    <div className="ws-toolbar">
                      <b>Edit source</b>
                      <Button variant="ghost" onClick={() => command("Find and replace")}>
                        Find
                      </Button>
                      <Button variant="ghost" onClick={() => command("Format HTML source")}>
                        Format HTML
                      </Button>
                      <span className="ws-spacer" />
                      {caret}
                    </div>
                    {field}
                  </>
                )}
                {mode !== "Code" && (
                  <div
                    className="ds-preview"
                    onDrop={(e) => {
                      e.preventDefault();
                      const path = e.dataTransfer.getData("text/plain");
                      if (assets(path) && files[path]) insert("img", files[path]);
                    }}
                    onDragOver={(e) => e.preventDefault()}
                  >
                    <div className="ds-ruler">
                      {[0, 100, 200, 300, 400, 500, 600, 700].map((n) => (
                        <span key={n}>{n}</span>
                      ))}
                    </div>
                    <iframe
                      title="Page preview"
                      ref={frame}
                      sandbox="allow-same-origin"
                      srcDoc={source}
                      key={name + mode + lines + grid + spell}
                      style={{
                        width: width === "Responsive" ? "100%" : width + "px",
                        zoom: zoom / 100,
                      }}
                      onLoad={loaded}
                    />
                  </div>
                )}
              </>
            )}
            <div className="ws-status">
              DOM{" "}
              {crumbs.map((el, i) => (
                <button type="button" key={el.tagName + String(i + 1)} onClick={() => pick(el)}>
                  {"<" +
                    el.tagName.toLowerCase() +
                    (el.className && typeof el.className === "string"
                      ? "." + el.className.split(" ")[0]
                      : "") +
                    ">"}
                </button>
              ))}
              <span className="ws-spacer" />
              {measure}
            </div>
            <div className="ds-row">
              <SelectBar tabs={viewModes} value={mode} active={command} />
            </div>
          </div>
          {right && (
            <aside className="ds-pane ds-right ws-column">
              <div className="ds-row">
                <SelectBar
                  tabs={["Properties", "Insert", "Layers", "AI chat"]}
                  value={section}
                  active={show}
                />
                <Tool
                  icon={X}
                  className="ds-mobile"
                  label="Close inspector"
                  onClick={() => inspector(false)}
                />
              </div>
              {section === "AI chat" ? (
                <Chat
                  topic={pageName + " · " + tag}
                  site
                  selected={tag}
                  apply={assistant}
                  suggestions={[
                    "Make this heading bold",
                    "Set padding to 32px",
                    "Round corners to 12px",
                  ]}
                />
              ) : (
                <div className="ws-scroll ds-box">
                  {section === "Properties" && (
                    <>
                      <b>{tag}</b>
                      {["padding", "margin", "border-radius", "font-size"].map((k) => (
                        <label key={k} className="ds-field">
                          {k}
                          <input
                            type="number"
                            aria-label={k}
                            className="ws-input"
                            onChange={(e) => style(k, e.target.value + "px")}
                          />
                        </label>
                      ))}
                      {options(["Page properties", "Element boundaries"])}
                    </>
                  )}
                  {section === "Insert" && options(menus.Insert)}
                  {section === "Layers" &&
                    tree.map((node, i) => (
                      <Button
                        key={node.tagName + String(i + 1)}
                        onClick={() => {
                          pick(node);
                          node.scrollIntoView({ block: "nearest" });
                        }}
                      >
                        {node.tagName.toLowerCase()} · {node.textContent?.slice(0, 20)}
                      </Button>
                    ))}
                </div>
              )}
            </aside>
          )}
        </div>
        <div className="ws-status">
          <Check size={14} />
          {dirty ? "Modified" : "Ready"}
          <span className="ws-spacer" />
          {fileNames.length} files　 {width}　 UTF-8
        </div>
      </div>
      <Modal
        title={modal}
        open={!!modal}
        onClose={() => open("")}
        footer={
          inputDialog ||
          ["Page properties", "Preferences", "Reset website", "Delete current file"].includes(
            modal,
          ) ? (
            <Button variant="primary" disabled={inputDialog && !input.trim()} onClick={confirm}>
              {modal === "Find and replace" ? "Replace all" : "Apply"}
            </Button>
          ) : undefined
        }
      >
        <div className="ds-box">
          {inputDialog && (
            <input
              className="ws-input"
              aria-label={modal}
              placeholder={modal === "New page" ? "page.html" : modal}
              value={input}
              onChange={(e) => enter(e.target.value)}
            />
          )}
          {modal === "Find and replace" && (
            <input
              className="ws-input"
              placeholder="Replace with"
              value={other}
              onChange={(e) => second(e.target.value)}
            />
          )}
          {modal === "Export website" && (
            <>
              <Button
                variant="primary"
                onClick={() => {
                  void websiteExport(files);
                  open("");
                }}
              >
                Export all pages · ZIP
              </Button>
              <Button
                onClick={() => {
                  void pageExport(pageName, files);
                  open("");
                }}
              >
                Export {pageName} as HTML <ArrowUpRight size={15} />
              </Button>
              <Button
                onClick={() => {
                  download("website.json", JSON.stringify(state, null, 2), "application/json");
                  open("");
                }}
              >
                Export website project · JSON
              </Button>
            </>
          )}
          {modal === "Insert image" &&
            fileNames.filter(assets).map((path) => (
              <Button
                key={path}
                onClick={() => {
                  insert("img", files[path]);
                  open("");
                }}
              >
                {path}
              </Button>
            ))}
          {modal === "Website reports" &&
            pages.map((path) => (
              <p key={path}>
                {path} · {files[path].length} characters · {files[path].match(/<a /g)?.length || 0}{" "}
                links
              </p>
            ))}
          {modal === "Tasks" &&
            state.tasks.map((t, i) => (
              <Button
                key={t + String(i + 1)}
                onClick={() => set({ ...state, tasks: state.tasks.filter((k) => k !== t) })}
              >
                <Check size={12} />
                {t}
              </Button>
            ))}
          {modal === "Navigation" &&
            pages.map((path) => (
              <Button
                key={path}
                onClick={() => {
                  openFile(path);
                  open("");
                }}
              >
                {path}
              </Button>
            ))}
          {modal === "Hyperlinks" &&
            files[pageName].match(/href="[^"]+"/g)?.map((path, i) => (
              <p key={path + String(i + 1)}>
                {path} ·{" "}
                {files[path.slice(6, -1)] ? "Found" : path.includes("://") ? "External" : "Missing"}
              </p>
            ))}
          {modal === "Page properties" &&
            (["title", "description", "language", "project"] as const).map((k, i) => (
              <label key={k}>
                {["Page title", "Description", "Language", "Project name"][i]}
                <input
                  className="ws-input"
                  value={meta[k]}
                  onChange={(e) => properties({ ...meta, [k]: e.target.value })}
                />
              </label>
            ))}
          {modal === "Preferences" && (
            <label>
              <input
                type="checkbox"
                checked={spellDraft}
                onChange={() => checkSpell(!spellDraft)}
              />{" "}
              Native spell checking in Design view
            </label>
          )}
          {modal === "Delete current file" && <p>Delete {name} from this website?</p>}
          {modal === "Reset website" && <p>Restore the sample site in this workspace?</p>}
          {modal === "Component library" &&
            ["Heading", "Paragraph", "Insert table", "Horizontal line", "Contact form"].map((k) => (
              <Button
                key={k}
                onClick={() => {
                  command(k);
                  open("");
                }}
              >
                {k}
              </Button>
            ))}
          {["Website editor guide", "About website editor"].includes(modal) && (
            <p>
              Use Design to change a page directly. Split keeps the source and preview in sync.
              Export the entire website from File, or save a standalone page.
            </p>
          )}
          {modal === "Keyboard shortcuts" && (
            <p>
              Ctrl + S saves a local copy. Ctrl + Z undoes an edit. Use Design to edit page text and
              Split to view the page and its source together.
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}
