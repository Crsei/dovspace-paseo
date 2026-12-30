import { exportFile } from "./host.mjs";

export const el = (id) => document.getElementById(id);
// Sandboxed readers block the browser's form submission algorithm before
// dispatching "submit". Keep native validation and handle activation locally.
export function localForm(form, run) {
  const button = form.querySelector('[type="submit"]');
  button.addEventListener("click", (event) => {
    event.preventDefault();
    if (form.reportValidity()) run(form);
  });
  form.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing || event.target.type !== "number") return;
    event.preventDefault();
    if (!event.repeat) button.click();
  });
}
export const icon = (name) =>
  `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><use href="#${name}"/></svg>`;
export function icons() {
  for (const node of document.querySelectorAll("[data-icon]"))
    node.outerHTML = icon(node.dataset.icon);
}
export function text(id, str) {
  const node = el(id);
  if (node.textContent !== String(str)) node.textContent = String(str);
}
export const escapeHTML = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export async function asset(key) {
  const tag = el("asset-" + key);
  const raw = atob(tag.textContent.trim());
  tag.remove();
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
export function save(name, payload, type = "text/csv;charset=utf-8") {
  const blob = new Blob([payload], { type });
  if (exportFile(name, blob)) return;
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
export function notice(message) {
  const node = el("notice");
  node.textContent = message;
  node.hidden = !message;
}
let hide;
export function toast(message) {
  const node = el("toast");
  clearTimeout(hide);
  node.hidden = false;
  node.textContent = message;
  hide = setTimeout(() => {
    node.hidden = true;
  }, 4000);
}
