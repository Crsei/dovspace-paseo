import type { ParsedShortcutBinding } from "../keyboard-shortcuts";
import type { KeyboardSourceInput } from "./sources/contract";

// Only host navigation crosses an embedded document boundary. In particular,
// Esc, text editing, editor undo and PM's own shortcuts belong to that document.
export function isEmbeddedShortcut({ action }: ParsedShortcutBinding) {
  return (
    action === "command-center.toggle" ||
    action === "workspace.tab.close.current" ||
    action === "workspace.tab.navigate.index" ||
    action === "workspace.tab.navigate.relative" ||
    action === "workbench.page.reopen" ||
    action === "workbench.page.close"
  );
}

type Handler = (input: KeyboardSourceInput) => boolean;
let keyDown: Handler | undefined;

export function registerEmbeddedShortcuts(handle: Handler) {
  keyDown = handle;
  return () => {
    if (keyDown === handle) keyDown = undefined;
  };
}

export function handleEmbeddedShortcut(input: KeyboardSourceInput) {
  return keyDown?.(input) ?? false;
}
