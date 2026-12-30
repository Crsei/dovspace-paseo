import { useFetchQuery } from "@/data/query";
import { useAppVisible } from "@/hooks/use-app-visible";
import { useRetainedPanelActive } from "@/components/retained-panel";
import { useHostFeature } from "@/runtime/host-features";
import { useHostRuntimeIsConnected, useHostRuntimeClient } from "@/runtime/host-runtime";
import { sourceKey, type Source } from "./model";

export const SESSION_LIMIT = 200;
export function projectQueryKey(source: Source) {
  return ["project-provider-sessions", sourceKey(source)] as const;
}

export function useProjectSessions(source: Source, query: string, follow: boolean, paused = false) {
  const client = useHostRuntimeClient(source.serverId);
  const connected = useHostRuntimeIsConnected(source.serverId);
  const supported = useHostFeature(source.serverId, "projectSessionImport");
  const visible = useAppVisible();
  const active = useRetainedPanelActive();
  const enabled = visible && active && !!client && connected && supported && !paused;
  const result = useFetchQuery({
    dataShape: "list",
    queryKey: [...projectQueryKey(source), query],
    enabled,
    refetchInterval: follow && enabled ? 20000 : false,
    refetchOnMount: true,
    retry: false,
    staleTimeMs: 5000,
    gcTime: 60000,
    queryFn: async () => {
      if (!client) throw new Error("Host disconnected");
      const page = await client.fetchRecentProviderSessions({
        projectId: source.projectId,
        cwd: source.cwd,
        providers: [source.provider],
        limit: SESSION_LIMIT,
        ...(query ? { query } : {}),
      });
      if (page.providerErrors?.length) throw new Error(page.providerErrors[0]!.message);
      return page.entries.filter((row) => row.providerId === source.provider);
    },
  });
  return { result, client, connected, supported };
}
