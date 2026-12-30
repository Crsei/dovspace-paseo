import { useState } from "react";
import {
  Table2,
  Columns3,
  Calendar,
  LayoutGrid,
  Plus,
  List,
  ArrowDownWideNarrow,
  Funnel,
  Settings,
  Ellipsis,
  Type,
  Users,
} from "lucide-react";
import { Button, Menu, Modal } from "../ui";

const stages = ["Not started", "In progress", "In review", "Done"];
const priorities = ["High", "Medium", "Low"];
const rows = [
  ["🧩", "Admin workspaces release", "In review", "Noah Kim", "2026-10-24", "High", "Admin", "85"],
  ["💳", "Pricing blocks v2", "In progress", "Maya Brooks", "2026-10-28", "High", "Blocks", "60"],
  [
    "📊",
    "Dashboard blocks refresh",
    "In progress",
    "Eli Parker",
    "2026-11-04",
    "Medium",
    "Blocks",
    "40",
  ],
  [
    "📖",
    "Docs for new components",
    "Not started",
    "Avery Singh",
    "2026-11-06",
    "Medium",
    "Docs",
    "10",
  ],
  [
    "🚀",
    "Marketing site refresh",
    "Not started",
    "Maya Brooks",
    "2026-11-12",
    "Low",
    "Marketing",
    "0",
  ],
  ["🎨", "Figma kit sync", "Done", "Eli Parker", "2026-10-14", "Low", "Blocks", "100"],
];
type Project = { id: string; values: string[] };
interface Condition {
  id: string;
  field: number;
  op: string;
  value: string;
}
interface View {
  layout: string;
  group: number;
  hidden: number[];
  sort: number;
  conditions: Condition[];
  any: boolean;
}
interface Property {
  type: string;
  options: string[];
}
const layouts = ["Table", "Board", "Calendar", "Gallery"];
function defaults(index = 0): View {
  return {
    layout: layouts[index] || "Table",
    group: 2,
    hidden: [],
    sort: 0,
    conditions: [],
    any: false,
  };
}
function compare(row: Project, c: Condition) {
  const a = (row.values[c.field] || "").toLowerCase(),
    b = c.value.toLowerCase();
  if (c.op === "Is") return a === b;
  if (c.op === "Is not") return a !== b;
  if (c.op === "Is empty") return !a;
  if (c.op === "Does not contain") return !a.includes(b);
  return a.includes(b);
}
export const roadmap = {
  configs: [] as View[],
  properties: {} as Record<number, Property>,
  projects: rows.map((values, i) => ({ id: "p" + i, values })),
  fields: ["Icon", "Project name", "Status", "Owner", "Due date", "Priority", "Area", "Progress"],
  views: ["Table", "Board", "Calendar", "Gallery"],
};
const icons = [Type, Type, List, Users, Calendar, List, List, List];
const viewIcons = [Table2, Columns3, Calendar, LayoutGrid];

export function Roadmap({
  data,
  update,
}: {
  data: typeof roadmap;
  update: (data: typeof roadmap) => void;
}) {
  const { projects, fields, views } = data;
  const [active, select] = useState(0);
  const [query, search] = useState("");
  const config = data.configs?.[active] || defaults(active);
  const { layout, hidden, sort, conditions } = config;
  const [dialog, show] = useState("");
  const [title, nameView] = useState("");
  const [draft, editView] = useState<View>(defaults());
  const [fieldIndex, prop] = useState(-1);
  const [type, kind] = useState("Text");
  const [optionsText, choices] = useState("");
  function setup(label: string, index = -1) {
    show(label);
    editView(label === "Add database view" ? defaults() : config);
    nameView(label === "View settings" ? views[active] : fields[index] || "");
    prop(index);
    kind(data.properties?.[index]?.type || "Text");
    choices(data.properties?.[index]?.options.join(", ") || "");
  }
  function configure(v: View = draft) {
    const next = views.slice(),
      configs = (data.configs || []).slice();
    const index = dialog === "Add database view" ? next.length : active;
    if (dialog === "View settings" || dialog === "Add database view") {
      if (!title.trim() || next.some((n, i) => n === title.trim() && i !== index)) return;
      next[index] = title.trim();
    }
    configs[index] = v;
    update({ ...data, views: next, configs });
    select(index);
    show("");
  }
  function saveProperty() {
    const key = title.trim();
    if (!key || fields.some((n, i) => i !== fieldIndex && n === key)) return;
    const next = fields.slice(),
      index = fieldIndex < 0 ? fields.length : fieldIndex;
    next[index] = key;
    update({
      ...data,
      fields: next,
      properties: {
        ...data.properties,
        [index]: {
          type,
          options: optionsText
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
        },
      },
    });
    show("");
  }
  function deleteProp() {
    if (fieldIndex < 8) {
      configure({ ...config, hidden: [...hidden, fieldIndex] });
      return;
    }
    const without = <T,>(v: T[]) => v.filter((_, i) => i !== fieldIndex);
    const props: Record<number, Property> = {};
    for (const [index, value] of Object.entries(data.properties || {}))
      if (+index !== fieldIndex) props[+index > fieldIndex ? +index - 1 : +index] = value;
    const projectsNext = projects.map((p) => ({ id: p.id, values: without(p.values) }));
    update({
      ...data,
      projects: projectsNext,
      fields: without(fields),
      properties: props,
      configs: [],
    });
    show("");
  }
  function alterCondition(c: Condition, patch: Partial<Condition>) {
    const next = draft.conditions.slice();
    next[next.indexOf(c)] = { ...c, ...patch };
    editView({ ...draft, conditions: next });
  }
  const [edit, open] = useState("");
  const [month, shift] = useState("2026-10");
  const record = projects.find((p) => p.id === edit);
  const shown = projects.filter(
    (p) =>
      (!conditions.length ||
        (config.any
          ? conditions.some((c) => compare(p, c))
          : conditions.every((c) => compare(p, c)))) &&
      p.values.join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  if (sort)
    shown.sort(
      (a, b) =>
        Math.sign(sort) *
        (a.values[Math.abs(sort)] || "").localeCompare(b.values[Math.abs(sort)] || "", undefined, {
          numeric: true,
        }),
    );
  function change(p: Project, i: number, v: string) {
    const values = [...p.values];
    values[i] = v;
    update({ ...data, projects: projects.map((r) => (r.id === p.id ? { ...p, values } : r)) });
  }
  function add(original?: Project, groupValue?: string) {
    const id = crypto.randomUUID();
    const values = original
      ? [...original.values]
      : ["📄", "Untitled", "Not started", "", "", "Medium", "", "0"];
    if (groupValue) values[config.group] = groupValue;
    update({
      ...data,
      projects: [
        ...projects,
        {
          id,
          values,
        },
      ],
    });
    open(id);
    search("");
  }
  function remove(id: string) {
    update({ ...data, projects: projects.filter((p) => p.id !== id) });
    open("");
  }
  function field(p: Project, i: number) {
    const value = p.values[i] || "";
    const property = data.properties?.[i];
    if (i === 6)
      return (
        <Menu
          label="Edit Area"
          trigger={value || "Empty"}
          items={["Blocks", "Admin", "Docs", "Marketing"].map((label) => ({
            label,
            checked: label === value,
            onClick: () => change(p, i, label),
          }))}
        />
      );
    if (property?.type === "Checkbox")
      return (
        <input
          type="checkbox"
          aria-label={fields[i]}
          checked={value === "true"}
          onChange={(e) => change(p, i, String(e.target.checked))}
        />
      );
    const options =
      i === 2
        ? stages
        : i === 5
          ? priorities
          : property?.type === "Select"
            ? property.options
            : undefined;
    if (options)
      return (
        <select
          className="nk-badge"
          aria-label={fields[i]}
          data-value={value}
          value={value}
          onChange={(e) => change(p, i, e.target.value)}
        >
          {options.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      );
    return (
      <input
        type={
          i === 4 || property?.type === "Date"
            ? "date"
            : i === 7 || property?.type === "Number"
              ? "number"
              : "text"
        }
        min={i === 7 ? 0 : undefined}
        max={i === 7 ? 100 : undefined}
        aria-label={fields[i]}
        value={value}
        placeholder="Empty"
        onChange={(e) =>
          change(
            p,
            i,
            i === 7 && e.target.value
              ? String(Math.min(100, Math.max(0, +e.target.value)))
              : e.target.value,
          )
        }
      />
    );
  }
  function name(p: Project) {
    return (
      <button onClick={() => open(p.id)}>
        {p.values[0]}  <span>{p.values[1] || "Untitled"}</span>
      </button>
    );
  }
  function card(p: Project) {
    return (
      <div
        className="nk-card"
        key={p.id}
        draggable
        onDragStart={(e) => e.dataTransfer.setData("text/plain", p.id)}
      >
        {name(p)}
        <div>
          {layout === "Gallery" && field(p, 2)} {field(p, 5)}
        </div>
        <progress aria-label="Progress" value={+p.values[7]} max={100} />
        <p>
          {p.values[4]}
          <span className="ws-spacer" />
          <b>
            {p.values[3]
              ?.split(" ")
              .map((s) => s[0])
              .join("")}
          </b>
        </p>
      </div>
    );
  }
  const columns = fields.map((_, i) => i).filter((i) => i > 0 && !hidden.includes(i));
  const first = new Date(month + "-01T12:00:00");
  return (
    <div className="nk-db">
      <div className="ws-toolbar">
        {views.map((v, i) => {
          const Icon =
            viewIcons[layouts.indexOf(data.configs?.[i]?.layout || layouts[i])] || Table2;
          return (
            <button key={v} className={active === i ? "selected" : ""} onClick={() => select(i)}>
              <Icon size={15} />
              {v}
            </button>
          );
        })}
        <button aria-label="Add database view" onClick={() => setup("Add database view")}>
          <Plus size={15} />
        </button>
        <span className="ws-spacer" />
        <button aria-pressed={!!conditions.length} onClick={() => setup("Filter this view")}>
          <Funnel size={15} />
          Filter
        </button>
        <button aria-pressed={!!sort} onClick={() => setup("Sort this view")}>
          <ArrowDownWideNarrow size={15} />
          Sort
        </button>
        <button aria-label="View settings" onClick={() => setup("View settings")}>
          <Settings size={15} />
        </button>
        <input
          placeholder="Search…"
          aria-label="Search records"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <Button variant="primary" onClick={() => add()}>
          <Plus size={15} />
          New
        </Button>
      </div>
      {layout === "Board" ? (
        <div className="nk-board">
          {(config.group === 2
            ? stages
            : config.group === 5
              ? priorities
              : [...new Set(projects.map((p) => p.values[config.group]))]
          ).map((s) => (
            <div
              key={s}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const p = projects.find(
                  (project) => project.id === e.dataTransfer.getData("text/plain"),
                );
                if (p) change(p, config.group, s);
              }}
            >
              <h4>
                {s || "Empty"} · {shown.filter((p) => p.values[config.group] === s).length}
                <span className="ws-spacer" />
                <button aria-label={"New page in " + s} onClick={() => add(undefined, s)}>
                  <Plus size={15} />
                </button>
              </h4>
              {shown.filter((p) => p.values[config.group] === s).map(card)}
            </div>
          ))}
        </div>
      ) : layout === "Calendar" ? (
        <>
          <input
            type="month"
            aria-label="Calendar month"
            value={month}
            onChange={(e) => e.target.value && shift(e.target.value)}
          />
          <div className="nk-month">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((s) => (
              <strong key={s}>{s}</strong>
            ))}
            {Array.from(
              { length: new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate() },
              (_, i) => (
                <div style={i === 0 ? { gridColumnStart: first.getDay() + 1 } : undefined} key={i}>
                  {i + 1}
                  {shown
                    .filter((p) => p.values[4] === month + "-" + String(i + 1).padStart(2, "0"))
                    .map((p) => (
                      <div key={p.id}>{name(p)}</div>
                    ))}
                </div>
              ),
            )}
          </div>
        </>
      ) : layout === "Gallery" ? (
        <div className="nk-gallery">{shown.map(card)}</div>
      ) : (
        <div className="nk-table">
          <table>
            <thead>
              <tr>
                {columns.map((i) => {
                  const Icon = icons[i] || List;
                  return (
                    <th key={i}>
                      <Menu
                        label={fields[i]}
                        trigger={
                          <>
                            <Icon size={15} />
                            {fields[i]}
                            {sort === i ? " ↑" : sort === -i ? " ↓" : ""}
                          </>
                        }
                        items={[
                          {
                            label: "Sort ascending",
                            onClick: () => configure({ ...config, sort: i }),
                          },
                          {
                            label: "Sort descending",
                            onClick: () => configure({ ...config, sort: -i }),
                          },
                          { label: "Edit property", onClick: () => setup("Edit property", i) },
                          {
                            label: "Delete property",
                            disabled: i === 1,
                            onClick: () => setup("Delete property", i),
                          },
                        ]}
                      />
                    </th>
                  );
                })}
                <th>
                  <button aria-label="Add property" onClick={() => setup("Add a property")}>
                    <Plus size={15} />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id}>
                  {columns.map((i) => (
                    <td key={i}>{i === 1 ? name(p) : field(p, i)}</td>
                  ))}
                  <td>
                    <Menu
                      label="Record options"
                      trigger={<Ellipsis size={15} />}
                      items={[
                        { label: "Duplicate", onClick: () => add(p) },
                        { label: "Delete", onClick: () => remove(p.id) },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <button className="nk-newrow" onClick={() => add()}>
        <Plus size={15} /> New page
      </button>
      <p>{shown.length} records</p>
      <Modal
        title={dialog}
        open={!!dialog}
        onClose={() => show("")}
        footer={
          <>
            <Button onClick={() => show("")}>Cancel</Button>
            {dialog === "Filter this view" && (
              <Button onClick={() => configure({ ...config, conditions: [] })}>
                Clear filters
              </Button>
            )}
            {dialog === "Sort this view" && (
              <Button onClick={() => configure({ ...config, sort: 0 })}>Clear sort</Button>
            )}
            <Button
              variant="primary"
              onClick={() =>
                dialog === "Delete property"
                  ? deleteProp()
                  : dialog.endsWith("property")
                    ? saveProperty()
                    : configure()
              }
            >
              {dialog === "Add database view"
                ? "Create view"
                : dialog === "View settings"
                  ? "Save view"
                  : dialog === "Delete property"
                    ? "Delete"
                    : dialog.endsWith("property")
                      ? "Save property"
                      : "Apply"}
            </Button>
          </>
        }
      >
        <div className="nk-config">
          {["Add database view", "View settings"].includes(dialog) && (
            <>
              <label>
                Name
                <input
                  className="ws-input"
                  value={title}
                  onChange={(e) => nameView(e.target.value)}
                />
              </label>
              <label>
                Layout
                <select
                  className="ws-input"
                  value={draft.layout}
                  onChange={(e) => editView({ ...draft, layout: e.target.value })}
                >
                  {layouts.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Board group
                <select
                  className="ws-input"
                  value={draft.group}
                  onChange={(e) => editView({ ...draft, group: +e.target.value })}
                >
                  {[2, 3, 5, 6].map((i) => (
                    <option key={i} value={i}>
                      {fields[i]}
                    </option>
                  ))}
                </select>
              </label>
              {dialog === "View settings" && (
                <>
                  <b>Visible table properties</b>
                  {fields.slice(2).map((f, j) => (
                    <label key={f}>
                      <input
                        type="checkbox"
                        checked={!draft.hidden.includes(j + 2)}
                        onChange={(e) =>
                          editView({
                            ...draft,
                            hidden: e.target.checked
                              ? draft.hidden.filter((n) => n !== j + 2)
                              : [...draft.hidden, j + 2],
                          })
                        }
                      />
                      {f}
                    </label>
                  ))}
                </>
              )}
            </>
          )}
          {dialog === "Sort this view" && (
            <>
              <label>
                Property
                <select
                  className="ws-input"
                  value={Math.abs(draft.sort) || 1}
                  onChange={(e) =>
                    editView({ ...draft, sort: (draft.sort < 0 ? -1 : 1) * Number(e.target.value) })
                  }
                >
                  {fields.slice(1).map((f, j) => (
                    <option key={f} value={j + 1}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Direction
                <select
                  className="ws-input"
                  value={draft.sort < 0 ? -1 : 1}
                  onChange={(e) =>
                    editView({
                      ...draft,
                      sort: (Math.abs(draft.sort) || 1) * Number(e.target.value),
                    })
                  }
                >
                  <option value={1}>Ascending</option>
                  <option value={-1}>Descending</option>
                </select>
              </label>
            </>
          )}
          {dialog === "Filter this view" && (
            <>
              <label>
                Match conditions
                <select
                  className="ws-input"
                  value={draft.any ? "OR" : "AND"}
                  onChange={(e) => editView({ ...draft, any: e.target.value === "OR" })}
                >
                  <option value="AND">All conditions (AND)</option>
                  <option value="OR">Any condition (OR)</option>
                </select>
              </label>
              {draft.conditions.map((c) => (
                <div key={c.id}>
                  <select
                    aria-label="Property"
                    className="ws-input"
                    value={c.field}
                    onChange={(e) => alterCondition(c, { field: +e.target.value })}
                  >
                    {fields.slice(1).map((f, j) => (
                      <option key={f} value={j + 1}>
                        {f}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Operator"
                    className="ws-input"
                    value={c.op}
                    onChange={(e) => alterCondition(c, { op: e.target.value })}
                  >
                    {["Contains", "Does not contain", "Is", "Is not", "Is empty"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                  <input
                    aria-label="Value"
                    className="ws-input"
                    value={c.value}
                    onChange={(e) => alterCondition(c, { value: e.target.value })}
                  />
                  <Button
                    onClick={() =>
                      editView({ ...draft, conditions: draft.conditions.filter((k) => k !== c) })
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button
                onClick={() =>
                  editView({
                    ...draft,
                    conditions: [
                      ...draft.conditions,
                      { id: crypto.randomUUID(), field: 1, op: "Contains", value: "" },
                    ],
                  })
                }
              >
                Add condition
              </Button>
            </>
          )}
          {["Edit property", "Add a property"].includes(dialog) && (
            <>
              <label>
                Property name
                <input
                  className="ws-input"
                  value={title}
                  onChange={(e) => nameView(e.target.value)}
                />
              </label>
              <label>
                Type
                <select
                  className="ws-input"
                  disabled={fieldIndex >= 0 && fieldIndex < 8}
                  value={type}
                  onChange={(e) => kind(e.target.value)}
                >
                  {["Text", "Select", "Number", "Date", "Checkbox"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {type === "Select" && (
                <label>
                  Options (comma separated)
                  <input
                    className="ws-input"
                    value={optionsText}
                    onChange={(e) => choices(e.target.value)}
                  />
                </label>
              )}
            </>
          )}
          {dialog === "Delete property" && (
            <p>
              {fieldIndex < 8
                ? "Hide the built-in property in this view"
                : "Delete this property and its values"}
              ?
            </p>
          )}
        </div>
      </Modal>
      <Modal
        title="Project details"
        open={!!record}
        onClose={() => open("")}
        footer={
          <>
            <Button variant="danger" onClick={() => remove(edit)}>
              Delete
            </Button>
            <Button variant="primary" onClick={() => open("")}>
              Done
            </Button>
          </>
        }
      >
        {record && (
          <div className="nk-fields">
            {fields.map((f, i) => (
              <label key={f}>
                {f}
                {field(record, i)}
              </label>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
