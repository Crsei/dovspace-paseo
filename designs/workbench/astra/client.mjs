import { button, icon, esc, toggle } from "./ui.mjs";
import { sample, bill, receiptPanel } from "./bill.mjs";
import { createGame, game, rotate, fire, animateShot } from "./game.mjs";
import { flows, loadRounds, historyView, comparison } from "./rounds.mjs";
import { baseline, checksPanel, journal, merge, reviewForm } from "./journal.mjs";

export function start({ shots, history, key }) {
  const root = document.querySelector("#app");
  const rounds = loadRounds(history);
  const positions = rounds.map((group) =>
    group.map((r) => ({
      rows: sample(),
      game: r.flow === 1 ? createGame(r.num, r.num < 3) : null,
      mutation: 0,
      tab: "live",
      draft: null,
    })),
  );
  const selected = [2, 2, 5];
  const state = {
    rounds,
    key,
    entries: baseline(rounds),
    local: [],
    area: "",
    filter: "全部",
    flow: 0,
    log: false,
    editor: false,
    transfer: null,
    width: 1440,
    zoom: null,
  };
  const group = () => rounds[state.flow];
  const current = () => group()[selected[state.flow]];
  const position = () => state.replay ?? positions[state.flow][current().index];

  // Use a separate copy of the fixed input so reproducing a review never edits the user's trial.
  function replay(flow, index) {
    openStep(flow, index);
    const turn = current();
    const g = flow === 1 ? createGame(turn.num) : null;
    if (g) {
      fire(g);
      fire(g);
    }
    state.replay = { rows: sample(), game: g, mutation: 0, tab: "live", draft: null };
  }

  function header() {
    return `<header><div class="brand">${icon("star")}Astra <span>交付回放</span></div>
   <nav aria-label="工作流示例">${flows.map((f, i) => toggle("flow:" + i, icon(f.icon) + f.name, !state.log && state.flow === i)).join("")}</nav>
   ${button("history", state.log ? icon("back") + "返回试用" : icon("history") + `审查记录<sup>${state.entries.length + state.local.length}</sup>`, "journal-button")}</header>`;
  }
  function timeline(r) {
    return `<aside><div class="timeline-label">${r.run ? "派工过程" : "对话轮次"}<small>${r.run ? "历史记录" : "教学示例"}</small></div>
   <div class="timeline">${group()
     .map((t) =>
       button(
         "step:" + t.index,
         `<span class="dot">${t.num}</span><span><b>${t.title}</b>
      <small>${t.verdict ? `<em class="${t.verdict === "退回" ? "red" : "green"}">${t.verdict}</em> · ${t.passed}/${t.checks.length} 通过` : t.actor}</small></span>`,
         "",
         `aria-pressed="${r === t}"`,
       ),
     )
     .join("")}</div>
   <div class="rail-note">${r.run ? "六次派工来自同一张工作卡。首版与返工版使用同一份检查。" : "对话和审查为示例。版本可操作，测试由本地逻辑计算。"}<br>${flows[state.flow].source}</div>
   </aside>`;
  }
  function work() {
    const r = current(),
      p = position();
    const item = flows[state.flow];
    function preview() {
      if (p.tab === "compare") return comparison(r, shots, state.width, state.zoom);
      if (p.tab === "tests") return checksPanel(r, state.local);
      if (r.run) return historyView(r, history, p.mutation);
      return state.flow === 1 ? game(p.game) : bill(p.rows, r.num);
    }
    const content = preview();
    return `<div class="workspace">${timeline(r)}
    <section class="work">
    <div class="subject"><span class="eyebrow">${r.label}</span><h1>${r.title}</h1></div>
    <dl><dt>${r.run ? "目标" : "用户"}</dt><dd>${esc(r.request)}</dd><dt>${r.actor}</dt><dd>${esc(r.change)}</dd></dl>
    ${
      state.replay
        ? `<div class="scenario tools">
      <b>${["复现 82 元小票", "复现同一关连续命中两次", "对照独立核查"][r.flow]}</b>
      <div>${r.verdict === "退回" ? button("fixed", "看修复结果", "secondary") : ""}${button("leave", "返回我的试用", "link")}</div>
    </div>`
        : ""
    }
    <div class="tools">
      <div class="switch" aria-label="本轮内容">
      ${toggle("tab:live", icon("play") + (r.run ? "执行回放" : "试用本版"), p.tab === "live")}
      ${state.flow === 0 ? toggle("tab:compare", icon("compare") + "前后截图", p.tab === "compare") : ""}
      ${r.checks.length ? toggle("tab:tests", icon("test") + `测试 ${r.passed}/${r.checks.length}`, p.tab === "tests") : ""}</div>
      ${button("review", icon("edit") + "记审查", "secondary", `aria-expanded="${state.editor}"`)}
    </div>
    ${state.editor ? reviewForm(r, p.draft) : ""}
    <div class="preview">${content}</div>
    <div class="footer-line">
      ${p.tab !== "tests" && r.verdict ? `<div><b class="${r.verdict === "退回" ? "red" : "green"}">${r.run ? "独立核查" : "示例审查"} · ${r.verdict}</b>　${r.review}</div>` : ""}
      ${r.index < item.rounds.length - 1 ? button("step:" + (r.index + 1), (r.run ? "下一步" : "下一轮") + icon("next"), "link") : ""}
    </div>
    <small class="mobile-note">${r.run ? "R12.1 历史回放" : "对话与审查为示例，试用及复测在本地运行。"}</small>
    </section></div>`;
  }
  function say(message) {
    document.querySelector("#notice").textContent = message;
  }
  function render(focus, top = false) {
    root.innerHTML =
      header() + `<div id="notice" role="status"></div>` + (state.log ? journal(state) : work());
    const rail = root.querySelector(".timeline");
    if (rail && rail.scrollWidth > rail.clientWidth) {
      const active = rail.querySelector("[aria-pressed=true]");
      rail.scrollLeft = active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2;
    }
    if (top) window.scrollTo(0, 0);
    const target = focus?.startsWith("#")
      ? root.querySelector(focus)
      : [...root.querySelectorAll("[data-act]")].find((el) => el.dataset.act === focus);
    target?.focus({ preventScroll: true });
  }
  function append(entry) {
    state.local.push({
      ...entry,
      at: Date.now(),
      id: crypto.getRandomValues(new Uint32Array(4)).join("-"),
    });
  }
  function openStep(flow, index) {
    state.log = false;
    state.editor = false;
    state.zoom = null;
    state.replay = null;
    state.flow = flow;
    selected[flow] = index;
  }
  root.addEventListener("input", (e) => {
    const { target } = e;
    const p = position();
    if (target.dataset.row !== undefined) {
      p.rows[Number(target.dataset.row)][target.dataset.key] = target.value;
      root.querySelector(".split").innerHTML = receiptPanel(p.rows, current().num);
    } else if (state.editor && !state.log) {
      p.draft = {
        area: root.querySelector("#area").value,
        reason: root.querySelector("#reason").value,
        verdict: root.querySelector("#verdict").value,
      };
    } else if (target.id === "portable") state.transfer.value = target.value;
  });

  function showRound(flow, index, tab) {
    openStep(flow, index);
    if (tab) position().tab = tab;
    render("step:" + index, true);
  }
  function saveReview() {
    const reason = root.querySelector("#reason").value.trim();
    if (!reason) {
      say("请填写审查依据。");
      root.querySelector("#reason").focus();
      return;
    }
    const { flow, index } = current();
    append({
      flow,
      index,
      reason,
      area: root.querySelector("#area").value,
      verdict: root.querySelector("#verdict").value,
      kind: "本地审查",
    });
    state.editor = false;
    position().draft = null;
    render("review");
    say("已加入本地审查记录。停止前可在记录页复制留存。");
  }
  function retest() {
    const { flow, index, num } = current();
    const checks = flows[flow].run(num);
    const verdict = checks.every((c) => c.pass) ? "测试通过" : "测试失败";
    append({ flow, index, checks, verdict, area: "固定用例", kind: "本地复测", reason: "" });
    render("run");
    say(verdict + "，已追加到审查记录。");
  }
  function restore() {
    const before = state.local.length;
    try {
      state.local = merge(root.querySelector("#portable").value, key, rounds, state.local);
    } catch {
      say("无法合并。请粘贴同一文件导出的完整记录，现有记录已保留。");
      return;
    }
    state.transfer = null;
    state.filter = "本地";
    state.area = "";
    render("transfer");
    say("新增 " + (state.local.length - before) + " 条本地记录，重复项已略过。");
  }
  function showMode(practice) {
    const p = position();
    if (practice !== p.game.isolated) p.game = createGame(current().num, practice);
    render(practice ? "practice" : "full");
  }
  function editor(open) {
    state.editor = open;
    render(open ? "#reason" : "review");
    if (open) root.querySelector("#reason").scrollIntoView({ block: "nearest" });
  }
  const actions = {
    flow: (i) => {
      openStep(i, selected[i]);
      render("flow:" + i, true);
    },
    step: (i) => showRound(state.flow, i),
    inspect: (i) => showRound(2, i, "tests"),
    tab: (_, __, value) => {
      position().tab = value;
      state.zoom = null;
      render("tab:" + value);
    },
    width: (i) => {
      state.width = i;
      state.zoom = null;
      render("width:" + i);
    },
    zoom: (i) => {
      state.zoom = state.zoom === null ? i : null;
      render("zoom:" + i);
    },
    mutation: (i) => {
      position().mutation = i;
      render("mutation:" + i);
    },
    "b-reset": () => {
      position().rows = sample();
      render("b-reset");
    },
    "b-add": () => {
      const p = position();
      p.rows.push({ name: "", price: "", who: [0, 1, 2] });
      render();
      root
        .querySelectorAll('[data-key="name"]')
        .item(p.rows.length - 1)
        .focus();
    },
    remove: (i) => {
      const rows = position().rows;
      rows.splice(i, 1);
      render(i === rows.length || rows.length === 1 ? "b-add" : "remove:" + i);
    },
    person: (i, j) => {
      const row = position().rows[i];
      row.who = row.who.includes(j) ? row.who.filter((n) => n !== j) : [...row.who, j].sort();
      render("person:" + i + ":" + j);
    },
    fire: () => {
      const g = position().game;
      fire(g);
      render("fire");
      animateShot(g, root);
    },
    rotate: (i) => {
      rotate(position().game, i);
      render("rotate:" + i);
    },
    restart: () => {
      const p = position();
      p.game = createGame(current().num, p.game.isolated);
      render("restart");
    },
    full: () => showMode(false),
    practice: () => showMode(true),
    level: () => {
      const p = position();
      p.game = createGame(3, false, 1, p.game.score);
      render("rotate:0");
    },
    run: retest,
    review: () => editor(!state.editor),
    cancel: () => editor(false),
    save: saveReview,
    history: () => {
      state.log = !state.log;
      state.editor = false;
      state.area = "";
      state.filter = "全部";
      state.transfer = null;
      render("history", true);
    },
    goto: (i, j) => showRound(i, j, "live"),
    replay: (i, j) => {
      replay(i, j);
      render("fixed", true);
    },
    fixed: () => {
      replay(state.flow, state.flow === 2 ? 4 : 2);
      render("leave", true);
    },
    leave: () => showRound(state.flow, current().index, "live"),
    filter: (_, __, value) => {
      state.filter = value;
      state.area = "";
      render("filter:" + value);
    },
    group: (_, __, value) => {
      state.area = state.area === value ? "" : value;
      state.filter = state.area ? "退回" : "全部";
      render("group:" + value);
    },
    transfer: () => {
      state.transfer = state.transfer ? null : {};
      render("transfer");
    },
    select: () => root.querySelector("#portable").select(),
    restore,
  };
  root.addEventListener("click", (e) => {
    const action = e.target.closest("button")?.dataset.act;
    if (!action) return;
    const [op, value, other] = action.split(":");
    actions[op](Number(value), Number(other), value);
  });
  if (window !== window.top) enableReaderTaps(root);
  render(null, true);
  root.dataset.ready = "yes";
}

// Chrome 138 delivers touch events without a click inside PM's zoomed srcdoc.
// Handle only a single short tap. Leave scrolling, pinch, long press and text
// selection to the browser, and suppress the second activation where it does click.
function enableReaderTaps(root) {
  let tap;
  const cancel = () => {
    tap = null;
  };
  root.addEventListener(
    "touchstart",
    (event) => {
      const target = event.target.closest("button, summary");
      if (!target || event.touches.length !== 1) return cancel();
      tap = { target, start: event.timeStamp, point: event.touches[0] };
    },
    { passive: true },
  );
  root.addEventListener("touchmove", cancel, { passive: true });
  root.addEventListener("touchcancel", cancel);
  root.addEventListener(
    "touchend",
    (event) => {
      const candidate = tap;
      cancel();
      if (
        !candidate ||
        event.touches.length ||
        event.changedTouches.length !== 1 ||
        event.timeStamp - candidate.start > 500 ||
        !event.cancelable
      )
        return;
      const { target, point } = candidate;
      const end = event.changedTouches[0];
      if (
        point.identifier !== end.identifier ||
        !target.contains(event.target) ||
        Math.hypot(end.clientX - point.clientX, end.clientY - point.clientY) > 8
      )
        return;
      event.preventDefault();
      target.click();
    },
    { passive: false },
  );
}
