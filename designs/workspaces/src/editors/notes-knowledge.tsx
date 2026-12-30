import { useContext, useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowRight,
  X,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Ellipsis,
  ExternalLink,
  GripVertical,
  House,
  LayoutGrid,
  Menu as MenuIcon,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
} from "lucide-react";
import { Button, Header, Menu, Modal, Tool, download, notify } from "../ui";
import { Roadmap, roadmap } from "./notes-roadmap";
import { parseCSV } from "./sheets-engine";
import { Shell } from "../shell";
import "./notes-knowledge.css";

const storageKey = "workspace-knowledge-v1";
const icons = [
  "🏠",
  "◈",
  "📚",
  "📝",
  "💡",
  "👋",
  "🧩",
  "🗓️",
  "📁",
  "🚀",
  "🎨",
  "📌",
  "🔖",
  "🌴",
  "📊",
  "⚡",
];
const covers = [
  "none",
  "linear-gradient(120deg,#edf0e4,#bcd4c0 60%,#eff0d9)",
  "linear-gradient(115deg,#e3edf5,#c5dae5 30%,#c5dad8 65%,#f0f4eb)",
  "linear-gradient(125deg,#fbd2c7,#d0bcf8)",
  "url(/media/coast.webp) center / cover",
  "url(/media/forest.webp) center / cover",
];
const types = [
  "Text",
  "Heading 1",
  "Heading",
  "Heading 3",
  "To-do",
  "Bullet",
  "Numbered",
  "Toggle",
  "Quote",
  "Callout",
  "Code",
  "Divider",
  "Image",
  "File",
  "Link to page",
  "Database",
];
const titleOf = (kind: string) =>
  ({
    Heading: "Heading 2",
    "To-do": "To-do list",
    Bullet: "Bulleted list",
    Numbered: "Numbered list",
    Toggle: "Toggle list",
  })[kind] || kind;
function csvCell(text: string) {
  return '"' + text.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"';
}
function extract(text: string) {
  return text
    .split(/\r?\n+/)
    .filter(Boolean)
    .map((line) => {
      const kind = line.startsWith("### ")
        ? "Heading 3"
        : line.startsWith("#")
          ? "Heading"
          : /^- \[.\] /.test(line)
            ? "To-do"
            : line.startsWith("- ")
              ? "Bullet"
              : line.startsWith("> ")
                ? "Quote"
                : "Text";
      return block(line.replace(/^(?:#+ |- (?:\[.\] )?|> )/, ""), kind, /^- \[x\]/i.test(line));
    });
}
function block(text = "", kind = "Text", done = false) {
  return {
    id: crypto.randomUUID(),
    text,
    kind,
    done,
    level: 0,
    detail: "Write more here…",
    source: "",
  };
}
type Block = ReturnType<typeof block>;
function page(
  id: string,
  title: string,
  desc: string,
  blocks: Block[],
  icon = "📄",
  cover = 0,
  favorite = false,
) {
  return {
    id,
    title,
    desc,
    blocks,
    icon,
    cover,
    favorite,
    deleted: false,
    comments: [] as { text: string; id: string; resolved?: boolean; block?: string }[],
    parent: "",
    wide: false,
    font: "default",
  };
}
type Page = ReturnType<typeof page>;
const starters = {
  "Project brief": [
    block("Goal", "Heading"),
    block("What would a successful outcome look like?"),
    block("Milestones", "Heading"),
    block("Review the brief with the team", "To-do"),
  ],
  "Meeting notes": [
    block("Agenda", "Heading"),
    block("Decisions", "Heading"),
    block("Action items", "Heading"),
    block("Share meeting notes", "To-do"),
  ],
  "Weekly planner": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].flatMap((d) => [
    block(d, "Heading"),
    block("New task", "To-do"),
  ]),
};
const initial = {
  name: "Shadcnblocks",
  db: roadmap,
  pages: [
    page(
      "hq",
      "Shadcnblocks HQ",
      "Our team’s home for project plans, reference docs and decisions.",
      [
        block(
          "Find the latest plans, learn how the team works and track everything we’re preparing for launch.",
          "Callout",
        ),
        block("What we build", "Heading"),
        block(
          "We create reusable blocks, templates and dashboards for shadcn/ui. You can drop each one into a project and customize it with the same set of theme tokens.",
        ),
        block("This week", "Heading"),
        block("Ship a consistent layout across workspace editors", "To-do", true),
        block("Document the new pricing options", "To-do"),
        block("Refresh the component library in Figma", "To-do"),
      ],
      "🏠",
      1,
      true,
    ),
    page(
      "roadmap",
      "Roadmap",
      "The projects we’re tracking across Shadcnblocks.",
      [],
      "◈",
      2,
      true,
    ),
    page(
      "guide",
      "Handbook",
      "How we build and ship blocks.",
      [
        block("Start here to learn how we design, build and review components.", "Callout"),
        block("How we build blocks", "Heading"),
        block(
          "A block should bring an entire section of a page to life. Drop it into a new project and check that the content, spacing and colors already fit your theme.",
        ),
        block("Principles", "Heading"),
        block("Use the existing shadcn/ui primitives.", "Bullet"),
        block("Make every block usable on its own.", "Bullet"),
        block("Use theme tokens for color, spacing and typography.", "Bullet"),
        {
          ...block("How a block ships", "Toggle"),
          detail:
            "Review the code, try keyboard navigation, check dark mode and publish a usage example.",
        },
        block("If the same style keeps coming up, give it a name in the theme.", "Quote"),
      ],
      "📚",
      0,
      true,
    ),
    page("meet", "Meeting notes", "Team notes", starters["Meeting notes"], "📝"),
    page(
      "ideas",
      "Block ideas",
      "Collect proposals for the next sprint.",
      [
        block("In progress", "Heading"),
        block("Compare subscription plans", "To-do"),
        block("Timeline with date filters", "To-do"),
      ],
      "💡",
    ),
    page(
      "start",
      "Getting started",
      "A quick tour of your workspace.",
      [
        block("Create a page with the sidebar plus button."),
        block("Type / to insert a heading, task or quote."),
        block("Press Ctrl or Command + K to find content."),
      ],
      "👋",
    ),
  ],
};
type Workspace = typeof initial;
function read() {
  try {
    return (JSON.parse(localStorage.getItem(storageKey) || "null") as Workspace | null) || initial;
  } catch {
    return initial;
  }
}

// All three entry points share the same wiki and only one tab writes at a time.
function useWiki() {
  const [data, setData] = useState(read);
  const [locked, setLocked] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const owner = useRef(true);
  const previous = useRef<Workspace[]>([]),
    next = useRef<Workspace[]>([]);
  function apply(value: Workspace) {
    if (!owner.current) return;
    setData(value);
    try {
      localStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      notify("Storage full. Export a copy before leaving.");
    }
  }
  function write(value: Workspace) {
    if (!owner.current) return;
    previous.current = [...previous.current.slice(-39), data];
    next.current = [];
    apply(value);
  }
  function undo(forward = false) {
    const from = forward ? next : previous,
      to = forward ? previous : next;
    if (!owner.current || !from.current.length) return;
    to.current.push(data);
    apply(from.current.pop()!);
  }
  useEffect(() => {
    const bus = new BroadcastChannel(storageKey);
    channel.current = bus;
    const send = bus.postMessage.bind(bus);
    bus.addEventListener("message", ({ data: message }) => {
      if (message === "join" && owner.current) send("busy");
      if (message === "busy" || message === "claim") {
        owner.current = false;
        setLocked(true);
        setData(read());
      }
      if (message === "release" && !owner.current) setLocked(true);
    });
    function changed(e: StorageEvent) {
      if (e.key === storageKey) setData(read());
    }
    function exit() {
      if (owner.current) send("release");
    }
    window.addEventListener("storage", changed);
    window.addEventListener("pagehide", exit);
    send("join");
    return () => {
      exit();
      bus.close();
      window.removeEventListener("storage", changed);
      window.removeEventListener("pagehide", exit);
    };
  }, []);
  function take() {
    previous.current = [];
    next.current = [];
    setData(read());
    owner.current = true;
    setLocked(false);
    channel.current?.postMessage("claim");
  }
  return { data, write, undo, locked, take };
}

export default function Knowledge({ start }: { start: string }) {
  const { data, write, undo, locked, take } = useWiki();
  const visible = data.pages.filter((p) => !p.deleted);
  const [current, go] = useState(() => new URL(location.href).searchParams.get("page") || start);
  const [discussion, comments] = useState(false);
  const [resolved, resolve] = useState(false);
  const [commentFor, linkComment] = useState("");
  const [findBlock, filterBlocks] = useState("");
  const [option, point] = useState(0);
  const [turn, convert] = useState<Block>();
  const [draft, input] = useState("");
  const [attachment, attach] = useState<File>();
  const [history, remember] = useState<Page[]>([]);

  const active = visible.find((p) => p.id === current) || visible[0];
  const [dialog, show] = useState("");
  const [term, search] = useState("");
  const [nav, toggle] = useState(() => innerWidth > 900);
  const { changeTheme } = useContext(Shell);
  const [slash, setSlash] = useState("");
  const [focus, setFocus] = useState("");
  const [moved, drag] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const match = visible.filter((p) =>
    [p.title, p.desc, ...p.blocks.map((b) => b.text)]
      .join(" ")
      .toLowerCase()
      .includes(term.toLowerCase()),
  );
  function open(name = "") {
    search("");
    show(name);
    setSlash("");
  }
  function jump(id: string) {
    go(id);
    comments(false);
    open();
    if (innerWidth <= 900) toggle(false);
  }
  useEffect(() => {
    scroll.current?.scrollTo(0, 0);
  }, [active.id]);
  useEffect(() => {
    if (!focus) return;
    document.getElementById("nk-" + focus)?.focus();
    setFocus("");
  }, [focus]);
  useEffect(() => {
    function keys(e: globalThis.KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopPropagation();
        open("Search");
      }
      if (e.key === "Escape") setSlash("");
    }
    window.addEventListener("keydown", keys, true);
    return () => window.removeEventListener("keydown", keys, true);
  }, []);
  function patch(changes: Partial<Page>, target = active) {
    if (locked) return;
    remember((h) => [target, ...h.slice(0, 39)]);
    write({
      ...data,
      pages: data.pages.map((p) => (p.id === target.id ? { ...p, ...changes } : p)),
    });
  }
  function create(title = "Untitled", blocks = [block()], parent = "", source?: Page) {
    const item = { ...(source || page("", title, "", blocks)), parent, id: crypto.randomUUID() };
    write({ ...data, pages: [...data.pages, item] });
    jump(item.id);
    setFocus("title");
  }
  function update(b: Block, changes: Partial<Block>) {
    patch({ blocks: active.blocks.map((v) => (v.id === b.id ? { ...b, ...changes } : v)) });
  }
  function insert(i: number, kind = "Text") {
    const item = block("", kind);
    const list = [...active.blocks];
    list.splice(i, 0, item);
    patch({ blocks: list });
    setFocus(item.id);
  }
  function duplicateBlock(i: number) {
    const list = active.blocks.slice();
    const next = { ...list[i], id: crypto.randomUUID() };
    list.splice(i + 1, 0, next);
    patch({ blocks: list });
    setFocus(next.id);
  }
  function remove(i: number) {
    patch({ blocks: active.blocks.filter((_, j) => j !== i) });
  }
  function move(i: number, j: number) {
    const list = [...active.blocks];
    list.splice(j, 0, ...list.splice(i, 1));
    patch({ blocks: list });
  }
  function startComments(blockId = "") {
    comments(true);
    linkComment(blockId);
    resolve(false);
    input("");
  }
  function post() {
    if (!draft.trim() || locked) return;
    patch({
      comments: [...active.comments, { text: draft, id: crypto.randomUUID(), block: commentFor }],
    });
    input("");
  }
  function clickType(b: Block, kind: string) {
    update(b, { kind });
    setSlash("");
    setFocus(b.id);
    open();
  }
  const available = types.filter((kind) =>
    titleOf(kind).toLowerCase().includes(findBlock.toLowerCase()),
  );
  function blockKey(e: KeyboardEvent<HTMLDivElement>, b: Block, i: number) {
    if (locked) return;
    if (slash === b.id) {
      if (e.key === "Escape") {
        e.preventDefault();
        setSlash("");
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        point(
          (option + (e.key === "ArrowDown" ? 1 : -1) + available.length) %
            Math.max(available.length, 1),
        );
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (available[option]) clickType(b, available[option]);
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        if (!findBlock) setSlash("");
        else filterBlocks(findBlock.slice(0, -1));
        point(0);
        return;
      }
      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        filterBlocks(findBlock + e.key);
        point(0);
        return;
      }
    }
    if (e.key === "Enter" && e.shiftKey) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
      e.preventDefault();
      duplicateBlock(i);
      return;
    }
    if (e.altKey && e.key.startsWith("Arrow")) {
      e.preventDefault();
      move(
        i,
        Math.max(0, Math.min(active.blocks.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))),
      );
      setFocus(b.id);
      return;
    }
    if (locked) return;
    if (e.key === "/" && !slash) {
      e.preventDefault();
      setSlash(b.id);
      filterBlocks("");
      point(0);
      return;
    }
    if (e.key === "Escape") {
      if (!slash) e.currentTarget.blur();
      setSlash("");
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      setSlash("");
      insert(i + 1, ["To-do", "Bullet"].includes(b.kind) ? b.kind : "Text");
    }
    if (e.key === "Backspace" && !b.text && i > 0) {
      e.preventDefault();
      remove(i);
      setFocus(active.blocks[i - 1].id);
    }
    if (e.key === "Tab" && e.currentTarget.dataset.editing) {
      e.preventDefault();
      update(b, { level: Math.max(0, Math.min(5, b.level + (e.shiftKey ? -1 : 1))) });
    }
  }
  function link(p: Page) {
    return (
      <div
        className={"nk-row " + (p.id === active.id ? "current" : "")}
        key={p.id}
        style={{ paddingLeft: p.parent ? 16 : 0 }}
      >
        <button onClick={() => jump(p.id)}>
          <span>{p.icon}</span>
          <span>{p.title || "Untitled"}</span>
        </button>
        {!locked && (
          <button
            aria-label={"Add subpage to " + p.title}
            onClick={() => create(undefined, undefined, p.id)}
          >
            <Plus size={14} />
          </button>
        )}
      </div>
    );
  }
  function deletePage() {
    patch({ deleted: true });
    jump("hq");
  }
  function submit() {
    if (!term.trim()) return;
    if (dialog === "Add comment")
      patch({ comments: [...active.comments, { id: crypto.randomUUID(), text: term }] });
    if (dialog === "Settings & members") write({ ...data, name: term });
    open();
  }
  function exportPage() {
    download(
      (active.title || "untitled") + ".md",
      [
        "# " + active.title,
        active.desc,
        ...active.blocks.map(
          (b) =>
            "  ".repeat(b.level) +
            ({
              "To-do": b.done ? "- [x] " : "- [ ] ",
              Heading: "## ",
              Bullet: "- ",
              Quote: "> ",
              Text: "",
              Callout: "> ",
              Toggle: "### ",
            }[b.kind] || "") +
            b.text +
            (b.kind === "Toggle" ? "\n" + b.detail : ""),
        ),
      ].join("\n\n"),
    );
  }
  const pageUrl = location.origin + location.pathname + "?page=" + encodeURIComponent(active.id);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      notify("Page link copied");
    } catch {
      open("Share");
    }
  }
  async function importFile() {
    if (!attachment || locked) return;
    if (attachment.size > 1500000) {
      notify("Choose a file under 1.5 MB for local storage");
      return;
    }
    try {
      const text = await attachment.text();
      if (attachment.name.endsWith(".csv")) {
        const [head, ...rows] = parseCSV(text, ",");
        if (!head.length || !rows.length || rows.length > 500) throw Error();
        const projects = rows.map((row) => ({
          id: crypto.randomUUID(),
          values: data.db.fields.map(
            (key, index) =>
              row[head.indexOf(key)] ||
              ["📄", row[0], "Not started", "", "", "Medium", "", "0"][index] ||
              "",
          ),
        }));
        write({ ...data, db: { ...data.db, projects: [...data.db.projects, ...projects] } });
        jump("roadmap");
      } else if (attachment.name.endsWith(".json")) {
        const raw = JSON.parse(text);
        const entries: Page[] = Array.isArray(raw.pages) ? raw.pages : [raw];
        const imported = entries.map((p) => {
          if (
            typeof p.title !== "string" ||
            !Array.isArray(p.blocks) ||
            !p.blocks.every((b) => typeof b.text === "string" && types.includes(b.kind))
          )
            throw Error();
          return page(
            crypto.randomUUID(),
            p.title,
            typeof p.desc === "string" ? p.desc : "",
            p.blocks.map((b) => ({
              ...block(b.text, b.kind, !!b.done),
              detail: String(b.detail || ""),
            })),
            String(p.icon || "📄"),
            covers[p.cover] ? p.cover : 0,
          );
        });
        if (!imported.length) throw Error();
        write({ ...data, pages: [...data.pages, ...imported] });
        jump(imported[0].id);
      } else create(attachment.name.replace(/\.[^.]+$/, ""), extract(text));
      attach(undefined);
    } catch {
      notify("Choose a valid Markdown, text, CSV or workspace JSON file.");
    }
  }
  function exportCsv() {
    const rows = [data.db.fields, ...data.db.projects.map((p) => p.values)];
    download("roadmap.csv", rows.map((r) => r.map(csvCell).join(",")).join("\r\n"), "text/csv");
  }
  async function embed(b: Block, f?: File) {
    if (!f || locked) return;
    if (f.size > 500000) {
      notify("Choose an attachment smaller than 500 KB.");
      return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", () =>
      update(b, { source: String(reader.result), text: f.name }),
    );
    reader.readAsDataURL(f);
  }
  const home = active.id === "hq",
    db = active.id === "roadmap";
  return (
    <>
      <Header icon={BookOpen} hideHistory />
      {locked && (
        <div className="nk-lock">
          Read only: another tab owns editing. Saved changes appear here automatically.
          <Button onClick={take}>Take over editing</Button>
        </div>
      )}
      <div className="ws-split nk-root">
        {nav && (
          <>
            <button className="nk-shade" aria-label="Close sidebar" onClick={() => toggle(false)} />
            <aside className="ws-column nk-nav">
              <div className="nk-top">
                <button onClick={() => open("Settings & members")}>
                  <b>{data.name.slice(0, 1)}</b>
                  {data.name}
                  <ChevronDown size={16} />
                </button>
                <Tool
                  label="Collapse workspace sidebar"
                  icon={MenuIcon}
                  onClick={() => toggle(false)}
                />
              </div>
              <div className="ws-scroll">
                <button onClick={() => open("Search")}>
                  <Search size={16} />
                  Search<small>⌘ K</small>
                </button>
                <button className={home ? "current" : ""} onClick={() => jump("hq")}>
                  <House size={16} />
                  Home
                </button>
                <h4>Favorites</h4>
                {visible.filter((p) => p.favorite).map(link)}
                <h4>
                  Workspace
                  <Tool disabled={locked} icon={Plus} label="Add a page" onClick={() => create()} />
                </h4>
                {visible.filter((p) => p.id !== "hq").map(link)}
                <button disabled={locked} onClick={() => create()}>
                  <Plus size={16} />
                  Add a page
                </button>
              </div>
              <footer>
                <button onClick={() => open("Templates")}>
                  <LayoutGrid size={16} />
                  Templates
                </button>
                <button
                  disabled={locked}
                  onClick={() => {
                    attach(undefined);
                    open("Import");
                  }}
                >
                  <Download size={16} />
                  Import
                </button>
                <button onClick={() => open("Settings & members")}>
                  <Settings size={16} />
                  Settings & members
                </button>
                <button onClick={() => open("Trash")}>
                  <Trash2 size={16} />
                  Trash
                </button>
                <button
                  aria-label="Toggle appearance"
                  onClick={() =>
                    changeTheme(
                      document.documentElement.classList.contains("dark") ? "light" : "dark",
                    )
                  }
                >
                  <b>Y</b>You
                  <Moon size={16} />
                </button>
              </footer>
            </aside>
          </>
        )}
        <div className="ws-column nk-work">
          <div className="nk-top">
            {!nav && (
              <Tool label="Open workspace sidebar" icon={MenuIcon} onClick={() => toggle(true)} />
            )}
            <button onClick={() => jump("hq")}>{data.name}</button> /{" "}
            <span>
              {active.icon}  {active.title || "Untitled"}
            </span>
            <div className="ws-spacer" />
            <Tool
              icon={MessageSquare}
              label="Comments"
              active={discussion}
              onClick={() => startComments()}
            />
            <Tool
              icon={Star}
              label={active.favorite ? "Remove from favorites" : "Add to favorites"}
              disabled={locked}
              active={active.favorite}
              onClick={() => patch({ favorite: !active.favorite })}
            />
            <Menu
              trigger={<Ellipsis size={16} />}
              label="Page options"
              items={[
                { label: "Share", onClick: () => open("Share") },
                { label: "Copy page link", onClick: () => void copyLink() },
                { label: "Move to…", disabled: locked || home, onClick: () => open("Move to…") },
                { label: "Page history", onClick: () => open("Page history") },
                {
                  label: "Full width",
                  checked: !!active.wide,
                  onClick: () => patch({ wide: !active.wide }),
                },
                { label: "Font: " + (active.font || "default"), onClick: () => open("Font") },
                { label: "Export Markdown", onClick: exportPage },
                {
                  label: "Export page JSON",
                  onClick: () =>
                    download(
                      active.title + ".json",
                      JSON.stringify(active, null, 2),
                      "application/json",
                    ),
                },
                ...(db ? [{ label: "Export CSV", onClick: exportCsv }] : []),
                { label: "Print / Save as PDF", onClick: () => window.print() },
                { label: "Undo", disabled: locked, onClick: () => undo() },
                { label: "Redo", disabled: locked, onClick: () => undo(true) },
                { label: "Add icon", disabled: locked, onClick: () => open("Change page icon") },
                { label: "Change cover", disabled: locked, onClick: () => open("Change cover") },
                {
                  label: "Duplicate page",
                  disabled: locked || db,
                  onClick: () =>
                    create("copy", [], active.parent, {
                      ...active,
                      title: active.title + " copy",
                      favorite: false,
                    }),
                },

                { label: "Move to trash", disabled: home || locked, onClick: deletePage },
              ]}
            />
          </div>
          <div className="ws-scroll" ref={scroll}>
            {active.cover > 0 && (
              <div className="nk-cover" style={{ background: covers[active.cover] }}>
                <Button disabled={locked} onClick={() => open("Change cover")}>
                  Change cover
                </Button>
              </div>
            )}
            <article
              data-font={active.font}
              className={(active.cover ? "with-cover " : "") + (db || active.wide ? "wide" : "")}
            >
              <div className="nk-info">
                <button
                  className="nk-emoji"
                  disabled={locked}
                  aria-label="Change page icon"
                  onClick={() => open("Change page icon")}
                >
                  {active.icon}
                </button>
                <div>
                  {!locked && (
                    <>
                      <button onClick={() => open("Change page icon")}>Add icon</button>
                      <button onClick={() => open("Change cover")}>
                        {active.cover ? "Change" : "Add"} cover
                      </button>
                      <button onClick={() => startComments()}>Add comment</button>
                    </>
                  )}
                </div>
                <input
                  id="nk-title"
                  aria-label="Page title"
                  disabled={locked}
                  value={active.title}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => patch({ title: e.target.value })}
                  placeholder="Untitled"
                />
                <input
                  aria-label="Description"
                  disabled={locked}
                  value={active.desc}
                  onChange={(e) => patch({ desc: e.target.value })}
                  placeholder="Add a description"
                />
              </div>
              {home && (
                <>
                  <h4>
                    <Clock size={17} />
                    Jump back in
                  </h4>
                  <div className="nk-jump">
                    {visible
                      .filter((p) => p.id !== "hq")
                      .slice(0, 3)
                      .map((p) => (
                        <button key={p.id} onClick={() => jump(p.id)}>
                          <ExternalLink size={15} />
                          <b>{p.icon}</b>
                          <strong>{p.title}</strong>
                          <span>
                            {p.id === "roadmap"
                              ? data.db.projects.length + " items on the roadmap"
                              : p.desc}
                          </span>
                        </button>
                      ))}
                  </div>
                </>
              )}
              {db ? (
                <fieldset disabled={locked}>
                  <Roadmap data={data.db} update={(value) => write({ ...data, db: value })} />
                </fieldset>
              ) : (
                <div className="nk-main">
                  <div className="nk-blocks">
                    {active.blocks.map((b, i) => (
                      <div
                        key={b.id}
                        style={{ marginLeft: b.level * 20 }}
                        className={"nk-block nk-" + b.kind.toLowerCase().replaceAll(" ", "-")}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const from = active.blocks.findIndex((x) => x.id === moved);
                          if (from !== -1) move(from, i);
                          drag("");
                        }}
                      >
                        {!locked && (
                          <div className="nk-handle">
                            <Menu
                              label="Insert block"
                              trigger={<Plus size={15} />}
                              items={types.map((t) => ({
                                label: titleOf(t),
                                onClick: () => insert(i + 1, t),
                              }))}
                            />
                            <span
                              draggable
                              onDragStart={() => drag(b.id)}
                              onDragEnd={() => drag("")}
                            >
                              <Menu
                                label="Move or edit block"
                                trigger={<GripVertical size={15} />}
                                items={[
                                  {
                                    label: "Turn into…",
                                    onClick: () => {
                                      convert(b);
                                      open("Turn into…");
                                    },
                                  },
                                  { label: "Duplicate", onClick: () => duplicateBlock(i) },
                                  { label: "Add comment", onClick: () => startComments(b.id) },
                                  {
                                    label: "Indent",
                                    disabled: b.level >= 5,
                                    onClick: () => update(b, { level: b.level + 1 }),
                                  },
                                  {
                                    label: "Outdent",
                                    disabled: !b.level,
                                    onClick: () => update(b, { level: b.level - 1 }),
                                  },
                                  { label: "Move up", disabled: !i, onClick: () => move(i, i - 1) },
                                  {
                                    label: "Move down",
                                    disabled: i === active.blocks.length - 1,
                                    onClick: () => move(i, i + 1),
                                  },
                                  { label: "Delete", onClick: () => remove(i) },
                                ]}
                              />
                            </span>
                          </div>
                        )}
                        {b.kind === "Callout" && <span>{home ? "💡" : "📌"}</span>}
                        {b.kind === "Numbered" && (
                          <span>
                            {
                              active.blocks.slice(0, i + 1).filter((v) => v.kind === "Numbered")
                                .length
                            }
                            .
                          </span>
                        )}
                        {b.kind === "Bullet" && <span>•</span>}
                        {b.kind === "To-do" && (
                          <button
                            disabled={locked}
                            role="checkbox"
                            aria-checked={b.done}
                            aria-label="Complete task"
                            onClick={() => update(b, { done: !b.done })}
                          >
                            {b.done && <Check size={14} />}
                          </button>
                        )}
                        {b.kind === "Toggle" && (
                          <button
                            aria-label="Toggle content"
                            aria-expanded={b.done}
                            onClick={() => update(b, { done: !b.done })}
                          >
                            {b.done ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                          </button>
                        )}
                        <div className="nk-copy">
                          {b.kind === "Divider" ? (
                            <hr />
                          ) : b.kind === "Database" ? (
                            <Button onClick={() => jump("roadmap")}>
                              Roadmap · {data.db.projects.length} records
                            </Button>
                          ) : b.kind === "Link to page" ? (
                            <div className="nk-asset">
                              <select
                                aria-label="Link destination"
                                value={b.detail}
                                disabled={locked}
                                onChange={(e) => update(b, { detail: e.target.value })}
                              >
                                <option value="">Select a page</option>
                                {visible
                                  .filter((p) => p !== active)
                                  .map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.title}
                                    </option>
                                  ))}
                              </select>
                              <Button
                                disabled={!visible.some((p) => p.id === b.detail)}
                                onClick={() => jump(b.detail)}
                              >
                                Open
                              </Button>
                            </div>
                          ) : ["Image", "File"].includes(b.kind) ? (
                            <div className="nk-asset">
                              {b.source && b.kind === "Image" && (
                                <img src={b.source} alt={b.text} />
                              )}
                              {b.source && (
                                <a download={b.text} href={b.source}>
                                  Download {b.text}
                                </a>
                              )}
                              <input
                                disabled={locked}
                                type="file"
                                accept={b.kind === "Image" ? "image/*" : undefined}
                                aria-label={"Attach " + b.kind}
                                onChange={(e) => void embed(b, e.target.files?.[0])}
                              />
                            </div>
                          ) : (
                            <div
                              id={"nk-" + b.id}
                              contentEditable={locked ? false : "plaintext-only"}
                              suppressContentEditableWarning
                              role="textbox"
                              aria-label={b.kind}
                              ref={(node) => {
                                if (
                                  node &&
                                  node.innerText !== b.text &&
                                  node !== document.activeElement
                                )
                                  node.textContent = b.text;
                              }}
                              onClick={(e) => (e.currentTarget.dataset.editing = "yes")}
                              onBlur={(e) => delete e.currentTarget.dataset.editing}
                              onKeyDown={(e) => blockKey(e, b, i)}
                              onInput={(e) => {
                                e.currentTarget.dataset.editing = "yes";
                                update(b, { text: e.currentTarget.innerText });
                              }}
                            />
                          )}
                          {b.kind === "Toggle" && b.done && (
                            <textarea
                              aria-label="Toggle details"
                              disabled={locked}
                              value={b.detail}
                              onChange={(e) => update(b, { detail: e.target.value })}
                            />
                          )}
                          {slash === b.id && (
                            <div className="nk-slash">
                              <strong>Basic blocks {findBlock}</strong>
                              {available.map((t, n) => (
                                <button
                                  key={t}
                                  aria-selected={n === option}
                                  ref={(node) => {
                                    if (node && n === option)
                                      node.scrollIntoView({ block: "nearest" });
                                  }}
                                  onClick={() => clickType(b, t)}
                                >
                                  {titleOf(t)}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    <button
                      className="nk-add"
                      disabled={locked}
                      onClick={() => insert(active.blocks.length)}
                    >
                      + Click to add a block, or type / for commands
                    </button>
                  </div>
                  {home && (
                    <button className="nk-template" onClick={() => open("Templates")}>
                      <span>🧩</span>
                      <strong>Start from a template.</strong>
                      <p>Choose a project brief, meeting agenda or weekly checklist.</p>Explore
                      templates <ArrowRight size={15} />
                    </button>
                  )}
                </div>
              )}
            </article>
          </div>
        </div>
        {discussion && (
          <aside className="nk-discussion ws-column">
            <div className="ws-toolbar">
              <b>Comments</b>
              <span className="ws-spacer" />
              <Tool icon={X} label="Close comments" onClick={() => comments(false)} />
            </div>
            <div className="ws-toolbar">
              <Button variant={resolved ? "ghost" : "outline"} onClick={() => resolve(false)}>
                Open
              </Button>
              <Button variant={resolved ? "outline" : "ghost"} onClick={() => resolve(true)}>
                Resolved
              </Button>
            </div>
            <div className="ws-scroll">
              {!active.comments.some((c) => !!c.resolved === resolved) && (
                <p>No {resolved ? "resolved" : "open"} comments yet.</p>
              )}
              {active.comments
                .filter((c) => !!c.resolved === resolved)
                .map((c) => (
                  <section key={c.id}>
                    <b>You</b>
                    {c.block && <small>{active.blocks.find((b) => b.id === c.block)?.text}</small>}
                    <p>{c.text}</p>
                    <Button
                      disabled={locked}
                      onClick={() =>
                        patch({
                          comments: active.comments.map((v) =>
                            v.id === c.id ? { ...v, resolved: !v.resolved } : v,
                          ),
                        })
                      }
                    >
                      {resolved ? "Reopen" : "Resolve"}
                    </Button>
                  </section>
                ))}
            </div>
            {!resolved && (
              <>
                <textarea
                  disabled={locked}
                  placeholder="Write a comment…"
                  value={draft}
                  onChange={(e) => input(e.target.value)}
                />
                <Button disabled={locked || !draft.trim()} variant="primary" onClick={post}>
                  Comment
                </Button>
              </>
            )}
          </aside>
        )}
      </div>
      <Modal open={!!dialog} title={dialog} onClose={() => open()}>
        <div className="nk-dialog">
          {dialog === "Turn into…" &&
            turn &&
            types.map((kind) => (
              <Button variant="ghost" key={kind} onClick={() => clickType(turn, kind)}>
                {titleOf(kind)}
              </Button>
            ))}
          {dialog === "Move to…" &&
            visible
              .filter((p) => p !== active && !p.parent)
              .map((p) => (
                <Button
                  variant="ghost"
                  key={p.id}
                  onClick={() => {
                    patch({ parent: p.id === "hq" ? "" : p.id });
                    open();
                  }}
                >
                  {p.icon} {p.title}
                </Button>
              ))}
          {dialog === "Page history" && (
            <>
              <p>Recent page edits in this tab</p>
              {history
                .filter((p) => p.id === active.id)
                .slice(0, 12)
                .map((old, index) => (
                  <Button
                    key={revisionKey(old, index)}
                    disabled={locked}
                    onClick={() => {
                      patch(old);
                      open();
                    }}
                  >
                    Restore · {old.title} · {old.blocks.length} blocks
                  </Button>
                ))}
            </>
          )}
          {dialog === "Share" && (
            <>
              <p>This link opens the page in this browser profile.</p>
              <input className="ws-input" readOnly value={pageUrl} />
              <Button onClick={() => void copyLink()}>Copy page link</Button>
            </>
          )}
          {dialog === "Font" &&
            ["default", "serif", "mono"].map((font) => (
              <Button
                key={font}
                onClick={() => {
                  patch({ font });
                  open();
                }}
              >
                {font}
              </Button>
            ))}
          {dialog === "Settings & members" && (
            <>
              <label>
                Appearance{" "}
                <select
                  className="ws-input"
                  defaultValue={localStorage.getItem("ws:theme") || "system"}
                  onChange={(e) => changeTheme(e.target.value as "dark" | "light" | "system")}
                >
                  <option value="system">System</option>
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                </select>
              </label>
              <Button
                onClick={() =>
                  download("workspace.json", JSON.stringify(data, null, 2), "application/json")
                }
              >
                Export workspace
              </Button>
            </>
          )}
          {dialog === "Import" && (
            <>
              <p>
                Import Markdown, a CSV into Roadmap, or a JSON copy of your pages. Files stay on
                this device.
              </p>
              <input
                type="file"
                accept=".md,.txt,.csv,.json"
                ref={file}
                onChange={(e) => attach(e.target.files?.[0])}
              />
              <Button disabled={!attachment} variant="primary" onClick={() => void importFile()}>
                Import file
              </Button>
            </>
          )}
          {dialog === "Search" && (
            <>
              <input
                autoFocus
                className="ws-input"
                aria-label="Search pages"
                placeholder="Find pages or text…"
                value={term}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && match.length) jump(match[0].id);
                }}
              />
              {!match.length && <p>No matches</p>}
              {match.map((p) => (
                <Button key={p.id} variant="ghost" onClick={() => jump(p.id)}>
                  {p.icon} {p.title}
                </Button>
              ))}
            </>
          )}
          {dialog === "Change page icon" && (
            <div>
              {icons.map((i) => (
                <Button
                  key={i}
                  variant="ghost"
                  onClick={() => {
                    patch({ icon: i });
                    open();
                  }}
                >
                  {i}
                </Button>
              ))}
            </div>
          )}
          {dialog === "Change cover" &&
            covers.map((bg, i) => (
              <button
                style={{ background: bg, height: 46 }}
                key={bg}
                aria-label={"Cover " + i}
                onClick={() => {
                  patch({ cover: i });
                  open();
                }}
              >
                {!i ? "Remove cover" : ""}
              </button>
            ))}
          {dialog === "Trash" &&
            (data.pages.some((p) => p.deleted) ? (
              data.pages
                .filter((p) => p.deleted)
                .map((p) => (
                  <Button
                    key={p.id}
                    disabled={locked}
                    onClick={() => {
                      patch({ deleted: false }, p);
                      jump(p.id);
                    }}
                  >
                    Restore {p.title}
                  </Button>
                ))
            ) : (
              <p>Trash is empty</p>
            ))}
          {dialog === "Templates" &&
            Object.entries(starters).map(([title, blocks]) => (
              <Button disabled={locked} key={title} onClick={() => create(title, blocks)}>
                {title}
              </Button>
            ))}
          {dialog === "Add comment" &&
            active.comments.map((comment) => <p key={comment.id}>You · {comment.text}</p>)}
          {dialog === "Settings & members" && <p>You · Workspace owner</p>}
          {["Settings & members", "Add comment"].includes(dialog) && (
            <>
              <input
                autoFocus
                disabled={locked}
                className="ws-input"
                value={term}
                placeholder={dialog === "Add comment" ? "Write a comment…" : "Rename " + data.name}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && submit()}
              />
              <Button disabled={locked || !term.trim()} variant="primary" onClick={submit}>
                Save
              </Button>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}

function revisionKey(p: Page, i: number) {
  return p.id + i;
}
