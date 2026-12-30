import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Shell } from "../shell";
import { download, notify, useHistory } from "../ui";
import { initial, newArticle, table, tasks } from "./writing-data";
import { formatting } from "./writing-ribbon";
function escape(text: string) {
  const el = document.createElement("div");
  el.textContent = text;
  return el.innerHTML;
}
function stamp() {
  return new Date().toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
function go(el?: Element | null) {
  el?.scrollIntoView({
    block: "start",
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}
function cmd(k: string, v?: string) {
  document.execCommand(k, false, v);
}
function insert(html: string) {
  cmd("insertHTML", html);
}
export const modeOptions = ["Editing", "Reviewing", "Viewing"];
export interface Ink {
  color: string;
  size: number;
  path: string;
  id: string;
  page: number;
}
const activeCell = (n?: Node | null) =>
  (n instanceof Element ? n : n?.parentElement)?.closest<HTMLTableCellElement>("td,th");
export function useWriting(slug: string) {
  const ai = slug === "document-editing",
    word = slug === "word-processor",
    wiki = slug === "wiki-editor",
    team = slug === "collaborative-document",
    ribbon = ai || word;
  const { changeTheme } = useContext(Shell);
  const init = useMemo(() => initial(slug), [slug]);
  const { state, set, save, undo, redo } = useHistory(init);
  const { docs, index, comments, versions, track } = state,
    doc = docs[index];
  const creating = useRef(false);
  const root = useRef<HTMLDivElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    savedRange = useRef<Range | null>(null);
  const file = useRef<HTMLInputElement>(null),
    photo = useRef<HTMLInputElement>(null);
  const [panel, show] = useState(
    ai ? "AI chat" : word ? "Annotations" : team ? "People" : wiki ? "Pages" : "Documents",
  );
  const [outline, setOutline] = useState(true),
    [current, setCurrent] = useState(0);
  const [selection, select] = useState(""),
    [active, setActive] = useState<string[]>([]),
    [style, setStyle] = useState("h1");
  const [dialog, open] = useState(""),
    [field, input] = useState(""),
    [extra, more] = useState("");
  const [zoom, setZoom] = useState(ai ? 80 : 100),
    [layout, setLayout] = useState("Print layout"),
    [marks, setMarks] = useState(false),
    [ruler, setRuler] = useState(true);
  const [lang, language] = useState("English (US)"),
    [readOnly, lock] = useState(false),
    [spell, spelling] = useState(true);
  const [font, family] = useState(ai ? "Arial" : "Lora"),
    [size, points] = useState(ai ? 11 : 28);
  const [margins, setMargins] = useState(ai ? 74 : 96),
    [wide, widen] = useState(false),
    [paper, paperColor] = useState(""),
    [border, setBorder] = useState(false);
  const [page, setPage] = useState(1),
    [online, setOnline] = useState(true),
    [painter, paint] = useState<string[]>([]);
  const [navigation, setNavigation] = useState(false);
  const [finder, find] = useState("");
  const [replacement, replace] = useState("");
  const [whole, wholeWords] = useState(false),
    [sensitive, matchCase] = useState(false);
  const [currentMatch, match] = useState(-1);
  const [changeIndex, locate] = useState(0);
  const [display, markup] = useState("All Markup");
  const [paperSize, resize] = useState(ai ? "A4" : "Letter");
  const [showNumbers, numberPages] = useState(true),
    [different, firstPage] = useState(false);
  const [inkTool, pen] = useState("Select"),
    [inkColor, color] = useState("#235bb0"),
    [thickness, thicken] = useState(3);
  const [cell, setCell] = useState<HTMLTableCellElement | null>(null);
  const [offline, queue] = useState(0);
  const [reply, replyTo] = useState(-1);
  const stats = useMemo(() => {
    const tmp = document.createElement("div");
    tmp.innerHTML = doc.html;
    const text = tmp.textContent ?? "";
    const changes = Array.from(tmp.querySelectorAll("ins,del"), (node) => ({
      add: node.tagName === "INS",
      text: node.textContent || "",
    }));
    const words = (
      tmp.innerHTML
        .replace(/<[^>]*>/g, " ")
        .trim()
        .match(/\S+/g) ?? []
    ).length;
    const headings = Array.from(tmp.querySelectorAll("h2,h3"), (el) => ({
      name: el.textContent ?? "",
      sub: el.tagName === "H3",
    }));
    return {
      words,
      changes,
      chars: text.length,
      minutes: Math.ceil(words / 240),
      headings,
      pages: tmp.querySelectorAll(".wr-break").length + 1,
    };
  }, [doc.html]);
  const mode = readOnly ? (ai ? "Reading" : "Viewing") : track ? "Reviewing" : "Editing";
  function changeMode(value: string) {
    lock(value === "Viewing" || value === "Reading");
    set({ ...state, track: value === "Reviewing" });
  }
  function patch(fields: Partial<typeof doc>) {
    set((s) =>
      fields.html !== undefined && fields.html === s.docs[s.index].html
        ? s
        : {
            ...s,
            docs: s.docs.map((article, i) => (i === s.index ? { ...article, ...fields } : article)),
          },
    );
  }
  function commit() {
    const el = root.current!;
    if (doc.html === el.innerHTML) return;
    if (team && !online) queue((q) => q + 1);
    const heading =
      el.querySelector("h1")?.textContent?.trim() ||
      el.innerText
        .split("\n")
        .find((line) => line.trim())
        ?.trim()
        .slice(0, 90);
    patch({
      html: el.innerHTML,
      status: !ribbon && !wiki && doc.status === "In review" ? "In review" : "Draft",
      time: "just now",
      ...(!ribbon ? { title: heading || (wiki ? "Untitled page" : "Untitled document") } : {}),
    });
  }
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    if (el.innerHTML !== doc.html) {
      el.innerHTML = doc.html;
      savedRange.current = null;
      setCell(null);
      select("");
    }
    if (creating.current && el.firstElementChild) {
      creating.current = false;
      el.focus({ preventScroll: true });
      window.getSelection()?.collapse(el.firstElementChild, 0);
    }
  }, [doc.html, doc.id]);
  useLayoutEffect(() => {
    scroll.current?.scrollTo(0, 0);
    setCurrent(0);
    setPage(1);
  }, [index]);
  function updateSelection() {
    const s = window.getSelection();
    if (
      !root.current ||
      !s?.rangeCount ||
      !root.current.contains(s.getRangeAt(0).commonAncestorContainer)
    )
      return;
    savedRange.current = s.getRangeAt(0).cloneRange();
    setCell(activeCell(s.anchorNode) || null);
    select(s.toString());
    setActive(formatting.filter(([k]) => document.queryCommandState(k)).map(([k]) => k));
    setStyle(document.queryCommandValue("formatBlock") || "p");
    const line = block();
    if (line) {
      const css = getComputedStyle(line);
      family(css.fontFamily.split(",")[0].replaceAll('"', ""));
      points(Math.round(parseFloat(css.fontSize) * 0.75));
    }
  }
  useEffect(() => {
    document.addEventListener("selectionchange", updateSelection);
    return () => document.removeEventListener("selectionchange", updateSelection);
  }, []);
  function focus() {
    const el = root.current!,
      range = savedRange.current;
    el.focus({ preventScroll: true });
    const s = window.getSelection();
    if (s && range && el.contains(range.commonAncestorContainer)) {
      s.removeAllRanges();
      s.addRange(range);
    }
  }
  function zoomBy(n: number) {
    setZoom((z) => Math.max(30, Math.min(200, z + n)));
  }
  function jump(i: number) {
    setCurrent(i);
    go(root.current?.querySelectorAll("h2,h3")[i]);
  }
  function toPage(n: number) {
    if (n === 1) scroll.current?.scrollTo(0, 0);
    else go(root.current?.querySelectorAll(".wr-break")[n - 2]);
  }
  function onScroll() {
    const box = scroll.current,
      el = root.current;
    if (!box || !el) return;
    const y = box.getBoundingClientRect().top + 75;
    const before = (selector: string) =>
      Array.from(el.querySelectorAll(selector)).filter(
        (node) => node.getBoundingClientRect().top < y,
      ).length;
    if (wiki || panel === "Navigation") setCurrent(Math.max(0, before("h2,h3") - 1));
    if (ribbon) setPage(before(".wr-break") + 1);
  }
  function place(el: HTMLElement) {
    root.current?.focus({ preventScroll: true });
    window.getSelection()?.collapse(el, 0);
    updateSelection();
  }
  function tableCommand(action: string) {
    const target = cell || activeCell(savedRange.current?.startContainer);
    const tableEl = target?.closest("table");
    const row = target?.closest("tr");
    if (!target || !tableEl || !row || !root.current?.contains(tableEl)) {
      notify("Choose a table cell first");
      return;
    }
    const col = target.cellIndex,
      rowNo = row.rowIndex;
    let destination: HTMLElement = target;
    if (
      action === "Delete table" ||
      (action === "Delete row" && tableEl.rows.length === 1) ||
      (action === "Delete column" && row.cells.length === 1)
    ) {
      const p = document.createElement("p");
      p.append(document.createElement("br"));
      tableEl.replaceWith(p);
      destination = p;
    } else if (action === "Delete row") {
      tableEl.deleteRow(rowNo);
      destination = tableEl.rows[Math.min(rowNo, tableEl.rows.length - 1)].cells[col];
    } else if (action === "Delete column") {
      Array.from(tableEl.rows).forEach((r) => r.deleteCell(col));
      destination = row.cells[Math.min(row.cells.length - 1, col)];
    } else if (action.includes("row")) {
      const next = tableEl.insertRow(rowNo + (action.endsWith("above") ? 0 : 1));
      for (let i = 0; i < row.cells.length; i++)
        next.insertCell().append(document.createElement("br"));
      destination = next.cells[col];
    } else {
      const at = col + (action.endsWith("before") ? 0 : 1);
      for (const r of Array.from(tableEl.rows)) {
        const newCell = document.createElement(r.cells[0].tagName);
        newCell.append(document.createElement("br"));
        r.insertBefore(newCell, r.cells[at] || null);
      }
      destination = row.cells[at];
    }
    place(destination);
    commit();
  }
  function create(folder = "") {
    creating.current = true;
    const added = newArticle(
      wiki ? "Untitled page" : "Untitled document",
      wiki ? "<h1><br></h1><p><br></p>" : "<p><br></p>",
      folder,
    );
    set({
      ...state,
      index: wiki ? docs.length : 0,
      docs: wiki ? [...docs, added] : [added, ...docs],
    });
    if (innerWidth <= 900) show("");
    setStyle(wiki ? "h1" : "p");
  }
  function ask(name: string, value = "") {
    input(value);
    more("");
    open(name);
  }
  function version(name = "Version " + (versions.length + 1)) {
    const now = stamp();
    set({
      ...state,
      versions: [
        {
          id: crypto.getRandomValues(new Uint32Array(2)).join("-"),
          name,
          time: now,
          html: doc.html,
        },
        ...versions,
      ],
    });
    show("Versions");
    notify("Version saved");
  }
  function publish() {
    if (team) {
      version();
      return;
    }
    patch({ status: wiki ? "Verified" : "Published", time: "just now" });
    notify("Published locally");
  }
  function comment(i = -1) {
    replyTo(i);
    ask(i < 0 ? "New comment" : "Reply");
  }
  function submitComment() {
    const list = comments.slice();
    if (reply >= 0) list[reply] = { ...list[reply], replies: [...list[reply].replies, field] };
    else
      list.unshift({
        id: crypto.getRandomValues(new Uint32Array(2)).join("-"),
        name: "You",
        text: field,
        time: stamp(),
        resolved: false,
        replies: [],
      });
    set({ ...state, comments: list });
    show("Comments");
  }
  function block() {
    const n = window.getSelection()?.anchorNode;
    const nearest = (n instanceof Element ? n : n?.parentElement)?.closest<HTMLElement>(
      "p,h1,h2,h3,li,td,th,blockquote,pre",
    );
    return root.current?.contains(nearest ?? null) ? nearest : undefined;
  }
  function selectedText(text: string) {
    if (!selection) {
      notify("Select a passage first");
      return;
    }
    cmd("insertText", text);
  }
  const matches = useMemo(() => {
    if (!finder.trim()) return [];
    const el = document.createElement("div");
    el.innerHTML = doc.html;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const list: { n: number; pos: number; label: string }[] = [];
    let n = 0;
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const original = t.nodeValue || "",
        text = sensitive ? original : original.toLowerCase();
      const q = sensitive ? finder : finder.toLowerCase();
      let pos = text.indexOf(q);
      while (pos >= 0) {
        if (!whole || (!/\w/.test(text[pos - 1] || "") && !/\w/.test(text[pos + q.length] || "")))
          list.push({ n, pos, label: original.slice(Math.max(0, pos - 27), pos + q.length + 32) });
        pos = text.indexOf(q, pos + q.length);
      }
      n++;
    }
    return list;
  }, [finder, doc.html, sensitive, whole]);
  function findResult(i: number, operation = "select") {
    const el = root.current!;
    if (!matches.length) {
      notify("No matches found");
      return;
    }
    const hit = (i + matches.length) % matches.length;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes: Node[] = [];
    for (let t = walker.nextNode(); t; t = walker.nextNode()) nodes.push(t);
    if (operation === "all" || operation === "one") {
      if (readOnly) return;
      for (const { n, pos } of operation === "all" ? matches.toReversed() : [matches[hit]]) {
        const text = nodes[n].nodeValue || "";
        nodes[n].nodeValue = text.slice(0, pos) + replacement + text.slice(pos + finder.length);
      }
      commit();
      notify(operation === "one" ? "Replaced one match" : matches.length + " replacements");
      match(-1);
    } else {
      const { n, pos } = matches[hit];
      const range = document.createRange();
      range.setStart(nodes[n], pos);
      range.setEnd(nodes[n], pos + finder.length);
      savedRange.current = range;
      if (dialog) open("");
      requestAnimationFrame(() => {
        focus();
        go(nodes[n].parentElement);
      });
      match(hit);
    }
  }
  function review(i: number, action?: "Accept" | "Reject") {
    const nodes = root.current!.querySelectorAll<HTMLElement>("ins,del");
    if (!nodes.length) return;
    const n = (i + nodes.length) % nodes.length,
      node = nodes[n];
    if (action) {
      if ((action === "Accept") === (node.tagName === "INS")) node.replaceWith(...node.childNodes);
      else node.remove();
      commit();
      locate(Math.min(n, Math.max(0, nodes.length - 2)));
    } else {
      locate(n);
      go(node);
      node.animate([{ backgroundColor: "#ffe398" }, { backgroundColor: "transparent" }], {
        duration: 1350,
      });
    }
  }
  function reconnect() {
    if (!online) {
      queue(0);
      notify("Changes synced locally");
    }
    setOnline(!online);
  }
  function restore(slot: number) {
    const target = versions[slot];
    set({
      ...state,
      docs: [
        { ...doc, html: target.html, title: target.html.match(/<h1>([^<]+)/)?.[1] || doc.title },
      ],
      versions: [
        { id: crypto.randomUUID(), name: "Before restore", html: doc.html, time: stamp() },
        ...versions,
      ],
    });
    if (!online) queue((q) => q + 1);
    notify(target.name + " restored");
  }
  function replaceDocument(next: ReturnType<typeof newArticle>, ink: Ink[] = []) {
    set({ ...state, index: 0, docs: [next], comments: [], ink });
    setPage(1);
    open("");
    scroll.current?.scrollTo(0, 0);
  }
  function template(name: string) {
    if (name === "Launch brief") set(initial(slug));
    else if (name === "Blank document")
      replaceDocument(newArticle("Untitled document", "<p><br></p>"));
    else if (name === "Meeting notes")
      replaceDocument(
        newArticle(
          name,
          "<h1>Meeting notes</h1><h2>Agenda</h2><p>" +
            stamp() +
            "</p><h2>Decisions</h2><p>Record a decision here.</p><h2>Next steps</h2>" +
            tasks(["Assign owners", "Follow up"]),
        ),
      );
    else
      replaceDocument(
        newArticle(
          name,
          "<h1>Project brief</h1><h2>Objective</h2><p>Describe the outcome.</p><h2>Scope</h2><p>What will this project deliver?</p><h2>Milestones</h2>" +
            table([
              ["Date", "Milestone", "Owner"],
              ["", "", ""],
            ]),
        ),
      );
    open("");
  }
  function run(k: string, v = "") {
    const el = root.current!;
    if (k === "File") {
      ask("File");
      return;
    }
    if (k === "Light / dark") {
      changeTheme(document.documentElement.classList.contains("dark") ? "light" : "dark");
      return;
    }
    if (k === "Focus") {
      show(panel ? "" : ai ? "AI chat" : "Annotations");
      setNavigation(false);
      return;
    }
    if (k === "Display for review") {
      markup(v);
      return;
    }
    if (k === "One page" || k === "Fit page") {
      setZoom(
        Math.max(
          30,
          Math.min(100, Math.floor(((scroll.current?.clientHeight || 800) - 54) / 10.9)),
        ),
      );
      return;
    }
    if (k === "Navigation") {
      if (word) setNavigation(!navigation);
      else show(panel === "Navigation" ? "AI chat" : "Navigation");
      return;
    }
    if (k === "Review changes") {
      show("Changes");
      return;
    }
    if (k === "Previous change" || k === "Next change") {
      review(changeIndex + (k.startsWith("Previous") ? -1 : 1));
      return;
    }
    if (k === "Read aloud") {
      if (!("speechSynthesis" in window)) {
        notify("Speech unavailable");
        return;
      }
      if (speechSynthesis.speaking) speechSynthesis.cancel();
      else speechSynthesis.speak(new SpeechSynthesisUtterance(selection || el.innerText));
      return;
    }
    if (k === "Zoom in" || k === "Zoom out") {
      zoomBy(k === "Zoom in" ? 10 : -10);
      return;
    }
    if (k === "Set zoom") {
      setZoom(Number(v));
      return;
    }
    if (k === "100%") {
      setZoom(100);
      return;
    }
    if (k === "Fit width") {
      setZoom(
        Math.min(
          200,
          Math.max(
            30,
            Math.floor(
              ((scroll.current?.clientWidth ?? 840) - 32) / (wide ? 11 : ai ? 7.94 : 8.16),
            ),
          ),
        ),
      );
      return;
    }
    if (k === "Ruler") {
      setRuler(!ruler);
      return;
    }
    if (k === "Print layout" || k === "Read mode" || k === "Web layout") {
      setLayout(k);
      lock(k === "Read mode");
      return;
    }
    if (k === "Insert row") {
      tableCommand("Add row below");
      return;
    }
    if (k === "Export") {
      ask(k);
      return;
    }
    if (k === "Print") {
      window.print();
      return;
    }
    if (k === "Word count") {
      ask(k);
      return;
    }
    if (k === "Find" || k === "Replace") {
      if (ai || k === "Find")
        requestAnimationFrame(() =>
          document.querySelector<HTMLInputElement>(".wr-finder input[type=search]")?.focus(),
        );
      find(selection);
      match(-1);
      if (ai) show("Navigation");
      else if (k === "Find") setNavigation(true);
      else ask(k, selection);
      return;
    }
    if (k === "Show comments") {
      show(panel === "Comments" ? (word ? "Annotations" : "AI chat") : "Comments");
      return;
    }
    if (k === "Comment") {
      comment();
      return;
    }
    if (k === "Track changes") {
      changeMode(track ? "Editing" : "Suggesting");
      return;
    }
    if (k === "Save") {
      save();
      return;
    }
    if (readOnly) {
      notify("Switch to Editing to make changes");
      return;
    }
    focus();
    const line = block();
    if (["Delete table", "Add row", "Add column"].includes(k)) {
      tableCommand(k);
      return;
    }
    if (["Sage", "Ocean", "Iris", "Terracotta", "Slate"].includes(k)) {
      const palette: Record<string, string> = {
        Sage: "#28766e",
        Ocean: "#306b9b",
        Iris: "#7657b3",
        Terracotta: "#b45c44",
        Slate: "#556575",
      };
      el.querySelectorAll<HTMLElement>("h1,h2,h3,b.wr-kicker").forEach(
        (n) => (n.style.color = palette[k]),
      );
      commit();
      return;
    }
    switch (k) {
      case "unlink": {
        const anchor = savedRange.current?.startContainer;
        const link = (anchor instanceof Element ? anchor : anchor?.parentElement)?.closest("a");
        if (link) link.replaceWith(...link.childNodes);
        else cmd("unlink");
        break;
      }
      case "Breaks":
      case "Blank page":
        insert('<div class="wr-break">Page break</div><p><br></p>');
        break;
      case "Cover page":
        el.insertAdjacentHTML(
          "afterbegin",
          "<h1>" +
            escape(doc.title) +
            "</h1><p>" +
            stamp() +
            '</p><div class="wr-break">Cover</div>',
        );
        break;
      case "Chart":
        insert(
          '<div class="wr-chart"><div>Jan ▇▇▇▇</div><div>Feb ▇▇▇▇▇▇▇</div><div>Mar ▇▇▇▇▇</div></div>',
        );
        break;
      case "Header":
      case "Footer":
      case "Citation":
      case "Insert caption":
      case "Equation":
      case "Symbol":
        ask(
          k,
          k === "Symbol"
            ? "©"
            : k === "Equation"
              ? "E = mc²"
              : el.querySelector(".wr-" + k.toLowerCase().split(" ")[0])?.textContent || "",
        );
        return;
      case "Page numbers":
        numberPages(!showNumbers);
        return;
      case "Different first page":
        firstPage(!different);
        return;
      case "Custom setup":
        ask(k, String(margins));
        return;
      case "Size":
        resize(v);
        return;
      case "Compact":
      case "Relaxed":
        el.querySelectorAll<HTMLElement>("p,li").forEach(
          (n) => (n.style.lineHeight = k === "Compact" ? "1.25" : "1.95"),
        );
        break;
      case "Before":
      case "After":
        if (line) line.style[k === "Before" ? "marginTop" : "marginBottom"] = v + "pt";
        break;
      case "Subtitle":
      case "Caption":
        cmd("formatBlock", "p");
        if (block()) block()!.style.fontSize = k === "Subtitle" ? "18px" : "11px";
        break;
      case "Endnote":
        cmd("insertText", " [1]");
        el.insertAdjacentHTML("beforeend", "<p>[1] Add endnote here.</p>");
        break;
      case "Update contents": {
        const toc = el.querySelector(".wr-toc");
        if (!toc) {
          run("Table of contents");
          return;
        }
        toc.innerHTML = stats.headings.map((h) => "<li>" + escape(h.name) + "</li>").join("");
        break;
      }
      case "New":
        ask("New document", "Untitled");
        return;
      case "Open text":
        file.current?.click();
        return;
      case "Picture":
        photo.current?.click();
        return;
      case "Cut":
      case "Copy":
        if (!document.execCommand(k.toLowerCase()))
          notify("Select text and use the keyboard shortcut");
        break;
      case "Paste":
        navigator.clipboard
          ?.readText()
          .then((text) => {
            focus();
            cmd("insertText", text);
            return commit();
          })
          .catch(() => notify("Use Ctrl+V to paste"));
        return;
      case "Format painter":
      case "Format Painter":
        paint(active.length ? active : ["removeFormat"]);
        notify("Select the text to format");
        return;
      case "Select all":
        window.getSelection()?.selectAllChildren(el);
        return;
      case "case":
        selectedText(
          v === "lowercase"
            ? selection.toLowerCase()
            : v === "Capitalize Each Word"
              ? selection.toLowerCase().replace(/\b[a-z]/g, (x) => x.toUpperCase())
              : v === "UPPERCASE"
                ? selection.toUpperCase()
                : selection[0]?.toUpperCase() + selection.slice(1).toLowerCase(),
        );
        break;
      case "shading":
        if (line) line.style.backgroundColor = v;
        break;
      case "Spacing":
        if (line) line.style.lineHeight = v || "1.5";
        break;
      case "marks":
        setMarks(!marks);
        return;
      case "grow":
      case "shrink":
      case "fontSize": {
        const n = Math.max(
          8,
          Math.min(80, k === "fontSize" ? Number(v) : size + (k === "grow" ? 1 : -1)),
        );
        points(n);
        if (selection) {
          cmd("fontSize", "7");
          el.querySelectorAll<HTMLElement>('font[size="7"]').forEach((f) => {
            f.removeAttribute("size");
            f.style.fontSize = n + "pt";
          });
        } else if (line) line.style.fontSize = n + "pt";
        break;
      }
      case "fontName":
        family(v);
        if (!selection && line) line.style.fontFamily = v;
        else cmd(k, v);
        break;
      case "Text highlight color":
      case "Highlight color":
      case "Highlight":
      case "hiliteColor":
        cmd("hiliteColor", v || "#f7df95");
        break;
      case "Font color":
      case "Text color":
        cmd("foreColor", v || "#2860cf");
        break;
      case "code":
        insert("<code>" + escape(selection || "code") + "</code>");
        break;
      case "link":
      case "Link":
        ask(
          "Insert link",
          (
            savedRange.current?.startContainer.parentElement?.closest(
              "a",
            ) as HTMLAnchorElement | null
          )?.href || "",
        );
        return;
      case "pre":
      case "quote":
      case "Quote":
        cmd("formatBlock", k === "pre" ? "pre" : "blockquote");
        break;
      case "Normal":
      case "No Spacing":
        cmd("formatBlock", "p");
        if (block()) block()!.style.marginBlock = k === "No Spacing" ? "0" : "";
        break;
      case "Title":
      case "Heading 1":
      case "Heading 2":
      case "Heading 3":
        cmd("formatBlock", k === "Title" ? "h1" : "h" + k.slice(-1));
        break;
      case "Task list":
      case "task":
        insert(tasks([escape(selection || "New task")]));
        break;
      case "Divider":
      case "divider":
        cmd("insertHorizontalRule");
        break;
      case "Table":
      case "table": {
        const marker = crypto.randomUUID();
        const html = table([
          ["<br>", "<br>", "<br>"],
          ["<br>", "<br>", "<br>"],
          ["<br>", "<br>", "<br>"],
        ]);
        insert(html.replace("<table>", '<table data-inserted="' + marker + '">') + "<p><br></p>");
        const added = el.querySelector<HTMLTableElement>('table[data-inserted="' + marker + '"]');
        if (added) {
          added.removeAttribute("data-inserted");
          place(added.rows[0].cells[0]);
        }
        break;
      }
      case "Page break":
        insert('<div class="wr-break">Page break</div><p><br></p>');
        break;
      case "Date & time":
        cmd("insertText", stamp());
        break;

      case "Pen":
        ask("Draw");
        return;
      case "Clear formatting":
        cmd("removeFormat");
        break;
      case "Classic":
      case "Modern":
      case "Editorial":
        el.querySelectorAll<HTMLElement>("h1,h2,h3").forEach(
          (h) =>
            (h.style.fontFamily =
              k === "Classic" ? "Georgia" : k === "Modern" ? "Arial" : "Times New Roman"),
        );
        break;
      case "Page color":
        paperColor(paper ? "" : "#fff8df");
        return;
      case "Borders":
        setBorder(!border);
        return;
      case "Narrow margins":
      case "Normal margins":
      case "Wide margins":
        setMargins(k === "Narrow margins" ? 44 : k === "Wide margins" ? 124 : ai ? 74 : 96);
        return;
      case "Portrait":
      case "Landscape":
        widen(k === "Landscape");
        return;
      case "Table of contents":
        insert(
          '<ol class="wr-toc">' +
            stats.headings.map((h) => "<li>" + escape(h.name) + "</li>").join("") +
            "</ol>",
        );
        break;
      case "Footnote":
        insert("<sup>*</sup>");
        el.insertAdjacentHTML("beforeend", "<p><small>* Add a footnote</small></p>");
        break;
      case "Accept changes":
      case "Reject changes":
        el.querySelectorAll("ins,del").forEach((node) => {
          if ((node.tagName === "INS") === (k === "Accept changes"))
            node.replaceWith(...node.childNodes);
          else node.remove();
        });
        break;
      case "Spelling":
        spelling(!spell);
        notify(spell ? "Spell check off" : "Spell check on");
        return;
      default:
        cmd(k, v);
    }
    commit();
    updateSelection();
  }
  function applyDialog() {
    if (dialog === "Insert link") {
      const url = field.trim();
      if (!/^(?:https?:\/\/|mailto:)/i.test(url)) {
        notify("Enter an http, https or mailto link");
        return;
      }
      const link = document.createElement("a");
      link.href = url;
      const r = savedRange.current;
      const ancestor = r?.startContainer;
      const existing = (ancestor instanceof Element ? ancestor : ancestor?.parentElement)?.closest(
        "a",
      );
      if (existing) existing.href = url;
      else if (r && root.current!.contains(r.commonAncestorContainer)) {
        if (r.collapsed) link.textContent = url;
        else link.append(r.extractContents());
        r.insertNode(link);
        r.setStartAfter(link);
        r.collapse(true);
      } else {
        link.textContent = url;
        root.current!.append(link);
      }
      commit();
    }
    if (dialog === "Save version") version(field.trim());
    if (dialog === "New comment" || dialog === "Reply") submitComment();
    if (["Header", "Footer"].includes(dialog)) {
      const el = root.current!;
      const selector = "wr-" + dialog.toLowerCase();
      const node = el.querySelector("." + selector) || document.createElement("div");
      node.textContent = field;
      node.className = selector;
      if (dialog === "Header") el.prepend(node);
      else el.append(node);
      commit();
    }
    if (["Citation", "Insert caption", "Equation", "Symbol"].includes(dialog)) {
      const node =
        dialog === "Insert caption" ? document.createElement("i") : document.createElement("span");
      node.textContent = dialog === "Citation" ? " (" + field + ")" : field;
      const range = savedRange.current;
      if (range && root.current!.contains(range.commonAncestorContainer)) {
        range.deleteContents();
        range.insertNode(node);
      } else root.current!.append(node);
      commit();
    }
    if (dialog === "Custom setup") setMargins(Math.max(15, Math.min(250, Number(field) || 96)));
    if (dialog === "New document") {
      replaceDocument(newArticle(field, "<h1>" + escape(field) + "</h1><p><br></p>"));
    }
    open("");
  }
  async function upload(f?: File) {
    if (!f) return;
    if (/\.(txt|docx|html?|json|md)$/i.test(f.name)) {
      try {
        const { importDocument } = await import("./writing-files");
        const { ink, ...next } = await importDocument(f);
        replaceDocument(next, ink);
      } catch (error) {
        notify(error instanceof Error ? error.message : "Unable to open file");
      }
      return;
    }
    if (f.size > 400000) {
      notify("Choose a file under 400 KB");
      return;
    }
    if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type)) {
      notify("Choose a text document or a supported image");
      return;
    }
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      focus();
      insert('<img alt="Inserted image" src="' + reader.result + '">');
      commit();
    });
    reader.readAsDataURL(f);
  }
  async function exportFile(format: string) {
    if (format === "Print / Save PDF") {
      open("");
      setTimeout(() => window.print(), 150);
      return;
    }
    const fileName = doc.title || "Document";
    if (format === "Word" || format === "Markdown") {
      const { exportWord, markdown } = await import("./writing-files");
      if (format === "Word") exportWord(root.current!, fileName);
      else download(fileName + ".md", markdown(root.current!), "text/markdown");
    } else if (format === "JSON")
      download(fileName + ".json", JSON.stringify({ ...doc, ink: state.ink }), "application/json");
    else if (format === "Plain text") download(fileName + ".txt", root.current!.innerText);
    else
      download(
        fileName + ".html",
        '<!doctype html><meta charset="utf-8"><style>body{font:16px/1.5 Arial;max-width:760px;margin:4rem auto}td,th{border:1px solid #aaa;padding:5px}table{border-collapse:collapse;width:100%}.wr-break{break-after:page}img{max-width:100%}</style>' +
          doc.html,
        "text/html",
      );
    open("");
  }
  function applyPainter() {
    if (!painter.length) return;
    focus();
    painter.forEach((k) => cmd(k));
    paint([]);
    commit();
  }
  function trackInput(e: InputEvent) {
    if (!track || readOnly) return;
    const event = e;
    if (event.isComposing) return;
    const adding = event.inputType === "insertText",
      deleting = event.inputType?.startsWith("delete");
    if (!adding && !deleting) return;
    const s = window.getSelection();
    if (!s) return;
    e.preventDefault();
    if (s.isCollapsed && deleting)
      s.modify(
        "extend",
        event.inputType.includes("Backward") ? "backward" : "forward",
        "character",
      );
    const replaced = s.toString();
    if (replaced || event.data) {
      insert(
        (replaced ? "<del>" + escape(replaced) + "</del>" : "") +
          (adding ? "<ins>" + escape(event.data ?? "") + "</ins>" : ""),
      );
      commit();
    }
  }
  return {
    slug,
    ai,
    word,
    wiki,
    team,
    ribbon,
    docs,
    index,
    doc,
    comments,
    versions,
    track,
    state,
    set,
    save,
    undo,
    redo,
    root,
    scroll,
    file,
    photo,
    patch,
    commit,
    panel,
    show,
    outline,
    setOutline,
    current,
    jump,
    selection,
    active,
    style,
    dialog,
    open,
    field,
    input,
    extra,
    more,
    zoom,
    layout,
    marks,
    ruler,
    lang,
    language,
    readOnly,
    spell,
    font,
    size,
    margins,
    wide,
    paper,
    border,
    page,
    online,
    setOnline,
    stats,
    mode,
    changeMode,
    go,
    toPage,
    onScroll,
    create,
    ask,
    publish,
    comment,
    run,
    applyDialog,
    upload,
    exportFile,
    applyPainter,
    trackInput,
    focus,
    insert,
    savedRange,
    tableCommand,
    cell,
    place,
    review,
    restore,
    offline,
    reconnect,
    changeIndex,
    display,
    template,
    navigation,
    setNavigation,
    finder,
    find,
    replacement,
    replace,
    whole,
    wholeWords,
    sensitive,
    matchCase,
    matches,
    currentMatch,
    findResult,
    match,
    paperSize,
    showNumbers,
    different,
    inkTool,
    pen,
    inkColor,
    color,
    thickness,
    thicken,
  };
}
export type WritingModel = ReturnType<typeof useWriting>;
