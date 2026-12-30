// This script runs inside isolated Playwright contexts. Keep it independent of
// React internals so the public demo and local build receive the same inputs.
export function probe() {
  const selector =
    'button,select,summary,textarea,input:not([type="hidden"]),a[href],[contenteditable="true"],[role="button"],[role="tab"],[role="combobox"],[role="option"],[role="switch"],[role="checkbox"],[role="radio"],[role="slider"],[role^="menuitem"]';
  const popup =
    '[role="menu"],[role="listbox"][data-state="open"],[role="dialog"],[role="alertdialog"],[data-radix-popper-content-wrapper],[popover]:popover-open';
  const doc = document;
  const root = () => doc.querySelector("main");
  const maxLength = 110;
  const trim = (s) => s?.trim().replace(/\s+/g, " ").slice(0, maxLength) || "";
  function label(e) {
    return (
      trim(e.ariaLabel) ||
      trim(e.title) ||
      trim(e.innerText) ||
      trim(e.placeholder) ||
      trim(e.labels?.[0]?.innerText) ||
      trim(e.getAttribute("name")) ||
      trim(e.querySelector("svg")?.getAttribute("class")) ||
      trim(e.getAttribute("data-slot")) ||
      e.localName
    );
  }
  function shown(e) {
    const box = e.getBoundingClientRect();
    return (
      box.width >= 2 &&
      box.height >= 2 &&
      doc.defaultView.getComputedStyle(e).visibility !== "hidden" &&
      !e.closest('[inert],[hidden],[aria-hidden="true"]')
    );
  }
  function enumerate(area) {
    const nodes =
      area === "base"
        ? [...(root()?.querySelectorAll(selector) || [])]
        : [...document.querySelectorAll(selector)];
    const count = new Map();
    const result = [];
    for (const el of nodes) {
      if (area === "base" && el.closest(popup) && !el.closest("[role=menubar]")) continue;
      if (
        area === "menu" &&
        !el.closest(
          '[role="menu"],[role="listbox"][data-state="open"],[data-radix-popper-content-wrapper]',
        )
      )
        continue;
      if (area === "popup" && !el.closest(popup)) continue;
      if (
        !shown(el) ||
        el.closest(
          "[role=menu][data-state=closed],[role=listbox][data-state=closed],[role=dialog][data-state=closed]",
        )
      )
        continue;
      const role = el.getAttribute("role") || (el.localName === "input" ? el.type : el.localName);
      const name = label(el);
      const token = role + "|" + name;
      const n = count.get(token) || 0;
      count.set(token, n + 1);
      result.push({ el, role, name, n });
    }
    return result;
  }
  const refs = new Map();
  function ready() {
    return enumerate("base").length;
  }
  function focus(id) {
    const el = refs.get(id);
    if (!el || !el.isConnected || !shown(el) || el.disabled) return false;
    el.focus();
    return el === doc.activeElement;
  }
  let seq = 0;
  function info(row) {
    const { el, role, name, n } = row;
    const id = ++seq;
    refs.set(id, el);
    const rect = el.getBoundingClientRect();
    return {
      id,
      role,
      name,
      n,
      disabled:
        el.matches(":disabled,[aria-disabled=true],[data-disabled]") ||
        !!el.closest("[aria-disabled=true]"),
      menu: el.getAttribute("aria-haspopup") || "",
      xy: [Math.round(rect.x), Math.round(rect.y)],
      href: el.getAttribute("href") || undefined,
    };
  }
  function list(area) {
    return enumerate(area).map(info);
  }
  function lookup(item, area) {
    const existing = refs.get(item.id);
    if (existing?.isConnected && shown(existing) && label(existing) === item.name) return existing;
    return enumerate(area).find(
      (t) => t.name === item.name && t.role === item.role && item.n === t.n,
    )?.el;
  }
  function position(item, area) {
    const el = lookup(item, area);
    if (!el) return { skip: "unavailable" };
    refs.set(item.id, el);
    if (el.matches(":disabled,[aria-disabled=true],[data-disabled]")) return { skip: "disabled" };
    const test = () => {
      const rect = el.getBoundingClientRect();
      for (const [w, h] of [
        [0.5, 0.5],
        [0.2, 0.5],
        [0.75, 0.4],
        [0.05, 0.5],
        [0.94, 0.5],
      ]) {
        const x = rect.left + rect.width * w,
          y = rect.top + rect.height * h;
        if (x <= 0 || x >= innerWidth || y <= 0 || y >= innerHeight) continue;
        const hit = document.elementFromPoint(x, y);
        if (hit === el || el.contains(hit) || hit?.control === el) return { x, y };
      }
    };
    let point = test();
    if (!point) {
      el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
      point = test();
    }
    if (!point) return { skip: "obscured" };
    return {
      ...point,
      tag: el.localName,
      options:
        el.localName === "select"
          ? [...el.options].map((o) => ({
              text: trim(o.textContent),
              index: o.index,
              disabled: o.disabled,
            }))
          : null,
    };
  }
  function state(id) {
    const el = refs.get(id);
    const panel = [
      ...document.querySelectorAll(
        '[role="menu"],[role="listbox"][data-state="open"],[role="dialog"],[role="alertdialog"],[popover]:popover-open,[data-radix-popper-content-wrapper]',
      ),
    ].find(
      (p) =>
        shown(p) &&
        !p.querySelector("[role=menu][data-state=closed],[role=listbox][data-state=closed]") &&
        p.dataset.state !== "closed",
    );
    const r = root();
    return {
      panel: panel ? trim(panel.ariaLabel || panel.innerText) : "",
      surface: r?.textContent.length,
      mark: el?.isConnected
        ? [
            el.ariaPressed,
            el.ariaChecked,
            el.ariaExpanded,
            el.ariaSelected,
            el.dataset.state,
            el.checked,
            el.value?.length,
          ]
            .filter((v) => v !== undefined && v !== null)
            .join("/")
        : null,
      location: location.pathname,
      focus: document.activeElement === el,
      menus: !!document.querySelector(
        "[role=menu]:not([data-state=closed]),[role=listbox][data-state=open]",
      ),
      dialog: !!document.querySelector(
        "[role=dialog]:not([data-state=closed]),[role=alertdialog]:not([data-state=closed])",
      ),
    };
  }
  const signal = { clicks: 0, inputs: 0 };
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.isTrusted) signal.key = event.composedPath();
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (event.isTrusted) signal.down = event.composedPath();
    },
    true,
  );
  document.addEventListener(
    "click",
    (event) => {
      if (event.isTrusted) {
        signal.clicks++;
        signal.target = event.composedPath();
      }
    },
    true,
  );
  document.addEventListener(
    "input",
    (event) => {
      if (event.isTrusted) signal.inputs++;
    },
    true,
  );
  function arm(id) {
    signal.target = [];
    signal.down = [];
    signal.key = [];
    signal.inputs = 0;
    return state(id);
  }
  function read(id) {
    return {
      ...state(id),
      trusted: signal.target?.includes(refs.get(id)),
      key: signal.key?.includes(refs.get(id)),
      down: signal.down?.includes(refs.get(id)),
      inputs: signal.inputs,
    };
  }
  window.workspaceProbe = { list, position, state, arm, read, refs, ready, focus };
}
