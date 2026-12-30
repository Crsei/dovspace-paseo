import { useRef, useState } from "react";
import {
  Check,
  Clapperboard,
  CornerDownLeft,
  CornerDownRight,
  PanelRight,
  Pencil,
  Send,
  Trash2,
  Undo2,
} from "lucide-react";
import { Button, Tool, Modal, download, notify, useHistory } from "../ui";
import {
  FlatScreen,
  Rate,
  Ruler,
  Tabs,
  TimelineHeader,
  Transport,
  clamp,
  percent,
  photo,
  png,
  position,
  stamp,
  csv,
  timecode,
  seconds,
  uid,
  useClock,
} from "./timeline-base";
import { longSources } from "./timeline-model";
const versions = ["V1 Assembly", "V2 Rough cut", "V3 Final cut"];
const breaks = [0, 5.5, 10, 14, 18.5, 21.25, 24];
const cutaways = [
  { name: "Pencil close-up", start: 11.75, end: 13.75, src: "desk" },
  { name: "Hands on keyboard", start: 16.5, end: 18.25, src: "office" },
];
const finalChanges = [
  [0.5, "From idea to interface", "New title"],
  [5.5, "Wireframe on a whiteboard", "0.5 s longer"],
  [6.5, "Start with a sketch.", "New title"],
  [10, "Logo sketches", "Moved earlier"],
  [11.75, "Pencil close-up", "New b-roll"],
  [14, "Typing code", "0.5 s shorter"],
  [14.25, "Build it with real blocks.", "New title"],
  [16.5, "Hands on keyboard", "New b-roll"],
  [18.5, "Reviewing code", "0.3 s longer"],
  [21.25, "City at dawn, ending", "0.3 s shorter"],
  [21.5, "Start building", "New title"],
] as const;
const roughChanges = [
  [5.5, "Wireframe on a whiteboard", "Moved earlier"],
  [10, "Typing code", "Moved earlier"],
  [14.5, "Logo sketches", "Moved later"],
  [21, "City at dawn, ending", "Shorter ending"],
] as const;

const text = [
  "From idea to interface",
  "Start with a sketch.",
  "Build it with real blocks.",
  "Start building",
];
const texts = [0.5, 6.5, 14.25, 21.5];
const verdicts = ["Change", "Keep", "Cut"];
const hues = ["#e29609", "#04ae58", "#ed3636"];
const notes = [
  "The opening card lingers. Can it fade out a little sooner?",
  "The board shot works well. Keep this pacing.",
  "Stay on the design sketches here and drop the extra insert.",
  "I like seeing the hands before the screen changes.",
  "Try a bolder final title with more space around the first word.",
];
const initial = {
  notes: notes.map((body, i) => ({
    id: uid(),
    body,
    time: [2.5, 6 + 14 / 24, 11.75, 16.5, 22][i],
    version: versions[2],
    end: null as number | null,
    name: i % 2 ? "Maya Chen" : "Priya Nair",
    role: i % 2 ? "Producer" : "Client",
    verdict: [0, 1, 2, 1, 0][i],
    resolved: i === 1,
    replies: i === 0 ? ["Daniel · I can shorten the opening and keep the fade."] : ([] as string[]),
    points:
      i === 4 ? "360,260 380,236 620,236 640,260 640,305 620,320 375,320 360,300 360,260" : "",
  })),
  approved: [] as string[],
  requested: versions.slice(0, 2),
  decisions: { "3-1": "Approved", "3-3": "Approved", "3-4": "Sent back" } as Record<string, string>,
};
initial.notes.push({
  ...initial.notes[1],
  id: uid(),
  version: versions[0],
  time: 13,
  body: "Keep the pencil shot short and use it as a cutaway.",
  verdict: 2,
});
const replyKey = (s: string, n: number) => s + n;
export function Review() {
  const { state: s, set, undo, redo, save } = useHistory(initial);
  const [version, switchVersion] = useState(versions[2]);
  const [other, compareTo] = useState(2);
  const [wipe, moveWipe] = useState(50);
  const [inPoint, markIn] = useState<number | null>(null);
  const [outPoint, markOut] = useState<number | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const duration = version === versions[0] ? 28 : 24;
  const versionNotes = s.notes.filter((n) => (n.version ?? versions[2]) === version);
  function v(next: string) {
    switchVersion(next);
    compareTo(next === versions[2] ? 2 : 3);
    markIn(null);
    markOut(null);
    draw(false);
    edit("");
    write("");
    respond("");
    filterBy("All");
    select(s.notes.find((n) => (n.version ?? versions[2]) === next)?.id || "");
  }
  const [mode, m] = useState("One version");
  const [tab, show] = useState("Comments");
  const [filter, filterBy] = useState("All");
  const [selected, select] = useState<string>(s.notes[0]?.id);
  const [note, write] = useState("");
  const [reply, respond] = useState("");
  const [mark, edit] = useState("");
  const [panel, open] = useState(innerWidth > 850);
  const [verdict, pick] = useState(0);
  const [drawing, draw] = useState(false);
  const region = [
    Math.min(inPoint ?? outPoint ?? 0, outPoint ?? inPoint ?? 0),
    Math.max(inPoint ?? outPoint ?? 0, outPoint ?? inPoint ?? 0),
  ];
  const [approve, confirm] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const clock = useClock(duration, 2.5);
  const { t, seek } = clock;
  const i = versions.indexOf(version) + 1;
  const visible = versionNotes.filter(
    (n) => filter === "All" || (filter === "Resolved") === n.resolved,
  );
  const active = versionNotes.find((n) => n.id === selected);
  const index = clamp(
    breaks.findLastIndex((n) => n <= t),
    0,
    5,
  );
  const comparison = other;
  const list = i === 3 ? finalChanges : i === 2 ? roughChanges : [];
  const decisionKey = (id: number) => i + "-" + id;
  const decisions = s.decisions ?? {};
  const count = (value: string) =>
    list.filter((_, n) => decisions[decisionKey(n)] === value).length;
  const requested = s.requested ?? [];
  function decide(value: string, at?: number) {
    const result = { ...decisions };
    list.forEach((_, n) => {
      if (at === undefined || n === at) result[decisionKey(n)] = value;
    });
    set({ ...s, decisions: result });
  }
  const approved = s.approved.includes(version);
  const notesList = useRef<HTMLDivElement>(null);
  type Note = (typeof s.notes)[number];
  function patch(n: Note, changes: Partial<Note>) {
    const next = s.notes.slice();
    next[next.indexOf(n)] = { ...n, ...changes };
    set({ ...s, notes: next });
  }
  function focus(n: Note) {
    seek(n.time);
    select(n.id);
    respond("");
    edit("");
    open(true);
    show("Comments");
  }
  function post() {
    const n = {
      id: uid(),
      time: inPoint !== null || outPoint !== null ? region[0] : t,
      version,
      end: inPoint !== null || outPoint !== null ? region[1] : null,
      body: note,
      name: "You",
      role: "Reviewer",
      resolved: false,
      verdict,
      replies: [],
      points: mark,
    };
    set({ ...s, notes: [...s.notes, n].toSorted((a, b) => a.time - b.time) });
    focus(n);
    markIn(null);
    markOut(null);
    write("");
    filterBy("All");
    draw(false);
    setTimeout(
      () => notesList.current?.querySelector(".tl-active")?.scrollIntoView({ block: "nearest" }),
      30,
    );
  }
  function render(cut: number) {
    const title = texts.findLastIndex((n) => n <= t);
    const showTitle =
      title >= 0 && t < texts[title] + ([3.5, 2.8, 2.5, 2.2][title] + (3 - cut) * 0.5);
    const extra = cutaways.find((k) => t >= k.start && t < k.end);
    const src =
      cut === 3
        ? (extra?.src ?? longSources[index])
        : cut === 2
          ? longSources[index === 2 ? 3 : index === 3 ? 2 : index]
          : t >= 11 && t < 16
            ? "desk"
            : longSources[index];
    return (
      <FlatScreen
        screen={cut === i ? canvas : undefined}
        time={t}
        src={photo(src)}
        version={cut}
        caption={showTitle && cut === 3 ? text[title] : ""}
      />
    );
  }
  const menus = {
    File: [
      "Open review…",
      "Save review",
      "Export notes (TXT)",
      "Export notes (CSV)",
      "Export markers (EDL)",
      "Export comments",
      "Export frame",
    ],
    Edit: [
      "Undo",
      "Redo",
      "Approve every change",
      "Send every change back",
      "Request changes",
      "Reopen this version",
      "Clear drawing",
    ],
    View: ["One version", "Side by side", "Wipe", "Comments", "Changes", "Versions"],
  };
  function run(label: string) {
    switch (label) {
      case "Undo":
        undo?.();
        return;
      case "Redo":
        redo?.();
        return;
      case "Open review…":
        file.current?.click();
        return;
      case "Approve every change":
        decide("Approved");
        return;
      case "Send every change back":
        decide("Sent back");
        return;
      case "Reopen this version":
      case "Request changes":
        set({
          ...s,
          approved: s.approved.filter((x) => x !== version),
          requested: [
            ...requested.filter((x) => x !== version),
            ...(label === "Request changes" ? [version] : []),
          ],
        });
        return;
      case "Export notes (TXT)":
        download(
          "notes.txt",
          version +
            "\n\n" +
            versionNotes
              .map((n) =>
                [
                  timecode(n.time) + " · " + n.name + " · " + verdicts[n.verdict],
                  n.body,
                  ...n.replies,
                ].join("\n"),
              )
              .join("\n\n"),
        );
        return;
      case "Export notes (CSV)":
        download(
          "notes.csv",
          csv([
            ["Version", "In", "Out", "Name", "Role", "Verdict", "Resolved", "Comment", "Replies"],
            ...versionNotes.map((n) => [
              version,
              timecode(n.time),
              timecode(n.end ?? n.time),
              n.name,
              n.role,
              verdicts[n.verdict],
              n.resolved ? "Yes" : "No",
              n.body,
              n.replies.join(" | "),
            ]),
          ]),
          "text/csv;charset=utf-8",
        );
        return;
      case "Export markers (EDL)":
        download(
          "markers.edl",
          "TITLE: " +
            version +
            "\nFCM: NON-DROP FRAME\n\n" +
            versionNotes
              .map((n, j) => {
                const start = timecode(n.time),
                  end = timecode(Math.max(n.end || 0, n.time + 1 / 24));
                return (
                  String(j + 1).padStart(3, "0") +
                  "  AX       V     C        " +
                  start +
                  " " +
                  end +
                  " " +
                  start +
                  " " +
                  end +
                  "\n* COMMENT: " +
                  n.name +
                  " | " +
                  n.body.replace(/[\r\n]+/g, " ")
                );
              })
              .join("\n\n"),
        );
        return;
      case "Save review":
        save();
        download("review.json", JSON.stringify(s, null, 2), "application/json");
        return;
      case "Export comments":
        download("comments.json", JSON.stringify(s, null, 2), "application/json");
        return;
      case "Export frame":
        png(canvas.current, "review");
        return;
      case "Clear drawing":
        edit("");
        return;
      case "One version":
      case "Wipe":
      case "Side by side":
        m(label);
        return;
      default:
        show(label);
        open(true);
    }
  }
  const points =
    mark ||
    (active && t >= active.time - 0.15 && t <= (active.end ?? active.time) + 0.15
      ? active.points
      : "");
  return (
    <>
      <TimelineHeader
        icon={Clapperboard}
        menus={menus}
        run={run}
        undo={undo}
        redo={redo}
        actions={
          <>
            <Tool icon={PanelRight} label="Comments panel" onClick={() => open(!panel)} />
            <Button variant="primary" onClick={() => confirm(true)}>
              <Check size={16} />
              {approved ? "Approved" : "Approve"}
            </Button>
          </>
        }
      />
      <div className="tl tl-review ws-split">
        <div className="tl-main ws-column">
          <div className="ws-toolbar">
            <Tabs options={versions} active={version} onSelect={v} />
            <span className="ws-spacer" />
            {mode !== "One version" && (
              <select
                className="ws-input"
                aria-label="Compare with"
                value={other}
                onChange={(e) => compareTo(+e.target.value)}
              >
                {versions.map((k, j) =>
                  j + 1 === i ? null : (
                    <option key={k} value={j + 1}>
                      V{j + 1}
                    </option>
                  ),
                )}
              </select>
            )}
            <select
              aria-label="Compare"
              className="ws-input"
              value={mode}
              onChange={(e) => m(e.target.value)}
            >
              {["One version", "Side by side", "Wipe"].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
          <div className="tl-film">
            <div className={"tl-compare " + (mode === "Side by side" ? "dual" : "")}>
              {mode !== "One version" && (
                <div
                  className={mode === "Wipe" ? "wipe" : ""}
                  style={
                    mode === "Wipe" ? { clipPath: "inset(0 " + (100 - wipe) + "% 0 0)" } : undefined
                  }
                >
                  {render(comparison)}
                  <span>V{comparison}</span>
                </div>
              )}
              <div>
                {render(i)}
                {mode !== "One version" && <span>V{i}</span>}
              </div>
              {mode === "Wipe" && (
                <>
                  <i className="tl-wipe-line" style={{ left: wipe + "%" }} />
                  {!drawing && (
                    <input
                      aria-label="Wipe position"
                      className="tl-wipe-control"
                      type="range"
                      value={wipe}
                      onChange={(e) => moveWipe(+e.target.value)}
                    />
                  )}
                </>
              )}
              <svg
                viewBox="0 0 1000 562"
                preserveAspectRatio="none"
                style={{ pointerEvents: drawing ? "auto" : "none" }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  edit("");
                  clock.play(false);
                }}
                onPointerMove={(e) => {
                  if (!e.buttons) return;
                  const box = e.currentTarget.getBoundingClientRect();
                  const x = Math.round(1000 * position(e));
                  const y = Math.round(562 * clamp((e.clientY - box.top) / box.height));
                  edit((old) => old + " " + x + "," + y);
                }}
              >
                <polyline points={points} stroke="#f1c642" strokeWidth="5" fill="none" />
              </svg>
            </div>
          </div>
          <div className="ws-toolbar tl-player">
            <Transport clock={clock} />
            <span className="tl-time">
              {stamp(t)} / {stamp(duration)}
            </span>
            <span className="ws-spacer" />
            <Tool
              icon={CornerDownRight}
              label="Mark in"
              active={inPoint !== null}
              onClick={() => markIn(t)}
            />
            <Tool
              icon={CornerDownLeft}
              label="Mark out"
              active={outPoint !== null}
              onClick={() => markOut(t)}
            />
            <Tool
              label="Draw on the frame"
              icon={Pencil}
              active={drawing}
              onClick={() => draw(!drawing)}
            />
            {(inPoint !== null || outPoint !== null) && (
              <Button
                variant="ghost"
                onClick={() => {
                  markIn(null);
                  markOut(null);
                }}
              >
                Clear range
              </Button>
            )}
            <Rate clock={clock} />
          </div>
          <div className="tl-strip" onClick={(e) => seek(position(e) * duration)}>
            <Ruler duration={duration} step={4} />
            <div className="tl-pins">
              {versionNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  title={n.body}
                  aria-label={"Comment by " + n.name + ": " + n.body}
                  aria-pressed={n === active}
                  onClick={(e) => {
                    e.stopPropagation();
                    filterBy("All");
                    focus(n);
                  }}
                  style={{ left: percent(n.time / duration), opacity: n.resolved ? 0.48 : 1 }}
                >
                  {n.name
                    .split(" ")
                    .map((w) => w[0])
                    .join("")}
                </button>
              ))}
            </div>
            <div className="tl-thumbs">
              {longSources.map((src, j) => (
                <span
                  style={{
                    width: percent(((j === 5 ? duration : breaks[j + 1]) - breaks[j]) / duration),
                    backgroundImage: "url(" + photo(src) + ")",
                  }}
                  key={breaks[j]}
                />
              ))}
            </div>
            {i === 3 &&
              cutaways.map((k) => (
                <span
                  key={k.name}
                  className="tl-cue tl-cutaway"
                  style={{
                    left: percent(k.start / duration),
                    width: percent((k.end - k.start) / duration),
                  }}
                >
                  {k.name}
                </span>
              ))}
            {i === 3 &&
              text.map((title, j) => (
                <span
                  className="tl-cue"
                  key={title}
                  style={{
                    left: percent(texts[j] / duration),
                    width: percent([4.5, 3, 2.5, 2.25][j] / duration),
                  }}
                >
                  {title}
                </span>
              ))}
            <div
              className="tl-region"
              style={{
                left: percent(region[0] / duration),
                width: percent((region[1] - region[0]) / duration),
              }}
            />
            <div className="tl-playhead" style={{ left: percent(t / duration) }} />
          </div>
        </div>
        {panel && (
          <aside className="tl-replies ws-column">
            <div className="ws-toolbar">
              <Tabs active={tab} options={["Comments", "Changes", "Versions"]} onSelect={show} />
              <Tool icon={PanelRight} label="Close comments" onClick={() => open(false)} />
            </div>
            {tab === "Versions" ? (
              <div className="tl-form">
                {versions.toReversed().map((k) => (
                  <article key={k}>
                    <button type="button" onClick={() => v(k)}>
                      <b>{k}</b>
                      <p>
                        Daniel Okafor · {[28, 29, 31][versions.indexOf(k)]} Oct ·{" "}
                        {k === versions[0] ? "0:28" : "0:24"}
                      </p>
                      {s.approved.includes(k)
                        ? "Approved"
                        : requested.includes(k)
                          ? "Changes requested"
                          : "In review"}{" "}
                      ·{" "}
                      {
                        s.notes.filter((n) => (n.version ?? versions[2]) === k && !n.resolved)
                          .length
                      }{" "}
                      open
                    </button>
                    {k !== version && (
                      <Button
                        onClick={() => {
                          compareTo(versions.indexOf(k) + 1);
                          m("Side by side");
                        }}
                      >
                        Compare
                      </Button>
                    )}
                  </article>
                ))}
              </div>
            ) : tab === "Changes" ? (
              <div className="ws-scroll">
                {i === 1 ? (
                  <div className="tl-form">This is the first version.</div>
                ) : (
                  <>
                    <div className="tl-form">
                      {list.length} since V{i - 1} · {count("Approved")} approved ·{" "}
                      {count("Sent back")} sent back
                    </div>
                    {list.map(([time, name, info], j) => (
                      <article key={name}>
                        <button type="button" onClick={() => seek(time)}>
                          <b>{name}</b>　{seconds(time)}
                          <span>{info}</span>
                        </button>
                        <div className="tl-pair">
                          {["Approved", "Sent back"].map((status, n) => (
                            <Button
                              key={status}
                              aria-pressed={decisions[decisionKey(j)] === status}
                              variant={decisions[decisionKey(j)] === status ? "primary" : "outline"}
                              onClick={() =>
                                decide(decisions[decisionKey(j)] === status ? "" : status, j)
                              }
                            >
                              {n ? "Send back" : "Approve change"}
                            </Button>
                          ))}
                        </div>
                      </article>
                    ))}
                    <div className="tl-form">
                      <Button onClick={() => decide("Approved")}>Approve all</Button>
                      <Button onClick={() => decide("Sent back")}>Send all back</Button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="ws-toolbar">
                  <span className="tl-muted">
                    {versionNotes.filter((n) => !n.resolved).length} open
                  </span>
                  <span className="ws-spacer" />
                  <Tabs active={filter} onSelect={filterBy} options={["All", "Open", "Resolved"]} />
                </div>
                <div className="ws-scroll" ref={notesList}>
                  {visible.map((n) => (
                    <article
                      className={n === active ? "tl-active" : ""}
                      key={n.id}
                      data-resolved={n.resolved}
                    >
                      <button type="button" onClick={() => focus(n)}>
                        <span className="tl-pair">
                          <b>{n.name}</b> {n.role}
                          <span className="ws-spacer" />
                          <time>
                            {stamp(n.time)}
                            {n.end != null && " to " + stamp(n.end)}
                          </time>
                        </span>
                        {n.body}
                      </button>
                      <div className="tl-pair">
                        <small style={{ borderColor: hues[n.verdict] }}>
                          {verdicts[n.verdict]}
                        </small>
                        {n.points && <Pencil size={12} />}
                        <span className="ws-spacer" />
                        <Tool
                          icon={n.resolved ? Undo2 : Check}
                          label={n.resolved ? "Reopen" : "Resolve"}
                          onClick={() => patch(n, { resolved: !n.resolved })}
                        />
                        <Tool
                          icon={Trash2}
                          label="Delete comment"
                          onClick={() => set({ ...s, notes: s.notes.filter((k) => k !== n) })}
                        />
                      </div>
                      {n === active && (
                        <>
                          {n.replies.map((r, j) => (
                            <p key={replyKey(r, j)}>↳ {r}</p>
                          ))}
                          <form
                            className="tl-pair"
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (reply.trim()) {
                                patch(n, { replies: [...n.replies, "You · " + reply] });
                                respond("");
                              }
                            }}
                          >
                            <input
                              className="ws-input"
                              placeholder="Reply"
                              value={reply}
                              onChange={(e) => respond(e.target.value)}
                            />
                            {reply && <Tool type="submit" icon={Send} label="Send reply" />}
                          </form>
                        </>
                      )}
                    </article>
                  ))}
                </div>
                <div className="tl-form">
                  <textarea
                    placeholder="Leave a note on this moment"
                    value={note}
                    onChange={(e) => write(e.target.value)}
                  />
                  <div className="tl-pair">
                    <time>
                      {inPoint !== null || outPoint !== null
                        ? stamp(region[0]) + " to " + stamp(region[1])
                        : stamp(t)}
                    </time>
                    <span className="ws-spacer" />
                    <select
                      className="ws-input"
                      aria-label="Verdict"
                      value={verdict}
                      onChange={(e) => pick(+e.target.value)}
                    >
                      {verdicts.map((label, j) => (
                        <option key={label} value={j}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <Button onClick={post} disabled={!note.trim()}>
                      Comment
                    </Button>
                  </div>
                </div>
              </>
            )}
          </aside>
        )}
      </div>
      <input
        type="file"
        hidden
        accept=".json"
        ref={file}
        onChange={async (e) => {
          const chosen = e.target.files?.[0];
          e.target.value = "";
          if (!chosen) return;
          try {
            const parsed = JSON.parse(await chosen.text()) as typeof initial;
            if (
              !Array.isArray(parsed.notes) ||
              !Array.isArray(parsed.approved) ||
              !parsed.notes.every(
                (n) =>
                  Number.isFinite(n.time) &&
                  typeof n.name === "string" &&
                  typeof n.id === "string" &&
                  typeof n.role === "string" &&
                  typeof n.body === "string" &&
                  typeof n.points === "string" &&
                  Array.isArray(n.replies) &&
                  n.replies.every((r) => typeof r === "string") &&
                  verdicts[n.verdict],
              ) ||
              (parsed.requested && !Array.isArray(parsed.requested))
            )
              throw Error();
            set(parsed);
            select(parsed.notes.find((n) => (n.version ?? versions[2]) === version)?.id ?? "");
            notify("Review loaded");
          } catch {
            notify("Choose a saved review JSON.");
          }
        }}
      />
      <Modal
        open={approve}
        title={(approved ? "Reopen " : "Approve ") + version}
        onClose={() => confirm(false)}
        footer={
          <Button
            variant="primary"
            onClick={() => {
              set({
                ...s,
                requested: requested.filter((k) => k !== version),
                approved: approved
                  ? s.approved.filter((k) => k !== version)
                  : [...s.approved, version],
              });
              confirm(false);
              notify("Local review updated");
            }}
          >
            {approved ? "Reopen" : "Approve version"}
          </Button>
        }
      >
        {count("Sent back") > 0 && (
          <p>
            {count("Sent back")} marked to send back. Approving keeps these changes in the film.
          </p>
        )}
        Update this version on this device. {versionNotes.filter((n) => !n.resolved).length} open
        comments remain on the review.
      </Modal>
    </>
  );
}
