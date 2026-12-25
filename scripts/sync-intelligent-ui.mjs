#!/usr/bin/env node
// Only maintainers need the sibling checkout. Installs and builds use the committed snapshot.
import { readFile, readdir, mkdir, writeFile, rename, rm, mkdtemp } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: { check: { type: "boolean" } } });
const root = fileURLToPath(new URL("../", import.meta.url));
const id = "dovspace-intelligent-ui";
const source = path.resolve(root, "..", id, "dist/paseo");
const destination = path.join(root, "plugins", id);
const required = [
  "index.server.ts",
  "index.client.tsx",
  "paseo-plugin.json",
  "SKILL.md",
  "licenses/NOTICE",
  "licenses/genui/LICENSE",
  "licenses/orca/LICENSE",
];

async function readDistribution(directory) {
  const files = new Map();
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const name = path.relative(directory, file).split(path.sep).join("/");
    if (!entry.isFile() || (!required.includes(name) && !name.startsWith("licenses/"))) {
      throw new Error(`Unexpected file in Intelligent UI distribution: ${name}`);
    }
    files.set(name, await readFile(file));
  }
  for (const name of required) {
    if (!files.get(name)?.length)
      throw new Error(`Incomplete Intelligent UI bundle: missing ${name}`);
  }
  if (JSON.parse(files.get("paseo-plugin.json")).id !== id) throw new Error("Wrong plugin ID");
  return files;
}

const files = await readDistribution(source);
if (values.check) {
  const current = await readDistribution(destination);
  if (
    files.size !== current.size ||
    [...files].some(([name, data]) => !current.get(name)?.equals(data))
  ) {
    throw new Error(
      "Stale Intelligent UI snapshot. Run npm run ui:sync after building the plugin.",
    );
  }
} else {
  const staging = await mkdtemp(path.join(root, ".ui-sync-"));
  const next = path.join(staging, "next");
  const previous = path.join(staging, "previous");
  for (const [name, data] of files) {
    const file = path.join(next, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  }
  let moved = false;
  try {
    await rename(destination, previous);
    moved = true;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  try {
    await rename(next, destination);
  } catch (error) {
    if (moved) await rename(previous, destination);
    throw error;
  }
  await rm(staging, { recursive: true });
}
