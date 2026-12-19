import { useCallback } from "react";
import { isWeb } from "@/constants/platform";
import { resolveSidebarView, type SidebarViewEntry, type SidebarViewResolution } from "./catalog";
import { useFetchQuery } from "@/data/query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQueryClient } from "@tanstack/react-query";

const key = "sidebar.view";
const queryKey = [key];

export interface SidebarViewStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}
type SidebarViewSelectionState =
  | { status: "loading" }
  | { status: "error"; error: Error }
  | ({ status: "ready" } & SidebarViewResolution);

export interface SidebarViewSelection {
  state: SidebarViewSelectionState;
  reload(): void;
  setSelection(id: string): void;
  pending: boolean;
  error: Error | null;
}

export function useSidebarViewSelection(
  views: readonly Pick<SidebarViewEntry, "id">[],
  storage: SidebarViewStorage = AsyncStorage,
): SidebarViewSelection {
  const client = useQueryClient();
  const query = useFetchQuery({
    queryKey,
    // Only cache the preference. The catalog can arrive after storage or change on reconnect.
    queryFn: () => storage.getItem(key),
    dataShape: "value",
    immutableWhen: () => true,
  });
  const save = useMutation({
    mutationFn: (selection: string) => storage.setItem(key, selection),
    onSuccess: (_result, selection) => {
      client.setQueryData(queryKey, selection);
    },
  });
  let state: SidebarViewSelectionState;
  if (query.isPending) state = { status: "loading" };
  else {
    const resolved = resolveSidebarView({ saved: query.data ?? null, views, web: isWeb });
    state =
      query.isError && !resolved.workbenchAvailable
        ? { status: "error", error: query.error }
        : { status: "ready", ...resolved };
  }
  const { refetch } = query;
  const reload = useCallback(() => {
    void refetch();
  }, [refetch]);
  return {
    state,
    reload,
    setSelection: save.mutate,
    pending: save.isPending,
    error: save.error,
  };
}
