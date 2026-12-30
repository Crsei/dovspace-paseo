import { useState } from "react";
import { ArrowLeft, Download, FilePlus, FolderOpen, Play, Save } from "lucide-react";
import { Button, Modal } from "../ui";
import type { RecordsModel, Condition } from "./records-model";
import { uid } from "./records-model";
import { field, makeTable, type Table } from "./records-data";

export function Backstage({ m }: { m: RecordsModel }) {
  const [panel, show] = useState("About");
  const [name, rename] = useState("Database");
  function run(label: string) {
    if (label === "Back") m.page(false);
    else if (label === "Open") m.openFile("Open base");
    else if (label === "Export database") m.saveBase();
    else show(label);
  }
  return (
    <div className="rc-backstage ws-split">
      <nav>
        {["Back", "New", "Open", "Export database", "About"].map((label) => (
          <button key={label} type="button" onClick={() => run(label)}>
            {label === "Back" && <ArrowLeft size={16} />} {label}
          </button>
        ))}
      </nav>
      <div className="ws-scroll">
        {panel === "About" ? (
          <>
            <h1>Database information</h1>
            <h2>{m.state.title || "Shadcnblocks"}</h2>
            <p>
              {m.tables.length} tables · {m.queries.length + 3} queries ·{" "}
              {(m.state.objects || []).filter((o) => o.kind === "Forms").length + 2} forms ·{" "}
              {(m.state.objects || []).filter((o) => o.kind === "Reports").length + 2} reports
            </p>
            <p>
              Export a local database project (.dbstudio.json).
              <br />
              Import CSV and JSON tables from External data.
            </p>
          </>
        ) : (
          <>
            <h1>New database</h1>
            <p>Save the current database first if you want a copy.</p>
            <input
              aria-label="Database name"
              className="ws-input"
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <Button
              variant="primary"
              disabled={!name.trim()}
              onClick={() => {
                const initial = makeTable("Table1", [field("ID", "Number", 65), field("Name")], []);
                m.resetDatabase(initial, name.trim());
              }}
            >
              <FilePlus size={15} />
              Create database
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function identifier(source: string) {
  return source.trim().replace(/^\[|\]$/g, "");
}
function findField(t: Table, key: string) {
  const f = t.fields.find((col) => col.name.toLowerCase() === identifier(key).toLowerCase());
  if (!f) throw Error("Unknown field " + key);
  return f;
}
function conditions(t: Table, clause: string) {
  const tests: Condition[] = [];
  const any = /\s+or\s+/i.test(clause);
  if (any && /\s+and\s+/i.test(clause)) throw Error("Use either AND or OR in a single query.");
  for (const part of clause.split(/\s+(?:and|or)\s+/i).filter(Boolean)) {
    const parsed =
      /^(.+?)\s*(<>|!=|=|>=|<=|>|<|\blike\b|\bis not null\b|\bis null\b)\s*(.*)$/i.exec(
        part.trim(),
      );
    if (!parsed) throw Error("Expected a comparison such as Country = 'UK'.");
    const [, source, key, raw] = parsed;
    const ops: Record<string, string> = {
      "=": "is",
      "!=": "is not",
      "<>": "is not",
      ">": "greater than",
      "<": "less than",
      ">=": "at least",
      "<=": "at most",
      "is null": "is empty",
      "is not null": "is not empty",
      like: "contains",
    };
    const f = findField(t, source);
    let value = raw
      .trim()
      .replace(/^['"]|['"]$/g, "")
      .replace(/^%|%$/g, "");
    if (f.kind === "Checkbox") value = /^(true|yes|1)$/i.test(value) ? "1" : "0";
    tests.push({ id: uid(), field: f.name, op: ops[key.toLowerCase()], value });
  }
  return { tests, any };
}
export function parseSelect(sql: string, tables: Table[]) {
  const match =
    /^select\s+(.+?)\s+from\s+(\[[^\]]+\]|\w+)(?:\s+where\s+(.+?))?(?:\s+order by\s+(.+?)(?:\s+(asc|desc))?)?(?:\s+limit\s+(\d+))?$/i.exec(
      sql.trim().replace(/;$/, "").replace(/\s+/g, " "),
    );
  if (!match)
    throw Error("Enter SELECT columns FROM table, optionally with WHERE, ORDER BY or LIMIT.");
  const [, fields, source, where, sort, order, limit] = match;
  const table = tables.find((t) => t.name.toLowerCase() === identifier(source).toLowerCase());
  if (!table) throw Error("Table not found: " + source);
  const projection =
    fields === "*"
      ? table.fields.map((f) => f.name)
      : fields.split(",").map((key) => findField(table, key).name);
  const { tests, any } = conditions(table, where || "");
  return {
    projection,
    source: table.name,
    filters: tests,
    any,
    sort: sort ? findField(table, sort).name : "",
    descending: order?.toLowerCase() === "desc",
    limit: limit ? Number(limit) : undefined,
  };
}
function validation(tables: Table[]) {
  const results: string[] = [];
  for (const table of tables) {
    if (
      table.fields[0].name === "ID" &&
      new Set(table.rows.map((row) => row.values.ID)).size !== table.rows.length
    )
      results.push(table.name + " · Duplicate ID");
    for (const col of table.fields) {
      const invalid = table.rows.filter((row) => {
        const value = row.values[col.name];
        if (!value) return col === table.fields[0];
        if (col.choices) return !col.choices.includes(value);
        if (col.kind === "Number" || col.kind === "Currency")
          return !Number.isFinite(Number(value));
        return false;
      });
      if (invalid.length)
        results.push(table.name + " · " + col.name + " · " + invalid.length + " invalid values");
    }
  }
  return results;
}
export function StudioDialog({ m }: { m: RecordsModel }) {
  const { dialog, table } = m;
  const [name, input] = useState("");
  const [sql, write] = useState(
    dialog === "Filter records" ? "" : "SELECT * FROM [" + table.name + "];",
  );
  const [source, choose] = useState(table.name);
  const [message, report] = useState("");
  const close = () => m.open("");
  const query = dialog === "SQL Query";
  const filtering = dialog === "Filter records";
  const objects = ["Form", "Report", "Macro"];
  const creating = objects.includes(dialog);
  const errors = dialog === "Validate database" ? validation(m.tables) : [];
  function apply() {
    try {
      if (filtering) {
        const { tests, any } = conditions(table, sql);
        m.patch({ filters: tests, any });
      } else {
        const title =
          name.trim() ||
          (query ? "Query" : dialog) +
            " " +
            (m.queries.length + (m.state.objects?.length || 0) + 1);
        if (
          m.tableBy(title) ||
          m.queries.some((q) => q.name === title) ||
          m.state.objects?.some((o) => o.name === title)
        )
          throw Error("Use a unique name");
        if (query) {
          const next = parseSelect(sql, m.tables);
          m.set({ ...m.state, queries: [...m.queries, { ...next, name: title }] });
        } else if (creating) {
          const kind = dialog === "Form" ? "Forms" : dialog === "Report" ? "Reports" : "Macros";
          m.set({
            ...m.state,
            objects: [...(m.state.objects || []), { name: title, kind, source }],
          });
        }
        m.switchTab(title);
      }
      close();
    } catch (e) {
      report(e instanceof Error ? e.message : "Cannot use this query");
    }
  }
  return (
    <Modal
      open
      title={dialog}
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Close</Button>
          {(query || filtering || creating) && (
            <Button variant="primary" onClick={apply}>
              {query ? (
                <>
                  <Play size={14} />
                  Run
                </>
              ) : filtering ? (
                "OK"
              ) : (
                "Create"
              )}
            </Button>
          )}
        </>
      }
    >
      <div className="rc-studio">
        {(query || creating) && (
          <label>
            Name
            <input
              aria-label="Name"
              className="ws-input"
              value={name}
              onChange={(e) => input(e.target.value)}
              placeholder={query ? "Query name" : dialog + " name"}
            />
          </label>
        )}
        {(query || filtering) && (
          <>
            <label>
              {query ? "SQL" : "WHERE expression"}
              <textarea
                className="ws-input"
                value={sql}
                aria-label={query ? "SQL" : "WHERE expression"}
                onChange={(e) => write(e.target.value)}
                placeholder="Country = 'UK'"
              />
            </label>
            {query && (
              <>
                <p>
                  Select columns with optional WHERE, ORDER BY and LIMIT. Use brackets for names
                  containing spaces.
                </p>
                {m.tables.map((t) => (
                  <Button key={t.name} onClick={() => write("SELECT * FROM [" + t.name + "];")}>
                    {t.name}
                  </Button>
                ))}
              </>
            )}
          </>
        )}
        {creating && (
          <label>
            Record source
            <select className="ws-input" value={source} onChange={(e) => choose(e.target.value)}>
              {m.tables.map((t) => (
                <option key={t.name}>{t.name}</option>
              ))}
            </select>
          </label>
        )}
        {dialog === "Validate database" && (
          <>
            <p>
              {m.tables.length} tables checked · {errors.length} issues
            </p>
            {errors.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </>
        )}
        {dialog === "New data source" && (
          <>
            <p>
              Import a local CSV, TSV or JSON file into a new table or append rows to the current
              table.
            </p>
            <Button
              onClick={() => {
                close();
                m.openFile("Import data");
              }}
            >
              <FolderOpen size={15} />
              Browse…
            </Button>
            <Button
              onClick={() => {
                close();
                m.openFile("Append records");
              }}
            >
              <Download size={15} />
              Append records
            </Button>
            <Button
              onClick={() => {
                close();
                m.openFile("Open base");
              }}
            >
              <FolderOpen size={15} />
              Database file
            </Button>
          </>
        )}
        {dialog === "About database studio" && (
          <>
            <p>
              Design tables, filter records, build SELECT queries and view reports on this device.
            </p>
            <Button onClick={m.saveBase}>
              <Save size={15} />
              Export database
            </Button>
          </>
        )}
        {message && <p role="alert">{message}</p>}
      </div>
    </Modal>
  );
}
