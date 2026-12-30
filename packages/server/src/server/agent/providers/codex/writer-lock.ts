import { constants } from "node:fs";
import { open } from "node:fs/promises";
import path from "node:path";
import { spawnProcess } from "../../../../utils/spawn.js";

// An idle Codex window can retain its exclusive writer lock. The empty file
// outlives the lock, so existence and mtime cannot tell us who can resume.
// Probe an existing descriptor only. Never create, truncate or remove a lock.
export async function hasCodexWriter(home: string, id: string): Promise<boolean> {
  if (process.platform !== "linux" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    return false;
  }
  const file = path.join(home, "thread-writer-locks", id + ".lock");
  const handle = await open(
    file,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  ).catch(() => null);
  if (!handle) return false;
  try {
    if (!(await handle.stat()).isFile()) return false;
    // Only exit 73 means contention. When flock is unavailable or the state
    // changes after discovery, Codex still arbitrates the actual resume.
    return await new Promise<boolean>((resolve) => {
      const child = spawnProcess("/usr/bin/flock", ["-snE", "73", "3"], {
        stdio: ["ignore", "ignore", "ignore", handle.fd],
        timeout: 1500,
      });
      child.once("error", () => resolve(false));
      child.once("close", (code) => resolve(code === 73));
    });
  } finally {
    await handle.close();
  }
}
