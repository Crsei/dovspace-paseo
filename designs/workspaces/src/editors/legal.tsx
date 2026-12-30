import { useLayoutEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  FileDiff,
  Undo2,
  Redo2,
  Download,
  FilePenLine,
  MessageSquareText,
  X,
} from "lucide-react";
import { Header, Button, Tool, Modal, Menu, useHistory, download, notify } from "../ui";
import { PaperEditor } from "./legal-paper";
import "./legal.css";

export default function Legal({ slug }: { slug: string }) {
  return slug === "contract-redlines" ? <Redlines /> : <PaperEditor slug={slug} />;
}

type Clause = {
  label: string;
  lead?: string;
  before?: string;
  after?: string;
  tail?: string;
  author?: string;
  why?: string;
  heading?: boolean;
  format?: "bold" | "break";
  resolved?: "keep" | "drop";
};
function propose(c: Clause, previous: string, value: string, why: string): Clause {
  let start = 0,
    end = 0;
  while (start < Math.min(previous.length, value.length) && previous[start] === value[start])
    start++;
  while (
    end < Math.min(previous.length, value.length) - start &&
    previous.at(-1 - end) === value.at(-1 - end)
  )
    end++;
  return {
    label: c.label,
    lead: value.slice(0, start),
    before: previous.slice(start, previous.length - end),
    after: value.slice(start, value.length - end),
    tail: value.slice(value.length - end),
    author: "You",
    why,
  };
}
const clauses: Clause[] = [
  { label: "1. Definitions", heading: true },
  {
    label: "1.1 Licensed materials",
    lead: " means the source, design resources and components supplied with the Admin Kit, together with all associated instructions, corrections and updates.",
  },
  {
    label: "1.2 End product",
    lead: " means an application that the Customer creates with these materials and whose primary purpose is distinct from that of a component library.",
  },
  { label: "2. Licence grant", heading: true },
  {
    label: "2.1 Grant.",
    lead: " The Licensor provides a non-exclusive, non-transferable licence for up to ",
    before: "twelve (12)",
    after: "twenty-five (25)",
    tail: " named developers to create and maintain end products.",
    author: "Maya Okafor",
    why: "The order specifies 25 seats.",
  },
  {
    label: "2.2 Restrictions.",
    lead: " The Customer cannot sell, license or distribute the supplied assets as a starter project, template or set of components.",
    after: " Contractors may use the materials on the Customer’s projects under these terms.",
    author: "Daniel Reyes",
    why: "Our internal projects also involve two external partners.",
  },
  { label: "3. Fees and payment", heading: true },
  {
    label: "3.1 Fees.",
    lead: " The amount listed in the order is payable in US dollars at the beginning of each subscription year.",
  },
  {
    label: "3.2 Payment terms.",
    lead: " Invoices are due within ",
    before: "thirty (30)",
    after: "sixty (60)",
    tail: " days of receipt.",
    author: "Daniel Reyes",
    why: "Our payment cycle is 60 days.",
  },
  {
    label: "3.3 Late payment.",
    lead: " Interest on unpaid invoices is ",
    before: "1.5%",
    after: "1%",
    tail: " per month.",
    author: "Maya Okafor",
  },
  { label: "4. Term and termination", heading: true },
  {
    label: "4.1 Term.",
    lead: " The licence period is one year.",
    before: " Unless one party provides 30 days’ notice, the licence will renew for another year.",
    author: "Daniel Reyes",
    why: "Renewal needs an explicit purchase request.",
  },
  {
    label: "4.2 Breach.",
    lead: " Either party may end the licence if the other party fails to correct a material breach within 30 days of notice.",
  },
  {
    label: "",
    before: "4.3 Suspension. Access to updates ends when payment is more than ten days late.",
    author: "Maya Okafor",
    why: "Covered in the previous clause.",
  },
  { label: "5. Warranties and support", heading: true },
  { label: "5.1 Warranty.", lead: " The Licensor confirms it holds the necessary rights." },
  {
    label: "5.2 Support.",
    lead: " The Licensor will reply to requests within ",
    after: "one (1) business day",
    format: "bold",
    tail: ".",
    author: "Daniel Reyes",
    why: "Emphasize response times.",
  },
  {
    label: "",
    after:
      "5.3 Security. The Licensor will inform the Customer of urgent issues within five working days.",
    author: "Daniel Reyes",
    why: "Requested by our security team.",
  },
  { label: "6. Limitation of liability", heading: true },
  {
    label: "6.1 Cap.",
    lead: " Total liability is limited to payments made in the preceding ",
    before: "three (3)",
    after: "twelve (12)",
    tail: " months.",
    author: "Maya Okafor",
    why: "Align with the enterprise terms.",
  },
  {
    label: "6.2 Exclusions.",
    lead: " Neither party is responsible for loss of profits or indirect damages.",
  },
  { label: "7. Confidentiality", heading: true },
  {
    label: "7.1",
    lead: " Disclosed information can only be used to meet the obligations of this agreement. ",
    format: "break",
    tail: "This provision survives termination for three years.",
    author: "Maya Okafor",
    why: "Separate the survival provision.",
  },
  { label: "8. Governing law", heading: true },
  {
    label: "8.1",
    lead: " This contract is governed by the laws of ",
    before: "Delaware",
    after: "New York",
    tail: ".",
    author: "Daniel Reyes",
    why: "Consistent with our other service contracts.",
  },
];
function Redlines() {
  const { state, set, undo, redo, save } = useHistory(clauses);
  const [view, setView] = useState("All markup");
  const [mode, setMode] = useState("Suggesting");
  const [review, setReview] = useState(true);
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState(-1);
  const [inline, write] = useState(-1);
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const columns = useRef<HTMLDivElement>(null);
  const pending = state.map((c, i) => (c.author && !c.resolved ? i : -1)).filter((i) => i >= 0);
  const editable = mode !== "Viewing";
  const visible = review && view === "All markup" && pending.length > 0;
  function decide(resolved: Clause["resolved"], index?: number) {
    set(
      state.map((c, i) =>
        pending.includes(i) && (index === undefined || index === i) ? { ...c, resolved } : c,
      ),
    );
    const next = pending.filter((i) => i !== index);
    if (index !== undefined && active !== -1 && next.length)
      setActive(next[Math.min(pending.indexOf(index), next.length - 1)]);
    else setActive(-1);
  }
  function go(i: number) {
    setView("All markup");
    setReview(true);
    setActive(i);
    requestAnimationFrame(() =>
      root.current?.querySelector("#lg-mark-" + i)?.scrollIntoView({ block: "center" }),
    );
  }
  function jump(step: number) {
    const n = pending.indexOf(active);
    go(pending[((n < 0 && step < 0 ? 0 : n) + step + pending.length) % pending.length]);
  }
  // Keep the discussion beside its mark, moving later cards down to avoid collisions.
  useLayoutEffect(() => {
    const el = columns.current;
    if (!el || !visible) return;
    function align() {
      if (!el) return;
      let bottom = 0;
      const origin = el.getBoundingClientRect().top;
      const cards = Array.from(el.querySelectorAll<HTMLElement>(".lg-card"));
      const boxes = cards.map((card) => ({
        top:
          (el.querySelector("#lg-mark-" + card.dataset.index)?.getBoundingClientRect().top ??
            origin) - origin,
        height: card.offsetHeight,
      }));
      boxes.forEach(({ top, height }, n) => {
        const y = Math.max(bottom, top);
        cards[n].style.top = y + "px";
        bottom = y + height + 8;
      });
      el.style.paddingBottom =
        Math.max(32, bottom - (el.firstElementChild?.clientHeight ?? 0) + 32) + "px";
    }
    const observer = new ResizeObserver(align);
    observer.observe(el.firstElementChild!);
    el.querySelectorAll(".lg-card").forEach((card) => observer.observe(card));
    align();
    return () => observer.disconnect();
  }, [state, visible]);
  function version(c: Clause) {
    if (c.resolved) return c.resolved === "keep";
    return view !== "Original";
  }
  function mark(c: Clause, i: number) {
    if (!c.author) return;
    const open = view === "All markup" && !c.resolved;
    const replace =
      c.format === "break" ? (
        open ? (
          <ins>¶</ins>
        ) : null
      ) : c.format === "bold" ? (
        <strong>{c.after}</strong>
      ) : (
        <>
          <del>{c.before}</del>
          <ins>{c.after}</ins>
        </>
      );
    if (!open)
      return version(c) ? (
        c.format === "bold" ? (
          <strong>{c.after}</strong>
        ) : c.format === "break" ? (
          <>
            <br />
            <br />
          </>
        ) : (
          c.after
        )
      ) : c.format === "bold" ? (
        c.after
      ) : (
        c.before
      );
    return (
      <span
        id={"lg-mark-" + i}
        className={"lg-mark " + (active === i ? "lg-selected" : "")}
        onClick={() => go(i)}
      >
        {replace}
        {c.format === "break" && (
          <>
            <br />
            <br />
          </>
        )}
      </span>
    );
  }
  const selected = state[edit];
  function modify(c: Clause, i: number, value: string, why = "") {
    const previous = currentText(c);
    if (value === previous) return;
    const changed: Clause =
      mode === "Editing" ? { label: c.label, lead: value } : propose(c, previous, value, why);
    set(state.map((row, index) => (i === index ? changed : row)));
    if (mode === "Suggesting") go(i);
  }
  function currentText(c: Clause) {
    return (
      (c.lead ?? "") +
      ((version(c) || c.format === "bold" ? c.after : c.before) ?? "") +
      (c.tail ?? "")
    );
  }
  return (
    <>
      <Header
        icon={FileDiff}
        subtitle="Northwind Labs enterprise licence"
        hideHistory
        actions={
          <>
            <Menu
              label={"Mode: " + mode}
              trigger={
                <>
                  <FilePenLine size={15} />
                  {mode}
                  <ChevronDown size={14} />
                </>
              }
              items={["Suggesting", "Editing", "Viewing"].map((label) => ({
                label,
                checked: mode === label,
                shortcut:
                  label === "Suggesting"
                    ? "Edits become redlines for review"
                    : label === "Editing"
                      ? "Edit directly"
                      : "Read only",
                onClick: () => setMode(label),
              }))}
            />
            <Tool
              label="Undo"
              icon={Undo2}
              onClick={() => {
                undo?.();
                setActive(-1);
              }}
              disabled={!undo}
            />
            <Tool
              label="Redo"
              icon={Redo2}
              onClick={() => {
                redo?.();
                setActive(-1);
              }}
              disabled={!redo}
            />
          </>
        }
        onSave={() => {
          save();
          notify(
            "Local simulation · Redline sent to Daniel Reyes with " +
              pending.length +
              " open changes",
          );
        }}
        saveLabel="Send redline"
      />
      <div className="ws-toolbar lg-bar">
        <div className="lg-tabs">
          {["All markup", "Final", "Original"].map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
              {v}
            </button>
          ))}
        </div>
        <span className="ws-divider" />
        <button
          className="lg-count"
          aria-pressed={review}
          title="Review changes"
          aria-label="Review changes"
          onClick={() => {
            setReview(!visible);
            setView("All markup");
          }}
        >
          <MessageSquareText size={14} />
          {pending.includes(active)
            ? "Change " + (pending.indexOf(active) + 1) + " of " + pending.length
            : pending.length
              ? pending.length + " open change" + (pending.length === 1 ? "" : "s")
              : "No open changes"}
        </button>
        <Tool
          icon={ChevronUp}
          label="Previous change"
          disabled={!pending.length}
          onClick={() => jump(-1)}
        />
        <Tool
          icon={ChevronDown}
          label="Next change"
          disabled={!pending.length}
          onClick={() => jump(1)}
        />
        <span className="ws-spacer" />
        <Tool label="Export redline" icon={Download} onClick={() => setShow(true)} />
        <Button
          variant="ghost"
          disabled={!editable || !pending.length}
          onClick={() => decide("drop")}
        >
          <X size={15} />
          Reject all
        </Button>
        <Button disabled={!editable || !pending.length} onClick={() => decide("keep")}>
          <Check size={15} />
          Accept all
        </Button>
      </div>
      <div ref={root} className="ws-scroll lg-review">
        <div ref={columns} className={"lg-columns " + (visible ? "lg-discussing" : "")}>
          <article className="lg-contract">
            <h1>Enterprise licence agreement</h1>
            <p className="lg-byline">Between Shadcnblocks and Northwind Labs, Inc.</p>
            <p>
              Effective November 3, 2026, Shadcnblocks (the <b>Licensor</b>) and Northwind Labs,
              Inc. (the <b>Customer</b>) agree to the following terms for using the Admin Kit and
              the associated library of interface blocks.
            </p>
            {state.map((c, i) =>
              c.heading ? (
                <h2 key={c.label}>{c.label}</h2>
              ) : inline === i && editable ? (
                <textarea
                  key={c.label || c.before || c.after}
                  aria-label={"Edit " + (c.label || "clause")}
                  className="lg-inline-clause"
                  autoFocus
                  defaultValue={currentText(c)}
                  rows={Math.max(2, Math.ceil(currentText(c).length / 72))}
                  onKeyDown={(ev) => {
                    if (ev.key === "Escape") {
                      ev.currentTarget.value = currentText(c);
                      ev.currentTarget.blur();
                    }
                    if (ev.key === "Enter" && !ev.shiftKey) {
                      ev.preventDefault();
                      ev.currentTarget.blur();
                    }
                  }}
                  onBlur={(ev) => {
                    modify(c, i, ev.target.value);
                    write(-1);
                  }}
                />
              ) : (
                <p
                  key={c.label || c.before || c.after}
                  tabIndex={editable ? 0 : undefined}
                  title={editable ? "Click to edit, or press Enter to add a reason" : undefined}
                  onKeyDown={(e) => {
                    if (editable && e.key === "Enter") setEdit(i);
                  }}
                  onClick={(ev) => {
                    if (
                      editable &&
                      !window.getSelection()?.toString() &&
                      !(ev.target as Element).closest(".lg-mark")
                    )
                      write(i);
                  }}
                  onDoubleClick={() => editable && setEdit(i)}
                >
                  <b>{c.label}</b>
                  {c.lead}
                  {mark(c, i)}
                  {c.tail}
                </p>
              ),
            )}
          </article>
          {visible && (
            <aside>
              {pending.map((i) => {
                const c = state[i];
                return (
                  <section
                    className={"lg-card " + (active === i ? "lg-picked" : "")}
                    data-index={i}
                    key={c.label || c.before || c.after}
                    onClick={() => go(i)}
                  >
                    <div className="lg-author">
                      <span>{initials(c.author!)}</span>
                      <div>
                        <b>{c.author}</b>
                        <div className="lg-muted">
                          {c.author === "Maya Okafor"
                            ? "Oct 28, 5:40 PM"
                            : c.author === "Daniel Reyes"
                              ? "Oct 30, 12:12 AM"
                              : "Just now"}
                        </div>
                      </div>
                    </div>
                    <p>
                      {c.format === "break" ? (
                        "Split paragraph"
                      ) : c.format === "bold" ? (
                        <>
                          Format <b>{c.after}</b> as bold
                        </>
                      ) : (
                        <>
                          {c.before && c.after ? "Replace " : c.before ? "Delete " : "Add "}
                          <del>{c.before}</del>
                          {c.before && c.after ? " with " : ""}
                          <ins>{c.after}</ins>
                        </>
                      )}
                    </p>
                    {c.why && <div className="lg-muted">{c.why}</div>}
                    {editable && (
                      <div className="lg-row" onClick={(e) => e.stopPropagation()}>
                        <span className="ws-spacer" />
                        <Button variant="ghost" onClick={() => decide("drop", i)}>
                          <X size={14} />
                          Reject
                        </Button>
                        <Button onClick={() => decide("keep", i)}>
                          <Check size={14} />
                          Accept
                        </Button>
                      </div>
                    )}
                  </section>
                );
              })}
            </aside>
          )}
        </div>
      </div>
      <Modal
        title={mode === "Editing" ? "Edit paragraph" : "Suggest a change"}
        open={!!selected}
        onClose={() => setEdit(-1)}
      >
        {selected && (
          <form
            key={edit}
            className="lg-form"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const after = String(data.get("text"));
              modify(selected, edit, after, String(data.get("why") || ""));
              setEdit(-1);
            }}
          >
            <b>{selected.label}</b>
            <textarea
              className="ws-input"
              name="text"
              aria-label="Clause"
              defaultValue={currentText(selected)}
            />
            {mode === "Suggesting" && (
              <input className="ws-input" name="why" placeholder="Reason for change" />
            )}
            <Button variant="primary" type="submit">
              Apply
            </Button>
          </form>
        )}
      </Modal>
      <Modal
        title="Export redline"
        open={show}
        onClose={() => setShow(false)}
        footer={
          <Button
            variant="primary"
            onClick={() => {
              download(
                "Northwind redline.txt",
                columns.current?.querySelector("article")?.innerText ?? "",
              );
              save();
              setShow(false);
            }}
          >
            Download redline
          </Button>
        }
      >
        Export the {view.toLowerCase()} view with {pending.length} open changes. This local demo
        does not email recipients.
      </Modal>
    </>
  );
}
function initials(s: string) {
  return s
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}
