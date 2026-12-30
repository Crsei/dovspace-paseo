import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Keep release files fixed while experiments run in their own directories.
export const out = process.env.WB_OUTPUT
  ? pathToFileURL(resolve(process.env.WB_OUTPUT) + "/")
  : new URL("../../../artifacts/workbench-industry/", import.meta.url);
