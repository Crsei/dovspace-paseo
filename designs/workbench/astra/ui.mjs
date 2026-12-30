export const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const paths = {
  star: "M12 1L15 9L23 12L15 15L12 23L9 15L1 12L9 9Z",
  web: "M3 4h18v13H3zM8 21h8m-4-4v4M3 8h18M6 6h.1",
  game: "M7 6h10q3 0 4 5l1 6q0 5-5 1l-2-2H9l-2 2q-5 4-5-1l1-6q1-5 4-5zM6 11h4m-2-2v4m7-2h.1m2-2h.1",
  csv: "M14 2H5v20h14V7zM14 2v6h5M9 12h6m-6 4h6",
  history: "M3 10a9 9 0 1 1 2 8M3 4v6h6m3-3v6l3 2",
  compare: "M9 4H3v16h6M15 4h6v16h-6M12 2v20",
  check: "M5 12l4 4L19 6",
  play: "M6 4l13 8-13 8z",
  test: "M10 5h11M10 12h11M10 19h11M2 5l2 2 3-4M2 12l2 2 3-4M2 19l2 2 3-4",
  reset: "M3 11a9 9 0 1 1 2 7M3 5v6h6",
  back: "M20 12H4m7-7-7 7 7 7",
  next: "M4 12h16m-7-7 7 7-7 7",
  add: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  export: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  edit: "M5 15L17 3l4 4-12 12-6 2zM14 6l4 4",
};
export function icon(id) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75"><path d="${paths[id]}"/></svg>`;
}
export function button(act, text, cls = "", attrs = "") {
  return `<button type="button" data-act="${act}" class="${cls}" ${attrs}>${text}</button>`;
}
export const toggle = (act, text, on) => button(act, text, "", `aria-pressed="${on}"`);
export const testCase = (area, steps, expected, actual) => ({
  area,
  steps,
  expected,
  actual,
  pass: expected === actual,
});
