import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ListFilter,
  Maximize,
  Minus,
  NotebookPen,
  PanelLeft,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Button, Header, Menu, Modal, Tool, download, notify, useHistory } from "../ui";
import "./notes-linked.css";

const categories = ["Design", "Product", "Engineering", "Other"];
const colors = ["#2878df", "#ed6b32", "#11b67b", "var(--bg)"];
const titles = [
  "What makes a screen feel real",
  "Sample data sells the screen",
  "Real names, real numbers",
  "Density earns trust",
  "Tables are the real product",
  "Undo makes people braver",
  "One primary action",
  "Panels hold tools, not decoration",
  "Variants must change the workflow",
  "Default selection",
  "A block is a decision",
  "Keyboard first",
  "Copy and paste beats install",
  "Empty states are onboarding",
  "Charts are arguments",
  "Sidebars hold places",
  "Colour follows meaning",
  "Themes are not variants",
  "Interview with an agency lead",
  "Own the code",
  "Docs are part of the product",
  "Token names are an API",
  "Changelogs are marketing",
  "Lifetime updates change the roadmap",
  "Skeletons should match the layout",
  "Fast first screens",
  "Motion for cause and effect",
];
const initialText = [
  "Put a real problem in front of the user. A dashboard on a busy Monday morning has late invoices, orders in flight and a few customers waiting for an answer.",
  "Build the demo around one company and its customers. When people show up twice the reader can follow their story.",
  "A total of 1,284 looks like someone counted. A table full of round numbers looks like someone guessed.\n\nLeave room for variation. An unexpected dip in a region can tell us which customers to call next. A good example is [[Charts are arguments]].\n\nUse the same people across the workspace. Recognizing an owner from a different project makes this team feel familiar.",
  "Bring related values close enough to compare without losing the row. Test with a long customer name, a missing date and a negative balance.",
  "Opening the table is often the first thing the team does after login. Make edits easy to find, even with a large selection.",
  "Let people try a change and see what it does. Restore the selection along with the edit when they undo.",
  "Give the next action the simplest path. The secondary tools can live in a menu.",
  "Open a panel when the user needs context for a decision. Remember which controls they used last.",
  "Compare how long it takes to answer the same question with each layout.",
  "Select the record a returning user worked on last. Show its name in both panes.",
  "Name the decision first. Then make the data people need to reach that decision visible together.",
  "Trace the route from search to the first result to its action menu with a keyboard.",
  "Keep the smallest example short and place the full example next to it.",
  "Invite the first useful action and explain what will change after it.",
  "Before adding a graph, write down the question that its reader needs to answer.",
  "A sidebar contains destinations and tools for moving between them.",
  "Reserve distinctive colors for changes that need attention.",
  "Build theme choices into the base components so each layout gets the same behavior.",
  "Ask about the last delivery. Which pieces did they customize for their client?",
  "Give teams a path to maintain their own changes when the upstream library moves.",
  "Pair every component with a complete example and an explanation of its constraints.",
  "A rename can affect dozens of clients. Publish a migration table with every change.",
  "Write the benefit in the first line and include a short example.",
  "Make room each week for maintenance, accessibility and compatibility checks.",
  "Match the line widths, column gaps and vertical rhythm of the final page.",
  "Load the primary record first and fetch the history behind it.",
  "Show where the new item came from and keep the selected row visible.",
];
const specs = [
  [270, 532, 0, 1, 3, 5, 6, 7, 8, 10],
  [207, 634, 0, 2, 9],
  [284, 670, 3],
  [357, 602, 0, 4, 11],
  [370, 699, 1, 5],
  [334, 641, 1, 11],
  [201, 493, 0, 15],
  [165, 567, 0, 15],
  [236, 401, 1, 10, 23],
  [193, 712, 0, 13],
  [273, 324, 1, 12],
  [402, 641, 2],
  [279, 232, 2, 19],
  [144, 722, 1],
  [385, 553, 0, 16],
  [148, 521, 0],
  [383, 488, 0, 21],
  [361, 360, 0, 21, 23],
  [89, 416, 3],
  [290, 162, 2],
  [149, 271, 3, 22],
  [405, 404, 2],
  [184, 330, 3, 23],
  [303, 409, 1],
  [501, 415, 2, 25],
  [504, 486, 2],
  [419, 218, 0],
];
const initial = titles.map((title, i) => {
  const [x, y, category, ...to] = specs[i];
  return {
    modified: 0,
    id: String(i),
    title,
    x,
    y,
    category,
    tags: [i === 2 ? "writing" : categories[category].toLowerCase()],
    date: "Oct 29, 2026",
    text:
      initialText[i] +
      (to.length ? "\n\n" + to.map((j) => "[[" + titles[j] + "]]").join(" · ") : ""),
  };
});
type Note = (typeof initial)[number];
const token = /\[\[([^\]]+)\]\]/g;
function plain(text: string) {
  return text.replace(token, "$1");
}
function Dot({ cat }: { cat: number }) {
  return (
    <i
      className="nl-dot"
      style={{ background: colors[cat], border: cat === 3 ? "1px solid var(--muted)" : "" }}
    />
  );
}

export default function Linked() {
  const { state: notes, set, undo, redo, save } = useHistory(initial);
  const [active, select] = useState(() => sessionStorage.getItem("ws:linked:active") || "2");
  useEffect(() => {
    sessionStorage.setItem("ws:linked:active", active);
  }, [active]);
  const [nav, showNav] = useState(() => innerWidth > 900);
  const [open, showPane] = useState(() => innerWidth > 720);
  const [mode, switchMode] = useState("Map");
  const [path, trail] = useState(["0", "1", "2"].map((id) => ({ id, key: crypto.randomUUID() })));
  const [editing, edit] = useState(false);
  const [query, search] = useState("");
  const [sort, order] = useState("Recently edited");
  const [unlinked, only] = useState(false);
  const [filterTag, filterBy] = useState("");
  const [offset, setOffset] = useState(2);
  const upload = useRef<HTMLInputElement>(null);
  async function importVault(file: File) {
    try {
      const list = JSON.parse(await file.text());
      if (
        !Array.isArray(list) ||
        !list.length ||
        list.length > 1000 ||
        list.some(
          (item) =>
            typeof item.id !== "string" ||
            typeof item.title !== "string" ||
            typeof item.text !== "string" ||
            !Number.isFinite(item.x) ||
            !Number.isFinite(item.y) ||
            !Array.isArray(item.tags) ||
            item.tags.some((t: unknown) => typeof t !== "string") ||
            !categories[item.category],
        )
      )
        throw Error();
      set(list);
      select(list[0].id);
      showPane(true);
      trail([{ id: list[0].id, key: crypto.randomUUID() }]);
      setOffset(0);
      fit();
    } catch {
      notify("Choose a JSON vault exported from this editor.");
    }
  }
  const [tag, setTag] = useState("");
  const [dialog, show] = useState("");
  const [hidden, hide] = useState<number[]>([]);
  const [depth, limit] = useState(0);
  const [zoom, scale] = useState(100);
  const [pan, move] = useState({ x: 0, y: 0 });
  const [hot, hover] = useState("");
  const [ghost, drag] = useState<{ id: string; x: number; y: number } | null>(null);
  const cursor = useRef<{ x: number; y: number; dx: number; dy: number; id: string } | null>(null);
  const graph = useRef<SVGSVGElement>(null),
    panel = useRef<HTMLDivElement>(null),
    find = useRef<HTMLInputElement>(null);
  const byId = new Map(notes.map((n) => [n.id, n]));
  const byTitle = new Map(notes.filter((n) => n.title).map((n) => [n.title.toLowerCase(), n]));
  const note = byId.get(active) || notes[0];
  const links = notes.flatMap((n) =>
    [
      ...new Set(Array.from(n.text.matchAll(token), (m) => byTitle.get(m[1].toLowerCase()))),
    ].flatMap((to) => (to && n !== to ? [{ from: n, to }] : [])),
  );
  const related = (n: Note) =>
    links.filter((l) => l.to === n || l.from === n).map((l) => (l.to === n ? l.from : l.to));
  const inbound = links.filter((l) => l.to === note).map((l) => l.from);
  const nearby = related(note);
  const visible =
    depth === 0
      ? notes
      : depth === 2
        ? [note, ...nearby]
        : [note, ...nearby, ...nearby.flatMap(related)];
  const nodes = notes.filter((n) => visible.includes(n) && !hidden.includes(n.category));
  const shown = notes.filter(
    (n) =>
      !hidden.includes(n.category) &&
      (!filterTag || n.tags.includes(filterTag)) &&
      (!unlinked || !related(n).length) &&
      [n.title, n.text, ...n.tags].join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  if (sort === "Title") shown.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "Recently edited") shown.sort((a, b) => (b.modified || 0) - (a.modified || 0));
  if (sort === "Most linked") shown.sort((a, b) => related(b).length - related(a).length);
  const panes = path
    .slice(0, offset + 1)
    .flatMap((pair) => (byId.has(pair.id) ? [byId.get(pair.id)!] : []));
  const previous = panes.at(-2);
  function seek(index: number) {
    if (!path[index] || !byId.has(path[index].id)) return;
    select(path[index].id);
    setOffset(index);
    showPane(true);
    edit(false);
    setTag("");
  }
  function closePane() {
    if (mode === "Trail" && offset > 0) {
      const next = path.filter((_, i) => i !== offset);
      trail(next);
      select(next[offset - 1].id);
      setOffset(offset - 1);
      edit(false);
    } else showPane(false);
  }
  function isolate() {
    trail([{ id: note.id, key: crypto.randomUUID() }]);
    setOffset(0);
  }
  function mention(source: Note, dest: Note) {
    patch({ text: source.text.replace(dest.title, () => "[[" + dest.title + "]]") }, source);
  }
  function mentions(n: Note) {
    return n.title
      ? notes.filter(
          (source) =>
            source !== n &&
            !links.some((l) => l.from === source && l.to === n) &&
            source.text.includes(n.title),
        )
      : [];
  }
  function jump(id: string) {
    select(id);
    showPane(true);
    edit(false);
    setTag("");
    const index = path.findIndex((t) => t.id === id);
    const next =
      index >= 0
        ? path
        : [...path.slice(0, offset + 1).slice(-29), { id, key: crypto.randomUUID() }];
    trail(next);
    setOffset(index >= 0 ? index : next.length - 1);
    if (innerWidth <= 900) showNav(false);
    panel.current?.scrollTo(0, 0);
  }
  function create(title = "Untitled", copy?: Note) {
    const id = crypto.randomUUID();
    set([
      {
        ...note,
        ...copy,
        id,
        title,
        category: copy?.category ?? 3,
        tags: copy?.tags ?? [],
        text: copy?.text ?? "",
        date: new Date().toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
        x: 92 + ((notes.length * 71) % 380),
        y: 85 + ((notes.length * 133) % 640),
      },
      ...notes,
    ]);
    jump(id);
    hide([]);
    search("");
    limit(0);
    order("Recently edited");
    only(false);
    filterBy("");
    fit();
    edit(true);
    setTimeout(() => panel.current?.querySelector("input")?.select(), 50);
  }
  function patch(changes: Partial<Note>, target = note) {
    set(notes.map((n) => (n === target ? { ...n, ...changes, modified: Date.now() } : n)));
  }
  function remove() {
    const left = notes.filter((n) => n !== note);
    set(left);
    select(left[0].id);
    trail([{ id: left[0].id, key: crypto.randomUUID() }]);
    setOffset(0);
    show("");
    edit(false);
  }
  function tagNote() {
    if (tag.trim() && !note.tags.includes(tag.trim())) patch({ tags: [...note.tags, tag.trim()] });
    setTag("");
  }
  function fit() {
    scale(100);
    move({ x: 0, y: 0 });
  }
  function zoomBy(amount: number) {
    scale((v) => Math.max(35, Math.min(320, v + amount)));
  }
  function findNote() {
    showNav(true);
    setTimeout(() => find.current?.focus(), 50);
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        findNote();
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  const switcher = (
    <div className="nl-switch">
      {["Trail", "Map"].map((v) => (
        <button
          key={v}
          aria-pressed={mode === v}
          onClick={() => {
            switchMode(v);
            if (innerWidth < 720) showPane(false);
          }}
        >
          {v}
        </button>
      ))}
    </div>
  );
  const menus = (
    <>
      <Menu
        trigger="File"
        items={[
          { label: "New note", onClick: () => create() },
          { label: "Duplicate note", onClick: () => create(note.title + " copy", note) },
          { label: "Open vault", onClick: () => upload.current?.click() },
          {
            label: "Save vault",
            onClick: () => {
              save();
              download("vault.json", JSON.stringify(notes, null, 2), "application/json");
            },
          },
          {
            label: "Export note",
            onClick: () =>
              download((note.title || "note") + ".md", "# " + note.title + "\n\n" + note.text),
          },
          {
            label: "Export vault",
            onClick: () =>
              download("notes.json", JSON.stringify(notes, null, 2), "application/json"),
          },
          { label: "Delete note", disabled: notes.length < 2, onClick: () => show("Delete note?") },
        ]}
      />
      <Menu
        trigger="Edit"
        items={[
          { label: "Undo", disabled: !undo, onClick: () => undo?.() },
          { label: "Redo", disabled: !redo, onClick: () => redo?.() },
          {
            label: "Edit text",
            onClick: () => {
              showPane(true);
              edit(true);
            },
          },
          { label: "Insert link", onClick: () => show("Insert link") },
          { label: "Change category", onClick: () => show("Category") },
          { label: "Find in notes", onClick: findNote },
        ]}
      />
      <Menu
        trigger="View"
        items={[
          { label: "Notes panel", checked: nav, onClick: () => showNav(!nav) },
          {
            label: open ? "Close pane" : "Open pane",
            onClick: () => (open ? closePane() : showPane(true)),
          },
          { label: "Close other panes", onClick: isolate },
          ...["Trail", "Map"].map((v) => ({
            label: v,
            checked: mode === v,
            onClick: () => switchMode(v),
          })),
          { label: "Fit the map", onClick: fit },
        ]}
      />
    </>
  );
  function richText(text: string) {
    let partOffset = 0;
    return text.split(/(\[\[[^\]]+\]\])/g).map((s, i) => {
      partOffset += s.length;
      if (!(i % 2)) return s;
      const title = s.slice(2, -2);
      const target = byTitle.get(title.toLowerCase());
      return (
        <button
          className="nl-link"
          key={partOffset}
          onClick={(e) => {
            e.stopPropagation();
            if (target) jump(target.id);
            else create(title);
          }}
        >
          {title}
        </button>
      );
    });
  }
  function position(n: Note) {
    return ghost?.id === n.id ? ghost : n;
  }
  return (
    <>
      <input
        hidden
        type="file"
        ref={upload}
        accept=".json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void importVault(f);
        }}
      />
      <Header
        title={
          <span className="nl-title">
            <Tool icon={PanelLeft} label="Notes panel" active={nav} onClick={() => showNav(!nav)} />
            <NotebookPen size={16} />
            Linked notes<span className="nl-menus">{menus}</span>
          </span>
        }
        undo={undo}
        redo={redo}
        actions={
          <>
            <div className="nl-mode">{switcher}</div>
            <Button variant="primary" onClick={() => create()}>
              <Plus size={15} />
              New note
            </Button>
          </>
        }
      />
      <div className="nl-mobile ws-toolbar">
        {menus}
        <div className="ws-spacer" />
        {switcher}
      </div>
      <div className={"ws-split nl-root" + (mode === "Trail" ? " nl-trailing" : "")}>
        {nav && (
          <>
            <button className="nk-shade" aria-label="Close notes" onClick={() => showNav(false)} />
            <aside className="ws-column nl-nav">
              <div className="ws-toolbar">
                <Search size={15} />
                <input
                  ref={find}
                  placeholder="Find in notes"
                  aria-label="Find in notes"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && shown.length) jump(shown[0].id);
                  }}
                />
                <kbd>⌘F</kbd>
              </div>
              <div className="nl-count">
                {shown.length} notes
                <Menu
                  label="Filter and sort notes"
                  trigger={<ListFilter size={16} />}
                  items={[
                    ...["Recently edited", "Most linked", "Title"].map((label) => ({
                      label,
                      onClick: () => order(label),
                      checked: sort === label,
                    })),
                    { label: "All notes", checked: !unlinked, onClick: () => only(false) },
                    { label: "Unlinked only", checked: unlinked, onClick: () => only(true) },
                    { label: "All tags", checked: !filterTag, onClick: () => filterBy("") },
                    ...[...new Set(notes.flatMap((n) => n.tags))].toSorted().map((label) => ({
                      label,
                      checked: label === filterTag,
                      onClick: () => filterBy(label),
                    })),
                  ]}
                />
              </div>
              <div className="ws-scroll">
                {shown.map((n) => (
                  <button key={n.id} aria-current={note === n} onClick={() => jump(n.id)}>
                    <Dot cat={n.category} />
                    <span>{n.title || "Untitled"}</span>
                    <span aria-label={related(n).length + " links"}>{related(n).length}</span>
                  </button>
                ))}
                {!shown.length && <p>No matches</p>}
              </div>
            </aside>
          </>
        )}
        <section className="nl-map">
          {mode === "Map" ? (
            <>
              <svg
                className="nl-graph"
                role="group"
                aria-label="Linked notes map"
                ref={graph}
                viewBox="0 0 576 884"
                onWheel={(e) => zoomBy(e.deltaY > 0 ? -10 : 10)}
                onPointerDown={(e) => {
                  const id =
                    (e.target as Element).closest("[data-note]")?.getAttribute("data-note") || "";
                  const origin = byId.get(id) || pan;
                  cursor.current = { id, x: e.clientX, y: e.clientY, dx: origin.x, dy: origin.y };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const start = cursor.current;
                  if (!start) return;
                  const factor = e.currentTarget.getScreenCTM()?.a || 1,
                    ratio = factor * (start.id ? zoom / 100 : 1);
                  const dest = {
                    x: start.dx + (e.clientX - start.x) / ratio,
                    y: start.dy + (e.clientY - start.y) / ratio,
                  };
                  if (start.id) drag({ ...dest, id: start.id });
                  else move(dest);
                }}
                onPointerUp={(e) => {
                  const start = cursor.current;
                  if (start?.id) {
                    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) jump(start.id);
                    else if (ghost) patch({ x: ghost.x, y: ghost.y }, byId.get(start.id));
                  }
                  drag(null);
                  cursor.current = null;
                }}
                onPointerCancel={() => {
                  cursor.current = null;
                  drag(null);
                }}
              >
                <g
                  transform={
                    "translate(" +
                    (pan.x + 288) +
                    " " +
                    (pan.y + 442) +
                    ") scale(" +
                    zoom / 100 +
                    ") translate(-288 -442)"
                  }
                >
                  {links
                    .filter((l) => nodes.includes(l.from) && nodes.includes(l.to))
                    .map(({ from, to }) => (
                      <line
                        key={from.id + "-" + to.id}
                        x1={position(from).x}
                        y1={position(from).y}
                        x2={position(to).x}
                        y2={position(to).y}
                        stroke={
                          hot && (from.id === hot || to.id === hot)
                            ? "var(--muted)"
                            : "var(--border)"
                        }
                      />
                    ))}
                  {nodes.map((n) => {
                    const r = 4 + related(n).length * 0.9,
                      selected = n === note || hot === n.id;
                    return (
                      <g
                        key={n.id}
                        tabIndex={0}
                        role="button"
                        aria-label={n.title || "Untitled"}
                        data-note={n.id}
                        transform={"translate(" + position(n).x + " " + position(n).y + ")"}
                        onPointerEnter={() => hover(n.id)}
                        onPointerLeave={() => hover("")}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") jump(n.id);
                        }}
                      >
                        <circle r={14} fill="transparent" />
                        {(selected || nearby.includes(n) || n.id === "0") && (
                          <circle
                            r={r + 5}
                            stroke={selected ? "var(--fg)" : "var(--muted)"}
                            strokeWidth={selected ? 1.5 : 0.7}
                            fill="var(--bg)"
                          />
                        )}
                        <circle
                          r={r}
                          fill={colors[n.category]}
                          stroke={n.category === 3 ? "var(--muted)" : "var(--bg)"}
                          strokeWidth={1.5}
                        />
                        {(selected ||
                          zoom >= 140 ||
                          ![5, 13, 14, 21, 22, 23, 24].includes(+n.id)) && (
                          <text
                            textAnchor="middle"
                            y={r + 15}
                            fill="var(--fg)"
                            stroke="var(--bg)"
                            strokeWidth={2.5}
                            paintOrder="stroke"
                            fontSize={11}
                          >
                            {(n.title || "Untitled").slice(0, 36)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              </svg>
              <div className="nl-switch nl-depth">
                {["Whole vault", "Two links", "One link"].map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={depth === i}
                    onClick={() => {
                      limit(i);
                      fit();
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <div className="nl-legend">
                {categories.map((c, i) => (
                  <button
                    key={c}
                    aria-pressed={!hidden.includes(i)}
                    onClick={() =>
                      hide(hidden.includes(i) ? hidden.filter((v) => v !== i) : [...hidden, i])
                    }
                  >
                    <Dot cat={i} />
                    {c}
                    <span>{notes.filter((n) => n.category === i).length}</span>
                  </button>
                ))}
              </div>
              <div className="nl-zoom">
                <Tool label="Zoom out" icon={Minus} onClick={() => zoomBy(-10)} />
                {zoom}%<Tool label="Zoom in" icon={Plus} onClick={() => zoomBy(10)} />
                <Tool label="Fit the map" icon={Maximize} onClick={fit} />
              </div>
            </>
          ) : (
            <div className="nl-trail">
              {panes.slice(0, -2).map((n) => (
                <button
                  type="button"
                  key={n.id}
                  className="nl-spine"
                  onClick={() => seek(path.findIndex((p) => p.id === n.id))}
                >
                  {n.title}
                </button>
              ))}
              {previous ? (
                <section className="nl-reader" key={previous.id}>
                  <div>
                    <button type="button" className="nl-prior" onClick={() => seek(offset - 1)}>
                      {previous.title}
                    </button>
                    <Tool
                      label="Close previous pane"
                      icon={X}
                      onClick={() => {
                        trail(path.filter((_, i) => i !== offset - 1));
                        setOffset(offset - 1);
                      }}
                    />
                  </div>
                  <div className="nl-meta">
                    {previous.date}{" "}
                    {previous.tags.map((t) => (
                      <button type="button" key={t} onClick={() => filterBy(t)}>
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="nl-text">
                    <p>{richText(previous.text)}</p>
                  </div>
                  <footer>
                    Links to this note ({links.filter((l) => l.to === previous).length})
                    {links
                      .filter((l) => l.to === previous)
                      .map(({ from }) => (
                        <button key={from.id} onClick={() => jump(from.id)}>
                          {from.title}
                        </button>
                      ))}
                  </footer>
                  {mentions(previous).map((n) => (
                    <div key={n.id}>
                      {n.title}
                      <Button onClick={() => mention(n, previous)}>Link</Button>
                    </div>
                  ))}
                </section>
              ) : (
                <Button onClick={findNote}>Find in notes</Button>
              )}
            </div>
          )}
        </section>
        {mode === "Trail" && (
          <div className="ws-toolbar nl-breadcrumb">
            {path.map(
              ({ id, key }, i) =>
                byId.has(id) && (
                  <button
                    type="button"
                    key={key}
                    aria-current={i === offset}
                    onClick={() => seek(i)}
                  >
                    {byId.get(id)?.title}
                    <ChevronRight size={12} />
                  </button>
                ),
            )}
            <span className="ws-spacer" />
            {offset + 1} of {path.length}
            <Tool
              icon={ChevronLeft}
              label="Previous pane"
              disabled={!offset}
              onClick={() => seek(offset - 1)}
            />
            <Tool
              icon={ChevronRight}
              label="Next pane"
              disabled={offset >= path.length - 1}
              onClick={() => seek(offset + 1)}
            />
          </div>
        )}
        {open && (
          <section ref={panel} className="nl-reader">
            <div>
              <input
                aria-label="Note title"
                placeholder="Untitled"
                value={note.title}
                onChange={(e) => {
                  const title = e.target.value;
                  set(
                    notes.map((n) =>
                      n === note
                        ? { ...n, title }
                        : {
                            ...n,
                            text: n.text.replaceAll(
                              "[[" + note.title + "]]",
                              () => "[[" + title + "]]",
                            ),
                          },
                    ),
                  );
                }}
              />
              <Tool label="Close pane" icon={X} onClick={closePane} />
            </div>
            <div className="nl-meta">
              {note.date}
              {note.tags.map((t) => (
                <button
                  key={t}
                  aria-label={"Remove " + t}
                  onClick={() => patch({ tags: note.tags.filter((v) => v !== t) })}
                >
                  {t}
                  <X size={13} />
                </button>
              ))}
              <input
                aria-label="Add a tag"
                placeholder="Add a tag"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") tagNote();
                }}
                onBlur={tagNote}
              />
            </div>
            {editing ? (
              <>
                <textarea
                  autoFocus
                  aria-label="Note text"
                  placeholder="Write a note. Use [[title]] to link another note."
                  value={note.text}
                  onChange={(e) => patch({ text: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") edit(false);
                  }}
                />
                <div>
                  <Button variant="ghost" onClick={() => show("Insert link")}>
                    Insert link
                  </Button>
                  <Button variant="primary" onClick={() => edit(false)}>
                    Done
                  </Button>
                </div>
              </>
            ) : (
              <div
                className="nl-text"
                role="textbox"
                tabIndex={0}
                onClick={() => edit(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") edit(true);
                }}
                aria-label="Edit note"
              >
                {Array.from((note.text || "Write a note…").matchAll(/[^\n]+/g), (line) => (
                  <p key={line.index}>{richText(line[0])}</p>
                ))}
              </div>
            )}
            <footer>
              Links to this note ({inbound.length})
              {mentions(note).length > 0 && <h4>Mentioned without a link</h4>}
              {mentions(note).map((n) => (
                <Button key={n.id} onClick={() => mention(n, note)}>
                  {n.title} · Link
                </Button>
              ))}
              {inbound.map((n) => (
                <button key={n.id} onClick={() => jump(n.id)}>
                  <strong>{n.title}</strong>
                  {plain(n.text).slice(0, 200)}
                </button>
              ))}
            </footer>
          </section>
        )}
      </div>
      <Modal title={dialog} open={!!dialog} onClose={() => show("")}>
        {dialog === "Delete note?" ? (
          <Button variant="danger" onClick={remove}>
            Delete {note.title}
          </Button>
        ) : dialog === "Category" ? (
          categories.map((c, i) => (
            <Button
              key={c}
              variant="ghost"
              onClick={() => {
                patch({ category: i });
                show("");
              }}
            >
              <Dot cat={i} />
              {c}
            </Button>
          ))
        ) : (
          notes
            .filter((n) => n !== note)
            .map((n) => (
              <Button
                key={n.id}
                style={{ display: "flex" }}
                variant="ghost"
                onClick={() => {
                  patch({ text: note.text + " [[" + n.title + "]]" });
                  show("");
                  showPane(true);
                }}
              >
                {n.title}
              </Button>
            ))
        )}
      </Modal>
    </>
  );
}
