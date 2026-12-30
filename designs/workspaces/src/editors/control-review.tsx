import { useState } from "react";
import { ArrowRight, Check, FileCheck2, LockKeyhole, Plus } from "lucide-react";
import { Button, Modal, download } from "../ui";
import { initial, revision, type Doc } from "./control-model";

type Model = typeof initial;
export function Review({
  tab,
  data,
  update,
  docs,
  open,
  command,
  project,
}: {
  tab: string;
  data: Model;
  update: (patch: Partial<Model>) => void;
  docs: Doc[];
  open: (id: string) => void;
  command: (cmd: string) => void;
  project: string;
}) {
  const [filter, setFilter] = useState("All reviews");
  const [item, select] = useState(-1);
  const [decision, note] = useState("");
  const chosen = data.reviews[item];
  const reviewing = tab === "Reviews";
  const frozen = tab === "Baselines";
  const mine = tab === "My work";
  const control = tab === "Control";
  const title =
    {
      Control: "Document control",
      Reviews: "Reviews & approvals",
      Baselines: "Revision baselines",
    }[tab] || tab;
  const active = data.reviews.filter((r) => r.status === "In review");
  const out = docs.filter((d) => d.checked);
  function decide(status: string) {
    const reviews = data.reviews.slice();
    reviews[item] = { ...chosen, status, note: decision || chosen.note };
    update({ reviews });
    select(-1);
  }
  const stats = () => {
    if (control)
      return [
        ["Metadata environment", 4],
        [
          "Next document number",
          project + "-" + data.prefix + "-" + String(data.next).padStart(5, "0"),
        ],
        ["Metadata exceptions", docs.filter((d) => !d.title).length],
        ["Review templates", 2],
      ];
    if (frozen)
      return [
        ["Frozen baselines", data.baselines.length],
        ["Pinned documents", data.baselines.reduce((n, b) => n + b.entries.length, 0)],
        ["Dependency packages", data.baselines.length],
      ];
    if (mine)
      return [
        ["Actionable reviews", active.length],
        ["Assigned issues", data.issues.length],
        ["Your checkouts", out.length],
      ];
    return [];
  };
  const startReview = (
    <Button variant="primary" onClick={() => command("Start review")}>
      <Plus size={14} />
      Start a review
    </Button>
  );
  const baseline = (
    <Button variant="primary" onClick={() => command("Freeze a baseline")}>
      <LockKeyhole size={14} />
      Freeze a baseline
    </Button>
  );
  return (
    <div className="ws-scroll dc-report" key={tab}>
      <div className="dc-crumb">
        Workspace / {title}
        <span className="ws-spacer" />
        {project} · {data.projects[project]}
      </div>
      <section>
        <div className="dc-heading">
          <h1>{title}</h1>
          <span className="ws-spacer" />
          {(reviewing || control) && startReview}
          {frozen && baseline}
        </div>
        {control && (
          <div className="dc-feature">
            <small>{project} · CONTROLLED DELIVERY</small>
            <h2>
              Set the project standard.
              <br />
              Keep each decision on file.
            </h2>
            <Button onClick={() => command("Configure numbering")}>Configure numbering</Button>{" "}
            {baseline}
          </div>
        )}
        <div className="dc-stats">
          {stats().map(([label, value]) => (
            <article key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </article>
          ))}
        </div>
        {control && (
          <>
            <h2>Information standards</h2>
            {["Document numbering", "Project attributes", "Document register"].map((label, i) => (
              <button
                type="button"
                className="dc-link"
                key={label}
                onClick={() =>
                  command(["Configure numbering", "Columns", "Export document register"][i])
                }
              >
                {label}
                <ArrowRight size={14} />
              </button>
            ))}
            <h2>Review templates</h2>
            {["Delivery approval", "Independent design assurance"].map((name) => (
              <article className="dc-review-card" key={name}>
                <h3>{name}</h3>
                <p>01 · Independent check　 02 · Delivery approval</p>
                {startReview}
              </article>
            ))}
          </>
        )}
        {reviewing && (
          <>
            <div className="ws-toolbar">
              {["All reviews", "Assigned to me", "In review", "Approved", "Changes requested"].map(
                (f) => (
                  <Button
                    key={f}
                    variant={f === filter ? "primary" : "ghost"}
                    onClick={() => setFilter(f)}
                  >
                    {f}
                  </Button>
                ),
              )}
            </div>
            {data.reviews
              .filter(
                (r) =>
                  filter === "All reviews" ||
                  r.status === filter ||
                  (filter === "Assigned to me" && r.status === "In review"),
              )
              .map((r) => (
                <article key={r.name} className="dc-review-card">
                  <span>
                    {r.status} · {r.docs.length} files
                  </span>
                  <h3>{r.name}</h3>
                  <p>{r.note}</p>
                  <Button
                    onClick={() => {
                      select(data.reviews.indexOf(r));
                      note("");
                    }}
                  >
                    Open review
                  </Button>
                </article>
              ))}
          </>
        )}
        {frozen &&
          data.baselines.map((b, i) => (
            <article key={b.name} className="dc-review-card">
              <LockKeyhole size={16} /> Frozen<h3>{b.name}</h3>
              <p>{b.entries.length} documents · Dependencies included</p>
              <Button onClick={() => select(i)}>Compare & inspect</Button>{" "}
              <Button
                onClick={() =>
                  download(b.name + ".json", JSON.stringify(b, null, 2), "application/json")
                }
              >
                Export originals
              </Button>
            </article>
          ))}
        {mine && (
          <>
            <h2>Next actions</h2>
            {data.issues.map((issue) => (
              <button
                type="button"
                className="dc-link"
                key={issue}
                onClick={() => update({ issues: data.issues.filter((s) => s !== issue) })}
              >
                {issue}
                <span>
                  <Check size={12} /> Resolve
                </span>
              </button>
            ))}
            {active.map((r) => (
              <button
                type="button"
                key={r.name}
                className="dc-link"
                onClick={() => command("Reviews")}
              >
                {r.name}
                <span>Review →</span>
              </button>
            ))}
            {out.map((d) => (
              <button type="button" key={d.id} className="dc-link" onClick={() => open(d.id)}>
                {d.title}
                <span>Checkout · {revision(d)}</span>
              </button>
            ))}
          </>
        )}
      </section>
      <Modal
        open={item >= 0}
        title={reviewing ? chosen?.name : data.baselines[item]?.name}
        onClose={() => select(-1)}
      >
        {reviewing && chosen && (
          <div className="dc-form">
            <p>{chosen.note}</p>
            {chosen.docs.map((id) => (
              <Button key={id} onClick={() => open(id)}>
                <FileCheck2 size={14} />
                {id}
              </Button>
            ))}
            <textarea
              aria-label="Review comment"
              className="ws-input"
              placeholder="Review comment"
              value={decision}
              onChange={(e) => note(e.target.value)}
            />
            <Button onClick={() => decide("Changes requested")}>Request changes</Button>
            <Button variant="primary" onClick={() => decide("Approved")}>
              Approve
            </Button>
          </div>
        )}
        {frozen &&
          data.baselines[item]?.entries.map((entry) => {
            const latest = data.documents.find((d) => d.id === entry.id && !d.bin);
            let compare = "Removed";
            if (latest)
              compare =
                entry.rev === latest.rev &&
                entry.status === latest.status &&
                entry.title === latest.title
                  ? "Unchanged"
                  : "Changed";
            return (
              <button
                type="button"
                className="dc-link"
                key={entry.id}
                onClick={() => download(entry.file + ".txt", entry.content)}
              >
                {entry.id} · P{entry.rev}
                <span>{compare}</span>
              </button>
            );
          })}
      </Modal>
    </div>
  );
}
