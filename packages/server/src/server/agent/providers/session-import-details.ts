import { open, realpath } from "node:fs/promises";
import path from "node:path";
import type { ImportableProviderSession } from "../agent-sdk-types.js";
import { codexImportProgress } from "./codex/import-progress.js";

export type SessionDetails = NonNullable<ImportableProviderSession["details"]>;

// Never replay tools, model reasoning or instructions into a read-only preview.
export function addExcerpt(details: SessionDetails, role: "user" | "assistant", content: unknown) {
  let text = typeof content === "string" ? content : "";
  if (Array.isArray(content)) {
    text = content
      .filter(
        (part) => (part?.type === "text" || part?.type === "Text") && typeof part.text === "string",
      )
      .map((part) => part.text)
      .join("\n");
  }
  if (!text.trim()) return;
  const excerpts = (details.excerpts ??= []);
  excerpts.push({ role, text: text.trim().slice(0, 480) });
  if (excerpts.length > 6) excerpts.shift();
}

// A tail is enough to see the newest events. Never advertise a partial count as a total.
const MAX_BYTES = 512 * 1024;

async function readTail(file: string, root: string, codex: boolean, signal?: AbortSignal) {
  const [base, resolved] = await Promise.all([realpath(root), realpath(file)]);
  const relative = path.relative(base, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  const handle = await open(resolved, "r");
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) return null;
    const length = Math.min(MAX_BYTES, stat.size);
    const { buffer, bytesRead } = await handle.read(
      Buffer.alloc(length),
      0,
      length,
      stat.size - length,
    );
    const lines = buffer.toString("utf8", 0, bytesRead).split("\n");
    if (stat.size > length) lines.shift();
    const complete = bytesRead === stat.size;
    const progress =
      codex && !complete ? await codexImportProgress(handle, stat, signal) : undefined;
    const latest = await handle.stat();
    return {
      lines,
      complete,
      progress,
      changing: latest.size !== stat.size || latest.ctimeMs !== stat.ctimeMs,
    };
  } finally {
    await handle.close();
  }
}

export async function readSessionDetails(
  kind: "codex" | "pi",
  file: string,
  root: string,
  signal?: AbortSignal,
): Promise<SessionDetails> {
  const details: SessionDetails = { state: "unknown" };
  const tail = await readTail(file, root, kind === "codex", signal).catch(() => null);
  signal?.throwIfAborted();
  if (!tail) return details;
  if (tail.changing) return { state: "unfinished" };
  parseSessionLines(kind, tail, details);
  if (tail.progress?.turnCount) {
    details.turnCount = tail.progress.turnCount;
    if (details.state === "unknown") details.state = tail.progress.state;
  }
  return details;
}

function parseSessionLines(
  kind: "codex" | "pi",
  tail: { lines: string[]; complete: boolean },
  details: SessionDetails,
) {
  let complete = tail.complete;
  let turns = 0;
  const modern: SessionDetails = { state: "unknown" };
  let modernTurns = 0;
  let started = 0;
  for (const line of tail.lines) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      complete = false;
      continue;
    }
    if (!isObject(entry)) continue;
    // Codex 0.179 reports visible messages as completed items. Older rollouts
    // may contain both representations. Count only one representation per turn.
    if (kind === "codex" && entry.type === "event_msg" && isObject(entry.payload)) {
      const event = entry.payload;
      if (event.type === "task_started" || event.type === "turn_started") started++;
      if (event.type === "item_completed" && isObject(event.item)) {
        modernTurns += completedItem(modern, event.item);
      }
    }
    turns += applyLogEntry(kind, entry, details);
  }
  if (modern.excerpts?.length) details.excerpts = modern.excerpts;
  const count = started || modernTurns || turns;
  if (complete && count) details.turnCount = count;
}

function completedItem(details: SessionDetails, item: Record<string, unknown>) {
  if (item.type === "UserMessage") {
    addExcerpt(details, "user", item.content);
    return 1;
  }
  if (item.type === "AgentMessage") addExcerpt(details, "assistant", item.content);
  return 0;
}

export async function codexSessionDetails(
  thread: Record<string, unknown>,
  home: string,
  signal?: AbortSignal,
): Promise<SessionDetails> {
  const details: SessionDetails =
    typeof thread.path === "string"
      ? await readSessionDetails("codex", thread.path, path.join(home, "sessions"), signal)
      : { state: "unknown" };
  if (
    typeof thread.createdAt === "number" &&
    Number.isFinite(new Date(thread.createdAt * 1000).getTime())
  ) {
    details.createdAt = new Date(thread.createdAt * 1000).toISOString();
  }
  if (typeof thread.model === "string" && thread.model) details.model = thread.model;
  const status = thread.status;
  if (status && typeof status === "object" && "type" in status) {
    if (status.type === "active") details.state = "running";
    if (status.type === "idle" && details.state === "unknown") details.state = "idle";
  }
  return details;
}

function applyLogEntry(
  kind: "codex" | "pi",
  entry: Record<string, unknown>,
  details: SessionDetails,
): number {
  if (kind === "pi") {
    if (entry.type !== "message" || !isObject(entry.message)) return 0;
    const { role, content, stopReason } = entry.message;
    if (role === "user" || role === "assistant") addExcerpt(details, role, content);
    if (role === "user") {
      details.state = "unfinished";
      return 1;
    }
    if (role === "assistant") details.state = stopReason === "toolUse" ? "unfinished" : "unknown";
    return 0;
  }
  const event = entry.payload;
  if (!isObject(event)) return 0;
  if (entry.type === "turn_context" && typeof event.model === "string") details.model = event.model;
  if (entry.type !== "event_msg") return 0;
  switch (event.type) {
    case "task_started":
    case "turn_started":
      details.state = "unfinished";
      break;
    case "task_complete":
    case "turn_complete":
    case "turn_aborted":
      details.state = "idle";
      break;
    case "user_message":
      addExcerpt(details, "user", event.message);
      return 1;
    case "agent_message":
      addExcerpt(details, "assistant", event.message);
      break;
  }
  return 0;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
