import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync, strFromU8, strToU8, unzipSync } from "fflate";
import { bundleFiles, bytes64, decodeProject, encodeProject, modelFile } from "./work-file.mjs";

test("drafts and named snapshots round trip both below and above the compression threshold", () => {
  assert.equal(decodeProject(""), undefined);
  for (const n of [1, 20000]) {
    const data = {
      id: 5,
      saved: [[5, { source: "符号 $x$。\n".repeat(n) }]],
      versions: [[5, [{ title: "一号" }]]],
    };
    const packed = encodeProject(data);
    assert.equal(packed.startsWith("gz1:"), n > 1);
    assert.deepEqual(decodeProject(packed), data);
  }
  assert.throws(() => decodeProject("gz1:AAA="), /存档/);
  assert.throws(() => encodeProject({ s: "x".repeat(16 * 1024 * 1024) }), /大/);
});
test("ZIP contains useful files with stable names and byte-exact contents", () => {
  const archive = bundleFiles([
    { name: "review.tex", text: "第一节\n" },
    { name: "unnamed.txt", text: "" },
    { name: "tests.zip", bytes: Uint8Array.of(4, 3, 2) },
  ]);
  const files = unzipSync(archive);
  assert.deepEqual(Object.keys(files), ["review.tex", "tests.zip"]);
  assert.equal(strFromU8(files["review.tex"]), "第一节\n");
  assert.deepEqual([...files["tests.zip"]], [4, 3, 2]);
  assert.throws(() => bundleFiles([{ name: "../sample.txt", text: "?" }]), /名称/);
  assert.throws(
    () =>
      bundleFiles([
        { name: "sample.txt", text: "a" },
        { name: "sample.txt", text: "b" },
      ]),
    /名称/,
  );
});
test("only complete embedded Blender models are offered", () => {
  const data = bytes64(gzipSync(strToU8("BLENDER-v405")));
  const item = { data, bytes: 12, name: "SCARA.blend" };
  assert.equal(strFromU8(modelFile(item).bytes), "BLENDER-v405");
  assert.throws(() => modelFile({ ...item, bytes: 13 }), /不完整/);
});
