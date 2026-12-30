import { useRef, useEffect, useState } from "react";
import {
  X,
  Maximize2,
  Minimize2,
  ChevronUp,
  ChevronDown,
  Ellipsis,
  BookOpen,
  Building2,
  Compass,
  LifeBuoy,
  Megaphone,
  PenTool,
  Pencil,
  Plus,
  SmilePlus,
  TrendingUp,
  Users,
} from "lucide-react";
import { Tool, Button, Header, Menu, Modal, download, notify, useHistory } from "../ui";
import "./feed.css";

const icons = { Product: Compass, Company: Building2, Design: PenTool, Support: LifeBuoy };
interface Entry {
  id: string;
  draft?: boolean;
  tags?: string[];
  until?: string;
  events?: string[];
  title: string;
  team: keyof typeof icons;
  body: string;
  author: string;
  updated: string;
  note: string;
  comments: string[];
  verified: boolean;
  reactions: Record<string, number>;
  mine: string[];
  announced: boolean;
  following: boolean;
}
const samples: [string, keyof typeof icons, string, string, string, string][] = [
  [
    "Admin Kit 2.5 scope",
    "Product",
    "Oct 30, 2026",
    "Maya",
    "This release puts the workspace editors in one place. We are testing file import, keyboard navigation and the transition from a list to its detail view. The first milestone covers documents and spreadsheets.",
    "Shared the release checklist.",
  ],
  [
    "How we release the kit",
    "Product",
    "Aug 11, 2026",
    "Jonas",
    "Start with a short list of changes. Ask a second person to exercise the release candidate in a clean browser. Compare the build against our support matrix and add the links to the changelog. Once the package ships, verify the version on the download page.",
    "Please add the cache refresh to the publishing step. Last time the previous changelog stayed visible for an hour.",
  ],
  [
    "Pricing principles",
    "Company",
    "Oct 2, 2026",
    "Alex",
    "We offer one price per team and publish the renewal terms on the checkout page. Bring exceptions to the weekly review so we can keep the policy clear.",
    "Clarified the student discount.",
  ],
  [
    "Accessibility baseline",
    "Design",
    "Sep 15, 2026",
    "Priya",
    "Test keyboard navigation with the mouse out of reach. Check labels, focus visibility and the order of controls in every new dialog. Repeat the flow on a narrow screen.",
    "Added keyboard targets.",
  ],
  [
    "First week at Workspaces",
    "Company",
    "Sep 14, 2026",
    "Jonas",
    "Start by meeting your project partner. Pick an open issue from the release board and ask someone on the design team to join you on a walkthrough.",
    "Added the onboarding tracker.",
  ],
  [
    "Design review checklist",
    "Design",
    "Jul 22, 2026",
    "Sam",
    "Review the first impression, the empty state and the interaction that changes the record. Make sure you can reverse the change and return to the same item.",
    "Added review examples.",
  ],
  [
    "Refund policy",
    "Support",
    "Oct 29, 2026",
    "Priya",
    "For the sample store, check the order date and the plan first. Capture the reason for the return if the customer offers one. A team order needs a separate review when some items have already been delivered. Record the change and email a receipt.",
    "Expanded the section on team licences and partial refunds.",
  ],
  [
    "Changelog style guide",
    "Product",
    "Oct 25, 2026",
    "Sam",
    "Lead with a change the reader can try. Use active verbs and link to the exact screen. Include any action someone upgrading needs to take.",
    "Could we include the keyboard shortcut in the first example?",
  ],
  [
    "Local setup",
    "Product",
    "Oct 22, 2026",
    "Maya",
    "Install the dependencies, start the preview and open a workspace from the library. Changes are stored on this device.",
    "Added troubleshooting steps.",
  ],
  [
    "Brand voice",
    "Design",
    "Oct 20, 2026",
    "Alex",
    "Use a short heading and name the next action. Explain unfamiliar terms with an example from the project.",
    "Updated copy examples.",
  ],
  [
    "Browser support",
    "Support",
    "Oct 17, 2026",
    "Jonas",
    "Check the interaction in a fresh browser profile and on a touch screen. Capture a screenshot at the smallest supported width.",
    "The print preview is ready to check.",
  ],
];
function entry(
  title: string,
  team: Entry["team"],
  updated = "Today",
  author = "You",
  body = "",
  note = "",
  i = -1,
): Entry {
  return {
    id: crypto.randomUUID(),
    title,
    team,
    updated,
    author,
    body,
    note,
    verified: i === 1 || i === 5,
    comments: i === 1 || i === 7 ? [note] : [],
    reactions: i === 1 ? { "👍": 4, "👀": 2 } : { "✅": 2 },
    mine: i === 1 ? ["👍"] : [],
    announced: [1, 3, 8].includes(i),
    following: true,
  };
}
const docs = samples.map((s, i) => entry(...s, i));
const initial = {
  docs,
  recents: docs.slice(0, 6).map((d) => d.id),
  feed: [1, 6, 7, 8, 9, 10, 2].map((i) => docs[i].id),
};
function Badge({ doc }: { doc: Entry }) {
  const Icon = icons[doc.team];
  return <Icon size={16} />;
}
const owners = ["Maya", "Jonas", "Sam", "Priya", "Alex", "You"];
function deadline() {
  const date = new Date();
  date.setDate(date.getDate() + 90);
  return date.toISOString().slice(0, 10);
}
function quote(value: string) {
  return '"' + value.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"';
}
const tabs = { Following: Users, Popular: TrendingUp, Announcements: Megaphone };
export default function Feed() {
  const { state: s, set, save, undo, redo } = useHistory(initial);
  const [filter, change] = useState("Following");
  const [query, search] = useState("");
  const [expanded, toggle] = useState(false);
  const [current, open] = useState("");
  const [dialog, show] = useState("");
  const [comment, type] = useState("");
  const [compact, condense] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const [wide, stretch] = useState(false);
  const [newId, fresh] = useState("");
  const [tag, tags] = useState("");
  const active = s.docs.find((d) => d.id === current);
  const order = list([...new Set([...s.recents, ...s.docs.map((d) => d.id)])]);
  const index = active ? order.indexOf(active) : -1;
  useEffect(() => {
    if (newId && newId === current) heading.current?.select();
    tags("");
    type("");
  }, [current, newId]);
  function update(doc: Entry, changes: Partial<Entry>, action?: string) {
    const next = s.docs.slice();
    next[s.docs.indexOf(doc)] = {
      ...doc,
      ...changes,
      ...(action ? { events: [action, ...(doc.events || [])], updated: "Today" } : {}),
    };
    set({ ...s, docs: next });
  }
  function jump(doc: Entry) {
    open(doc.id);
    fresh("");
  }
  function close() {
    if (active && s.recents[0] !== active.id)
      set({
        ...s,
        recents: [active.id, ...s.recents.filter((id) => id !== active.id)].slice(0, 6),
      });
    open("");
    stretch(false);
    fresh("");
  }
  function list(ids: string[]) {
    return ids.flatMap((id) => s.docs.filter((d) => d.id === id));
  }
  const match = (d: Entry) =>
    [d.title, d.team, d.body].join(" ").toLowerCase().includes(query.toLowerCase());
  const recent = (query ? s.docs : list(s.recents)).filter(match);
  let feed = list(s.feed).filter((d) => d.following);
  if (filter === "Popular") feed = s.docs.toSorted((a, b) => score(b) - score(a));
  if (filter === "Announcements") feed = s.docs.filter((d) => d.announced);
  function react(doc: Entry, emoji: string) {
    const mine = doc.mine.includes(emoji);
    const reactions = { ...doc.reactions, [emoji]: (doc.reactions[emoji] || 0) + (mine ? -1 : 1) };
    update(doc, {
      reactions,
      mine: mine ? doc.mine.filter((t) => t !== emoji) : [...doc.mine, emoji],
    });
  }
  function create(copy?: Entry) {
    const d = entry(
      copy ? copy.title + " copy" : "Untitled",
      copy?.team || "Product",
      "Today",
      "Maya",
      copy?.body || "",
    );
    d.draft = true;
    d.events = [copy ? "Copied " + copy.title : "Created this doc"];
    d.tags = copy?.tags || [];
    set({ ...s, docs: [d, ...s.docs], recents: [d.id, ...s.recents].slice(0, 6) });
    search("");
    open(d.id);
    fresh(d.id);
  }
  function erase() {
    set({
      docs: s.docs.filter((d) => d !== active),
      feed: s.feed.filter((id) => id !== current),
      recents: s.recents.filter((id) => id !== current),
    });
    open("");
    show("");
    stretch(false);
  }
  function publish() {
    if (!active) return;
    const next = s.docs.slice();
    next[s.docs.indexOf(active)] = {
      ...active,
      draft: false,
      verified: true,
      until: deadline(),
      events: ["Published and verified", ...(active.events || [])],
      updated: "Today",
    };
    set({ ...s, docs: next, feed: [active.id, ...s.feed.filter((id) => id !== active.id)] });
  }
  function verify() {
    if (active) update(active, { verified: true, until: deadline() }, "Verified for 90 days");
  }
  function draft() {
    if (active) update(active, { draft: true, verified: false, until: "" }, "Moved back to draft");
  }
  function csv() {
    const rows = [
      ["Title", "Owner", "Space", "Status", "Verified until", "Tags"],
      ...s.docs.map((d) => [
        d.title,
        d.author,
        d.team,
        d.draft ? "Draft" : "Published",
        d.until || "",
        (d.tags || []).join(", "),
      ]),
    ];
    download("documents.csv", rows.map((row) => row.map(quote).join(",")).join("\r\n"), "text/csv");
  }
  async function load(f: File) {
    try {
      const value = JSON.parse(await f.text());
      const entries: Entry[] = Array.isArray(value) ? value : value.docs;
      if (
        !Array.isArray(entries) ||
        !entries.length ||
        entries.some(
          (d) =>
            !d ||
            !Object.hasOwn(icons, d.team) ||
            typeof d.title !== "string" ||
            typeof d.id !== "string" ||
            typeof d.body !== "string" ||
            typeof d.author !== "string" ||
            !Array.isArray(d.comments) ||
            !Array.isArray(d.mine) ||
            !d.reactions,
        )
      )
        throw Error();
      set({
        docs: entries,
        recents: Array.isArray(value.recents)
          ? value.recents
          : entries.slice(0, 6).map((e) => e.id),
        feed: Array.isArray(value.feed) ? value.feed : entries.map((d) => d.id),
      });
      open("");
      stretch(false);
      notify("Library opened");
    } catch {
      notify("Choose a document library JSON file");
    }
  }
  const actions = [
    { label: "Verify for 90 days", onClick: verify, disabled: !active || active.draft },
    { label: "Change owner", onClick: () => show("Change owner"), disabled: !active },
    { label: "Move to space", onClick: () => show("Move to space"), disabled: !active },
    { label: "Back to draft", onClick: draft, disabled: !active || active.draft },
  ];
  const edit = [
    { label: "Undo", disabled: !undo, onClick: () => undo?.() },
    { label: "Redo", disabled: !redo, onClick: () => redo?.() },
    { label: "Duplicate doc", disabled: !active, onClick: () => create(active) },
    { label: "Delete doc", disabled: !active, onClick: () => show("Delete doc") },
  ];
  const markdown = () => {
    if (active)
      download((active.title || "Untitled") + ".md", "# " + active.title + "\n\n" + active.body);
  };
  const menu = (
    <>
      <Menu
        trigger="File"
        items={[
          { label: "New doc", onClick: () => create() },
          { label: "Open library", onClick: () => file.current?.click() },
          {
            label: "Save library",
            onClick: () => {
              save();
              download("library.json", JSON.stringify(s, null, 2), "application/json");
            },
          },
          { label: "Export list as CSV", onClick: csv },
          { label: "Export doc as Markdown", disabled: !active, onClick: markdown },
        ]}
      />
      <Menu trigger="Edit" items={edit} />
      <Menu trigger="Doc" items={actions} />
      <Menu
        trigger="View"
        items={[
          {
            label: "Full width doc",
            disabled: !active,
            checked: wide,
            onClick: () => stretch(!wide),
          },
          {
            label: "Search documents",
            checked: expanded,
            onClick: () => {
              toggle(!expanded);
              search("");
            },
          },
          { label: "Compact feed", checked: compact, onClick: () => condense(!compact) },
        ]}
      />
    </>
  );
  function changeOwner(author: string) {
    if (active) update(active, { author }, "Owner changed to " + author);
    show("");
  }
  function changeTeam(team: Entry["team"]) {
    if (active) update(active, { team }, "Moved to " + team);
    show("");
  }
  function insert(value: string) {
    if (!active) return;
    const before = active.body.replace(/(\/|\[\[)$/, "");
    update(active, { body: before + value });
    body.current?.focus();
  }
  return (
    <>
      <Header
        icon={BookOpen}
        subtitle={menu}
        undo={undo}
        redo={redo}
        actions={
          <Button variant="primary" onClick={() => create()}>
            <Plus size={15} />
            New doc
          </Button>
        }
      />
      <input
        ref={file}
        type="file"
        accept=".json"
        hidden
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          if (chosen) void load(chosen);
          e.target.value = "";
        }}
      />
      <div className={"ws-split df-layout" + (active ? " df-reading" : "")}>
        <div className="ws-scroll">
          <div className="df-page">
            <div className="ws-toolbar df-small">{menu}</div>
            {expanded && (
              <input
                type="search"
                className="ws-input"
                placeholder="Search documents"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            )}
            <h2>Pick up where you left off</h2>
            <div className="df-recent">
              {recent.map((d) => (
                <button key={d.id} type="button" onClick={() => jump(d)}>
                  <Badge doc={d} />
                  <span>
                    {d.title}
                    <small>
                      {d.team} · {d.verified ? "You verified" : "Updated"} {d.updated}
                    </small>
                  </span>
                </button>
              ))}
            </div>
            <h2>Discover what's happening</h2>
            <div className="df-tabs">
              {Object.entries(tabs).map(([label, Icon]) => (
                <Button
                  key={label}
                  variant="ghost"
                  aria-pressed={filter === label}
                  onClick={() => change(label)}
                >
                  <Icon size={16} />
                  {label}
                </Button>
              ))}
            </div>
            {feed.filter(match).map((d, i) => (
              <article key={d.id}>
                <div className="df-by">
                  <i>{d.author[0]}</i>
                  <b>{d.author}</b> {d.comments.length ? "commented" : "edited"} · {i + 1}{" "}
                  {i ? "hours" : "hour"} ago
                </div>
                <div className="df-post">
                  <button type="button" onClick={() => jump(d)}>
                    <Badge doc={d} />
                    {d.title}
                  </button>
                  {!compact && (
                    <>
                      <p>{d.body}</p>
                      {d.comments.length > 0 ? (
                        <div className="df-note">
                          <i>{d.author[0]}</i>
                          <span>
                            <b>{d.author}</b>
                            {d.comments[0]}
                          </span>
                        </div>
                      ) : (
                        <div className="df-change">
                          <Pencil size={14} />
                          {d.note}
                        </div>
                      )}
                    </>
                  )}
                  <div className="df-react">
                    {Object.entries(d.reactions)
                      .filter(([, n]) => n > 0)
                      .map(([emoji, count]) => (
                        <Button
                          key={emoji}
                          aria-pressed={d.mine.includes(emoji)}
                          onClick={() => react(d, emoji)}
                        >
                          {emoji} {count}
                        </Button>
                      ))}
                    <Menu
                      label="Add a reaction"
                      trigger={<SmilePlus size={15} />}
                      items={["👍", "👀", "✅", "❤️", "🎉"].map((emoji) => ({
                        label: emoji,
                        checked: d.mine.includes(emoji),
                        onClick: () => react(d, emoji),
                      }))}
                    />
                    <span className="ws-spacer" />
                    {d.team}
                  </div>
                </div>
              </article>
            ))}
            {!feed.filter(match).length && <p>No updates match your filters.</p>}
          </div>
        </div>
        {active && (
          <aside
            className={"df-inspector ws-column" + (wide ? " df-wide" : "")}
            aria-label="Document details"
            onKeyDown={(e) => {
              if (e.key === "Escape" && !dialog) close();
            }}
          >
            <div className="ws-toolbar">
              <Tool icon={X} label="Close doc" onClick={close} />
              <Tool
                icon={wide ? Minimize2 : Maximize2}
                label="Full width doc"
                active={wide}
                onClick={() => stretch(!wide)}
              />
              <Tool
                icon={ChevronUp}
                label="Previous doc"
                disabled={index <= 0}
                onClick={() => jump(order[index - 1])}
              />
              <Tool
                icon={ChevronDown}
                label="Next doc"
                disabled={index >= order.length - 1}
                onClick={() => jump(order[index + 1])}
              />
              <span className="ws-spacer" />
              <span>Updated {active.updated}</span>
              <Menu
                label="Document actions"
                trigger={<Ellipsis size={16} />}
                items={[
                  ...actions,
                  ...edit.slice(2),
                  { label: "Export doc as Markdown", onClick: markdown },
                ]}
              />
            </div>
            <div className="ws-scroll df-detail" key={active.id}>
              <input
                className="df-heading"
                ref={heading}
                aria-label="Document title"
                placeholder="Untitled"
                value={active.title}
                onChange={(e) => update(active, { title: e.target.value, updated: "Today" })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") body.current?.focus();
                }}
              />
              <label>
                Owner
                <select
                  aria-label="Owner"
                  value={active.author}
                  onChange={(e) => changeOwner(e.target.value)}
                >
                  {owners.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Space
                <select
                  aria-label="Space"
                  value={active.team}
                  onChange={(e) => changeTeam(e.target.value as Entry["team"])}
                >
                  {Object.keys(icons).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Verified until
                <input
                  aria-label="Verified until"
                  type="date"
                  value={active.until || (active.verified ? "2026-11-09" : "")}
                  onChange={(e) =>
                    update(
                      active,
                      { until: e.target.value, verified: !!e.target.value },
                      "Changed verification date",
                    )
                  }
                />
              </label>
              <div className="df-tags">
                Tags
                <div>
                  {active.tags?.map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => update(active, { tags: active.tags?.filter((v) => t !== v) })}
                    >
                      {t} ×
                    </button>
                  ))}
                  <input
                    placeholder="Add a tag"
                    value={tag}
                    onChange={(e) => tags(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && tag.trim()) {
                        update(active, {
                          tags: [...new Set([...(active.tags || []), tag.trim()])],
                        });
                        tags("");
                      }
                    }}
                  />
                </div>
              </div>
              <div className="df-state">
                <span>{active.draft ? "Draft" : active.verified ? "Verified" : "Published"}</span>
                <span>
                  {active.draft
                    ? "Publish to schedule review."
                    : "Keep the review date up to date."}
                </span>
                <span className="ws-spacer" />
                <Button onClick={active.draft ? publish : verify}>
                  {active.draft ? "Publish" : "Verify"}
                </Button>
                <Menu
                  label="Publishing options"
                  trigger={<ChevronDown size={14} />}
                  items={[
                    {
                      label: active.draft ? "Publish" : "Back to draft",
                      onClick: active.draft ? publish : draft,
                    },
                    {
                      label: "Announcements",
                      checked: active.announced,
                      onClick: () => update(active, { announced: !active.announced }),
                    },
                    {
                      label: "Following",
                      checked: active.following,
                      onClick: () => update(active, { following: !active.following }),
                    },
                  ]}
                />
              </div>
              <textarea
                ref={body}
                aria-label="Document body"
                rows={Math.max(
                  2,
                  active.body.split("\n").length + Math.ceil(active.body.length / 55),
                )}
                value={active.body}
                placeholder="Type / for blocks, [[ to link a doc"
                onChange={(e) => update(active, { body: e.target.value, updated: "Today" })}
              />
              {active.body.endsWith("/") && (
                <div>
                  {[
                    "# Heading",
                    "## Subheading",
                    "- List item",
                    "- [ ] Task",
                    "> Quote",
                    "---",
                  ].map((v) => (
                    <Button key={v} onClick={() => insert(v + " ")}>
                      {v}
                    </Button>
                  ))}
                </div>
              )}
              {active.body.endsWith("[[") && (
                <div>
                  {s.docs
                    .filter((d) => d !== active)
                    .map((d) => (
                      <Button key={d.id} onClick={() => insert("[[" + d.title + "]]")}>
                        {d.title}
                      </Button>
                    ))}
                </div>
              )}
              {s.docs
                .filter((d) => d !== active && active.body.includes("[[" + d.title + "]]"))
                .map((d) => (
                  <Button key={d.id} onClick={() => jump(d)}>
                    {d.title}
                  </Button>
                ))}
              <div className="df-history">
                History
                {(active.events || ["Created this doc"]).map((event, i) => (
                  <p key={postKey(event, i)}>
                    <span>{active.updated}</span>
                    {active.author} · {event}
                  </p>
                ))}
              </div>
              {!active.draft && (
                <div className="df-editor">
                  {active.comments.map((c, i) => (
                    <p key={postKey(c, i)}>{c}</p>
                  ))}
                  <input
                    className="ws-input"
                    placeholder="Add a comment"
                    value={comment}
                    onChange={(e) => type(e.target.value)}
                  />
                  <Button
                    disabled={!comment.trim()}
                    onClick={() => {
                      update(
                        active,
                        { comments: [comment, ...active.comments] },
                        "Added a comment",
                      );
                      type("");
                    }}
                  >
                    Comment
                  </Button>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
      <Modal open={!!dialog} title={dialog} onClose={() => show("")}>
        <div className="df-editor">
          {dialog === "Change owner" &&
            owners.map((user) => (
              <Button key={user} onClick={() => changeOwner(user)}>
                {user}
              </Button>
            ))}
          {dialog === "Move to space" &&
            (Object.keys(icons) as Entry["team"][]).map((space) => (
              <Button key={space} onClick={() => changeTeam(space)}>
                {space}
              </Button>
            ))}
          {dialog === "Delete doc" && (
            <>
              <p>Delete {active?.title}?</p>
              <Button variant="danger" onClick={erase}>
                Delete doc
              </Button>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
function score(d: Entry) {
  return Object.values(d.reactions).reduce((n, k) => n + k, 0) + d.comments.length;
}
function postKey(text: string, n: number) {
  return text + n;
}
