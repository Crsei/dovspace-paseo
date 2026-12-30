// Optional isolated QA. Constrain model output to a comparator and a list
// of dates. Never execute generated source, CLI arguments or model-proposed paths.
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

export async function verifiedRunPair({
  f,
  revision,
  html,
  csv,
  models,
  taskId,
  projectId,
  folder,
}) {
  assert.deepEqual(models.qa.expected, ["2024-02-29", "2024-03-01"]);
  const directory = path.join(path.dirname(f.coreRoot), "checks-" + randomUUID());
  mkdirSync(path.join(directory, "deploy"), { recursive: true });
  const buildSha256 = createHash("sha256").update(html).digest("hex");
  writeFileSync(path.join(directory, "deploy/weekly.html"), html);
  writeFileSync(path.join(directory, "weekly.csv"), csv);
  writeFileSync(path.join(directory, "expected.json"), JSON.stringify(models.qa.expected));
  writeFileSync(
    path.join(directory, "boundary.test.mjs"),
    [
      "import test from 'node:test';import assert from 'node:assert/strict';",
      "import { readFileSync } from 'node:fs'; import { createHash } from 'node:crypto';",
      "test('exact build and inclusive end date',()=>{",
      "assert.equal(createHash('sha256').update(readFileSync('deploy/weekly.html')).digest('hex'), process.env.BUILD);",
      "assert.deepEqual(readFileSync('weekly.csv','utf8').split('\\n').map(line=>line.split(',')[0]),JSON.parse(readFileSync('expected.json','utf8')));",
      "});",
    ].join("\n"),
  );
  const result = spawnSync(process.execPath, ["--test", "boundary.test.mjs"], {
    cwd: directory,
    env: { BUILD: buildSha256 },
    timeout: 18000,
  });
  assert.ok([0, 1].includes(result.status));
  if (result.status === 1) assert.match(result.stdout.toString(), /ERR_ASSERTION/);
  const writer = await f.member("复核记录员");
  await f.command("SetWorkspaceMember", {
    userId: writer.user.id,
    capabilities: ["domain.read", "delivery.write"],
    projectIds: [projectId],
  });
  const hostId = "weekly-test";
  const prior = { ...process.env };
  async function record(model, tests, agentId) {
    const runId = randomUUID();
    const body = {
      hostId,
      agentId,
      runId,
      revision,
      tests,
      paseoWorkspaceId: "isolated-weekly",
      finishedAt: new Date().toISOString(),
      outcome: "completed",
      branch: null,
      commit: null,
      changedFiles: 1,
      pullRequest: null,
    };
    const sent = await f.request(
      `/api/v1/workspaces/${f.workspaceId}/projects/${projectId}/tasks/${taskId}/paseo-runs`,
      { cookie: writer.cookie, method: "POST", body },
    );
    assert.equal(sent.status, 201, JSON.stringify(sent.body.error));
    return { model, runId };
  }
  try {
    process.env.DOVSPACE_PASEO_WRITER_ID = writer.user.id;
    process.env.DOVSPACE_PASEO_HOST_ID = hostId;
    const author = await record(models.dev.model, [], "weekly-developer");
    const verifier = await record(
      models.qa.model,
      [{ command: "node --test", exitCode: result.status }],
      "weekly-checker",
    );
    const review = {
      author,
      verifier,
      claim: models.dev.claim,
      buildSha256,
      files: ["deploy/weekly.html"],
    };
    writeFileSync(
      path.join(folder, result.status ? "regression.json" : "fixed.json"),
      JSON.stringify(
        {
          review,
          actual: csv.split("\n").map((line) => line.split(",")[0]),
          expected: models.qa.expected,
          command: "node --test",
          exitCode: result.status,
        },
        null,
        2,
      ) + "\n",
    );
    return review;
  } finally {
    for (const key of ["DOVSPACE_PASEO_WRITER_ID", "DOVSPACE_PASEO_HOST_ID"]) {
      if (prior[key] === undefined) delete process.env[key];
      else process.env[key] = prior[key];
    }
  }
}
