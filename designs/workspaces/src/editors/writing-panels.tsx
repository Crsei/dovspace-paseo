import { useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  FilePenLine,
  FileText,
  Plus,
  Trash2,
  ChevronLeft,
  X,
} from "lucide-react";
import { Button, Tool, Modal, notify } from "../ui";
import { tasks } from "./writing-data";
import type { WritingModel } from "./writing-model";
interface Props {
  m: WritingModel;
}
function Tabs({ m, values }: Props & { values: string[] }) {
  return (
    <div className="wr-tab-row">
      <div>
        {values.map((t) => (
          <button
            type="button"
            key={t}
            className={m.panel === t ? "is-active" : ""}
            onClick={() => m.show(t)}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}
export function Documents({ m }: Props) {
  const [closed, fold] = useState<string[]>([]);
  const { wiki, docs, create, set, state, index } = m;
  const folders = Array.from(new Set(docs.map((d) => d.folder)));
  return (
    <aside className="wr-left ws-column" aria-label={m.wiki ? "Pages panel" : "Documents"}>
      <div className="wr-title">
        {wiki ? "Shadcnblocks wiki" : "Documents"}
        <span className="ws-spacer" />
        {!wiki && <Tool icon={Plus} label="New document" onClick={() => create()} />}
        <Tool className="wr-mobile" icon={X} label="Close panel" onClick={() => m.show("")} />
      </div>
      <div className="ws-scroll wr-list">
        {folders.map((folder) => {
          const hidden = closed.includes(folder);
          return (
            <section key={folder}>
              {wiki && (
                <div className="wr-folder">
                  <button
                    type="button"
                    onClick={() =>
                      fold(hidden ? closed.filter((f) => f !== folder) : [...closed, folder])
                    }
                    aria-expanded={!hidden}
                  >
                    {hidden ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                    {folder}
                  </button>
                  <Tool
                    icon={Plus}
                    label={"New page in " + folder}
                    onClick={() => {
                      fold(closed.filter((f) => f !== folder));
                      create(folder);
                    }}
                  />
                </div>
              )}
              {!hidden &&
                docs.map((d, i) =>
                  d.folder === folder ? (
                    <button
                      type="button"
                      key={d.id}
                      className={"wr-row " + (i === index ? "is-active" : "")}
                      onClick={() => {
                        set({ ...state, index: i });
                        if (innerWidth < 900) m.show("");
                      }}
                    >
                      {wiki && <FileText size={16} />}
                      <span>
                        {d.title}
                        {!wiki && (
                          <small>
                            {d.status} · Edited {d.time}
                          </small>
                        )}
                      </span>
                    </button>
                  ) : null,
                )}
            </section>
          );
        })}
      </div>
    </aside>
  );
}
export function Outline({ m }: Props) {
  return (
    <aside aria-label="Outline panel" className={"wr-outline " + (m.wiki ? "wr-right" : "")}>
      <div className="wr-title">
        On this page
        <span className="ws-spacer" />
        {m.wiki && (
          <Tool
            className="wr-mobile"
            icon={X}
            label="Close outline"
            onClick={() => m.setOutline(false)}
          />
        )}
      </div>
      <div className="wr-list">
        {m.stats.headings.map((h, i) => (
          <button
            type="button"
            key={
              h.name + m.stats.headings.slice(0, i).filter((item) => item.name === h.name).length
            }
            className={"wr-row " + (m.current === i ? "is-active" : "")}
            style={{ paddingLeft: h.sub ? 20 : 8 }}
            onClick={() => {
              m.jump(i);
              if (innerWidth < 900 && m.wiki) m.setOutline(false);
            }}
          >
            {h.name}
          </button>
        ))}
      </div>
    </aside>
  );
}
const people = [
  ["Y", "You", "var(--primary)"],
  ["MC", "Maya Chen", "#287cff"],
  ["JB", "Jonas Berg", "#00904a"],
  ["SR", "Sam Rivera", "#eba700"],
];
export function Team({ m }: Props) {
  const { panel, online, versions, root, go } = m;
  const [preview, view] = useState(-1);
  const selected = versions[preview];
  return (
    <aside className="wr-team wr-right ws-column">
      <Tabs m={m} values={["People", "Versions"]} />
      <div className="ws-scroll wr-team-body">
        {panel === "People" ? (
          <>
            <h4>In this document</h4>
            {people.slice(0, online ? 4 : 1).map(([initials, name, color], i) => (
              <button
                type="button"
                className="wr-person"
                key={name}
                aria-label={i ? "Go to " + name : undefined}
                disabled={!i}
                onClick={() => {
                  const target = root.current?.querySelectorAll<HTMLElement>("h1,h2")[i];
                  if (!target) return;
                  go(target);
                  target.animate(
                    [{ backgroundColor: color + "33" }, { backgroundColor: "transparent" }],
                    { duration: 1300 },
                  );
                }}
              >
                <i style={{ background: color, color: i === 0 ? "var(--on-primary)" : "white" }}>
                  {initials}
                </i>
                <span>
                  {name}
                  <small>{i ? "Viewing" : "Editing"}</small>
                </span>
              </button>
            ))}
            <h4>Activity</h4>
            {versions
              .filter((v) => !["initial", "outline"].includes(v.id))
              .map((v) => (
                <p key={v.id}>
                  You saved {v.name}
                  <small>{v.time}</small>
                </p>
              ))}
            <p>
              Maya Chen added Open questions<small>31 Oct, 16:40</small>
            </p>
            <p>
              Maya Chen saved Review draft<small>30 Oct, 23:20</small>
            </p>
          </>
        ) : (
          <>
            <h4>Version history</h4>
            {versions.map((v, i) => (
              <div key={v.id} className="wr-version-row">
                <button type="button" className="wr-row" onClick={() => view(i)}>
                  <span>
                    {v.name}
                    <small>{v.time}</small>
                    <small>
                      {v.id === "initial" ? "Maya Chen" : v.id === "outline" ? "Jonas Berg" : "You"}{" "}
                      ·{" "}
                      {
                        v.html
                          .replace(/<[^>]*>/g, " ")
                          .trim()
                          .split(/\s+/).length
                      }{" "}
                      words
                    </small>
                  </span>
                </button>
                <Button onClick={() => m.restore(i)}>Restore</Button>
              </div>
            ))}
          </>
        )}
      </div>
      <Modal
        title={selected?.name || "Version"}
        open={!!selected}
        onClose={() => view(-1)}
        footer={
          <Button
            variant="primary"
            onClick={() => {
              m.restore(preview);
              view(-1);
            }}
          >
            Restore version
          </Button>
        }
      >
        {selected && (
          <div
            className="wr-preview"
            ref={(el) => {
              if (el) el.innerHTML = selected.html;
            }}
          />
        )}
      </Modal>
    </aside>
  );
}
export function Navigation({ m }: { m: WritingModel }) {
  const [tab, update] = useState(m.ai ? "Headings" : "Results");
  const [editing, edit] = useState(false);
  return (
    <aside className={"wr-finder ws-column " + (m.word ? "wr-left" : "")}>
      {m.word && (
        <div className="wr-title">
          Navigation
          <span className="ws-spacer" />
          <Tool icon={X} label="Close navigation pane" onClick={() => m.setNavigation(false)} />
        </div>
      )}
      <div className="wr-search">
        <div className="wr-line">
          <input
            type="search"
            className="ws-input"
            aria-label={m.ai ? "Find in document" : "Search document"}
            placeholder={m.ai ? "Find in document…" : "Search document"}
            value={m.finder}
            onChange={(e) => {
              m.find(e.target.value);
              m.match(-1);
              update("Results");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") m.findResult(m.currentMatch + 1);
            }}
          />
          <Tool
            icon={ChevronLeft}
            label="Previous result"
            disabled={!m.matches.length}
            onClick={() =>
              m.findResult(m.currentMatch <= 0 ? m.matches.length - 1 : m.currentMatch - 1)
            }
          />
          <Tool
            icon={ChevronRight}
            label="Next result"
            disabled={!m.matches.length}
            onClick={() => m.findResult(m.currentMatch + 1)}
          />
        </div>
        {m.ai && (
          <div className="wr-line">
            <input
              className="ws-input"
              aria-label="Replace with"
              placeholder="Replace with…"
              value={m.replacement}
              onChange={(e) => m.replace(e.target.value)}
            />
            <Button
              disabled={!m.matches.length || m.readOnly}
              onClick={() => m.findResult(Math.max(0, m.currentMatch), "one")}
            >
              Replace
            </Button>
            <Button
              disabled={!m.matches.length || m.readOnly}
              onClick={() => m.findResult(0, "all")}
            >
              All
            </Button>
          </div>
        )}
        {m.word && (
          <button type="button" onClick={() => edit(!editing)}>
            {editing ? "Hide options" : "More options"}
          </button>
        )}
        {editing && (
          <>
            <label>
              <input
                type="checkbox"
                checked={m.whole}
                onChange={(e) => m.wholeWords(e.target.checked)}
              />{" "}
              Whole words only
            </label>
            <label>
              <input
                type="checkbox"
                checked={m.sensitive}
                onChange={(e) => m.matchCase(e.target.checked)}
              />{" "}
              Match case
            </label>
          </>
        )}
      </div>
      <div className="wr-tab-row">
        <div>
          {["Headings", "Pages", "Results"].map((name) => (
            <button
              type="button"
              key={name}
              className={tab === name ? "is-active" : ""}
              onClick={() => update(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="ws-scroll">
        {tab === "Headings" && <Outline m={m} />}
        {tab === "Pages" &&
          Array.from({ length: m.stats.pages }, (_, i) => i + 1).map((n) => (
            <button type="button" key={n} className="wr-row" onClick={() => m.toPage(n)}>
              Page {n}
            </button>
          ))}
        {tab === "Results" && (
          <>
            <p>{m.finder ? m.matches.length + " matches" : "Search for text in the document."}</p>
            {m.matches.map((r, i) => (
              <button
                type="button"
                key={r.n + "-" + r.pos}
                className={"wr-row " + (m.currentMatch === i ? "is-active" : "")}
                onClick={() => m.findResult(i)}
              >
                {r.label}
              </button>
            ))}
          </>
        )}
      </div>
    </aside>
  );
}
function Changes({ m }: { m: WritingModel }) {
  return (
    <div className="wr-change-list">
      {m.panel === "Changes" && (
        <div className="wr-title">
          Tracked changes
          <span className="ws-spacer" />
          {m.stats.changes.length}
        </div>
      )}
      {m.stats.changes.map((c, i) => (
        <article
          key={c.text + m.stats.changes.slice(0, i).filter((k) => k.text === c.text).length}
          className={m.changeIndex === i ? "wr-comment is-active" : "wr-comment"}
        >
          <button type="button" className="wr-row" onClick={() => m.review(i)}>
            <span>
              {c.add ? "Inserted" : "Deleted"}
              <small>{c.text}</small>
            </span>
          </button>
          <div className="wr-line">
            <Button disabled={m.readOnly} onClick={() => m.review(i, "Accept")}>
              Accept
            </Button>
            <Button disabled={m.readOnly} onClick={() => m.review(i, "Reject")}>
              Reject
            </Button>
          </div>
        </article>
      ))}
      {!m.stats.changes.length && <p>No changes to review</p>}
    </div>
  );
}
export function Comments({ m, inline = false }: Props & { inline?: boolean }) {
  const { comments, panel, set, state, word } = m;
  const [resolved, history] = useState(false);
  return (
    <aside className={inline ? "wr-annotations" : "wr-discussion wr-right ws-column"}>
      {!inline && (
        <>
          {m.ai && (
            <Tabs
              m={m}
              values={["Navigation", "Document", "AI chat", "Comments", "Changes", "Insights"]}
            />
          )}
          {panel === "Insights" ? (
            <div className="wr-properties">
              <h4>Insights</h4>
              <p>{m.stats.words} words</p>
              <p>{m.stats.pages} pages</p>
              <p>{m.stats.chars} characters</p>
              <p>{m.stats.minutes} minutes to read</p>
            </div>
          ) : (
            <>
              <div className="wr-title">
                {m.panel === "Changes" ? "Revisions and comments" : "Comments"}
                <span className="ws-spacer" />
                <Tool icon={Plus} label="New comment" onClick={() => m.comment()} />
                <Tool
                  icon={X}
                  label="Close comments"
                  onClick={() => m.show(word ? "Annotations" : "AI chat")}
                />
              </div>
              <Button variant="ghost" onClick={() => history(!resolved)}>
                {resolved ? "Show open comments" : "Show resolved comments"}
              </Button>
            </>
          )}
        </>
      )}
      {panel !== "Insights" && (
        <div className="ws-scroll">
          {panel === "Changes" && <Changes m={m} />}
          {comments.every((c) => c.resolved !== resolved) && !inline && (
            <p>No {resolved ? "resolved" : "open"} comments</p>
          )}
          {comments.map((c, i) =>
            c.resolved === resolved ? (
              <article key={c.id} className="wr-comment">
                <div className="wr-author">
                  <i style={{ background: c.name === "Jonas Berg" ? "#c229d4" : "#2563eb" }}>
                    {c.name
                      .split(" ")
                      .map((v) => v[0])
                      .join("")}
                  </i>
                  <span>
                    {c.name}
                    <small>{c.time}</small>
                  </span>
                  <span className="ws-spacer" />
                  <Tool
                    icon={Check}
                    label={c.resolved ? "Reopen comment" : "Resolve comment"}
                    onClick={() =>
                      set({
                        ...state,
                        comments: comments.map((x, j) =>
                          j === i ? { ...c, resolved: !c.resolved } : x,
                        ),
                      })
                    }
                  />
                  <Tool
                    icon={Trash2}
                    label="Delete comment"
                    onClick={() => set({ ...state, comments: comments.filter((_, j) => j !== i) })}
                  />
                </div>
                <button
                  type="button"
                  className="wr-reply"
                  onClick={() => m.comment(i)}
                  title="Reply"
                >
                  {c.text}
                </button>
                {c.replies.map((r, j) => {
                  const maya = c.name === "Jonas Berg" && j === 0;
                  return (
                    <div
                      key={r + c.replies.slice(0, j).filter((item) => item === r).length}
                      className="wr-author wr-replied"
                    >
                      <i>{maya ? "MC" : "Y"}</i>
                      <span>
                        <b>{maya ? "Maya Chen" : "You"}</b>
                        <small>{maya ? "Oct 21, 6:30 PM" : ""}</small>
                        <br />
                        {r}
                      </span>
                    </div>
                  );
                })}
                {(panel === "Comments" || panel === "Changes") && !c.resolved && (
                  <Button variant="ghost" onClick={() => m.comment(i)}>
                    Reply
                  </Button>
                )}
              </article>
            ) : null,
          )}
        </div>
      )}
    </aside>
  );
}
const prompts = ["Use a stronger headline", "Add a launch checklist", "Make the selection concise"];
interface ChatTurn {
  prompt: string;
  text: string;
  kind: "title" | "checklist" | "passage" | "note";
  applied?: boolean;
}
export function Assistant({ m }: Props) {
  const [draft, type] = useState("");
  const [turns, send] = useState<(ChatTurn & { id: number })[]>([]);
  const last = useRef<HTMLDivElement>(null);
  const selected = useRef<Range | null>(null);
  const { panel, selection, doc } = m;
  function respond(query: string) {
    const prompt = query.trim();
    if (!prompt) return;
    selected.current = m.savedRange.current?.cloneRange() ?? null;
    const passage = selection.trim();
    let reply: ChatTurn;
    if (/headline|title/i.test(prompt))
      reply = { prompt, text: "Admin Kit 2.6. One toolkit for every team.", kind: "title" };
    else if (/checklist|tasks/i.test(prompt))
      reply = {
        prompt,
        text: "Confirm the launch date · Test the upgrade · Approve the announcement",
        kind: "checklist",
      };
    else if (passage) {
      const concise = passage
        .replace(/\b(in order to|very|really|actually|just|basically)\b/gi, (t) =>
          t.toLowerCase() === "in order to" ? "to" : "",
        )
        .replace(/\s+/g, " ")
        .trim();
      reply = {
        prompt,
        text:
          concise === passage
            ? passage
                .split(/(?<=[.!?])\s/)[0]
                .split(" ")
                .slice(0, 22)
                .join(" ")
            : concise,
        kind: "passage",
      };
    } else reply = { prompt, text: "Review note: " + prompt, kind: "note" };
    send((t) => [...t, { ...reply, id: Date.now() }]);
    type("");
    requestAnimationFrame(() => last.current?.scrollIntoView({ block: "nearest" }));
  }
  function apply(turn: ChatTurn) {
    const el = m.root.current!;
    if (turn.kind === "title") {
      const heading = el.querySelector("h1");
      if (heading) heading.textContent = turn.text;
      else {
        const h = document.createElement("h1");
        h.textContent = turn.text;
        el.prepend(h);
      }
    } else if (turn.kind === "checklist") {
      el.insertAdjacentHTML(
        "beforeend",
        "<h2>Launch checklist</h2>" + tasks(turn.text.split(" · ")),
      );
      m.go(el.lastElementChild);
    } else if (turn.kind === "passage") {
      const r = selected.current;
      if (!r || !el.contains(r.commonAncestorContainer) || r.collapsed) {
        notify("Select the passage again");
        return;
      }
      r.deleteContents();
      r.insertNode(document.createTextNode(turn.text));
    } else {
      const p = document.createElement("blockquote");
      p.textContent = turn.text;
      el.append(p);
      m.go(p);
    }
    m.commit();
    send((v) => v.map((t) => (t === turn ? { ...t, applied: true } : t)));
  }
  if (!["Navigation", "Document", "AI chat"].includes(m.panel)) return null;
  return (
    <aside className="wr-ai-panel wr-right ws-column">
      <Tabs m={m} values={["Navigation", "Document", "AI chat"]} />
      {panel === "Navigation" ? (
        <Navigation m={m} />
      ) : panel === "Document" ? (
        <div className="wr-properties">
          <Tabs m={m} values={["Comments", "Changes", "Insights"]} />
          <h3>Document</h3>
          <input
            className="ws-input"
            aria-label="Document name"
            value={doc.title}
            onChange={(e) => m.patch({ title: e.target.value })}
          />
          <p>
            {m.stats.pages} pages · {m.stats.words} words
          </p>
          <Button onClick={m.save}>Save document</Button>
          <Button onClick={() => m.run("Export")}>Export</Button>
        </div>
      ) : (
        <>
          <div className="wr-context">
            <FilePenLine size={15} />
            Page {m.page} ·{" "}
            {selection ? selection.length + " characters selected" : "No text selected"}
          </div>
          <div className="ws-scroll wr-chat">
            <p>Help me refine this launch brief.</p>
            <h4>Work through the draft</h4>
            <span>
              Review a passage, strengthen the headline, or add a launch checklist. Preview every
              edit before applying it.
            </span>
            {turns.map((turn, i) => (
              <div key={turn.id}>
                <p>{turn.prompt}</p>
                <h4>{turn.applied ? "Applied" : "Suggested edit"}</h4>
                <span>{turn.text}</span>
                {!turn.applied && i === turns.length - 1 && (
                  <div className="wr-line">
                    <Button disabled={m.readOnly} variant="primary" onClick={() => apply(turn)}>
                      Apply
                    </Button>
                    <Button onClick={() => send((t) => t.slice(0, -1))}>Discard</Button>
                  </div>
                )}
              </div>
            ))}
            <div ref={last} />
          </div>
          <Tool
            icon={ChevronDown}
            className="wr-scroll-last"
            label="Scroll to latest message"
            onClick={() => last.current?.scrollIntoView({ block: "nearest" })}
          />
          <div className="wr-prompts">
            {prompts.map((p, i) => (
              <Button key={p} disabled={i === 2 && !selection} onClick={() => respond(p)}>
                {p}
              </Button>
            ))}
          </div>
          <div className="wr-compose">
            <textarea
              placeholder="Refine this passage…"
              aria-label="Refine this passage"
              value={draft}
              onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  respond(draft);
                }
              }}
            />
            <div className="wr-line">
              <span className="ws-spacer">{doc.title}</span>
              <Tool
                label="Send message"
                icon={ArrowUp}
                disabled={!draft.trim()}
                onClick={() => respond(draft)}
              />
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
export function WritingDialog({ m }: Props) {
  const { dialog, field, stats } = m;
  const canvas = useRef<HTMLCanvasElement>(null);
  const close = () => m.open("");
  if (dialog === "File")
    return (
      <Modal title={m.ai ? "New document" : "File"} open onClose={close}>
        <div className="wr-properties">
          {m.word && (
            <>
              <b>Info</b>
              <p>{m.doc.title}</p>
              <p>Author · You</p>
              <p>
                {stats.words} words · {stats.chars} characters
              </p>
              <p>
                {m.paperSize} · {m.wide ? "Landscape" : "Portrait"}
              </p>
              <p>
                {stats.changes.length} tracked changes · {m.comments.length} comments
              </p>
              <Button onClick={() => m.run("New")}>New</Button>
            </>
          )}
          {m.ai && (
            <div className="wr-templates">
              {["Blank document", "Launch brief", "Project brief", "Meeting notes"].map((k) => (
                <Button key={k} onClick={() => m.template(k)}>
                  {k}
                </Button>
              ))}
            </div>
          )}
          <Button
            onClick={() => {
              close();
              m.file.current?.click();
            }}
          >
            {m.ai ? "Open a document" : "Open"}
          </Button>
          <Button onClick={() => m.open("Export")}>{m.ai ? "Export a copy" : "Save a Copy"}</Button>
          {m.word && (
            <>
              <Button
                onClick={() => {
                  close();
                  setTimeout(() => window.print(), 120);
                }}
              >
                Print
              </Button>
              <Button onClick={close}>Back</Button>
            </>
          )}
          <small>Supports .docx, .json, .html, .md and .txt.</small>
        </div>
      </Modal>
    );
  if (dialog === "Replace")
    return (
      <Modal
        title="Find and replace"
        open
        onClose={close}
        footer={
          <>
            <Button onClick={close}>Close</Button>
            <Button disabled={!m.matches.length} onClick={() => m.findResult(m.currentMatch + 1)}>
              Find next
            </Button>
            <Button
              disabled={!m.matches.length || m.readOnly}
              onClick={() => m.findResult(Math.max(0, m.currentMatch), "one")}
            >
              Replace
            </Button>
            <Button
              variant="primary"
              disabled={!m.matches.length || m.readOnly}
              onClick={() => m.findResult(0, "all")}
            >
              Replace all
            </Button>
          </>
        }
      >
        <div className="wr-fields">
          <label>
            Find what
            <input
              className="ws-input"
              aria-label="Find what"
              value={m.finder}
              onChange={(e) => m.find(e.target.value)}
            />
          </label>
          <label>
            Replace with
            <input
              className="ws-input"
              aria-label="Replace with"
              value={m.replacement}
              onChange={(e) => m.replace(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={m.sensitive}
              onChange={(e) => m.matchCase(e.target.checked)}
            />{" "}
            Match case
          </label>
          <label>
            <input
              type="checkbox"
              checked={m.whole}
              onChange={(e) => m.wholeWords(e.target.checked)}
            />{" "}
            Whole words only
          </label>
          {m.matches.length} matches
        </div>
      </Modal>
    );
  const action =
    dialog === "New document"
      ? "Create"
      : dialog === "Save version"
        ? "Save version"
        : dialog === "New comment"
          ? "Comment"
          : dialog === "Insert link"
            ? "Insert"
            : dialog === "Draw"
              ? "Insert drawing"
              : dialog === "Replace"
                ? "Replace all"
                : dialog;
  function apply() {
    if (dialog === "Draw") {
      const src = canvas.current?.toDataURL();
      m.focus();
      m.insert('<img alt="Drawing" src="' + src + '">');
      m.commit();
      close();
    } else m.applyDialog();
  }
  return (
    <Modal
      title={dialog}
      open={!!dialog}
      onClose={close}
      footer={
        dialog === "Word count" || dialog === "Export" ? undefined : (
          <>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" disabled={!field.trim() && dialog !== "Draw"} onClick={apply}>
              {action}
            </Button>
          </>
        )
      }
    >
      {dialog === "Export" ? (
        <div className="wr-properties">
          {Object.entries({
            Word: "Word document · .docx",
            JSON: "Editable document · .json",
            HTML: "Web page · .html",
            Markdown: "Markdown · .md",
            "Plain text": "Plain text · .txt",
            "Print / Save PDF": "Print / Save as PDF",
          }).map(([k, name]) => (
            <Button key={k} onClick={() => void m.exportFile(k)}>
              {name}
            </Button>
          ))}
        </div>
      ) : dialog === "Word count" ? (
        <p>
          {stats.pages} pages · {stats.words} words · {stats.chars} characters · {stats.minutes} min
          read
        </p>
      ) : dialog === "Draw" ? (
        <canvas
          ref={canvas}
          style={{
            width: "100%",
            touchAction: "none",
            background: "white",
            border: "1px solid var(--border)",
          }}
          width={640}
          height={240}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const c = e.currentTarget.getContext("2d")!;
            c.beginPath();
            c.lineWidth = 3;
            c.moveTo(
              (e.nativeEvent.offsetX * 640) / e.currentTarget.clientWidth,
              (e.nativeEvent.offsetY * 240) / e.currentTarget.clientHeight,
            );
          }}
          onPointerMove={(e) => {
            if (!e.buttons) return;
            const c = e.currentTarget.getContext("2d")!;
            c.lineTo(
              (e.nativeEvent.offsetX * 640) / e.currentTarget.clientWidth,
              (e.nativeEvent.offsetY * 240) / e.currentTarget.clientHeight,
            );
            c.stroke();
          }}
        />
      ) : (
        <div className="wr-fields">
          <input
            className="ws-input"
            autoFocus
            aria-label={dialog === "Insert link" ? "Link address" : dialog}
            placeholder={dialog === "Insert link" ? "https://shadcnblocks.com" : dialog}
            value={field}
            onChange={(e) => m.input(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && field.trim()) apply();
            }}
          />
          {dialog === "Insert link" && (
            <Button
              onClick={() => {
                m.run("unlink");
                close();
              }}
            >
              Remove
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
