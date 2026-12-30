import { useLayoutEffect, useRef, useState } from "react";
import {
  Bell,
  Bookmark,
  Bug,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Ellipsis,
  Goal,
  Layers,
  LayoutPanelTop,
  Link2,
  Plus,
  Search,
  SquareCheck,
  X,
} from "lucide-react";
import { Button, Header, Menu, Modal, Tool, download, notify, useHistory } from "../ui";
import { saveJson, openJson, tableCSV } from "./project-file";
import { navigate } from "../catalog";
import {
  calendar,
  groups,
  owners,
  plan,
  status,
  targetStates,
  task,
  types,
  type Issue,
} from "./planning-data";
import "./planning.css";

const issueIcons = [Bookmark, Bug, SquareCheck];
const tone: Record<string, string> = {
  "To do": "#71717a",
  "In progress": "#2267ee",
  "In review": "#2775d0",
  Done: "#16a34a",
};
const byIssue = (issue: Issue) => "ADM-" + issue.id;
const keyOf = (value: string, n: number) => value + n;
const menus: Record<string, string[]> = {
  File: [
    "Create issue",
    "Open project",
    "Save project",
    "Export issues as CSV",
    "Release timeline",
    "Team goals",
  ],
  Edit: ["Undo", "Redo", "Find issues"],
  Sprint: ["Complete sprint", "Edit sprint", "Add board column"],
};
type Target = (typeof plan.goals)[number];
function Control({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: string;
  options: string[];
  change: (next: string) => void;
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
      {options.map((item) => (
        <option key={item}>{item}</option>
      ))}
    </select>
  );
}
function Icon({ item }: { item: Issue }) {
  const C = issueIcons[types.indexOf(item.kind)] || Bookmark;
  return <C size={14} color={["#08a25a", "#e55445", "#2571f1"][types.indexOf(item.kind)]} />;
}
export default function Planning({ slug }: { slug: string }) {
  const timeline = slug === "release-timeline";
  const { state: s, set, save, undo, redo } = useHistory(plan);
  const [selected, select] = useState<number | null>(innerWidth >= 1000 ? 216 : null);
  const issue = s.issues.find((d) => d.id === selected);
  const [which, setGoal] = useState(0);
  const goal = s.goals[which];
  const [filter, search] = useState("");
  const [epic, group] = useState("All epics");
  const [sprint, choose] = useState("All sprints");
  const [mine, only] = useState(false);
  const [unit, units] = useState("Weeks");
  const [folded, collapse] = useState<number[]>([]);
  const [dialog, show] = useState("");
  const [text, write] = useState("");
  const [comments, switchFeed] = useState(true);
  const [tab, changeTab] = useState("Work");
  const viewport = useRef<HTMLDivElement>(null);
  const source = useRef<{
    id: number;
    x: number;
    start: number;
    length: number;
    edge: string;
  } | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [kind, setType] = useState("Task");
  const sprintNames = s.sprintNames || plan.sprintNames;
  const boardColumns = s.boardColumns || status;
  const [where, setPlan] = useState(sprintNames[0]);
  const [objective, setObjective] = useState(s.sprintGoal || "");
  const [formError, fail] = useState("");
  const current = s.issues.filter((d) => d.sprint === sprintNames[0]);
  const carry = current.filter((d) => d.state !== "Done");
  const inSection = dialog === "Complete sprint";

  const step = { Days: 55, Weeks: 28, Months: 12, Quarters: 6 }[unit] || 28;
  useLayoutEffect(() => {
    if (viewport.current) viewport.current.scrollLeft = step * 42 - 6;
  }, [step, timeline]);
  const filtered = s.issues.filter(
    (d) =>
      (!mine || d.owner === "You") &&
      (sprint === "All sprints" || d.sprint === sprint) &&
      (epic === "All epics" || groups[d.group] === epic) &&
      [byIssue(d), d.name, d.owner, d.tags.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()),
  );
  function patch(item: Issue, updates: Partial<Issue>, reason = "") {
    const issues = s.issues.slice();
    issues[issues.indexOf(item)] = {
      ...item,
      ...updates,
      audit: reason ? [reason, ...item.audit] : item.audit,
    };
    set({ ...s, issues });
  }
  function target(changes: Partial<Target>) {
    const goals = s.goals.slice();
    goals[which] = { ...goal, ...changes };
    set({ ...s, goals });
  }
  function fold(i: number) {
    collapse(folded.includes(i) ? folded.filter((n) => n !== i) : [...folded, i]);
  }
  function focus(id: number | null) {
    select(id);
    write("");
    switchFeed(true);
    show("");
  }
  function addIssue(item?: Issue) {
    const id = Math.max(240, ...s.issues.map((d) => d.id)) + 1;
    let next = task(id, text.trim(), Math.max(0, groups.indexOf(epic)));
    next.owner = "You";
    next.sprint = where;
    next.kind = kind;
    next.state = boardColumns[0];
    if (item) next = { ...item, id, name: item.name + " copy", comments: [], links: [] };
    set({ ...s, issues: [next, ...s.issues] });
    search("");
    focus(id);
  }
  function command(label: string) {
    write("");
    fail("");
    switch (label) {
      case "Open project":
        openJson<typeof plan>(
          (value) =>
            Array.isArray(value.issues) &&
            value.goals?.length >= 3 &&
            value.issues.every(
              (d) =>
                Number.isInteger(d.id) &&
                typeof d.name === "string" &&
                Number.isInteger(d.group) &&
                Array.isArray(d.tags) &&
                Array.isArray(d.checks) &&
                Array.isArray(d.audit) &&
                Array.isArray(d.links) &&
                Array.isArray(d.questions) &&
                Array.isArray(d.comments),
            ) &&
            value.goals.every(
              (g) => typeof g.title === "string" && Array.isArray(g.entries.Updates),
            ),
          (value) => {
            set(value);
            setGoal(0);
            focus(value.issues[0]?.id ?? null);
            group("All epics");
            search("");
            choose("All sprints");
            only(false);
          },
        );
        return;
      case "Save project":
        save();
        saveJson("release-project", s);
        return;
      case "Export issues as CSV":
        download(
          "release-issues.csv",
          tableCSV([
            [
              "Issue",
              "Title",
              "Type",
              "Status",
              "Owner",
              "Epic",
              "Sprint",
              "Points",
              "Start",
              "End",
            ],
            ...filtered.map((d) => [
              byIssue(d),
              d.name,
              d.kind,
              d.state,
              d.owner,
              groups[d.group],
              d.sprint,
              d.points,
              calendar(d.start),
              calendar(d.start + d.length - 1),
            ]),
          ]),
          "text/csv;charset=utf-8",
        );
        return;
      case "Find issues":
        if (timeline) {
          searchInput.current?.focus();
          searchInput.current?.select();
        } else show(label);
        return;
      case "Edit sprint":
        setObjective(s.sprintGoal || "");
        write(sprintNames[0]);
        show(label);
        return;
      case "Complete sprint":
        setPlan(sprintNames[1]);
        show(label);
        return;
      case "Add board column":
        show(label);
        return;
      case "Undo":
        undo?.();
        return;
      case "Redo":
        redo?.();
        return;
      case "Save":
        save();
        return;
      case "Export issues":
        download("release-issues.json", JSON.stringify(s.issues, null, 2), "application/json");
        return;
      case "Release timeline":
        navigate("release-timeline");
        return;
      case "Team goals":
        navigate("team-goals");
        return;
      case "Duplicate issue":
        if (issue) addIssue(issue);
        return;
      case "Copy issue":
        if (issue)
          navigator.clipboard.writeText(byIssue(issue) + " " + issue.name).then(
            () => notify("Issue copied"),
            () => notify("Clipboard unavailable"),
          );
        return;
      case "Create issue":
        setPlan(sprint === "All sprints" ? sprintNames[0] : sprint);
        setType("Task");
        show(label);
        return;
      case "Delete issue":
      case "Link an issue":
      case "Post update":
        show(label);
        return;
      default:
        choose(label);
        if (!timeline) navigate("release-timeline");
    }
  }
  const headMenus = Object.entries(menus).map(([label, items]) => (
    <Menu
      key={label}
      trigger={label}
      items={items.map((k) => ({
        label: k,
        onClick: () => command(k),
        disabled:
          (!issue && ["Duplicate issue", "Delete issue"].includes(k)) ||
          (k === "Undo" && !undo) ||
          (k === "Redo" && !redo),
      }))}
    />
  ));
  function gridRow(item: Issue) {
    const color = tone[item.state] || "#7c3aed";
    return (
      <div key={item.id} className="pl-line" aria-current={item.id === selected}>
        <button className="pl-sticky" type="button" onClick={() => focus(item.id)}>
          <Icon item={item} />
          <span>{byIssue(item)}</span>
          <b>{item.name}</b>
          {item.state === "Done" && <CheckCircle2 size={15} color={color} />}
        </button>
        <button
          type="button"
          className="pl-block"
          aria-label={item.name + " dates"}
          title={calendar(item.start) + " – " + calendar(item.start + item.length)}
          style={{
            left: "calc(var(--pl-left) + " + item.start * step + "px)",
            width: item.length * step,
            background: "color-mix(in srgb," + color + " 16%,var(--bg))",
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            source.current = {
              x: e.clientX,
              id: item.id,
              start: item.start,
              length: item.length,
              edge: (e.target as HTMLElement).dataset.edge || "",
            };
          }}
          onPointerMove={(e) => {
            const drag = source.current;
            if (drag?.id !== item.id) return;
            const dx = e.clientX - drag.x;
            if (!drag.edge) {
              e.currentTarget.style.translate = dx + "px";
              return;
            }
            const left = drag.edge === "start";
            const width = Math.max(step, item.length * step + (left ? -dx : dx));
            e.currentTarget.style.width = width + "px";
            if (left) e.currentTarget.style.translate = item.length * step - width + "px";
          }}
          onPointerUp={(e) => {
            if (!source.current) return;
            const drag = source.current;
            const delta = Math.round((e.clientX - drag.x) / step);
            let length = item.length,
              start = item.start;
            if (drag.edge === "start") {
              start = Math.max(0, Math.min(start + length - 1, start + delta));
              length += item.start - start;
            } else if (drag.edge === "end")
              length = Math.max(1, Math.min(112 - start, length + delta));
            else start = Math.max(0, Math.min(112 - length, start + delta));
            e.currentTarget.style.translate = "";
            e.currentTarget.style.width = item.length * step + "px";
            if (length !== item.length || start !== item.start)
              patch(
                item,
                { start, length },
                "Dates changed to " + calendar(start) + " – " + calendar(start + length - 1),
              );
            source.current = null;
          }}
          onPointerCancel={(e) => {
            source.current = null;
            e.currentTarget.style.translate = "";
            e.currentTarget.style.width = item.length * step + "px";
          }}
          onKeyDown={(e) => {
            if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
            e.preventDefault();
            const stepBy = e.key === "ArrowLeft" ? -1 : 1;
            patch(
              item,
              e.shiftKey
                ? { length: Math.max(1, Math.min(112 - item.start, item.length + stepBy)) }
                : { start: Math.max(0, Math.min(112 - item.length, item.start + stepBy)) },
              "Issue rescheduled",
            );
          }}
          onClick={() => focus(item.id)}
        >
          <span data-edge="start" />
          <i>{item.owner[0]}</i>
          {item.name}
          <span data-edge="end" />
        </button>
      </div>
    );
  }
  const board = (
    <section className="ws-column pl-main">
      <div className="ws-toolbar">
        <label className="pl-filter">
          <Search size={15} />
          <input
            ref={searchInput}
            value={filter}
            onChange={(e) => search(e.target.value)}
            placeholder="Find issues"
          />
        </label>
        <Control
          label="Epic filter"
          value={epic}
          options={["All epics", ...groups]}
          change={group}
        />
        <button
          type="button"
          className="pl-only"
          role="switch"
          aria-checked={mine}
          onClick={() => only(!mine)}
        >
          <i />
          Only mine
        </button>
        {sprint !== "All sprints" && (
          <Button variant="ghost" onClick={() => choose("All sprints")}>
            {sprint}
            <X size={12} />
          </Button>
        )}
        <span className="ws-spacer" />
        <Control
          label="Time scale"
          value={unit}
          options={["Weeks", "Months", "Quarters", "Days"]}
          change={units}
        />
        <Button
          onClick={() => {
            if (viewport.current) viewport.current.scrollLeft = step * 42 - 6;
          }}
        >
          Today
        </Button>
      </div>
      <div className="ws-scroll" ref={viewport}>
        <div
          className="pl-schedule"
          style={{
            width: "calc(var(--pl-left) + " + step * 112 + "px)",
            backgroundSize: step * 7 + "px 100%",
            backgroundPositionX: "var(--pl-left)",
          }}
        >
          <div className="pl-line pl-weeks">
            <strong className="pl-sticky">Work</strong>
            <div>
              <div className="pl-months">
                {[
                  "September 2026",
                  "October 2026",
                  "November 2026",
                  "December 2026",
                  "January 2027",
                ].map((month, i) => (
                  <span key={month} style={{ width: [17, 31, 30, 31, 3][i] * step }}>
                    {month}
                  </span>
                ))}
              </div>
              <div className="pl-months">
                {Array.from({ length: 16 }, (_, i) => calendar(i * 7)).map((day) => (
                  <span key={day} style={{ width: step * 7 }}>
                    {day}
                  </span>
                ))}
              </div>
            </div>
          </div>
          {groups.map((name, i) => {
            const rows = filtered.filter((d) => d.group === i);
            if (!rows.length) return null;
            return (
              <div key={name}>
                <div className="pl-line pl-group">
                  <button
                    type="button"
                    className="pl-sticky"
                    aria-expanded={!folded.includes(i)}
                    onClick={() => fold(i)}
                  >
                    {folded.includes(i) ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                    <Layers size={16} color="#2563eb" />
                    {name}
                  </button>
                  <button type="button" onClick={() => group(name)}>
                    <span>{name}</span>
                  </button>
                </div>
                {!folded.includes(i) && rows.map(gridRow)}
              </div>
            );
          })}
          <div
            className="pl-today"
            style={{ left: "calc(var(--pl-left) + " + 48 * step + "px)" }}
          />
        </div>
        {!filtered.length && (
          <div className="pl-empty">
            No matching issues.{" "}
            <Button
              onClick={() => {
                group("All epics");
                choose("All sprints");
                only(false);
                search("");
              }}
            >
              Clear filters
            </Button>
          </div>
        )}
      </div>
    </section>
  );
  function goalRow(index: number) {
    const rows = s.issues.filter((item) => item.group === index);
    const percent = Math.round(
      (100 * rows.filter((i) => i.state === "Done").length) / Math.max(1, rows.length),
    );
    const label = percent === 100 ? "Done" : percent || index === 3 ? "In progress" : "To do";
    return (
      <button
        key={index}
        className="pl-goal-row"
        type="button"
        onClick={() => {
          group(groups[index]);
          show("Epic issues");
        }}
      >
        <span>
          <Layers size={14} color="#2563eb" />
          {groups[index]}
          <span className="ws-spacer" />
          {percent}%
        </span>
        <b>
          <em style={{ background: tone[label] }} />
          {label}
        </b>
        <i>{rows[0]?.owner[0]}</i>
      </button>
    );
  }
  const columns = (
    <div className="pl-goal-row">
      <span>Name</span>
      <span>Status</span>
      <span>Owner</span>
    </div>
  );
  const goals = (
    <section className="ws-scroll pl-goals">
      <div className="pl-about">
        <Menu
          trigger="Goals"
          items={s.goals.map((g, i) => ({
            label: g.title,
            checked: i === which,
            onClick: () => setGoal(i),
          }))}
        />
        <div className="pl-heading">
          <Goal size={20} color="var(--accent)" />
          <input
            aria-label="Goal title"
            value={goal.title}
            onChange={(e) => target({ title: e.target.value })}
          />
          <Control
            label="Goal status"
            value={goal.status}
            options={targetStates}
            change={(value) => target({ status: value })}
          />
          <Control
            label="Target month"
            value={goal.month}
            options={["Oct 2026", "Nov 2026", "Dec 2026", "Jan 2027", "Feb 2027", "Mar 2027"]}
            change={(month) => target({ month })}
          />
          <Button onClick={() => target({ following: !goal.following })}>
            <Bell size={15} />
            {goal.following ? "Following" : "Follow"}
          </Button>
        </div>
        <div className="pl-tabs">
          {["About", "Updates", "Work", "Learnings", "Risks", "Decisions"].map((v) => (
            <button key={v} type="button" aria-pressed={v === tab} onClick={() => changeTab(v)}>
              {v}
              {v === "Updates" ? " " + goal.entries.Updates.length : ""}
            </button>
          ))}
        </div>
      </div>
      {tab === "Work" && (
        <div className="pl-work">
          <h3>Contributing work</h3>
          <div className="pl-group-table">
            {columns}
            <div className="pl-summary">
              Epics {which ? 1 : 2}
              <progress value={which ? 1 : 2} max={4} />
              To do {which ? 0 : 1}　 In progress 1　 Done 0
            </div>
            {which ? goalRow(which === 1 ? 0 : 2) : [goalRow(1), goalRow(3)]}
          </div>
          {!which && (
            <>
              <h3>Contributing from sub-goals</h3>
              <div className="pl-group-table">
                {columns}
                {s.goals.slice(1).map((g, i) => (
                  <div key={g.title}>
                    <div className="pl-goal-row">
                      <span>
                        <Tool
                          icon={folded.includes(i) ? ChevronRight : ChevronDown}
                          label="Collapse"
                          onClick={() => fold(i)}
                        />
                        <CircleDot size={14} color="#2563eb" />
                        <button type="button" onClick={() => setGoal(i + 1)}>
                          {g.title}
                        </button>
                      </span>
                      <b>
                        <em />
                        {g.status}
                      </b>
                      <i>{g.owner[0]}</i>
                    </div>
                    {!folded.includes(i) && goalRow(i === 0 ? 0 : 2)}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {tab === "About" && (
        <textarea
          aria-label="Goal description"
          value={goal.about}
          onChange={(e) => target({ about: e.target.value })}
        />
      )}
      {goal.entries[tab] && (
        <div className="pl-work">
          <h3>{tab}</h3>
          <Button onClick={() => command("Post update")}>
            <Plus size={14} />
            Post update
          </Button>
          {goal.entries[tab].map((item, i) => (
            <p key={keyOf(item, i)}>{item}</p>
          ))}
        </div>
      )}
      <div className="pl-meta">
        <small>Owner</small>
        <Control
          label="Owner"
          value={goal.owner}
          options={owners}
          change={(owner) => target({ owner })}
        />
        <small>Type</small>
        <span>
          <Goal size={15} color="#2563eb" /> Objective
        </span>
        <small>Parent goal</small>
        <button type="button" onClick={() => setGoal(0)}>
          {which ? s.goals[0].title : "None"}
        </button>
      </div>
    </section>
  );
  const detail = issue && (
    <aside className="pl-detail ws-column">
      <div className="ws-toolbar">
        <Icon item={issue} />
        {byIssue(issue)}
        <span className="ws-spacer" />
        <Menu
          label="Issue actions"
          trigger={<Ellipsis size={16} />}
          items={["Copy issue", "Duplicate issue", "Delete issue"].map((label) => ({
            label,
            onClick: () => command(label),
          }))}
        />
        <Tool icon={X} label="Close" onClick={() => focus(null)} />
      </div>
      <div className="ws-scroll" key={issue.id}>
        <input
          className="pl-issue-title"
          aria-label="Issue title"
          value={issue.name}
          onChange={(e) => patch(issue, { name: e.target.value })}
        />
        {[
          ["Status", "state", boardColumns],
          ["Assignee", "owner", owners],
          ["Type", "kind", types],
          ["Priority", "priority", ["High", "Medium", "Low"]],
        ].map(([label, key, options]) => (
          <label className="pl-field" key={String(key)}>
            {label}
            <Control
              label={String(label)}
              value={String(issue[key as keyof Issue])}
              options={options as string[]}
              change={(value) =>
                patch(issue, { [String(key)]: value }, label + " changed to " + value)
              }
            />
          </label>
        ))}
        <label className="pl-field">
          Points
          <input
            type="number"
            min={0}
            value={issue.points}
            onChange={(e) => patch(issue, { points: +e.target.value })}
          />
        </label>
        <label className="pl-field">
          Epic
          <Control
            label="Epic"
            value={groups[issue.group]}
            options={groups}
            change={(v) => patch(issue, { group: groups.indexOf(v) }, "Moved to " + v)}
          />
        </label>
        <label className="pl-field">
          Sprint
          <Control
            label="Sprint"
            value={issue.sprint}
            options={sprintNames}
            change={(v) => patch(issue, { sprint: v }, "Scheduled for " + v)}
          />
        </label>
        <div className="pl-field">
          Labels
          <div>
            {issue.tags.map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => patch(issue, { tags: issue.tags.filter((label) => label !== t) })}
              >
                {t}
                <X size={12} />
              </button>
            ))}
            <input
              placeholder="Add a label"
              onKeyDown={(e) => {
                const v = e.currentTarget.value.trim();
                if (e.key === "Enter" && v) {
                  patch(issue, { tags: [...new Set([...issue.tags, v])] });
                  e.currentTarget.value = "";
                }
              }}
            />
          </div>
        </div>
        <textarea
          aria-label="Description"
          placeholder="Describe the issue…"
          value={issue.detail}
          onChange={(e) => patch(issue, { detail: e.target.value })}
        />
        {issue.id === 216 && (
          <>
            <h3>What done looks like</h3>
            <ul>
              <li>Choose two scenarios in the header.</li>
              <li>Show each difference with the same number format as its source cell.</li>
              <li>Keep totals visible while scrolling.</li>
            </ul>
            <h3>Open questions</h3>
            {["Show deltas in a column or a second row?", "Include actuals in the comparison"].map(
              (q, i) => (
                <label key={q} className="pl-check">
                  <input
                    type="checkbox"
                    checked={issue.questions[i]}
                    onChange={() => {
                      const questions = issue.questions.slice();
                      questions[i] = !questions[i];
                      patch(issue, { questions });
                    }}
                  />
                  {q}
                </label>
              ),
            )}
          </>
        )}
        <h4>
          Subtasks　{issue.checks.filter((t) => t.done).length} of {issue.checks.length}
        </h4>
        {issue.checks.map((check, i) => (
          <div className="pl-check" key={keyOf(check.label, i)}>
            <label>
              <input
                type="checkbox"
                checked={check.done}
                onChange={() => {
                  const checks = issue.checks.slice();
                  checks[i] = { ...check, done: !check.done };
                  patch(issue, { checks }, "Changed " + check.label);
                }}
              />
              {check.label}
            </label>
            <Tool
              label={"Remove " + check.label}
              icon={X}
              onClick={() => patch(issue, { checks: issue.checks.filter((c) => c !== check) })}
            />
          </div>
        ))}
        <input
          className="ws-input"
          placeholder="Add a subtask"
          onKeyDown={(e) => {
            const v = e.currentTarget.value.trim();
            if (e.key === "Enter" && v) {
              patch(issue, { checks: [...issue.checks, { label: v, done: false }] });
              e.currentTarget.value = "";
            }
          }}
        />
        <h4>
          Linked issues{" "}
          <Tool icon={Plus} label="Link an issue" onClick={() => command("Link an issue")} />
        </h4>
        {s.issues
          .filter((d) => issue.links.includes(d.id))
          .map((d) => (
            <div key={d.id} className="pl-check">
              <button type="button" onClick={() => focus(d.id)}>
                <Link2 size={13} /> {byIssue(d)} {d.name}
              </button>
              <Tool
                label="Remove link"
                icon={X}
                onClick={() => patch(issue, { links: issue.links.filter((id) => id !== d.id) })}
              />
            </div>
          ))}
        <label className="pl-field">
          Start
          <Control
            label="Start"
            value={calendar(issue.start)}
            options={Array.from({ length: 112 }, (_, i) => calendar(i))}
            change={(v) =>
              patch(issue, { start: Array.from({ length: 112 }, (_, i) => calendar(i)).indexOf(v) })
            }
          />
        </label>
        <label className="pl-field">
          Days
          <input
            type="number"
            min={1}
            max={30}
            value={issue.length}
            onChange={(e) => patch(issue, { length: Math.max(1, Math.min(30, +e.target.value)) })}
          />
        </label>
        <div className="pl-tabs">
          <button aria-pressed={comments} type="button" onClick={() => switchFeed(true)}>
            Comments {issue.comments.length}
          </button>
          <button aria-pressed={!comments} type="button" onClick={() => switchFeed(false)}>
            History
          </button>
        </div>
        {(comments ? issue.comments : issue.audit).map((c, i) => (
          <p key={keyOf(c, i)}>{c}</p>
        ))}
        {comments && (
          <>
            <input
              className="ws-input"
              placeholder="Write a comment…"
              value={text}
              onChange={(e) => write(e.target.value)}
            />
            <Button
              disabled={!text.trim()}
              variant="primary"
              onClick={() => {
                patch(issue, { comments: [...issue.comments, "You · " + text] }, "Added a comment");
                write("");
              }}
            >
              Comment
            </Button>
          </>
        )}
      </div>
    </aside>
  );
  const selecting = ["Find issues", "Link an issue", "Epic issues"].includes(dialog);
  function submit() {
    if (dialog === "Add board column") {
      if (boardColumns.includes(text.trim())) return fail("Column already exists");
      set({ ...s, boardColumns: [...boardColumns, text.trim()] });
      notify("Board column added to Status");
    }
    if (dialog === "Edit sprint") {
      if (sprintNames.slice(1).includes(text.trim())) return fail("Sprint name is already in use");
      const next = structuredClone(s);
      next.sprintGoal = objective;
      next.sprintNames = [text.trim(), ...sprintNames.slice(1)];
      for (const row of next.issues) if (row.sprint === sprintNames[0]) row.sprint = text.trim();
      set(next);
      setPlan(text.trim());
      choose("All sprints");
    }
    if (dialog === "Complete sprint") {
      const next = structuredClone(s);
      for (const row of next.issues) {
        if (row.sprint !== sprintNames[0]) continue;
        row.audit.unshift("Completed " + sprintNames[0]);
        row.sprint = row.state === "Done" ? "Closed · " + sprintNames[0] : where;
      }
      next.sprintNames = [
        sprintNames[1],
        "Sprint " + (Number(sprintNames[1].match(/\d+/)?.[0] || 42) + 1),
        "Backlog",
      ];
      next.sprintGoal = "";
      set(next);
      setPlan(next.sprintNames[0]);
      choose("All sprints");
      notify("Completed " + sprintNames[0]);
    }
    if (dialog === "Create issue") {
      addIssue();
      return;
    }
    if (dialog === "Delete issue" && issue) {
      set({ ...s, issues: s.issues.filter((d) => d !== issue) });
      focus(null);
      return;
    }
    if (dialog === "Post update")
      target({ entries: { ...goal.entries, [tab]: [text, ...goal.entries[tab]] } });
    show("");
    write("");
  }
  return (
    <>
      <Header
        icon={LayoutPanelTop}
        subtitle={headMenus}
        undo={undo}
        redo={redo}
        actions={
          <Button variant="primary" onClick={() => command("Create issue")}>
            <Plus size={15} />
            Create issue
          </Button>
        }
      />
      <div className="pl-wrap ws-column">
        <div className="pl-mobile ws-toolbar">{headMenus}</div>
        <div className="pl-app ws-split">
          {timeline ? board : goals}
          {detail}
        </div>
      </div>
      <Modal
        title={dialog}
        open={!!dialog}
        onClose={() => show("")}
        footer={
          !selecting && (
            <>
              <Button onClick={() => show("")}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!inSection && dialog !== "Delete issue" && !text.trim()}
                onClick={submit}
              >
                {dialog === "Create issue" ? "Create" : dialog}
              </Button>
            </>
          )
        }
      >
        {inSection && (
          <div className="pl-fields">
            <h3>{sprintNames[0]}</h3>
            <p>
              {current.length - carry.length} completed · {carry.length} open
            </p>
            <label>
              Move open issues to
              <Control
                label="Destination"
                value={where}
                options={sprintNames.slice(1)}
                change={setPlan}
              />
            </label>
          </div>
        )}
        {dialog === "Create issue" && <p>It starts in the first column.</p>}
        {!inSection &&
          (dialog === "Delete issue" ? (
            <p>Delete {issue?.name}?</p>
          ) : (
            <input
              className="ws-input"
              aria-label={dialog}
              placeholder={
                selecting ? "Filter issues" : dialog === "Create issue" ? "Title" : "Enter a title"
              }
              value={text}
              onChange={(e) => write(e.target.value)}
            />
          ))}
        {dialog === "Create issue" && (
          <div className="pl-fields">
            <label>
              Type
              <Control label="Type" value={kind} options={types} change={setType} />
            </label>
            <label>
              Plan
              <Control label="Plan" value={where} options={sprintNames} change={setPlan} />
            </label>
          </div>
        )}
        {dialog === "Edit sprint" && (
          <div className="pl-fields">
            <label>
              Sprint goal
              <input
                className="ws-input"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
              />
            </label>
          </div>
        )}
        {formError && <p role="alert">{formError}</p>}
        {selecting && (
          <div className="pl-choices">
            {s.issues
              .filter(
                (item) =>
                  (dialog !== "Epic issues" || groups[item.group] === epic) &&
                  (byIssue(item) + " " + item.name).toLowerCase().includes(text.toLowerCase()),
              )
              .map((item) => (
                <Button
                  key={item.id}
                  variant="ghost"
                  disabled={
                    dialog === "Link an issue" && (issue === item || issue?.links.includes(item.id))
                  }
                  onClick={() => {
                    if (dialog === "Link an issue" && issue) {
                      patch(issue, { links: [...issue.links, item.id] }, "Linked " + byIssue(item));
                      show("");
                      write("");
                    } else focus(item.id);
                  }}
                >
                  <Icon item={item} />
                  {byIssue(item)} {item.name}
                </Button>
              ))}
          </div>
        )}
      </Modal>
    </>
  );
}
