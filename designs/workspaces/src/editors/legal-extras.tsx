import { useRef, useState, type PointerEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileDown,
  RotateCw,
  Trash2,
} from "lucide-react";
import { Button, Tool, Menu, notify } from "../ui";
import { useEditor } from "./legal-paper";
import { exportPages, formats, type Format } from "./legal-output";
import type { Point } from "./legal-content";

const descriptions: Record<Format, string> = {
  PDF: "Page images with editable comments and text fields on upright pages.",
  "Flattened PDF": "All visible objects baked into page images.",
  "Page image": "The current page in PNG format.",
  Text: "Text from the pages and annotations.",
  Comments: "Review notes with page and author.",
  Project: "Reopen the workspace and edit every object.",
  "Split into single-page PDFs": "Download a ZIP of individual pages.",
};
const extensions: Record<Format, string> = {
  PDF: "pdf",
  "Flattened PDF": "pdf",
  "Page image": "png",
  Text: "txt",
  Comments: "json",
  Project: "json",
  "Split into single-page PDFs": "zip",
};
export function ExportPanel() {
  const e = useEditor();
  const { n, state, pages, open } = e;
  const [choice, select] = useState(e.output);
  const [scope, range] = useState(e.range ? "Custom range" : "All pages");
  const [value, input] = useState(e.range);
  const [busy, working] = useState(false);
  const [error, warn] = useState("");
  async function submit() {
    if (!e.stack.current || busy) return;
    working(true);
    warn("");
    try {
      await exportPages(
        e.stack.current,
        state,
        choice,
        scope === "All pages" ? "" : scope === "Current page" ? String(n + 1) : value,
        n,
      );
      open("");
      notify("Exported " + state.title);
    } catch (err) {
      warn(err instanceof Error ? err.message : "Could not export. Try Print / Save as PDF.");
    } finally {
      working(false);
    }
  }
  return (
    <div className="lg-form lg-output">
      <p>
        {pages.length} pages · {state.title}.pdf
      </p>
      <div className="lg-tiles">
        {formats
          .filter((f) => e.book || f !== "Split into single-page PDFs")
          .map((f) => (
            <button
              type="button"
              key={f}
              aria-label={f}
              aria-pressed={f === choice}
              onClick={() => select(f)}
            >
              <span>.{extensions[f].toUpperCase()}</span>
              <b>{f}</b>
              <small>{descriptions[f]}</small>
            </button>
          ))}
      </div>
      {choice !== "Page image" && (
        <section>
          <span>Pages</span>
          <select
            className="ws-input"
            aria-label="Pages to export"
            value={scope}
            onChange={(ev) => range(ev.target.value)}
          >
            <option value="All pages">All {pages.length} pages</option>
            <option>Current page</option>
            <option>Custom range</option>
          </select>
        </section>
      )}
      {scope === "Custom range" && choice !== "Page image" && (
        <input
          className="ws-input"
          aria-label="Page range"
          placeholder="1, 3-4"
          value={value}
          onChange={(ev) => input(ev.target.value)}
        />
      )}
      {e.annotations.some((a) => a.m.kind === "Redact") && (
        <p>
          Redaction here is a visual cover. Do not rely on this tool for confidential documents.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <section>
        <Button
          onClick={() => {
            open("");
            requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
          }}
        >
          <FileDown size={15} />
          Print / Save as PDF
        </Button>
        <span className="ws-spacer" />
        <Button onClick={() => open("")}>Cancel</Button>
        <Button
          variant="primary"
          disabled={busy || (choice !== "Page image" && scope === "Custom range" && !value.trim())}
          onClick={() => void submit()}
        >
          <Download size={14} />
          {busy ? "Preparing…" : "Save " + extensions[choice]}
        </Button>
      </section>
    </div>
  );
}
export function SignaturePanel() {
  const { insert, open, color, setColor, w, h } = useEditor();
  const [typed, type] = useState(false);
  const [value, input] = useState("");
  const [strokes, set] = useState<Point[][]>([]);
  const start = useRef(false);
  function draw(ev: PointerEvent<SVGSVGElement>) {
    const r = ev.currentTarget.getBoundingClientRect();
    const p = {
      x: ((ev.clientX - r.left) * 400) / r.width,
      y: ((ev.clientY - r.top) * 140) / r.height,
    };
    if (ev.type === "pointerdown") {
      start.current = true;
      ev.currentTarget.setPointerCapture(ev.pointerId);
      set((old) => [...old, [p]]);
    } else if (start.current) set((old) => [...old.slice(0, -1), [...old.at(-1)!, p]]);
  }
  function place() {
    let src = "";
    if (!typed) {
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 280;
      const ctx = canvas.getContext("2d")!;
      ctx.scale(2, 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = color;
      ctx.lineCap = "round";
      for (const line of strokes) {
        ctx.beginPath();
        line.forEach((p) => ctx.lineTo(p.x, p.y));
        ctx.stroke();
      }
      src = canvas.toDataURL("image/png");
    }
    insert({
      kind: typed ? "Signature" : "Image",
      id: crypto.randomUUID(),
      text: typed ? value : src,
      x: (w - 200) / 2,
      y: (h - 70) / 2,
      w: 200,
      h: 70,
      color,
    });
    open("");
  }
  return (
    <div className="lg-form">
      <p>Place the signature in the center of the page, then drag it into position.</p>
      <div className="lg-tabs">
        {["Draw", "Type"].map((method) => (
          <button
            type="button"
            key={method}
            aria-pressed={(method === "Type") === typed}
            onClick={() => type(method === "Type")}
          >
            {method}
          </button>
        ))}
      </div>
      {typed ? (
        <input
          aria-label="Signature text"
          className="ws-input"
          value={value}
          onChange={(ev) => input(ev.target.value)}
          placeholder="Type your name"
          style={{ fontFamily: "cursive", fontSize: 26, color, height: 134, background: "white" }}
        />
      ) : (
        <svg
          className="lg-sign-pad"
          aria-label="Draw your signature"
          viewBox="0 0 400 140"
          onPointerDown={draw}
          onPointerMove={draw}
          onPointerUp={() => (start.current = false)}
          onPointerCancel={() => (start.current = false)}
        >
          {strokes.map((line) => (
            <polyline
              key={line[0].x + "-" + line[0].y}
              fill="none"
              stroke={color}
              strokeWidth="2"
              strokeLinecap="round"
              points={line.map((p) => p.x + "," + p.y).join(" ")}
            />
          ))}
        </svg>
      )}
      <section>
        Ink
        <input
          aria-label="Ink"
          type="color"
          value={color}
          onChange={(ev) => setColor(ev.target.value)}
        />
        <Button
          onClick={() => {
            input("");
            set([]);
          }}
        >
          Clear
        </Button>
        <span className="ws-spacer" />
        <Button onClick={() => open("")}>Cancel</Button>
        <Button
          variant="primary"
          onClick={place}
          disabled={typed ? !value.trim() : !strokes.some((line) => line.length > 1)}
        >
          Place signature
        </Button>
      </section>
    </div>
  );
}
export function Organize() {
  const { pages, open, navigate, pageAction, outputDialog } = useEditor();
  const [picked, choose] = useState<string[]>([]);
  return (
    <div className="lg-form lg-organize">
      <section>
        <Button onClick={() => choose(pages.map((p) => p.id))}>Select all</Button>
        <Button onClick={() => choose([])}>Clear</Button>
        <Button
          disabled={!picked.length}
          onClick={() =>
            outputDialog(
              "PDF",
              pages.flatMap((p, i) => (picked.includes(p.id) ? [i + 1] : [])).join(", "),
            )
          }
        >
          Extract selected pages
        </Button>
      </section>
      {pages.map((page, i) => (
        <section key={page.id}>
          <input
            type="checkbox"
            aria-label={"Include page " + (i + 1)}
            checked={picked.includes(page.id)}
            onChange={() =>
              choose(
                picked.includes(page.id)
                  ? picked.filter((k) => k !== page.id)
                  : [...picked, page.id],
              )
            }
          />
          <button
            type="button"
            onClick={() => {
              navigate(i);
              open("");
            }}
          >
            {i + 1} · {page.title}
          </button>
          <div className="ws-spacer" />
          <Tool
            label="Move up"
            icon={ArrowUp}
            disabled={i === 0}
            onClick={() => pageAction("Move up", i)}
          />
          <Tool
            label="Move down"
            icon={ArrowDown}
            disabled={i === pages.length - 1}
            onClick={() => pageAction("Move down", i)}
          />
          <Tool
            label="Rotate right"
            icon={RotateCw}
            onClick={() => pageAction("Rotate right", i)}
          />
          <Tool label="Duplicate" icon={Copy} onClick={() => pageAction("Duplicate", i)} />
          <Tool
            label="Delete page"
            icon={Trash2}
            disabled={pages.length === 1}
            onClick={() => pageAction("Delete", i)}
          />
        </section>
      ))}
    </div>
  );
}
export function StylePanel() {
  const e = useEditor();
  return (
    <div className="lg-form">
      <section>
        Colour{" "}
        {["#2563eb", "#eab308", "#dc2626", "#16a34a", "#9347cc", "#18181b"].map((c) => (
          <button
            type="button"
            key={c}
            aria-label={"Choose " + c}
            style={{ background: c, width: 23, height: 23, color: "white", borderRadius: 4 }}
            onClick={() => e.setColor(c)}
          >
            {c === e.color && <Check size={15} />}
          </button>
        ))}
        <input
          aria-label="Custom color"
          type="color"
          value={e.color}
          onChange={(ev) => e.setColor(ev.target.value)}
        />
      </section>
      <label>
        Line width · {e.stroke} pt
        <input
          type="range"
          min="1"
          max="16"
          value={e.stroke}
          onChange={(ev) => e.width(+ev.target.value)}
        />
      </label>
      <label>
        Text size · {e.font} pt
        <input
          type="range"
          min="8"
          max="52"
          value={e.font}
          onChange={(ev) => e.fontSize(+ev.target.value)}
        />
      </label>
      {e.mark && (
        <Button
          onClick={() => {
            e.changeMark({ color: e.color, stroke: e.stroke, font: e.font });
            e.open("");
          }}
        >
          Apply to selection
        </Button>
      )}
    </div>
  );
}
function action(label: string, run: () => void) {
  return (
    <button type="button" key={label} onClick={run}>
      {label}
    </button>
  );
}
export function ExtraToolbox() {
  const e = useEditor();
  const tab = e.category;
  const output = (format: Format) => () => e.outputDialog(format);
  return (
    <div className="lg-extra-tools">
      {tab === "Edit" && (
        <>
          <p>Edit text and objects, or draw on a page.</p>
          {action("Attach file", () => e.pickFile("page"))}
          {action("Browse links", () => e.open("Links"))}
          {action("Add link", () => e.open("Add link"))}
          {action("Select annotation", () => e.choose("Select"))}
          {action("Add text", () => e.choose("Text"))}
          <p>Mark up text</p>
          {(["Highlight", "Underline", "Strikethrough"] as const).map((v) =>
            action(v + " text", () => e.choose(v)),
          )}
          <p>Drawing tools</p>
          {(["Draw", "Rectangle", "Ellipse", "Line", "Arrow"] as const).map((v) =>
            action(v === "Draw" ? "Draw freehand" : v, () => e.choose(v)),
          )}
          {action("Add stamp", () => e.open("Custom stamp"))}
          <p>Appearance</p>
          <StylePanel />
          {action("Reset page crop", () => e.patch({ crop: undefined }))}
          {action("Watermark", () => e.open("Watermark"))}
          {action("Page numbers", e.pageNumbers)}
        </>
      )}
      {tab === "Convert" && (
        <>
          <p>Choose pages or export a complete copy.</p>
          {action("Flattened visual PDF", output("Flattened PDF"))}
          {action("PDF document", output("PDF"))}
          {action("PNG image · current page", output("Page image"))}
          {action("Plain text", output("Text"))}
          {action("Editable workspace", e.exportProject)}
          {action("Split into single-page PDFs", output("Split into single-page PDFs"))}
          {action("Extract selected pages", () => e.open("Organize pages"))}
        </>
      )}
      {tab === "E-Sign" && (
        <>
          <p>Fill interactive fields</p>
          {action("Add text", () => e.choose("Text"))}
          {action("Add check mark", () => e.addMark("Checkbox", "", true))}
          {action("Draw signature", () => e.open("Add a signature"))}
          {action("Add initials", () =>
            e.addMark(
              "Signature",
              e.state.author
                .split(" ")
                .map((s) => s[0])
                .join("")
                .slice(0, 3),
            ),
          )}
          {action("Add approval stamp", () => e.addMark("Stamp", "APPROVED"))}
          {action("Export signed copy", output("PDF"))}
          <p>Signatures are visual marks only.</p>
        </>
      )}
    </div>
  );
}
export function StampMenu() {
  const e = useEditor();
  return (
    <Menu
      label="Stamp"
      trigger={<ChevronDown size={13} />}
      items={[
        ...["APPROVED", "REVIEWED", "DRAFT", "CONFIDENTIAL", "FINAL", "NOT APPROVED"].map(
          (label) => ({ label, onClick: () => e.addMark("Stamp", label) }),
        ),
        { label: "Custom stamp…", onClick: () => e.open("Custom stamp") },
      ]}
    />
  );
}
