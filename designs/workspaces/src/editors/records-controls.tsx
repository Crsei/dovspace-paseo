import { useState, useLayoutEffect, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Plus, X } from "lucide-react";
import { Button, Tool } from "../ui";
import { uid, type RecordsModel } from "./records-model";

export function Fields({
  m,
  label,
  children,
}: {
  m: RecordsModel;
  label: string;
  children: ReactNode;
}) {
  const [open, toggle] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [at, position] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    if (!open || !anchor.current || !box.current) return;
    const bounds = anchor.current.getBoundingClientRect();
    position({
      left: Math.max(6, Math.min(bounds.left, innerWidth - box.current.offsetWidth - 8)),
      top: bounds.bottom + 6,
    });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    function away(e: Event) {
      if (!box.current?.contains(e.target as Node) && !anchor.current?.contains(e.target as Node))
        toggle(false);
    }
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") {
        toggle(false);
        anchor.current?.focus();
      }
    }
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const { view, patch, table } = m;
  const group = label === "Group",
    sort = label === "Sort",
    hidden = label === "Hide fields";
  const groups = view.group ? [view.group, ...view.extraGroups] : [];
  const sorts = view.sort
    ? [{ field: view.sort, descending: view.descending }, ...view.extraSorts]
    : [];
  const active = group ? groups.map((field) => ({ field, descending: false })) : sorts;
  const list = table.fields.filter((f) => f.kind !== "Preview");
  function update(rules: typeof sorts) {
    const [head, ...tail] = rules;
    if (group) patch({ group: head?.field || "", extraGroups: tail.map((v) => v.field) });
    else patch({ sort: head?.field || "", descending: !!head?.descending, extraSorts: tail });
  }
  function add() {
    const next = list.find((f) => !active.some((a) => a.field === f.name));
    if (next) update([...active, { field: next.name, descending: false }]);
  }
  const [query, search] = useState("");
  const name = label.toLowerCase();
  const people = table.fields.filter((f) => f.kind === "Choice");
  return (
    <>
      <button
        type="button"
        className="ws-button ws-ghost"
        ref={anchor}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div className="rc-pop" ref={box} role="dialog" aria-label={label} style={at}>
            {hidden && (
              <>
                <input
                  type="search"
                  className="ws-input"
                  aria-label="Find a field"
                  placeholder="Find a field"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <div>
                  {table.fields
                    .slice(1)
                    .filter((f) => f.name.toLowerCase().includes(query.toLowerCase()))
                    .map((f) => (
                      <label key={f.name}>
                        <input
                          type="checkbox"
                          role="switch"
                          aria-label={"Show " + f.name}
                          checked={!view.hidden.includes(f.name)}
                          onChange={(e) =>
                            patch({
                              hidden: e.target.checked
                                ? view.hidden.filter((k) => k !== f.name)
                                : [...view.hidden, f.name],
                            })
                          }
                        />
                        {f.name}
                      </label>
                    ))}
                </div>
                <div className="rc-row">
                  <Button
                    variant="ghost"
                    onClick={() => patch({ hidden: table.fields.slice(1).map((f) => f.name) })}
                  >
                    Hide all
                  </Button>
                  <span className="ws-spacer" />
                  <Button variant="ghost" onClick={() => patch({ hidden: [] })}>
                    Show all
                  </Button>
                </div>
              </>
            )}
            {(group || sort) && (
              <>
                <p>{active.length ? label + " records by" : "No " + name + "s on this view"}</p>
                {active.map((a, i) => {
                  function change(field: string, descending: boolean) {
                    const next = active.slice();
                    next[i] = { field, descending };
                    update(next);
                  }
                  return (
                    <div className="rc-row" key={a.field}>
                      <select
                        aria-label="Field"
                        className="ws-input"
                        value={a.field}
                        onChange={(e) => change(e.target.value, a.descending)}
                      >
                        {list.map((f) => (
                          <option
                            key={f.name}
                            disabled={a.field !== f.name && active.some((v) => v.field === f.name)}
                          >
                            {f.name}
                          </option>
                        ))}
                      </select>
                      {sort && (
                        <select
                          aria-label="Direction"
                          className="ws-input"
                          value={a.descending ? "desc" : "asc"}
                          onChange={(e) => change(a.field, e.target.value === "desc")}
                        >
                          <option value="asc">First to last</option>
                          <option value="desc">Last to first</option>
                        </select>
                      )}
                      <Tool
                        label={"Remove " + name}
                        icon={X}
                        onClick={() => update(active.filter((v) => v !== a))}
                      />
                    </div>
                  );
                })}
                <Button variant="ghost" onClick={add} disabled={active.length >= list.length}>
                  <Plus size={14} />
                  Add {name}
                </Button>
              </>
            )}
            {label === "Colour" && (
              <>
                <p>Colour records by a single select field</p>
                <select
                  aria-label="Colour records by"
                  value={view.color}
                  className="ws-input"
                  onChange={(e) => patch({ color: e.target.value })}
                >
                  <option value="">No colour</option>
                  {people.map((f) => (
                    <option key={f.name}>{f.name}</option>
                  ))}
                </select>
              </>
            )}
            {label === "Filter" && (
              <>
                <p>{view.filters.length ? "Show records where" : "No filters on this view"}</p>
                {view.filters.map((c, i) => {
                  const field = table.fields.find((f) => f.name === c.field) || table.fields[0];
                  function change(settings: Partial<typeof c>) {
                    const filters = view.filters.slice();
                    filters[i] = { ...c, ...settings };
                    patch({ filters });
                  }
                  return (
                    <div key={c.id} className="rc-row">
                      {i === 0 ? (
                        <span>Where</span>
                      ) : (
                        <select
                          className="ws-input"
                          aria-label="Match"
                          value={view.any ? "or" : "and"}
                          onChange={(e) => patch({ any: e.target.value === "or" })}
                        >
                          <option>and</option>
                          <option>or</option>
                        </select>
                      )}
                      <select
                        className="ws-input"
                        aria-label="Field"
                        value={c.field}
                        onChange={(e) => change({ field: e.target.value, value: "", op: "is" })}
                      >
                        {list.map((f) => (
                          <option key={f.name}>{f.name}</option>
                        ))}
                      </select>
                      <select
                        className="ws-input"
                        aria-label="Operator"
                        value={c.op}
                        onChange={(e) => change({ op: e.target.value })}
                      >
                        {[
                          "contains",
                          "does not contain",
                          "is",
                          "is not",
                          "is empty",
                          "is not empty",
                          "greater than",
                          "less than",
                        ].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                      {!c.op.endsWith("empty") &&
                        (field.choices || field.kind === "Checkbox" ? (
                          <select
                            className="ws-input"
                            aria-label="Value"
                            value={c.value}
                            onChange={(e) => change({ value: e.target.value })}
                          >
                            <option value="">Choose…</option>
                            {field.choices?.map((v) => (
                              <option key={v}>{v}</option>
                            ))}
                            {field.kind === "Checkbox" && (
                              <>
                                <option value="1">Checked</option>
                                <option value="0">Unchecked</option>
                              </>
                            )}
                          </select>
                        ) : (
                          <input
                            className="ws-input"
                            aria-label="Value"
                            placeholder="Enter a value"
                            value={c.value}
                            onChange={(e) => change({ value: e.target.value })}
                          />
                        ))}
                      <Tool
                        icon={X}
                        label="Remove condition"
                        onClick={() =>
                          patch({ filters: view.filters.filter((v) => v.id !== c.id) })
                        }
                      />
                    </div>
                  );
                })}
                <Button
                  variant="ghost"
                  onClick={() =>
                    patch({
                      filters: [
                        ...view.filters,
                        { id: uid(), field: table.fields[0].name, op: "contains", value: "" },
                      ],
                    })
                  }
                >
                  <Plus size={14} />
                  Add condition
                </Button>
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
