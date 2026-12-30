(() => {
  "use strict";
  const { icon, escape, examples, panel, part, range, report, describe, summary } =
    window.reviewSamples;
  const bar = document.getElementById("bar");
  const main = document.getElementById("review");
  const modal = document.getElementById("modal");
  const status = document.getElementById("status");
  const storageKey = "dovspace.proposal-review.v1";
  const boardWidth = 1320,
    boardHeight = 700;
  const fitScreen = matchMedia("(min-width: 1090px) and (min-height: 680px)");
  let view = fitScreen.matches ? "board" : "pairs";
  let group = 0,
    scene = "sidebar",
    placing = "",
    saved = true,
    speechTimer;
  let camera = { scale: 1, x: 0, y: 0, fit: true };
  let noteDraft, restoreFocus, modalPage, noteReturn;
  const baseline = [0, 0, 0];
  const data = {};
  function initial(key) {
    return {
      revision: examples[key].revision,
      selected: [1, 1, 1],
      excluded: [],
      notes: [],
      input: structuredClone(examples[key].initial),
      history: [],
      extra: "",
      preset: true,
    };
  }
  function validInput(key, input) {
    if (!input) return false;
    if (key === "weekly")
      return [input.start, input.end].every(
        (v) => typeof v === "string" && (!v || /^\d{4}-\d\d-\d\d$/.test(v)),
      );
    return (
      typeof input.query === "string" &&
      [0, 1, 2, 3].includes(input.project) &&
      Array.isArray(input.stars)
    );
  }
  const validChoices = (values) =>
    Array.isArray(values) && values.length === 3 && values.every((v) => [-1, 0, 1].includes(v));
  function validNote(key, n) {
    return (
      n &&
      Number.isSafeInteger(n.id) &&
      typeof n.key === "string" &&
      /^[0-2]-[01]$/.test(n.key) &&
      typeof n.text === "string" &&
      typeof n.context === "string" &&
      [n.x, n.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) &&
      validInput(key, n.input) &&
      validChoices(n.config)
    );
  }
  function validDraft(key, s) {
    return (
      s?.revision === examples[key].revision &&
      validChoices(s.selected) &&
      Array.isArray(s.excluded) &&
      typeof s.extra === "string" &&
      validInput(key, s.input) &&
      Array.isArray(s.notes) &&
      s.notes.every((n) => validNote(key, n))
    );
  }
  for (const key of Object.keys(examples)) data[key] = initial(key);
  try {
    const session = JSON.parse(sessionStorage.getItem(storageKey));
    if (session && Object.hasOwn(examples, session.scene)) {
      for (const key of Object.keys(examples)) {
        const item = session.data[key];
        if (
          validDraft(key, item) &&
          Array.isArray(item.history) &&
          item.history.every((s) => validDraft(key, s))
        )
          data[key] = item;
      }
      scene = session.scene;
    }
  } catch {
    saved = false;
  }
  const state = () => data[scene];
  const example = () => examples[scene];
  const config = (s = state()) => s.selected.map((v) => Math.max(0, v));
  const label = (g, v) =>
    v === -1 ? "未选" : String.fromCharCode(65 + v) + " · " + example().groups[g].options[v];
  const ref = (g, v) => `${g + 1}${["A", "B"][v] ?? "–"}`;
  const caption = (key) => {
    const [g, v] = key.split("-").map(Number);
    return example().groups[g].name + " · " + label(g, v);
  };
  const getTitle = (s) => s.selected.map((v, g) => ref(g, v)).join("  /  ");
  function say(message) {
    clearTimeout(speechTimer);
    status.textContent = message;
    speechTimer = setTimeout(() => {
      status.textContent = "";
    }, 2200);
  }
  function persist() {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ scene, data }));
      saved = true;
    } catch {
      saved = false;
    }
    const hint = document.getElementById("storage-hint");
    if (hint) hint.textContent = saved ? "保存在当前标签页" : "临时模式 · 刷新会丢失";
  }
  function btn(action, text, style = "", value = "", extra = "") {
    return `<button type="button" class="${style}" data-action="${action}" data-value="${value}" ${extra}>${text}</button>`;
  }
  const named = (title) => `aria-label="${title}" title="${title}"`;
  const tool = (action, symbol, title, value = "", style = "") =>
    btn(action, icon(symbol, 17), "tool " + style, value, named(title));
  const press = (active) => `aria-pressed="${active}"`;
  function header() {
    const s = state();
    bar.innerHTML = `<div class="identity"><span class="brand">${icon("layers", 21)}</span>
    <h1>方案评审</h1><span class="slash">/</span>
    <label class="scene-switch">${icon(example().icon, 17)}
      <select id="scene" aria-label="切换评审示例">${Object.entries(examples)
        .map(
          ([id, item]) =>
            `<option value="${id}" ${id === scene ? "selected" : ""}>${item.title}</option>`,
        )
        .join("")}</select>${icon("chevron", 14)}</label>
    <span class="demo">本地示例</span></div>
    <nav aria-label="查看方式" class="toggle">${btn("view", icon("board") + "画布", "", "board", press(view === "board"))}${btn("view", icon("split") + "逐组对比", "", "pairs", press(view === "pairs"))}</nav>
    <div class="actions">
      ${tool("help", "info", "使用说明")}
      ${tool("history", "history", "历史版本（" + s.history.length + "）")}
      ${btn("notes", icon("note") + `<span>批注</span><b>${s.notes.length}</b>`, "notes-btn", "", named("全部批注（" + s.notes.length + "）"))}
      ${btn("brief", icon("list") + "交接单", "primary")}
    </div>`;
  }
  function controls(g, v) {
    const key = g + "-" + v;
    const active = state().selected[g] === v;
    const excluded = state().excluded.includes(key);
    const count = state().notes.filter((n) => n.key === key).length;
    const name = caption(key);
    return `<div class="choice-tools">
      ${btn("pin", icon("note", 15) + (count ? "<small>" + count + "</small>" : ""), "tool pin-btn", key, named("批注 " + name))}
      ${tool("skip", excluded ? "reset" : "skip", (excluded ? "恢复备选 " : "弃用 ") + name, key, excluded ? "skip-on" : "")}
      ${btn("choose", (active ? icon("check", 14) : "") + (active ? "已选" : "采用"), "choose", key, press(active) + " " + named((active ? "取消选择 " : "采用 ") + name))}
    </div>`;
  }
  function markers(key, context) {
    const samePreview = (n) =>
      n.key === key &&
      n.context === context &&
      n.compact === (view === "board") &&
      (scene !== "weekly" || key !== "2-1" || n.config[1] === config()[1]);
    return state()
      .notes.map((note, i) =>
        samePreview(note)
          ? btn(
              "edit",
              i + 1,
              "marker",
              note.id,
              `style="left:${note.x * 100}%;top:${note.y * 100}%" ${named("编辑批注 " + (i + 1))}`,
            )
          : "",
      )
      .join("");
  }
  function choice(g, v) {
    const s = state(),
      key = g + "-" + v;
    const active = s.selected[g] === v,
      excluded = s.excluded.includes(key);
    const compact = view === "board";
    const context = describe(scene, s.input);
    return `<article class="choice ${active ? "chosen" : ""} ${excluded ? "skipped" : ""}" data-key="${key}" aria-label="${caption(key)}">
      <header><h3><b>${v ? "B" : "A"}</b>${example().groups[g].options[v]}</h3>${controls(g, v)}</header>
      <div class="sample" data-sample="${key}">
        ${part(scene, g, v, s.input, compact, config())}
        ${markers(key, context)}
      </div>
      <footer><span>${excluded ? "已弃用 · 可恢复" : example().groups[g].tips[v]}</span>${tool("inspect", "expand", "单独试用 " + caption(key), key)}</footer>
    </article>`;
  }
  function pair(g) {
    return `<div class="pair">${choice(g, 0)}${choice(g, 1)}</div>`;
  }
  function preview(base = false) {
    const s = state();
    const code = base ? "original" : "merged";
    const missing = s.selected.includes(-1) ? "<p>未选择的部分暂用原稿</p>" : "";
    return `<section class="preview ${code}"><header><h2>${icon(base ? "layers" : "sparkle", 18)}${base ? "原稿" : "组合预览"}</h2>
      ${!base && s.preset ? '<span class="seed">示例组合</span>' : ""}
      ${tool("inspect", "expand", base ? "放大原稿" : "放大组合预览", code)}
    </header>
    <div class="preview-card">${!base ? `<div class="flow-refs">${s.selected.map((v, g) => btn("group", ref(g, v), "", g, named("比较" + example().groups[g].name))).join(icon("add", 12))}</div>` : ""}
      <div data-sample="${code}">${panel(scene, base ? baseline : config(), s.input)}</div>
      ${!base ? `<footer>${btn("save", icon("save") + "保存这版", "save")}${btn("inspect", "试用组合" + icon("right"), "secondary", "merged")}</footer>` : ""}
    </div>
    ${base ? "<p>固定基准 · 输入与候选方案同步</p>" : missing}</section>`;
  }
  function connectors() {
    const lines = [112, 338, 586]
      .map((y, g) => {
        const pick = state().selected[g];
        const left = 344 + g * 13,
          right = 341 + g * 13;
        // Route an A selection above its sibling, never through the B preview.
        const top = [26, 223, 484][g];
        const source = pick === 0 ? 631 : 957;
        const route =
          pick === 0
            ? `M631 ${y} Q640 ${y} 640 ${y - 10} V${top + 10} Q640 ${top} 650 ${top} H957 C1000 ${top} 974 ${right} 1018 ${right}`
            : `M957 ${y} C995 ${y} 980 ${right} 1018 ${right}`;
        const link =
          pick < 0
            ? ""
            : `<g class="wired"><path d="${route}"/><circle cx="${source}" cy="${y}" r="3"/><circle cx="1018" cy="${right}" r="3"/></g>`;
        return `<path d="M264 ${left} C296 ${left} 281 ${y} 323 ${y}"/>${link}`;
      })
      .join("");
    return `<svg class="wires" aria-hidden="true" viewBox="0 0 1320 700">${lines}</svg>`;
  }
  function board() {
    return `<div id="stage" tabindex="0" aria-label="方案画布，方向键移动，加减号缩放">
      <div id="world">${connectors()}${preview(true)}
        <div class="groups">${example()
          .groups.map(
            (row, g) => `<section class="group group-${g}">
          <header><h2>${btn("group", `<span class="num">0${g + 1}</span>${row.name}${icon("next", 14)}`, "", g, named("逐组对比 " + row.name))}</h2>
          </header>${pair(g)}</section>`,
          )
          .join("")}</div>
        ${preview()}
      </div>
    </div>`;
  }
  function pairs() {
    const s = state();
    return `<div class="reading"><div class="reader-head">
      <nav class="steps" aria-label="比较分组">${example()
        .groups.map(({ name }, g) =>
          btn("group", `<span class="num">0${g + 1}</span>${name}`, "", g, press(group === g)),
        )
        .join("")}</nav>
      ${btn("inspect", icon("layers") + "查看原稿", "secondary look", "original")}
    </div>
    <div class="compare"><section><h2>${example().groups[group].name}</h2><p class="instruction">${example().instruction}</p>
      <p class="live-summary" aria-live="polite">${escape(summary(scene, s.input, config()))}</p>
      ${pair(group)}
      <div class="progress">${btn("group", icon("prev") + "上一组", "secondary", group - 1, group ? "" : "disabled")}
      <span>${group + 1} / 3</span>
      ${group < 2 ? btn("group", "下一组" + icon("next"), "secondary", group + 1) : btn("inspect", "试用组合" + icon("right"), "secondary", "merged")}</div>
    </section>${preview()}</div>
    <div class="mobile-result">
      ${btn("inspect", icon("sparkle") + "组合预览　" + getTitle(s), "secondary", "merged")}
      ${btn("save", icon("save") + "保存这版", "secondary")}
    </div>
    </div>`;
  }
  function bottom() {
    return `<div class="bottom"><div class="tools">
      ${view === "board" ? tool("zoom", "minus", "缩小", "-1") + btn("fit", "100%", "percent", "", named("恢复适屏比例")) + tool("zoom", "add", "放大", "1") + "<i></i>" + tool("fit", "fit", "适应画布") : ""}
      ${tool("reset", "reset", "重置当前示例")}
      ${tool("help", "info", "查看操作说明", "", "small-help")}
      </div>
      <span class="hint">${view === "board" ? icon("hand", 15) + "拖动空白处平移 · 点击组名放大对比" : ""}</span>
      <span class="storage">${icon("lock", 13)}<span id="storage-hint">${saved ? "保存在当前标签页" : "临时模式 · 刷新会丢失"}</span></span>
    </div>`;
  }
  function render() {
    placing = "";
    status.textContent = "";
    header();
    main.className = view;
    main.innerHTML = (view === "board" ? board() : pairs()) + bottom();
    if (view === "board") position();
  }
  function position() {
    const stage = document.getElementById("stage");
    if (!stage) return;
    const w = stage.clientWidth,
      h = stage.clientHeight;
    const scale = Math.max(0.16, Math.min((w - 42) / boardWidth, (h - 86) / boardHeight, 1.36));
    if (camera.fit)
      camera = {
        fit: true,
        scale,
        x: (w - boardWidth * scale) / 2,
        y: (h - 54 - boardHeight * scale) / 2,
      };
    const a = camera;
    a.x = Math.max(65 - boardWidth * a.scale, Math.min(a.x, w - 65));
    a.y = Math.max(55 - boardHeight * a.scale, Math.min(a.y, h - 90));
    document.getElementById("world").style.transform =
      `translate(${a.x}px,${a.y}px) scale(${a.scale})`;
    main.querySelector(".percent").textContent = Math.round(a.scale * 100) + "%";
  }
  function zoom(delta, x, y) {
    const stage = document.getElementById("stage");
    const a = camera,
      scale = Math.max(0.2, Math.min(2.4, a.scale * (delta > 0 ? 1.17 : 1 / 1.17)));
    x ??= stage.clientWidth / 2;
    y ??= (stage.clientHeight - 54) / 2;
    camera = {
      fit: false,
      scale,
      x: x - ((x - a.x) * scale) / a.scale,
      y: y - ((y - a.y) * scale) / a.scale,
    };
    position();
  }
  function targetConfig(key) {
    if (key === "original") return baseline;
    const merged = config();
    if (key !== "merged") {
      const [g, v] = key.split("-").map(Number);
      merged[g] = v;
    }
    return merged;
  }
  function refreshSamples(except) {
    const s = state();
    if (placing) cancelPin();
    const readout = main.querySelector(".live-summary");
    if (readout) readout.textContent = summary(scene, s.input, config());
    for (const box of document.querySelectorAll("[data-sample]")) {
      const key = box.dataset.sample;
      const [g, v] = key.split("-").map(Number);
      const full = box.dataset.full || !Number.isInteger(g);
      const next = full
        ? panel(scene, targetConfig(key), s.input)
        : part(scene, g, v, s.input, view === "board", config());
      if (except && box.contains(except)) {
        const temp = document.createElement("template");
        temp.innerHTML = next;
        const current = except.closest("[data-part]");
        for (const block of box.querySelectorAll("[data-part]")) {
          if (block !== current)
            block.replaceWith(temp.content.querySelector(`[data-part="${block.dataset.part}"]`));
        }
      } else box.innerHTML = next;
      if (!full) {
        box.querySelectorAll(".marker").forEach((n) => n.remove());
        box.insertAdjacentHTML("beforeend", markers(key, describe(scene, s.input)));
      }
    }
    persist();
  }
  function updateSample(action, value, el) {
    const input = state().input;
    if (action === "project") input.project = +value;
    if (action === "star") {
      const id = input.project;
      input.stars = input.stars.includes(id)
        ? input.stars.filter((p) => p !== id)
        : [...input.stars, id];
    }
    if (action === "range") Object.assign(input, range(+value));
    const box = el.closest("[data-sample]");
    refreshSamples();
    box
      ?.querySelector(`[data-action="${action}"]${value ? '[data-value="' + value + '"]' : ""}`)
      ?.focus({ preventScroll: true });
  }

  function open(page, title, body, footer = "") {
    modalPage = page;
    status.textContent = "";
    modal.innerHTML = `<div class="dialog-head"><h2 id="modal-title">${title}</h2>${tool("close", "close", "关闭")}</div>
      <div class="dialog-body">${body}</div>${footer ? "<footer>" + footer + "</footer>" : ""}`;
    if (!modal.open) {
      restoreFocus = document.activeElement;
      modal.showModal();
    }
    (modal.querySelector("[autofocus]") || modal.querySelector("button"))?.focus({
      preventScroll: true,
    });
  }
  function close() {
    modal.close();
    modal.replaceChildren();
    modalPage = "";
    if (restoreFocus?.isConnected) restoreFocus.focus({ preventScroll: true });
    else main.querySelector("button")?.focus({ preventScroll: true });
  }
  function inspect(key) {
    const partial = key.includes("-");
    const title = partial ? caption(key) : { original: "原稿", merged: "组合预览" }[key];
    const [g, v] = key.split("-").map(Number);
    let button = "";
    if (partial)
      button = btn("choose", state().selected[g] === v ? "取消选择" : "采用这项", "primary", key);
    if (key === "merged") button = btn("save", icon("save") + "保存这版", "primary");
    open(
      "inspect",
      title,
      `<p>${partial ? "其余两组沿用当前组合。" : ""}${example().instruction}</p>
      <div class="standalone" data-sample="${key}" data-full="yes">${panel(scene, targetConfig(key), state().input)}</div>`,
      btn("close", "返回评审", "secondary") + button,
    );
  }
  function cancelPin() {
    if (!placing) return;
    const card = main.querySelector(`[data-key="${placing}"]`);
    card.classList.remove("placing");
    card.querySelector(".locate")?.remove();
    card.querySelector(".pin-btn").focus({ preventScroll: true });
    placing = "";
    say("已取消批注");
  }
  function startPin(key) {
    placing = key;
    const card = main.querySelector(`[data-key="${key}"]`);
    card.classList.add("placing");
    card
      .querySelector(".sample")
      .insertAdjacentHTML(
        "beforeend",
        btn(
          "locate",
          icon("pin") + "点选批注位置",
          "locate",
          key,
          named("点选批注位置，按回车标记中心，Esc 取消"),
        ),
      );
    card.querySelector(".locate").focus({ preventScroll: true });
    say("点选位置，按 Esc 或点击空白处取消");
  }
  function locate(el, event) {
    const box = el.getBoundingClientRect();
    const fraction = (n) => Math.max(0, Math.min(1, Math.round(n * 1000) / 1000));
    const key = placing;
    const { input } = state();
    const draft = {
      key,
      id: Date.now(),
      width: el.offsetWidth,
      height: el.offsetHeight,
      x: event.detail ? fraction((event.clientX - box.left) / box.width) : 0.5,
      y: event.detail ? fraction((event.clientY - box.top) / box.height) : 0.5,
      input: structuredClone(input),
      config: config(),
      context: describe(scene, input),
      compact: view === "board",
      text: "",
    };
    cancelPin();
    status.textContent = "";
    editNote(draft);
  }
  const locationText = (n) =>
    `从左 ${Math.round(n.x * 100)}% · 从上 ${Math.round(n.y * 100)}% · ${Number(n.width)} × ${Number(n.height)}`;
  function editNote(note) {
    noteReturn = modalPage === "notes";
    noteDraft = note;
    const [g, v] = note.key.split("-").map(Number);
    open(
      "edit",
      caption(note.key),
      `<div class="frozen" style="width:${Number(note.width)}px;height:${Number(note.height)}px" inert>${part(scene, g, v, note.input, note.compact, note.config)}
      <span class="marker" style="left:${note.x * 100}%;top:${note.y * 100}%">${icon("pin", 14)}</span></div>
      <p>${locationText(note)}<br>${escape(note.context)}</p>
      <label class="field">批注意见<textarea id="note-text" rows="3" maxlength="800" placeholder="希望保留或调整哪个细节？" autofocus>${escape(note.text)}</textarea></label>
      <div class="error" role="alert"></div>`,
      (note.text ? btn("delete-note", "删除批注", "danger") : "") +
        btn("cancel-note", "取消", "secondary") +
        btn("save-note", "保存批注", "primary"),
    );
  }
  function finishNote(drop = false) {
    const input = modal.querySelector("#note-text");
    if (!drop && !input.value.trim()) {
      modal.querySelector(".error").textContent = "请输入批注意见";
      input.focus();
      return;
    }
    const s = state(),
      index = s.notes.findIndex((n) => n.id === noteDraft.id);
    if (drop) s.notes.splice(index, 1);
    else
      s.notes[index === -1 ? s.notes.length : index] = { ...noteDraft, text: input.value.trim() };
    persist();
    render();
    if (noteReturn) showNotes();
    else {
      close();
      main.querySelector(`[data-key="${noteDraft.key}"] .pin-btn`)?.focus({ preventScroll: true });
    }
    say(drop ? "已删除批注" : "批注已保留在原方案");
  }
  function showNotes() {
    const notes = state().notes;
    open(
      "notes",
      `全部批注 · ${notes.length}`,
      notes.length
        ? notes
            .map((note, i) =>
              btn(
                "edit",
                `<strong>${i + 1}　${caption(note.key)}</strong><span>${escape(note.text)}</span>
        <small>${locationText(note)} · ${escape(note.context)}</small>`,
                "entry",
                note.id,
              ),
            )
            .join("")
        : "<p>在候选方案右上角点批注图标，再点选具体位置。也可以按回车标记中心。换方案后，原意见仍在这里。</p>",
    );
  }
  function snapshot() {
    const s = state();
    if (s.history.length >= 24) {
      if (modal.open) close();
      say("已保存 24 版，可下载交接单留存。");
      return;
    }
    const { history, ...draft } = s;
    history.push({
      ...structuredClone(draft),
      at: new Date().toLocaleString("zh-CN", { hour12: false }),
    });
    if (modal.open) close();
    persist();
    render();
    say(`已保存 v${history.length} · 可从历史版本查看`);
  }
  function historyList() {
    const list = state().history;
    open(
      "history",
      "历史版本",
      list.length
        ? list
            .map((record, i) =>
              btn(
                "revision",
                `<strong>v${i + 1}　${getTitle(record)}</strong><small>${escape(record.at)} · ${record.notes.length} 条批注</small>`,
                "entry",
                i,
              ),
            )
            .toReversed()
            .join("")
        : "<p>点击「保存这版」保留当时的组合、试用条件和批注。之后的选择不会覆盖它。</p>",
    );
  }
  function revision(index) {
    const record = state().history[index];
    open(
      "revision",
      `v${index + 1} · ${getTitle(record)}`,
      `<div class="standalone" inert>${panel(scene, config(record), record.input)}</div>
        <pre>${escape(briefText(record))}</pre>`,
      btn("history", "返回历史", "secondary") + btn("restore", "用此版继续", "primary", index),
    );
  }
  function restore(index) {
    const s = state();
    if (s.history.length >= 24) {
      close();
      say("版本已满，请先导出交接单");
      return;
    }
    const record = structuredClone(s.history[index]);
    snapshot();
    delete record.at;
    data[scene] = { ...record, history: s.history };
    persist();
    render();
    say("已恢复选择，原草稿已另存至历史");
  }
  function briefText(s) {
    const demo = example();
    const lines = [
      `# ${demo.title} · 下一版修改清单`,
      "",
      `本地示例 · ${demo.revision} · ${getTitle(s)}${s.preset ? "（预设组合，待确认）" : ""}`,
      describe(scene, s.input),
      "",
      "## 方案取舍",
    ];
    demo.groups.forEach(({ name }, g) => {
      const chosen = s.selected[g];
      lines.push(`- ${name}　${chosen < 0 ? "待决定，预览暂用原稿" : "采用 " + label(g, chosen)}`);
      for (const v of [0, 1])
        if (v !== chosen)
          lines.push(
            `  - ${s.excluded.includes(g + "-" + v) ? "不采用" : "保留备选"} ${label(g, v)}`,
          );
    });
    if (scene === "weekly") {
      const { valid, rows, csv } = report(s.input, config(s)[1]);
      lines.push(
        "",
        !valid
          ? "日期无效，需重选之后核对。"
          : `本次试算中页面 ${rows.length} 行，CSV ${csv.length} 行。${!config(s)[1] ? "当前组合漏掉结束日，需修正。" : ""}`,
      );
    }
    if (s.notes.length) {
      lines.push("", "## 按原方案定位的批注");
      s.notes.forEach((note, i) =>
        lines.push(
          `${i + 1}. ${caption(note.key)}（${locationText(note)}）`,
          `   ${note.context} · 当时组合 ${getTitle({ selected: note.config })}`,
          `   ${note.text.replaceAll("\n", "\n   ")}`,
        ),
      );
    }
    lines.push(
      "",
      "## 复验要求",
      demo.checks,
      "请保留原稿，另交新版，说明每条意见的处理结果和未决问题。",
    );
    if (s.extra) lines.push("", "## 补充要求", s.extra);
    return lines.join("\n");
  }
  function brief() {
    const s = state();
    open(
      "brief",
      "交给 Agent 的修改清单",
      `<p>仅生成本地文字。核对内容后，复制到你选择的会话。</p>
      <label class="field">补充要求<textarea id="extra" rows="2" maxlength="1500" placeholder="例如，保持手机端的返回位置">${escape(s.extra)}</textarea></label>
      <label class="field">交接单预览<textarea readonly id="summary" rows="12">${escape(briefText(s))}</textarea></label>
      <div role="status" class="copy-state"></div>`,
      btn("download", icon("download") + "下载 Markdown", "secondary") +
        btn("copy", icon("copy") + "复制交接单", "primary"),
    );
  }
  function download(name, contents, type) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([contents], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  async function copy() {
    const area = modal.querySelector("#summary"),
      info = modal.querySelector(".copy-state");
    const button = modal.querySelector('[data-action="copy"]');
    button.disabled = true;
    info.textContent = "正在复制…";
    try {
      await navigator.clipboard.writeText(area.value);
      info.textContent = "已复制，可粘贴到会话。";
    } catch {
      area.focus();
      area.select();
      info.textContent = "浏览器未允许自动复制。请手动复制选中的文字或下载文件。";
    } finally {
      button.disabled = false;
    }
  }
  function help() {
    open(
      "help",
      "评审一组方案",
      `<div class="guide"><h3>先试用，再取舍</h3>
      <p>${example().instruction} 初次展示预选三个 B，点击「采用」替换同组选择。取消选择后，该组预览沿用原稿。减号图标可弃用或恢复备选。</p>
      <h3>比较与批注</h3><p>滚轮缩放，拖动画布空白处移动。点组名或「逐组对比」放大查看。候选右上角的批注图标可以标记位置，按回车标记中心。批注随原方案保存。</p>
      <h3>保存与交接</h3><p>「保存这版」为当前组合保留快照。历史和草稿只保存在当前标签页，关闭前请下载交接单。本页不会联系 PM 或 Agent。</p></div>`,
      btn("close", "知道了", "primary"),
    );
  }

  function choose(key, skip) {
    const [g, v] = key.split("-").map(Number),
      s = state();
    const excluded = s.excluded.includes(key);
    s.excluded = s.excluded.filter((id) => id !== key);
    s.preset = false;
    if (skip) {
      if (!excluded) s.excluded.push(key);
      if (s.selected[g] === v) s.selected[g] = -1;
    } else s.selected[g] = s.selected[g] === v ? -1 : v;
    if (modal.open) close();
    persist();
    render();
    main
      .querySelector(`[data-key="${key}"] [data-action="${skip ? "skip" : "choose"}"]`)
      ?.focus({ preventScroll: true });
    if (skip) say(excluded ? "已恢复备选" : "已弃用该方案");
    else say(s.selected[g] === -1 ? "暂用原稿，等待选择" : "已采用 " + caption(key));
  }
  function switchView(next, step) {
    const focusBar = document.activeElement?.closest(".toggle");
    view = next;
    group = step;
    camera.fit = true;
    render();
    if (focusBar) bar.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    else main.querySelector('.steps [aria-pressed="true"]')?.focus({ preventScroll: true });
    main.scrollTop = 0;
  }
  const actions = {
    view: (value) => switchView(value, group),
    group: (value) => switchView("pairs", +value),
    csv(value) {
      const { csv } = report(state().input, +value);
      download(
        `周报-${+value ? "含" : "不含"}结束日.csv`,
        "\uFEFF" + csv.map((row) => row.join(",")).join("\r\n"),
        "text/csv;charset=utf-8",
      );
      say(`已生成 CSV · ${csv.length} 行`);
    },
    inspect,
    choose: (value) => choose(value, false),
    skip: (value) => choose(value, true),
    pin: startPin,
    locate: (_, el, event) => locate(el, event),
    notes: showNotes,
    edit: (value) => editNote(state().notes.find((n) => n.id === +value)),
    "save-note": () => finishNote(),
    "delete-note"(_, el) {
      if (el.textContent === "确认删除") finishNote(true);
      else el.textContent = "确认删除";
    },
    "cancel-note": () => (noteReturn ? showNotes() : close()),
    close,
    save: snapshot,
    history: historyList,
    revision: (value) => revision(+value),
    restore: (value) => restore(+value),
    brief,
    copy,
    download: () =>
      download(`方案评审-${example().title}.md`, briefText(state()), "text/markdown;charset=utf-8"),
    reset: () =>
      open(
        "reset",
        "重置" + example().title + "？",
        "<p>恢复预设组合，清除本例当前草稿的输入、批注和补充要求。保留已保存的版本和其他示例。</p>",
        btn("close", "取消", "secondary") + btn("clear", "确认重置", "danger"),
      ),
    clear() {
      const s = state();
      data[scene] = { ...initial(scene), history: s.history };
      close();
      persist();
      render();
      say("已恢复示例组合");
    },
    zoom: (value) => zoom(+value),
    fit() {
      camera.fit = true;
      position();
    },
    help,
  };
  document.addEventListener("click", (event) => {
    const el = event.target.closest("button[data-action]");
    if (placing && el?.dataset.action !== "locate") {
      cancelPin();
      return;
    }
    if (!el) return;
    const { action, value } = el.dataset;
    if (["project", "range", "star"].includes(action)) updateSample(action, value, el);
    else if (Object.hasOwn(actions, action)) void actions[action](value, el, event);
  });
  document.addEventListener("change", (event) => {
    const el = event.target;
    if (el.id === "scene") {
      scene = el.value;
      group = 0;
      camera.fit = true;
      persist();
      render();
      main.scrollTop = 0;
      document.getElementById("scene").focus();
    } else if (el.type === "date") {
      state().input[el.dataset.field] = el.value;
      refreshSamples(el);
    }
  });
  document.addEventListener("input", (event) => {
    const el = event.target;
    if (el.id === "extra") {
      state().extra = el.value;
      modal.querySelector("#summary").value = briefText(state());
      persist();
    }
    if (el.dataset.field === "query") {
      state().input.query = el.value;
      refreshSamples(el);
    }
  });
  modal.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && placing) {
      event.preventDefault();
      cancelPin();
      return;
    }
    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === "k" &&
      scene === "sidebar"
    ) {
      const root = modal.open ? modal : main;
      const input =
        root.querySelector('[data-sample="0-1"] input[type="search"]') ??
        root.querySelector('[data-sample] input[type="search"]');
      if (!input || placing) return;
      event.preventDefault();
      input.focus();
      input.select();
      return;
    }
    if (event.target.id !== "stage") return;
    const key = event.key;
    if (["+", "=", "-"].includes(key)) zoom(key === "-" ? -1 : 1);
    else if (key === "0") {
      camera.fit = true;
      position();
    } else if (key.startsWith("Arrow")) {
      event.preventDefault();
      camera.fit = false;
      camera.x += { ArrowLeft: 60, ArrowRight: -60 }[key] ?? 0;
      camera.y += { ArrowUp: 60, ArrowDown: -60 }[key] ?? 0;
      position();
    }
  });
  let drag;
  main.addEventListener("pointerdown", (event) => {
    if (
      !event.target.closest("#stage") ||
      event.target.closest("button,article,.preview,input,select") ||
      event.button !== 0 ||
      placing
    )
      return;
    const stage = document.getElementById("stage");
    stage.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, dx: event.clientX - camera.x, dy: event.clientY - camera.y };
    stage.classList.add("moving");
  });
  main.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    camera.fit = false;
    camera.x = event.clientX - drag.dx;
    camera.y = event.clientY - drag.dy;
    position();
  });
  main.addEventListener("lostpointercapture", () => {
    drag = null;
    document.getElementById("stage")?.classList.remove("moving");
  });
  main.addEventListener(
    "wheel",
    (event) => {
      const stage = event.target.closest("#stage");
      if (!stage || event.ctrlKey || event.metaKey || placing || !event.deltaY) return;
      event.preventDefault();
      zoom(-event.deltaY, event.clientX, event.clientY - stage.getBoundingClientRect().top);
    },
    { passive: false },
  );
  main.addEventListener("focusin", (event) => {
    if (view !== "board" || event.target.id === "stage" || !event.target.matches(":focus-visible"))
      return;
    const el = event.target.getBoundingClientRect();
    if (
      el.top < bar.offsetHeight ||
      el.bottom > innerHeight - 58 ||
      el.left < 0 ||
      el.right > innerWidth
    ) {
      camera.fit = false;
      camera.x += innerWidth / 2 - el.left - el.width / 2;
      camera.y += innerHeight / 2 - el.top - el.height / 2;
      position();
    }
  });
  window.addEventListener("resize", () => {
    if (view === "board") position();
  });
  fitScreen.addEventListener("change", () => {
    if (!fitScreen.matches && view === "board") switchView("pairs", group);
  });
  persist();
  render();
})();
