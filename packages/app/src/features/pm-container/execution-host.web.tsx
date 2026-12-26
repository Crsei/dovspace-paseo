import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { z } from "zod";
import { useAllDirectoryDemand } from "@/hooks/use-directory-demand";
import { useInstalledPlugins } from "@/plugins/registry";
import {
  getHostRuntimeStore,
  useHosts,
  useHostRuntimeConnectionStatuses,
} from "@/runtime/host-runtime";
import { useSessionStore } from "@/stores/session-store";
import { fetchAgentTimelineOnce } from "@/timeline/fetch-agent-timeline-once";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import {
  botLink,
  currentProgress,
  isTeamExecution,
  liveExecution,
  readableMembership,
  sameExecution,
  visibleExecution,
  type Progress,
  type ExecutionAgent,
} from "./execution-progress";
import { connectorId } from "./execution-source";
import { pmGatewayOrigin } from "./gateway";
import { pmPathForUrl } from "./links";
import { useWorkbenchPages } from "./page-store";

const linkBatch = z.object({
  pmHomeUrl: z.url().nullable(),
  links: z.array(
    z.object({
      agentId: z.string(),
      paseoWorkspaceId: z.string(),
      evidence: z.enum(["published", "pending"]).nullable(),
      task: z.object({
        workspaceId: z.uuid(),
        projectId: z.string().regex(/^[A-Z][A-Z0-9]*-\d+$/),
        taskId: z.string().regex(/^[A-Z][A-Z0-9]*-\d+$/),
        revision: z.string().regex(/^[a-f0-9]{64}$/),
      }),
    }),
  ),
});
type Link = z.infer<typeof linkBatch>["links"][number];
interface Commands {
  open(): void;
  stop?: () => Promise<void>;
}
interface ActiveTurn {
  hostId: string;
  agentId: string;
  turnId: string;
}
interface Binding {
  actorId: string;
  workspaceId: string;
  projectId?: string;
  global: boolean;
  readable: ReadonlySet<string>;
  subscribe(release: () => void): void;
  publish(
    value: { rows: object[]; unavailable: string[]; commands: Map<string, Commands> } | null,
  ): void;
}

export function ExecutionHost({ frameDocument }: { frameDocument: Document }) {
  const [binding, setBinding] = useState<Binding | null>(null);
  const actorId = useWorkbenchPages((s) => s.actorId);
  const memberships = useWorkbenchPages((s) => s.memberships);
  useLayoutEffect(() => {
    const connect = (e: Event) => {
      const next = (e as CustomEvent<Binding>).detail;
      if (
        e.target !== frameDocument ||
        !next ||
        typeof next.publish !== "function" ||
        typeof next.subscribe !== "function" ||
        next.actorId !== actorId ||
        !memberships.some(
          (m) => m.id === next.workspaceId && m.capabilities.includes("domain.read"),
        )
      )
        return;
      next.subscribe(() => setBinding((current) => (current === next ? null : current)));
      setBinding(next);
    };
    frameDocument.addEventListener("pm:execution-feed:v1", connect);
    frameDocument.dispatchEvent(new Event("paseo:execution-feed:ready"));
    return () => {
      frameDocument.removeEventListener("pm:execution-feed:v1", connect);
      setBinding(null);
    };
  }, [frameDocument, actorId, memberships]);
  return binding && binding.actorId === actorId ? <Directory binding={binding} /> : null;
}

function Directory({ binding }: { binding: Binding }) {
  const hosts = useHosts();
  const ids = useMemo(() => hosts.map((h) => h.serverId), [hosts]);

  const statuses = useHostRuntimeConnectionStatuses(ids);
  const plugins = useInstalledPlugins();
  const memberships = useWorkbenchPages((s) => s.memberships);
  const [visible, setVisible] = useState(() => !document.hidden);
  useAllDirectoryDemand({ serverIds: ids, enabled: visible });
  useLayoutEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    update();
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  useEffect(() => {
    if (!visible) return;
    const runtime = getHostRuntimeStore();
    const sessionIds = new Map<string, Promise<string>>();
    const links = new Map<string, Map<string, Link>>();
    const activity = new Map<string, { turnId: string; progress: Progress }>();
    const gaps = new Set<string>();
    let visibleTurns = new Map<string, ActiveTurn>();
    let alive = true,
      inFlight = false,
      dirty = false,
      refreshLinks = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const valid = () =>
      alive &&
      !document.hidden &&
      useWorkbenchPages.getState().actorId === binding.actorId &&
      useWorkbenchPages.getState().memberships === memberships;
    const schedule = () => {
      if (!valid()) return;
      if (inFlight) {
        dirty = true;
        return;
      }
      timer ??= setTimeout(publish, 220);
    };
    async function readLinks(id: string, name: string, agentIds: string[]) {
      const plugin = plugins.find((p) => p.id === "dovspace-workbench" && p.serverId === id);
      if (!plugin) return;
      const result = new Map<string, Link>();
      try {
        for (let i = 0; valid() && i < agentIds.length; i += 500) {
          const batch = linkBatch.parse(
            await plugin.invoke("workbench.links", { agentIds: agentIds.slice(i, i + 500) }),
          );
          if (
            !batch.pmHomeUrl ||
            !pmPathForUrl(new URL(batch.pmHomeUrl), window.location.origin, pmGatewayOrigin)
          )
            break;
          for (const link of batch.links) result.set(link.agentId, link);
        }
        links.set(id, result);
        gaps.delete(name);
      } catch {
        links.delete(id);
        gaps.add(name);
      }
    }
    function scopeFor(hostId: string, agent: ExecutionAgent, sessionId: string) {
      const link = links.get(hostId)?.get(agent.id);
      if (link && link.paseoWorkspaceId !== agent.workspaceId) return null;
      const team = isTeamExecution(agent);
      const task = team ? botLink(agent, link?.task) : (link?.task ?? botLink(agent));
      if (!task) {
        if (team) return null;
        if (!binding.global && !binding.readable.has(sessionId)) return null;
        return {
          workspaceId: null,
          workspaceName: null,
          projectId: null,
          taskId: null,
          evidence: null,
        };
      }
      if (
        !binding.global &&
        (binding.workspaceId !== task.workspaceId ||
          (binding.projectId && binding.projectId !== task.projectId))
      )
        return null;
      const member = readableMembership(task, memberships);
      if (!member) return null;
      return {
        workspaceId: task.workspaceId,
        workspaceName: member.name,
        projectId: task.projectId,
        taskId: task.taskId,
        revision: task.revision,
        evidence: link?.evidence ?? null,
      };
    }

    function agentCommands(serverId: string, agentId: string, turnId: string | null): Commands {
      const current = () =>
        valid() && useSessionStore.getState().sessions[serverId]?.agents.get(agentId);
      const open = () => {
        const target = current();
        if (target && visibleExecution(target))
          navigateToAgent({ serverId, agentId, pin: true, asTab: true });
      };
      const client = runtime.getClient(serverId);
      if (!turnId || !client?.getLastServerInfoMessage()?.permissions?.includes("workspace.write"))
        return { open };
      return {
        open,
        stop: async () => {
          if (!valid() || runtime.getClient(serverId) !== client)
            throw new Error("Session changed");
          const fresh = await client.fetchAgent({ agentId, timeout: 5000 });
          const local = current();
          if (
            !local ||
            !visibleExecution(local) ||
            local.turn.phase !== "open" ||
            local.turn.turnId !== turnId ||
            runtime.getClient(serverId) !== client ||
            fresh?.agent.activeTurn?.turnId !== turnId ||
            fresh.agent.pendingPermissions.length ||
            fresh.agent.archivedAt
          )
            throw new Error("Turn changed");
          await client.cancelAgent(agentId);
        },
      };
    }

    function progressFor(hostId: string, agentId: string, key: string, turnId: string | null) {
      if (!turnId) return;
      const cached = activity.get(key);
      if (cached?.turnId === turnId) return cached.progress;
      return currentProgress(
        turnId,
        useSessionStore.getState().sessions[hostId]?.agentStreamTail.get(agentId) ?? [],
      );
    }

    async function publish() {
      timer = undefined;
      if (!valid()) return;
      inFlight = true;
      const read = refreshLinks;
      refreshLinks = false;
      const rows: object[] = [],
        unavailable = new Set<string>();
      const commands = new Map<string, Commands>();
      const turns = new Map<string, ActiveTurn>();
      try {
        await Promise.all(
          hosts.map(async ({ serverId: id, label }) => {
            const name = label || id;
            const session = useSessionStore.getState().sessions[id];
            const online = statuses.get(id) === "online" && session?.hasHydratedAgents === true;
            if (!online) unavailable.add(name);
            if (!session) return;
            const agents = [...session.agents.values()].filter(visibleExecution);
            const hashes = agents.map((agent) => {
              const address = JSON.stringify([id, agent.id]);
              let key = sessionIds.get(address);
              if (!key) {
                key = connectorId(id, agent.id);
                sessionIds.set(address, key);
              }
              return key;
            });
            if (read && online)
              await readLinks(
                id,
                name,
                agents.map((a) => a.id),
              );
            const keys = await Promise.all(hashes);
            if (gaps.has(name)) unavailable.add(`${name} · Workbench`);
            if (!valid()) return;
            for (const [i, agent] of agents.entries()) {
              const sessionId = keys[i]!;
              const scope = scopeFor(id, agent, sessionId);
              if (!scope) continue;
              const turnId = agent.turn.phase === "open" ? agent.turn.turnId : null;
              const team = isTeamExecution(agent);
              const progress = team ? undefined : progressFor(id, agent.id, sessionId, turnId);
              const { files: _files, ...row } = liveExecution(id, agent, online, progress);
              // Team titles contain the original request. Share status, not room text or plans.
              if (team) {
                row.title = scope.taskId ?? agent.provider;
                row.operation = null;
              }
              const actions = agentCommands(id, agent.id, row.state === "running" ? turnId : null);
              if (!team && online && turnId)
                turns.set(sessionId, { hostId: id, agentId: agent.id, turnId });
              rows.push({ ...row, ...scope, sessionId, hostName: name, canStop: !!actions.stop });
              commands.set(sessionId, actions);
            }
          }),
        );
        if (valid()) {
          visibleTurns = turns;
          binding.publish({ rows, unavailable: [...unavailable], commands });
        }
      } finally {
        inFlight = false;
        if (dirty) {
          dirty = false;
          schedule();
        }
      }
    }
    // The host directory is live but an unopened chat has no mounted timeline. Read only
    // a bounded projected tail for running turns, never every transcript on a board.
    let sampling = false;
    function stillRunning(turn: ActiveTurn) {
      const agent = useSessionStore.getState().sessions[turn.hostId]?.agents.get(turn.agentId);
      return (
        !!agent &&
        visibleExecution(agent) &&
        agent.turn.phase === "open" &&
        agent.turn.turnId === turn.turnId
      );
    }
    async function sample() {
      if (sampling || !valid()) return;
      sampling = true;
      try {
        for (const [key, turn] of visibleTurns) {
          if (!valid()) return;
          const { hostId, agentId, turnId } = turn;
          const client = runtime.getClient(hostId);
          if (!client || !stillRunning(turn)) continue;
          try {
            const page = await fetchAgentTimelineOnce(client, agentId, {
              direction: "tail",
              limit: 32,
              projection: "projected",
              wholeTurns: false,
              timeout: 5000,
            });
            if (
              page.agentId !== agentId ||
              page.gap ||
              !valid() ||
              !sameExecution(turn, visibleTurns.get(key), client, runtime.getClient(hostId))
            )
              continue;
            if (!stillRunning(turn)) continue;
            const progress = currentProgress(turnId, page.entries);
            const previous = activity.get(key);
            if (previous?.turnId === turnId && !progress.plan.length)
              progress.plan = previous.progress.plan;
            activity.set(key, { turnId, progress });
          } catch {
            activity.delete(key);
          }
        }
        for (const key of activity.keys()) if (!visibleTurns.has(key)) activity.delete(key);
        if (visibleTurns.size) schedule();
      } finally {
        sampling = false;
      }
    }
    const unsubscribe = useSessionStore.subscribe((next, prev) => {
      for (const id of ids) {
        const a = next.sessions[id],
          b = prev.sessions[id];
        if (a?.agents !== b?.agents || a?.hasHydratedAgents !== b?.hasHydratedAgents) {
          if (a?.agents.size !== b?.agents.size || a?.hasHydratedAgents !== b?.hasHydratedAgents)
            refreshLinks = true;
          schedule();
        }
      }
    });
    const refresh = () => {
      refreshLinks = true;
      schedule();
    };
    window.addEventListener("paseo:execution-links-changed", refresh);
    void publish().then(sample);
    const interval = setInterval(sample, 4000);
    const linkInterval = setInterval(refresh, 15000);
    return () => {
      alive = false;
      unsubscribe();
      clearTimeout(timer);
      clearInterval(interval);
      clearInterval(linkInterval);
      window.removeEventListener("paseo:execution-links-changed", refresh);
      binding.publish(null);
    };
  }, [binding, ids, hosts, statuses, plugins, memberships, visible]);
  return null;
}
