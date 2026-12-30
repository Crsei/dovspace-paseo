import { offlineAppLimit } from "../offline-app-limit.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { out } from "./output.mjs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { build, transform } from "esbuild";
import { filename, headline, ids, html } from "./catalog.mjs";
import { offlinePreview } from "./shell.mjs";
import { renderCover } from "./illustrations.mjs";

const dir = new URL("./", import.meta.url);

const selected = process.argv.slice(2).map(Number);
const args = selected.length ? selected : [...ids, 0];
const css = await readFile(new URL("./style.css", dir), "utf8");
await mkdir(out, { recursive: true });

function checkCases(n, item) {
  for (let index = 0; index < item.cases.length; index++) {
    const state = item.init(index);
    const v = item.view(state);
    for (const key of ["html", "verdict", "handoff", "evidence"]) {
      assert(typeof v[key] === "string" && v[key].trim(), `R${n} #${index}: ${key} missing`);
      assert.doesNotMatch(v[key], /\b(?:undefined|NaN)\b/);
    }
    if (index === 0) {
      assert(v.left?.includes("data-act"), "Missing object controls on R" + n);
      assert(v.right?.includes("data-act"), "Missing property controls on R" + n);
    }
    const file = item.export(state);
    assert(file.help && typeof file.text === "string");
    if (index === 0 || file.text) {
      assert(
        /^[\w.-]+\.(?:sh|py|csv|tex|srt|vtt|svg|json|txt|dxf)$/.test(file.name) && file.text.trim(),
      );
    }
    assert(Array.isArray(v.facts) && v.facts.length >= 3, `R${n} #${index}: missing readings`);
    for (const [label, value] of v.facts) {
      assert(
        label && value != null && !/undefined|NaN|null/.test(value),
        `R${n}: invalid ${label}`,
      );
    }
    assert(["ok", "bad", "info", "warn"].includes(v.tone), v.tone);
  }
}
async function licenses(list, engine) {
  const deps = [
    ["fflate", "../../../node_modules/fflate/LICENSE"],
    ...(list.includes(5) ? [["KaTeX", "../../../node_modules/katex/LICENSE"]] : []),
    ...(engine || list.includes(8)
      ? [["@noble/hashes", "../../../node_modules/@noble/hashes/LICENSE"]]
      : []),
    ...(engine
      ? [
          ["esbuild 0.27.3", "toolchain/node_modules/esbuild-wasm/LICENSE.md"],
          ["quickjs-emscripten 0.31.0", "toolchain/node_modules/quickjs-emscripten-core/LICENSE"],
          ["QuickJS", "toolchain/node_modules/@jitl/quickjs-wasmfile-release-sync/LICENSE"],
        ]
      : []),
  ];
  return Promise.all(
    deps.map(async ([name, path]) => name + "\n" + (await readFile(new URL(path, dir), "utf8"))),
  );
}
async function produce(id) {
  assert(id === 0 || ids.includes(id));
  const list = id ? [id] : ids;
  const items = {};
  // Keep styles out of the runtime bundle. The static cover and the app share one stylesheet.
  const scoped = [];
  for (const n of list) {
    const { default: item, styles } = await import(`./r${n}.mjs`);
    scoped.push(styles(!!id));
    checkCases(n, item);
    items[n] = item;
  }
  const overview = id ? null : (await import("./collection.mjs")).default;
  const entry = `import { start } from "./client.mjs";
    ${list.map((n) => `import r${n} from "./r${n}.mjs";`).join("\n")}
    ${id ? "const album=null;" : 'import album from "./collection.mjs";'}
    start({${list.map((n) => n + ":r" + n).join(",")}},album).catch(err=>{console.error(err);const info=document.createElement("p");info.setAttribute("role","alert");info.textContent="工作台加载失败，请重新打开。";document.body.prepend(info)});`;
  const { outputFiles } = await build({
    stdin: { contents: entry, resolveDir: fileURLToPath(dir) },
    bundle: true,
    write: false,
    platform: "browser",
    target: "es2022",
    format: "iife",
    charset: "utf8",
    legalComments: "none",
    minify: true,
    drop: ["debugger"],
  });
  const source = outputFiles[0].text;
  // Keep the inert first frame intact. Only unpack the local bundle when
  // allowed to run. R1 starts its local compiler worker only on request.
  const script = id
    ? source
    : `(async()=>{try{
    const gz=Uint8Array.from(atob("${gzipSync(source, { level: 9 }).toString("base64")}"),c=>c.charCodeAt(0));
    const code = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    const el=document.createElement("script");
    el.textContent=code;
    document.body.append(el);
    el.remove();
  }catch{document.querySelector(".wb-print").textContent="合辑需要支持 gzip 解压的浏览器。可在说明中打开独立单页。"}})()`;
  const styles =
    css +
    "\n" +
    scoped.join("\n") +
    (overview ? await readFile(new URL("./collection.css", dir), "utf8") : "");
  const style = (
    await transform(styles, { loader: "css", minify: true, charset: "utf8", target: "es2022" })
  ).code;
  const markup = id
    ? `<div class="wb-desk">${offlinePreview(id, items[id])}</div>`
    : overview.preview(items);
  const start = await renderCover(items[id || overview.initial], markup);
  const engine = list.includes(1) ? await (await import("./toolchain/build.mjs")).assets() : "";
  const models =
    process.env.WB_BLENDER === "1" && list.some((n) => n === 2 || n === 6)
      ? await (await import("./blender-assets.mjs")).blenderAssets(list)
      : "";
  const notices = await licenses(list, engine);
  const content = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; img-src data: blob:; media-src data: blob:; font-src data:; worker-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'">
<title>${html(headline(id))}</title><style>${style}</style><template id="wb-notices">${html(notices.join("\n\n"))}</template></head>
<body><main data-build="${createHash("sha256").update(source).update(engine).update(models).digest("hex").slice(0, 18)}" data-layout="${id ? "single" : "collection"}"><div class="case-shell">${start}</div></main>${engine}${models}<script data-editor-source>${script}</script></body></html>`;
  assert.doesNotMatch(
    content,
    /\/home\/|\/data2-HDD|\/tmp\/|pm-attachment:|<script[^>]*src=|\\Users\\|Bearer\s|<iframe|<form[ >]|<object[ >]/i,
  );
  assert.equal(content.match(/<\/script>/gi).length, (engine ? 4 : 1) + (models ? 1 : 0));
  const name = filename(id);
  const bytes = Buffer.byteLength(content);
  const sha256 = createHash("sha256").update(content).digest("hex");
  console.log(name, bytes, sha256.slice(0, 12));
  assert(bytes <= offlineAppLimit, `${name} exceeds ${offlineAppLimit} B`);
  await writeFile(new URL(name, out), content);
  return {
    id,
    name,
    bytes,
    sha256,
    headline: headline(id),
    question: items[id]?.question,
    source: items[id]?.source,
    instruction: items[id]?.instruction,
  };
}
const files = [];
for (const id of args) files.push(await produce(id));
if (!selected.length)
  await writeFile(new URL("manifest.json", out), JSON.stringify(files, null, 2) + "\n");
