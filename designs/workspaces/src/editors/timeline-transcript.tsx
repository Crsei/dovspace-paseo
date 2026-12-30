import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  GripVertical,
  PanelLeft,
  PanelRight,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  SkipBack,
  SkipForward,
  Trash2,
} from "lucide-react";
import { Button, Tool, Modal, download, notify, useHistory } from "../ui";
import {
  TimelineHeader,
  SaveButton,
  Rate,
  Ruler,
  Tabs,
  Wave,
  seconds,
  photo,
  palette,
  uid,
  percent,
  position,
  srt,
  csv,
  useClock,
} from "./timeline-base";

const speakers = ["Maya Chen", "Daniel Okafor", "Voiceover"];
const files = ["Daniel Okafor interview", ...speakers.slice(0, 2), "Launch film narration"];
const labels = ["Full session", "Host mic", "Guest mic", "Voice track"];
const tags = [
  "Blank file pain",
  "Blocks workflow",
  "Design craft",
  "Launch proof",
  "Advice",
  "Hook line",
];
const swatches = [
  "#fa2350",
  "#00aaf0",
  "#914ffe",
  "#06b882",
  "#fa9b05",
  "#00b6aa",
  "#6366f1",
  "#64748b",
];
const colourNames = ["rose", "sky", "violet", "emerald", "amber", "teal", "indigo", "slate"];
const words = [
  "Welcome to the studio. Today Daniel joins me to talk about a website that took his team two days to launch. How did the project begin?",
  "We drew the whole thing on a board. Then we sat down in front of the blank file and the project came to a stop.",
  "What helped you break through?",
  "We started by combining ready-made blocks. First we chose a navigation bar, an introduction and a pricing table, then we wrote the story for each one.",
  "How did your designer react to that approach?",
  "She loved it. With the basic layout ready to go, she could focus on the details that make the site our own. The lettering, the colours and the motion.",
  "What happened when you shared the link?",
  "We released the site on Sunday morning. By the afternoon we had a hundred people on the list and a dozen messages from teams.",
  "What advice would you give someone who is still staring at that empty screen?",
  "Put something together and show it to someone. You can change every section later. It takes one reaction to find a new direction.",
  "That sounds like a good place to end. Thanks for sharing the process, Daniel.",
  "Begin with an idea on paper.",
  "Bring real sections into your project. Give the words a voice and put your design in front of someone today.",
  "Start your next launch.",
];
const starts = [0, 9, 21, 23, 33, 36, 48, 52, 60, 65, 75, 0, 3, 17];
const recordings = [80, 80, 80, 19.5];
const format = (n: number) => seconds(n) + "." + (Math.floor(n * 10 + 0.0001) % 10);
function owner(line: number) {
  return line >= 11 ? 2 : line % 2;
}
function endOf(line: number) {
  return line === 10 ? 80 : line === 13 ? 19.5 : starts[line + 1];
}
const cuts = [
  [3, 11, 5, 0, 6],
  [0, 1, 0, 14, 26],
  [0, 3, 1, 0, 16],
  [2, 5, 2, 13, 28],
  [0, 7, 3, 0, 16],
  [1, 8, 4, 0, 14],
  [2, 9, 4, 9, 23],
  [3, 13, 5, 0, 4],
  [1, 0, 1, 4, 19],
  [1, 6, 4, 0, 7],
  [2, 7, 3, 4, 17],
  [3, 12, 5, 0, 9],
];
const initial = {
  words,
  tags,
  colours: swatches.slice(0, tags.length),
  title: "Why teams start with blocks",
  target: 45,
  cuts: cuts.map(([file, line, tag, from, to], i) => ({
    file,
    line,
    tag,
    from,
    to: Math.min(words[line].split(" ").length, to),
    id: String(i),
    note: "",
  })),
  order: cuts.slice(0, 8).map((_, i) => String(i)),
};
type Cut = (typeof initial.cuts)[number];
const numbered = (prefix: string, i: number) => prefix + "-" + i;
function Dot({ color }: { color: string }) {
  return <i className="tl-dot" style={{ background: color }} />;
}
export function Transcript() {
  const { state: s, set, undo, redo, save } = useHistory(initial);
  const [colour, pickColour] = useState(swatches[0]);
  const [group, sort] = useState("By tag");
  const [editing, editHighlight] = useState("");
  const highlighted = s.cuts.find((k) => k.id === editing);
  const colours = s.tags.map((_, i) => s.colours?.[i] ?? swatches[i % swatches.length]);
  const tagColour = (n: number) => colours[n] ?? "#878789";
  const tagName = (n: number) => s.tags[n] ?? "Untagged";
  const [file, choose] = useState(0);
  const [select, activate] = useState("2");
  const [left, library] = useState(innerWidth > 1024);
  const [right, drawer] = useState(innerWidth > 820);
  const [tab, change] = useState("Transcript");
  const [query, search] = useState("");
  const [tag, filter] = useState(-1);
  const [speaker, person] = useState(-1);
  const [follow, sync] = useState(true);
  const [mode, view] = useState("Reel");
  const [dialog, show] = useState("");
  const [value, write] = useState("");
  const [index, edit] = useState(0);
  const [attached, audio] = useState<Record<number, string>>({});
  const [stopAt, stop] = useState(-1);
  const [selection, range] = useState<{ line: number; from: number; to: number } | null>(null);
  const [selectedTag, assign] = useState(0);
  const upload = useRef<HTMLInputElement>(null);
  const drag = useRef(-1);
  const player = useRef<HTMLAudioElement>(null);
  const urls = useRef(new Map<number, string>());
  const wordsAt = (c: Cut) => s.words[c.line].split(" ").slice(c.from, c.to).join(" ");
  const bounds = (c: Cut) => {
    const k = (endOf(c.line) - starts[c.line]) / s.words[c.line].split(" ").length;
    return { start: starts[c.line] + c.from * k, end: starts[c.line] + c.to * k };
  };
  let length = 0;
  const reel = s.order
    .flatMap((id) => s.cuts.filter((c) => c.id === id))
    .map((c) => {
      const span = bounds(c);
      const start = length;
      length += span.end - span.start;
      return Object.assign({}, c, { start, end: length, name: wordsAt(c) });
    });
  const source = mode === "Source";
  const duration = source ? recordings[file] : Math.max(0.01, length);
  const c = useClock(duration);
  const { t, play, seek, playing, speed } = c;
  const now = reel.findIndex((k, i) => k.start <= t && (t < k.end || i === reel.length - 1));
  const live = reel[Math.max(0, now)];
  const media = source || !live ? file : live.file;
  const playAt = source || !live ? t : bounds(live).start + t - live.start;
  const reading = starts.findLastIndex(
    (v, i) => v <= playAt && playAt < endOf(i) && (media === 3 ? i >= 11 : i <= 10),
  );
  const src = attached[media];
  useEffect(() => {
    if (stopAt >= 0 && t >= stopAt - 0.008) {
      play(false);
      stop(-1);
    }
    const node = player.current;
    if (!node || !src) return;
    node.playbackRate = speed;
    if (Number.isFinite(node.duration) && Math.abs(node.currentTime - playAt) > 0.12)
      node.currentTime = playAt;
    if (playing && node.paused && (!Number.isFinite(node.duration) || playAt < node.duration))
      void node.play().catch(() => {});
    else if (!playing) node.pause();
  }, [t, playing, playAt, src, speed, stopAt, play]);
  useEffect(() => {
    if (follow && playing) {
      if (file !== media) choose(media);
      document.getElementById("tl-line-" + reading)?.scrollIntoView({ block: "nearest" });
    }
  }, [follow, playing, reading, media, file]);
  useEffect(() => {
    const items = urls.current;
    return () => items.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  function jump(n: number, sourceTime: boolean) {
    view(sourceTime ? "Source" : "Reel");
    stop(-1);
    play(false);
    if (source === sourceTime && n <= duration) seek(n);
    else requestAnimationFrame(() => setPlayhead.current(n));
  }
  const setPlayhead = useRef(seek);
  setPlayhead.current = seek;
  function patch(cut: Cut, p: Partial<Cut>) {
    const next = s.cuts.slice();
    const idx = next.findIndex((item) => item.id === cut.id);
    next[idx] = { ...next[idx], ...p };
    set({ ...s, cuts: next });
  }
  function add(cut: Cut) {
    if (!s.order.includes(cut.id)) set({ ...s, order: [...s.order, cut.id] });
    activate(cut.id);
    drawer(true);
  }
  function remove(id: string) {
    set({ ...s, order: s.order.filter((k) => k !== id) });
    activate(s.order.find((k) => k !== id) || "");
    jump(0, false);
  }
  function reorder(a: number, b: number) {
    if (a < 0 || b < 0 || a >= s.order.length || b >= s.order.length) return;
    const next = s.order.slice();
    next.splice(b, 0, ...next.splice(a, 1));
    set({ ...s, order: next });
  }
  function filterBy(k: number, n: number) {
    filter(k);
    person(n);
    change("Highlights");
    search("");
    if (innerWidth < 820) library(false);
  }
  function selectFile(i: number) {
    choose(i);
    filter(-1);
    person(-1);
    change("Transcript");
    search("");
    jump(0, true);
    if (innerWidth <= 820) library(false);
  }
  const menus = {
    File: [
      "Export edit decision list CSV",
      "Export reel transcript TXT",
      "Attach audio",
      "Save",
      "Export",
    ],
    Edit: ["Undo", "Redo", "Search all recordings", "Remove selected clip", "New tag"],
    View: ["Transcript", "Highlights", "Search results", "Library", "Reel", "Follow the playhead"],
    Reel: [
      playing ? "Pause" : "Play",
      "Play from the start",
      "Previous clip",
      "Next clip",
      "Clear reel",
      "Export SRT",
    ],
  };
  function run(action: string) {
    switch (action) {
      case "Export edit decision list CSV":
        download(
          "edit-decision-list.csv",
          csv([
            [
              "Clip",
              "Recording",
              "Speaker",
              "Source in (s)",
              "Source out (s)",
              "Reel in (s)",
              "Reel out (s)",
              "Tag",
              "Text",
              "Note",
            ],
            ...reel.map((k, i) => [
              i + 1,
              files[k.file],
              speakers[owner(k.line)],
              bounds(k).start.toFixed(3),
              bounds(k).end.toFixed(3),
              k.start.toFixed(3),
              k.end.toFixed(3),
              tagName(k.tag),
              k.name,
              k.note || "",
            ]),
          ]),
          "text/csv;charset=utf-8",
        );
        return;
      case "Export reel transcript TXT":
        download(
          "reel.txt",
          s.title +
            "\n\n" +
            reel
              .map((k) => format(k.start) + "  " + speakers[owner(k.line)] + "\n" + k.name)
              .join("\n\n"),
        );
        return;
      case "Play":
      case "Pause":
        c.toggle();
        return;
      case "Previous clip":
        jump(reel[Math.max(0, now - 1)]?.start || 0, false);
        return;
      case "Next clip":
        jump(reel[now + 1]?.start ?? length, false);
        return;
      case "Follow the playhead":
        sync(!follow);
        return;
      case "Search all recordings":
      case "Search results":
        change("Search");
        requestAnimationFrame(() =>
          document.querySelector<HTMLInputElement>(".tl-search input")?.focus(),
        );
        return;
      case "Attach audio":
        upload.current?.click();
        return;
      case "Undo":
        undo?.();
        return;
      case "Redo":
        redo?.();
        return;
      case "Save":
        save();
        return;
      case "Library":
        library(!left);
        return;
      case "Reel":
        drawer(!right);
        return;
      case "Transcript":
      case "Search":
      case "Highlights":
        change(action);
        filter(-1);
        person(-1);
        return;
      case "Play from the start":
        jump(0, false);
        play(true);
        return;
      case "Remove selected clip":
        remove(select);
        return;
      case "Clear reel":
        set({ ...s, order: [] });
        jump(0, false);
        return;
      case "Export SRT":
        download("reel.srt", srt(reel));
        return;
      default:
        pickColour(swatches[s.tags.length % swatches.length]);
        write("");
        show(action);
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (dialog || e.defaultPrevented || e.altKey) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        run("Search all recordings");
        return;
      }
      if (
        e.ctrlKey ||
        e.metaKey ||
        (e.target as HTMLElement).closest("input,textarea,select,[contenteditable],[role=menu]")
      )
        return;
      const action = (
        {
          j: "Previous clip",
          l: "Next clip",
          backspace: "Remove selected clip",
          delete: "Remove selected clip",
        } as Record<string, string>
      )[e.key.toLowerCase()];
      if (action) {
        e.preventDefault();
        run(action);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function commit() {
    const next = structuredClone(s);
    if (dialog.includes("tag")) {
      next.colours = colours.slice();
      next.colours[dialog === "New tag" ? s.tags.length : index] = colour;
      if (dialog === "New tag") next.tags.push(value.trim());
      else next.tags[index] = value.trim();
    } else if (dialog === "Edit transcript") {
      next.words[index] = value.trim();
      const count = value.trim().split(" ").length;
      next.cuts.forEach((k) => {
        if (k.line === index) {
          k.to = Math.min(count, k.to);
          k.from = Math.min(k.from, k.to - 1);
        }
      });
    } else if (dialog === "Create highlight" && selection) {
      const id = uid();
      next.cuts.push({
        ...selection,
        id,
        file: selection.line >= 11 ? 3 : file === 3 ? 0 : file,
        tag: s.tags[selectedTag] ? selectedTag : -1,
        note: "",
      });
      next.order.push(id);
      activate(id);
      range(null);
    }
    set(next);
    show("");
  }
  const collection = (
    <aside className="tl-recordings ws-scroll">
      <div className="ws-toolbar">
        <b>Workspaces customer stories</b>
      </div>
      <section>
        <div className="tl-pair">
          <b>Recordings</b>4:20 total
        </div>
        {files.map((label, i) => {
          const marked = s.cuts.filter((k) => k.file === i);
          return (
            <button
              type="button"
              key={label}
              className="tl-record"
              aria-pressed={file === i}
              onClick={() => selectFile(i)}
            >
              <div className="tl-pair">
                <b>
                  <Dot color={palette[i]} />
                  {label}
                </b>
                {seconds(recordings[i])}
              </div>
              <span>
                {labels[i]}, {i === 3 ? "21" : "14"} Oct 2026
              </span>
              <div className="tl-mini">
                {marked.map((k) => (
                  <i
                    key={k.id}
                    style={{
                      background: tagColour(k.tag),
                      left: percent(bounds(k).start / recordings[i]),
                      width: percent((bounds(k).end - bounds(k).start) / recordings[i]),
                    }}
                  />
                ))}
              </div>
              <div className="tl-pair">
                {marked.length} highlights, {marked.filter((k) => s.order.includes(k.id)).length} on
                reel{" "}
                <span>
                  {Math.round(
                    (marked.reduce((total, k) => total + bounds(k).end - bounds(k).start, 0) /
                      recordings[i]) *
                      100,
                  )}
                  %
                </span>
              </div>
            </button>
          );
        })}
      </section>
      <section>
        <div className="tl-pair">
          <b>Tags</b>
          <Tool label="New tag" icon={Plus} onClick={() => run("New tag")} />
        </div>
        {s.tags.map((k, i) => (
          <div key={numbered("tag", i)} className="tl-pair">
            <button type="button" aria-label={"Show only " + k} onClick={() => filterBy(i, -1)}>
              <Dot color={tagColour(i)} />
              {k}
            </button>
            <span className="ws-spacer" />
            <Tool
              label={"Edit " + k}
              icon={Pencil}
              onClick={() => {
                show("Edit tag");
                pickColour(colours[i]);
                write(k);
                edit(i);
              }}
            />
            {s.cuts.filter((item) => item.tag === i).length}
          </div>
        ))}
      </section>
      <section>
        <b>Speakers</b>
        {speakers.map((k, i) => (
          <button
            className="tl-pair"
            type="button"
            key={k}
            aria-label={"Show only " + k}
            onClick={() => filterBy(-1, i)}
          >
            <b>{k}</b>
            {["Host", "Customer", "Launch film"][i]}
            <span className="ws-spacer" />
            {s.cuts.filter((item) => owner(item.line) === i).length}
          </button>
        ))}
      </section>
    </aside>
  );
  const lines = s.words
    .map((text, line) => ({ text, line }))
    .filter(({ line, text }) =>
      tab === "Search"
        ? text.toLowerCase().includes(query.toLowerCase())
        : file === 3
          ? line >= 11
          : line < 11,
    );
  const highlights = s.cuts.filter(
    (k) => (tag < 0 || k.tag === tag) && (speaker < 0 || speaker === owner(k.line)),
  );
  function selectWords(line: number, el: HTMLElement) {
    const chosen = window.getSelection()?.toString().trim();
    if (!chosen) return;
    const offset = s.words[line].indexOf(chosen);
    if (offset < 0 || !el.textContent?.includes(chosen.split(" ")[0])) return;
    const start = s.words[line].slice(0, offset).split(" ").length - 1;
    range({ line, from: start, to: start + chosen.split(" ").length });
    write(chosen);
    show("Create highlight");
  }
  const body = (
    <div className="tl-main ws-column">
      <div className="ws-toolbar">
        <Tool
          label={left ? "Hide the library" : "Show the library"}
          icon={PanelLeft}
          active={left}
          onClick={() => {
            library(!left);
            if (innerWidth < 820) drawer(false);
          }}
        />
        <Tabs
          options={["Transcript", "Highlights " + s.cuts.length, "Search"]}
          active={tab === "Highlights" ? "Highlights " + s.cuts.length : tab}
          onSelect={(label) => run(label.split(" ")[0])}
        />
        <span className="ws-spacer" />
        <label className="tl-search">
          <Search size={14} />
          <input
            type="search"
            placeholder="Search all"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              change(e.target.value ? "Search" : "Transcript");
            }}
          />
        </label>
        <Tool
          label={right ? "Hide the reel" : "Show the reel"}
          icon={PanelRight}
          active={right}
          onClick={() => {
            drawer(!right);
            if (innerWidth < 820) library(false);
          }}
        />
      </div>
      {tab === "Highlights" ? (
        <div className="ws-scroll tl-form">
          <div className="tl-pair">
            {highlights.length} of {s.cuts.length} highlights
            <Tabs options={["By tag", "By recording"]} active={group} onSelect={sort} />
          </div>
          {(tag >= 0 || speaker >= 0) && <Button onClick={() => filterBy(-1, -1)}>Show all</Button>}
          {highlights
            .toSorted((a, b) => (group === "By tag" ? a.tag - b.tag : a.file - b.file))
            .map((k) => (
              <div className="tl-highlight" key={k.id}>
                <b>
                  <Dot color={tagColour(k.tag)} />
                  {tagName(k.tag)} · {labels[k.file]}
                </b>
                <p>{wordsAt(k)}</p>
                {k.note && <small>{k.note}</small>}
                <Button
                  onClick={() => {
                    editHighlight(k.id);
                    show("Edit highlight");
                  }}
                >
                  Edit highlight
                </Button>
                <Button
                  onClick={() => {
                    choose(k.file);
                    change("Transcript");
                    jump(bounds(k).start, true);
                  }}
                >
                  Go to source
                </Button>
                {s.order.includes(k.id) ? (
                  <Button onClick={() => remove(k.id)}>Remove from reel</Button>
                ) : (
                  <Button onClick={() => add(k)}>Add to reel</Button>
                )}
                <select
                  className="ws-input"
                  aria-label="Highlight tag"
                  value={k.tag}
                  onChange={(e) => patch(k, { tag: +e.target.value })}
                >
                  <option value={-1}>Untagged</option>
                  {s.tags.map((name, j) => (
                    <option key={name} value={j}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
        </div>
      ) : tab === "Search" && !query ? (
        <div className="tl-form">
          <b>Search every recording</b>
          <p>Find a phrase across all transcripts.</p>
          <div className="tl-pair">
            {["blank file", "blocks", "pricing table", "launch"].map((term) => (
              <Button key={term} onClick={() => search(term)}>
                {term}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="tl-intro">
            <b>
              <Dot color={palette[file]} />
              {files[file]}
            </b>
            　{labels[file]}
            <div>
              {file === 3 ? "Voiceover" : "Maya Chen, Daniel Okafor"}, 14 Oct 2026,{" "}
              {seconds(recordings[file])},{" "}
              {
                lines
                  .map((l) => l.text)
                  .join(" ")
                  .split(" ").length
              }{" "}
              words · {attached[file] ? "Local audio" : "Silent preview"}
            </div>
            <div
              className="tl-source-wave"
              onClick={(e) => jump(position(e) * recordings[file], true)}
            >
              <Ruler duration={recordings[file]} step={file === 3 ? 5 : 10} />
              <Wave />
              {s.cuts
                .filter((k) => k.file === file)
                .map((k) => (
                  <i
                    key={k.id}
                    style={{
                      background: tagColour(k.tag),
                      left: percent(bounds(k).start / recordings[file]),
                      width: percent((bounds(k).end - bounds(k).start) / recordings[file]),
                    }}
                  />
                ))}
            </div>
          </div>
          <div className="ws-scroll tl-lines">
            {lines.map(({ text, line }) => {
              const marked = s.cuts.find((k) => k.line === line && k.file === file);
              const seq = text.split(" "),
                color = tagColour(marked?.tag ?? -1);
              return (
                <article
                  key={line}
                  id={"tl-line-" + line}
                  className={playing && media === file && line === reading ? "tl-active" : ""}
                >
                  <div>
                    <b>{speakers[owner(line)]}</b>
                    <button
                      type="button"
                      aria-label="Move the playhead here"
                      onClick={() => {
                        choose(line >= 11 ? 3 : file === 3 ? 0 : file);
                        jump(starts[line], true);
                      }}
                    >
                      {seconds(starts[line])}
                    </button>
                    <Tool
                      label="Edit transcript"
                      icon={Pencil}
                      onClick={() => {
                        show("Edit transcript");
                        write(text);
                        edit(line);
                      }}
                    />
                  </div>
                  <p onMouseUp={(e) => selectWords(line, e.currentTarget)}>
                    {seq.map((word, j) => {
                      const mark = marked && j >= marked.from && j < marked.to;
                      return (
                        <span
                          key={numbered("word", j)}
                          style={
                            mark
                              ? { background: color + "24", borderBottom: "2px solid " + color }
                              : undefined
                          }
                        >
                          {word}{" "}
                        </span>
                      );
                    })}
                    {marked && (
                      <button
                        type="button"
                        className="tl-tag"
                        style={{ background: color + "20", color: "var(--fg)" }}
                        aria-label={"Edit " + tagName(marked.tag) + " highlight"}
                        onClick={() => {
                          editHighlight(marked.id);
                          show("Edit highlight");
                        }}
                      >
                        {tagName(marked.tag)}{" "}
                        {s.order.includes(marked.id) ? "#" + (s.order.indexOf(marked.id) + 1) : ""}
                      </button>
                    )}
                  </p>
                </article>
              );
            })}
            {!lines.length && <p>No matches</p>}
          </div>
        </>
      )}
    </div>
  );
  const rail = (
    <aside className="tl-reel ws-column">
      <div className="tl-poster" style={{ backgroundImage: "url(" + photo("portrait") + ")" }}>
        <span>
          {files[media]}
          {!src && " · silent"}
        </span>
      </div>
      <div className="ws-toolbar">
        <input
          aria-label="Reel title"
          value={s.title}
          onChange={(e) => set({ ...s, title: e.target.value })}
        />
      </div>
      <div className="tl-summary">
        <div className="tl-pair">
          <label>
            Length<b>{format(length)}</b>
          </label>
          <label>
            Clips<b>{reel.length}</b>
          </label>
          <label>
            Target, seconds
            <input
              aria-label="Target, seconds"
              type="number"
              min={1}
              value={s.target}
              onChange={(e) => set({ ...s, target: Math.max(1, +e.target.value) })}
            />
          </label>
        </div>
        <div className="tl-meter">
          {files.map((label, i) => (
            <span
              key={label}
              style={{
                background: palette[i],
                width: percent(
                  reel.filter((r) => r.file === i).reduce((l, k) => l + k.end - k.start, 0) /
                    s.target,
                ),
              }}
            />
          ))}
        </div>
      </div>
      <div className="tl-pair tl-reel-head">
        Clip
        <span className="ws-spacer" />
        Length　 Total
      </div>
      <div className="ws-scroll">
        {reel.map((k, i) => (
          <article
            key={k.id}
            className={select === k.id ? "tl-active" : ""}
            draggable
            onDragStart={() => {
              drag.current = i;
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => reorder(drag.current, i)}
            style={{ borderLeftColor: palette[k.file] }}
          >
            <button
              type="button"
              className="tl-grip"
              aria-label={"Reorder clip " + (i + 1)}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp") reorder(i, i - 1);
                if (e.key === "ArrowDown") reorder(i, i + 1);
              }}
            >
              <GripVertical size={16} />
            </button>
            <button
              className="tl-reel-item"
              type="button"
              onClick={() => {
                activate(k.id);
                jump(k.start, false);
              }}
            >
              <div className="tl-pair">
                <small>{String(i + 1).padStart(2, "0")}</small>
                <b>{speakers[owner(k.line)]}</b>
                <span className="ws-spacer" />
                <b>{format(k.end - k.start)}</b>
                <small>{format(k.end)}</small>
              </div>
              <p>
                {k.name.split(" ").map((word, j, arr) => (
                  <span
                    key={numbered("w", j)}
                    className={
                      !source &&
                      now === i &&
                      j === Math.floor(((t - k.start) / (k.end - k.start)) * arr.length)
                        ? "tl-now"
                        : ""
                    }
                  >
                    {word}{" "}
                  </span>
                ))}
              </p>
            </button>
            <button
              type="button"
              className="tl-muted"
              onClick={() => {
                choose(k.file);
                jump(bounds(k).start, true);
                change("Transcript");
              }}
            >
              <Dot color={palette[k.file]} />
              {labels[k.file]} {seconds(bounds(k).start)}　<Dot color={tagColour(k.tag)} />
              {tagName(k.tag)}
            </button>
            {select === k.id && (
              <div className="tl-pair">
                Start
                <Tool
                  label="Start one word earlier"
                  icon={ChevronLeft}
                  disabled={!k.from}
                  onClick={() => patch(k, { from: k.from - 1 })}
                />
                <Tool
                  label="Start one word later"
                  icon={ChevronRight}
                  disabled={k.from + 1 === k.to}
                  onClick={() => patch(k, { from: k.from + 1 })}
                />
                End
                <Tool
                  label="End one word earlier"
                  icon={ChevronLeft}
                  disabled={k.to - 1 === k.from}
                  onClick={() => patch(k, { to: k.to - 1 })}
                />
                <Tool
                  label="End one word later"
                  icon={ChevronRight}
                  disabled={k.to === s.words[k.line].split(" ").length}
                  onClick={() => patch(k, { to: k.to + 1 })}
                />
                <span className="ws-spacer" />
                <Tool
                  label="Play this clip"
                  icon={Play}
                  onClick={() => {
                    jump(k.start, false);
                    play(true);
                    stop(k.end);
                  }}
                />
                <Tool label="Remove from reel" icon={Trash2} onClick={() => remove(k.id)} />
              </div>
            )}
          </article>
        ))}
      </div>
    </aside>
  );
  return (
    <>
      <TimelineHeader
        icon={AudioLines}
        undo={undo}
        redo={redo}
        menus={menus}
        run={run}
        actions={<SaveButton onClick={() => show("Export")} />}
      />
      <div className="tl tl-transcript ws-column">
        <div className="ws-split">
          {left && collection}
          {body}
          {right && rail}
        </div>
        <div className="ws-toolbar tl-reel-control">
          <Tool
            icon={SkipBack}
            label="Previous clip"
            onClick={() => jump(reel[Math.max(0, now - 1)]?.start || 0, false)}
          />
          <Button variant="primary" aria-label={playing ? "Pause" : "Play"} onClick={c.toggle}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </Button>
          <Tool
            icon={SkipForward}
            label="Next clip"
            onClick={() => jump(reel[now + 1]?.start ?? length, false)}
          />
          <span>
            {format(t)} / {format(duration)}
          </span>
          <span className="tl-muted">
            <Dot color={palette[media]} />
            {source
              ? labels[media]
              : "Clip " + (Math.max(0, now) + 1) + " of " + reel.length + ", " + labels[media]}
          </span>
          <span className="ws-spacer" />
          <Tabs
            options={["Reel", "Source"]}
            active={mode}
            onSelect={(k) => jump(0, k === "Source")}
          />
          <Rate clock={c} />
          <Tool
            icon={Crosshair}
            label="Follow the playhead in the transcript"
            active={follow}
            onClick={() => sync(!follow)}
          />
        </div>
        <div className="tl-reel-wave" onClick={(e) => seek(position(e) * duration)}>
          <Ruler duration={duration} step={duration > 50 ? 10 : 5} />
          <div className="tl-blocks">
            {source ? (
              <Wave />
            ) : (
              reel.map((k, i) => (
                <div
                  key={k.id}
                  style={{
                    width: percent((k.end - k.start) / length),
                    color: palette[k.file],
                    backgroundColor: palette[k.file] + "22",
                    borderColor: tagColour(k.tag),
                  }}
                >
                  <Wave seed={i + 1} />
                  <span>{i + 1}</span>
                </div>
              ))
            )}
          </div>
          <div className="tl-playhead" style={{ left: percent(t / duration) }} />
        </div>
      </div>
      <input
        hidden
        type="file"
        accept="audio/*"
        ref={upload}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            const old = urls.current.get(file);
            if (old) URL.revokeObjectURL(old);
            urls.current.set(file, URL.createObjectURL(f));
            audio(Object.fromEntries(urls.current));
            notify("Local audio attached for this visit.");
          }
          e.target.value = "";
        }}
      />
      <audio hidden ref={player} src={src} />
      <Modal open={!!dialog} title={dialog} onClose={() => show("")}>
        {dialog === "Export" ? (
          <div className="tl-form">
            <Button variant="primary" onClick={() => run("Export edit decision list CSV")}>
              Edit decision list CSV
            </Button>
            <Button onClick={() => run("Export reel transcript TXT")}>Reel transcript TXT</Button>
            <Button onClick={() => run("Export SRT")}>Export SRT</Button>
            <Button
              onClick={() =>
                download("reel.json", JSON.stringify(reel, null, 2), "application/json")
              }
            >
              Download edit list JSON
            </Button>
            <Button onClick={() => download("transcript.txt", s.words.join("\n\n"))}>
              Export transcript
            </Button>
          </div>
        ) : dialog === "Edit highlight" && highlighted ? (
          <div className="tl-form">
            <small>
              {format(bounds(highlighted).start)} to {format(bounds(highlighted).end)},{" "}
              {format(bounds(highlighted).end - bounds(highlighted).start)} long
            </small>
            <p>{wordsAt(highlighted)}</p>
            <div className="tl-tags">
              {s.tags.map((k, i) => (
                <Button
                  key={numbered("pick", i)}
                  aria-pressed={i === highlighted.tag}
                  variant={i === highlighted.tag ? "primary" : "outline"}
                  onClick={() => patch(highlighted, { tag: i })}
                >
                  <Dot color={colours[i]} />
                  {k}
                </Button>
              ))}
            </div>
            <textarea
              aria-label="Note"
              placeholder="Note"
              value={highlighted.note || ""}
              onChange={(e) => patch(highlighted, { note: e.target.value })}
            />
            <div className="tl-pair">
              <Button
                onClick={() => {
                  set({
                    ...s,
                    cuts: s.cuts.filter((k) => k !== highlighted),
                    order: s.order.filter((id) => id !== highlighted.id),
                  });
                  show("");
                }}
              >
                Delete
              </Button>
              <Button
                onClick={() => {
                  choose(highlighted.file);
                  jump(bounds(highlighted).start, true);
                  stop(bounds(highlighted).end);
                  play(true);
                  show("");
                }}
              >
                Play
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  add(highlighted);
                  show("");
                }}
              >
                {s.order.includes(highlighted.id) ? "Show on reel" : "Add to reel"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="tl-form">
            {dialog === "Create highlight" ? (
              <>
                <p>{value}</p>
                <select
                  aria-label="Highlight tag"
                  className="ws-input"
                  value={selectedTag}
                  onChange={(e) => assign(+e.target.value)}
                >
                  {s.tags.map((k, i) => (
                    <option key={k} value={i}>
                      {k}
                    </option>
                  ))}
                </select>
              </>
            ) : dialog.includes("tag") ? (
              <>
                <label>
                  Tag name
                  <input
                    className="ws-input"
                    value={value}
                    onChange={(e) => write(e.target.value)}
                  />
                </label>
                Colour
                <div className="tl-tags">
                  {swatches.map((v, i) => (
                    <button
                      type="button"
                      className="tl-swatch"
                      key={v}
                      aria-label={colourNames[i]}
                      aria-pressed={colour === v}
                      style={{ background: v }}
                      onClick={() => pickColour(v)}
                    />
                  ))}
                </div>
                {dialog === "Edit tag" && (
                  <>
                    <small>Deleting this tag keeps its highlights and clips.</small>
                    <Button
                      onClick={() => {
                        set({
                          ...s,
                          tags: s.tags.filter((_, i) => i !== index),
                          colours: colours.filter((_, i) => i !== index),
                          cuts: s.cuts.map((cut) =>
                            Object.assign({}, cut, {
                              tag: cut.tag === index ? -1 : cut.tag > index ? cut.tag - 1 : cut.tag,
                            }),
                          ),
                        });
                        filter(-1);
                        assign(0);
                        show("");
                      }}
                    >
                      Delete
                    </Button>
                  </>
                )}
              </>
            ) : (
              <textarea aria-label={dialog} value={value} onChange={(e) => write(e.target.value)} />
            )}
            <Button variant="primary" disabled={!value.trim()} onClick={commit}>
              {dialog === "Create highlight"
                ? "Add to reel"
                : dialog === "New tag"
                  ? "Add tag"
                  : "Save"}
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}
