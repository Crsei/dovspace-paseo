import { useState } from "react";
import {
  AlignHorizontalDistributeCenter,
  AlignVerticalDistributeCenter,
  AlignStartHorizontal,
  AlignEndHorizontal,
  AlignStartVertical,
  AlignEndVertical,
  ArrowDownUp,
  ArrowUp,
  ArrowUpToLine,
  ArrowDownToLine,
  ChevronDown,
  ChevronRight,
  Copy,
  Ellipsis,
  Eye,
  EyeOff,
  FileImage,
  FlipHorizontal,
  FlipVertical,
  FolderClosed,
  FolderOpen,
  FolderPlus,
  Lock,
  Plus,
  RotateCw,
  Search,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { Button, Menu, Modal, Tool, notify } from "../ui";
import type { CanvasModel } from "./drawing-engine";
import { operations } from "./drawing-files";
import { piece, type Piece, type Sheet } from "./drawing-model";

export function Align({ m }: { m: CanvasModel }) {
  const labels = ["left", "horizontal centers", "right", "top", "vertical centers", "bottom"];
  return (
    <div className="dw-line">
      {[
        AlignStartVertical,
        AlignHorizontalDistributeCenter,
        AlignEndVertical,
        AlignStartHorizontal,
        AlignVerticalDistributeCenter,
        AlignEndHorizontal,
      ].map((icon, i) => (
        <Tool
          key={labels[i]}
          icon={icon}
          label={"Align " + labels[i] + " to artboard"}
          onClick={() => m.align(i)}
        />
      ))}
    </div>
  );
}
export function Numeric({
  m,
  field,
  title,
  unit = "pt",
}: {
  m: CanvasModel;
  field: "x" | "y" | "w" | "h" | "rotation" | "font" | "opacity" | "weight";
  title: string;
  unit?: string;
}) {
  const p = m.chosen;
  if (!p) return null;
  const factor = m.illustration && field.length === 1 ? 1 / 0.58 : 1;
  const value =
    (p[field] -
      (m.illustration && field === "x" ? 155 : m.illustration && field === "y" ? 38 : 0)) *
    factor;
  return (
    <label className="dw-num">
      <span>{title}</span>
      <div>
        <input
          aria-label={title}
          type="number"
          value={Math.round(value * 100) / 100}
          step={1}
          onChange={(e) => {
            let next = Number(e.target.value) / factor;
            if (field === "opacity") next = Math.max(0, Math.min(next, 100));
            if (field === "font" || field === "weight") next = Math.max(1, next);
            m.patch({ [field]: next + p[field] - value / factor });
          }}
        />
        {unit}
      </div>
    </label>
  );
}
export function Paint({ m, field }: { m: CanvasModel; field: "fill" | "stroke" }) {
  const p = m.chosen;
  const color = p?.[field] || m.fill;
  const label = field === "fill" ? "Fill" : "Stroke";
  const grad = field === "fill" && p?.gradient;
  return (
    <label className="dw-paint">
      <span>{label}</span>
      <div>
        <i
          style={{
            background: grad
              ? "linear-gradient(120deg," + grad.join(",") + ")"
              : color === "none"
                ? "linear-gradient(135deg,#fff 46%,red 48%,red 52%,#fff 54%)"
                : color,
          }}
        />
        <input
          aria-label={label}
          type="color"
          value={color === "none" ? "#ffffff" : color}
          onChange={(e) => {
            m.setFill(e.target.value);
            if (p)
              m.patch(
                field === "fill"
                  ? { fill: e.target.value, gradient: undefined }
                  : { stroke: e.target.value },
              );
          }}
        />
        {grad ? "Linear gradient" : color === "none" ? "None" : color}
      </div>
    </label>
  );
}
const axes = ["x", "y", "w", "h"] as const;
export function Geometry({ m }: { m: CanvasModel }) {
  return (
    <>
      {axes.map((f) => (
        <Numeric m={m} key={f} title={f.toUpperCase()} field={f} />
      ))}
    </>
  );
}
function Appearance({ m }: { m: CanvasModel }) {
  const p = m.chosen!;
  const grad = p.gradient;
  const positions =
    grad?.map((_, i) => p.locations?.[i] ?? Math.round((100 * i) / (grad.length - 1))) || [];
  const opacity = grad?.map((_, i) => p.alphas?.[i] ?? 100) || [];
  return (
    <>
      <section>
        <div className="dw-line">
          <b>Transform</b>
          <span className="ws-spacer" />
          <Tool
            icon={RotateCw}
            label="Rotate 90° clockwise"
            onClick={() => m.command("Rotate 90°")}
          />
          <Tool
            icon={FlipHorizontal}
            label="Flip horizontal"
            onClick={() => m.command("Flip horizontal")}
          />
          <Tool
            icon={FlipVertical}
            label="Flip vertical"
            onClick={() => m.command("Flip vertical")}
          />
        </div>
        <div className="dw-grid">
          <Geometry m={m} />
        </div>
        <div className="dw-line">
          <Numeric m={m} title="Rotation" field="rotation" unit="°" />
          <Numeric m={m} title="Weight" field="weight" />
        </div>
      </section>
      <section>
        <div className="dw-line">
          <b>Appearance</b>
          <span className="ws-spacer" />
          <Tool
            icon={Plus}
            label="Add gradient"
            onClick={() =>
              m.patch({
                gradient: [p.fill === "" || p.fill === "none" ? "#fb8561" : p.fill, "#993e25"],
              })
            }
          />
        </div>
        <div className="dw-line">
          <Paint m={m} field="fill" />
          <Tool
            icon={Trash2}
            label="Remove fill"
            onClick={() => m.patch({ fill: "none", gradient: undefined })}
          />
          <Paint m={m} field="stroke" />
        </div>
        {grad && (
          <div className="dw-grad">
            <div className="dw-line">
              <span>Linear stops</span>
              <span className="ws-spacer" />
              <Tool
                label="Reverse gradient"
                icon={ArrowDownUp}
                onClick={() =>
                  m.patch({
                    gradient: grad.toReversed(),
                    locations: positions.toReversed().map((v) => 100 - v),
                    alphas: opacity.toReversed(),
                  })
                }
              />
              <Tool
                label="Add stop"
                icon={Plus}
                onClick={() =>
                  m.patch({
                    gradient: [...grad, "#ec6b32"],
                    locations: undefined,
                    alphas: [...opacity, 100],
                  })
                }
              />
            </div>
            <div
              className="dw-strip"
              style={{ background: "linear-gradient(90deg," + grad.join(",") + ")" }}
            />
            {grad.map((c, i) => (
              <div className="dw-line" key={i.toString() + "-stop"}>
                <input
                  type="color"
                  aria-label={"Stop " + (i + 1)}
                  value={c}
                  onChange={(e) =>
                    m.patch({ gradient: grad.map((v, j) => (i === j ? e.target.value : v)) })
                  }
                />
                <input
                  type="number"
                  aria-label={"Stop " + (i + 1) + " location"}
                  min={0}
                  max={100}
                  value={positions[i]}
                  onChange={(e) =>
                    m.patch({
                      locations: positions.with(
                        i,
                        Math.max(
                          positions[i - 1] ?? 0,
                          Math.min(positions[i + 1] ?? 100, +e.target.value),
                        ),
                      ),
                    })
                  }
                />
                %
                <input
                  type="number"
                  aria-label={"Stop " + (i + 1) + " opacity"}
                  min={0}
                  max={100}
                  value={opacity[i]}
                  onChange={(e) =>
                    m.patch({
                      alphas: opacity.with(i, Math.max(0, Math.min(100, +e.target.value))),
                    })
                  }
                />
                %
                <Tool
                  icon={Trash2}
                  label={"Remove stop " + (i + 1)}
                  onClick={() =>
                    m.patch({
                      gradient: grad.length > 2 ? grad.filter((_, j) => i !== j) : undefined,
                      locations: positions.filter((_, j) => i !== j),
                      alphas: opacity.filter((_, j) => i !== j),
                    })
                  }
                />
              </div>
            ))}
            <p>Drag the Gradient tool across a shape to turn the fill.</p>
          </div>
        )}
        <div className="dw-line">
          {["Drop shadow", "Outer glow", "Blur"].map((name) => (
            <Button
              key={name}
              variant={p.fx === name ? "primary" : "outline"}
              onClick={() => m.command(name)}
            >
              + {name}
            </Button>
          ))}
        </div>
        <Numeric m={m} title="Opacity" field="opacity" unit="%" />
        <label className="dw-line">
          Blending
          <select
            className="ws-input"
            value={p.blend || "normal"}
            onChange={(e) => m.patch({ blend: e.target.value as Piece["blend"] })}
          >
            {["normal", "multiply", "screen", "overlay"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </section>
      {p.text && (
        <section>
          <b>Content</b>
          <input
            className="ws-input"
            value={p.text}
            onChange={(e) => m.patch({ text: e.target.value })}
          />
          <Numeric m={m} title="Font size" field="font" />
        </section>
      )}
      <section>
        <b>Align to Artboard</b>
        <Align m={m} />
      </section>
    </>
  );
}
function Assistant({ m }: { m: CanvasModel }) {
  const [value, ask] = useState("");
  const chosen = m.chosen;
  function respond(request: string) {
    if (!chosen) {
      const item = m.nodes.find((n) => n.kind === "Contour") || m.nodes.find((n) => !n.locked);
      if (!item) return notify("Draw a shape first");
      m.select([item.id]);
    }
    const color = request.match(/#[0-9a-f]{6}/i)?.[0];
    if (color) m.preview({ fill: color, gradient: undefined });
    else if (/rotate/i.test(request))
      m.preview({ rotation: (chosen?.rotation || 0) + Number(request.match(/-?\d+/)?.[0] || 15) });
    else if (/gradient/i.test(request)) m.preview({ gradient: ["#ffbe86", "#e84431"] });
    else if (/text/i.test(request) && chosen?.kind === "Text")
      m.preview({ text: request.split(":").at(-1)?.trim() });
    else notify("Try “Rotate 30 degrees”, “gradient” or a colour like #f47238.");
    ask("");
  }
  return (
    <div className="dw-ai ws-column">
      <div>{chosen?.text || chosen?.kind || "Current artboard"}</div>
      <p>
        Preview a fill, gradient or rotation on your artwork. Select a text layer to change its
        wording.
      </p>
      {["Apply a gradient", "Rotate 15 degrees", "Set fill to #171717"].map((t) => (
        <Button key={t} variant="ghost" onClick={() => respond(t)}>
          {t}
        </Button>
      ))}
      {m.feedback && (
        <section>
          <p>Previewing changes to {chosen?.text || chosen?.kind}</p>
          <Button
            variant="primary"
            onClick={() => {
              m.patch(m.feedback!);
              m.preview(undefined);
            }}
          >
            Apply
          </Button>{" "}
          <Button onClick={() => m.preview(undefined)}>Cancel</Button>
        </section>
      )}
      <span className="ws-spacer" />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          respond(value);
        }}
      >
        <textarea
          value={value}
          placeholder="Ask about your artwork…"
          onChange={(e) => ask(e.target.value)}
        />
        <div className="dw-line">
          {m.selected.length} selected
          <span className="ws-spacer" />
          <Button
            type="submit"
            aria-label="Send message"
            variant="primary"
            disabled={!value.trim()}
          >
            <ArrowUp size={15} />
          </Button>
        </div>
      </form>
    </div>
  );
}
function LayerList({ m }: { m: CanvasModel }) {
  const [search, filter] = useState("");
  return (
    <section>
      <div className="dw-line">
        <input
          className="ws-input"
          placeholder="Find layer"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        <Tool
          label="New layer"
          icon={Plus}
          onClick={() =>
            m.add(piece("Rectangle", m.artboard?.x || 0, m.artboard?.y || 0, 100, 80, m.fill))
          }
        />
      </div>
      {m.nodes
        .toReversed()
        .filter((n) => (n.text + " " + n.kind).toLowerCase().includes(search.toLowerCase()))
        .map((n) => (
          <div
            className={"dw-line dw-layer " + (m.selected.includes(n.id) ? "dw-active" : "")}
            key={n.id}
          >
            <Tool
              icon={n.hidden ? EyeOff : Eye}
              label={"Toggle visibility " + n.kind}
              onClick={() => m.patch({ hidden: !n.hidden }, [n.id])}
            />
            <button
              type="button"
              onClick={(e) =>
                m.select(
                  e.shiftKey
                    ? m.selected.includes(n.id)
                      ? m.selected.filter((id) => id !== n.id)
                      : [n.id, ...m.selected]
                    : [n.id],
                )
              }
            >
              {n.text || n.kind}
            </button>
            <Tool
              icon={n.locked ? Lock : Unlock}
              label={n.locked ? "Unlock layer" : "Lock layer"}
              onClick={() => m.patch({ locked: !n.locked }, [n.id])}
            />
          </div>
        ))}
    </section>
  );
}
export function Panel({ m }: { m: CanvasModel }) {
  const { panel, vector, illustration, chosen } = m;
  if (!panel || panel === "Style") return null;
  const tabs = illustration
    ? ["Properties", "Layers", "Artboards", "Libraries"]
    : vector
      ? ["Inspector", "Layers", "History", "AI chat"]
      : ["Layers", "Properties"];
  return (
    <aside className={"dw-panel ws-column " + (vector ? "dw-wide" : "")}>
      <div className="dw-line dw-tabs">
        {tabs.map((t) => (
          <button type="button" key={t} aria-pressed={t === panel} onClick={() => m.show(t)}>
            {t}
          </button>
        ))}
        <Tool icon={X} label="Close panels" onClick={() => m.show("")} />
      </div>
      {panel === "AI chat" ? (
        <Assistant m={m} />
      ) : (
        <div className="ws-scroll">
          {panel === "Layers" && <LayerList m={m} />}
          {panel === "Pathfinder" && (
            <section>
              <b>Pathfinder</b>
              <p>Hold Shift to select overlapping shapes.</p>
              <div className="dw-grid">
                {operations.map((op) => (
                  <Button key={op} disabled={m.selected.length < 2} onClick={() => m.command(op)}>
                    {op}
                  </Button>
                ))}
              </div>
            </section>
          )}
          {panel === "History" && (
            <section>
              <b>History</b>
              {m.s.events.map((v, i) => (
                <p key={v + i.toString()}>{v}</p>
              ))}
              <div className="dw-line">
                <Button disabled={!m.history.undo} onClick={m.history.undo}>
                  Undo
                </Button>
                <Button disabled={!m.history.redo} onClick={m.history.redo}>
                  Redo
                </Button>
              </div>
            </section>
          )}
          {(panel === "Inspector" || panel === "Properties") &&
            (chosen ? (
              <Appearance m={m} />
            ) : (
              <section>
                {m.artboard && (
                  <>
                    <b>Artboard</b>
                    <Button onClick={() => m.select([m.artboard!.id])}>
                      {m.artboard.text} · {m.artboard.w} × {m.artboard.h}
                    </Button>
                  </>
                )}
                <b>Select a layer to edit it</b>
                <Button onClick={() => m.show("Layers")}>Browse layers</Button>
              </section>
            ))}
          {panel === "Artboards" && (
            <section>
              {m.boards.map((p) => (
                <Button key={p.id} onClick={() => m.fitBoard(p)}>
                  {p.text}
                </Button>
              ))}
              <Button onClick={() => m.toolChange("Artboard")}>Draw artboard</Button>
            </section>
          )}
          {panel === "Libraries" && (
            <section>
              <b>Colour library</b>
              {["#f47838", "#10171a", "#ebd4bc", "#4b6550", "#a99fa4", "#ea9a98"].map((c) => (
                <Button
                  key={c}
                  onClick={() => {
                    m.setFill(c);
                    if (chosen) m.patch({ fill: c, gradient: undefined });
                  }}
                >
                  <i style={{ background: c, width: 18, height: 18 }} />
                  {c}
                </Button>
              ))}
              <Button onClick={() => m.file.current?.click()}>Import image</Button>
            </section>
          )}
        </div>
      )}
    </aside>
  );
}
export function StyleBar({ m }: { m: CanvasModel }) {
  const p = m.chosen;
  if (!p || m.panel !== "Style") return null;
  return (
    <div className="dw-style ws-toolbar">
      <Paint m={m} field="fill" />
      <Paint m={m} field="stroke" />
      <Tool
        icon={ArrowUpToLine}
        label="Bring to front"
        onClick={() => m.command("Bring to front")}
      />
      <Tool icon={ArrowDownToLine} label="Send to back" onClick={() => m.command("Send to back")} />
      <Tool icon={Copy} label="Duplicate" onClick={m.duplicate} />
      <Tool icon={Trash2} label="Delete" onClick={() => m.remove()} />
      <Button onClick={() => m.edit("Edit text", p.text, p.id)}>Edit text</Button>
      <Button onClick={() => m.show("Properties")}>Properties</Button>
    </div>
  );
}
export function Tree({ m }: { m: CanvasModel }) {
  const [query, search] = useState("");
  const [closed, collapse] = useState<string[]>([]);
  function row(b: Sheet) {
    return (
      <div key={b.id} className={"dw-line dw-row " + (m.board === b ? "dw-active" : "")}>
        <button type="button" onClick={() => m.switchSheet(b.id)}>
          <FileImage size={14} />
          {b.name}
        </button>
        <Menu
          trigger={<Ellipsis size={14} />}
          label={"Actions for " + b.name}
          items={[
            { label: "Rename", onClick: () => m.edit("Rename board", b.name, b.id) },
            {
              label: "Duplicate",
              onClick: () => m.edit("Duplicate board", b.name + " copy", b.id),
            },
            { label: "Move to folder", onClick: () => m.edit("Move board", b.group, b.id) },
            { label: "Move to trash", onClick: () => m.trash(b.id) },
          ]}
        />
      </div>
    );
  }
  const live = m.s.sheets.filter(
    (b) => !b.trash && b.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <aside className="dw-tree ws-column">
      <div className="dw-line">
        <b>Boards</b>
        <span className="ws-spacer" />
        <Tool label="New folder" icon={FolderPlus} onClick={() => m.edit("New folder")} />
        <Tool icon={Plus} label="New board" onClick={() => m.command("New board")} />
      </div>
      <label className="dw-line ws-input">
        <Search size={14} />
        <input placeholder="Search boards" value={query} onChange={(e) => search(e.target.value)} />
      </label>
      <div className="ws-scroll">
        {m.s.groups.map((g) => {
          const members = live.filter((b) => b.group === g);
          const open = !closed.includes(g);
          let parent = m.s.parents?.[g],
            depth = 0;
          while (parent && depth < m.s.groups.length) {
            if (closed.includes(parent) && !query) return null;
            depth++;
            parent = m.s.parents?.[parent];
          }
          if (query && !members.length) return null;
          return (
            <div key={g} style={{ paddingLeft: depth * 21 }}>
              <div className={"dw-line dw-row " + (m.group === g ? "dw-active" : "")}>
                <Tool
                  label={(open ? "Collapse " : "Expand ") + g}
                  icon={open ? ChevronDown : ChevronRight}
                  onClick={() => collapse(open ? [...closed, g] : closed.filter((n) => n !== g))}
                />
                <button type="button" onClick={() => m.folder(g)}>
                  {open ? <FolderOpen size={14} /> : <FolderClosed size={14} />}
                  {g}
                </button>
                <small>{members.length}</small>
                <Menu
                  trigger={<Ellipsis size={14} />}
                  label={"Actions for " + g}
                  items={[
                    {
                      label: "New folder",
                      onClick: () => {
                        m.folder(g);
                        m.edit("New folder");
                      },
                    },
                    { label: "Rename folder", onClick: () => m.edit("Rename folder", g, g) },
                    {
                      label: "New board",
                      onClick: () => {
                        m.folder(g);
                        m.command("New board");
                      },
                    },
                    {
                      label: "Delete empty folder",
                      disabled:
                        !!m.s.sheets.find((b) => b.group === g) ||
                        m.s.groups.some((v) => m.s.parents?.[v] === g),
                      onClick: () =>
                        m.event({ groups: m.s.groups.filter((n) => n !== g) }, "Delete folder"),
                    },
                  ]}
                />
              </div>
              {(open || query) && <div style={{ paddingLeft: 34 }}>{members.map(row)}</div>}
            </div>
          );
        })}
        {live.filter((b) => !b.group).map(row)}
      </div>
      <Button variant="ghost" onClick={() => m.open("Trash")}>
        <Trash2 size={15} />
        Trash
        <span className="ws-spacer" />
        {m.s.sheets.filter((b) => b.trash).length}
      </Button>
    </aside>
  );
}
export function Dialogs({ m, commands }: { m: CanvasModel; commands: string[] }) {
  const { dialog: d, board, value } = m;
  const [format, changeFormat] = useState("SVG"),
    [scope, changeScope] = useState(""),
    [embed, include] = useState(true);
  const form = [
    "New board",
    "Duplicate board",
    "Move board",
    "Edit text",
    "Rename board",
    "Rename folder",
    "New folder",
    "Clear board",
    "Reset example",
  ].includes(d);
  return (
    <Modal
      title={d}
      open={!!d}
      onClose={() => m.open("")}
      footer={
        form ? (
          <>
            <Button onClick={() => m.open("")}>Cancel</Button>
            <Button
              variant="primary"
              onClick={m.confirm}
              disabled={
                !value.trim() &&
                !["Move board", "Clear board", "Reset example", "Edit text"].includes(d)
              }
            >
              Apply
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="dw-dialog">
        {d === "Edit text" && (
          <textarea
            aria-label="Edit text"
            className="ws-input"
            value={value}
            onChange={(e) => m.input(e.target.value)}
          />
        )}
        {d === "Move board" && (
          <select className="ws-input" value={value} onChange={(e) => m.input(e.target.value)}>
            <option value="">Root</option>
            {m.s.groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        )}
        {[
          "New board",
          "Duplicate board",
          "New folder",
          "Rename folder",
          "Rename board",
          "Search commands",
        ].includes(d) && (
          <input
            className="ws-input"
            placeholder={d === "Search commands" ? "Search commands and tools" : "Name"}
            value={value}
            onChange={(e) => m.input(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && form && value.trim()) m.confirm();
            }}
          />
        )}
        {d === "Search commands" &&
          commands
            .filter((c) => c.toLowerCase().includes(value.toLowerCase()))
            .map((cmd) => (
              <Button variant="ghost" key={cmd} onClick={() => m.command(cmd)}>
                {cmd}
              </Button>
            ))}
        {d === "Background" && (
          <div className="dw-line">
            {["#ffffff", "#f8f9fa", "#fffce8", "#e9f2ff", "#e8faf0", "#22252a"].map(
              (background) => (
                <button
                  key={background}
                  type="button"
                  aria-label={background}
                  style={{
                    background,
                    width: 32,
                    height: 32,
                    border: "1px solid #888",
                    borderRadius: 5,
                  }}
                  onClick={() => {
                    m.event(
                      {
                        sheets: m.s.sheets.map((b) =>
                          b === board ? Object.assign({}, b, { background }) : b,
                        ),
                      },
                      "Background",
                    );
                    m.open("");
                  }}
                />
              ),
            )}
          </div>
        )}
        {d === "Export" && m.vector && (
          <>
            <label>
              Format
              <select
                className="ws-input"
                value={format}
                onChange={(e) => changeFormat(e.target.value)}
              >
                <option>SVG</option>
                <option>PNG</option>
                <option value="JSON">Editable document JSON</option>
              </select>
            </label>
            <label>
              Artboard
              <select
                className="ws-input"
                disabled={format === "JSON"}
                value={scope}
                onChange={(e) => changeScope(e.target.value)}
              >
                <option value="">Active artboard</option>
                {m.boards.map((n) => (
                  <option value={n.id} key={n.id}>
                    {n.text}
                  </option>
                ))}
                <option value="all">All artboards</option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={embed}
                disabled={format !== "SVG"}
                onChange={(e) => include(e.target.checked)}
              />{" "}
              Embed source
            </label>
            <Button
              variant="primary"
              onClick={() => {
                m.exportFile(format, scope, embed);
                m.open("");
              }}
            >
              Export artwork
            </Button>
          </>
        )}
        {d === "Export" &&
          !m.vector &&
          ["SVG", "PNG", "JSON"].map((f) => (
            <Button
              key={f}
              onClick={() => {
                m.exportFile(f);
                m.open("");
              }}
            >
              Download {f}
            </Button>
          ))}
        {d === "Trash" && (
          <>
            <p>Deleted boards</p>
            {m.s.sheets
              .filter((b) => b.trash)
              .map((b) => (
                <Button key={b.id} onClick={() => m.trash(b.id)}>
                  Restore {b.name}
                </Button>
              ))}
          </>
        )}
        {d === "Version history" && (
          <>
            <Button onClick={m.saveVersion}>Save current version</Button>
            {board.versions.map((v, i) => (
              <Button
                key={v.date + i.toString()}
                onClick={() => {
                  m.update(v.nodes, "Restore version");
                  m.open("");
                }}
              >
                Restore {v.date}
              </Button>
            ))}
          </>
        )}
        {["Clear board", "Reset example"].includes(d) && (
          <p>Replace the current artwork? You can use Undo to restore it.</p>
        )}
        {d === "Keyboard shortcuts" && (
          <p>
            V selects, T adds text, H pans. Shift-click to select several layers. Arrow keys move an
            object. Press Enter to edit text, Delete to remove, and Escape to cancel. Ctrl + D
            duplicates. Ctrl + Z undoes the last action.
          </p>
        )}
        {d === "Renderer diagnostics" && (
          <p>
            SVG · {m.nodes.length} objects · {m.zoom}% · {m.boards.length} artboards
          </p>
        )}
      </div>
    </Modal>
  );
}
