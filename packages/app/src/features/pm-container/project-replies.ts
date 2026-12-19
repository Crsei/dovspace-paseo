import {
  getAssistantReply,
  type AssistantMessageItem,
  type StreamItem,
  type UserMessageItem,
} from "@/types/stream";

// PM's v1 context is appended last. Canonical history can inline attachments into the prompt.
// Always take the nonce from the request, never from the assistant's proposed changes.
function draftTurn(prompt: UserMessageItem) {
  const context = prompt.attachments?.at(-1);
  const text = context?.type === "text" ? context.text : prompt.text;
  // The JSON after the example can itself contain Markdown fences in the project brief.
  const marker = '```pm-project-draft\n{"turn":"';
  const index = text.lastIndexOf(marker);
  if (index < 0) return;
  const start = index + marker.length;
  const end = text.indexOf('"', start);
  return end > start ? text.slice(start, end) : undefined;
}

export class ProjectReplies {
  private readonly interrupted = new Set<string>();
  private readonly delivered = new Set<string>();

  interrupt(turnId: string | undefined, rows: readonly StreamItem[] | undefined) {
    if (turnId) this.interrupted.add(turnId);
    // A provider may omit membership on timeline rows even when its terminal event has an ID.
    const prompt = rows?.findLast((row) => row.kind === "user_message");
    if (!prompt || (turnId && prompt.turnId && prompt.turnId !== turnId)) return;
    const turn = draftTurn(prompt);
    if (turn) this.delivered.add(turn);
  }

  publish(rows: readonly StreamItem[], onReply: (text: string, turn: string) => void) {
    // A queued send may start before the store is idle. Walk *all* settled prompts in order,
    // retaining only each prompt's final assistant text, never a tool-only or failed turn.
    let prompt: UserMessageItem | undefined;
    let reply: AssistantMessageItem | null = null;
    let failed = false;
    const flush = () => {
      if (!prompt || failed || !reply?.text.trim()) return;
      if (prompt.turnId && reply.turnId && prompt.turnId !== reply.turnId) return;
      const turnId = reply.turnId ?? prompt.turnId;
      if (turnId && this.interrupted.has(turnId)) return;
      const turn = draftTurn(prompt);
      if (!turn || this.delivered.has(turn)) return;
      this.delivered.add(turn);
      onReply(reply.text, turn);
    };
    for (const row of rows) {
      if (row.kind === "user_message") {
        // Steering can add another prompt to the same runtime turn. Its earlier text is partial.
        if (!row.turnId || row.turnId !== prompt?.turnId) flush();
        prompt = row;
        reply = null;
        failed = false;
      } else if (row.kind === "notification" && row.level === "error") {
        failed = true;
      } else {
        reply = getAssistantReply(row) ?? reply;
      }
    }
    flush();
  }
}
