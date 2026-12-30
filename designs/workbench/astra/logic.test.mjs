import assert from "node:assert/strict";
import test from "node:test";
import { sample, split, checkBill } from "./bill.mjs";

test("the two different rounding defects stay reproducible", () => {
  assert.deepEqual(
    [1, 2, 3].map((r) => split(sample(), r).delta),
    [-1, 1, 0],
  );
  assert.deepEqual(
    [1, 2, 3].map((r) => checkBill(r).filter((c) => !c.pass).length),
    [1, 1, 0],
  );
});
test("editing shares cannot lose a cent or charge an absent participant", () => {
  for (let mask = 1; mask <= 7; mask++) {
    const who = [0, 1, 2].filter((p) => mask & (1 << p));
    for (let n = 1; n <= 100; n++) {
      const { delta, parts } = split([{ name: "A", price: (n / 100).toFixed(2), who }], 3);
      assert.equal(delta, 0);
      parts.forEach((part, i) => {
        if (!who.includes(i)) assert.equal(part, 0);
      });
    }
  }
  for (const price of ["0", "1e4", "3.234", "-1", ""])
    assert.equal(split([{ name: "A", price, who: [1] }], 3).invalid, 0);
});
import { createGame, rotate, fire, checkGame } from "./game.mjs";
test("the two full puzzles need real rotations and allow no score farming in round three", () => {
  for (let level = 0; level < 2; level++) {
    const g = createGame(3, false, level);
    fire(g);
    assert.equal(g.score, 0);
    for (let i = 0; i < g.mirrors.length; i++) rotate(g, i);
    fire(g);
    fire(g);
    assert.equal(g.score, 1);
    assert.equal(g.shots, 3);
  }
  assert.deepEqual(
    [1, 2, 3].map((r) => checkGame(r).filter((c) => !c.pass).length),
    [0, 1, 0],
  );
});
import { baseline, encode, merge, rankedReturns } from "./journal.mjs";
import { loadRounds } from "./rounds.mjs";
import { readFileSync } from "node:fs";
const history = JSON.parse(
  readFileSync(new URL("../../../docs/qa-evidence/r121/receipt.json", import.meta.url)),
);
const groups = loadRounds(history);
test("one return for two failed checks and no invented verdict for an untested candidate", () => {
  assert.deepEqual(rankedReturns(baseline(groups)), [
    ["金额分摊", 2],
    ["关卡计分", 1],
    ["日期边界", 1],
  ]);
  assert.equal(groups[2][1].verdict, "");
  assert.equal(groups[2][2].checks.filter((c) => !c.pass).length, 2);
});
test("local imports are version-bound, additive and unable to manufacture historic QA", () => {
  const one = {
    flow: 0,
    index: 1,
    id: "111122223333",
    at: 123,
    kind: "本地审查",
    area: "金额分摊",
    verdict: "退回",
    reason: "不符",
  };
  const text = encode([one], "v1");
  assert.deepEqual(merge(text, "v1", groups, [one]), [one]);
  assert.throws(() => merge(text, "v2", groups, [one]));
  for (const bad of [
    { kind: "历史核查" },
    { flow: 8 },
    { reason: "" },
    { area: "<script>" },
    { index: null },
  ])
    assert.throws(() => merge(encode([one, { ...one, ...bad }], "v1"), "v1", groups, []));
});
