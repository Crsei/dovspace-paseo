import test from "node:test";
import assert from "node:assert/strict";
import { animated, defaults, detect, readBatch, samples } from "./r8-pixels.mjs";
import { batchAction, batchExport, boxExport, inspectBatch } from "./r8-batch.mjs";
import { parseCsv } from "./csv.mjs";

const blank = (width = 12, height = 7) => ({
  width,
  height,
  gray: new Uint8Array(width * height).fill(120),
});
test("R8 • gold comparison uses 8-neighbour connectivity, signed differences, inclusive thresholds and area", () => {
  const baseline = blank(),
    part = blank();
  part.gray[0] = 84;
  part.gray[13] = 84;
  part.gray[22] = 205;
  part.gray[23] = 205;
  const settings = { ...defaults, area: 2 };
  const expected = [
    { x: 0, y: 0, w: 2, h: 2, pixels: 2, peak: 36 },
    { x: 10, y: 1, w: 2, h: 1, pixels: 2, peak: 85 },
  ];
  assert.deepEqual(detect(part, settings, baseline).hits, expected);
  assert.deepEqual(detect(part, { ...settings, polarity: "dark" }, baseline).hits, [expected[0]]);
  assert.deepEqual(detect(part, { ...settings, polarity: "light" }, baseline).hits, [expected[1]]);
  assert.equal(detect(part, { ...settings, level: 37 }, baseline).count, 1);
  assert.equal(detect(part, { ...settings, area: 3 }, baseline).count, 0);
  assert.equal(detect(part, settings, blank(12, 8)), null);
  assert.equal(detect({ ...part, originalWidth: 48 }, settings, baseline), null);
});

test("R8 • map grid coordinates back to the source and never wrap across a scanline", () => {
  const part = { ...blank(), originalWidth: 120, originalHeight: 70 };
  const clean = { ...part, gray: part.gray.slice() };
  part.gray[11] = 0;
  part.gray[12] = 0;
  assert.deepEqual(detect(part, { ...defaults, area: 1 }, clean).hits, [
    { x: 110, y: 0, w: 10, h: 10, pixels: 1, peak: 120 },
    { x: 0, y: 10, w: 10, h: 10, pixels: 1, peak: 120 },
  ]);
  const many = blank(60, 60);
  for (let i = 0; i < 60; i += 3) for (let j = 0; j < 60; j += 3) many.gray[i * 60 + j] = 0;
  const result = detect(many, { ...defaults, area: 1 });
  assert.equal(result.count, 400);
  assert.equal(result.hits.length, 48);
});

test("R8 • model reruns preserve manual decisions and notes, CSV resists formula injection", () => {
  const s = { pixel: true, scan: samples() };
  const act = (key, value = "") => batchAction(s, "qa-" + key, String(value));
  const metrics = () => inspectBatch(s.scan);
  assert.equal(metrics().checked, 0);
  assert.equal(metrics().flagged, 3);
  act("accept");
  act("kind", 2);
  act("note", "=1+1");
  act("index", 2);
  act("good");
  assert.equal(metrics().fp, 1);
  assert.equal(metrics().hit, 1);
  act("index", 0);
  act("level", 180);
  assert.equal(metrics().hit, 1);
  act("run");
  assert.equal(metrics().fn, 1);
  assert.equal(metrics().checked, 2);
  assert.equal(metrics().fp, 0);
  const results = parseCsv(batchExport(s.scan).text);
  assert.equal(results.length, 6);
  assert.equal(results[1].at(-1), "'=1+1");
  const box = parseCsv(boxExport(s.scan).text)[1];
  assert.deepEqual(box.slice(3, 9), ["采纳候选", "点蚀", "209", "177", "265", "138"]);
  act("new-rect", [750, 440, 90, 90]);
  act("move", [980, 752]);
  const second = s.scan.items[0].boxes[1];
  assert.deepEqual([second.x, second.y, second.w, second.h], [750, 440, 2, 2]);
  act("w", 100);
  assert.equal(second.w, 2);
  act("remove");
  assert.equal(s.scan.items[0].boxes.length, 1);
});

test("R8 • reject unsupported and animated inputs before changing the batch", async () => {
  const png = Buffer.alloc(40);
  png.write("IHDR", 12);
  png.write("acTL", 24);
  assert(animated(png, false));
  const webp = Buffer.alloc(24);
  webp.write("ANIM", 12);
  assert(animated(webp, true));
  png.write("IDAT", 12);
  assert.equal(animated(png, false), false);
  await assert.rejects(readBatch([new File(["unreadable"], "bad.png")], "parts", {}), /静态图片/);
  await assert.rejects(readBatch(Array(41), "parts", {}), /40/);
});
