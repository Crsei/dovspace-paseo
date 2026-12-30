import { getPaseoToolActionLabel } from "@getpaseo/protocol/paseo-tool-presentation/index";
import { isTurnTrigger } from "@/agent-stream/turn-membership";

import { describeToolCall, type GroupableItem, type ToolCallRun } from "../grouping";

const DIRECT_SEARCH_TOOL_SUFFIX_PATTERN = /(?:^|[_.:/])(?:web_search|llm_context)$/;

export interface OverviewSummary {
  failedCount?: number;
  thoughtCount: number;
  editedFileCount: number;
  commandCount: number;
  readFileCount: number;
  searchCount: number;
  otherToolCount: number;
  paseoActions: Record<string, number>;
}

export interface OverviewToolCallGroup {
  mode: "overview";
  run: ToolCallRun;
  summary: OverviewSummary;
  isLoading: boolean;
}

function isSearchCall(name: string): boolean {
  return DIRECT_SEARCH_TOOL_SUFFIX_PATTERN.test(name);
}

export type WorkFilter = "all" | "files" | "commands" | "search" | "failed";

function failedCall({ status, detail }: ReturnType<typeof describeToolCall>) {
  return (
    status === "failed" ||
    (status === "completed" &&
      detail.type === "shell" &&
      typeof detail.exitCode === "number" &&
      detail.exitCode !== 0)
  );
}

/** Index only expanded groups. Each failed attempt remains in its original
 * category, even when a later retry succeeds. File counts in summaries use
 * distinct paths, but this index intentionally keeps every call. */
export function indexWork(calls: readonly GroupableItem[]) {
  const byKind: Record<WorkFilter, number[]> = {
    all: [],
    files: [],
    commands: [],
    search: [],
    failed: [],
  };
  calls.forEach((item, index) => {
    byKind.all.push(index);
    if (item.kind === "thought") return;
    const call = describeToolCall(item);
    const kind = call.detail.type;
    if (failedCall(call)) byKind.failed.push(index);
    if (kind === "read" || kind === "edit" || kind === "write") byKind.files.push(index);
    else if (kind === "shell") byKind.commands.push(index);
    else if (kind === "search" || isSearchCall(call.name.trim().toLowerCase()))
      byKind.search.push(index);
  });
  return byKind;
}

/** Counts tool calls by what they did, for any summary of a stretch of agent work. */
export function summarizeToolCalls(calls: readonly GroupableItem[]): OverviewSummary {
  const editedFiles = new Set<string>();
  const readFiles = new Set<string>();
  let failedCount = 0;
  let thoughtCount = 0;
  let commandCount = 0;
  let searchCount = 0;
  let otherToolCount = 0;
  const paseoActions: Record<string, number> = {};

  for (const call of calls) {
    if (call.kind === "thought") {
      thoughtCount += 1;
      continue;
    }
    if (isTurnTrigger(call)) continue;
    const descriptor = describeToolCall(call);
    if (failedCall(descriptor)) failedCount++;
    const normalizedName = descriptor.name.trim().toLowerCase();
    const action = getPaseoToolActionLabel(descriptor.name);
    if (action) {
      paseoActions[action] = (paseoActions[action] ?? 0) + 1;
    } else if (descriptor.detail.type === "edit" || descriptor.detail.type === "write") {
      editedFiles.add(descriptor.detail.filePath);
    } else if (descriptor.detail.type === "shell") {
      commandCount += 1;
    } else if (descriptor.detail.type === "read") {
      readFiles.add(descriptor.detail.filePath);
    } else if (descriptor.detail.type === "search" || isSearchCall(normalizedName)) {
      searchCount += 1;
    } else {
      otherToolCount += 1;
    }
  }

  return {
    ...(failedCount ? { failedCount } : {}),
    thoughtCount,
    editedFileCount: editedFiles.size,
    commandCount,
    readFileCount: readFiles.size,
    searchCount,
    otherToolCount,
    paseoActions,
  };
}

export function buildOverviewGroup(run: ToolCallRun): OverviewToolCallGroup {
  const isLoading = run.calls.some((call) => {
    if (call.kind === "thought") return call.status !== "ready";
    const status = describeToolCall(call).status;
    return status === "running" || status === "executing";
  });
  return {
    mode: "overview",
    run,
    isLoading,
    summary: summarizeToolCalls(run.calls),
  };
}
