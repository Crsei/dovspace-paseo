import { normalizeInlinePathTarget } from "@/assistant-file-links/parse";

export function executionFile(path: string, workspaceRoot: string, observed: readonly string[]) {
  if (!observed.includes(path) || !workspaceRoot || /\p{Cc}/u.test(path)) return null;
  const file = normalizeInlinePathTarget(path, workspaceRoot)?.file;
  if (
    !file ||
    /^(?:[~\\/]|[a-z][a-z0-9+.-]*:)/i.test(file) ||
    file.split(/[\\/]/).some((part) => part === "..")
  )
    return null;
  return file;
}
