// A dedicated worker owns both Wasm instances. Only plain files, compiler output
// and test results cross the boundary. Never evaluate user code in the page or
// in the worker's own JS runtime.
import { build, initialize } from "esbuild-wasm";
import {
  newQuickJSWASMModuleFromVariant,
  newVariant,
  shouldInterruptAfterDeadline,
} from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-wasmfile-release-sync";
import { strToU8, strFromU8, unzipSync, zipSync } from "fflate";
import { sha256 } from "@noble/hashes/sha2.js";

let compiler;
async function tools({ esbuild, quickjs }) {
  const [module, vm] = await Promise.all([
    WebAssembly.compile(esbuild),
    newQuickJSWASMModuleFromVariant(
      newVariant(variant, { wasmBinary: quickjs.buffer, wasmLocation: "embedded.wasm" }),
    ),
  ]);
  await initialize({ wasmModule: module, worker: false });
  return vm;
}
function resolveFile(path, importer, files) {
  if (path === "node:fs" || path === "fs") return { path, external: true };
  if (importer && !path.startsWith("."))
    return { errors: [{ text: "仅支持同一工程的相对路径和 node:fs。缺少模块 " + path }] };
  const parts = importer.split("/").slice(0, -1);
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!parts.length) return { errors: [{ text: "导入路径超出工程。" }] };
      parts.pop();
    } else parts.push(part);
  }
  const candidate = parts.join("/");
  for (const ext of ["", ".ts", ".js", ".mjs", ".json", "/index.ts", "/index.js"]) {
    if (files.has(candidate + ext)) return { path: candidate + ext, namespace: "work" };
  }
  return { errors: [{ text: "未找到 " + path }] };
}

async function compile(job) {
  const files = new Map(job.files.map((f) => [f.name, f.text]));
  const result = await build({
    entryPoints: [job.entry],
    format: "cjs",
    platform: "node",
    target: "es2020",
    bundle: true,
    write: false,
    metafile: true,
    outfile: "report.cjs",
    charset: "utf8",
    minify: job.minify,
    logLevel: "silent",
    plugins: [
      {
        name: "workspace",
        setup(builder) {
          builder.onResolve({ filter: /.*/ }, ({ path, importer }) =>
            resolveFile(path, importer, files),
          );
          builder.onLoad({ filter: /.*/, namespace: "work" }, ({ path }) => {
            const ext = path.split(".").pop();
            return {
              contents: files.get(path),
              loader: { ts: "ts", json: "json", js: "js", mjs: "js", cjs: "js" }[ext] ?? "text",
            };
          });
        },
      },
    ],
  });
  return {
    code: result.outputFiles[0].text,
    inputs: Object.keys(result.metafile.inputs).map((name) => name.replace(/^work:/, "")),
    warnings: result.warnings.map((item) => item.text),
  };
}

// This prelude runs *inside QuickJS*, with no host bindings. The archive has
// already been decompressed into a fresh, read-only virtual file set.
function execute(vm, code, resources, test) {
  const prelude = `(function() {
    const files=JSON.parse(${JSON.stringify(JSON.stringify(resources))});
    const stdout=[], stderr=[];
    let size=0;
    const emit=(out,args)=>{
      const value=args.map(x=>typeof x==="string"?x:JSON.stringify(x)).join(" ");
      size+=value.length+1;
      if(size>16000)throw Error("输出超过 16000 字符");
      out.push(value);
    };
    const console={log:(...args)=>emit(stdout,args),error:(...args)=>emit(stderr,args),warn:(...args)=>emit(stderr,args)};
    const process={argv:["node","report.cjs",${JSON.stringify(test.arg)}],exitCode:0};
    const fs={readFileSync(name,encoding){
      name=String(name).replace(/^\\.\\//,"");
      if(encoding!=="utf-8"&&encoding!=="utf8")throw Error("请指定 utf8 读取文本");
      if(!Object.hasOwn(files,name)){
        const e=Error("ENOENT "+name);e.code="ENOENT";throw e;
      }
      return files[name];
    }};
    const require=name=>{
      if(name==="node:fs"||name==="fs")return fs;
      throw Error("未提供模块 "+name);
    };
    const module={exports:{}},exports=module.exports;
    try{(function(){\n${code}\n})();}
    catch(e){process.exitCode=1;emit(stderr,[String(e)])}
    return JSON.stringify({exit:Number(process.exitCode),out:stdout.join("\\n"),err:stderr.join("\\n")});
  })()`;
  const start = performance.now();
  try {
    const result = JSON.parse(
      vm.evalCode(prelude, {
        memoryLimitBytes: 32 * 1024 * 1024,
        maxStackSizeBytes: 512 * 1024,
        shouldInterrupt: shouldInterruptAfterDeadline(Date.now() + 500),
      }),
    );
    const passed = result.exit === test.exit && result.out === test.out && result.err === test.err;
    return { ...test, actual: result, passed, ms: performance.now() - start };
  } catch (error) {
    return {
      ...test,
      actual: { exit: -1, out: "", err: String(error?.message || error).slice(0, 250) },
      passed: false,
      ms: performance.now() - start,
    };
  }
}

// In an opaque-origin Blob worker, WebCrypto's subtle API can be absent.
function sha(bytes) {
  const digest = sha256(bytes);
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}
function send(step) {
  self.postMessage({ step }, []);
}
async function run(job, vm) {
  const start = performance.now();
  send(1);
  const { code, inputs, warnings } = await compile(job);
  send(2);
  const base = Object.fromEntries(job.files.map((f) => [f.name, f.text]));
  const local = job.tests.map((test) => execute(vm, code, base, test));
  const data = Object.create(null);
  data["report.cjs"] = strToU8(code);
  for (const f of job.files) if (f.pack) data[f.name] = strToU8(f.text);
  const zip = zipSync(data, { level: 5, mtime: new Date(2000, 0, 1) });
  // Test exactly the generated package, independently of the source directory.
  const extracted = unzipSync(zip);
  const digest = sha(zip);
  const manifest = [];
  for (const [path, contents] of Object.entries(extracted)) {
    manifest.push({ path, bytes: contents.byteLength, digest: sha(contents) });
  }
  send(3);
  const files = Object.fromEntries(
    Object.entries(extracted).map(([name, bytes]) => [name, strFromU8(bytes)]),
  );
  const tests = job.tests.map((test) => execute(vm, files["report.cjs"], files, test));
  self.postMessage(
    {
      result: {
        local,
        tests,
        inputs,
        warnings,
        digest,
        manifest,
        code,
        ms: performance.now() - start,
      },
      zip,
    },
    [zip.buffer],
  );
}

self.addEventListener("message", async ({ data }) => {
  try {
    compiler ??= tools(data.engines);
    await run(data.job, await compiler);
  } catch (error) {
    const primary = error.errors?.[0];
    const pos = primary?.location;
    const message = String(primary?.text ?? error?.message ?? error).slice(0, 500);
    self.postMessage(
      {
        error: {
          message,
          file: pos?.file?.replace(/^work:/, "") || "",
          line: pos?.line || 0,
          column: pos?.column || 0,
        },
      },
      [],
    );
  }
});
