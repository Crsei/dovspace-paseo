import { StudioDialog } from "./records-studio";
import { useState } from "react";
import { Plus, X, Trash2 } from "lucide-react";
import { Button, Modal, Tool, notify } from "../ui";
import { field, kinds, type Row, type Table, type Kind, type Field } from "./records-data";
import { normalize, uid, type RecordsModel } from "./records-model";
export function FieldInput({
  f,
  value,
  change,
}: {
  f: Field;
  value: string;
  change: (v: string) => void;
}) {
  const props = { className: "ws-input", "aria-label": f.name, value };
  if (f.kind === "Checkbox")
    return (
      <input
        aria-label={f.name}
        className="rec-check"
        type="checkbox"
        checked={value === "1"}
        onChange={(e) => change(e.target.checked ? "1" : "")}
      />
    );
  if (f.choices || f.kind === "Rating") {
    const options = f.choices || ["1", "2", "3", "4", "5"];
    return (
      <select {...props} onChange={(e) => change(e.target.value)}>
        <option value="">None</option>
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    );
  }
  if (f.kind === "Notes") return <textarea {...props} onChange={(e) => change(e.target.value)} />;
  let type = "text";
  if (f.kind === "Date") type = "date";
  if (["Number", "Currency", "Percent"].includes(f.kind)) type = "number";
  return <input {...props} type={type} step="any" onChange={(e) => change(e.target.value)} />;
}
export function RecordForm({
  m,
  table,
  item,
  fresh,
}: {
  m: RecordsModel;
  table: Table;
  item: Row;
  fresh: boolean;
}) {
  const [values, set] = useState(item.values);
  function submit() {
    const clean = Object.fromEntries(
      table.fields.map((f) => [f.name, normalize(f, values[f.name] || "")]),
    );
    if (!clean[table.fields[0].name]?.trim()) {
      notify("Enter " + table.fields[0].name);
      return;
    }
    if (
      table.fields[0].name === "ID" &&
      table.rows.some((r) => r.id !== item.id && r.values.ID === clean.ID)
    ) {
      notify("Use a unique ID");
      return;
    }
    m.saveRecord(table, { ...item, values: clean });
  }
  const deleteItem = () => m.remove(table, [item]);
  return (
    <Modal
      open
      title={fresh ? "Add record" : "Record details"}
      onClose={() => m.open("")}
      footer={
        <>
          {!fresh && (
            <Button variant="ghost" onClick={deleteItem}>
              <Trash2 size={14} />
              Delete
            </Button>
          )}
          <span className="ws-spacer" />
          <Button onClick={() => m.open("")}>Cancel</Button>
          <Button type="submit" form="rec-form" variant="primary">
            {fresh ? "Add record" : "Save changes"}
          </Button>
        </>
      }
    >
      <form
        id="rec-form"
        className="rec-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {table.fields.map((f) => (
          <label key={f.name}>
            <span>{f.name}</span>
            <FieldInput
              f={f}
              value={values[f.name] || ""}
              change={(v) => set({ ...values, [f.name]: v })}
            />
          </label>
        ))}
      </form>
    </Modal>
  );
}
function Conditions({ m }: { m: RecordsModel }) {
  const { filterDraft, setFilterDraft, draftAny, setDraftAny, table } = m;
  const ops = [
    "contains",
    "does not contain",
    "is",
    "is not",
    "is empty",
    "is not empty",
    "greater than",
    "less than",
  ];
  return (
    <div className="rec-conditions">
      <label>
        Match{" "}
        <select
          aria-label="Match"
          className="ws-input"
          value={draftAny ? "any" : "all"}
          onChange={(e) => setDraftAny(e.target.value === "any")}
        >
          <option value="all">all conditions</option>
          <option value="any">any condition</option>
        </select>
      </label>
      {filterDraft.map((condition, i) => {
        const f = table.fields.find((col) => col.name === condition.field) || table.fields[0];
        function change(o: Partial<typeof condition>) {
          const next = filterDraft.slice();
          next[i] = { ...condition, ...o };
          setFilterDraft(next);
        }
        return (
          <div key={condition.id} className="rec-condition">
            <select
              className="ws-input"
              aria-label="Field"
              value={f.name}
              onChange={(e) => change({ field: e.target.value, value: "", op: "is" })}
            >
              {table.fields.map((col) => (
                <option key={col.name}>{col.name}</option>
              ))}
            </select>
            <select
              aria-label="Operator"
              className="ws-input"
              value={condition.op}
              onChange={(e) => change({ op: e.target.value })}
            >
              {ops.map((op) => (
                <option key={op}>{op}</option>
              ))}
            </select>
            {!condition.op.endsWith("empty") && (
              <FieldInput
                f={f.kind === "Checkbox" ? field(f.name, "Choice", 100, ["1"]) : f}
                value={condition.value}
                change={(v) => change({ value: v })}
              />
            )}
            <Tool
              icon={X}
              label="Remove condition"
              onClick={() => setFilterDraft(filterDraft.filter((c) => c.id !== condition.id))}
            />
          </div>
        );
      })}
      <Button
        onClick={() =>
          setFilterDraft([
            ...filterDraft,
            { id: uid(), field: table.fields[0].name, op: "contains", value: "" },
          ])
        }
      >
        <Plus size={14} />
        Add condition
      </Button>{" "}
      <Button variant="ghost" onClick={() => setFilterDraft([])}>
        Clear filters
      </Button>
    </div>
  );
}
function FieldDialog({ m }: { m: RecordsModel }) {
  const { editor, table } = m;
  const [name, rename] = useState(editor?.name || "");
  const [kind, change] = useState<Kind>(editor?.kind || "Text");
  const [choices, type] = useState(editor?.choices?.join(", ") || "");
  const [width, resize] = useState(editor?.width || 164);
  function apply() {
    const title = name.trim();
    if (!title || table.fields.some((f) => f !== editor && f.name === title))
      return notify("Use a unique field name");
    const options = [
      ...new Set(
        choices
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ];
    const values =
      ["Choice", "Person", "Link"].includes(kind) && options.length ? options : undefined;
    const next = field(title, kind, Math.max(64, Math.min(620, width)), values);
    const t = structuredClone(table);
    if (editor) t.fields[table.fields.indexOf(editor)] = next;
    else t.fields.splice(m.insertAt ?? t.fields.length, 0, next);
    t.rows.forEach((line) => {
      const value = editor ? line.values[editor.name] : "";
      if (editor) delete line.values[editor.name];
      line.values[title] = normalize(next, value || "");
    });
    m.replace(t);
    m.open("");
    if (editor && editor.name !== title) m.action("Reset view");
  }
  return (
    <Modal
      title={m.dialog}
      open
      onClose={() => m.open("")}
      footer={
        <>
          <Button onClick={() => m.open("")}>Cancel</Button>
          <Button variant="primary" onClick={apply}>
            {editor ? "Save changes" : "Create field"}
          </Button>
        </>
      }
    >
      <div className="rec-form">
        <label>
          Field name
          <input className="ws-input" value={name} onChange={(e) => rename(e.target.value)} />
        </label>
        <label>
          Type
          <select
            className="ws-input"
            value={kind}
            onChange={(e) => change(e.target.value as Kind)}
          >
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        {["Choice", "Person", "Link"].includes(kind) && (
          <label>
            Choices
            <input
              className="ws-input"
              placeholder="Comma separated"
              value={choices}
              onChange={(e) => type(e.target.value)}
            />
          </label>
        )}
        <label>
          Width
          <input
            className="ws-input"
            type="number"
            min={64}
            max={620}
            value={width}
            onChange={(e) => resize(+e.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}
export function Dialogs({ m }: { m: RecordsModel }) {
  const { table, dialog, detail, view, patch, open, chosen } = m;
  const [name, setName] = useState(dialog.startsWith("Rename ") ? m.objectName : "");
  const [hidden, hide] = useState(view.hidden);
  if (
    m.db &&
    [
      "Form",
      "Report",
      "Macro",
      "New data source",
      "Filter records",
      "SQL Query",
      "Validate database",
      "About database studio",
    ].includes(dialog)
  )
    return <StudioDialog m={m} />;
  if (!dialog || (!m.db && dialog === "Record details")) return null;
  if ((dialog === "Add record" || dialog === "Record details") && detail)
    return <RecordForm m={m} table={detail.table} item={detail.row} fresh={detail.fresh} />;
  if (dialog === "Add a field" || dialog === "Edit field") return <FieldDialog m={m} />;
  const close = () => open("");
  function confirm() {
    if (["Rename table", "Delete table", "Rename object", "Delete object"].includes(dialog)) {
      m.modifyObject(dialog, name);
      return;
    }
    if (dialog === "New table") {
      m.create(name.trim());
      return;
    }
    if (dialog === "New query") {
      if (!name.trim() || m.queries.some((q) => q.name === name) || m.tableBy(name))
        return notify("Use a unique query name");
      m.set({
        ...m.state,
        queries: [
          ...m.queries,
          { name, source: table.name, filters: m.filterDraft, any: m.draftAny },
        ],
      });
      m.switchTab(name);
    }
    if (dialog === "Filter") patch({ filters: m.filterDraft, any: m.draftAny });
    if (dialog === "Delete records") m.remove();
    if (dialog === "Hide fields") patch({ hidden });
    close();
  }
  const captions: Record<string, string> = {
    "New table": "Create",
    "Rename table": "Rename",
    "Delete table": "Delete",
    "Rename object": "Rename",
    "Delete object": "Delete",
    "New query": "Save query",
    Filter: "Apply filter",
    "Hide fields": "Apply",
    "Delete records": "Delete",
  };
  return (
    <Modal
      title={dialog}
      open
      onClose={close}
      footer={
        <>
          <Button onClick={close}>{captions[dialog] ? "Cancel" : "Close"}</Button>
          {captions[dialog] && (
            <Button variant={dialog === "Delete records" ? "danger" : "primary"} onClick={confirm}>
              {captions[dialog]}
            </Button>
          )}
        </>
      }
    >
      {dialog.startsWith("Delete ") && dialog !== "Delete records" && <p>Delete {m.objectName}?</p>}
      {dialog === "New table" && <p>A table starts with a name field and one grid view.</p>}
      {["New table", "New query", "Rename table", "Rename object"].includes(dialog) && (
        <input
          className="ws-input rec-wide"
          placeholder={dialog === "New query" ? "Query name" : "Table name"}
          aria-label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") confirm();
          }}
        />
      )}
      {["Filter", "New query"].includes(dialog) && <Conditions m={m} />}
      {dialog === "Delete records" && (
        <p>
          Delete {chosen.length} records from {table.name}?
        </p>
      )}
      {dialog === "Hide fields" && (
        <div className="rec-hide">
          <div>
            <Button variant="ghost" onClick={() => hide([])}>
              Show all
            </Button>
            <Button variant="ghost" onClick={() => hide(table.fields.slice(1).map((f) => f.name))}>
              Hide all
            </Button>
          </div>
          {table.fields.map((f, i) => (
            <label key={f.name}>
              <input
                type="checkbox"
                disabled={!i}
                checked={!hidden.includes(f.name)}
                onChange={(e) =>
                  hide(e.target.checked ? hidden.filter((v) => v !== f.name) : [...hidden, f.name])
                }
              />
              {f.name}
            </label>
          ))}
        </div>
      )}
      {dialog === "Keyboard shortcuts" && (
        <div className="rec-help">
          <p>Arrow keys · Move between cells</p>
          <p>Enter or double-click · Edit a value</p>
          <p>Escape · Cancel the current edit</p>
          <p>Ctrl / ⌘ S · Save locally</p>
          <p>Ctrl / ⌘ O · Open database</p>
          <p>Ctrl / ⌘ F · Find records</p>
          <p>F6 · Search objects</p>
          <p>Insert · New record</p>
          <p>Ctrl / ⌘ Z · Undo</p>
        </div>
      )}
      {dialog === "Relationships" && (
        <div className="rec-help">
          <p>Customers · Company → Orders · Company</p>
          <p>Orders · ID → Order Details · Order ID</p>
          <p>Products · Product → Order Details · Product</p>
        </div>
      )}
      {dialog === "Database properties" &&
        m.tables.map((t) => (
          <p key={t.name} className="rec-stat">
            {t.name}
            <span>
              {t.fields.length} fields · {t.rows.length} records
            </span>
          </p>
        ))}
    </Modal>
  );
}
