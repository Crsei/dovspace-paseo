import { Plus, Trash2 } from "lucide-react";
import { Button, Tool } from "../ui";
import { columns, values, type Doc } from "./control-model";
import type { Theme } from "../shell";

export interface Rule {
  id: string;
  field: string;
  operator: string;
  term: string;
}
export interface Criteria {
  mode: "all" | "any";
  rules: Rule[];
}
export const none: Criteria = { mode: "all", rules: [] };
export function accepts(row: Doc, query: Criteria) {
  const cells = values(row);
  const results = query.rules.map(({ field, operator, term }) => {
    const content = cells[columns.indexOf(field)]?.toLowerCase() || "";
    const test = term.toLowerCase().trim();
    switch (operator) {
      case "equals":
        return content === test;
      case "does not contain":
        return !content.includes(test);
      case "starts with":
        return content.startsWith(test);
      case "is empty":
        return !content || content === "—";
      default:
        return content.includes(test);
    }
  });
  return !results.length || (query.mode === "any" ? results.some(Boolean) : results.every(Boolean));
}
function options(labels: string[]) {
  return labels.map((label) => <option key={label}>{label}</option>);
}
export function Conditions({
  criteria: value,
  change,
}: {
  criteria: Criteria;
  change: (value: Criteria) => void;
}) {
  function edit(rule: Rule, patch: Partial<Rule>) {
    const rules = value.rules.slice();
    rules[rules.indexOf(rule)] = { ...rule, ...patch };
    change({ ...value, rules });
  }
  return (
    <div className="dc-rules">
      <label>
        Conditions
        <select
          aria-label="Match conditions"
          className="ws-input"
          value={value.mode}
          onChange={(e) => change({ ...value, mode: e.target.value === "all" ? "all" : "any" })}
        >
          <option value="all">Match all (AND)</option>
          <option value="any">Match any (OR)</option>
        </select>
      </label>
      {value.rules.map((rule) => (
        <div className="dc-condition" key={rule.id}>
          <select
            aria-label="Condition column"
            className="ws-input"
            value={rule.field}
            onChange={(e) => edit(rule, { field: e.target.value })}
          >
            {options(columns)}
          </select>
          <select
            aria-label="Comparison"
            className="ws-input"
            value={rule.operator}
            onChange={(e) => edit(rule, { operator: e.target.value })}
          >
            {options(["contains", "equals", "does not contain", "starts with", "is empty"])}
          </select>
          <input
            className="ws-input"
            placeholder="Value"
            aria-label="Condition value"
            value={rule.term}
            disabled={rule.operator === "is empty"}
            onChange={(e) => edit(rule, { term: e.target.value })}
          />
          <Tool
            label="Remove condition"
            icon={Trash2}
            onClick={() => change({ ...value, rules: value.rules.filter((r) => r !== rule) })}
          />
        </div>
      ))}
      <Button
        onClick={() =>
          change({
            ...value,
            rules: [
              ...value.rules,
              { id: crypto.randomUUID(), field: columns[0], operator: "contains", term: "" },
            ],
          })
        }
      >
        <Plus size={14} />
        Add condition
      </Button>
    </div>
  );
}
export interface Layout {
  theme: Theme;
  density: string;
  details: boolean;
  grid: boolean;
  tree: boolean;
  filters: boolean;
  group: string;
}
export const defaults: Layout = {
  theme: "system",
  density: "Compact",
  details: true,
  grid: false,
  tree: true,
  filters: false,
  group: "",
};
export function Appearance({
  layout: l,
  change,
}: {
  layout: Layout;
  change: (next: Layout) => void;
}) {
  return (
    <div className="dc-options">
      <label>
        Appearance
        <select
          value={l.theme}
          className="ws-input"
          onChange={(e) => change({ ...l, theme: e.target.value as Theme })}
        >
          <option value="light">Light</option>
          <option value="dark">Dark</option>
          <option value="system">System</option>
        </select>
      </label>
      <label>
        Row density
        <select
          value={l.density}
          className="ws-input"
          onChange={(e) => change({ ...l, density: e.target.value })}
        >
          {options(["Compact", "Comfortable"])}
        </select>
      </label>
      <label>
        Document details
        <select
          className="ws-input"
          value={l.details ? "show" : "hide"}
          onChange={(e) => change({ ...l, details: e.target.value === "show" })}
        >
          <option value="show">Shown beside the register</option>
          <option value="hide">Hidden</option>
        </select>
      </label>
      <label>
        Group by
        <select
          className="ws-input"
          value={l.group}
          onChange={(e) => change({ ...l, group: e.target.value })}
        >
          <option value="">No grouping</option>
          {options(columns)}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={l.grid}
          onChange={(e) => change({ ...l, grid: e.target.checked })}
        />
        Grid lines
      </label>
      <label>
        <input
          type="checkbox"
          checked={l.tree}
          onChange={(e) => change({ ...l, tree: e.target.checked })}
        />
        Show folder tree
      </label>
      <label>
        <input
          type="checkbox"
          checked={l.filters}
          onChange={(e) => change({ ...l, filters: e.target.checked })}
        />
        Show column filters
      </label>
    </div>
  );
}
export const entryDefaults = {
  number: "",
  revisionLabel: "P01",
  zone: "Sector A",
  originator: "HBR",
  suitability: "S0",
  ready: false,
  due: "",
};
export function UploadFields({
  meta,
  edit,
}: {
  meta: typeof entryDefaults;
  edit: (m: typeof entryDefaults) => void;
}) {
  return (
    <div className="dc-options">
      <label>
        Document number · optional
        <input
          className="ws-input"
          value={meta.number}
          onChange={(e) => edit({ ...meta, number: e.target.value })}
        />
      </label>
      <label>
        Revision label
        <input
          className="ws-input"
          value={meta.revisionLabel}
          onChange={(e) => edit({ ...meta, revisionLabel: e.target.value })}
        />
      </label>
      <label>
        Zone
        <select
          className="ws-input"
          value={meta.zone}
          onChange={(e) => edit({ ...meta, zone: e.target.value })}
        >
          {options(["Not set", "Sector A", "Sector B", "All sectors"])}
        </select>
      </label>
      <label>
        Originator
        <input
          className="ws-input"
          value={meta.originator}
          onChange={(e) => edit({ ...meta, originator: e.target.value })}
        />
      </label>
      <label>
        Suitability code
        <select
          className="ws-input"
          value={meta.suitability}
          onChange={(e) => edit({ ...meta, suitability: e.target.value })}
        >
          {options(["Not set", "S0", "S1", "S2", "S3", "A1"])}
        </select>
      </label>
      <label>
        Due date
        <input
          className="ws-input"
          type="date"
          value={meta.due}
          onChange={(e) => edit({ ...meta, due: e.target.value })}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={meta.ready}
          onChange={(e) => edit({ ...meta, ready: e.target.checked })}
        />
        Handover ready
      </label>
    </div>
  );
}
export function validateWorkspace(data: typeof import("./control-model").initial) {
  return (
    Array.isArray(data.documents) &&
    data.documents.every(
      (d) =>
        typeof d.id === "string" &&
        typeof d.title === "string" &&
        typeof d.file === "string" &&
        typeof d.content === "string" &&
        (!d.data || d.data.startsWith("data:")) &&
        Array.isArray(d.prior) &&
        Array.isArray(d.audit) &&
        Array.isArray(d.comments),
    ) &&
    Array.isArray(data.views) &&
    Array.isArray(data.folders) &&
    data.columns?.includes("File name") &&
    data.columns.every((v) => columns.includes(v)) &&
    !!data.projects?.HBR &&
    Array.isArray(data.baselines) &&
    Array.isArray(data.reviews)
  );
}
