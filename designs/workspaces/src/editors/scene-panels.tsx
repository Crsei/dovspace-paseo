import { useEffect, useRef, useState } from "react";
import {
  Lock,
  LockOpen,
  ArrowUp,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  CloudRain,
  Copy,
  Eye,
  EyeOff,
  Flag,
  Folder,
  ImageUp,
  Mountain,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Waves,
} from "lucide-react";
import { Button, Menu, Tool } from "../ui";
import { type Editor } from "./scene-state";
import { identity, type Transform } from "./scene-view";
import { shapes, type Triple } from "./scene-models";
import { nodeGroups, presets, rainFields, rainValues, islandPalette } from "./scene-landscape";

export function Tabs({
  items,
  active,
  select,
}: {
  items: string[];
  active: string;
  select: (item: string) => void;
}) {
  return (
    <div className="sc-tabs">
      {items.map((item) => (
        <button
          key={item}
          type="button"
          aria-pressed={item === active}
          onClick={() => select(item)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
export function Field({
  label,
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const props = {
    min,
    max,
    step,
    value: Math.round(value * 1000) / 1000,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      onChange(Math.min(max, Math.max(min, Number(e.target.value)))),
  };
  return (
    <div className="sc-field">
      <span>{label}</span>
      <input type="range" aria-label={label} {...props} />
      <input className="ws-input" type="number" aria-label={label + " value"} {...props} />
    </div>
  );
}
function Color({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="sc-field">
      <span>{label}</span>
      <input
        className="sc-color"
        type="color"
        value={value}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
      />
      <input
        type="text"
        key={value}
        className="ws-input"
        aria-label={label + " hex"}
        defaultValue={value.toUpperCase()}
        onBlur={(e) => {
          if (/^#[a-f0-9]{6}$/i.test(e.target.value)) onChange(e.target.value);
        }}
      />
    </div>
  );
}
function Switch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      className="sc-toggle"
      role="switch"
      aria-checked={value}
      onClick={onChange}
    >
      {label}
      <span />
    </button>
  );
}
function Buttons({ m }: { m: Editor }) {
  return (
    <div className="sc-row">
      <Button disabled={!m.cursor} onClick={m.duplicate}>
        <Copy size={13} />
        Duplicate
      </Button>
      <Button disabled={!m.cursor} onClick={m.drop}>
        <Trash2 size={13} />
        Delete
      </Button>
    </div>
  );
}
function Stats({ items }: { items: Record<string, string | number> }) {
  return (
    <>
      {Object.entries(items).map(([key, value]) => (
        <div className="sc-field" key={key}>
          <span>{key}</span>
          {value}
        </div>
      ))}
    </>
  );
}
export function Objects({ m }: { m: Editor }) {
  const [query, search] = useState(""),
    [closed, collapse] = useState<string[]>([]);
  const wrap = useRef<HTMLDivElement>(null);
  const { labels, s, camera, arm, game, terrain } = m;
  useEffect(() => {
    if (arm || m.cursor)
      wrap.current?.querySelector("[aria-current=true]")?.scrollIntoView({ block: "nearest" });
  }, [arm, m.cursor, labels.length]);
  const expanded = (name: string) => !closed.includes(name);
  function toggle(name: string) {
    collapse(expanded(name) ? [...closed, name] : closed.filter((n) => n !== name));
  }
  function hidden(parent: string): boolean {
    if (query || !parent) return false;
    const next = labels.find((i) => i.name === parent);
    return !next || closed.includes(parent) || hidden(next.parent);
  }
  const fits = (name: string) => name.toLowerCase().includes(query.toLowerCase());
  const add = (
    <Menu
      label={game ? "Add actor" : "Add object"}
      trigger={<Plus size={15} />}
      items={m.available.map((kind) => ({ label: kind, onClick: () => m.create(kind) }))}
    />
  );
  const title = arm ? "Outliner" : camera ? "Scene objects" : "Objects";
  const placeholder = game
    ? "Search actors"
    : terrain
      ? "Search nodes"
      : arm
        ? "Search"
        : camera
          ? "Search objects"
          : "Find objects";
  return (
    <aside className="sc-left ws-column">
      <div className="sc-bar">
        {terrain || game ? (
          <Tabs
            items={game ? ["Outliner", "Place"] : ["Nodes", "Presets"]}
            active={m.library}
            select={m.tab}
          />
        ) : (
          <>
            {title}
            <span className="ws-spacer" />
            {camera ? <small>{labels.length}</small> : add}
          </>
        )}
      </div>
      <div className="sc-search">
        <label>
          <Search size={14} />
          <input
            type="search"
            placeholder={placeholder}
            aria-label={placeholder}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {game && add}
        {arm && (
          <Tool
            label={closed.length ? "Expand all" : "Collapse all"}
            icon={ChevronDown}
            onClick={() => collapse(closed.length ? [] : labels.map((l) => l.name))}
          />
        )}
      </div>
      {terrain && m.library === "Nodes" && (
        <p className="sc-tip">
          Click to add after <b>{m.node.name}</b>, or drag onto the graph.
        </p>
      )}
      <div className="ws-scroll" ref={wrap}>
        {terrain &&
          m.library === "Presets" &&
          Object.keys(presets)
            .filter(fits)
            .map((name) => (
              <button type="button" className="sc-node" key={name} onClick={() => m.preset(name)}>
                <Mountain size={16} />
                {name}
              </button>
            ))}
        {terrain &&
          m.library === "Nodes" &&
          Object.entries(nodeGroups).map(([section, list]) => (
            <div key={section}>
              <button type="button" className="sc-section" onClick={() => toggle(section)}>
                {expanded(section) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                {section}
                <span className="ws-spacer" />
                {list.length}
              </button>
              {expanded(section) &&
                list.filter(fits).map((name, i) => {
                  const Icon = section === "Erosion" ? CloudRain : i % 2 ? Waves : Mountain;
                  return (
                    <button
                      type="button"
                      aria-label={"Add " + name}
                      className="sc-node"
                      key={name}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("text/plain", name)}
                      onClick={() => m.addNode(name)}
                    >
                      <Icon size={16} color={section === "Shapes" ? "#e37922" : "#229cf4"} />
                      <span>
                        {name}
                        <small>
                          {nodeHelp[name] || "Adjust the " + name.toLowerCase() + " layer"}
                        </small>
                      </span>
                    </button>
                  );
                })}
            </div>
          ))}
        {game &&
          m.library === "Place" &&
          m.available.filter(fits).map((name) => (
            <button type="button" className="sc-node" key={name} onClick={() => m.create(name)}>
              <Box size={16} />
              {name}
            </button>
          ))}
        {!terrain &&
          m.library !== "Place" &&
          labels.map((item) => {
            const { name } = item,
              patch = s.edits[name] || {};
            if (!fits(patch.label || name) || hidden(item.parent)) return null;
            const folder = labels.some((p) => p.parent === name);
            const Icon = folder ? Folder : arm ? Circle : Box;
            const visible = patch.visible !== false;
            return (
              <div
                className="sc-object"
                key={name}
                aria-current={m.selection.includes(name)}
                style={{ paddingLeft: (camera ? 8 : 5) + item.depth * 12 }}
              >
                {folder && (
                  <button
                    type="button"
                    aria-label={(expanded(name) ? "Collapse " : "Expand ") + name}
                    onClick={() => toggle(name)}
                  >
                    {expanded(name) ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>
                )}
                <button
                  type="button"
                  className="sc-pick"
                  onClick={(event) => {
                    m.pick(name, event.shiftKey || event.ctrlKey || event.metaKey);
                    if (innerWidth < 1171) m.toggleLeft(false);
                  }}
                  onDoubleClick={() => m.v?.frameSelected()}
                >
                  <Icon
                    size={arm && !folder ? 10 : 14}
                    color={!folder && arm ? item.color : undefined}
                    fill={!folder && arm ? item.color : "none"}
                  />
                  <span>{patch.label || name}</span>
                </button>
                {!camera && (
                  <button
                    type="button"
                    className={"sc-eye " + (patch.locked ? "sc-visible" : "")}
                    aria-label={(patch.locked ? "Unlock " : "Lock ") + name}
                    onClick={() =>
                      m.update({
                        edits: { ...s.edits, [name]: { ...patch, locked: !patch.locked } },
                      })
                    }
                  >
                    {patch.locked ? <Lock size={12} /> : <LockOpen size={12} />}
                  </button>
                )}
                <button
                  type="button"
                  className={"sc-eye " + (!visible ? "sc-visible" : "")}
                  aria-label={(visible ? "Hide " : "Show ") + name}
                  onClick={() =>
                    m.update({ edits: { ...s.edits, [name]: { ...patch, visible: !visible } } })
                  }
                >
                  {visible ? <Eye size={13} /> : <EyeOff size={13} />}
                </button>
              </div>
            );
          })}
      </div>
      {terrain && (
        <div className="sc-foot">
          <Button onClick={() => m.heightFile.current?.click()}>
            <ImageUp size={14} />
            Import heightmap
          </Button>
        </div>
      )}
      {camera && (
        <div className="sc-layers">
          Layers
          {Array.from(new Set(labels.map((l) => l.layer))).map((layer) => {
            const hiddenLayer = s.hidden.includes(layer);
            return (
              <button
                key={layer}
                type="button"
                onClick={() =>
                  m.update({
                    hidden: hiddenLayer
                      ? s.hidden.filter((v) => v !== layer)
                      : [...s.hidden, layer],
                  })
                }
              >
                {layer}
                {hiddenLayer ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            );
          })}
        </div>
      )}
      {!terrain && (
        <div className="sc-count">
          {labels.length} {game ? "actors" : "objects"}
        </div>
      )}
    </aside>
  );
}

function SceneSettings({ m }: { m: Editor }) {
  const { s, update, game } = m;
  return (
    <>
      <section>
        {!game && <h4>Scene</h4>}
        <input
          className="ws-input"
          aria-label="Scene name"
          value={s.name}
          onChange={(e) => update({ name: e.target.value })}
        />
        {game ? (
          <textarea
            aria-label="Scene description"
            className="ws-input"
            value={s.note}
            onChange={(e) => update({ note: e.target.value })}
          />
        ) : (
          <Stats
            items={{
              Objects: m.labels.length,
              "Triangles drawn": m.v?.renderer.info.render.triangles || 0,
              "Animated objects": Object.values(s.edits).filter((p) => p.keys).length,
            }}
          />
        )}
      </section>
      <section>
        <h4>{game ? "Sky" : "Look"}</h4>
        {game && (
          <Color label="Zenith" value={s.zenith} onChange={(zenith) => update({ zenith })} />
        )}
        <Color
          label={game ? "Horizon" : "Background"}
          value={s.background}
          onChange={(background) => update({ background })}
        />
        {game ? (
          <Field
            label="Fog"
            value={s.fog}
            max={0.25}
            step={0.001}
            onChange={(fog) => update({ fog })}
          />
        ) : (
          <Field
            label="Environment light"
            value={s.light}
            max={4}
            onChange={(light) => update({ light })}
          />
        )}
        <Field
          label="Exposure"
          value={s.exposure}
          min={0.1}
          max={3.4}
          onChange={(exposure) => update({ exposure })}
        />
        {!game && (
          <>
            <Switch
              label="Shadows"
              value={s.shadows}
              onChange={() => update({ shadows: !s.shadows })}
            />
            <Switch label="Grid" value={s.grid} onChange={() => update({ grid: !s.grid })} />
          </>
        )}
      </section>
      {game ? (
        <>
          <section>
            <h4>Sun</h4>
            <Color label="Colour" value={s.sun} onChange={(sun) => update({ sun })} />
            <Field
              label="Intensity"
              value={s.brightness}
              max={5}
              onChange={(brightness) => update({ brightness })}
            />
            <Field
              label="Heading"
              value={s.heading}
              max={360}
              step={1}
              onChange={(heading) => update({ heading })}
            />
            <Field
              label="Elevation"
              value={s.elevation}
              max={90}
              step={1}
              onChange={(elevation) => update({ elevation })}
            />
            <Field
              label="Sky light"
              value={s.light}
              max={2}
              onChange={(light) => update({ light })}
            />
          </section>
          <section>
            <h4>Game rules</h4>
            <Field
              label="Gravity"
              value={s.gravity}
              min={2}
              max={40}
              onChange={(gravity) => update({ gravity })}
            />
            <Field
              label="Goal score"
              value={s.goal}
              min={1}
              max={6}
              step={1}
              onChange={(goal) => update({ goal })}
            />
            <input
              className="ws-input"
              aria-label="Win message"
              value={s.win}
              onChange={(e) => update({ win: e.target.value })}
            />
            <Field
              label="Fall limit"
              value={s.fall}
              min={-6}
              max={0}
              onChange={(fall) => update({ fall })}
            />
          </section>
        </>
      ) : (
        <section>
          <h4>Animation</h4>
          <Field
            label="Frames per second"
            value={s.fps}
            min={1}
            max={90}
            step={1}
            onChange={(fps) => update({ fps })}
          />
          <Field
            label="Last frame"
            value={s.frames}
            min={30}
            max={600}
            step={1}
            onChange={(frames) => update({ frames })}
          />
          <Stats items={{ Length: (s.frames / s.fps).toFixed(2) + " s" }} />
        </section>
      )}
    </>
  );
}
function MaterialEditor({ m }: { m: Editor }) {
  if (!m.record) return null;
  const { patch, record, amend } = m;
  return (
    <section>
      <h4>Material</h4>
      <Color
        label="Base color"
        value={patch.color || record.color}
        onChange={(color) => amend({ color })}
      />
      <Field
        label="Roughness"
        value={patch.roughness ?? record.roughness}
        onChange={(roughness) => amend({ roughness })}
      />
      <Field
        label="Metallic"
        value={patch.metalness ?? record.metalness}
        onChange={(metalness) => amend({ metalness })}
      />
      <div className="sc-field">
        <span>Finish</span>
        <Menu
          label="Finish"
          trigger={patch.finish || "Satin"}
          items={["None", "Satin", "Leatherette", "Coated glass"].map((label, i) => ({
            label,
            checked: (patch.finish || "Satin") === label,
            onClick: () =>
              amend({
                finish: label,
                roughness: [0.6, 0.3, 0.86, 0.08][i],
                metalness: [0.02, 0.45, 0.05, 0.7][i],
              }),
          }))}
        />
      </div>
    </section>
  );
}
function Properties({ m }: { m: Editor }) {
  const { record, cursor, patch, amend, transform } = m;
  if (!record || m.panel === "Scene") return <SceneSettings m={m} />;
  const coords = (field: keyof Transform, title: string) => (
    <div key={field} className={"sc-coords " + (m.keyframes.includes(m.frame) ? "sc-keyed" : "")}>
      <div>{title}</div>
      {["X", "Y", "Z"].map((axis, i) => (
        <label key={axis}>
          <span>{axis}</span>
          <input
            className="ws-input"
            type="number"
            aria-label={title + " " + axis}
            step={field === "rotation" ? 1 : 0.05}
            value={+transform[field][i].toFixed(3)}
            onChange={(e) => {
              const vec = transform[field].slice() as Triple;
              vec[i] = Number(e.target.value);
              amend({ [field]: vec });
            }}
          />
        </label>
      ))}
    </div>
  );
  return (
    <>
      <section>
        <h3>{patch.label || cursor}</h3>
        <small>Mesh · {record.layer}</small>
        <input
          className="ws-input"
          aria-label="Name"
          value={patch.label ?? cursor}
          onChange={(e) => amend({ label: e.target.value })}
        />
      </section>
      {m.arm && m.component !== "Object" && (
        <section>
          <h4>
            {m.component} {m.component === "Face" ? m.detail?.face : m.detail?.vertex}
          </h4>
          {!m.detail ? (
            <small>Click a {m.component.toLowerCase()} in the viewport.</small>
          ) : m.component === "Face" ? (
            <Button onClick={() => m.run("Extrude faces")}>Extrude faces</Button>
          ) : (
            <div className="sc-row">
              {["X", "Y", "Z"].map((axis, i) => (
                <Button
                  key={axis}
                  onClick={() =>
                    m.operate({
                      kind: "Move vertex",
                      ...m.detail,
                      delta: [i === 0 ? 0.1 : 0, i === 1 ? 0.1 : 0, i === 2 ? 0.1 : 0],
                    })
                  }
                >
                  +{axis}
                </Button>
              ))}
            </div>
          )}
        </section>
      )}
      {m.radial && !!patch.operations?.length && (
        <section>
          <h4>Deform</h4>
          {patch.operations.map((op, i) => (
            <div className="sc-row" key={op.id}>
              <Field
                label={op.kind}
                value={op.strength ?? 1}
                min={-2}
                max={2}
                onChange={(strength) =>
                  amend({
                    operations: patch.operations?.map((item, k) =>
                      k === i ? { ...item, strength } : item,
                    ),
                  })
                }
              />
              <Tool
                label={"Remove " + op.kind}
                icon={Trash2}
                onClick={() => amend({ operations: patch.operations?.filter((_, k) => i !== k) })}
              />
            </div>
          ))}
        </section>
      )}
      {m.panel !== "Material" && (
        <section>
          {m.arm && <h4>Transform</h4>}
          {coords("position", m.arm ? "Translate" : "Position")}
          {coords("rotation", m.arm ? "Rotate" : "Rotation (degrees)")}
          {coords("scale", "Scale")}
          <div className="sc-row">
            <Button onClick={() => amend(identity)}>Reset</Button>
            {(m.radial || m.game) && <Button onClick={() => m.pick("")}>Scene</Button>}
          </div>
        </section>
      )}
      {m.arm && m.panel === "Channels" ? (
        <section>
          <h4>Interpolation</h4>
          <Tabs
            items={["Smooth", "Linear"]}
            active={m.s.linear ? "Linear" : "Smooth"}
            select={(t) => m.update({ linear: t === "Linear" })}
          />
        </section>
      ) : (
        <MaterialEditor m={m} />
      )}
      <section>
        <h4>Geometry</h4>
        <Stats
          items={{
            Vertices: record.vertices.toLocaleString(),
            Triangles: record.triangles.toLocaleString(),
          }}
        />
      </section>
      <section>
        <Buttons m={m} />
      </section>
    </>
  );
}
const nodeHelp: Record<string, string> = {
  Mountains: "Ridged peaks with steep slopes",
  Noise: "Layered hills and valleys",
  Volcano: "A cone with a central caldera",
  Dunes: "Wind-shaped sand ripples",
  Island: "Sloping coast with a raised centre",
  "River carving": "Cut valleys along winding channels",
  "Rain erosion":
    "Rain softens peaks and carves small channels. Adjust water, sediment and evaporation to shape the terrain.",
  "Snow cover": "Snow collects on high slopes",
  Canyon: "High walls above a winding valley",
};
function NodePanel({ m }: { m: Editor }) {
  const { s, node, editNode, update } = m;
  const index = s.chain.indexOf(node);
  const rain = node.kind === "Rain erosion";
  if (m.panel === "Build")
    return (
      <section>
        <h4>Build terrain</h4>
        <select
          className="ws-input"
          aria-label="Resolution"
          value={s.resolution}
          onChange={(e) => update({ resolution: Number(e.target.value) })}
        >
          {[128, 192, 256, 384, 512].map((v) => (
            <option key={v} value={v}>
              {v} × {v}
            </option>
          ))}
        </select>
        <Stats items={{ "Last run": m.buildTime, Triangles: s.resolution * s.resolution * 2 }} />
        <Switch
          label="Build on every change"
          value={s.autoBuild}
          onChange={() => update({ autoBuild: !s.autoBuild })}
        />
        <Button variant="primary" onClick={m.build}>
          Build now
        </Button>
        <Button onClick={m.exportHeight}>Export heightmap</Button>
      </section>
    );
  if (m.panel === "Terrain")
    return (
      <section>
        <h4>Terrain</h4>
        <input
          className="ws-input"
          aria-label="Project name"
          value={s.name}
          onChange={(e) => update({ name: e.target.value })}
        />
        <Field
          label="Relief"
          value={s.relief}
          min={0.1}
          max={2}
          onChange={(relief) => update({ relief })}
        />
        <Field label="Fog" value={s.fog} max={0.25} onChange={(fog) => update({ fog })} />
        <Field
          label="Sun angle"
          value={s.heading}
          max={360}
          onChange={(heading) => update({ heading })}
        />
        <Color
          label="Horizon"
          value={s.background}
          onChange={(background) => update({ background })}
        />
      </section>
    );
  return (
    <>
      <section>
        <div className="sc-row">
          <CloudRain color="#168aff" size={17} />
          <input
            className="ws-input"
            aria-label="Node name"
            value={node.name}
            onChange={(e) => editNode({ name: e.target.value })}
          />
        </div>
        <p>{nodeHelp[node.kind] || "Adjust this stage of the terrain pipeline."}</p>
        <div className="sc-row">
          <Button onClick={() => m.previewNode(m.preview ? "" : node.id)}>
            <Eye size={13} />
            {m.preview ? "End preview" : "Preview"}
          </Button>
          <Button
            onClick={() => {
              update({ output: node.id });
              m.previewNode("");
            }}
          >
            <Flag size={13} />
            Send to output
          </Button>
        </div>
      </section>
      <section>
        <h4>
          Settings
          <span className="ws-spacer" />
          <Tool
            label="Reset parameters"
            icon={RotateCcw}
            onClick={() => editNode({ params: rain ? rainValues : [0.65, 1, 1] })}
          />
        </h4>
        {node.kind !== "Output" &&
          (rain ? rainFields : ["Strength", "Frequency", "Seed"]).map((field, i) => {
            const seed = field === "Seed";
            return (
              <Field
                key={field}
                label={field}
                value={node.params[i]}
                min={!rain && i === 1 ? 0.15 : 0}
                max={seed ? 100 : field === "Capacity" ? 18 : field === "Frequency" ? 5 : 1}
                step={seed ? 1 : 0.01}
                onChange={(n) => {
                  const params = [...node.params];
                  params[i] = n;
                  editNode({ params });
                }}
              />
            );
          })}
      </section>
      <section>
        <h4>Connections</h4>
        <Stats
          items={{
            Terrain: s.chain[index - 1]?.name || "Source",
            "Next stage": s.chain[index + 1]?.name || "Output",
          }}
        />
      </section>
      <section>
        <h4>Node</h4>
        <Switch
          label="Enabled"
          value={node.enabled}
          onChange={() => editNode({ enabled: !node.enabled })}
        />
        <Stats items={{ "Last run": m.buildTime }} />
        <div className="sc-row">
          <Button onClick={() => m.addNode(node.kind, true)}>
            <Copy size={13} />
            Duplicate
          </Button>
          <Button disabled={s.chain.length < 2} onClick={m.deleteNode}>
            <Trash2 size={13} />
            Delete
          </Button>
        </div>
      </section>
    </>
  );
}
function Assistant({ m }: { m: Editor }) {
  const [prompt, text] = useState("");
  return (
    <section>
      <h3>AI chat</h3>
      <small>Local commands · {m.cursor || "No selection"}</small>
      <p>{m.cmd || "Edit your selected object."}</p>
      {["Make it teal", "Raise by 0.25", "Rotate 15 degrees"].map((q) => (
        <Button key={q} onClick={() => m.assistant(q)}>
          {q}
        </Button>
      ))}
      <form
        className="sc-row"
        onSubmit={(e) => {
          e.preventDefault();
          m.assistant(prompt);
          text("");
        }}
      >
        <input
          className="ws-input"
          aria-label="Describe an edit"
          placeholder="Describe an edit…"
          value={prompt}
          onChange={(e) => text(e.target.value)}
        />
        <Tool type="submit" label="Send message" icon={ArrowUp} />
      </form>
    </section>
  );
}
export function Inspector({ m }: { m: Editor }) {
  const tabs = m.arm
    ? ["Channels", "Material", "Scene", "History"]
    : m.terrain
      ? ["Node", "Terrain", "Build"]
      : ["Inspector", "AI chat"];
  return (
    <aside className="sc-right ws-column">
      <div className="sc-bar">
        {m.radial ? (
          "Attributes"
        ) : m.game ? (
          m.record ? (
            "Details"
          ) : (
            "World settings"
          )
        ) : (
          <Tabs items={tabs} active={m.panel} select={m.inspect} />
        )}
      </div>
      <div className="ws-scroll">
        {m.terrain ? (
          <NodePanel m={m} />
        ) : m.panel === "AI chat" ? (
          <Assistant m={m} />
        ) : m.panel === "History" ? (
          <section>
            <Button disabled={!m.history.undo} onClick={m.history.undo}>
              Undo
            </Button>
            <Button disabled={!m.history.redo} onClick={m.history.redo}>
              Redo
            </Button>
            {m.log.join(" · ")}
          </section>
        ) : (
          <Properties m={m} />
        )}
      </div>
    </aside>
  );
}
export function Palette({ m }: { m: Editor }) {
  const [filter, setFilter] = useState("All"),
    [query, search] = useState("");
  const options = m.game
    ? islandPalette
    : {
        "Engine enamel": "#8c949b",
        "Cast aluminium": "#bec0bd",
        "Polished alloy": "#d7dbe0",
        "Fin black": "#30302e",
        "Machined steel": "#acaeb1",
        Brass: "#bda563",
        "Heat-stained steel": "#847064",
        Rubber: "#27272a",
        "Stand enamel": "#ba392c",
        "Blade black": "#1d1d1e",
        "Tip yellow": "#f8c538",
        "Studio floor": "#333333",
        Steel: "#8c949b",
        Carbon: "#27272a",
        Gold: "#c0a055",
        Copper: "#a16348",
        Navy: "#182438",
        Crimson: "#bf263b",
      };
  const entries = Object.entries({ ...options, ...m.s.customMaterials });
  return (
    <>
      <div className="ws-toolbar">
        <Tabs
          items={
            m.game ? ["All", "Materials", "Meshes", "Prefabs"] : ["All", "Materials", "Meshes"]
          }
          active={filter}
          select={setFilter}
        />
        <input
          type="search"
          className="ws-input"
          aria-label="Search library"
          placeholder="Search"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <span className="ws-spacer" />
        {m.radial && (
          <Menu
            trigger={
              <>
                <Plus size={14} />
                Material
              </>
            }
            items={Object.entries({
              "Gloss paint": "#cb3030",
              "Matte clay": "#ceaea6",
              "Polished gold": "#dfac43",
              "Brushed steel": "#aabbcc",
              Copper: "#be7531",
              "Soft plastic": "#629dbb",
              Neon: "#0bedbe",
            }).map(([label, color]) => ({
              label,
              onClick: () =>
                m.update({
                  customMaterials: {
                    ...m.s.customMaterials,
                    [label + " " + (Object.keys(m.s.customMaterials).length + 1)]: color,
                  },
                }),
            }))}
          />
        )}
        <Button onClick={() => m.imported.current?.click()}>Import</Button>
      </div>
      <div className="ws-scroll sc-palette">
        {(filter === "All" || filter === "Prefabs") &&
          m.s.prefabs.map((id) => (
            <button type="button" key={id} onClick={() => m.create(id + " instance", id)}>
              <Box size={24} />
              {id}
            </button>
          ))}
        {filter !== "Meshes" &&
          filter !== "Prefabs" &&
          entries
            .filter(([name]) => name.toLowerCase().includes(query.toLowerCase()))
            .map(([name, color]) => (
              <button
                type="button"
                key={name}
                title={m.cursor ? "Apply to " + m.cursor : "Find material"}
                onClick={() => {
                  if (m.cursor) m.amend({ color });
                  else {
                    const found = m.labels.find((p) => p.color === color || p.name === name);
                    m.pick(found?.name || m.labels[0]?.name || "");
                  }
                }}
              >
                <i style={{ backgroundColor: color }} />
                {name}
                {m.patch.color === color && <Check size={12} />}
              </button>
            ))}
        {filter !== "Materials" &&
          filter !== "Prefabs" &&
          shapes
            .filter((kind) => kind.toLowerCase().includes(query.toLowerCase()))
            .map((kind) => (
              <button type="button" key={kind} onClick={() => m.create(kind)}>
                <Box size={26} />
                {kind}
              </button>
            ))}
      </div>
    </>
  );
}
