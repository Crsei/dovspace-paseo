import { useCallback, useContext, useEffect, useRef, useState, type SetStateAction } from "react";
import { Shell } from "./shell";

export function notify(message: string) {
  window.dispatchEvent(new CustomEvent("ws:toast", { detail: message }));
}

export function download(
  filename: string,
  contents: string | Blob,
  type = "text/plain;charset=utf-8",
) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    typeof contents === "string" ? new Blob([contents], { type }) : contents,
  );
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
export function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    notify("Local storage is full or blocked. Export your changes before leaving.");
    return false;
  }
}

export function clearWorkspace(slug: string) {
  window.dispatchEvent(new Event("ws:flush"));
  localStorage.removeItem(
    slug.startsWith("knowledge-pages") ? "workspace-knowledge-v1" : storageKey(slug),
  );
  if (slug === "linked-notes") sessionStorage.removeItem("ws:linked:active");
  location.reload();
}
export const storageKey = (slug: string) =>
  "ws:editor:v1:" + (slug === "team-goals" ? "release-timeline" : slug);
interface History<T> {
  past: T[];
  state: T;
  future: T[];
  saved: T;
}

export function useHistory<T>(initial: T) {
  const { slug } = useContext(Shell);
  const key = storageKey(slug);
  const pending = useRef<null | { state: T; dirty: boolean }>(null);
  const flush = useCallback(() => {
    if (pending.current && writeLocal(key, pending.current)) pending.current = null;
  }, [key]);
  const [history, update] = useState<History<T>>(() => {
    const data = readLocal<{ state: T; dirty: boolean } | null>(key, null);
    const state = data?.state ?? initial;
    return { past: [], state, future: [], saved: data?.dirty ? initial : state };
  });
  const { state, past, future, saved } = history;
  const dirty = state !== saved;
  const set = useCallback((next: SetStateAction<T>) => {
    update((h) => {
      const changed = typeof next === "function" ? (next as (before: T) => T)(h.state) : next;
      return Object.is(changed, h.state)
        ? h
        : { ...h, past: [...h.past.slice(-59), h.state], state: changed, future: [] };
    });
  }, []);
  const back = useCallback(
    () =>
      update((h) =>
        h.past.length
          ? {
              ...h,
              state: h.past[h.past.length - 1],
              past: h.past.slice(0, -1),
              future: [h.state, ...h.future],
            }
          : h,
      ),
    [],
  );
  const forward = useCallback(
    () =>
      update((h) =>
        h.future.length
          ? {
              ...h,
              state: h.future[0],
              past: [...h.past, h.state],
              future: h.future.slice(1),
            }
          : h,
      ),
    [],
  );
  const reset = useCallback(() => set(initial), [initial, set]);
  const save = useCallback(() => {
    if (writeLocal(key, { state, dirty: false })) {
      pending.current = null;
      update((h) => ({ ...h, saved: h.state }));
      notify("Saved on this device");
    }
  }, [key, state]);
  useEffect(() => {
    if (!dirty && !past.length && !future.length) return;
    pending.current = { state, dirty };
    const timer = setTimeout(flush, 300);
    return () => clearTimeout(timer);
  }, [state, dirty, past.length, future.length, flush]);
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    window.addEventListener("ws:flush", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("ws:flush", flush);
      flush();
    };
  }, [flush]);
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (e.defaultPrevented || !(e.metaKey || e.ctrlKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "s") {
        e.preventDefault();
        save();
        return;
      }
      if ((e.target as Element)?.closest?.("input,textarea,[contenteditable=true]")) return;
      if (k === "z" || k === "y") {
        e.preventDefault();
        if (k === "y" || e.shiftKey) forward();
        else back();
      }
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [save, back, forward]);
  return {
    state,
    set,
    undo: past.length ? back : undefined,
    redo: future.length ? forward : undefined,
    dirty,
    save,
    reset,
  };
}
