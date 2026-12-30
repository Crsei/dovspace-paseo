import { useContext, useState } from "react";
import {
  BookOpen,
  Settings,
  Users,
  FileText,
  LayoutDashboard,
  ChartColumn,
  Ellipsis,
  Plus,
  Bell,
  CircleHelp,
  Info,
  ArrowLeft,
} from "lucide-react";
import { Button, Header, Menu, Modal, download, notify } from "../ui";
import { Shell } from "../shell";
import { defaults, blank, type Project, type Person } from "./legal-content";
import { useEditor } from "./legal-paper";

export interface Shelf {
  docs: Project[];
  contacts: Person[];
  templates: Project[];
  profile: string;
}
const tag = (p: Project) => p.status || (p.sent ? "Waiting for others" : "Draft");
const key = (p: Project) => p.documentId || "original";
function withoutShelf(p: Project) {
  const value = { ...p };
  delete value.shelf;
  return value;
}
function sample(title: string, status: string, idx: number) {
  const p = defaults(true, false);
  p.title = title;
  p.documentId = "demo-" + idx;
  p.status = status;
  p.sent = status !== "Draft";
  p.pages = p.pages.slice(0, 1);
  p.pages[0].title = title;
  p.people = p.people.slice(0, idx < 2 ? 1 : 2);
  p.pages[0].marks = p.pages[0].marks.filter((m) => m.owner === 0);
  return p;
}
const startTemplates = ["Confidentiality agreement", "Consulting agreement", "Employment offer"];
const statuses = ["Needs your signature", "Waiting for others", "Completed", "Drafts"];
const menu = [
  ["Overview", LayoutDashboard],
  ["Agreements", FileText],
  ["Templates", BookOpen],
  ["Reports", ChartColumn],
  ["Contacts", Users],
  ["Settings", Settings],
] as const;
function emptyShelf(agreement: boolean): Shelf {
  return {
    docs: agreement
      ? [
          sample("Studio lease renewal", "Voided", 0),
          sample("Partner confidentiality agreement", "Completed", 1),
          sample("Employment offer", "Draft", 2),
          sample("Website renewal agreement", "Waiting for others", 3),
          sample("Consulting services agreement", "Needs your signature", 4),
        ]
      : [],
    templates: [],
    contacts: [],
    profile: "Alex Morgan",
  };
}
const initial = { agreement: emptyShelf(true), book: emptyShelf(false) };
function fields(p: Project) {
  return p.pages.reduce((n, page) => n + page.marks.length, 0);
}
function quoteCSV(value: string) {
  return '"' + value.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"';
}
export function Library() {
  const { agreement, state, history, browse, setIndex, select, update, pickFile } = useEditor();
  const shell = useContext(Shell);
  const base = agreement ? "Agreements" : "Document library";
  const [tab, change] = useState(base);
  const [dialog, show] = useState("");
  const [target, pick] = useState<Project>();
  const [search, find] = useState("");
  const [order, sort] = useState("Last updated");
  const [status, filter] = useState("All");
  const [selected, choose] = useState<string[]>([]);
  const [user, contact] = useState<Person>();
  const [settings, section] = useState("My profile");
  const shelf = state.shelf || initial[agreement ? "agreement" : "book"];
  const [name, type] = useState(shelf.profile);
  const all = [...shelf.docs, state];
  const list = all.filter(
    (p) =>
      p.title.toLowerCase().includes(search.toLowerCase()) &&
      (status === "All" ||
        (status === "In progress" && statuses.slice(0, 2).includes(tag(p))) ||
        (status === "Drafts" && tag(p) === "Draft") ||
        tag(p) === status),
  );
  if (order === "Title") list.sort((a, b) => a.title.localeCompare(b.title));
  if (order === "Status") list.sort((a, b) => tag(a).localeCompare(tag(b)));
  function set(data: Partial<Shelf>) {
    update({ shelf: { ...shelf, ...data } });
  }
  function go(sectionName: string, category = "All") {
    filter(category);
    change(sectionName);
    find("");
    choose([]);
  }
  function open(doc: Project) {
    if (doc !== state)
      history.set({
        ...doc,
        shelf: {
          ...shelf,
          docs: [withoutShelf(state), ...shelf.docs.filter((k) => key(k) !== key(doc))],
        },
      });
    setIndex(0);
    select("");
    browse(false);
  }
  function prompt(action: string, row?: Project) {
    pick(row);
    show(action);
  }
  function create(label: string) {
    const next = target ? withoutShelf(target) : defaults(agreement, !agreement);
    next.title = label;
    next.status = "Draft";
    next.documentId = crypto.randomUUID();
    next.sent = false;
    next.activity = ["Created " + label];
    if (!target) {
      next.pages = agreement ? [{ ...next.pages[0], title: label, marks: [] }] : [blank()];
      if (agreement && shelf.contacts.length) next.people = shelf.contacts.slice(0, 4);
    }
    if (dialog === "Create template") {
      set({ templates: [...shelf.templates, next] });
      show("");
      return;
    }
    open(next);
  }
  function patchDocument(doc: Project, patch: Partial<Project>) {
    if (doc === state) update(patch);
    else set({ docs: shelf.docs.map((d) => (d === doc ? { ...doc, ...patch } : d)) });
  }
  function report(records: Project[]) {
    const csv = [
      ["Agreement", "Status", "Recipients", "Pages", "Fields"],
      ...records.map((d) => [
        d.title,
        tag(d),
        String(d.people.length),
        String(d.pages.length),
        String(fields(d)),
      ]),
    ];
    download(
      "agreements.csv",
      csv.map((row) => row.map(quoteCSV).join(",")).join("\r\n"),
      "text/csv",
    );
  }
  function card(d: Project) {
    const done = tag(d) === "Completed";
    return (
      <div className="lg-record" key={key(d)}>
        <input
          type="checkbox"
          aria-label={"Select " + d.title}
          checked={selected.includes(key(d))}
          onChange={() =>
            choose(
              selected.includes(key(d))
                ? selected.filter((s) => s !== key(d))
                : [...selected, key(d)],
            )
          }
        />
        <button type="button" onClick={() => open(d)}>
          <b>{d.title}</b>
          <small>
            {d.pages.length} pages · {fields(d)} {agreement ? "fields" : "objects"}
          </small>
        </button>
        <span>
          <span className="lg-chip">{tag(d)}</span>
        </span>
        <span>
          {agreement
            ? d.people
                .map((p) =>
                  p.name
                    .split(" ")
                    .map((s) => s[0])
                    .join(""),
                )
                .join(" · ")
            : d.author}
          {agreement && (
            <small>
              {done ? d.people.length : 0} of {d.people.length} signed
            </small>
          )}
        </span>
        <span>Today</span>
        <Menu
          label={"Actions for " + d.title}
          trigger={<Ellipsis size={14} />}
          items={[
            { label: "Open", onClick: () => open(d) },
            { label: "Rename", onClick: () => prompt("Rename", d) },
            { label: "Duplicate", onClick: () => prompt("Duplicate", d) },
            {
              label: "Download project",
              onClick: () =>
                download(
                  d.title + ".json",
                  JSON.stringify(withoutShelf(d), null, 2),
                  "application/json",
                ),
            },
            ...(agreement
              ? [
                  { label: "Save as template", onClick: () => prompt("Create template", d) },
                  {
                    label: "Void agreement",
                    disabled: done || tag(d) === "Voided",
                    onClick: () => patchDocument(d, { status: "Voided", sent: true }),
                  },
                ]
              : []),
            { label: "Delete", disabled: state === d, onClick: () => prompt("Delete", d) },
          ]}
        />
      </div>
    );
  }
  const stats = (
    <div className="lg-metrics">
      {statuses.map((label) => (
        <button type="button" key={label} onClick={() => go(base, label)}>
          {label}
          <strong>
            {all.filter((d) => tag(d) === (label === "Drafts" ? "Draft" : label)).length}
          </strong>
        </button>
      ))}
    </div>
  );
  const toolbar = (
    <section className="lg-row">
      <h1>{tab === "Reports" ? "Agreement insights" : tab}</h1>
      <span className="ws-spacer" />
      {tab === "Contacts" ? (
        <Button
          variant="primary"
          onClick={() => {
            contact(undefined);
            show("Add contact");
          }}
        >
          Add contact
        </Button>
      ) : tab === "Reports" ? (
        <Button variant="primary" onClick={() => report(all)}>
          Export report
        </Button>
      ) : (
        tab !== "Settings" && (
          <>
            {!agreement && (
              <>
                <Button onClick={() => pickFile("pdf")}>Open PDF</Button>
                <Button onClick={() => pickFile("project")}>Open project</Button>
              </>
            )}
            <Button
              variant="primary"
              onClick={() =>
                prompt(
                  tab === "Templates" ? "Create template" : agreement ? "New agreement" : "New PDF",
                )
              }
            >
              <Plus size={15} />
              {tab === "Templates" ? "Create template" : agreement ? "New agreement" : "New PDF"}
            </Button>
          </>
        )
      )}
    </section>
  );
  return (
    <>
      <Header
        icon={FileText}
        hideHistory
        actions={
          <Button variant="primary" onClick={() => browse(false)}>
            <ArrowLeft size={14} />
            {agreement ? "Continue preparing" : "Return to document"}
          </Button>
        }
      />
      <div className="lg-hub ws-split">
        {agreement && (
          <nav className="ws-column">
            <b>Shadcnblocks</b>
            {menu.map(([page, Icon]) => (
              <Button
                key={page}
                variant="ghost"
                aria-pressed={tab === page}
                onClick={() => go(page)}
              >
                <Icon size={15} />
                {page}
                {page === "Agreements" && <small>{all.length}</small>}
              </Button>
            ))}
            <span className="ws-spacer" />
            <Button variant="ghost" onClick={() => show("Help & resources")}>
              <CircleHelp size={14} />
              Help & resources
            </Button>
            <Button variant="ghost" onClick={() => show("Notifications")}>
              <Bell size={14} />
              Notifications
            </Button>
            <Button variant="ghost" onClick={() => show("Workspace scope")}>
              <Info size={14} />
              Workspace scope
            </Button>
          </nav>
        )}
        <div className="ws-scroll lg-collection">
          {toolbar}
          {agreement && [base, "Overview", "Reports"].includes(tab) && (
            <>
              <p>Track drafts, requests and completed agreements on this device.</p>
              {stats}
            </>
          )}
          {[base, "Overview"].includes(tab) && (
            <div className="lg-list">
              <div className="ws-toolbar">
                <div className="lg-tabs">
                  {["All", "In progress", "Completed", "Drafts"].map((label) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={status === label}
                      onClick={() => filter(label)}
                    >
                      {label === "All"
                        ? label + " " + base.toLowerCase() + " " + all.length
                        : label}
                    </button>
                  ))}
                </div>
                <span className="ws-spacer" />
                {selected.length > 0 && (
                  <Button onClick={() => report(all.filter((d) => selected.includes(key(d))))}>
                    Export {selected.length}
                  </Button>
                )}
                <input
                  type="search"
                  className="ws-input"
                  value={search}
                  placeholder={"Search " + base.toLowerCase()}
                  onChange={(ev) => find(ev.target.value)}
                />
                <select
                  className="ws-input"
                  aria-label="Sort agreements"
                  value={order}
                  onChange={(ev) => sort(ev.target.value)}
                >
                  {["Last updated", "Title", "Status"].map((label) => (
                    <option key={label}>{label}</option>
                  ))}
                </select>
              </div>
              <div className="lg-record">
                <input
                  type="checkbox"
                  aria-label="Select visible"
                  checked={!!list.length && list.every((d) => selected.includes(key(d)))}
                  onChange={(ev) => choose(ev.target.checked ? list.map(key) : [])}
                />
                <span>{agreement ? "Agreement" : "Document"}</span>
                <span>Status</span>
                <span>{agreement ? "Recipients" : "Author"}</span>
                <span>Last updated</span>
              </div>
              {list.map(card)}
              <div className="lg-muted">
                Showing {list.length} of {all.length}
              </div>
            </div>
          )}
          {tab === "Reports" && (
            <div className="lg-list lg-form">
              <h2>Agreement status</h2>
              {[
                "Draft",
                "Completed",
                "Declined",
                "Voided",
                "Waiting for others",
                "Needs your signature",
              ].map((k) => (
                <section key={k}>
                  {k}
                  <span className="ws-spacer" />
                  <progress value={all.filter((d) => tag(d) === k).length} max={all.length} />
                  {all.filter((d) => tag(d) === k).length}
                </section>
              ))}
            </div>
          )}
          {tab === "Templates" && (
            <>
              <h3>Starter templates</h3>
              <div className="lg-metrics">
                {startTemplates.map((title, i) => (
                  <Button
                    key={title}
                    onClick={() => prompt("New agreement", sample(title, "Draft", i))}
                  >
                    {title}
                  </Button>
                ))}
              </div>
              <h3>Your templates</h3>
              {shelf.templates.map((t) => (
                <Button key={key(t)} onClick={() => prompt("New agreement", t)}>
                  {t.title}
                </Button>
              ))}
            </>
          )}
          {tab === "Contacts" && (
            <div className="lg-form">
              {!shelf.contacts.length && (
                <p>Add a contact to include them when creating new agreements.</p>
              )}
              {shelf.contacts.map((c) => (
                <section key={c.email}>
                  <Button
                    onClick={() => {
                      contact(c);
                      show("Edit contact");
                    }}
                  >
                    {c.name}
                  </Button>
                  {c.email}
                  <Button onClick={() => set({ contacts: shelf.contacts.filter((v) => v !== c) })}>
                    Remove
                  </Button>
                </section>
              ))}
            </div>
          )}
          {tab === "Settings" && (
            <div className="lg-form">
              <div className="lg-tabs">
                {["My profile", "Appearance", "Workspace & access"].map((k) => (
                  <Button
                    key={k}
                    variant="ghost"
                    aria-pressed={settings === k}
                    onClick={() => section(k)}
                  >
                    {k}
                  </Button>
                ))}
              </div>
              {settings === "My profile" ? (
                <>
                  <label>
                    Display name
                    <input
                      className="ws-input"
                      value={name}
                      onChange={(ev) => type(ev.target.value)}
                    />
                  </label>
                  <Button
                    onClick={() => {
                      set({ profile: name });
                      notify("Profile updated");
                    }}
                  >
                    Save changes
                  </Button>
                  <Button onClick={() => type(shelf.profile)}>Reload saved profile</Button>
                </>
              ) : settings === "Appearance" ? (
                <select
                  value={shell.theme}
                  aria-label="Theme"
                  className="ws-input"
                  onChange={(ev) => shell.changeTheme(ev.target.value as typeof shell.theme)}
                >
                  {["system", "light", "dark"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              ) : (
                <p>Local browser storage · {all.length} agreements</p>
              )}
            </div>
          )}
        </div>
      </div>
      <Modal title={dialog} open={!!dialog} onClose={() => show("")}>
        {dialog === "Delete" ? (
          <Button
            variant="danger"
            onClick={() => {
              set({ docs: shelf.docs.filter((d) => d !== target) });
              show("");
            }}
          >
            Delete {target?.title}
          </Button>
        ) : dialog === "Notifications" ? (
          <div className="lg-form">
            {state.activity.map((v, i) => (
              <p key={activityKey(v, i)}>{v}</p>
            ))}
          </div>
        ) : ["Workspace scope", "Help & resources"].includes(dialog) ? (
          <p>
            Work with local documents, drag fields to a page, and review the recipients before
            simulating delivery. No emails are sent.
          </p>
        ) : (
          <form
            className="lg-form"
            onSubmit={(ev) => {
              ev.preventDefault();
              const data = new FormData(ev.currentTarget);
              const title = String(data.get("title")).trim();
              if (!title) return;
              if (dialog.includes("contact")) {
                const email = String(data.get("email"));
                if (shelf.contacts.some((c) => c !== user && c.email === email)) {
                  notify("Email already used");
                  return;
                }
                const row = {
                  name: title,
                  email,
                  color: user?.color || "#" + crypto.randomUUID().slice(0, 6),
                  role: "Signer",
                };
                set({ contacts: [...shelf.contacts.filter((v) => v !== user), row] });
              } else if (dialog === "Rename" && target) patchDocument(target, { title });
              else create(title);
              show("");
            }}
          >
            <label>
              Name
              <input
                className="ws-input"
                name="title"
                required
                defaultValue={dialog.includes("contact") ? user?.name : target?.title}
              />
            </label>
            {dialog.includes("contact") && (
              <label>
                Email
                <input
                  type="email"
                  className="ws-input"
                  required
                  name="email"
                  defaultValue={user?.email}
                />
              </label>
            )}
            <Button type="submit" variant="primary">
              {dialog === "New agreement" ? "Create agreement" : dialog}
            </Button>
          </form>
        )}
      </Modal>
    </>
  );
}
function activityKey(label: string, i: number) {
  return label + i;
}
