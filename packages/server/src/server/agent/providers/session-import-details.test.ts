import { expect, test, afterEach } from "vitest";
import { mkdtemp, mkdir, writeFile, rm, symlink, appendFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { codexSessionDetails, readSessionDetails } from "./session-import-details.js";

const homes: string[] = [];
afterEach(async () => {
  for (const home of homes.splice(0)) await rm(home, { recursive: true, force: true });
});
async function log(records: unknown[]) {
  const home = await mkdtemp(path.join(tmpdir(), "session-detail-"));
  homes.push(home);
  const root = path.join(home, "sessions");
  await mkdir(root);
  const file = path.join(root, "rollout.jsonl");
  await writeFile(file, records.map((r) => JSON.stringify(r)).join("\n"));
  return { file, root, home };
}
function event(type: string, extra: Record<string, unknown> = {}) {
  return { type: "event_msg", payload: { type, ...extra } };
}
test("Codex counts native turns once, previews only messages, and protects external activity", async () => {
  const { file, home } = await log([
    event("task_started"),
    { type: "turn_context", payload: { model: "test" } },
    event("user_message", { message: "Question" }),
    event("item_completed", {
      item: { type: "UserMessage", content: [{ type: "text", text: "Question" }] },
    }),
    event("item_completed", {
      item: { type: "Reasoning", content: [{ type: "text", text: "Hidden" }] },
    }),
    event("item_completed", {
      item: { type: "AgentMessage", content: [{ type: "Text", text: "Answer" }] },
    }),
    event("task_complete"),
    event("task_started"),
  ]);
  const info = await codexSessionDetails({ path: file, status: { type: "notLoaded" } }, home);
  expect(info).toMatchObject({
    turnCount: 2,
    model: "test",
    state: "unfinished",
    excerpts: [
      { role: "user", text: "Question" },
      { role: "assistant", text: "Answer" },
    ],
  });
  await expect(
    codexSessionDetails({ path: file, status: { type: "active" } }, home),
  ).resolves.toMatchObject({ state: "running" });
});
test("Codex counts headers across chunks and invalidates progress when a new turn starts", async () => {
  const { file, home } = await log([
    event("task_started"),
    event("task_complete"),
    { padding: "x".repeat(600000) },
    event("task_started"),
    { type: "response_item", payload: { output: "y".repeat(700000) } },
  ]);
  const thread = { path: file, status: { type: "notLoaded" } };
  await expect(codexSessionDetails(thread, home)).resolves.toMatchObject({
    state: "unfinished",
    turnCount: 2,
  });
  await expect(codexSessionDetails(thread, home)).resolves.toMatchObject({
    state: "unfinished",
    turnCount: 2,
  });
  await appendFile(file, "\n" + JSON.stringify(event("task_complete")) + "\n");
  await expect(codexSessionDetails(thread, home)).resolves.toMatchObject({
    state: "idle",
    turnCount: 2,
  });
  await appendFile(file, JSON.stringify(event("task_started")) + "\n");
  await expect(codexSessionDetails(thread, home)).resolves.toMatchObject({
    state: "unfinished",
    turnCount: 3,
  });
});
test("Codex recognizes completion and does not read outside the configured sessions directory", async () => {
  const { file, home, root } = await log([
    { padding: "x".repeat(600000) },
    event("task_started"),
    event("turn_aborted"),
  ]);
  const details = await codexSessionDetails({ path: file }, home);
  expect(details.state).toBe("idle");
  expect(details.turnCount).toBe(1);
  const other = path.join(home, "other.jsonl");
  await writeFile(other, JSON.stringify(event("user_message", { message: "Other project" })));
  const link = path.join(root, "link.jsonl");
  await symlink(other, link);
  expect(await codexSessionDetails({ path: link }, home)).toEqual({ state: "unknown" });
  expect(await codexSessionDetails({ path: "missing" }, home)).toEqual({ state: "unknown" });
});
test("Pi and OMP excerpts exclude tool results and do not mark tool calls idle", async () => {
  const { file, root } = await log([
    { type: "message", message: { role: "user", content: "Question" } },
    {
      type: "message",
      message: {
        role: "assistant",
        content: [
          { type: "thinking", text: "Hidden" },
          { type: "text", text: "Checking" },
        ],
        stopReason: "toolUse",
      },
    },
    { type: "message", message: { role: "toolResult", content: "Hidden" } },
  ]);
  expect(await readSessionDetails("pi", file, root)).toEqual({
    state: "unfinished",
    turnCount: 1,
    excerpts: [
      { role: "user", text: "Question" },
      { role: "assistant", text: "Checking" },
    ],
  });
});
