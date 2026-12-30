// Only temporary records in a disposable PM are used here.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { withDatabase, withWorkspace } from "../../../scripts/pm/projects-fixture.mjs";
import { catalog, filename, publication } from "./catalog.mjs";
import { readVersion } from "./reader.mjs";
const pm = fileURLToPath(new URL("../../../../project-management-agent-v4/", import.meta.url));
const out = fileURLToPath(
  new URL("../../../artifacts/workbench-project-results/", import.meta.url),
);
const web = pm + "apps/web/dist";
const hash = (b) => createHash("sha256").update(b).digest("hex");
const stand = JSON.parse(readFileSync(out + "standalone.json"));
const proof = { web: hash(readFileSync(web + "/index.html")), results: [] };
mkdirSync(out + "isolated", { recursive: true });
const projectId = "PRJ-001";
async function prepare({ fixture: f, workspace, origin }, meta, i) {
  const taskId = "TASK-00" + (i + 1);
  const link = origin + "/pm/" + workspace + "/projects/" + projectId;
  const post = async (content) =>
    f.command("CreateTaskComment", { content }, { extra: { projectId, targetId: taskId } });
  const prior = await post("```pm-display markdown 原版步骤\n原始说明\n```");
  const record = (await f.request("/api/v1/workspaces/" + workspace + "/entities/" + taskId)).body;
  const data = readFileSync(out + filename(meta.id));
  const sha256 = hash(data);
  assert.equal(stand.tests.filter((t) => t.id === meta.id && t.reset).length, 3);
  assert.equal(stand.build.items[i].sha256, sha256);
  const { upload } = await f.command(
    "StageUpload",
    { contentBase64: data.toString("base64"), fileName: filename(meta.id), mediaType: "text/html" },
    { extra: { projectId } },
  );
  const { artifactVersion: file } = await f.command(
    "RegisterArtifact",
    { uploadId: upload.id, title: meta.headline, kind: "document" },
    { extra: { projectId, expectedVersions: { [upload.id]: upload.version } } },
  );
  assert.equal(file.data.sha256, sha256);
  const prefix = link.slice(origin.length);
  const route = prefix + "/workbench?view=recent&task=" + taskId + "&display=";
  const note =
    meta.id === "TASK-065"
      ? "[原始报告](" + prefix + "/files?tab=files&file=" + file.id + ")"
      : "[原版步骤](" + route + prior.id + "&version=1)";
  const content = publication(meta, { revision: record.data.sourceRevision }, file.id, note);
  const released = await post(content);
  assert.equal(released.version, 1);
  return { meta, url: origin + route + released.id + "&version=1", sha256, scopeId: taskId };
}
await withDatabase(pm, (create) =>
  withWorkspace(
    create,
    pm,
    { pm: web, paseo: web },
    { projects: 1, tasksPerProject: 4 },
    async (state) => {
      const browser = await chromium.launch({
        channel: "chrome",
        chromiumSandbox: true,
        args: ["--no-proxy-server"],
      });
      proof.browser = browser.version();
      try {
        const releases = [];
        for (const [i, meta] of catalog.entries()) releases.push(await prepare(state, meta, i));
        for (const width of [1440, 390]) {
          const context = await browser.newContext({
            viewport: { width, height: width === 390 ? 844 : 900 },
            locale: "zh-CN",
            hasTouch: width === 390,
            reducedMotion: "reduce",
          });
          await context.addCookies([state.cookie]);
          const page = await context.newPage();
          page.setDefaultTimeout(16000);
          const errors = [];
          page.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
          try {
            for (const entry of releases) {
              const key = entry.meta.id + "-" + width;
              const capture = async (stage) =>
                page.screenshot({
                  path: out + "isolated/" + key + "-" + stage + ".png",
                  animations: "disabled",
                });
              proof.results.push(await readVersion(page, { ...entry, capture, width }));
              assert.deepEqual(errors, []);
              console.log("Passed", key);
            }
          } catch (e) {
            console.log(
              "Last visible section",
              (await page.locator("body").innerText()).slice(-460),
              errors,
            );
            await page.screenshot({ path: out + "isolated/failed.png" });
            throw e;
          } finally {
            await context.close();
          }
        }
        assert.equal(hash(readFileSync(web + "/index.html")), proof.web);
        writeFileSync(out + "isolated.json", JSON.stringify(proof, null, 2) + "\n");
      } finally {
        await browser.close();
      }
    },
  ),
);
