import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { z } from "zod";
import { createValidatedPersistStorage } from "@/storage/validated-persist-storage";
import { sourceKey, type Source } from "./model";

export interface PickerTarget {
  viewKey: string;
  source?: Source;
  handle?: string;
}
interface PickerStore {
  target: PickerTarget | null;
  open: (target: PickerTarget) => void;
  close: () => void;
}
export const useProjectPicker = create<PickerStore>((set) => ({
  target: null,
  open: (target) => set({ target }),
  close: () => set({ target: null }),
}));

const preference = z.object({
  serverId: z.string(),
  projectId: z.string(),
  cwd: z.string(),
  provider: z.string(),
  mode: z.enum(["active", "all"]),
});
const stored = z.object({ watches: z.array(preference) });
export type Watch = z.infer<typeof preference>;
export type WatchMode = Watch["mode"] | "off";
interface WatchStore {
  watches: Watch[];
  update: (source: Source, mode: WatchMode) => void;
}

// Only the scope and opt-in are durable. No chat content or selection is written to storage.
export const useProjectWatches = create<WatchStore>()(
  persist(
    (set) => ({
      watches: [],
      update: (source, mode) =>
        set((state) => {
          const watches = state.watches.filter((rule) => sourceKey(rule) !== sourceKey(source));
          const { serverId, projectId, cwd, provider } = source;
          if (mode !== "off") watches.push({ serverId, projectId, cwd, provider, mode });
          return { watches };
        }),
    }),
    {
      name: "project-session-watches",
      storage: createValidatedPersistStorage(AsyncStorage, stored),
      partialize: (state) => ({ watches: state.watches }),
    },
  ),
);
