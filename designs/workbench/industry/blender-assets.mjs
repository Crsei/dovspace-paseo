import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

import { out } from "./output.mjs";
const read = (name) => readFile(new URL(name, out));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
export async function blenderAssets(list) {
  const models = JSON.parse(await read("blender/manifest.json"));
  assert.deepEqual(models.map((m) => m.config).sort(), ["A", "B", "C", "D"]);
  const assets = [];
  for (const { id, name, label, config, bytes, sha256, scriptHash } of models) {
    if (!list.includes(id)) continue;
    assert.match(name, /^[A-Za-z0-9-]+\.blend$/);
    assert.equal(id, "AB".includes(config) ? 2 : 6);
    const model = await read("blender/" + name);
    assert(model.toString("ascii", 0, 7) === "BLENDER" && model.length === bytes);
    assert.equal(digest(model), sha256);
    const { default: item } = await import(`./r${id}.mjs`);
    const preset = item.init(0);
    item.act(preset, "config", config);
    if (id === 2) item.act(preset, "mode", "worst");
    assert.equal(digest(item.export(preset).text), scriptHash);
    assets.push({
      id,
      name,
      label,
      bytes,
      sha256,
      data: gzipSync(model, { level: 9 }).toString("base64"),
    });
  }

  const payload = JSON.stringify(assets).replaceAll("<", "\\u003c");
  return `<script data-editor-source id="wb-blender" type="application/json">${payload}</script>`;
}
