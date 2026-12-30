// Re-create both packages in temporary directories. Only --write replaces the captured evidence.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const snapshot = new URL("r1-data.json", import.meta.url);
const esbuild = fileURLToPath(new URL("../../../node_modules/.bin/esbuild", import.meta.url));
const code = `import { readFileSync } from "node:fs";
const quantity: number = Number(process.argv[2]);
const path = "templates/zh.json";
try {
  const template = JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
  console.log(template.name + " · " + quantity + " " + template.unit);
} catch (error) {
  console.error(error.code, path);
  process.exitCode = 1;
}
`;
const template = '{"name":"巡检报告","unit":"项完成"}\n';
const command = ["report.mjs", "12"];
const expected = "巡检报告 · 12 项完成";
const required = ["report.mjs", "templates/zh.json"];

function hash(content) {
  return createHash("sha256").update(content).digest("hex");
}

function run(cwd, name, args, status = 0) {
  const bin = { node: process.execPath, esbuild }[name] ?? name;
  const result = spawnSync(bin, args, {
    cwd,
    env: { PATH: process.env.PATH, LC_ALL: "C", TZ: "UTC" },
    encoding: "utf8",
    timeout: 10000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, status, result.stderr);
  return {
    cmd: [name, ...args].join(" "),
    exit: result.status,
    out: result.stdout.trim(),
    err: result.stderr.trim(),
  };
}

function capture(dir, id) {
  const target = join(dir, id);
  const source = join(target, "source");
  const client = join(target, "client");
  const contents = id === "A" ? required.slice(0, 1) : required;
  const archive = "../report-" + id + ".tar";
  mkdirSync(join(source, "templates"), { recursive: true });
  mkdirSync(client);
  writeFileSync(join(source, "report.ts"), code);
  writeFileSync(join(source, required[1]), template);
  const compile = run(source, "esbuild", [
    "report.ts",
    "--platform=node",
    "--format=esm",
    "--target=node22",
    "--outfile=report.mjs",
    "--log-level=error",
  ]);
  const test = run(source, "node", command);
  assert.equal(test.out, expected);
  const pack = run(source, "tar", [
    "--format=ustar",
    "--mtime=@0",
    "--owner=0",
    "--group=0",
    "--mode=0644",
    "-cf",
    archive,
    ...contents,
  ]);
  const bytes = readFileSync(join(source, archive));
  const entries = run(source, "tar", ["-tf", archive]).out.split("\n");
  assert.deepEqual(entries, contents);
  assert.deepEqual(readdirSync(client), []);
  const unpack = run(client, "tar", ["-xf", archive]);
  const files = entries.map((path) => {
    const data = readFileSync(join(client, path));
    assert.deepEqual(data, readFileSync(join(source, path)));
    return { path, bytes: data.length, sha256: hash(data) };
  });
  const digest = hash(bytes);
  const launch = run(client, "node", command, id === "A" ? 1 : 0);
  assert.equal(launch.out, id === "A" ? "" : expected);
  assert.equal(launch.err, id === "A" ? "ENOENT templates/zh.json" : "");
  return {
    id,
    sourceId: hash(JSON.stringify({ code, template, contents })),
    digest,
    size: bytes.length,
    files,
    compile,
    test,
    pack,
    unpack,
    launch: { ...launch, packageId: digest },
  };
}

const dir = mkdtempSync(join(tmpdir(), "report-tool-"));
try {
  const result = {
    required,
    expected,
    template,
    code,
    builds: [capture(dir, "A"), capture(dir, "B")],
  };
  const versions = {
    node: process.version,
    esbuild: run(dir, "esbuild", ["--version"]).out,
    tar: run(dir, "tar", ["--version"]).out.split("\n")[0],
  };
  if (process.argv[2] === "--write") {
    writeFileSync(snapshot, JSON.stringify({ versions, ...result }, null, 2) + "\n");
  } else {
    const saved = JSON.parse(readFileSync(snapshot, "utf8"));
    delete saved.versions;
    assert.deepEqual(result, saved);
  }
  process.stdout.write(
    JSON.stringify({
      versions,
      builds: result.builds.map((b) => [
        b.id,
        b.digest,
        b.launch.exit,
        b.launch.out || b.launch.err,
      ]),
    }) + "\n",
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
