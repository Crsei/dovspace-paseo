import type { PmStatus } from "../shared/contracts.js";

export function healthLabel(status: PmStatus | null, loading: boolean, error: string | null) {
  if (error) return "unavailable";
  if (loading || !status) return "loading";
  if (!status.live.ok && !status.ready.ok) return "unavailable";
  return status.live.ok && status.ready.ok && status.agent.ok ? "ready" : "degraded";
}

type CheckMessage =
  | "checkLive"
  | "checkReady"
  | "checkDatabase"
  | "checkStorage"
  | "checkCore"
  | "checkWorker"
  | "checkEvents"
  | "checkAgent";

export function failedChecks({ live, ready, agent }: PmStatus): CheckMessage[] {
  const failures: CheckMessage[] = [];
  if (!ready.ok) {
    const checks = ready.checks;
    if (checks?.database === false) failures.push("checkDatabase");
    if (checks?.storage === false) failures.push("checkStorage");
    if (checks?.core === false) failures.push("checkCore");
    if (checks?.worker === false) failures.push("checkWorker");
    if (typeof checks?.quarantinedEvents === "number" && checks.quarantinedEvents > 0) {
      failures.push("checkEvents");
    }
    if (live.ok && !failures.length) failures.push("checkReady");
  }
  if (!live.ok) failures.push("checkLive");
  if (!agent.ok && (live.ok || ready.ok)) failures.push("checkAgent");
  return failures;
}
