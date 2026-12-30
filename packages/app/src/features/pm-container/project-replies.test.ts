import { describe, expect, it } from "vitest";
import type { AssistantMessageItem, StreamItem, UserMessageItem } from "@/types/stream";
import { ProjectReplies } from "./project-replies";
import { presentProductReply } from "./product-reply";

const timestamp = new Date(0);
const prompt = (turnId: string): UserMessageItem => ({
  kind: "user_message",
  id: turnId,
  turnId,
  text: "Help plan",
  attachments: [
    {
      type: "text",
      mimeType: "text/plain",
      text: `Draft context\n\`\`\`pm-project-draft\n{"turn":"draft-${turnId}","set":{"title":"…"}}\n\`\`\``,
    },
  ],
  timestamp,
});
const reply = (turnId: string, text: string): AssistantMessageItem => ({
  kind: "assistant_message",
  id: text,
  turnId,
  text,
  timestamp,
});

function collect() {
  const replies = new ProjectReplies();
  const delivered: [string, string][] = [];
  return {
    replies,
    publish(rows: StreamItem[]) {
      replies.publish(rows, (text, turn) => delivered.push([text, turn]));
      return delivered;
    },
  };
}

describe("product partner presentation", () => {
  it("extracts the actual clarification without exposing the wire object or draft body", () => {
    const question = "Can a guest resume after refreshing?";
    const wire = JSON.stringify({
      title: "Write first",
      reason: "Reduce friction",
      plans: [],
      questions: [],
      conflicts: [{ changeId: "private-id", question }],
      after: "internal draft",
      tasks: [{ taskId: "TASK-1" }],
    });
    const view = presentProductReply("```json\n" + wire + "\n```");
    expect(view).toMatchObject({ kind: "proposal", questions: [question] });
    expect(JSON.stringify(view)).not.toMatch(/private-id|internal draft|TASK-1/);
  });

  it("shows the alternatives and checks rather than presenting partial JSON as chat text", () => {
    const plan = {
      name: "Direct entry",
      summary: "Start with an editor",
      acceptance: "Reload the note",
      risks: "No welcome screen",
    };
    const raw = JSON.stringify({
      title: "First visit",
      reason: "No sign in",
      plans: [plan, { ...plan, name: "Welcome" }],
      questions: [],
    });
    expect(presentProductReply(raw)).toMatchObject({
      kind: "proposal",
      plans: [plan, { name: "Welcome" }],
    });
    expect(presentProductReply(raw.slice(0, -2)).kind).toBe("unreadable");
    expect(presentProductReply("Here is my reply:\n" + raw).kind).toBe("unreadable");
    expect(presentProductReply("What should happen on refresh?").kind).toBe("text");
  });
});

describe("project replies", () => {
  it("delivers every completed prompt once, in order, using only the final text without provider metrics", () => {
    const { publish } = collect();
    const rows = [
      prompt("first"),
      reply("first", "May"),
      prompt("second"),
      reply("second", "Checking dates"),
      reply("second", "Deliver in June"),
    ];
    expect(publish(rows)).toEqual([
      ["May", "draft-first"],
      ["Deliver in June", "draft-second"],
    ]);
    expect(publish([...rows, prompt("next")])).toEqual([
      ["May", "draft-first"],
      ["Deliver in June", "draft-second"],
    ]);
  });

  it("never replays an old answer for a pending, mismatched or tool-only prompt", () => {
    const { publish } = collect();
    publish([prompt("old"), reply("old", "May")]);
    expect(
      publish([
        prompt("old"),
        reply("old", "May"),
        prompt("current"),
        { kind: "compaction", id: "compacted", status: "completed", timestamp },
      ]),
    ).toEqual([["May", "draft-old"]]);
    expect(publish([prompt("current"), reply("old", "Out of order")])).toEqual([
      ["May", "draft-old"],
    ]);
  });

  it("does not resurrect failed or canceled output when a later turn settles", () => {
    const { replies, publish } = collect();
    const canceled = prompt("canceled");
    replies.interrupt(undefined, [canceled]);
    replies.interrupt("failed", []);
    expect(
      publish([
        canceled,
        reply("canceled", "Incomplete"),
        prompt("failed"),
        reply("failed", "Partial proposal"),
        prompt("error"),
        reply("error", "I'm preparing a proposal"),
        {
          kind: "notification",
          sourceType: "error",
          level: "error",
          id: "error",
          message: "Provider failed",
          timestamp,
        },
        prompt("ok"),
        reply("ok", "Done"),
      ]),
    ).toEqual([["Done", "draft-ok"]]);
  });

  it("keeps the completed answer when the queued follow-up fails without row IDs", () => {
    const { replies, publish } = collect();
    const rows = [
      prompt("first"),
      reply("first", "Ready"),
      { ...prompt("queued"), turnId: undefined },
      { ...reply("queued", "Incomplete"), turnId: undefined },
    ];
    replies.interrupt("queued", rows);
    expect(publish(rows)).toEqual([["Ready", "draft-first"]]);
  });

  it("never applies partial text before a steering prompt in the same runtime turn", () => {
    const { publish } = collect();
    expect(
      publish([
        prompt("first"),
        reply("first", "Partial"),
        { ...prompt("steer"), turnId: "first" },
        reply("first", "Final"),
      ]),
    ).toEqual([["Final", "draft-steer"]]);
  });

  it("uses the attached nonce rather than an echoed proposal or a previous prompt", () => {
    const { publish } = collect();
    const request = prompt("first");
    const text = request.attachments?.[0];
    if (text?.type !== "text") throw new Error("Missing context");
    expect(
      publish([
        {
          ...request,
          attachments: undefined,
          text: `Help plan\n${text.text}\n{"body":"\`\`\`pm-project-draft"}`,
        },
        reply("first", "Draft ready"),
        { ...prompt("second"), attachments: undefined },
        reply("second", text.text),
      ]),
    ).toEqual([["Draft ready", "draft-first"]]);
  });
});

it("replaying a mixed assistant reply does not execute or duplicate its card", () => {
  const { publish } = collect();
  const mixed = "Review output\n```dovspace-ui\n{}\n```\nDone";
  const rows = [prompt("card"), reply("card", mixed)];
  const original = structuredClone(rows);
  expect(publish(rows)).toEqual([[mixed, "draft-card"]]);
  expect(publish(structuredClone(rows))).toEqual([[mixed, "draft-card"]]);
  expect(rows).toEqual(original);
});
