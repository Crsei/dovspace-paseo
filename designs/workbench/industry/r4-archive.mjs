// Pass the local AI-All-Round-Bench checkout, then --write to refresh the public summary.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const path = "archives/decathlon/GPT/6.1Sol/数字电路仿真器加速";
const resultPath = path + "/grading/codex/performance/result.json";
const archive = new URL("r4-data.json", import.meta.url);
const dir = process.argv[2];
assert.ok(dir, "Pass the local AI-All-Round-Bench directory.");
const file = readFileSync(join(dir, resultPath));
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sha256 = digest(file);
assert.equal(sha256, "04cd78ceacf49b155891e29aad2f5626d82a098cce107ddf4dbb8c5abb2c964a");
const record = JSON.parse(file);
const data = record.metrics;
const submission = digest(readFileSync(join(dir, path, "submission", "solution.cpp")));
assert.equal(data.submission_sha256.toLowerCase(), submission);
assert.equal(record.complete, true);
assert.equal(data.per_input.length, 9);
assert.equal(data.correctness_passed, 7);
assert.equal(data.correctness_total, 7);
const rows = data.per_input.map(
  ({ case: id, family, R_i_ms: baseline, C_i_ms: time, status, s_i: ratio }) => {
    assert.equal(status, "PASS");
    assert.ok(Math.abs(baseline / time - ratio) < 0.00001);
    return { id, family, baseline, time, status };
  },
);
const license = readFileSync(join(dir, "LICENSE"), "utf8").trim().replaceAll("\r\n", "\n");
const summary = { resultPath, sha256, submission, rows, license };
if (process.argv[3] === "--write") writeFileSync(archive, JSON.stringify(summary, null, 2) + "\n");
else assert.deepEqual(JSON.parse(readFileSync(archive, "utf8")), summary);
process.stdout.write(`Verified ${rows.length} timing pairs and source SHA-256 ${submission}\n`);
