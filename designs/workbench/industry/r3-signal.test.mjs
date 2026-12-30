import assert from "node:assert/strict";
import { test } from "node:test";
import { eventAction, position, section } from "./r3-events.mjs";
import { envelope, measureRange, readScope, scan, scopeCsv } from "./r3-signal.mjs";

const source =
  "time_us,TP3_V,M1,L1,J1\n0,3.3,0,0,0\n250,3,1,0,0\n500,2.875,1,1,1\n750,2.91,1,1,1\n1000,3.1,0,0,1\n1250,3.2,0,0,0\n1500,2.7,0,0,0\n";
test("normalize voltage and fractional sample intervals; flag a trailing partial outage", () => {
  const trace = readScope(source);
  assert.equal(trace.dt, 0.25);
  const { events, low, dark, exposed, lit } = scan(trace.points, 3000, 1);
  assert.equal(low, 2);
  assert.equal(dark, 1);
  assert.equal(exposed, 3);
  assert.equal(lit, 2);
  assert.deepEqual(
    events.map((row) => [row.kind, row.start, row.end, row.duration, row.min, row.partial]),
    [
      ["low", 0.5, 1, 0.5, 2875, false],
      ["dark", 1, 1.25, 0.25, 3100, false],
      ["low", 1.5, null, 0, 2700, true],
    ],
  );
  assert.equal(scan(trace.points, 3000, 2).events.length, 1);
  assert.equal(scan(trace.points, 2700, 1).low, 0);
  assert.equal(scan(trace.points, 3001, 1).events[0].start, 0.25);
  assert.deepEqual(readScope(scopeCsv(trace.points)), trace);
});

test("strictly reject duplicate times, missing samples and invalid levels", () => {
  for (const text of [
    source.replace("500,", "250,"),
    source.replace("500,", "525,"),
    source.replace("2.91", ""),
    source.replace("1,1,1", "1,1,2"),
    source.replace("TP3_V", "guess"),
  ])
    assert.throws(() => readScope(text));
});
test("missing digital channels do not pass a coverage check; RMS is computed on uncompressed input", () => {
  const a = readScope("s,V\n0.001,3\n0.002,4");
  assert.equal(a.dt, 1);
  assert.equal(a.digital, false);
  assert.equal(scan(a.points, 3000, 1).exposed, null);
  assert.deepEqual(measureRange(a.points), {
    min: 3000,
    max: 4000,
    mean: 3500,
    rms: Math.sqrt(12500000),
    span: 1000,
  });
  assert.deepEqual(readScope(scopeCsv(a.points)), a);
});
test("keep a single-sample dip and overshoot even on long records", () => {
  const samples = Array.from({ length: 20001 }, (_, i) => ({
    t: i,
    rail: { 804: 2910, 805: 3600 }[i] ?? 3300,
  }));
  const drawn = envelope(samples);
  assert(drawn.length < 3000);
  assert(drawn.some((r) => r.t === 804));
  assert(drawn.some((r) => r.t === 805));
  assert.equal(scan(samples, 3000, 1).events[0].start, 804);
});

test("a one-nanosecond time base near the 24 h limit retains exact event rows and two cursor positions", () => {
  const samples = Array.from({ length: 8192 }, (_, i) =>
    [(86399999990000 + i) / 1e6, { 6553: 2999.999, 6554: 2800 }[i] ?? 3000].join(","),
  );
  const trace = readScope(["ms,TP3_mV", ...samples].join("\n"));
  const { points } = trace;
  assert.equal(trace.dt, 0.000001);
  const s = { minWidth: 1, trigger: 3000, off: [], zoom: null };
  eventAction(s, points, "event", "0");
  assert.equal(position(points, s.t), 6554);
  assert.equal(position(points, s.mark), 6553);
  assert.equal(section(points, s).length, 2);
  assert.equal(scan(points, 3000, 1).events[0].duration, 0.000002);
  assert.deepEqual(readScope(scopeCsv(points)), trace);
});
