import { useRef, useState } from "react";
import {
  Bell,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { Button, Modal, Tool, download } from "../ui";
import { ext, revision, type Doc } from "./control-model";

export function exportDoc(doc: Doc) {
  if (doc.data) {
    const link = document.createElement("a");
    link.href = doc.data;
    link.download = doc.file;
    link.click();
  } else if (ext(doc) === "SVG") {
    const svg = schematic(doc.id);
    download(doc.file, svg, "image/svg+xml");
  } else download(doc.file, doc.content);
}
function schematic(id: string) {
  const name = id.replace(/[^\w-]/g, "");
  const rows = Array.from(
    { length: 5 },
    (_, i) =>
      '<path d="M50 ' +
      (60 + i * 48) +
      'h460" stroke-dasharray="4 4"/><circle cx="38" cy="' +
      (60 + i * 48) +
      '" r="8"/>',
  ).join("");
  const bays = Array.from(
    { length: 7 },
    (_, i) =>
      '<rect x="' +
      (80 + i * 56) +
      '" y="80" width="52" height="150" fill="#eff6ff"/><path d="M' +
      (80 + i * 56) +
      ' 80l52 150m0-150l-52 150"/>',
  ).join("");
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 334"><rect width="560" height="334" fill="#fff"/><g stroke="#446d8c" fill="none"><rect x="16" y="16" width="528" height="302"/>' +
    rows +
    bays +
    '<path d="M62 68h432v176H62zM16 284h528m-134 0v34"/></g><text x="30" y="306" font-family="sans-serif" font-size="14">' +
    name +
    '   ·   Arrangement</text><text x="420" y="306" font-family="sans-serif" font-size="12">SCALE 1 : 100</text></svg>'
  );
}
export function Preview({ doc }: { doc: Doc }) {
  if (doc.data?.startsWith("data:image/")) return <img alt={doc.title} src={doc.data} />;
  if (ext(doc) === "SVG")
    return (
      <img
        alt={doc.title}
        src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(schematic(doc.id))}
      />
    );
  return <pre>{doc.content}</pre>;
}
function DocumentSurface({ doc, inline = false }: { doc: Doc; inline?: boolean }) {
  const [zoom, scale] = useState(100);
  const [position, move] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  function pan(x: number, y: number) {
    move({ x: position.x + x, y: position.y + y });
  }
  function reset() {
    move({ x: 0, y: 0 });
    scale(100);
  }
  return (
    <div className={inline ? "dc-surface dc-inline" : "dc-surface"}>
      <div
        className="dc-pan"
        tabIndex={0}
        role="region"
        aria-label="Pan document"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX - position.x, y: e.clientY - position.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current) move({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y });
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onDoubleClick={reset}
        onKeyDown={(e) => {
          const directions: Record<string, [number, number]> = {
            ArrowUp: [0, -20],
            ArrowDown: [0, 20],
            ArrowLeft: [-20, 0],
            ArrowRight: [20, 0],
          };
          if (directions[e.key]) {
            e.preventDefault();
            pan(...directions[e.key]);
          }
        }}
      >
        <div
          style={{
            transform:
              "translate(" + position.x + "px," + position.y + "px) scale(" + zoom / 100 + ")",
          }}
        >
          <Preview doc={doc} />
        </div>
      </div>
      <div className="ws-toolbar">
        <Tool icon={Minus} label="Zoom out" onClick={() => scale(Math.max(25, zoom - 25))} />
        {zoom}%
        <Tool icon={Plus} label="Zoom in" onClick={() => scale(Math.min(500, zoom + 25))} />
        <Button onClick={reset}>Fit</Button>
        <Tool icon={ArrowLeft} label="Pan left" onClick={() => pan(-24, 0)} />
        <Tool icon={ArrowUp} label="Pan up" onClick={() => pan(0, -24)} />
        <Tool icon={ArrowDown} label="Pan down" onClick={() => pan(0, 24)} />
        <Tool icon={ArrowRight} label="Pan right" onClick={() => pan(24, 0)} />
        {!inline && <Tool icon={Download} label="Download" onClick={() => exportDoc(doc)} />}
      </div>
      <small>Drag the original to pan</small>
    </div>
  );
}
export function Viewer({ doc, close }: { doc: Doc; close: () => void }) {
  const [past, show] = useState(false);
  return (
    <Modal open title={doc.file + " · " + revision(doc)} onClose={close}>
      <Button variant="ghost" onClick={() => show(!past)} disabled={!doc.prior.length}>
        {past ? "Current revision" : "Past revision"}
      </Button>
      {past ? <pre>{doc.prior.at(-1)}</pre> : <DocumentSurface doc={doc} />}
    </Modal>
  );
}
const entryKey = (value: string, seq: number) => value + seq;
export function Inspector({
  doc,
  command,
  patch,
  docs,
  select,
  panel,
  inspect,
}: {
  doc: Doc;
  command: (cmd: string) => void;
  patch: (d: Partial<Doc>, why: string) => void;
  docs: Doc[];
  select: (id: string) => void;
  panel: string;
  inspect: (value: string) => void;
}) {
  const index = docs.indexOf(doc);
  const [comment, input] = useState("");
  const entryData: Record<string, string> = {
    Filename: doc.file,
    Description: doc.title,
    Workflow: "Controlled delivery",
    Discipline: doc.discipline,
    "Checked out to": doc.checked ? "Alex Rivera" : "Available",
    "Modified by": doc.user || "Alex Rivera",
    Size: Math.ceil((doc.data?.length || doc.content.length) / 1024) + " KB",
    Modified: doc.date,
    Folder: doc.folder,
    Tags: doc.tags,
    Zone: doc.zone || "All sectors",
    Originator: doc.originator || doc.id.slice(0, 3),
    "Suitability code": doc.suitability || "—",
    "Due date": doc.due || "—",
    "Handover ready": doc.ready ? "Yes" : "—",
  };
  return (
    <aside className="ws-column dc-detail">
      <div className="ws-toolbar">
        <span>{ext(doc)}</span>
        <b className="dc-clip">{doc.title}</b>
        <span className="ws-spacer" />
        <Tool icon={Expand} label="Open document" onClick={() => command("Open document")} />
        <Tool icon={X} label="Close inspector" onClick={() => select("")} />
      </div>
      <div className="ws-toolbar">
        {doc.number || doc.id} · {revision(doc)}
        <span className="ws-spacer" />
        <Tool
          icon={ChevronLeft}
          label="Previous document"
          disabled={index === 0}
          onClick={() => select(docs[index - 1].id)}
        />
        {index + 1} of {docs.length}
        <Tool
          icon={ChevronRight}
          label="Next document"
          disabled={index === docs.length - 1}
          onClick={() => select(docs[index + 1].id)}
        />
        <Tool
          icon={Bell}
          label="Watch document"
          active={!!doc.watching}
          onClick={() =>
            patch(
              { watching: !doc.watching },
              doc.watching ? "Stopped watching" : "Started watching",
            )
          }
        />
      </div>
      <div className="ws-toolbar">
        {["Details", "Preview", "Versions", "Links", "Access", "Audit", "Comments"].map((p) => (
          <Button variant={p === panel ? "outline" : "ghost"} key={p} onClick={() => inspect(p)}>
            {p}
          </Button>
        ))}
      </div>
      <div className="ws-scroll dc-detail-text">
        {panel === "Details" && (
          <>
            {Object.entries(entryData).map(([k, v]) => (
              <div className="dc-definition" key={k}>
                <span>{k}</span>
                <strong>{v || "—"}</strong>
              </div>
            ))}
            <Button onClick={() => command("Edit attributes")}>Edit attributes</Button>
          </>
        )}
        {panel === "Preview" && (
          <>
            <DocumentSurface key={doc.id} doc={doc} inline />
            <Button onClick={() => command("Open document")}>
              <Expand size={14} />
              Full viewer
            </Button>
            <Button onClick={() => exportDoc(doc)}>
              <Download size={14} />
              Download
            </Button>
          </>
        )}
        {panel === "Versions" && (
          <>
            <h3>{revision(doc)} · Current</h3>
            <p>{doc.content}</p>
            {doc.prior.map((past, i) => (
              <details key={entryKey(past, i + 1)}>
                <summary>P{String(i + 1).padStart(2, "0")}</summary>
                <p>{past}</p>
                <Button
                  onClick={() =>
                    patch(
                      {
                        prior: [...doc.prior, doc.content],
                        content: past,
                        rev: doc.rev + 1,
                        revisionLabel: undefined,
                        data: undefined,
                      },
                      "Restored prior version",
                    )
                  }
                >
                  Restore as new version
                </Button>
              </details>
            ))}
          </>
        )}
        {panel === "Links" && (
          <>
            <h3>Related documents</h3>
            {docs
              .filter((d) => d.id !== doc.id && d.discipline === doc.discipline)
              .map((d) => (
                <button type="button" className="dc-link" key={d.id} onClick={() => select(d.id)}>
                  {d.file}
                </button>
              ))}
            <Button onClick={() => command("Copy address link")}>Copy address link</Button>
          </>
        )}
        {panel === "Access" && (
          <>
            <h3>Alex Rivera · Editor</h3>
            <p>{doc.hold ? "Retention hold" : "Available for updates"}</p>
            <Button onClick={() => patch({ hold: !doc.hold }, "Retention updated")}>
              {doc.hold ? "Release hold" : "Place legal hold"}
            </Button>
          </>
        )}
        {panel === "Audit" &&
          doc.audit.map((a, i) => <p key={entryKey(a, doc.audit.length - i)}>{a}</p>)}
        {panel === "Comments" && (
          <div className="dc-form">
            {doc.comments.map((c, i) => (
              <p key={entryKey(c, doc.comments.length - i)}>
                <b>Alex Rivera</b> {c}
              </p>
            ))}
            <textarea
              className="ws-input"
              aria-label="Comment"
              value={comment}
              onChange={(e) => input(e.target.value)}
            />
            <Button
              variant="primary"
              disabled={!comment.trim()}
              onClick={() => {
                patch({ comments: [comment, ...doc.comments] }, "Added comment");
                input("");
              }}
            >
              Add comment
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
