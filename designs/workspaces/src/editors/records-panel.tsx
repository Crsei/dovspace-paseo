import { ChevronDown, ChevronUp, Copy, ImagePlus, Trash2, X } from "lucide-react";
import { useRef } from "react";
import { Button, Tool, notify } from "../ui";
import { FieldInput } from "./records-dialogs";
import { CellValue } from "./records-grid";
import type { RecordsModel } from "./records-model";
import type { Field } from "./records-data";
type Detail = NonNullable<RecordsModel["detail"]>;
export function RecordPanel({ m, detail }: { m: RecordsModel; detail: Detail }) {
  const current = detail.table.name === m.table.name;
  const table = m.tableBy(detail.table.name);
  const row = table?.rows.find((r) => r.id === detail.row.id);
  if (!table || !row) return null;
  const items = current ? m.rows : table.rows;
  const index = items.indexOf(row);
  const hidden = current ? table.fields.filter((f) => !m.fields.includes(f)) : [];
  const visible = current ? m.fields : table.fields;
  function go(i: number) {
    const target = items[i];
    if (target) m.record(target, {}, table);
  }
  function render(f: Field) {
    if (!row || !table) return null;
    const value = row.values[f.name] || "";
    function change(v: string) {
      if (table && row)
        m.saveRecord(table, { ...row, values: { ...row.values, [f.name]: v } }, false);
    }
    return (
      <div key={f.name} className="rc-property">
        <span>{f.name}</span>
        {f.kind === "Preview" ? (
          <ImageField value={value} change={change} />
        ) : (
          <FieldInput f={f} value={value} change={change} />
        )}
      </div>
    );
  }
  return (
    <section role="dialog" className="rc-detail ws-column" aria-label="Record details">
      <div className="ws-toolbar">
        <b>{row.values[table.fields[0].name] || "Untitled"}</b>
        <span className="ws-spacer" />
        <Tool
          icon={ChevronUp}
          label="Previous record"
          disabled={index <= 0}
          onClick={() => go(index - 1)}
        />
        <Tool
          icon={ChevronDown}
          label="Next record"
          disabled={index < 0 || index >= items.length - 1}
          onClick={() => go(index + 1)}
        />
        <Tool icon={Copy} label="Duplicate record" onClick={() => m.duplicate(row, table)} />
        <Tool icon={Trash2} label="Delete record" onClick={() => m.remove(table, [row])} />
        <Tool icon={X} label="Close record" onClick={() => m.open("")} />
      </div>
      <div className="ws-scroll rc-properties">
        {visible.map(render)}
        {!!hidden.length && (
          <>
            <p>Hidden in this view</p>
            {hidden.map(render)}
          </>
        )}
        <Button
          variant="primary"
          onClick={() => {
            m.open("");
            notify("Changes saved");
          }}
        >
          Save changes
        </Button>
      </div>
    </section>
  );
}
function ImageField({ value, change }: { value: string; change: (v: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  function attach(f?: File) {
    if (!f) return;
    if (f.size > 1000000 || !["image/jpeg", "image/webp", "image/png"].includes(f.type))
      return notify("Choose a PNG, WebP or JPG under 1 MB");
    const reader = new FileReader();
    reader.addEventListener("load", () => change(String(reader.result)));
    reader.readAsDataURL(f);
  }
  return (
    <div className="rc-image">
      {value && (
        <>
          <CellValue f={{ name: "Preview", kind: "Preview", width: 120 }} v={value} />
          <Tool icon={X} label="Remove image" onClick={() => change("")} />
        </>
      )}
      <input
        type="file"
        ref={input}
        accept="image/png,image/webp,image/jpeg"
        hidden
        onChange={(e) => {
          attach(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <Button onClick={() => input.current?.click()}>
        <ImagePlus size={14} />
        Add image
      </Button>
    </div>
  );
}
