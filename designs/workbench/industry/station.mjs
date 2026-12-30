// The same four teaching configurations are used in all three station reviews.
export const scenarios = {
  A: { jaw: "G1", mass: 185, pulse: "P0", path: "T0" },
  B: { jaw: "G2", mass: 205, pulse: "P0", path: "T0" },
  C: { jaw: "G2", mass: 205, pulse: "P1", path: "T0" },
  D: { jaw: "G2", mass: 205, pulse: "P1", path: "T1" },
};

export function settings(config) {
  const { jaw, mass, pulse, path } = scenarios[config];
  return `${jaw} · ${mass} g · ${pulse} · ${path}`;
}

export function options(key, current, labels) {
  return Object.entries(labels)
    .map(
      ([value, text]) =>
        `<button data-act="${key}" data-val="${value}" aria-pressed="${String(current) === value}">${text}</button>`,
    )
    .join("");
}

export function station(config, labels) {
  return `<div class="stn-config"><div class="wb-segment" role="group" aria-label="工位配置">${options("config", config, labels)}</div><span class="sub num">工况 ${config}　${settings(config)}</span></div>`;
}

export const clamp = (v, min, max) => Math.min(max, Math.max(min, Math.round(Number(v) || 0)));

// The reader patches this node in place while the cursor moves. Delegate to
// it once so changing the scenario or redrawing a plot cannot stack handlers.
const connected = new WeakSet();
export function timeCursor(root, selector, width, send, at) {
  if (connected.has(root)) return;
  connected.add(root);
  root.addEventListener("click", (event) => {
    const plot = event.target.closest(selector);
    if (!plot) return;
    const rect = plot.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * width) / rect.width;
    send("time", String(at(x)));
  });
}

// Each case is built as both an independent file and one chapter in a collection.
export function base(css, scope) {
  return `
  & { --st-steel:color-mix(in srgb,var(--muted) 38%,var(--soft)); --st-hint:color-mix(in srgb,var(--accent) 16%,var(--paper)); font-variant-numeric:tabular-nums }
  & .stn-config {display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin-bottom:10px}
  & .stn-btns {display:flex;flex-wrap:wrap;gap:7px;min-width:0}
  & .stn-btns button {padding-inline:10px;font-weight:550;font-size:13px}
  & .stn-config .sub {margin-inline-start:auto}
  & .stn-card {border:1px solid var(--line);border-radius:12px;overflow:hidden;min-width:0}
  & .stn-card svg {width:100%;height:auto;display:block;stroke-linejoin:round;stroke-linecap:round;fill:var(--ink);font:12px var(--mono)}
  & svg [data-act] {cursor:pointer}
  & .stn-note {border-left:3px solid var(--warn);background:var(--soft);color:var(--ink);padding:9px 12px;line-height:1.6;font-size:13px}
  & .stn-val {font-weight:700;font-size:17px}
  & .stn-range {min-width:0;display:flex;align-items:center;gap:9px;flex-wrap:wrap}
  & .stn-range input[type=range] {min-width:42px;width:100%;flex:1;height:28px;margin:0;padding:0;accent-color:var(--accent)}
  @container work (max-width:380px) {
    & .stn-config .sub {margin-inline-start:0}
    & .stn-btns button {padding-inline:6px;font-size:12px}
    & .stn-config .wb-segment {display:grid;width:100%;grid-template-columns:repeat(4,minmax(0,1fr))}
    & .stn-config .wb-segment button {padding-inline:1px;white-space:nowrap}
  }
  ${css}`.replaceAll("&", scope);
}
