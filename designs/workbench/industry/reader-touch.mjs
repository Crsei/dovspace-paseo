import { html } from "./catalog.mjs";
import { tool } from "./shell.mjs";

// In a nested srcdoc, Chromium can deliver touchstart and touchend
// to the right control but omit the synthetic click. Own a single, stationary
// tap there. Keep drag, scroll, text selection and multi-touch native.
export function readerTouch(root, dialog, halt) {
  if (window.self === window.top) return;
  let start;
  function cancel() {
    start = null;
  }
  root.addEventListener(
    "touchstart",
    (e) => {
      start = null;
      if (e.touches.length !== 1) return;
      const target = e.target.closest(
        "button,summary,select,textarea,input,.motion-error,[data-act]",
      );
      if (!target || target.matches(":disabled,input[type=range],input[type=file]")) return;
      start = { touch: e.touches[0], time: e.timeStamp, target };
    },
    { passive: true },
  );
  function moved(touch) {
    return (
      !touch ||
      !start ||
      touch.identifier !== start.touch.identifier ||
      Math.hypot(touch.clientX - start.touch.clientX, touch.clientY - start.touch.clientY) > 9
    );
  }
  root.addEventListener("touchcancel", cancel);
  root.addEventListener(
    "touchmove",
    (e) => {
      if (moved(e.touches[0])) cancel();
    },
    { passive: true },
  );
  root.addEventListener(
    "touchend",
    (e) => {
      const point = e.changedTouches[0];
      const tap = start;
      const ignore = moved(point);
      cancel();
      if (ignore || e.touches.length || !e.cancelable || e.timeStamp - tap.time > 500) return;
      const { target } = tap;
      if (!target.isConnected) return;
      if (target.matches("input:not([type=checkbox]),textarea")) {
        target.focus({ preventScroll: true });
        return;
      }
      e.preventDefault();
      if (target.matches("select")) {
        halt();
        choose(target, dialog);
        return;
      }
      target.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          view: window,
          detail: 1,
          clientX: point.clientX,
          clientY: point.clientY,
        }),
      );
    },
    { passive: false },
  );
}

// A sandboxed cross-origin document cannot invoke select.showPicker().
// Render the existing options in the same dialog as the other reader tools.
function choose(select, dialog) {
  const title =
    select.getAttribute("aria-label") || select.labels?.[0]?.firstChild?.textContent || "选择";
  select.focus({ preventScroll: true });
  dialog.innerHTML = `<header class="wb-bar"><h2 id="wb-heading">${html(title)}</h2>${tool("close", "关闭")}</header>
  <div class="wb-detail">${Array.from(select.options, (option) => `<button aria-pressed="${option.selected}" ${option.disabled ? "disabled" : ""} data-option="${option.index}">${html(option.text)}</button>`).join("")}</div>`;
  dialog.querySelector(".wb-detail").addEventListener("click", (e) => {
    const button = e.target.closest("[data-option]");
    if (!button) return;
    const index = Number(button.dataset.option);
    dialog.close();
    if (select.selectedIndex === index) return;
    select.selectedIndex = index;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  dialog.showModal();
  dialog.querySelector("[aria-pressed=true]")?.focus();
}
