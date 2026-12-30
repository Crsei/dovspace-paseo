// Pack the already verified album with optional offline downloads. PM uses
// separate, versioned attachments and must keep its original HTML and hash.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { blenderAssets } from "./blender-assets.mjs";

import { out } from "./output.mjs";
const read = (name) => readFile(new URL(name, out));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const album = JSON.parse(await read("manifest.json")).find((item) => item.id === 0);
const app = (await read("index.html")).toString();
assert.equal(digest(app), album.sha256);
assert(app.endsWith("</body></html>"));
const extra = await blenderAssets([2, 6]);
const content = app.includes(extra)
  ? app
  : app.replace("<script data-editor-source>", () => extra + "<script data-editor-source>");
assert(content.includes(extra));
assert.equal(content.match(/id="wb-blender"/g).length, 1);
await writeFile(new URL("index-blender.html", out), content);
console.log("index-blender.html", Buffer.byteLength(content), digest(content));
