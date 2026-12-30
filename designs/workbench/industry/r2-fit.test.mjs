import { test } from "node:test";
import fixture from "./r2.mjs";
import assert from "node:assert/strict";
import {
  assemble,
  fit,
  partsCsv,
  readParts,
  selectModel,
  settingsFor,
  sectionDxf,
} from "./r2-fit.mjs";
import { gripper } from "./r2-r6-scene.mjs";
import { editor, arranged } from "./r2-r6-editor.mjs";

const defaults = settingsFor();
const design = { part: "P-44", width: 4400, tolerance: 20, offset: 20, required: 50 };
const measure = (edits = {}) =>
  assemble(
    arranged(gripper({ inner: 4580, width: 4420, left: 100, right: 60 }), {
      ...editor("right"),
      edits,
    }),
  );

test("a tolerance budget keeps half-hundredth gaps and rejects unknown eccentricity", () => {
  const a = fit(design, defaults.G1),
    b = fit(design, defaults.G2);
  assert.equal(a.clearance, 20);
  assert.equal(a.openingNeeded, 4580);
  assert.equal(b.clearance, 60);
  assert.equal(b.clearance - design.required, 10);
  assert.equal(fit({ ...design, width: 4421 }, defaults.G2).clearance, 49.5);
  assert.equal(selectModel({ ...design, width: 4421 }, defaults).selection, null);
  assert.equal(selectModel({ ...design, width: 4420 }, defaults).selection, "G2");
  assert.equal(selectModel({ ...design, offset: null }, defaults).selection, null);
  assert.equal(selectModel({ ...design, width: 4330 }, defaults).selection, "G1");
});

test("a batch can be loaded, exported and loaded again with unambiguous units", () => {
  const body =
    "part,width_mm,tol_mm,offset_mm,min_gap_mm\n工件甲,43.2,0.2,0.1,0.5\nA_2,44.21,0.2,0.2,0.5\n";
  const parsed = readParts(body);
  assert.deepEqual(parsed[1], { ...design, part: "A_2", width: 4421 });
  assert.deepEqual(readParts(partsCsv(parsed)), parsed);
  for (const bad of [
    body.replace("A_2", "工件甲"),
    body.replace("0.1,", ","),
    body.replace("44.21", "44.219"),
    body.replace("part", "x"),
    body.replace("工件甲", "=x"),
  ])
    assert.throws(() => readParts(bad));
});

test("3D pad envelopes distinguish misalignment, interference and out-of-plane edits", () => {
  const study = measure();
  assert.equal(study.left.gap, 1);
  assert.equal(study.right.gap, 0.6);
  const moved = measure({ piece: { x: 0.8 } });
  assert.equal(moved.left.gap, 1.8);
  assert.equal(moved.right.gap, -0.2);
  assert.match(sectionDxf(moved), /INTERFERENCE/);
  assert.equal(measure({ piece: { z: 20 } }).right.gap, null);
  assert.equal(measure({ piece: { y: 30 } }).left.gap, null);
  assert(measure({ piece: { turn: 3 } }).left.gap < 1);
  assert.equal(measure({ rail: { scale: 1.1 } }).right.gap, 2.89);
  assert.equal(measure({ right: { x: 0.25 } }).right.gap, 0.85);
  const dxf = sectionDxf(study);
  assert.match(dxf, /\$INSUNITS\r\n70\r\n4/);
  assert(dxf.includes("22.9\r\n"));
  assert.match(dxf, /ENDSEC\r\n0\r\nEOF/);
});

test("batch selection retains custom openings and row edits across page switches and reload", () => {
  const s = fixture.init(0);
  const list = Array.from({ length: 12 }, (_, i) => ({ ...design, part: "P" + i }));
  fixture.act(s, "read-parts", partsCsv(list));
  fixture.act(s, "dim-opening-G2", "46.10");
  fixture.act(s, "lot-row", "9");
  fixture.act(s, "dim-width", "44.29");
  fixture.act(s, "lot-row", "0");
  const restored = JSON.parse(JSON.stringify(s));
  fixture.act(restored, "lot-row", "9");
  assert.equal(restored.fitPage, 1);
  assert.equal(restored.width, 4429);
  assert.equal(restored.spec.G2.opening, 4610);
  fixture.act(restored, "fit-pick");
  assert.match(fixture.view(restored).verdict, /G2.*0\.505 mm.*达标/);
  const exported = fixture.outputs(restored)[1].text;
  assert.equal(readParts(exported)[9].width, 4429);
  fixture.act(restored, "read-parts", exported.replace("P0", "P1"));
  assert.equal(fixture.outputs(restored)[1].text, exported);
  assert.match(restored.fitError, /重复/);
});

test("filters keep source indices, page count and export coverage distinct", () => {
  const s = fixture.init(0);
  const list = Array.from({ length: 64 }, (_, i) => ({
    ...design,
    part: "Frame" + String(i).padStart(2, "0"),
    width: i % 2 ? 4500 : 4200,
  }));
  fixture.act(s, "read-parts", partsCsv(list));
  fixture.act(s, "lot-only");
  fixture.act(s, "lot-jump", "9999");
  assert.equal(s.fitPage, 4);
  assert.match(fixture.view(s).html, /Frame63/);
  fixture.act(s, "lot-filter", "frame5");
  fixture.act(s, "lot-row", "51");
  assert.equal(s.index, 51);
  assert.equal(s.fitPage, 0);
  const view = fixture.view(s);
  assert.match(view.html, /筛选出 5 件/);
  assert.doesNotMatch(view.html, /Frame52/);
  fixture.act(s, "lot-filter", '"><script>');
  assert.doesNotMatch(fixture.view(s).html, /<script>/);
  assert.equal(readParts(fixture.outputs(s)[1].text).length, 64);
});
