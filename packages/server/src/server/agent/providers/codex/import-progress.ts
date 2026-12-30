import type { Stats } from "node:fs";
import type { FileHandle } from "node:fs/promises";
import { LRUCache } from "lru-cache";

interface Progress {
  turnCount: number;
  state: "idle" | "unfinished" | "unknown";
}

// Only retain counts and terminal state. An appended, replaced, or rewritten rollout
// gets a new cache key. No line, including an arbitrarily long tool result, is kept.
const progressByFile = new LRUCache<string, Progress>({ max: 512 });
const eventHeader =
  /^\s*\{[^{}]*"type"\s*:\s*"event_msg"\s*,\s*"payload"\s*:\s*\{\s*"type"\s*:\s*"([^"]+)"/;
const HEADER_BYTES = 512;
const MAX_SCAN_BYTES = 64 * 1024 * 1024;

function applyEvent(line: string, progress: Progress) {
  switch (eventHeader.exec(line)?.[1]) {
    case "task_started":
    case "turn_started":
      progress.turnCount++;
      progress.state = "unfinished";
      break;
    case "task_complete":
    case "turn_complete":
    case "turn_aborted":
      progress.state = "idle";
      break;
  }
}

export async function codexImportProgress(
  handle: FileHandle,
  stat: Stats,
  signal?: AbortSignal,
): Promise<Progress | undefined> {
  if (stat.size > MAX_SCAN_BYTES) return undefined;
  const key = [stat.dev, stat.ino, stat.size, stat.ctimeMs, stat.mtimeMs].join(":");
  const cached = progressByFile.get(key);
  if (cached) return cached;
  const progress: Progress = { turnCount: 0, state: "unknown" };
  const buffer = Buffer.alloc(256 * 1024);
  let offset = 0;
  let prefix = "";
  while (offset < stat.size) {
    signal?.throwIfAborted();
    const { bytesRead } = await handle.read(
      buffer,
      0,
      Math.min(stat.size - offset, buffer.length),
      offset,
    );
    if (!bytesRead) return undefined;
    offset += bytesRead;
    const chunk = buffer.subarray(0, bytesRead);
    let start = 0;
    while (start < bytesRead) {
      const end = chunk.indexOf(10, start);
      const stop = end < 0 ? bytesRead : end;
      if (prefix.length < HEADER_BYTES) {
        prefix += chunk.toString(
          "latin1",
          start,
          Math.min(stop, start + HEADER_BYTES - prefix.length),
        );
      }
      if (end < 0) break;
      applyEvent(prefix, progress);
      prefix = "";
      start = end + 1;
    }
  }
  if (prefix) applyEvent(prefix, progress);
  progressByFile.set(key, progress);
  return progress;
}
