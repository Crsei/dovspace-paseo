import load from "@mujoco/mujoco";
import { simulator } from "./physics.mjs";

let engine, active, sequence;
let initialized;

async function initialize({ wasm, scene, delta, params }) {
  const options = {
    instantiateWasm(imports, ready) {
      const instance = new WebAssembly.Instance(wasm, imports);
      ready(instance, wasm);
      return instance.exports;
    },
  };
  engine = simulator(await load(options), scene, delta, params);
}

// Chunks are pulled by the page. A pause stops the solver at a real block
// boundary. An unfinished trial is never included in the denominator.
self.addEventListener("message", async ({ data }) => {
  try {
    if (data.type === "setup") {
      initialized = initialize(data);
      await initialized;
      return;
    }
    await initialized;
    if (data.type === "run") {
      sequence = data.id;
      active = engine.run(data.options);
    }
    if (data.id !== sequence || !active) return;
    const part = active.next();
    if (part.done) {
      active = null;
      self.postMessage({ type: "result", id: sequence, result: part.value.result }, []);
    } else {
      const { frames, ...status } = part.value;
      const chunk = frames.slice();
      self.postMessage({ type: "progress", id: sequence, chunk, ...status }, [chunk.buffer]);
    }
  } catch (err) {
    self.postMessage({ type: "error", message: err.message || String(err) }, []);
  }
});
