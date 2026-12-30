import { openWorkspace, bundleFiles, modelFile } from "./work-file.mjs";
import { session } from "./sessions.mjs";
import { field, html } from "./catalog.mjs";
import { readerTouch } from "./reader-touch.mjs";
import { readings, workbench, tool, verdict, dialogBody } from "./shell.mjs";

// Preserve live controls during playback and slider drags. Replacing the root
// on each input loses pointer capture, keyboard focus and open details.
function patch(old, fresh) {
  if (!old || old.nodeName !== fresh.nodeName || old.nodeType !== fresh.nodeType) {
    old?.replaceWith(fresh.cloneNode(true));
    return;
  }
  if (fresh.nodeType !== 1) {
    if (old.nodeValue !== fresh.nodeValue) old.nodeValue = fresh.nodeValue;
    return;
  }
  if (fresh.hasAttribute("data-managed") && fresh.dataset.managed === old.dataset.managed) return;
  for (const a of old.getAttributeNames()) {
    if (!fresh.hasAttribute(a) && !managed[old.localName]?.includes(a)) old.removeAttribute(a);
  }
  for (const a of fresh.attributes) {
    if (old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
  }
  for (let j = 0; j < fresh.childNodes.length; j++) {
    if (!old.childNodes[j]) old.append(fresh.childNodes[j].cloneNode(true));
    else patch(old.childNodes[j], fresh.childNodes[j]);
  }
  while (old.childNodes.length > fresh.childNodes.length) old.lastChild.remove();
  syncFields(old, fresh);
}

function syncFields(old, fresh) {
  if (
    ["select", "input", "textarea"].includes(old.localName) &&
    old.type !== "file" &&
    old.value !== fresh.value &&
    !(old === document.activeElement && old.dataset.entry === "live")
  )
    old.value = fresh.value;
  if (old.localName === "input" && old.checked !== fresh.checked) old.checked = fresh.checked;
}

// Resetting either canvas dimension clears the drawing buffer.
const managed = { details: ["open"], canvas: ["width", "height"] };

export async function start(items, collection) {
  const main = document.querySelector("main");
  const edits = session(main);
  const root = main.querySelector(".case-shell");
  const saved = new Map(),
    positions = new Map(),
    pins = new Map(),
    drafts = new Map();
  const initial = Number(Object.keys(items)[0]);
  let reviewing = false;
  let active,
    panel = "",
    nextMaterial,
    focusMode = false,
    hideLayers = false,
    timer,
    frame,
    rendered;
  // Independent experiments must survive a visit to the guided presets.
  const slot = () => (reviewing ? "tour-" + active : active);
  const context = () => saved.get(slot());
  const item = () => items[active];
  const $ = (selector) => root.querySelector(selector);
  const dialog = document.createElement("dialog");
  dialog.className = "wb-dialog";
  dialog.setAttribute("aria-labelledby", "wb-heading");
  root.replaceChildren(dialog);
  const content = document.createElement("div");
  content.className = "wb-desk";
  root.prepend(content);
  const notice = document.createElement("div");
  notice.className = "wb-toast";
  notice.hidden = true;
  notice.setAttribute("role", "status");
  root.append(notice);
  let hideMessage,
    autosave,
    lastSaved = "",
    revision = 0,
    importId = 0;
  let ready = false,
    paused = false,
    statusKind = "ok";
  const workspace = await openWorkspace(main, notify);

  function toast(text) {
    clearTimeout(hideMessage);
    const node = dialog.open && dialog.querySelector(".wb-feedback");
    if (node) {
      node.textContent = text;
      return;
    }
    notice.textContent = text;
    notice.hidden = false;
    hideMessage = setTimeout(() => (notice.hidden = true), 4800);
  }
  function status(text, kind = "ok") {
    lastSaved = text;
    statusKind = kind;
    const historyButton = $('[data-shell="save"]');
    if (historyButton) {
      historyButton.dataset.status = kind;
      historyButton.title = "保存进度 · " + text;
    }
    const info = dialog.querySelector("[data-storage-note]");
    if (info) info.textContent = text;
  }
  function notify(type, value) {
    if ((type === "stored" || type === "submitted") && value === revision) {
      if (paused)
        status(
          type === "stored" ? "本机存档已清除，本页暂停自动保存" : "已请求清除，本页暂停自动保存",
          "paused",
        );
      else if (!autosave) status(type === "stored" ? "已保存在此浏览器" : "已发送给工作台保存");
    } else if (type === "error" || type === "warning") {
      if (type === "error")
        status(paused ? "无法确认清除结果，已暂停自动保存" : "本次修改仅留在当前页面", "error");
      toast(String(value));
    }
  }
  function store() {
    clearTimeout(autosave);
    autosave = undefined;
    if (!ready || !workspace.available || paused) return;
    const state = {
      v: 1,
      build: main.dataset.build,
      id: active && !reviewing ? active : lastCase,
      theme: document.documentElement.dataset.theme,
      saved: [...saved].filter(([id]) => typeof id === "number"),
      pins: [...pins].filter(([id]) => typeof id === "number"),
      drafts: [...drafts].filter(([key]) => !key.startsWith("tour-")),
      versions: edits.list(),
    };
    try {
      workspace.store(state, ++revision);
    } catch (err) {
      status("更改未保存", "error");
      toast(
        err.name === "QuotaExceededError" ? "浏览器空间不足。请导出结果后清理节点。" : err.message,
      );
    }
  }
  function changed(now = false) {
    if (!ready || !workspace.available || paused) return;
    clearTimeout(autosave);
    status("保存中", "pending");
    if (now) store();
    else autosave = setTimeout(store, 230);
  }
  let lastCase = collection?.initial ?? initial;
  const validSnapshot = (id, state) =>
    Number.isInteger(id) &&
    Object.hasOwn(items, id) &&
    state &&
    Number.isInteger(state.caseIndex) &&
    state.caseIndex >= 0 &&
    state.caseIndex < items[id].cases.length;
  function hydrate() {
    const prior = workspace.data;
    if (!prior || prior.v !== 1 || prior.build !== main.dataset.build) return;
    try {
      for (const [id, doc] of prior.saved)
        if (validSnapshot(id, doc)) {
          if (doc.playing) doc.playing = false;
          items[id].resume?.(doc);
          saved.set(id, doc);
        }
      for (const [id, rows] of prior.pins)
        if (saved.has(id) && Array.isArray(rows)) pins.set(id, rows);
      for (const [key, value] of prior.drafts)
        if (typeof key === "string" && typeof value === "string") drafts.set(key, value);
      for (const [id, list] of prior.versions)
        if (Object.hasOwn(items, id)) {
          edits
            .snapshots(id)
            .push(...list.filter((v) => v?.data?.id === id && validSnapshot(id, v.data.state)));
        }
      if (["dark", "light"].includes(prior.theme))
        document.documentElement.dataset.theme = prior.theme;
      if (saved.has(prior.id)) lastCase = prior.id;
      return true;
    } catch {
      saved.clear();
      pins.clear();
      drafts.clear();
      edits.forget();
      toast("未能恢复上次编辑，已打开原始材料。");
    }
  }
  async function readFiles(target) {
    const files = Array.from(target.files);
    if (!files.length) return;
    const owner = context();
    const mode = slot();
    const id = ++importId;
    const input = target.dataset.import;
    target.value = "";
    const entry = item();
    if (!entry.readFiles) return;
    halt();
    target.disabled = true;
    const importing = setTimeout(() => {
      if (id === importId) toast("正在读取本地文件…");
    }, 350);
    try {
      const result = await entry.readFiles(files, input, owner);
      if (id !== importId || owner !== context() || mode !== slot()) return;
      if (!result?.action) throw Error("没有可导入的内容。");
      if (!send(result.action, result.value)) return;
      toast(result.message || "已读入文件。");
    } catch (err) {
      if (id === importId && owner === context())
        toast(err.message || "文件读取失败，保留了原有内容。");
    } finally {
      clearTimeout(importing);
      target.disabled = false;
    }
  }
  function currentReport() {
    const fixed = pins.get(slot());
    if (!fixed) return rendered.handoff;
    const byLabel = new Map(fixed);
    const changes = rendered.facts.flatMap(([name, value]) => {
      const previous = byLabel.get(name) ?? "—";
      return previous === value ? [] : [`${name}　${previous} → ${value}`];
    });
    return changes.length
      ? rendered.handoff + "\n\n本地对照 · 固定值 → 当前值\n" + changes.join("\n")
      : rendered.handoff;
  }
  const key = () => [slot(), context().caseIndex].join("/");
  function halt() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    if (context()?.playing) {
      context().playing = false;
      update();
    }
  }
  function toggleTheme() {
    const dark = document.documentElement.dataset.theme
      ? document.documentElement.dataset.theme === "dark"
      : matchMedia("(prefers-color-scheme:dark)").matches;
    document.documentElement.dataset.theme = dark ? "light" : "dark";
  }
  function show(which) {
    halt();
    panel = which;
    if (which === "save" && autosave) store();
    if (which === "export") collectFiles();
    const titles = {
      save: "保存进度",
      evidence: "依据与材料",
      handoff: "交接单",
      use: "如何换数据",
      reset: "重置前确认",
      switch: "切换材料前确认",
      export: "导出当前结果",
    };
    const state = { ...context(), id: active };
    const draft = drafts.get(key()) ?? currentReport();
    let detail;
    if (which === "save")
      detail = edits.show(slot(), active, lastSaved, workspace, paused, !!collection);
    else if (which === "export") detail = outputPanel();
    else detail = dialogBody(which, item(), state, rendered, draft);
    dialog.innerHTML = `<header class="wb-bar"><h2 id="wb-heading">${titles[which]} · ${field(active)}</h2>${tool("close", "关闭")}</header><div class="wb-detail">${detail}</div>`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  function reset() {
    if (panel === "switch") {
      go(active, { index: nextMaterial, review: reviewing, focus: "select[data-case]" });
      return;
    }
    for (const k of drafts.keys()) if (k.startsWith(slot() + "/")) drafts.delete(k);
    go(active, {
      index: reviewing ? 0 : (item().initial ?? 0),
      review: reviewing,
      focus: 'button[data-shell="reset"]',
    });
  }
  dialog.addEventListener("close", () => {
    if (!dialog.open) {
      panel = "";
      dialog.replaceChildren();
    }
  });
  async function copy() {
    const target = dialog.querySelector("textarea:not([hidden])");
    if (!target) return;
    const text = target.value;
    target.focus();
    target.select();
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      /* The PM sandbox may refuse programmatic clipboard access. */
    }
    const feedback = dialog.querySelector(".wb-feedback");
    if (feedback && target.isConnected)
      feedback.textContent = copied
        ? "已复制到剪贴板。"
        : "已选中文本，请用系统复制命令或长按复制。";
  }
  let files = [],
    selected = 0,
    models;
  function presets(file) {
    const node = document.getElementById("wb-blender");
    if (!node || !file.name.endsWith(".py")) return "";
    models ??= JSON.parse(node.textContent);
    const options = models.filter((m) => m.id === active);
    if (!options.length) return "";
    return `<section class="stack wb-presets"><h3>Blender 预设工程</h3>
     <p class="sub">下面是原始 .blend 工程${workspace.standalone ? "" : "的 ZIP 包"}。当前修改请用上方的 Python 脚本带入 Blender。</p>
     <div class="row">${options.map((m) => `<button data-shell="blender" data-project="${html(m.name)}">${html(m.label)}</button>`).join("")}</div></section>`;
  }
  function collectFiles() {
    files = [item().export(context()), ...(item().outputs?.(context()) ?? [])].filter(Boolean);
    selected = Math.max(
      0,
      files.findIndex((f) => f.text || f.bytes),
    );
  }
  function outputPanel() {
    const file = files[selected];
    const count = files.filter((f) => f.text || f.bytes).length;
    const chooser =
      files.length > 1
        ? `<label class="wb-choice">导出内容<select data-file-choice>${files.map((f, i) => `<option value="${i}" ${selected === i ? "selected" : ""}>${html(f.label || f.name)}${!f.text && !f.bytes ? " · 暂无数据" : ""}</option>`).join("")}</select></label>`
        : "";
    const help = `<p>${html(file.help)}</p>`;
    if (!file.text && !file.bytes) return chooser + help;
    const destination = workspace.fileName(file);
    let tip = workspace.standalone ? "" : "在工作台确认文件名和大小后保存。";
    if (!workspace.supported) tip = "当前预览只支持复制。";
    else if (destination !== file.name) tip = "将保存为 " + html(destination);
    const source = file.bytes
      ? `<pre class="wb-binary">${html(file.preview || "二进制文件")}</pre>`
      : `<textarea id="output" rows="10" readonly spellcheck="false" aria-label="文件内容">${html(file.text)}</textarea>`;
    return `${chooser}<div class="wb-file"><b>${html(file.name)}</b><span class="sub">${(file.bytes?.length ?? new TextEncoder().encode(file.text).length).toLocaleString()} 字节</span></div>
      ${help}${source}
      <div class="row wb-out-buttons">
        ${workspace.supported ? `<button data-shell="download" class="primary wb-act" data-filename="${html(file.name)}">保存文件</button>` : ""}
        ${file.text ? '<button data-shell="copy" class="wb-act">复制内容</button>' : ""}
        ${workspace.supported && count > 1 ? `<button data-shell="pack" class="wb-act">全部打包 (${count})</button>` : ""}
      </div>
      <p class="wb-feedback" role="status">${tip}</p>${presets(file)}`;
  }
  function deliver(file) {
    try {
      const filename = workspace.download(file);
      toast(
        workspace.standalone
          ? "已请求下载 " + filename
          : "已请求保存 " + filename + "，请在工作台确认。",
      );
    } catch (err) {
      toast(err.message);
    }
  }
  function setFocusMode(value) {
    focusMode = value;
    $(".wb-grid").dataset.focus = String(value);
    $('[data-shell="panel"]').setAttribute("aria-expanded", String(!value));
  }
  function schedule() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    if (!context().playing) return;
    const tick = () => send("tick", "");
    if (item().interval <= 16) frame = requestAnimationFrame(tick);
    else timer = setTimeout(tick, item().interval ?? 120);
  }
  function updateMaterial() {
    const material = $("select[data-case]");
    material.value = String(context().caseIndex);
    if (item().materialName) {
      const label = item().materialName(context()) || item().cases[context().caseIndex];
      for (const option of material.options) {
        const name = option.selected ? label : item().cases[option.index];
        if (option.text !== name) option.text = name;
      }
      material.title = label;
    }
  }
  function updateReadings(view) {
    const pinned = pins.get(slot());
    const readingsView = $(".wb-readings");
    const snapshot = JSON.stringify([pinned, view.facts]);
    if (snapshot !== readingsView.dataset.snapshot) {
      readingsView.innerHTML = readings(view.facts, pinned);
      readingsView.dataset.snapshot = snapshot;
      $(".wb-grid").dataset.pinned = String(!!pinned);
      const pin = $(".wb-lock");
      pin.setAttribute("aria-pressed", String(!!pinned));
      pin.querySelector("span").textContent = pinned ? "取消对照" : "固定对照";
      pin.setAttribute("aria-label", pin.querySelector("span").textContent);
      pin.title = pinned ? "移除固定值，保留当前操作" : "固定此刻的读数，调整参数后查看差异";
    }
  }
  function update() {
    rendered = item().view(context());
    updateMaterial();
    const view = rendered;
    const body = $(".wb-current");
    for (const [el, code] of [
      [body, view.html],
      [$(".wb-layers"), view.left],
      [$(".wb-properties"), view.right],
    ]) {
      if (el !== body && el._code === code) continue;
      const fragment = el.cloneNode(false);
      fragment.innerHTML = code ?? "";
      for (const range of fragment.querySelectorAll('input[type="range"]')) {
        const low = Number(range.min),
          length = Number(range.max || 100) - low;
        if (length > 0)
          range.style.setProperty("--progress", ((range.valueAsNumber - low) / length) * 100 + "%");
      }
      patch(el, fragment);
      if (el !== body) el._code = code;
    }
    const result = $("#verdict");
    if (result.dataset.tone !== view.tone || result.dataset.text !== view.verdict) {
      const template = document.createElement("template");
      template.innerHTML = verdict(view);
      patch(result, template.content.firstElementChild);
      result.dataset.text = view.verdict;
      $(".wb-result").dataset.tone = view.tone;
    }
    updateReadings(view);
    if (panel === "evidence" && dialog.open) {
      dialog.querySelector(".case-body").innerHTML = view.evidence;
    }
    const { past, future } = edits.history(slot());
    $('[data-shell="undo"]').disabled = !past.length;
    $('[data-shell="redo"]').disabled = !future.length;
    item().setup?.(body, context(), send);
    if (!lastSaved)
      status(
        workspace.available ? "本机自动保存" : "仅在当前页面保留",
        workspace.available ? "ok" : "error",
      );
    collection?.sync(root, active, context());
    schedule();
  }
  function send(action, value) {
    if (!active) return;
    const track =
      !action.startsWith("build-") &&
      ![
        "play",
        "tick",
        "view",
        "part",
        "fold",
        "space",
        "gizmo",
        "pan",
        "probe",
        "project-tab",
        "project-file",
        "test-row",
        "run-build",
        "stop-build",
        "stage",
        "pane",
        "file",
        "locate",
        "line",
        "pick",
        "zoom",
        "edit",
        "steady",
        "first",
        "low",
        "peakJump",
      ].includes(action);
    const before = track ? structuredClone(context()) : null;
    try {
      item().act(context(), action, String(value ?? ""));
    } catch (error) {
      if (before) apply(before);
      toast(error.message);
      return;
    }
    if (before && JSON.stringify(before) !== JSON.stringify(context())) {
      const group =
        /^(?:source-code|doc-raw|doc-note|joint-|move|drag-|place|time|note|width|offset|threshold|point|slider|frame|peak|turn|scale|freq|fee|cursor|shift)/.test(
          action,
        )
          ? action
          : null;
      edits.remember(slot(), before, group);
    }
    update();
    if (action !== "tick" || !context().playing) changed();
    return true;
  }
  function renderCase(id, options) {
    if (!saved.has(slot()) || options.index != null) {
      pins.delete(slot());
      edits.clear(slot());
      const ix = options.index ?? (reviewing ? 0 : (item().initial ?? 0));
      const state = item().init(ix);
      state.caseIndex = ix;
      if (options.extra) state.jointSample = true;
      saved.set(slot(), state);
    }
    if (options.config) item().act(context(), "config", options.config);
    if (options.review && id === 2) item().act(context(), "mode", "worst");
    const ix = context().caseIndex;
    document.title = field(id) + " · " + item().title;
    content.innerHTML = workbench(id, item(), ix, !!collection) + (collection?.footer(id) ?? "");
    setFocusMode(focusMode);
    $(".wb-grid").dataset.folded = String(hideLayers);
    $('[data-shell="layers"]').setAttribute("aria-expanded", String(!hideLayers));
  }
  function focusCase(options) {
    const returning = !reviewing && options.index == null && active;
    window.scrollTo(0, returning ? (positions.get(active) ?? 0) : 0);
    content.querySelector("h1")?.setAttribute("tabindex", "-1");
    if (!options.first)
      content.querySelector(options.focus ?? "h1")?.focus({ preventScroll: true });
  }
  function go(id, options = {}) {
    halt();
    importId++;
    if (active) item().leave?.(context());
    if (active && !reviewing) positions.set(active, window.scrollY);
    if (dialog.open) dialog.close();
    panel = "";
    active = id;
    reviewing = !!options.review;
    if (!id) {
      content.innerHTML = collection.review(items);
      document.title = "行业工作台 · Dovspace";
    } else {
      renderCase(id, options);
    }
    collection?.activate(root, id);
    if (id) {
      if (!reviewing) lastCase = id;
      update();
      status(lastSaved, statusKind);
    }
    if (!options.first && !reviewing) changed();
    focusCase(options);
  }
  root.addEventListener("input", (e) => {
    const target = e.target;
    if (target.id === "handoff") {
      if (target.value === currentReport()) drafts.delete(key());
      else drafts.set(key(), target.value);
      changed();
    }
    if (target.dataset.entry === "live" && target.hasAttribute("data-act")) {
      send(target.dataset.act, target.value);
    }
    if (target.type === "range" && target.hasAttribute("data-act")) {
      const rail = target.closest(".wb-layers,.wb-properties");
      if (rail) rail._code = null;
      send(target.dataset.act, target.value);
    }
  });
  root.addEventListener("change", (e) => {
    const target = e.target;
    const rail = target.closest(".wb-layers,.wb-properties");
    if (rail) rail._code = null;
    if (target.type === "file" && target.hasAttribute("data-import")) {
      void readFiles(target);
      return;
    }
    if (target.hasAttribute("data-file-choice")) {
      selected = target.selectedIndex;
      dialog.querySelector(".wb-detail").innerHTML = outputPanel();
      dialog.querySelector("[data-file-choice]")?.focus({ preventScroll: true });
      return;
    }
    if (target.hasAttribute("data-case")) {
      nextMaterial = Number(target.value);
      if (item().dirty?.(context())) {
        target.value = String(context().caseIndex);
        show("switch");
      } else go(active, { index: nextMaterial, review: reviewing, focus: "select[data-case]" });
    } else if (
      target.type !== "range" &&
      target.dataset.entry !== "live" &&
      target.hasAttribute("data-act")
    ) {
      send(
        target.dataset.act,
        target.type === "checkbox" ? String(Number(target.checked)) : target.value,
      );
    }
  });
  function apply(state) {
    halt();
    const dest = context();
    item().leave?.(dest);
    for (const k of Object.keys(dest)) delete dest[k];
    Object.assign(dest, structuredClone(state));
    importId++;
    if (dest.playing) dest.playing = false;
    item().resume?.(dest);
    update();
  }
  function step(direction) {
    if (!active) return;
    const state = edits.move(slot(), direction, context());
    if (state) {
      apply(state);
      changed();
    }
  }
  function checkpoint() {
    return {
      id: active,
      state: structuredClone(context()),
      pin: pins.get(slot()),
      draft: drafts.get(key()),
    };
  }
  function resume(data) {
    if (data.pin) pins.set(slot(), data.pin);
    else pins.delete(slot());
    apply(data.state);
    if (data.draft !== undefined) drafts.set(key(), data.draft);
    else drafts.delete(key());
  }
  document.addEventListener("keydown", (e) => {
    if (
      !active ||
      dialog.open ||
      root.classList.contains("choosing") ||
      e.isComposing ||
      e.altKey ||
      !(e.ctrlKey || e.metaKey)
    )
      return;
    const k = e.key.toLowerCase();
    if (k === "s") {
      e.preventDefault();
      if (e.target.matches("input,textarea")) e.target.blur();
      show("save");
      return;
    }
    if (
      !["y", "z"].includes(k) ||
      e.target.matches("textarea,input[type=text],input[type=number],[contenteditable]")
    )
      return;
    e.preventDefault();
    step(e.shiftKey || k === "y" ? "redo" : "undo");
  });
  root.addEventListener("pointerdown", () => edits.split(), { passive: true });
  root.addEventListener("focusin", (e) => {
    if (
      active &&
      context()?.playing &&
      e.target.matches(".wb-properties input,.wb-layers input,.wb-properties select")
    )
      halt();
  });
  function fork() {
    const text = edits.saveHtml(checkpoint());
    if (text) {
      const savedCopy = dialog.querySelector("textarea");
      savedCopy.hidden = false;
      savedCopy.value = text;
      void copy();
    } else {
      dialog.querySelector(".wb-feedback").textContent = "已请求保存，双击下载的 HTML 可继续。";
    }
  }
  function storageTool(which) {
    switch (which) {
      case "editable":
        if (workspace.packages) {
          const htmlCopy = edits.saveHtml(checkpoint());
          const name = "R" + active + "-editable";
          try {
            deliver({
              name: name + ".zip",
              bytes: bundleFiles([{ name: name + ".html", text: htmlCopy }]),
            });
          } catch (err) {
            toast(err.message);
          }
        }
        break;
      case "confirm-forget": {
        if (!workspace.available || paused) break;
        clearTimeout(autosave);
        autosave = undefined;
        paused = true;
        status("正在清除本机存档", "pending");
        show("save");
        try {
          workspace.store(null, ++revision);
        } catch {
          notify("error", "清除未完成，请检查浏览器存储设置。");
        }
        break;
      }
      case "resume-save":
        if (paused) {
          paused = false;
          changed(true);
          show("save");
        }
        break;
      case "fork":
        fork();
        break;
      default:
        return false;
    }
    return true;
  }
  function editSnapshot(which, target) {
    const list = edits.snapshots(slot());
    const index = Number(target.dataset.index);
    const feedback = dialog.querySelector(".wb-feedback");
    if (which === "keep") {
      if (list.length >= 12) {
        feedback.textContent = "本页最多保留 12 个节点，请先移除一个。";
        return;
      }
      const input = dialog.querySelector("#checkpoint");
      const title =
        input.value.trim() || "快照 " + new Date().toLocaleTimeString("zh-CN", { hour12: false });
      list.unshift({
        title,
        data: checkpoint(),
        date: new Date().toLocaleString("zh-CN", { hour12: false }),
      });
      input.value = "";
      feedback.textContent =
        (paused || !workspace.available ? "已在本页添加「" : "已添加节点「") + title + "」。";
    } else if (which === "remove") {
      list.splice(index, 1);
      feedback.textContent = "已移除节点。";
    } else {
      edits.remember(slot(), structuredClone(context()), null);
      dialog.close();
      resume(list[index].data);
      changed(true);
      return;
    }
    dialog.querySelector("#versions").innerHTML = edits.rows(slot());
    changed(true);
  }
  function documentTool(target) {
    const which = target.dataset.shell;
    if (storageTool(which)) return true;
    switch (which) {
      case "close":
        dialog.close();
        break;
      case "copy":
        void copy();
        break;
      case "download":
        deliver(files[selected]);
        break;
      case "blender": {
        const project = models.find((m) => m.id === active && m.name === target.dataset.project);
        if (project) deliver(modelFile(project));
        break;
      }
      case "pack":
        try {
          deliver({ name: "R" + active + "-results.zip", bytes: bundleFiles(files) });
        } catch (err) {
          toast(err.message);
        }
        break;
      case "regenerate":
        drafts.delete(key());
        dialog.querySelector("textarea").value = currentReport();
        changed();
        dialog.querySelector(".wb-feedback").textContent = "已恢复当前结果。";
        break;
      case "save":
        show("save");
        break;
      case "undo":
      case "redo":
        step(which);
        break;
      case "keep":
      case "remove":
      case "restore": {
        editSnapshot(which, target);
        break;
      }
      default:
        return false;
    }
    return true;
  }
  function handleTool(target) {
    if (documentTool(target)) return;
    const which = target.dataset.shell;
    switch (which) {
      case "close-nav":
      case "menu":
        halt();
        collection.toggle(root);
        break;
      case "layers":
        hideLayers = !hideLayers;
        $(".wb-grid").dataset.folded = String(hideLayers);
        target.setAttribute("aria-expanded", String(!hideLayers));
        break;
      case "jump": {
        const section = $(target.dataset.to);
        section.focus({ preventScroll: true });
        section.scrollIntoView({ block: "start" });
        break;
      }
      case "panel":
        setFocusMode(!focusMode);
        break;
      case "reset":
        if (item().dirty?.(context()) || [...drafts.keys()].some((k) => k.startsWith(slot() + "/")))
          show("reset");
        else reset();
        break;
      case "confirm-reset":
        reset();
        break;
      case "sun":
        toggleTheme();
        changed();
        break;
      case "pin":
        halt();
        setFocusMode(false);
        if (pins.has(slot())) pins.delete(slot());
        else pins.set(slot(), rendered.facts);
        changed();
        update();
        break;
      case "evidence":
      case "handoff":
      case "use":
      case "export":
        show(which);
        break;
    }
  }
  root.addEventListener("click", (e) => {
    const target = e.target.closest("[data-shell],[data-act],[data-route]");
    if (!target || target.matches("input,textarea,select,option,:disabled")) return;
    if (target.hasAttribute("data-act")) {
      if (dialog.open && panel === "evidence" && target.dataset.act === "doc-edit") dialog.close();
      send(target.dataset.act, target.dataset.val);
      return;
    }
    if (target.hasAttribute("data-route")) {
      collection?.navigate(target, go, root, context(), items);
      return;
    }
    handleTool(target);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      halt();
      if (autosave) store();
    }
  });
  readerTouch(root, dialog, halt);
  collection?.setup(root, items, halt);
  const restored = hydrate();
  try {
    if (!restored && edits.initial && validSnapshot(edits.initial.id, edits.initial.state)) {
      go(edits.initial.id, { first: true });
      resume(edits.initial);
    } else go(lastCase, { first: true });
  } catch (err) {
    if (!restored) throw err;
    active = undefined;
    saved.clear();
    pins.clear();
    drafts.clear();
    edits.forget();
    go(collection?.initial ?? initial, { first: true });
    toast("旧版存档无法恢复，已打开原始材料。");
  }
  ready = true;
  window.addEventListener("pagehide", () => {
    if (autosave) store();
  });
  main.dataset.ready = "yes";
}
