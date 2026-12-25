import { createHash } from "node:crypto";

export interface Source {
  id: string;
  revision: string;
  raw: string;
  entity: {
    id: string;
    project: string;
    entity: string;
    title: string;
    status: string;
    priority?: string;
    archived?: boolean;
    blocked_by?: string[];
    checklist: Array<{ line: number; checked: boolean; text: string }>;
  };
}

export class SdkError extends Error {
  constructor(
    readonly code: string,
    readonly operationId?: string,
  ) {
    super(code);
  }
}

export function requireSdk(ok: unknown, code: string): asserts ok {
  if (!ok) throw new SdkError(code);
}

export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

// PM persists the original selector alongside a checked line. Legacy lines use
// the same deterministic key until first changed through the checklist endpoint.
const storedCheck = /<!--pm-check:(check-[a-f0-9]{20})-->[ \t]*$/;
export function checklist(file: Source) {
  const counts = new Map<string, number>();
  const lines = file.raw.split(/\r?\n/);
  const seen = new Set<string>();
  return file.entity.checklist.map(({ line, checked, text }) => {
    const occurrence = (counts.get(text) ?? 0) + 1;
    counts.set(text, occurrence);
    const id =
      storedCheck.exec(lines[line - 1] ?? "")?.[1] ??
      "check-" + digest(JSON.stringify([file.id, text, occurrence])).slice(0, 20);
    requireSdk(!seen.has(id), "AMBIGUOUS_CHECKLIST");
    seen.add(id);
    return { id, line, checked, text };
  });
}

export function selectChecklist(
  items: ReturnType<typeof checklist>,
  selectors: string[],
  checked: boolean,
) {
  requireSdk(
    Array.isArray(selectors) &&
      selectors.length > 0 &&
      selectors.length <= 100 &&
      typeof checked === "boolean",
    "INVALID_CHECKLIST",
  );
  const changed: string[] = [];
  for (const selector of new Set(selectors)) {
    requireSdk(typeof selector === "string" && selector.length, "INVALID_CHECKLIST");
    const matches = items.filter((item) => item.id === selector || item.text === selector);
    requireSdk(matches.length, "CHECKLIST_NOT_FOUND");
    requireSdk(matches.length === 1, "AMBIGUOUS_CHECKLIST");
    const item = matches[0];
    if (item.checked === checked || changed.includes(item.id)) continue;
    changed.push(item.id);
  }
  return changed;
}

export function patchChecklist(file: Source, selectors: string[], checked: boolean) {
  const items = checklist(file);
  // Predict the exact server revision before dispatch. PM's parser owns the
  // positions, so fenced examples and arbitrary "[ ]" text are excluded.
  const lines = file.raw.split("\n");
  const changed = selectChecklist(items, selectors, checked);
  for (const item of items) {
    if (!changed.includes(item.id)) continue;
    const i = item.line - 1;
    const marker = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])\](?=\s|$)/.exec(lines[i] ?? "");
    requireSdk(marker && (marker[2] !== " ") === item.checked, "CHECKLIST_POSITION");
    const index = marker[1].length;
    lines[i] = lines[i].slice(0, index) + (checked ? "x" : " ") + lines[i].slice(index + 1);
    if (!storedCheck.test(lines[i].trimEnd()))
      lines[i] = lines[i].replace(/([ \t]*\r?)$/, "<!--pm-check:" + item.id + "-->$1");
  }
  return { raw: lines.join("\n"), changed };
}

export interface Report {
  stage: "working" | "checking" | "blocked" | "finished" | "stopped";
  summary?: string;
  completed?: string[];
  remaining?: string[];
  evidence?: string[];
  next?: string | null;
  requestId?: string;
}
function progressLine(value: unknown): string {
  requireSdk(
    typeof value === "string" &&
      value.trim().length > 0 &&
      value.length <= 320 &&
      !/[\r\n`\u2028\u2029]/u.test(value),
    "INVALID_PROGRESS_LINE",
  );
  return value.trim();
}
function list(value: string[] | undefined) {
  if (value === undefined) return "";
  requireSdk(Array.isArray(value), "INVALID_PROGRESS_LIST");
  return value.map(progressLine).join("、");
}
export function reportFields(input: Report) {
  requireSdk(
    ["working", "checking", "blocked", "finished", "stopped"].includes(input.stage),
    "INVALID_PROGRESS_STAGE",
  );
  const completed = list(input.completed);
  const evidence = list(input.evidence);
  const remaining = list(input.remaining);
  const summary = [
    input.summary === undefined ? "" : progressLine(input.summary),
    completed && "已完成：" + completed,
    evidence && "依据：" + evidence,
  ].filter(Boolean);
  requireSdk(!!input.summary || !!completed, "MISSING_PROGRESS");
  const next = [remaining, input.next == null ? "" : progressLine(input.next)]
    .filter(Boolean)
    .join("。");
  return {
    stage: input.stage,
    summary: progressLine(summary.join("。")),
    next: next ? progressLine(next) : null,
  };
}

export function fit<T>(rows: T[], maxBytes = 32768) {
  requireSdk(Number.isSafeInteger(maxBytes) && maxBytes >= 128, "INVALID_BUDGET");
  const result = { items: [] as T[], total: rows.length, omitted: 0, truncated: false };
  let size = Buffer.byteLength(JSON.stringify(result));
  for (const row of rows) {
    const bytes = Buffer.byteLength(JSON.stringify(row)) + (result.items.length ? 1 : 0);
    if (size + bytes + String(rows.length).length > maxBytes) break;
    result.items.push(row);
    size += bytes;
  }
  result.omitted = rows.length - result.items.length;
  result.truncated = result.omitted > 0;
  return result;
}

export function taskIds(ids: string[]) {
  requireSdk(
    Array.isArray(ids) &&
      ids.length > 0 &&
      ids.length <= 100 &&
      ids.every(
        (id) => typeof id === "string" && id.length <= 80 && /^[A-Z][A-Z0-9]*-\d+$/.test(id),
      ),
    "INVALID_TASK_IDS",
  );
  return [...new Set(ids)];
}
