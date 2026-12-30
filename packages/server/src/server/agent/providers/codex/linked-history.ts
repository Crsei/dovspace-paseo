import { stat, realpath } from "node:fs/promises";
import path from "node:path";
import { createRealpathAwarePathMatcher } from "../../../../utils/path.js";
import { readSessionDetails, type SessionDetails } from "../session-import-details.js";
import { hasCodexWriter } from "./writer-lock.js";

async function version(file: string) {
  const info = await stat(file);
  if (!info.isFile()) throw new Error("Codex rollout unavailable");
  return [info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join(":");
}

// A reader has no running app-server. Only reopen one when the provider's
// rollout changed. Capture its revision BEFORE paging, so a concurrent append
// will cause another sync. Never accept a file path supplied by the UI.
export class LinkedCodexHistory {
  private observed?: { file: string; revision: string; state: SessionDetails["state"] };
  private staged?: typeof this.observed;

  constructor(
    private readonly home: string,
    private readonly threadId: string,
    private readonly cwd: string,
  ) {}

  async begin(thread: Record<string, unknown>) {
    if (
      thread.id !== this.threadId ||
      typeof thread.cwd !== "string" ||
      !createRealpathAwarePathMatcher(this.cwd)(thread.cwd)
    ) {
      throw new Error("Codex thread no longer belongs to this working directory.");
    }
    this.staged = undefined;
    if (typeof thread.path !== "string") return;
    const file = await realpath(thread.path);
    const root = path.join(this.home, "sessions");
    const relative = path.relative(await realpath(root), file);
    if (relative.startsWith("..") || path.isAbsolute(relative)) return;
    const revision = await version(file);
    const { state } = await readSessionDetails("codex", file, root);
    this.staged = { file, revision, state };
  }

  commit() {
    this.observed = this.staged;
  }

  async probe() {
    const snapshot = this.observed;
    if (!snapshot) throw new Error("Codex did not report an active session file.");
    const changed = (await version(snapshot.file)) !== snapshot.revision;
    const locked = await hasCodexWriter(this.home, this.threadId);
    if (snapshot.state === "unfinished" && locked) return { changed, state: "running" as const };
    if (locked) return { changed, state: "occupied" as const };
    return { changed, state: snapshot.state };
  }
}
