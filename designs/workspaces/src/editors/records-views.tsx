import { ChevronDown, ChevronRight, Plus } from "lucide-react";
import { Button, Tool } from "../ui";
import { CellValue, Grid, grouped } from "./records-grid";
import { FieldInput } from "./records-dialogs";
import { money, type RecordsModel } from "./records-model";
import { type Field, type Row, type Table } from "./records-data";

function ListCells({
  fields,
  line,
  select,
}: {
  fields: Field[];
  line?: Row;
  select?: (r: Row) => void;
}) {
  const style = {
    gridTemplateColumns:
      "minmax(260px, 1.95fr) repeat(" + Math.max(1, fields.length - 1) + ", minmax(138px, 1fr))",
  };
  if (!line)
    return (
      <div className="rec-list-labels" style={style}>
        {fields.map((f) => (
          <span key={f.name}>{f.name}</span>
        ))}
      </div>
    );
  return (
    <button
      type="button"
      className="rec-list-line"
      aria-label={line.values[fields[0].name]}
      style={style}
      onClick={() => select?.(line)}
    >
      {fields.map((f) => (
        <span key={f.name}>
          <CellValue f={f} v={line.values[f.name]} />
        </span>
      ))}
    </button>
  );
}
function GroupRecord({ m, item, feedback }: { m: RecordsModel; item: Row; feedback?: Table }) {
  const nested =
    feedback?.rows.filter((line) => {
      if (feedback.name === "People") return line.values.Name === item.values.Owner;
      if (feedback.name === "Releases") return line.values.Release === item.values.Release;
      return line.values.Screen === item.values.Screen;
    }) || [];
  const folded = m.collapsed.includes(item.id);
  return (
    <div className="rec-list-item">
      {nested.length > 0 && (
        <Tool
          icon={folded ? ChevronRight : ChevronDown}
          label={(folded ? "Expand " : "Collapse ") + item.values.Screen}
          onClick={() => m.toggleFold(item.id)}
        />
      )}
      <ListCells fields={m.fields} line={item} select={() => m.record(item)} />
      {!!nested.length && !folded && feedback && (
        <div className="rec-nested">
          <ListCells fields={feedback.fields.slice(0, 5)} />
          {nested.map((report) => (
            <ListCells
              key={report.id}
              fields={feedback.fields.slice(0, 5)}
              line={report}
              select={() => m.record(report, {}, feedback)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
function NestedGroups({
  m,
  rows,
  relation,
  level,
}: {
  m: RecordsModel;
  rows: Row[];
  relation?: Table;
  level: number;
}) {
  const field = m.view.extraGroups[level];
  if (!field)
    return (
      <>
        {rows.map((item) => (
          <GroupRecord key={item.id} item={item} m={m} feedback={relation} />
        ))}
      </>
    );
  return (
    <>
      {grouped(rows, field, true).map(([value, items]) => {
        const key = field + value + items[0].id;
        const folded = m.collapsed.includes(key);
        return (
          <div key={key}>
            <button type="button" className="rc-subgroup" onClick={() => m.toggleFold(key)}>
              {folded ? <ChevronRight size={14} /> : <ChevronDown size={14} />} {field} ·{" "}
              {value || "Empty"} ({items.length})
            </button>
            {!folded && <NestedGroups m={m} rows={items} relation={relation} level={level + 1} />}
          </div>
        );
      })}
    </>
  );
}
function List({ m }: { m: RecordsModel }) {
  const { view, table, rows } = m;
  const lookup: Record<string, string> = { Owner: "People", Release: "Releases" };
  const linked = m.tableBy(lookup[view.group]);
  const groupField = table.fields.find((f) => f.name === view.group);
  const relation: Record<string, string> = {
    Feedback: "Feedback",
    Owner: "People",
    Release: "Releases",
  };
  const feedback =
    view.relation && table.name === "Screens" ? m.tableBy(relation[view.relation]) : undefined;
  const groups = grouped(rows, view.group, true);
  return (
    <div className="ws-scroll rec-list" ref={m.scroll}>
      {groups.map(([key, items]) => {
        const related = linked?.rows.find((item) => item.values[linked.fields[0].name] === key);
        const collapsed = m.collapsed.includes(key);
        const extra = linked?.fields.slice(1, view.group === "Owner" ? 3 : 4) || [];
        return (
          <section key={key}>
            {groupField && (
              <div className={"rec-list-head " + (view.group === "Owner" ? "owner" : "")}>
                <Tool
                  icon={collapsed ? ChevronRight : ChevronDown}
                  label={(collapsed ? "Expand " : "Collapse ") + key}
                  onClick={() => m.toggleFold(key)}
                />
                <button type="button" onClick={() => m.toggleFold(key)}>
                  <span>{view.group}</span>
                  <b>
                    {groupField.kind === "Link" ? (
                      key
                    ) : groupField.kind === "Person" ? (
                      <>
                        <i className="rc-avatar">
                          {key
                            .split(" ")
                            .map((v) => v[0])
                            .join("")}
                        </i>
                        {key}
                      </>
                    ) : (
                      <CellValue f={groupField} v={key} />
                    )}
                    <small>{items.length}</small>
                  </b>
                </button>
                {related &&
                  extra.map((f) => (
                    <button
                      key={f.name}
                      type="button"
                      onClick={() => m.record(related, {}, linked)}
                    >
                      <span>{f.name}</span>
                      <CellValue f={f} v={related.values[f.name]} />
                    </button>
                  ))}
              </div>
            )}
            {!collapsed && (
              <>
                <ListCells fields={m.fields} />
                <NestedGroups m={m} rows={items} relation={feedback} level={0} />
                <button
                  className="rec-add"
                  type="button"
                  onClick={() => m.append(view.group ? { [view.group]: key } : {})}
                >
                  <Plus size={16} />
                  Add record
                </button>
              </>
            )}
          </section>
        );
      })}
      {!rows.length && <p>No matching records</p>}
    </div>
  );
}
function Board({ m }: { m: RecordsModel }) {
  const category =
    m.table.fields.find((f) => f.name === m.view.group) ||
    m.fields.find((f) => f.kind === "Choice") ||
    m.fields[0];
  const board = grouped(m.rows, category.name);
  for (const option of category.choices || [])
    if (!board.some(([name]) => name === option)) board.push([option, []]);
  function move(id: string, v: string) {
    const entry = m.rows.find((r) => r.id === id);
    if (entry) m.update(entry, category, v);
  }
  return (
    <div className="ws-scroll rec-board" ref={m.scroll}>
      {board.map(([v, lines]) => (
        <section
          key={v}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => move(e.dataTransfer.getData("application/x-record"), v)}
        >
          <div>
            <CellValue f={category} v={v} /> {lines.length}
            <span className="ws-spacer" />
            <Tool
              label="Add record"
              icon={Plus}
              onClick={() => m.record(undefined, { [category.name]: v })}
            />
          </div>
          {lines.map((r) => (
            <button
              type="button"
              key={r.id}
              onClick={() => m.record(r)}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("application/x-record", r.id)}
            >
              <b>{r.values[m.fields[0].name]}</b>
              {m.fields
                .slice(1)
                .filter((f) => f !== category && f.kind !== "Preview")
                .slice(0, 4)
                .map((f) => (
                  <div key={f.name}>
                    <CellValue f={f} v={r.values[f.name]} />
                  </div>
                ))}
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}
function SheetForm({ m }: { m: RecordsModel }) {
  const { row, fields } = m;
  return (
    <div className="ws-scroll rec-sheet-form">
      {!row ? (
        <p>No matching records</p>
      ) : (
        <div className="rec-form">
          <h2>{row.values[fields[1]?.name || fields[0].name]}</h2>
          {fields.map((f) => (
            <label key={f.name}>
              <span>{f.name}</span>
              <FieldInput
                f={f}
                value={row.values[f.name] || ""}
                change={(v) => m.update(row, f, v)}
              />
            </label>
          ))}
          <Button onClick={() => m.record(row)}>Open details</Button>
        </div>
      )}
    </div>
  );
}
function Report({ m }: { m: RecordsModel }) {
  const values = m.fields.filter((f) => f.kind === "Currency");
  return (
    <div className="ws-scroll rec-report">
      <article>
        <p>{m.rows.length} records</p>
        <h1>{m.active}</h1>
        <table>
          <thead>
            <tr>
              {m.fields.map((f) => (
                <th key={f.name}>{f.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.rows.map((row) => (
              <tr key={row.id}>
                {m.fields.map((f) => (
                  <td key={f.name}>
                    <CellValue f={f} v={row.values[f.name]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {values.map((f) => (
          <h3 key={f.name}>
            Total {f.name} ·{" "}
            {money.format(m.rows.reduce((a, r) => a + Number(r.values[f.name] || 0), 0))}
          </h3>
        ))}
      </article>
    </div>
  );
}
function Design({ m }: { m: RecordsModel }) {
  return (
    <div className="ws-scroll rec-report">
      <article>
        <h1>{m.table.name} · Design</h1>
        <table>
          <thead>
            <tr>
              <th>Field</th>
              <th>Data type</th>
              <th>Width</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {m.table.fields.map((f) => (
              <tr key={f.name}>
                <td>{f.name}</td>
                <td>{f.kind}</td>
                <td>{f.width} px</td>
                <td>
                  <Button onClick={() => m.beginField(f)}>Edit field</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Button onClick={() => m.beginField()}>Add a field</Button>
      </article>
    </div>
  );
}
export function Views({ m }: { m: RecordsModel }) {
  switch (m.view.mode) {
    case "List":
      return <List m={m} />;
    case "Board":
      return <Board m={m} />;
    case "Form":
      return <SheetForm m={m} />;
    case "Report":
      return <Report m={m} />;
    case "Design":
      return <Design m={m} />;
    default:
      return <Grid m={m} />;
  }
}
