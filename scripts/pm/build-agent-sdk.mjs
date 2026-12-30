// Portable runtime. Build only from trusted sibling source. Never bundle local settings or sessions.
import { build } from "esbuild";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = fileURLToPath(new URL("../../", import.meta.url));
const pm = path.resolve(root, "../project-management-agent-v4");
const out = path.join(root, "dist/dovspace-agent-sdk");
const runtime = path.join(out, "dovspace");
const skill = "skills/dovspace-agent-sdk/SKILL.md";
await mkdir(runtime, { recursive: true });
await mkdir(path.dirname(path.join(out, skill)), { recursive: true });
const result = await build({
  absWorkingDir: root,
  entryPoints: ["scripts/pm/agent-sdk.mjs"],
  platform: "node",
  target: "node24",
  bundle: true,
  format: "esm",
  outfile: path.join(runtime, "agent-sdk.mjs"),
  define: { "import.meta.sdkStandalone": "true" },
  banner: {
    js: 'import {createRequire as sdkRequire} from "node:module";const require=sdkRequire(import.meta.url);',
  },
  metafile: true,
  legalComments: "inline",
});
await build({
  absWorkingDir: root,
  entryPoints: ["scripts/pm/agent-mcp.mjs"],
  platform: "node",
  target: "node24",
  bundle: true,
  format: "esm",
  outfile: path.join(runtime, "agent-mcp.mjs"),
  external: ["./agent-sdk.mjs"],
  banner: {
    js: 'import {createRequire as sdkRequire} from "node:module";const require=sdkRequire(import.meta.url);',
  },
  legalComments: "inline",
});
const resources = [
  ["python/README.md", "README.md"],
  ["python/dovspace/__init__.py", "dovspace/__init__.py"],
  ["python/dovspace/__main__.py", "dovspace/__main__.py"],
  ["python/dovspace/workflows.py", "dovspace/workflows.py"],
  ["python/dovspace/session.py", "dovspace/session.py"],
  [path.join(pm, "plugins/dovspace-pm", skill), skill],
  [path.join(pm, "LICENSE"), "LICENSE-PM"],
  ["LICENSE", "LICENSE-Paseo"],
];
for (const [src, target] of resources)
  await copyFile(path.resolve(root, src), path.join(out, target));
const commit = (cwd) =>
  execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8" }).trim();
const files = [
  "dovspace/agent-sdk.mjs",
  "dovspace/agent-mcp.mjs",
  ...resources.map(([, target]) => target),
];
const sha256 = {};
for (const file of files)
  sha256[file] = createHash("sha256")
    .update(await readFile(path.join(out, file)))
    .digest("hex");
await writeFile(
  path.join(out, "manifest.json"),
  JSON.stringify({ paseoBase: commit(root), pmBase: commit(pm), files, sha256 }, null, 2) + "\n",
);
execFileSync(process.execPath, [path.join(runtime, "agent-sdk.mjs"), "--help"], {
  cwd: out,
  env: { PATH: process.env.PATH },
});
// Archive the allowlist only. A previous build directory can contain local files.
execFileSync(
  "python3",
  [
    "-I",
    "-c",
    `import sys,zipfile
with zipfile.ZipFile(sys.argv[1], "w", compression=zipfile.ZIP_DEFLATED) as archive:
    for name in sys.argv[2:]:
        archive.write(name)`,
    out + ".zip",
    "manifest.json",
    ...files,
  ],
  { cwd: out },
);
console.log(
  "Built dist/dovspace-agent-sdk from " +
    Object.keys(result.metafile.inputs).length +
    " source modules.",
);
