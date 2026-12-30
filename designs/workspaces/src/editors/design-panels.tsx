import { useState } from "react";
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  File,
  Hash,
  Layers,
  Lock,
  Menu as More,
  PanelRight,
  Play,
  Plus,
  Search,
  Trash2,
  Type,
  Unlock,
  X,
} from "lucide-react";
import { Button, Tool, Menu, Modal, notify } from "../ui";
import { inks, inkNames, templates, type Layer } from "./design-data";
import { StudioMenu, ToolsDialog, Effects } from "./design-extras";
import { preflight, viewCommands } from "./design-operations";
import type { Editor } from "./design-model";

export function SelectBar({
  tabs,
  value,
  active,
}: {
  tabs: string[];
  value: string;
  active: (t: string) => void;
}) {
  return (
    <div className="ds-tabs">
      {tabs.map((t) => (
        <button key={t} aria-pressed={t === value} onClick={() => active(t)}>
          {t}
        </button>
      ))}
    </div>
  );
}
export function Chat({
  topic,
  suggestions,
  selected,
  apply,
  site = false,
  editorial = false,
}: {
  topic: string;
  suggestions: string[];
  selected: string;
  apply: (cmd: string) => void;
  site?: boolean;
  editorial?: boolean;
}) {
  const [text, enter] = useState("");
  const [proposal, propose] = useState("");
  function ask(cmd: string) {
    propose(cmd);
    enter("");
  }
  return (
    <div className="ds-chat ws-column">
      <div className="ds-row ds-muted">{topic}</div>
      <div className="ds-chat-body ws-scroll">
        {!site && (
          <div className="ds-bubble">
            {editorial ? "Create a design journal for the team." : "Help me refine this design."}
          </div>
        )}
        <p>
          {site
            ? "Select an element to adjust the text, spacing or layout."
            : editorial
              ? "Shape the story and set the pace of each spread."
              : "Choose a layer to adjust its corners, copy or position. You can review the edit before applying it."}
        </p>
        {editorial && <p className="ds-muted">Select a text frame to try a change.</p>}
        {proposal && (
          <div className="ds-proposal">
            <strong>{selected || "Select a layer"}</strong>
            <p>{proposal}</p>
            <Button onClick={() => propose("")}>Cancel</Button>{" "}
            <Button
              variant="primary"
              disabled={!selected}
              onClick={() => {
                apply(proposal);
                propose("");
              }}
            >
              Apply
            </Button>
          </div>
        )}
      </div>
      <div className="ds-suggestions">
        {suggestions.map((s) => (
          <Button key={s} onClick={() => ask(s)}>
            {s}
          </Button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(text);
        }}
      >
        <textarea
          value={text}
          onChange={(e) => enter(e.target.value)}
          placeholder={
            editorial
              ? "Describe a change…"
              : site
                ? "Describe a website edit…"
                : "What would you change?"
          }
        />
        <div>
          <span>{selected || (editorial ? "Select a text frame" : "Select a layer")}</span>
          <button aria-label="Send message" disabled={!text.trim()}>
            <ArrowUp size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
export function LayerTree({ m, layers }: { m: Editor; layers: Layer[] }) {
  return (
    <>
      {layers
        .filter(
          (l) =>
            !m.studio || (l.kind !== "Comment" && (l.kind !== "Text" || !l.name.includes(" · "))),
        )
        .toReversed()
        .map((l) => {
          const show = m.expanded.includes(l.id);
          const Icon = l.kind === "Text" ? Type : Hash;
          return (
            <div key={l.id} className="ds-branch">
              <div
                className={"ds-layer " + (m.selection.includes(l) ? "is-on" : "")}
                title={l.name}
              >
                {!!l.children?.length && (
                  <Tool
                    icon={show ? ChevronDown : ChevronRight}
                    label={"Expand " + l.name}
                    onClick={() =>
                      m.expand(show ? m.expanded.filter((v) => v !== l.id) : [...m.expanded, l.id])
                    }
                  />
                )}
                <Icon size={13} className="ds-muted" />
                <button
                  className="ds-name"
                  onClick={(e) => (e.shiftKey ? m.toggle(l) : m.focus(l))}
                >
                  {l.name}
                </button>
                <div className={"ds-hover " + (l.hidden || l.locked ? "ds-forced" : "")}>
                  <Tool
                    icon={l.locked ? Lock : Unlock}
                    label={l.locked ? "Unlock" : "Lock"}
                    onClick={() => m.patch({ locked: !l.locked }, l)}
                  />
                  <Tool
                    icon={l.hidden ? EyeOff : Eye}
                    label={l.hidden ? "Show" : "Hide"}
                    onClick={() => m.patch({ hidden: !l.hidden }, l)}
                  />
                </div>
              </div>
              {show && l.children && <LayerTree layers={l.children} m={m} />}
            </div>
          );
        })}
    </>
  );
}
export function LayersPanel({ m }: { m: Editor }) {
  const [files, expand] = useState(true);
  const [search, showSearch] = useState(false);
  const { studio, query, find } = m;
  const matches = query
    ? m.layers.filter((l) => l.name.toLowerCase().includes(query.toLowerCase()))
    : m.page.layers;
  return (
    <aside className="ds-left ds-pane ws-column">
      <div className="ds-row">
        {studio ? (
          <>
            <StudioMenu m={m} />
            <button className="ds-name" onClick={() => m.action("Rename")}>
              {m.title}
            </button>
          </>
        ) : (
          <>
            <b>Design file</b>
            <span className="ws-spacer" />
            <Tool
              icon={Search}
              label="Search layers"
              onClick={() => {
                showSearch(!search);
                find("");
              }}
            />
          </>
        )}
        <Tool className="ds-mobile" icon={X} label="Close layers" onClick={() => m.side(false)} />
      </div>
      <div className="ds-row">
        <SelectBar
          tabs={[studio ? "File" : "Layers", "Assets"]}
          value={m.leftTab}
          active={m.leftMode}
        />
        <span className="ws-spacer" />
        {!studio && (
          <Tool label="Collapse layers" icon={ChevronDown} onClick={() => m.expand([])} />
        )}
      </div>
      {search && (
        <input
          placeholder="Find a layer…"
          className="ws-input"
          value={query}
          onChange={(e) => find(e.target.value)}
        />
      )}
      {m.leftTab === "Assets" ? (
        <Assets m={m} />
      ) : (
        <div className="ws-scroll">
          <div className="ds-list">
            <div className="ds-heading">
              <button onClick={() => expand(!files)}>
                Pages <ChevronDown size={11} />
              </button>
              <Tool icon={Plus} label="Add page" onClick={() => m.addPage()} />
            </div>
            {files &&
              m.pages.map((p, i) => (
                <div key={p.id} className={"ds-layer ds-pager " + (i === m.index ? "is-on" : "")}>
                  <button className="ds-name" onClick={() => m.navigate(i)}>
                    {!studio ? <File size={14} /> : i === m.index ? <Check size={12} /> : <span />}
                    {p.name}
                  </button>
                  {
                    <div className="ds-hover">
                      <Menu
                        trigger={<More size={12} />}
                        label={p.name + " options"}
                        items={["Rename", "Duplicate page", "Delete page"].map((name) => ({
                          label: name,
                          disabled: name === "Delete page" && m.pages.length === 1,
                          onClick: () => m.pageAction(name, i),
                        }))}
                      />
                    </div>
                  }
                </div>
              ))}
          </div>
          <div className="ds-list">
            <div className="ds-heading">
              Layers<span className="ds-muted">{!studio && m.layers.length}</span>
            </div>
            <LayerTree layers={matches} m={m} />
          </div>
        </div>
      )}
    </aside>
  );
}
function Assets({ m }: { m: Editor }) {
  return (
    <div className="ds-box ws-scroll">
      <b>Components</b>
      {m.layers
        .filter((l) => l.component)
        .map((l) => (
          <Button
            key={l.id}
            onClick={() => {
              m.focus(l);
              m.switchTab("Design");
            }}
          >
            {l.name}
          </Button>
        ))}
      <div className="ds-assets">
        {["Button", "Card", "Badge", "Text", "Ellipse", "Line", "Frame", "Rectangle"].map((k) => (
          <Button key={k} onClick={() => m.add(k)}>
            {k}
          </Button>
        ))}
      </div>
      <Button onClick={() => m.file.current?.click()}>Place image</Button>
    </div>
  );
}
function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="ds-field">
      {label}
      <input
        type="number"
        className="ws-input"
        aria-label={label}
        value={Math.round(value * 100) / 100}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}
export function Swatches({ m }: { m: Editor }) {
  return (
    <div className="ds-box">
      <b>Color styles</b>
      {m.state.styles.map((c) => {
        const n = inkNames[inks.indexOf(c)] || c;
        return (
          <div key={c} className="ds-layer">
            <button
              className="ds-name"
              onClick={() => {
                if (m.selected) m.patch({ color: c });
                else m.update({ fill: c });
                m.tint(c);
              }}
            >
              <i style={{ background: c }} />
              Brand/{n}
            </button>
            <div className="ds-hover">
              <Tool
                label={"Delete Brand/" + n}
                icon={X}
                onClick={() => m.set({ ...m.state, styles: m.state.styles.filter((k) => k !== c) })}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
function Props({ m }: { m: Editor }) {
  const l = m.selected;
  if (!l && m.ui)
    return (
      <div className="ds-box">
        <b>Page</b>
        <p>Select a layer to edit its properties.</p>
        <Button onClick={() => m.add("Frame")}>Add a frame</Button>
        <Button onClick={() => m.open("Variables")}>Design tokens</Button>
      </div>
    );
  if (!l)
    return (
      <>
        <div className="ds-box">
          <b>Page</b>
          <label className="ds-color">
            <input
              type="color"
              aria-label="Page background"
              value={m.page.fill}
              onChange={(e) => m.update({ fill: e.target.value })}
            />
            {m.page.fill.slice(1).toUpperCase()}
            <span className="ws-spacer" />
            100%
          </label>
        </div>
        <div className="ds-box">
          <div className="ds-heading">
            <b>Variables</b>
            <Tool label="Open variables" icon={Layers} onClick={() => m.open("Variables")} />
          </div>
          <Button onClick={() => m.open("Variables")}>
            {m.state.styles.length + 2} variables in 2 collections
          </Button>
        </div>
        <Swatches m={m} />
        <div className="ds-box">
          <b>Text styles</b>
          {m.state.typography.map((n) => (
            <div key={n} className="ds-layer">
              <Type size={13} />
              {n}
              <span className="ws-spacer" />
              <span className="ds-muted">
                {
                  (
                    {
                      Display: "76/80",
                      Heading: "19/Auto",
                      Body: "15/23",
                      Caption: "12/Auto",
                    } as Record<string, string>
                  )[n]
                }
              </span>
              <div className="ds-hover">
                <Tool
                  icon={X}
                  label={"Delete " + n}
                  onClick={() =>
                    m.set({ ...m.state, typography: m.state.typography.filter((k) => k !== n) })
                  }
                />
              </div>
            </div>
          ))}
        </div>
        {m.state.shadow && (
          <div className="ds-box">
            <b>Effect styles</b>
            <div className="ds-layer">
              <Layers size={14} /> Card shadow
              <div className="ds-hover">
                <Tool
                  label="Delete Card shadow"
                  icon={X}
                  onClick={() => m.set({ ...m.state, shadow: false })}
                />
              </div>
            </div>
          </div>
        )}
        <div className="ds-box">
          <b>Export</b>
          <Button onClick={() => m.open("Export")}>Export page</Button>
        </div>
      </>
    );
  return (
    <>
      <div className="ds-box">
        <div className="ds-heading">
          <b>{l.kind}</b>
          <Tool
            label="Lock"
            icon={l.locked ? Lock : Unlock}
            active={l.locked}
            onClick={() => m.action("Lock")}
          />
        </div>
        <input
          className="ws-input"
          value={l.name}
          aria-label="Layer name"
          onChange={(e) => m.patch({ name: e.target.value })}
        />
        <div className="ds-fields">
          <Field label="X" value={l.x} onChange={(n) => m.patch({ x: n })} />
          <Field label="Y" value={l.y} onChange={(n) => m.patch({ y: n })} />
          <Field label="W" value={l.w} onChange={(n) => m.patch({ w: Math.max(1, n) })} />
          <Field label="H" value={l.h} onChange={(n) => m.patch({ h: Math.max(1, n) })} />
          <Field label="Rotate" value={l.angle || 0} onChange={(n) => m.patch({ angle: n })} />
          <Field label="Radius" value={l.radius || 0} onChange={(n) => m.patch({ radius: n })} />
        </div>
        {l.kind === "Text" && (
          <>
            <textarea
              value={l.text}
              aria-label="Text content"
              onChange={(e) => m.patch({ text: e.target.value })}
              className="ws-input"
            />
            <Field
              label="Size"
              value={l.size || 14}
              onChange={(n) => m.patch({ size: Math.max(1, n) })}
            />
            <div className="ds-heading">
              <Button onClick={() => m.action("Bold")}>Bold</Button>
              <Button onClick={() => m.action("Italic")}>Italic</Button>
            </div>
          </>
        )}
        <label className="ds-color">
          <input
            type="color"
            aria-label="Fill color"
            value={l.color}
            onChange={(e) => m.patch({ color: e.target.value })}
          />
          Fill {l.color}
        </label>
        <label>
          Opacity{" "}
          <input
            type="range"
            min={0}
            max={100}
            value={l.opacity ?? 100}
            onChange={(e) => m.patch({ opacity: +e.target.value })}
          />
        </label>
        <div className="ds-heading">
          <Tool icon={Copy} label="Duplicate" onClick={() => m.action("Duplicate")} />
          <Menu trigger="Position" items={m.menu(["Bring to front", "Send to back", "Hide"])} />
          <Tool icon={Trash2} label="Delete" onClick={() => m.action("Delete")} />
        </div>
      </div>
      <Effects m={m} />
      <Swatches m={m} />
    </>
  );
}
export function Inspector({ m }: { m: Editor }) {
  const [prototype, toggle] = useState(false);
  const { studio, editorial } = m;
  const tabs = studio
    ? ["Design", "Prototype"]
    : editorial
      ? ["Properties", "Layers", "Links", "AI chat"]
      : ["Inspector", "AI chat"];
  const preview = studio ? m.tab === "Prototype" : prototype || m.tab === "Links";
  return (
    <aside className="ds-right ds-pane ws-column">
      {studio && (
        <div className="ds-row">
          <span className="ds-user">Y</span>
          <span className="ws-spacer" />
          <Tool icon={Play} label="Present" onClick={() => m.display(true)} />
          <Menu
            label="Zoom and view options"
            trigger={
              <>
                {Math.round((m.fit * m.zoom) / 100)}%<ChevronDown size={13} />
              </>
            }
            items={m.menu(viewCommands)}
          />
        </div>
      )}
      <div className="ds-row">
        <SelectBar tabs={tabs} value={m.tab} active={m.switchTab} />
        <Tool
          className="ds-mobile"
          label="Close inspector"
          icon={PanelRight}
          onClick={() => m.show(false)}
        />
      </div>
      {m.tab === "AI chat" ? (
        <Chat
          topic={editorial ? m.title : "Current design"}
          editorial={editorial}
          selected={m.selected?.name || ""}
          apply={m.applySuggestion}
          suggestions={
            editorial ? ["Balance columns", "Make heading bold"] : ["12px corners", "24px spacing"]
          }
        />
      ) : (
        <div className="ws-scroll">
          {m.ui && (
            <div className="ds-row">
              <SelectBar
                tabs={["Properties", "Prototype"]}
                value={prototype ? "Prototype" : "Properties"}
                active={(t) => toggle(t === "Prototype")}
              />
            </div>
          )}
          {m.tab === "Layers" ? (
            <LayerTree layers={m.page.layers} m={m} />
          ) : preview ? (
            <div className="ds-box">
              <b>Prototype</b>
              {m.selected ? (
                <>
                  <p>On click, open page</p>
                  <select
                    className="ws-input"
                    aria-label="Target page"
                    value={m.selected.link || ""}
                    onChange={(e) => m.patch({ link: e.target.value })}
                  >
                    <option value="">None</option>
                    {m.pages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <p>Select a layer to add a link.</p>
              )}
              <Button onClick={() => m.display(true)}>Preview</Button>
            </div>
          ) : (
            <Props m={m} />
          )}
        </div>
      )}
      {editorial && (
        <button className="ds-row" onClick={() => m.open("Preflight")}>
          {preflight(m.pages).length || "No"} errors · Preflight
        </button>
      )}
    </aside>
  );
}
export function SocialPanel({ m }: { m: Editor }) {
  const count = templates.filter(
    (t) =>
      t[0].toLowerCase().includes(m.query.toLowerCase()) &&
      (m.filter === "All categories" || t[4] === m.filter),
  );
  return (
    <aside className="ds-pane ds-social-panel ws-column">
      <div className="ds-row">
        <b>{m.tab}</b>
        <span className="ws-spacer" />
        <Tool icon={X} label="Close panel" onClick={() => m.side(false)} />
      </div>
      {m.tab === "Design" && (
        <div className="ds-box ws-scroll">
          <input
            placeholder="Search templates"
            type="search"
            value={m.query}
            onChange={(e) => m.find(e.target.value)}
            className="ws-input"
          />
          <div className="ds-heading">
            <b>Templates</b>
            <select
              aria-label="Template category"
              value={m.filter}
              onChange={(e) => m.category(e.target.value)}
            >
              {["All categories", "Campaigns", "Sales", "Social"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          <div className="ds-assets">
            {count.map((t) => (
              <button
                key={t[0]}
                aria-label={"Apply " + t[0] + " template"}
                onClick={() => m.applyTemplate(templates.indexOf(t))}
              >
                <div style={{ background: t[2], color: t[3] }}>
                  <b>{t[1]}</b>
                  <i style={{ background: t[3] }}>
                    <span />
                  </i>
                </div>
                {t[0]}
              </button>
            ))}
          </div>
          <Button onClick={() => m.addPage()}>
            <Plus size={15} />
            Blank design
          </Button>
        </div>
      )}
      {m.tab === "Elements" && <Assets m={m} />}
      {m.tab === "Text" && (
        <div className="ds-box">
          {["Add a heading", "Add a subtitle", "Add body text"].map((s, i) => (
            <Button key={s} style={{ fontSize: 20 - i * 4 }} onClick={() => m.add(s)}>
              {s}
            </Button>
          ))}
        </div>
      )}
      {m.tab === "Brand" && <Swatches m={m} />}
      {m.tab === "Uploads" && (
        <div className="ds-box">
          <Button onClick={() => m.clickTool("Image")}>Upload image</Button>
        </div>
      )}
      {m.tab === "Draw" && (
        <div className="ds-box">
          <input
            type="color"
            aria-label="Brush color"
            value={m.color}
            onChange={(e) => m.tint(e.target.value)}
          />
          <label>
            Brush size{" "}
            <input
              type="range"
              aria-label="Brush size"
              value={m.brush}
              min={1}
              max={40}
              onChange={(e) => m.penSize(+e.target.value)}
            />
          </label>
          <Button onClick={() => m.pick(m.tool === "Pen" ? "Move" : "Pen")}>
            {m.tool === "Pen" ? "Finish drawing" : "Start drawing"}
          </Button>
        </div>
      )}
      {m.tab === "Projects" && (
        <div className="ds-box">
          {m.pages.map((p, i) => (
            <Button key={p.id} onClick={() => m.navigate(i)}>
              {p.name}
            </Button>
          ))}
          <Button onClick={() => m.action("Project JSON")}>Download project</Button>
        </div>
      )}
      {m.tab === "Layers" && (
        <div className="ws-scroll">
          <LayerTree m={m} layers={m.page.layers} />
          <Props m={m} />
        </div>
      )}
    </aside>
  );
}
export function Dialogs({ m }: { m: Editor }) {
  const mode = m.modal;
  const close = () => m.open("");
  const text = ["Rename layer", "Edit text", "Rename", "Rename page", "Notes"].includes(mode);
  function commit() {
    if (mode === "Rename") m.set({ ...m.state, title: m.field });
    else if (mode === "Rename page")
      m.set({
        ...m.state,
        pages: m.pages.with(m.targetPage, { ...m.pages[m.targetPage], name: m.field }),
      });
    else if (mode === "Rename layer") m.patch({ name: m.field });
    else if (mode === "Notes") m.update({ notes: m.field });
    else m.patch({ text: m.field });
    close();
  }
  return (
    <Modal
      title={mode}
      open={!!mode}
      onClose={close}
      footer={
        text ? (
          <>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" onClick={commit}>
              Save
            </Button>
          </>
        ) : undefined
      }
    >
      {text && (
        <textarea
          className="ws-input ds-edit"
          aria-label={mode}
          value={m.field}
          onChange={(e) => m.input(e.target.value)}
        />
      )}
      <ToolsDialog m={m} />
      {mode === "Variables" && (
        <>
          <Swatches m={m} />
          <div className="ds-box">
            <label>
              New color{" "}
              <input type="color" value={m.color} onChange={(e) => m.tint(e.target.value)} />
            </label>
            <Button
              disabled={m.state.styles.includes(m.color)}
              onClick={() => m.set({ ...m.state, styles: [...m.state.styles, m.color] })}
            >
              Add color
            </Button>
            <Field
              label="Spacing"
              value={m.state.spacing ?? 16}
              onChange={(spacing) => m.set({ ...m.state, spacing })}
            />
            <Field
              label="Radius"
              value={m.state.radius ?? 8}
              onChange={(radius) => m.set({ ...m.state, radius })}
            />
            {m.selected && (
              <Button onClick={() => m.patch({ radius: m.state.radius ?? 8 })}>Apply radius</Button>
            )}
          </div>
        </>
      )}
      {mode === "Keyboard shortcuts" && (
        <p>
          V Move · R Rectangle · T Text · F Frame · P Pen · E Ellipse · C Comment · H Hand · Z Zoom.
          Arrow keys move a selection. Double-click to edit text. Press Escape to exit.
        </p>
      )}
      {mode === "Share" && (
        <div className="ds-box">
          <p>Share a copy of this local design.</p>
          <Button
            onClick={() => {
              m.action("Project JSON");
              close();
            }}
          >
            Download editable design
          </Button>
          <Button
            onClick={() => {
              void navigator.clipboard.writeText(location.href).then(
                () => notify("Local workspace address copied"),
                () => notify("Clipboard unavailable"),
              );
              close();
            }}
          >
            Copy local address
          </Button>
        </div>
      )}
      {mode === "Transparency" && (
        <label>
          Opacity {m.selected?.opacity ?? 100}%{" "}
          <input
            type="range"
            min={0}
            max={100}
            value={m.selected?.opacity ?? 100}
            onChange={(e) => m.patch({ opacity: +e.target.value })}
          />
        </label>
      )}
      {mode === "Rendering information" && (
        <p>
          {m.page.w} × {m.page.h} · SVG · {m.layers.length} layers · {m.page.seconds}s
        </p>
      )}
      {mode === "Page overview" && (
        <div className="ds-box">
          {m.pages.map((p, i) => (
            <Button
              key={p.id}
              onClick={() => {
                m.navigate(i);
                close();
              }}
            >
              {i + 1}. {p.name}
            </Button>
          ))}
        </div>
      )}
    </Modal>
  );
}
