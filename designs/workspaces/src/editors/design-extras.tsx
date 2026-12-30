import { useRef, useState, useEffect, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Check, Plus, Search, Eye, Trash2 } from "lucide-react";
import { Tool, Button, Menu, notify } from "../ui";
import { writeLocal } from "../history";
import type { Editor } from "./design-model";
import { arrange, mainMenu, interfaceActions, preflight } from "./design-operations";
import { exportArt, exportPublication } from "./design-art";
import { type Board } from "./design-data";

export function StudioMenu({ m }: { m: Editor }) {
  const [show, toggle] = useState(false);
  const [section, choose] = useState("File");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show) return;
    function outside(e: Event) {
      if (!box.current?.contains(e.target as Node)) toggle(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") toggle(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [show]);
  return (
    <div ref={box}>
      <button
        type="button"
        className="ws-menu-trigger"
        aria-label="Main menu"
        aria-expanded={show}
        onClick={() => toggle(!show)}
      >
        <span className="ds-logo">D</span>
        <ChevronDown size={13} />
      </button>
      {show && (
        <div className="ds-fly ws-menu" role="menu">
          <div>
            {Object.keys(mainMenu).map((name) => (
              <button
                key={name}
                type="button"
                role="menuitem"
                aria-expanded={section === name}
                onMouseEnter={() => choose(name)}
                onFocus={() => choose(name)}
                onClick={() => choose(name)}
              >
                {name}
                <span className="ws-spacer" />
                <ChevronRight size={12} />
              </button>
            ))}
          </div>
          <div>
            {m.menu(mainMenu[section]).map((item) => (
              <button
                type="button"
                role="menuitem"
                key={item.label}
                disabled={item.disabled}
                onClick={() => {
                  toggle(false);
                  item.onClick();
                }}
              >
                {item.label}
                {item.checked && <Check size={12} />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
export function ToolOptions({ m, name }: { m: Editor; name: string }) {
  const options: Record<string, string[]> = {
    Move: ["Move", "Hand", "Scale"],
    Rectangle: ["Rectangle", "Line", "Arrow", "Ellipse", "Polygon", "Star", "Image or SVG…"],
    Pen: ["Pen", "Pencil"],
  };
  const labels: Record<string, string> = {
    Move: "More move tools",
    Rectangle: "More shape tools",
    Pen: "More pen tools",
  };
  if (!options[name]) return null;
  return (
    <Menu
      label={labels[name]}
      trigger={<ChevronDown size={11} />}
      items={options[name].map((label) => ({
        label,
        checked: m.tool === label,
        onClick: () => m.clickTool(label.startsWith("Image") ? "Image" : label),
      }))}
    />
  );
}
export function CommandSearch({ m }: { m: Editor }) {
  const [q, find] = useState("");
  const commands = m.ui ? interfaceActions : [...new Set(Object.values(mainMenu).flat())];
  const actions = m.menu(commands.filter((k) => k.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="ds-search">
      <div className="ws-toolbar">
        <Search size={14} />
        <input
          aria-label="Find a command"
          placeholder="Search commands…"
          value={q}
          onChange={(e) => find(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              const hit = actions.find((a) => !a.disabled);
              if (hit) {
                m.open("");
                hit.onClick();
              }
            }
          }}
        />
      </div>
      {actions.map((a) => (
        <Button
          key={a.label}
          variant="ghost"
          disabled={a.disabled}
          onClick={() => {
            m.open("");
            a.onClick();
          }}
        >
          {a.label}
        </Button>
      ))}
      {!actions.length && <p>No matching commands.</p>}
    </div>
  );
}
export function ExportDialog({ m }: { m: Editor }) {
  const [format, file] = useState("PNG");
  const [scale, size] = useState(m.editorial ? 2 : 1);
  const [page, choose] = useState(m.index);
  const art = m.pages[page] || m.page;
  const formats = [
    "PNG",
    "JPEG",
    "SVG",
    "Project JSON",
    ...(m.editorial || m.social ? ["PDF"] : []),
    ...(m.social ? ["WebM"] : []),
  ];
  const [selection, only] = useState(m.modal === "Export selection");
  function run(kind: string) {
    if (kind === "Project JSON") m.action(kind);
    else if (kind === "PDF" || kind === "WebM")
      void exportPublication(m.pages, kind, m.title, scale);
    else {
      const l = m.selected;
      const output =
        selection && l
          ? {
              ...art,
              name: l.name,
              fill: "transparent",
              w: l.w,
              h: l.h,
              layers: [{ ...l, x: 0, y: 0 }],
            }
          : art;
      void exportArt(output, kind, scale);
    }
    m.open("");
  }
  return (
    <div className="ds-box">
      <label>
        File type
        <select className="ws-input" value={format} onChange={(e) => file(e.target.value)}>
          {formats.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      {m.selected && (
        <label>
          <input type="checkbox" checked={selection} onChange={(e) => only(e.target.checked)} />{" "}
          Selected layer only
        </label>
      )}
      <label>
        Page
        <select
          className="ws-input"
          disabled={selection || ["PDF", "WebM", "Project JSON"].includes(format)}
          value={page}
          onChange={(e) => choose(+e.target.value)}
        >
          {m.pages.map((p, i) => (
            <option key={p.id} value={i}>
              {i + 1} · {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Image scale
        <select className="ws-input" value={scale} onChange={(e) => size(+e.target.value)}>
          {[1, 2, 3].map((k) => (
            <option key={k} value={k}>
              {k}× · {art.w * k} × {art.h * k}
            </option>
          ))}
        </select>
      </label>
      <Button variant="primary" onClick={() => run(format)}>
        Export {format}
      </Button>
      <div className="ds-assets">
        {formats
          .filter((t) => t !== format)
          .map((k) => (
            <Button key={k} onClick={() => run(k)}>
              Export {k}
            </Button>
          ))}
      </div>
    </div>
  );
}
export function Position({ m }: { m: Editor }) {
  const l = m.selected;
  if (!l) return null;
  return (
    <div className="ds-box">
      <div className="ds-assets">
        {m.menu(arrange).map((item) => (
          <Button key={item.label} onClick={item.onClick} disabled={item.disabled}>
            {item.label}
          </Button>
        ))}
      </div>
      <div className="ds-fields">
        {(["x", "y", "w", "h", "angle", "opacity"] as const).map((k) => (
          <label key={k} className="ds-field">
            {k.toUpperCase()}
            <input
              className="ws-input"
              type="number"
              value={Math.round(l[k] ?? (k === "opacity" ? 100 : 0))}
              onChange={(e) => m.patch({ [k]: +e.target.value })}
            />
          </label>
        ))}
      </div>
      <div className="ds-assets">
        {m.menu(["Group", "Ungroup"]).map((item) => (
          <Button key={item.label} onClick={item.onClick} disabled={item.disabled}>
            {item.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
export function DesignSettings({ m }: { m: Editor }) {
  return (
    <div className="ds-box">
      {m.menu(["Pixel grid", "Toggle rulers", "Outlines", "Snap", "Comments"]).map((item) => (
        <label key={item.label}>
          <input
            type="checkbox"
            checked={item.label === "Toggle rulers" ? m.rulers : item.checked}
            onChange={item.onClick}
          />
          {item.label}
        </label>
      ))}
    </div>
  );
}
function Versions({ m }: { m: Editor }) {
  return (
    <div className="ds-box">
      <Button onClick={m.saveVersion}>Save a version</Button>
      {m.versions.map((v) => (
        <div className="ds-heading" key={v.at}>
          <Button onClick={() => m.load(v.data)}>
            {v.data.title} · {new Date(v.at).toLocaleString()}
          </Button>
          <Tool
            label="Delete version"
            icon={Trash2}
            onClick={() => {
              const next = m.versions.filter((item) => item !== v);
              if (writeLocal(m.versionKey, next)) m.store(next);
            }}
          />
        </div>
      ))}
      {!m.versions.length && <p>No local versions yet.</p>}
    </div>
  );
}
function Sizes({ m }: { m: Editor }) {
  const [width, w] = useState(m.page.w),
    [height, h] = useState(m.page.h),
    [content, toggle] = useState(true);
  return (
    <div className="ds-box">
      <label>
        Width (px)
        <input
          type="number"
          min={10}
          max={4096}
          className="ws-input"
          value={width}
          onChange={(e) => w(+e.target.value)}
        />
      </label>
      <label>
        Height (px)
        <input
          type="number"
          min={10}
          max={4096}
          className="ws-input"
          value={height}
          onChange={(e) => h(+e.target.value)}
        />
      </label>
      <label>
        <input type="checkbox" checked={content} onChange={(e) => toggle(e.target.checked)} />
        Scale elements with the page
      </label>
      <Button
        variant="primary"
        disabled={Math.min(width, height) < 10 || Math.max(width, height) > 4096}
        onClick={() => {
          m.scaleDesign(width, height, content);
          m.open("");
        }}
      >
        Resize design
      </Button>
    </div>
  );
}
function Timing({ m }: { m: Editor }) {
  const [durations, adjust] = useState(m.pages.map((p) => p.seconds));
  return (
    <div className="ds-box">
      {m.pages.map((p, i) => (
        <label key={p.id}>
          Page {i + 1} · {p.name}
          <input
            type="number"
            min={1}
            max={300}
            className="ws-input"
            value={durations[i]}
            onChange={(e) => adjust(durations.with(i, +e.target.value))}
          />
        </label>
      ))}
      <Button
        variant="primary"
        disabled={durations.some((n) => n < 1 || n > 300)}
        onClick={() => {
          m.set({ ...m.state, pages: m.pages.map((p, i) => ({ ...p, seconds: durations[i] })) });
          m.open("");
        }}
      >
        Save timing
      </Button>
    </div>
  );
}
function PublicationSearch({ m }: { m: Editor }) {
  const [q, find] = useState(""),
    [next, replace] = useState("");
  const hits = m.pages.flatMap((p, i) =>
    p.layers
      .filter((l) => l.text?.includes(q) && l.kind === "Text" && !l.locked)
      .map((l) => ({ p, l, i })),
  );
  function editPage(p: Board) {
    return {
      ...p,
      layers: p.layers.map((l) =>
        l.kind === "Text" && !l.locked ? { ...l, text: l.text?.replaceAll(q, next) } : l,
      ),
    };
  }
  return (
    <div className="ds-box">
      <input
        placeholder="Find text"
        className="ws-input"
        value={q}
        onChange={(e) => find(e.target.value)}
      />
      <input
        placeholder="Replace with"
        className="ws-input"
        value={next}
        onChange={(e) => replace(e.target.value)}
      />
      <Button
        disabled={!q || !hits.length}
        onClick={() => {
          m.set({ ...m.state, pages: m.pages.map(editPage) });
          m.open("");
        }}
      >
        Replace all
      </Button>
      {q &&
        hits.map((hit) => (
          <Button
            key={hit.l.id}
            onClick={() => {
              m.navigate(hit.i);
              m.focus(hit.l);
              m.open("");
            }}
          >
            {hit.p.name} · {hit.l.name}
          </Button>
        ))}
    </div>
  );
}
function Comment({ m }: { m: Editor }) {
  const l = m.selected;
  const [answer, write] = useState("");
  if (!l) return null;
  const name = l.name === "AK" ? "Ana Kim" : l.name === "JL" ? "Jordan Lee" : "You";
  return (
    <div className="ds-box">
      <strong>{name}</strong>
      <p>{l.text}</p>
      {l.replies?.map((r, i) => (
        <div key={r + String(i + 1)}>
          <strong>You</strong>
          <p>{r}</p>
        </div>
      ))}
      <textarea
        className="ds-edit ws-input"
        placeholder="Reply…"
        value={answer}
        onChange={(e) => write(e.target.value)}
      />
      <Button
        variant="primary"
        disabled={!answer.trim()}
        onClick={() => {
          if (!l.text) m.patch({ text: answer });
          else m.patch({ replies: [...(l.replies || []), answer] });
          write("");
        }}
      >
        Reply
      </Button>
      <Button
        onClick={() => {
          m.patch({ resolved: !l.resolved });
          m.open("");
        }}
      >
        {l.resolved ? "Reopen" : "Resolve"}
      </Button>
      <Button
        onClick={() => {
          m.action("Delete");
          m.open("");
        }}
      >
        Delete comment
      </Button>
    </div>
  );
}
export function ToolsDialog({ m }: { m: Editor }): ReactNode {
  const l = m.selected;
  switch (m.modal) {
    case "Comment":
      return <Comment m={m} />;
    case "Version history":
      return <Versions m={m} />;
    case "Resize":
      return <Sizes m={m} />;
    case "Timing":
      return <Timing m={m} />;
    case "Position":
      return <Position m={m} />;
    case "Find & replace":
      return <PublicationSearch m={m} />;
    case "Editor settings":
      return <DesignSettings m={m} />;
    case "Export":
    case "Export selection":
      return <ExportDialog m={m} />;
    case "Quick actions":
      return <CommandSearch m={m} />;
    case "Inspect CSS":
      return (
        <pre>
          {l &&
            [
              "width: " + l.w + "px;",
              "height: " + l.h + "px;",
              "color: " + l.color + ";",
              "opacity: " + (l.opacity ?? 100) / 100 + ";",
              "border-radius: " + (l.radius || 0) + "px;",
              "transform: rotate(" + (l.angle || 0) + "deg);",
            ].join("\n")}
        </pre>
      );
    case "Edit path":
      return (
        <div className="ds-box">
          <textarea
            className="ws-input ds-edit"
            value={m.field}
            onChange={(e) => m.input(e.target.value)}
          />
          <Button
            onClick={() => {
              const path = m.field
                .trim()
                .split(/\s+/)
                .map((seg) => seg.split(",").map(Number));
              if (path.some((p) => p.length !== 2 || p.some((n) => !Number.isFinite(n))))
                return notify("Use x,y pairs separated by spaces.");
              m.patch({ path });
              m.open("");
            }}
          >
            Update path
          </Button>
        </div>
      );
    case "Go to page":
      return (
        <div className="ds-box">
          {m.pages.map((p, i) => (
            <Button
              key={p.id}
              onClick={() => {
                m.navigate(i);
                m.open("");
              }}
            >
              {i + 1}. {p.name}
            </Button>
          ))}
        </div>
      );
    case "Preflight": {
      const issues = preflight(m.pages);
      return (
        <div className="ds-box">
          {!issues.length && <p>No overset text, missing placements or off-page objects.</p>}
          {issues.map(({ item, page, reason }) => (
            <Button
              key={item.id}
              onClick={() => {
                m.navigate(m.pages.indexOf(page));
                m.focus(item);
                m.open("");
              }}
            >
              {page.name} · {item.name} · {reason}
            </Button>
          ))}
        </div>
      );
    }
    default:
      return null;
  }
}
export function Effects({ m }: { m: Editor }) {
  const l = m.selected;
  if (!l) return null;
  const defaultBlend = l.blend || "normal";
  return (
    <div className="ds-box">
      <b>Appearance</b>
      <select
        className="ws-input"
        aria-label="Blend mode"
        value={defaultBlend}
        onChange={(e) => m.patch({ blend: e.target.value })}
      >
        {[
          "normal",
          "multiply",
          "darken",
          "lighten",
          "overlay",
          "screen",
          "color-dodge",
          "color-burn",
          "soft-light",
          "hard-light",
          "difference",
          "exclusion",
          "hue",
          "saturation",
          "color",
          "luminosity",
        ].map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <label>
        Fill
        <select
          aria-label="Fill"
          className="ws-input"
          value={l.gradient || "Solid"}
          onChange={(e) => m.patch({ gradient: e.target.value })}
        >
          {["Solid", "Linear", "Radial"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {l.gradient && l.gradient !== "Solid" && (
        <input
          type="color"
          aria-label="Second color"
          value={l.secondary || "#ffffff"}
          onChange={(e) => m.patch({ secondary: e.target.value })}
        />
      )}
      <div className="ds-heading">
        <b>Stroke</b>
        <Tool
          icon={l.stroke ? Eye : Plus}
          label="Toggle stroke"
          onClick={() =>
            m.patch({
              stroke: l.stroke ? undefined : "#111111",
              strokeWidth: l.stroke ? undefined : 1,
            })
          }
        />
      </div>
      {l.stroke && (
        <div className="ds-heading">
          <input
            type="color"
            aria-label="Stroke color"
            value={l.stroke}
            onChange={(e) => m.patch({ stroke: e.target.value })}
          />
          <input
            type="number"
            min={0}
            className="ws-input"
            aria-label="Stroke width"
            value={l.strokeWidth || 0}
            onChange={(e) => m.patch({ strokeWidth: +e.target.value })}
          />
        </div>
      )}
      <label>
        <input
          type="checkbox"
          checked={!!l.shadow}
          onChange={(e) => m.patch({ shadow: e.target.checked })}
        />
        Drop shadow
      </label>
      <Button onClick={() => m.open("Export selection")}>Export selection…</Button>
      <Button onClick={() => m.action("Create component")}>Create component</Button>
      <Button onClick={() => m.open("Inspect CSS")}>Inspect CSS</Button>
    </div>
  );
}
