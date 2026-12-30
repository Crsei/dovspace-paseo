import assert from "node:assert/strict";
import { test } from "node:test";
import arm from "./r6.mjs";
import {
  profile,
  readTrajectory,
  solve,
  inspectMotion,
  scanSpeeds,
  trajectoryCsv,
  rawMotion,
  step,
} from "./r6-solver.mjs";

const path = "ms,x_mm,y_mm,z_mm\n0,90,70,50\n100,90,70,60\n200,90,70,70";
const feedback =
  "ms,x_mm,y_mm,z_mm,measured_x_mm,measured_y_mm,measured_z_mm\n0,90,70,50,90,70,50\n5,90,70,51,90,70,50\n10,90,70,52,90,70,50\n15,90,70,53,90,70,51\n20,90,70,54,90,70,54";
test("measured CSV connects exact rows and groups consecutive failures", () => {
  const input = readTrajectory(feedback);
  const rows = rawMotion(input);
  const a = inspectMotion(rows, profile());
  assert.equal(rows.length, 5);
  assert.equal(a.peak.error, 2);
  assert.equal(a.peak.time, 10);
  assert.equal(a.speed.value, 200);
  assert.equal(a.accel.value, 0);
  assert.deepEqual(
    a.failures.map((e) => [e.reason, e.from, e.to, e.at]),
    [["error", 10, 15, 10]],
  );
  assert.equal(a.passed, false);
  assert.equal(
    a.peak.error,
    inspectMotion(rawMotion(readTrajectory(trajectoryCsv(rows))), profile()).peak.error,
  );
});
test("invalid frames, missing feedback and unreachable segments fail before replacing the previous run", () => {
  for (const bad of [
    feedback.replace("5,90", "6,90"),
    feedback.replace("5,90", "10,90"),
    feedback.replace("90,70,51", "90,70,"),
    feedback.replace("90,70,51", "260,70,1"),
    path.replace("100,90", "100,NaN"),
    path.replace("100,90,70", "100,-90,-70"),
  ])
    assert.throws(() => readTrajectory(bad));
});
test("a 100 mm/s vertical ramp converges to an analytic first-order 100 × 0.002 mm lag", () => {
  const data = readTrajectory(path),
    p = { ...profile(), tau: 2 };
  const rows = solve(data, p);
  assert.equal(rows.length, 41);
  assert.equal(rows.at(-1).time, 200);
  assert.equal(rows.at(-1).reference.tcp[2], 70);
  assert(Math.abs(rows.at(-1).measured.tcp[2] - 69.8) < 1e-6);
  const ideal = inspectMotion(solve(data, { ...p, tau: 0 }), p);
  assert.equal(ideal.peak.error, 0);
  assert.equal(ideal.speed.value, 100);
  assert.equal(ideal.accel.value, 0);
  assert.equal(ideal.passed, true);
  const halfSpeed = inspectMotion(solve(data, { ...p, speed: 50 }), p);
  assert.equal(halfSpeed.duration, 400);
  assert.equal(halfSpeed.speed.value, 50);
  assert(Math.abs(halfSpeed.peak.error - 0.1) < 1e-6);
});
test("a scan returns measured constraints for each candidate and identifies the fastest admissible cycle", () => {
  const data = readTrajectory(path);
  const p = {
    ...profile(),
    tau: 2,
    slow: 50,
    fast: 150,
    count: 5,
    speedLimit: 105,
    cycleLimit: 300,
    errorLimit: 0.35,
  };
  const scan = scanSpeeds(data, p);
  assert.equal(scan.rows.length, 5);
  assert.equal(scan.passed, 2);
  assert.equal(scan.best.speed, 100);
  assert.equal(scan.best.effective, 100);
  assert.equal(scan.rows[4].effective, 148.148);
  assert.match(scan.rows[0].reason, /节拍/);
  assert.match(scan.rows[4].reason, /速度/);
  assert(scan.rows.every((r) => r.duration % step === 0));
  assert.equal(scanSpeeds(data, { ...p, cycleLimit: 60 }).best, null);
});

test("reassess an unmodified station trace against user limits and restore its original comparison", () => {
  const s = arm.init(0);
  const preset = arm.view(s).verdict;
  arm.act(s, "lab-errorLimit", "2");
  assert.match(arm.view(s).html, /虚线半径 2 mm/);
  assert.match(arm.view(s).verdict, /四项满足/);
  arm.act(s, "lab-speedLimit", "10");
  assert.match(arm.view(s).verdict, /速度超限/);
  arm.act(s, "lab-speedLimit", "900");
  arm.act(s, "lab-errorLimit", "1");
  assert.equal(arm.view(s).verdict, preset);
});

test("stop and restore a partial scan without mixing edited geometry into a speed comparison", () => {
  const s = arm.init(0);
  arm.act(s, "lab-load", path);
  arm.act(s, "lab-scan");
  arm.act(s, "tick");
  arm.act(s, "lab-pause");
  const restored = JSON.parse(JSON.stringify(s));
  assert.equal(restored.playing, false);
  assert.equal(restored.lab.scan.rows.length, 1);
  arm.act(restored, "lab-pause");
  arm.act(restored, "tick");
  arm.act(restored, "lab-stop");
  const csv = arm.outputs(restored).find((o) => o.name === "scara-scan.csv");
  assert.equal(csv.text.trim().split(/\r?\n/).length, 3);
  assert.match(arm.view(restored).html, /已停止 · 2 \/ 11/);
  arm.act(restored, "joint-j1", "60");
  assert.match(arm.view(restored).html, /还原几何变换再回放/);
  arm.act(restored, "lab-row", "0");
  assert.equal(restored.lab.params.speed, 100);
  arm.act(restored, "restore-scene");
  arm.act(restored, "lab-row", "0");
  assert.equal(restored.lab.params.speed, 75);
  arm.act(restored, "lab-tau", "5");
  assert.equal(restored.lab.scan, null);
  arm.act(restored, "lab-load", path.replace("90", "275"));
  assert.equal(restored.lab.csv, path);
  assert.match(restored.lab.error, /超出/);
});
test("a reloaded scan preserves points exactly at the annular reach boundaries", () => {
  for (const r of [10, 246]) {
    const xy = r / Math.sqrt(2);
    const data = readTrajectory(`ms,x_mm,y_mm,z_mm\n0,${xy},${xy},20\n20,${xy},${xy},40`);
    const normalized = readTrajectory(trajectoryCsv(solve(data, profile())));
    assert.equal(normalized.targets.length, 5);
  }
});
