import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { PluginInstallation, PluginListItem, PluginSource } from "@getpaseo/protocol/messages";
import { writePrivateFileAtomic } from "../../private-files.js";
import { readPluginManifest } from "../manifest.js";
import type { BuiltinPlugin } from "./index.js";

export const bundledUiId = "dovspace-intelligent-ui";
const preference = z.enum(["enabled", "disabled", "removed"]);
type Preference = z.infer<typeof preference>;

/** Only the daemon's allowlisted, packaged directory can run as first-party code.
 * Remember the user's decision separately from the uninstallable plugin settings.
 * Never persist an executable path: desktop and npm updates can move the bundle. */
export class BundledUi {
  private readonly preferencePath: string;
  private state: Preference = "removed";

  constructor(
    readonly plugin: BuiltinPlugin,
    settingsDirectory: string,
  ) {
    this.preferencePath = path.join(settingsDirectory, ".bundled", `${plugin.id}.json`);
  }

  get installed(): boolean {
    return this.state !== "removed";
  }

  get enabled(): boolean {
    return this.state === "enabled";
  }

  // GenUI and the combined plugin both claim the same response fences and tools.
  // Check manifest IDs too: a user installation may have an arbitrary --id.
  conflicts(id: string): boolean {
    return id === bundledUiId || id === "genui";
  }

  async conflict(sources: Record<string, PluginSource> = {}): Promise<string | undefined> {
    for (const [id, source] of Object.entries(sources)) {
      if (this.conflicts(id)) return id;
      const manifest = await readPluginManifest(source.path).catch(() => null);
      if (manifest && this.conflicts(manifest.id)) return id;
    }
    return undefined;
  }

  async initialize(sources: Record<string, PluginSource> | undefined): Promise<void> {
    const saved = await readFile(this.preferencePath, "utf8").catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return null;
        throw error;
      },
    );
    const state = saved === null ? "enabled" : preference.parse(JSON.parse(saved));
    if (state !== "removed" && (await this.conflict(sources))) {
      // A pre-existing user install, even disabled, owns this capability. Removing
      // it later must not silently bring the bundled copy back on next startup.
      await this.save("removed");
      return;
    }
    this.state = state;
  }

  async save(state: Preference): Promise<void> {
    await writePrivateFileAtomic(this.preferencePath, JSON.stringify(state) + "\n");
    this.state = state;
  }

  installation(version: string): PluginInstallation {
    return {
      identity: { kind: "directory", path: this.plugin.directory },
      currentRevision: `bundled@${version}`,
    };
  }

  async describe(version: string, running: boolean, error?: string): Promise<PluginListItem> {
    const { id, directory } = this.plugin;
    const manifest = await readPluginManifest(directory).catch(() => null);
    let status: PluginListItem["status"] = "disabled";
    if (this.enabled) status = running ? "running" : "failed";
    return {
      id,
      path: directory,
      enabled: this.enabled,
      status,
      name: manifest?.name ?? "Dovspace Intelligent UI",
      description: manifest?.description,
      installation: this.installation(version),
      ...(status === "failed" && error ? { error } : {}),
    };
  }
}
