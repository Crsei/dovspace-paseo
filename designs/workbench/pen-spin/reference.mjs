// Generate the read-only example batch by actually running the same WASM and
// policy as the HTML. The page never imports these results into a new run.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { isMainThread, Worker, workerData, parentPort } from "node:worker_threads";
import { simulator } from "./physics.mjs";
import { STRIDE, HZ } from "./policy.mjs";
import { createHash } from "node:crypto";
import { availableParallelism } from "node:os";

const here = new URL("./", import.meta.url);
const env = new URL("../../../.plans/pen-spin/", here);
const get = (name) => new Uint8Array(readFileSync(new URL(name, env)));
const params = JSON.parse(readFileSync(new URL("baked/parameters.json", env), "utf8"));
export function signature() {
  const hash = createHash("sha256");
  for (const name of ["physics.mjs", "policy.mjs", "random.mjs"])
    hash.update(readFileSync(new URL(name, here)));
  hash.update(get("baked/parameters.json"));
  hash.update(get("env/mujoco/mujoco.wasm"));
  return hash.digest("hex");
}

async function generate() {
  const n = process.argv.includes("--full") ? 128 : 24;
  const jobs = Array.from({ length: n }, (_, i) =>
    ["base", "early"].map((mode) => ({ seed: 845230 + i, mm: 16, mode })),
  ).flat();
  const results = jobs.map(() => null);
  const started = signature();
  let cursor = 0;
  const pool = Array.from(
    { length: Math.min(6, availableParallelism()) },
    () => new Worker(new URL(import.meta.url), { workerData: { reference: true } }),
  );
  try {
    await Promise.all(
      pool.map(
        (worker) =>
          new Promise((resolve, reject) => {
            let index;
            const next = () => {
              if (cursor >= results.length) {
                resolve();
                return;
              }
              index = cursor++;
              worker.postMessage(jobs[index], []);
            };
            worker.on("message", (result) => {
              if (
                result.seed !== jobs[index].seed ||
                result.mode !== jobs[index].mode ||
                result.warning
              ) {
                reject(Error("Invalid sample"));
                return;
              }
              results[index] = result;
              console.log(result.seed, result.mode, result.turns.toFixed(4), result.reason);
              next();
            });
            worker.on("error", reject);
            worker.on("exit", (code) => {
              if (code) reject(Error("Worker stopped: " + code));
            });
            next();
          }),
      ),
    );
  } finally {
    await Promise.all(pool.map((worker) => worker.terminate()));
  }
  assert.equal(started, signature(), "Inputs changed during the batch");
  for (const total of new Set([24, n])) {
    const records = results.slice(0, total * 2);
    const scores = ["base", "early"].map(
      (mode) => records.filter((r) => r.mode === mode && r.passed).length,
    );
    const a = records.find((r) => r.seed === 845241 && r.mode === "base");
    const b = records.find((r) => r.seed === 845241 && r.mode === "early");
    assert(!a.passed && b.passed);
    assert.deepEqual(a.center, b.center);
    assert.deepEqual(a.eye, b.eye);
    console.log(total, scores);
    writeFileSync(
      new URL("baked/sample-" + total + ".json", env),
      JSON.stringify({ signature: signature(), records }),
    );
  }
}

async function loadPhysics() {
  const { default: load } = await import(new URL("env/mujoco/mujoco.js", env));
  const mj = await load({ wasmBinary: get("env/mujoco/mujoco.wasm") });
  return simulator(mj, get("baked/scene.bin"), get("baked/delta.bin"), params);
}

// Warm-start a slow browser with the first ten seconds of this one example.
// This does not contribute to batch totals. The live run replaces these
// frames from step zero as soon as the local engine starts sending results.
export async function leadIn(sample) {
  const engine = await loadPhysics();
  try {
    const q = new Float32Array((HZ * 10 + 1) * STRIDE);
    const example = sample.records.find((item) => item.seed === 845241 && item.mode === "early");
    for (const block of engine.run({ seed: example.seed, mode: example.mode, mm: example.mm })) {
      if (block.meta) assert.deepEqual(block.meta.eye, example.eye);
      const offset = block.start * STRIDE;
      q.set(block.frames.subarray(0, q.length - offset), offset);
      if (block.end >= HZ * 10) return new Uint8Array(q.buffer);
    }
    throw Error("The initial run did not complete");
  } finally {
    engine.free();
  }
}

if (!isMainThread && workerData?.reference) {
  const engine = await loadPhysics();
  parentPort.on("message", (job) => {
    const runner = engine.run(job);
    let value;
    do value = runner.next();
    while (!value.done);
    parentPort.postMessage(value.value.result, []);
  });
} else if (import.meta.main) await generate();
