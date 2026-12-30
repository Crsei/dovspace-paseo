import { useContext, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Columns3,
  Database,
  FileText,
  Filter,
  Folder,
  FolderTree,
  Grid2X2,
  History,
  Layers,
  Link2,
  List,
  LockKeyhole,
  MessageSquareText,
  Minus,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  Upload,
  X,
} from "lucide-react";
import { Button, Header, Menu, Modal, Tool, download, notify, useHistory } from "../ui";
import { openJson, saveJson } from "./project-file";
import {
  accepts,
  Conditions,
  Appearance,
  UploadFields,
  none,
  defaults as layoutDefaults,
  entryDefaults,
  validateWorkspace,
} from "./control-tools";
import { Shell } from "../shell";
import {
  columns,
  disciplines,
  ext,
  initial,
  makeDoc,
  revision,
  snapshot,
  states,
  values,
  type Doc,
} from "./control-model";
import { Review } from "./control-review";
import { Inspector, Preview, Viewer, exportDoc } from "./control-preview";
import "./control.css";

const entryKey = (label: string, pos: number) => label + "-" + pos;
const pages = ["Documents", "Control", "Reviews", "Baselines", "My work"];
const menu: Record<string, string[]> = {
  "Project services": [
    "Overview",
    "Issues",
    "Schedule",
    "Insights",
    "Activity",
    "People & access",
    "Automation",
    "Notifications",
    "Models & renditions",
    "Working copies",
    "Storage & operations",
  ],
  Workspace: [
    "Open workspace",
    "Save workspace",
    "Refresh",
    "New project",
    "Workspace properties",
    "Recycle bin",
  ],
  Folder: [
    "New folder",
    "Folder properties",
    "Parent folder",
    "Upload",
    "Export document register",
  ],
  Document: [
    "Open document",
    "Document details",
    "Properties",
    "Retention / legal hold",
    "Edit controlled text",
    "Download original",
    "Check out",
    "Check in",
    "Release checkout",
    "Copy as new documents",
    "Rename selected",
    "Restore historical original",
    "Comments & markups",
    "Prepare transmittal",
    "Compare revisions",
    "Move selected",
    "Copy address link",
    "Add / remove shortcut",
    "Recycle document",
  ],
  View: [
    "Columns",
    "Advanced search",
    "Save view",
    "Manage saved views",
    "Document details",
    "Folder tree",
    "Command toolbar",
    "Workspace rail",
    "File descriptions",
    "Column filters",
    "Grid lines",
    "Dark mode",
    "Reset layout",
  ],
  Tools: ["Transmittals", "Automation", "Acting as", "Working copies", "Document register"],
  Help: ["Keyboard shortcuts"],
};
const details: Record<string, string> = {
  Properties: "Details",
  "Document details": "Details",
  "Retention / legal hold": "Access",
  "Compare revisions": "Versions",
  "Comments & markups": "Comments",
};
const fields = Object.values(disciplines);
const projectName = (project: string, projects: Record<string, string>) =>
  project + " · " + projects[project];
const csvCell = (s: string) => '"' + s.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"';
const byId = (id: string) => (row: Doc) => row.id === id;
const narrow = () => matchMedia("(max-width:900px)").matches;

const contains = (value: string, q: string) => value.toLowerCase().includes(q.toLowerCase().trim());
function Control() {
  const { state: data, set, undo, redo, save, dirty } = useHistory(initial);
  const { changeTheme, theme } = useContext(Shell);
  const requested = new URL(location.href).searchParams.get("doc") || "";
  const first = data.documents.find(byId(requested));
  const [tab, setTab] = useState("Documents");
  const [dialog, show] = useState("");
  const [tree, toggleTree] = useState(() => !narrow());
  useEffect(() => {
    const layout = matchMedia("(max-width:900px)");
    function sync() {
      toggleTree(!layout.matches);
    }
    layout.addEventListener("change", sync);
    return () => layout.removeEventListener("change", sync);
  }, []);
  const [chat, toggleChat] = useState(false);
  const [open, toggle] = useState<string[]>([
    "HBR",
    "Saved searches",
    "Document sets",
    "My shortcuts",
  ]);
  const [searchTree, findTree] = useState("");
  const [locations, trail] = useState([[first?.id.split("-")[0] || "HBR", ""]]);
  const [cursor, go] = useState(0);
  const [project, folder] = locations[cursor];
  const [query, search] = useState("");
  const [allProjects, across] = useState(false);
  const [status, workflow] = useState("");
  const [discipline, field] = useState("");
  const [subfolders, include] = useState(true);
  const [card, cards] = useState(false);
  const [grid, lines] = useState(false);
  const [filters, filter] = useState<Record<string, string>>({});
  const [filterBar, filtering] = useState(false);
  const [sort, order] = useState("File name");
  const [ascending, asc] = useState(true);
  const [size, limit] = useState(100);
  const [page, paginate] = useState(0);
  const [selected, mark] = useState<string[]>(first ? [first.id] : []);
  const [recent, opened] = useState<string[]>([]);
  const [panel, inspect] = useState("Details");
  const [text, input] = useState("");
  const [attached, attach] = useState<File>();
  const [proposal, propose] = useState("");
  const [message, prompt] = useState("");
  const [columnDraft, configure] = useState(data.columns);
  const [chosenFolder, target] = useState("");
  const [chosenField, choose] = useState(fields[0]);
  const [chosenStatus, setStatus] = useState(states[0]);
  const [searchAll, setSearchAll] = useState(false);
  const [tag, tagging] = useState("");
  const [metadata, setMetadata] = useState(entryDefaults);
  const [appearance, applyLayout] = useState(layoutDefaults);
  const [draftLayout, editLayout] = useState(layoutDefaults);
  const [conditions, applyRules] = useState(none);
  const [draftRules, editRules] = useState(none);
  const [toolbar, commandBar] = useState(false);
  const [rail, navRail] = useState(false);
  const [descriptions, describe] = useState(false);
  const [actor, act] = useState("Alex Rivera");
  const [autoReady, automate] = useState(false);
  const [collapsedGroups, foldGroups] = useState<string[]>([]);
  const groupValue = (d: Doc) => values(d)[columns.indexOf(appearance.group)] || "—";

  function update(changes: Partial<typeof data>) {
    set((old) => ({ ...old, ...changes }));
  }
  const local = data.documents.filter((d) => d.id.startsWith(project + "-"));
  const docs = local.filter((d) => !d.bin);
  const activeColumns = data.columns.filter((c) => columns.includes(c));

  function matchFolder(d: Doc) {
    if (folder === "Recycle bin") return d.bin;
    if (d.bin) return false;
    if (folder === "My shortcuts") return d.favorite;
    if (folder === "Recently opened") return recent.includes(d.id);
    if (folder === "Working copies") return d.checked;
    if (folder === "Stage 3 · Coordination package") return d.status === "Shared";
    if (folder === "Client information") return d.status === "Published";
    if (!folder) return subfolders || !d.folder;
    if (folder.includes(" / ")) {
      const [base, branch] = folder.split(" / ");
      return d.folder === base && d.discipline === branch;
    }
    if (
      !subfolders &&
      d.folder === folder &&
      folder.startsWith("02 ·") &&
      d.discipline !== "General"
    )
      return false;
    return folder === d.folder || (subfolders && d.folder.startsWith(folder + "/"));
  }
  const terms = query.trim().split(/\s+/).filter(Boolean);
  const rows = (allProjects ? data.documents : local).filter(
    (d) =>
      matchFolder(d) &&
      accepts(d, conditions) &&
      (!status || d.status === status) &&
      (!discipline || d.discipline === discipline) &&
      terms.every((q) =>
        contains(
          [
            d.file,
            d.title,
            d.id,
            d.number,
            d.tags,
            d.discipline,
            d.status,
            d.folder,
            d.originator,
          ].join(" "),
          q,
        ),
      ) &&
      Object.entries(filters).every(([key, value]) =>
        contains(values(d)[columns.indexOf(key)], value),
      ),
  );
  rows.sort((a, b) => {
    if (appearance.group && groupValue(a) !== groupValue(b))
      return groupValue(a).localeCompare(groupValue(b));
    const k = columns.indexOf(sort);
    return (
      (ascending ? 1 : -1) * values(a)[k].localeCompare(values(b)[k], undefined, { numeric: true })
    );
  });
  const pagesCount = Math.max(1, Math.ceil(rows.length / size));
  const start = Math.min(page, pagesCount - 1) * size;
  const visible = rows.slice(start, start + size);
  const picked = rows.filter((d) => selected.includes(d.id));
  const doc = picked.at(-1);
  function select(id: string) {
    mark(id ? [id] : []);
    if (id) opened((r) => [id, ...r.filter((x) => x !== id)].slice(0, 10));
  }
  function clear() {
    search("");
    workflow("");
    field("");
    filter({});
    applyRules(none);
    across(false);
    include(true);
    select("");
    paginate(0);
  }
  function visit(where: string, p = project) {
    trail([...locations.slice(0, cursor + 1), [p, where]]);
    go(cursor + 1);
    clear();
    setTab("Documents");
    show("");
    if (narrow()) toggleTree(false);
  }
  function openDoc(id: string) {
    const record = data.documents.find(byId(id));
    if (record) {
      visit("", record.id.split("-")[0]);
      select(id);
      inspect("Details");
    }
  }
  function change(items: Doc[], changes: Partial<Doc>, why: string) {
    const documents = data.documents.slice();
    items.forEach((d) => {
      documents[documents.indexOf(d)] = {
        ...d,
        ...changes,
        date: "Today",
        user: actor,
        audit: ["Today · " + why, ...d.audit],
      };
    });
    update({ documents });
  }
  function patch(changes: Partial<Doc>, why: string) {
    if (doc) change([doc], changes, why);
  }
  function openForm(cmd: string) {
    const defaults: Record<string, string> = {
      "Edit controlled text": doc?.content || "",
      "Edit attributes": doc?.title || "",
      "Rename selected": doc?.file || "",
      "Configure numbering": data.prefix,
      "Advanced search": query,
      "Save view": query || folder || "Current view",
      "Copy as new documents": doc ? "Copy of " + doc.title : "",
      "Check in": doc?.content || "",
    };
    input(defaults[cmd] || "");
    attach(undefined);
    editRules(conditions);
    editLayout({ ...appearance, theme, grid, tree, filters: filterBar });
    setMetadata({ ...entryDefaults, originator: project });
    configure(data.columns);
    setSearchAll(allProjects);
    target(
      data.folders.includes(folder.split(" / ")[0])
        ? folder.split(" / ")[0]
        : doc?.folder || data.folders[0],
    );
    choose(folder.split(" / ")[1] || doc?.discipline || fields[0]);
    setStatus(doc?.status || states[0]);
    tagging(cmd === "Upload" ? "" : doc?.tags || "");
    show(cmd);
  }
  function command(cmd: string) {
    if (pages.includes(cmd)) {
      setTab(cmd);
      show("");
      return;
    }
    if (cmd === "Document details" && !doc) {
      applyLayout({ ...appearance, details: !appearance.details });
      return;
    }
    if (cmd in details && doc) {
      applyLayout({ ...appearance, details: true });
      select(doc.id);
      inspect(details[cmd]);
      show("");
      return;
    }
    switch (cmd) {
      case "Open workspace":
        openJson<typeof initial>(validateWorkspace, (workspace) => {
          set(workspace);
          visit("", "HBR");
          notify("Workspace opened");
        });
        return;
      case "Command toolbar":
        commandBar(!toolbar);
        return;
      case "Workspace rail":
        navRail(!rail);
        return;
      case "File descriptions":
        describe(!descriptions);
        return;
      case "Restore historical original":
        if (doc?.prior.length)
          patch(
            {
              content: doc.prior.at(-1),
              prior: [...doc.prior, doc.content],
              data: undefined,
              revisionLabel: undefined,
              rev: doc.rev + 1,
            },
            "Restored previous revision",
          );
        return;
      case "Save workspace":
        saveJson(project + "-workspace", data);
        save();
        return;
      case "Overview":
        setTab("Control");
        return;
      case "Refresh":
        clear();
        notify("Location refreshed");
        return;
      case "Parent folder":
        visit(folder.includes(" / ") ? folder.split(" / ")[0] : "");
        return;
      case "Working copies":
      case "Recycle bin":
        visit(cmd);
        return;
      case "Download original":
        if (doc) exportDoc(doc);
        return;
      case "Copy address link":
        navigator.clipboard
          .writeText(
            location.origin + location.pathname + (doc ? "?doc=" + encodeURIComponent(doc.id) : ""),
          )
          .then(
            () => notify("Link copied"),
            () => notify("Clipboard unavailable"),
          );
        return;
      case "Check out":
      case "Release checkout":
        change(picked, { checked: cmd === "Check out" }, cmd);
        return;
      case "Add / remove shortcut":
        change(picked, { favorite: !doc?.favorite }, "Updated shortcuts");
        return;
      case "Folder tree":
        toggleTree(!tree);
        return;
      case "Column filters":
        filtering(!filterBar);
        filter({});
        return;
      case "Grid lines":
        lines(!grid);
        return;
      case "Dark mode":
        changeTheme(document.documentElement.classList.contains("dark") ? "light" : "dark");
        return;
      case "Reset layout":
        applyLayout(layoutDefaults);
        commandBar(false);
        navRail(false);
        describe(false);
        clear();
        lines(false);
        cards(false);
        toggleTree(!narrow());
        filtering(false);
        update({ columns: initial.columns });
        return;
      case "Document register":
      case "Export document register": {
        const csv = [columns, ...rows.map(values)]
          .map((line) => line.map(csvCell).join(","))
          .join("\r\n");
        download(project + "-register.csv", csv, "text/csv");
        return;
      }
      default:
        openForm(cmd);
    }
  }
  async function submit() {
    const name = text.trim();
    const scope = picked.length ? picked : docs;
    if (dialog === "Upload" || dialog === "Copy as new documents") {
      const id = project + "-" + data.prefix + "-" + String(data.next).padStart(5, "0");
      const entry = makeDoc(
        id,
        attached?.name || id + "_" + name + ".md",
        name || attached?.name || "Draft",
        chosenFolder,
        chosenField,
      );
      if (dialog === "Upload") {
        if (metadata.number && data.documents.some((d) => (d.number || d.id) === metadata.number))
          return notify("Document number already in use");
        Object.assign(entry, metadata, {
          tags: tag,
          user: actor,
          ready: metadata.ready || autoReady,
        });
      }
      if (attached) {
        if (attached.size > 1_000_000) {
          notify("Choose a file under 1 MB for local storage");
          return;
        }
        if (/\.(md|txt|csv|json)$/i.test(attached.name)) {
          entry.content = await attached.text();
        } else {
          const reader = new FileReader();
          entry.data = await new Promise<string>((resolve, reject) => {
            reader.addEventListener("load", () => resolve(String(reader.result)));
            reader.addEventListener("error", reject);
            reader.readAsDataURL(attached);
          });
        }
      } else if (dialog !== "Upload" && doc) {
        entry.content = doc.content;
        entry.data = doc.data;
      }
      update({ documents: [entry, ...data.documents], next: data.next + 1 });
      visit(chosenFolder);
      select(id);
    }
    if (dialog === "New folder") {
      if (data.folders.includes(name)) return notify("Folder already exists");
      update({ folders: [...data.folders, name] });
      visit(name);
    }
    if (dialog === "New project") {
      const id = "PR" + Object.keys(data.projects).length;
      update({ projects: { ...data.projects, [id]: name } });
      visit("", id);
      toggle([...open, id]);
    }
    if (dialog === "Advanced search") {
      search(text);
      across(searchAll);
      applyRules(draftRules);
      paginate(0);
    }
    if (["Columns", "Appearance"].includes(dialog)) {
      update({ columns: columnDraft });
      applyLayout(draftLayout);
      toggleTree(draftLayout.tree);
      lines(draftLayout.grid);
      filtering(draftLayout.filters);
      if (!draftLayout.filters) filter({});
      changeTheme(draftLayout.theme);
      foldGroups([]);
    }
    if (dialog === "Save view")
      update({
        views: [
          ...data.views.filter((v) => v.name !== name),
          { name, query, status, discipline, project, folder, conditions, allProjects, filters },
        ],
      });
    if (dialog === "Edit attributes")
      patch(
        {
          title: name,
          discipline: chosenField,
          status: chosenStatus,
          folder: chosenFolder,
          tags: tag,
        },
        "Attributes edited",
      );
    if (dialog === "Move selected") change(picked, { folder: chosenFolder }, dialog);
    if (dialog === "Recycle document") {
      if (picked.some((d) => d.hold)) return notify("Remove the legal hold first");
      change(picked, { bin: true }, dialog);
      select("");
    }
    if (dialog === "Rename selected") patch({ file: name }, dialog);
    if (doc && (dialog === "Edit controlled text" || dialog === "Check in"))
      patch(
        {
          content: text,
          prior: [...doc.prior, doc.content],
          rev: doc.rev + 1,
          revisionLabel: undefined,
          checked: false,
          data: undefined,
        },
        dialog,
      );
    if (dialog === "Prepare transmittal")
      update({
        transmittals: [name + " · " + picked.map((d) => d.id).join(", "), ...data.transmittals],
      });
    if (dialog === "Configure numbering")
      update({ prefix: name.toUpperCase().replace(/\s/g, "-") });
    if (dialog === "Freeze a baseline")
      update({ baselines: [snapshot(name, scope), ...data.baselines] });
    if (dialog === "Start review")
      update({
        reviews: [
          { name, docs: scope.map((d) => d.id), status: "In review", note: "Waiting for review." },
          ...data.reviews,
        ],
      });
    show("");
  }
  const actionLabel: Record<string, string> = {
    Upload: "Create document",
    "Advanced search": "Find documents",
    Columns: "Apply layout",
    Appearance: "Apply layout",
    "Recycle document": "Recycle",
    "Start review": "Start review",
    "Freeze a baseline": "Freeze",
    "New project": "Create",
    "New folder": "Create",
  };
  const info: Record<string, string[]> = {
    "Project services": [],
    Schedule: docs.map((d) => (d.due || "Unscheduled") + " · " + d.title),
    Insights: states.map(
      (label) => label + " · " + docs.filter((d) => d.status === label).length + " files",
    ),
    Notifications: docs
      .filter((d) => d.checked || d.ready || d.watching)
      .map(
        (d) =>
          d.file + " · " + (d.watching ? "Watching" : d.checked ? "Checked out" : "Handover ready"),
      ),
    "Models & renditions": docs
      .filter((d) => ["OBJ", "JSON", "DXF", "SVG"].includes(ext(d)))
      .map((d) => d.file + " · " + revision(d)),
    Activity: docs.flatMap((d) => d.audit.map((a) => d.id + " · " + a)),
    "People & access": ["Alex Rivera · Editor", "Priya Shah · Reviewer", "Amir Blake · Reviewer"],
    "Storage & operations": [
      data.documents.length + " files",
      Math.ceil(JSON.stringify(data).length / 1024) + " KB in local storage",
    ],
    "Workspace properties": [
      projectName(project, data.projects),
      docs.length + " active files",
      data.folders.length + " folders",
    ],
    "Folder properties": [folder || "All documents", rows.length + " files"],
    Transmittals: data.transmittals,
    Issues: data.issues,
    "Keyboard shortcuts": [
      "Ctrl / ⌘ S · Save workspace",
      "Ctrl / ⌘ Z · Undo",
      "Enter · Select file",
      "Double-click · Open preview",
      "Escape · Close dialog",
    ],
  };
  const passive =
    dialog in info || ["Manage saved views", "Acting as", "Automation"].includes(dialog);
  const canSubmit =
    !!text.trim() ||
    !!attached ||
    ["Columns", "Appearance", "Advanced search", "Recycle document", "Move selected"].includes(
      dialog,
    );
  function group(label: string) {
    toggle(open.includes(label) ? open.filter((k) => k !== label) : [...open, label]);
  }
  function view(v: (typeof data.views)[number]) {
    visit(v.folder, v.project);
    search(v.query);
    workflow(v.status);
    field(v.discipline);
    applyRules(v.conditions || none);
    across(!!v.allProjects);
    filter(v.filters || {});
    filtering(!!v.filters && Object.keys(v.filters).length > 0);
  }
  const sideLists: Record<string, string[]> = {
    "Saved searches": data.views.map((v) => v.name),
    "Document sets": ["Stage 3 · Coordination package", "Client information"],
    "My shortcuts": docs.filter((d) => d.favorite).map((d) => d.id),
  };
  const forms = (
    <div className="dc-form">
      {dialog === "Acting as" &&
        ["Alex Rivera", "Priya Shah", "Amir Blake"].map((user) => (
          <Button
            key={user}
            variant={actor === user ? "primary" : "outline"}
            onClick={() => {
              act(user);
              show("");
            }}
          >
            {user}
          </Button>
        ))}
      {dialog === "Automation" && (
        <label>
          <input type="checkbox" checked={autoReady} onChange={(e) => automate(e.target.checked)} />
          Mark newly uploaded documents ready for handover
        </label>
      )}
      {["Columns", "Appearance"].includes(dialog) && (
        <Appearance layout={draftLayout} change={editLayout} />
      )}
      {dialog === "Upload" && (
        <>
          <UploadFields meta={metadata} edit={setMetadata} />
          <label>
            Tags · comma separated
            <input
              aria-label="Document tags"
              className="ws-input"
              value={tag}
              onChange={(e) => tagging(e.target.value)}
            />
          </label>
        </>
      )}
      {dialog in info &&
        (info[dialog].length ? (
          info[dialog].map((value, i) => <p key={entryKey(value, i)}>{value}</p>)
        ) : (
          <p>No records yet</p>
        ))}
      {dialog === "Manage saved views" &&
        (data.views.length ? (
          data.views.map((v) => (
            <div key={v.name} className="ws-toolbar">
              <Button onClick={() => view(v)}>{v.name}</Button>
              <span className="ws-spacer" />
              <Tool
                label="Delete view"
                icon={X}
                onClick={() => update({ views: data.views.filter((k) => k !== v) })}
              />
            </div>
          ))
        ) : (
          <p>No saved views</p>
        ))}
      {dialog === "Upload" && (
        <input
          type="file"
          aria-label="Choose file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            attach(f);
            if (f) input(f.name);
          }}
        />
      )}
      {["Columns", "Appearance"].includes(dialog) &&
        columns.map((c) => (
          <label key={c}>
            <input
              type="checkbox"
              checked={columnDraft.includes(c)}
              disabled={c === "File name"}
              onChange={() =>
                configure(
                  columnDraft.includes(c)
                    ? columnDraft.filter((k) => k !== c)
                    : [...columnDraft, c],
                )
              }
            />
            {c}
          </label>
        ))}
      {dialog === "Recycle document" && (
        <p>Move {picked.length} selected documents to the recycle bin?</p>
      )}
      {!passive &&
        ![
          "Columns",
          "Appearance",
          "Recycle document",
          "Move selected",
          "Check in",
          "Edit controlled text",
        ].includes(dialog) && (
          <label>
            {dialog === "Advanced search" ? "Text tokens (all must match)" : "Name or title"}
            <input
              aria-label="Name or title"
              className="ws-input"
              value={text}
              onChange={(e) => input(e.target.value)}
            />
          </label>
        )}
      {dialog === "Advanced search" && (
        <label>
          <input
            type="checkbox"
            checked={searchAll}
            onChange={(e) => setSearchAll(e.target.checked)}
          />
          Search all projects
        </label>
      )}
      {dialog === "Advanced search" && <Conditions criteria={draftRules} change={editRules} />}
      {["Edit controlled text", "Check in"].includes(dialog) && (
        <textarea
          aria-label="Document text"
          className="ws-input"
          value={text}
          onChange={(e) => input(e.target.value)}
        />
      )}
      {dialog === "Edit attributes" && (
        <>
          <label>
            Workflow state
            <select
              className="ws-input"
              value={chosenStatus}
              onChange={(e) => setStatus(e.target.value)}
            >
              {states.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Tags
            <input className="ws-input" value={tag} onChange={(e) => tagging(e.target.value)} />
          </label>
        </>
      )}
      {["Upload", "Edit attributes", "Copy as new documents", "Move selected"].includes(dialog) && (
        <>
          {dialog !== "Move selected" && (
            <label>
              Discipline
              <select
                className="ws-input"
                value={chosenField}
                onChange={(e) => choose(e.target.value)}
              >
                {fields.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Folder
            <select
              className="ws-input"
              value={chosenFolder}
              onChange={(e) => target(e.target.value)}
            >
              <option value="">Project root</option>
              {data.folders.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        </>
      )}
    </div>
  );
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.defaultPrevented || event.key !== "Escape" || dialog) return;
      if (chat) toggleChat(false);
      else if (selected.length) mark([]);
      else if (tree && narrow()) toggleTree(false);
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [chat, selected, dialog, tree]);
  const explorer = tree && (
    <aside className="dc-tree ws-column" aria-label="Datasources">
      <div className="ws-toolbar">
        <b>Datasources</b>
        <span className="ws-spacer" />
        <Tool icon={RefreshCw} label="Refresh datasource" onClick={() => command("Refresh")} />
        <Tool icon={X} label="Hide Explorer tree" onClick={() => toggleTree(false)} />
      </div>
      <label className="dc-search">
        <Search size={14} />
        <input
          placeholder="Find a folder…"
          value={searchTree}
          onChange={(e) => findTree(e.target.value)}
        />
      </label>
      <div className="ws-scroll">
        <strong>
          <Database size={15} color="#f59e0b" />
          Harborworks Datasources
        </strong>
        <strong>
          <Database size={15} />
          {data.projects[project]}
        </strong>
        <strong>
          <Folder size={15} color="#f59e0b" />
          Documents
        </strong>
        {Object.entries(data.projects).map(([key, name]) => (
          <div key={key} className="dc-project">
            <div>
              <Tool
                icon={open.includes(key) ? Minus : Plus}
                label={"Toggle " + name}
                onClick={() => group(key)}
              />
              <button
                type="button"
                className={!folder && key === project ? "dc-on" : ""}
                onClick={() => {
                  visit("", key);
                  if (!open.includes(key)) group(key);
                }}
              >
                <Box size={15} />
                <span className="dc-clip">{projectName(key, data.projects)}</span>
                <small>
                  {data.documents.filter((d) => d.id.startsWith(key + "-") && !d.bin).length}
                </small>
              </button>
            </div>
            {(open.includes(key) || searchTree) &&
              data.folders
                .filter(
                  (f) =>
                    contains(f, searchTree) || fields.some((label) => contains(label, searchTree)),
                )
                .map((f) => {
                  const branches = fields.filter(
                    (label) =>
                      data.documents.some(
                        (d) =>
                          !d.bin &&
                          d.id.startsWith(key + "-") &&
                          d.folder === f &&
                          d.discipline === label,
                      ) && label !== "General",
                  );
                  const token = key + "/" + f;
                  const expanded = open.includes(token);
                  return (
                    <div className="dc-folder" key={f}>
                      <div>
                        {branches.length > 0 && (
                          <Tool
                            icon={expanded ? Minus : Plus}
                            label={(expanded ? "Collapse " : "Expand ") + f}
                            onClick={() => group(token)}
                          />
                        )}
                        <button
                          type="button"
                          className={key === project && folder === f ? "dc-on" : ""}
                          onClick={() => visit(f, key)}
                        >
                          <Folder size={15} color="#eea400" />
                          {f}
                        </button>
                      </div>
                      {(expanded || searchTree) &&
                        branches
                          .filter((label) => contains(label, searchTree) || contains(f, searchTree))
                          .map((label) => (
                            <button
                              key={label}
                              type="button"
                              className={
                                key === project && folder === f + " / " + label ? "dc-on" : ""
                              }
                              onClick={() => visit(f + " / " + label, key)}
                            >
                              <Folder size={14} color="#eea400" />
                              {label}
                            </button>
                          ))}
                    </div>
                  );
                })}
          </div>
        ))}
        {Object.entries(sideLists).map(([label, names]) => (
          <div key={label} className="dc-group">
            <button type="button" onClick={() => group(label)} aria-expanded={open.includes(label)}>
              {open.includes(label) ? <Minus size={12} /> : <Plus size={12} />}
              {label === "Document sets" ? <Layers size={15} /> : <Search size={15} />}
              {label}
              <small>{names.length}</small>
            </button>
            {open.includes(label) &&
              names.map((name) => (
                <button
                  type="button"
                  key={name}
                  onClick={() => {
                    const entry = data.views.find((v) => v.name === name);
                    if (entry) view(entry);
                    else if (label === "My shortcuts") openDoc(name);
                    else visit(name);
                  }}
                >
                  <Layers size={14} />
                  <span className="dc-clip">{name}</span>
                </button>
              ))}
            {open.includes(label) && label === "Saved searches" && !names.length && (
              <p>Save and reuse a document search.</p>
            )}
          </div>
        ))}
        <button type="button" onClick={() => visit("Recently opened")}>
          <History size={14} />
          Recently opened<small>{recent.length}</small>
        </button>
        <p>Project tools</p>
        {["Reviews & approvals", "Transmittals", "Working copies", "Recycle bin"].map((item, i) => (
          <button type="button" key={item} onClick={() => command(i === 0 ? "Reviews" : item)}>
            <ClipboardCheck size={14} />
            {item}
          </button>
        ))}
      </div>
    </aside>
  );
  const togglePick = (id: string) =>
    mark(selected.includes(id) ? selected.filter((k) => k !== id) : [...selected, id]);
  function row(d: Doc) {
    const chosen = selected.includes(d.id);
    const cells = values(d);
    const box = (
      <input
        type="checkbox"
        aria-label={"Select " + d.file}
        checked={chosen}
        onClick={(e) => e.stopPropagation()}
        onChange={() => togglePick(d.id)}
      />
    );
    const selectRow = () => {
      select(d.id);
      inspect("Details");
    };
    const openRow = () => {
      selectRow();
      show("Open document");
    };
    if (card)
      return (
        <article key={d.id} className={chosen ? "dc-on" : ""} onDoubleClick={openRow}>
          {box}
          <button type="button" onClick={selectRow}>
            <Preview doc={d} />
            <b className="dc-clip">{d.file}</b>
            <span>
              {d.status} · {revision(d)}
            </span>
          </button>
        </article>
      );
    return (
      <tr
        key={d.id}
        aria-selected={chosen}
        onClick={selectRow}
        onDoubleClick={openRow}
        onKeyDown={(e) => {
          if (e.key === "Enter") selectRow();
        }}
        tabIndex={0}
      >
        <td>{box}</td>
        {activeColumns.map((c) => {
          const value = cells[columns.indexOf(c)];
          return (
            <td key={c} title={value}>
              <div>
                {c === "File name" && <small>{ext(d).slice(0, 3)}</small>}
                {c === "Workflow state" && (
                  <i
                    style={{
                      background: ["#737373", "#3b82f6", "#16a34a", "#ef4444"][
                        states.indexOf(d.status)
                      ],
                    }}
                  />
                )}
                <span className="dc-clip">{value}</span>
                {c === "File name" && d.checked && <LockKeyhole size={11} color="var(--accent)" />}
              </div>
            </td>
          );
        })}
      </tr>
    );
  }
  const register = (
    <div
      className="ws-column dc-register"
      data-density={appearance.density}
      data-descriptions={descriptions}
    >
      <div className="ws-toolbar dc-filter">
        <label>
          <input type="checkbox" checked={subfolders} onChange={(e) => include(e.target.checked)} />
          Include subfolders
        </label>
        <select
          value={status}
          aria-label="Workflow state filter"
          className="ws-input"
          onChange={(e) => workflow(e.target.value)}
        >
          <option value="">All states</option>
          {states.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          value={discipline}
          aria-label="Discipline filter"
          className="ws-input"
          onChange={(e) => field(e.target.value)}
        >
          <option value="">All disciplines</option>
          {fields.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <Button variant="ghost" onClick={() => command("Save view")}>
          <Star size={15} />
          Save view
        </Button>
        <span className="ws-spacer" />
        <span>{rows.length} documents</span>
        <Tool label="List view" icon={List} active={!card} onClick={() => cards(false)} />
        <Tool label="Card view" icon={Grid2X2} active={card} onClick={() => cards(true)} />
      </div>
      {doc && (
        <div className="ws-toolbar">
          <b>{picked.length} selected</b>
          {doc.bin ? (
            <Button onClick={() => change(picked, { bin: false }, "Restored")}>Restore</Button>
          ) : (
            [
              "Open document",
              doc.checked ? "Check in" : "Check out",
              "Start review",
              "Edit attributes",
              "Download original",
              "Add / remove shortcut",
            ].map((action) => (
              <Button key={action} variant="ghost" onClick={() => command(action)}>
                {action}
              </Button>
            ))
          )}
          <span className="ws-spacer" />
          <Tool icon={X} label="Clear selection" onClick={() => select("")} />
        </div>
      )}
      <div className="ws-scroll">
        {card ? (
          <div className="dc-cards">{visible.map(row)}</div>
        ) : (
          <table className={grid ? "dc-grid" : ""}>
            <thead>
              <tr>
                <th>
                  <input
                    aria-label="Select visible documents"
                    type="checkbox"
                    checked={!!visible.length && visible.every((d) => selected.includes(d.id))}
                    onChange={(e) => mark(e.target.checked ? visible.map((d) => d.id) : [])}
                  />
                </th>
                {activeColumns.map((c) => (
                  <th key={c} style={{ width: [29, 20, 16, 18, 8, 11][columns.indexOf(c)] + "%" }}>
                    <button
                      type="button"
                      onClick={() => {
                        order(c);
                        asc(c !== sort || !ascending);
                      }}
                    >
                      {c}
                      {sort === c && (ascending ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                    </button>
                  </th>
                ))}
              </tr>
              {filterBar && (
                <tr>
                  <th />
                  {activeColumns.map((c) => (
                    <th key={c}>
                      <input
                        className="ws-input"
                        aria-label={"Filter " + c}
                        value={filters[c] || ""}
                        onChange={(e) => filter({ ...filters, [c]: e.target.value })}
                      />
                    </th>
                  ))}
                </tr>
              )}
            </thead>
            <tbody>
              {!appearance.group
                ? visible.map(row)
                : [...new Set(visible.map(groupValue))].flatMap((key) => {
                    const docsInGroup = visible.filter((d) => groupValue(d) === key);
                    const collapsed = collapsedGroups.includes(key);
                    return [
                      <tr key={"row:" + key} className="dc-group-row">
                        <td colSpan={activeColumns.length + 1}>
                          <button
                            type="button"
                            aria-expanded={!collapsed}
                            onClick={() =>
                              foldGroups(
                                collapsed
                                  ? collapsedGroups.filter((v) => v !== key)
                                  : [...collapsedGroups, key],
                              )
                            }
                          >
                            {collapsed ? "+" : "−"} {key} · {docsInGroup.length}
                          </button>
                        </td>
                      </tr>,
                      collapsed ? null : docsInGroup.map(row),
                    ];
                  })}
            </tbody>
          </table>
        )}
        {!rows.length && (
          <div className="dc-none">
            No matching documents<Button onClick={() => visit("")}>Show all documents</Button>
          </div>
        )}
      </div>
      <div className="ws-status">
        {rows.length ? start + 1 : 0}–{start + visible.length} of {rows.length} documents
        <span className="ws-spacer" />
        <select
          className="ws-input"
          aria-label="Rows per page"
          value={size}
          onChange={(e) => {
            limit(Number(e.target.value));
            paginate(0);
          }}
        >
          {[10, 25, 50, 100].map((n) => (
            <option key={n} value={n}>
              {n} rows
            </option>
          ))}
        </select>
        <Tool
          icon={ChevronLeft}
          label="Previous page"
          disabled={!start}
          onClick={() => paginate(start / size - 1)}
        />
        {start / size + 1} / {pagesCount}
        <Tool
          icon={ChevronRight}
          label="Next page"
          disabled={start + size >= rows.length}
          onClick={() => paginate(start / size + 1)}
        />
      </div>
    </div>
  );
  return (
    <>
      <Header icon={FileText} undo={undo} redo={redo} dirty={dirty} onSave={save} />
      <div className="ws-column dc">
        <div className="ws-toolbar dc-head">
          <div className="dc-tabs" role="tablist">
            {pages.map((p) => (
              <button
                type="button"
                role="tab"
                key={p}
                aria-selected={tab === p}
                onClick={() => command(p)}
              >
                {p}
              </button>
            ))}
          </div>
          <span className="ws-spacer" />
          <Button variant="ghost" onClick={() => toggleChat(!chat)}>
            <MessageSquareText size={15} />
            AI chat
          </Button>
          <Button onClick={() => command("Upload")}>
            <Upload size={15} />
            Upload
          </Button>
        </div>
        <div className="ws-toolbar">
          {Object.entries(menu).map(([name, actions]) => (
            <Menu
              key={name}
              trigger={name}
              items={actions.map((label) => ({
                label: label === "Columns" ? "Columns & density" : label,
                onClick: () => command(label),
                disabled:
                  name === "Document" &&
                  (!doc || (label === "Restore historical original" && !doc.prior.length)),
                checked: (
                  {
                    "Command toolbar": toolbar,
                    "Workspace rail": rail,
                    "File descriptions": descriptions,
                    "Folder tree": tree,
                    "Grid lines": grid,
                    "Column filters": filterBar,
                    "Dark mode": theme === "dark",
                  } as Record<string, boolean>
                )[label],
              }))}
            />
          ))}
        </div>
        <div className="ws-split">
          {rail && (
            <div className="dc-rail">
              {pages.map((p) => (
                <button type="button" key={p} onClick={() => command(p)}>
                  {p}
                </button>
              ))}
            </div>
          )}
          {tab === "Documents" ? (
            <div className="ws-column dc-table-area">
              {toolbar && (
                <div className="ws-toolbar">
                  {[
                    "Upload",
                    "New folder",
                    "Advanced search",
                    "Save view",
                    "Start review",
                    "Freeze a baseline",
                    "Export document register",
                  ].map((label) => (
                    <Button variant="ghost" key={label} onClick={() => command(label)}>
                      {label}
                    </Button>
                  ))}
                </div>
              )}
              <div className="ws-toolbar dc-path">
                {!tree && (
                  <Tool label="Folders" icon={FolderTree} onClick={() => toggleTree(true)} />
                )}
                <Tool
                  label="Back"
                  icon={ArrowLeft}
                  disabled={!cursor}
                  onClick={() => {
                    clear();
                    go(cursor - 1);
                  }}
                />
                <Tool
                  label="Forward"
                  icon={ArrowRight}
                  disabled={cursor === locations.length - 1}
                  onClick={() => {
                    clear();
                    go(cursor + 1);
                  }}
                />
                <Tool
                  icon={ArrowUp}
                  label="Parent folder"
                  disabled={!folder}
                  onClick={() => command("Parent folder")}
                />
                <Tool
                  icon={RefreshCw}
                  label="Refresh location"
                  onClick={() => command("Refresh")}
                />
                <Button variant="ghost" onClick={() => visit("")}>
                  <Folder size={14} />
                  {project}
                </Button>{" "}
                / {folder || "All documents"}
                <Tool
                  icon={Link2}
                  label="Copy address link"
                  onClick={() => command("Copy address link")}
                />
                <span className="ws-spacer" />
                <label className="dc-search">
                  <Search size={14} />
                  <input
                    type="search"
                    placeholder="Search in this location"
                    aria-label="Search in this location"
                    value={query}
                    onChange={(e) => {
                      search(e.target.value);
                      paginate(0);
                    }}
                  />
                </label>
                <Tool
                  icon={Search}
                  label="Search builder"
                  onClick={() => command("Advanced search")}
                />
                <Tool
                  icon={Filter}
                  label="Column filters"
                  active={filterBar}
                  onClick={() => command("Column filters")}
                />
                <Tool
                  icon={Columns3}
                  label="Configure columns"
                  onClick={() => command("Columns")}
                />
                <Tool
                  icon={SlidersHorizontal}
                  label="Explorer appearance"
                  onClick={() => command("Appearance")}
                />
              </div>
              <div className="ws-split">
                {explorer}
                {register}
                {doc && picked.length === 1 && !chat && appearance.details && (
                  <Inspector
                    doc={doc}
                    command={command}
                    patch={patch}
                    select={select}
                    docs={rows}
                    panel={panel}
                    inspect={inspect}
                  />
                )}
              </div>
            </div>
          ) : (
            <Review
              key={tab}
              tab={tab}
              data={data}
              docs={docs}
              command={command}
              update={update}
              project={project}
              open={openDoc}
            />
          )}
          {chat && (
            <aside className="ws-column dc-chat">
              <div className="ws-toolbar">
                <b>AI chat</b>
                <span className="ws-spacer" />
                <Tool label="Close AI chat" icon={X} onClick={() => toggleChat(false)} />
              </div>
              <div className="dc-form">
                <p>Choose a document to preview a suggested change.</p>
                <select
                  aria-label="Assistant document"
                  className="ws-input"
                  value={doc?.id || ""}
                  onChange={(e) => {
                    openDoc(e.target.value);
                    propose("");
                  }}
                >
                  <option value="">Select a document</option>
                  {docs.map((d) => (
                    <option key={d.id}>{d.id}</option>
                  ))}
                </select>
                {["Update status", "Summarize revisions", "Mark handover ready"].map((q) => (
                  <Button key={q} disabled={!doc} onClick={() => propose(q)}>
                    {q}
                  </Button>
                ))}
                {doc && proposal && (
                  <article>
                    <b>
                      {doc.id} · {proposal}
                    </b>
                    {proposal === "Summarize revisions" ? (
                      <p>{doc.audit.join(" · ")}</p>
                    ) : (
                      <>
                        <p>
                          {proposal === "Update status"
                            ? doc.status +
                              " → " +
                              (doc.status === "Shared" ? "Published" : "Shared")
                            : "Handover ready → Yes"}
                        </p>
                        <Button
                          variant="primary"
                          onClick={() => {
                            patch(
                              proposal === "Update status"
                                ? { status: doc.status === "Shared" ? "Published" : "Shared" }
                                : { ready: true },
                              proposal,
                            );
                            propose("");
                          }}
                        >
                          <Check size={13} />
                          Apply change
                        </Button>
                      </>
                    )}
                  </article>
                )}
              </div>
              <span className="ws-spacer" />
              <form
                className="dc-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  let next = "Update status";
                  if (/summar|revision/i.test(message)) next = "Summarize revisions";
                  if (/ready|handover/i.test(message)) next = "Mark handover ready";
                  propose(next);
                  prompt("");
                }}
              >
                <textarea
                  value={message}
                  onChange={(e) => prompt(e.target.value)}
                  className="ws-input"
                  placeholder="What would you change?"
                />
                <Button type="submit" disabled={!doc || !message}>
                  Send message
                </Button>
              </form>
            </aside>
          )}
        </div>
      </div>
      {doc && dialog === "Open document" && <Viewer doc={doc} close={() => show("")} />}
      <Modal
        title={
          (
            {
              Columns: "Columns & density",
              "Advanced search": "Advanced search builder",
              Upload: "Upload document",
            } as Record<string, string>
          )[dialog] || dialog
        }
        open={!!dialog && dialog !== "Open document"}
        onClose={() => show("")}
        footer={
          <>
            <Button onClick={() => show("")}>{passive ? "Close" : "Cancel"}</Button>
            {!passive && (
              <Button variant="primary" disabled={!canSubmit} onClick={() => void submit()}>
                {actionLabel[dialog] || "Save"}
              </Button>
            )}
          </>
        }
      >
        {forms}
      </Modal>
    </>
  );
}
export default Control;
