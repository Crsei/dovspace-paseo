// All user-visible controls work inside PM's opaque-origin frame without storage or network.
export function shell(meta, app, core, inputs, root) {
  const paths = {
    calendar:
      "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2 M7 3v5M17 3v5M3 11h18m-13 5h4",
    panels: "M3 4h18v16H3z M3 10h18M11 10v10",
    scope: "M3 5h7v7H3zM14 12h7v7h-7zM10 7h7v5M14 17H7v-5",
    pin: "m14 3 7 7-4 1-4 5-1 4-8-8 4-1 5-4zM3 21l5-5",
    reset: "M3 12a9 9 0 1 1 2.6 6.4M3 5v7h7",
    up: "m6 15 6-6 6 6",
    down: "m6 9 6 6 6-6",
    remove: "M6 6l12 12M6 18 18 6",
    hold: "M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1",
    check: "m4 12 5 5L20 6",
    history: "M12 6v6l4 2M3 12a9 9 0 1 0 2-6L3 8M3 3v5h5",
    arrow: "M4 12h16m-6-6 6 6-6 6",
    plus: "M4 12h16M12 4v16",
  };
  const icon = (name, size = 16) =>
    `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === "hold" ? 3 : 1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
  function button(id, text, { kind = "", active, disabled = false, label } = {}) {
    return `<button type="button" data-do="${id}" class="${kind}"${active === undefined ? "" : ' aria-pressed="' + active + '"'}${disabled ? " disabled" : ""}${label ? ' title="' + label + '" aria-label="' + label + '"' : ""}>${text}</button>`;
  }
  const picker = (id, value, items, label) =>
    `<div role="group" aria-label="${label}" class="switch">${items.map(([k, t]) => button(id + "-" + k, t, { active: k === value })).join("")}</div>`;
  const view = app(core, inputs, { icon, button, picker });
  let state = view.init(),
    drag = null;
  function paint() {
    return `<header><i>${icon(meta.icon, 19)}</i><h1>${meta.title}</h1><span class="tag"><span>${meta.id} · </span>${meta.icon === "calendar" ? "提交样例" : "隔离体验"}</span>${button("reset", icon("reset") + "<span>重置</span>", { kind: "quiet", label: "重置本次体验" })}</header>
    ${view.render(state)}
    <footer><span>${meta.origin}</span><span>${meta.boundary}</span></footer>`;
  }
  if (!root) return paint();
  function update(id, value) {
    const focus = root.ownerDocument.activeElement;
    const key = focus?.dataset?.do;
    const offset = window.scrollY;
    state = id === "reset" ? view.init() : view.act(state, id, value);
    root.innerHTML = paint();
    if (key) root.querySelector('[data-do="' + key + '"]')?.focus({ preventScroll: true });
    window.scrollTo(0, offset);
  }
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-do]");
    if (b && !b.disabled) update(b.dataset.do);
  });
  root.addEventListener("change", (e) => {
    const b = e.target;
    if (b.dataset.do) update(b.dataset.do, b.type === "checkbox" ? b.checked : b.value);
  });
  root.addEventListener("dragstart", (e) => {
    drag = e.target.closest("[data-tile]")?.dataset.tile;
    if (drag) e.dataTransfer.setData("text/plain", drag);
  });
  root.addEventListener("dragover", (e) => {
    if (!drag) return;
    e.preventDefault();
    const t = e.target.closest("[data-tile]");
    root.querySelectorAll(".over").forEach((v) => v.classList.remove("over"));
    t?.classList.add("over");
  });
  root.addEventListener("drop", (e) => {
    e.preventDefault();
    const t = e.target.closest("[data-tile]");
    if (drag && t) update("move", [drag, t.dataset.tile]);
    drag = null;
  });
  root.addEventListener("dragend", () => {
    drag = null;
    root.querySelectorAll(".over").forEach((v) => v.classList.remove("over"));
  });
  root.inert = false;
  root.dataset.ready = "yes";
}
