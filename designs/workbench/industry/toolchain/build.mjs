import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const local = (path) => new URL(path, import.meta.url);
let packed;
export async function assets() {
  if (packed) return packed;
  const result = await build({
    entryPoints: [fileURLToPath(local("../r1-worker.mjs"))],
    nodePaths: [fileURLToPath(local("node_modules"))],
    write: false,
    platform: "browser",
    target: "es2022",
    bundle: true,
    minify: true,
    format: "iife",
    charset: "utf8",
    define: { "import.meta.url": "self.location.href" },
    legalComments: "inline",
  });
  const files = {
    "engine-worker": result.outputFiles[0].contents,
    "engine-esbuild": await readFile(local("node_modules/esbuild-wasm/esbuild.wasm")),
    "engine-quickjs": await readFile(
      local("node_modules/@jitl/quickjs-wasmfile-release-sync/dist/emscripten-module.wasm"),
    ),
  };
  packed = Object.entries(files)
    .map(
      ([id, bytes]) =>
        `<script id="${id}" data-editor-source type="application/octet-stream">${gzipSync(bytes, { level: 9 }).toString("base64")}</script>`,
    )
    .join("");
  return packed;
}
