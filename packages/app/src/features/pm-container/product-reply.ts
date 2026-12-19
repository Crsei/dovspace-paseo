import { z } from "zod";

// Display only the public explanation. PM owns validation of the proposed Markdown,
// task scope, privacy rules and the original request nonce when importing an answer.
const sentence = z.string().trim().min(1).max(4000);
const response = z.object({
  title: sentence,
  reason: sentence,
  questions: z.array(sentence).max(8),
  conflicts: z
    .array(z.object({ question: sentence }))
    .max(8)
    .optional(),
  plans: z
    .array(z.object({ name: sentence, summary: sentence, risks: sentence, acceptance: sentence }))
    .max(4),
});

export function presentProductReply(text: string) {
  const clean = text.trim();
  if (clean.length > 200000) return { kind: "unreadable" } as const;
  const fenced = clean.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
  const content = fenced?.[1] ?? clean;
  if (!content.startsWith("{") && !content.startsWith("[")) {
    if (/```|"(?:after|questions|plans|taskId|conflicts)"\s*:/.test(clean)) {
      return { kind: "unreadable" } as const;
    }
    return { kind: "text", text: clean } as const;
  }
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return { kind: "unreadable" } as const;
  }
  const result = response.safeParse(value);
  if (!result.success) return { kind: "unreadable" } as const;
  const { title, reason, questions, plans, conflicts } = result.data;
  for (const conflict of conflicts ?? []) {
    if (!questions.includes(conflict.question)) questions.push(conflict.question);
  }
  if (
    !questions.length &&
    (plans.length < 2 || new Set(plans.map((plan) => plan.name)).size !== plans.length)
  ) {
    return { kind: "unreadable" } as const;
  }
  return { kind: "proposal", title, reason, questions, plans } as const;
}
