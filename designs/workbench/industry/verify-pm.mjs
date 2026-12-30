// Exercise all eleven in-place upgrades on a temporary task. Re-use only
// the Web distribution, never the operator's session, workspace or database.
import { offlineAppLimit } from "../offline-app-limit.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { withDatabase, withWorkspace } from "../../../scripts/pm/projects-fixture.mjs";
import { downloadUrl, publication, workbenchUrl } from "./publication.mjs";
import { inspectCover, openPreview, readRelease, waitForReader } from "./reader.mjs";
import { checkAppResults, checkPersisted, clearFixture, resetFixture } from "./host-journey.mjs";

const repo = fileURLToPath(new URL("../../../../project-management-agent-v4/", import.meta.url));
import { out as directory } from "./output.mjs";
const out = fileURLToPath(directory);
const web = process.env.PM_FLOW_WEB ? resolve(process.env.PM_FLOW_WEB) : repo + "apps/web/dist";
const embedded = process.env.WB_PASEO ? resolve(process.env.WB_PASEO) : null;
const lane = embedded ? "embedded" : "isolated";
const hash = (b) => createHash("sha256").update(b).digest("hex");
const json = (file) => JSON.parse(readFileSync(out + file + ".json"));
const files = json("manifest");
const models = process.env.WB_BLENDER === "1" ? json("blender/manifest") : [];
const stand = json("standalone");
const album = json("album");
const evidence = { web: hash(readFileSync(web + "/index.html")), results: [] };
evidence.models = models.map((m) => m.sha256);
const checkpoint = out + lane + "/progress.json";
const widths = [390, 1440];
const projectId = "PRJ-001",
  task = "TASK-001";
mkdirSync(out + lane, { recursive: true });

function checkBuild(entry) {
  const { id, sha256, bytes, name } = entry;
  const data = readFileSync(out + name);
  assert.equal(hash(data), sha256);
  assert.equal(bytes, data.length);
  assert(bytes <= offlineAppLimit);
  if (id)
    assert.equal(
      stand.results.filter((r) => r.id === id && r.sha256 === sha256 && r.actions).length,
      3,
    );
  else {
    assert.equal(album.sha256, sha256);
    assert.equal(album.results.length, 4);
  }
  return data;
}

async function registerModels({ fixture }) {
  for (const model of models) {
    const { default: work } = await import(`./r${model.id}.mjs`);
    const state = work.init(0);
    work.act(state, "config", model.config);
    if (model.id === 2) work.act(state, "mode", "worst");
    assert.equal(hash(work.export(state).text), model.scriptHash, "Blender preset is out of date");
    const bytes = readFileSync(out + "blender/" + model.name);
    assert.equal(hash(bytes), model.sha256);
    const { upload: staged } = await fixture.command(
      "StageUpload",
      {
        contentBase64: bytes.toString("base64"),
        fileName: model.name,
        mediaType: "application/octet-stream",
      },
      { extra: { projectId } },
    );
    const { artifactVersion } = await fixture.command(
      "RegisterArtifact",
      {
        uploadId: staged.id,
        title: model.label,
        kind: "model",
      },
      { extra: { projectId, expectedVersions: { [staged.id]: staged.version } } },
    );
    assert.equal(artifactVersion.data.sha256, model.sha256);
    model.ref = artifactVersion.id;
  }
}
async function upload({ fixture, origin, workspace }, entry, previous) {
  const data = checkBuild(entry);
  const extra = { projectId };
  const entity = (await fixture.request(`/api/v1/workspaces/${workspace}/entities/${task}`)).body;
  const uploadFile = async (bytes) =>
    (
      await fixture.command(
        "StageUpload",
        { contentBase64: bytes.toString("base64"), fileName: entry.name, mediaType: "text/html" },
        { extra },
      )
    ).upload;
  // A distinct, inert predecessor makes an accidental version fallback observable.
  const prior = Buffer.from(
    `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head><body><main data-version="1"><div class="case-shell"><h1>${entry.headline}</h1><p>静态预览 · 原版</p></div></main></body></html>`,
  );
  const stage = await uploadFile(prior);
  const { artifactVersion: first } = await fixture.command(
    "RegisterArtifact",
    { uploadId: stage.id, title: entry.headline, kind: "document" },
    { extra: { projectId, expectedVersions: { [stage.id]: stage.version } } },
  );
  assert.equal(first.data.sha256, hash(prior));
  const initial = await fixture.command(
    "CreateTaskComment",
    {
      content: publication({ ...entry, sha256: hash(prior) }, entity.data.sourceRevision, first.id),
    },
    { extra: { projectId, targetId: task } },
  );
  assert.equal(initial.version, 1);
  const artifact = (
    await fixture.request(`/api/v1/workspaces/${workspace}/entities/${first.data.artifactId}`)
  ).body;
  const fresh = await uploadFile(data);
  const { artifactVersion } = await fixture.command(
    "AddArtifactVersion",
    { uploadId: fresh.id },
    {
      extra: {
        projectId,
        targetId: artifact.id,
        expectedVersions: { [artifact.id]: artifact.version, [fresh.id]: fresh.version },
      },
    },
  );
  assert.equal(artifactVersion.data.artifactId, artifact.id);
  assert.equal(artifactVersion.data.sha256, entry.sha256);
  const links = entry.id
    ? []
    : previous.map((record) => ({
        title: record.entry.headline,
        url: record.url.slice(origin.length),
      }));
  const content = publication(entry, entity.data.sourceRevision, artifactVersion.id, links, {
    workspace,
    models,
  });
  const post = await fixture.command(
    "UpdateTaskComment",
    { content, commentId: initial.id },
    { extra: { projectId, targetId: task, expectedVersions: { [initial.id]: initial.version } } },
  );
  assert.equal(post.version, 2);
  assert.equal(post.id, initial.id);
  const url = origin + workbenchUrl(workspace, projectId, task, post);
  return {
    entry,
    url,
    task,
    downloads: [
      { ...entry, ref: artifactVersion.id },
      ...models.filter((m) => !entry.id || m.id === entry.id),
    ],
    previous: {
      url: origin + workbenchUrl(workspace, projectId, task, initial),
      sha256: hash(prior),
    },
  };
}

// Some compact hosts scale the entire PM frame to fit. A locator in
// the nested sandbox reports desktop CSS units. Convert its center through
// each frame, then send a real tap in the outer touchscreen's coordinates.
async function tapControl(page, button) {
  await button.scrollIntoViewIfNeeded();
  const compact = await button.evaluate(() => window.innerWidth <= 390);
  if (compact) {
    await button.tap();
    return;
  }
  const handle = await button.elementHandle();
  const center = await button.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  let frame = await handle.ownerFrame();
  let position = center;
  while (frame.parentFrame()) {
    const owner = await frame.frameElement();
    position = await owner.evaluate((el, p) => {
      const bounds = el.getBoundingClientRect();
      return {
        x: bounds.left + ((el.clientLeft + p.x) * bounds.width) / el.offsetWidth,
        y: bounds.top + ((el.clientTop + p.y) * bounds.height) / el.offsetHeight,
      };
    }, position);
    frame = frame.parentFrame();
  }
  const { width, height } = page.viewportSize();
  assert(position.x >= 0 && position.x < width && position.y >= 0 && position.y < height);
  await page.touchscreen.tap(position.x, position.y);
}

async function tapExport(page, host) {
  const frameRoot = host.contentFrame().locator('iframe[sandbox="allow-scripts"]').contentFrame();
  await tapControl(page, frameRoot.locator("[data-shell=menu]"));
  const menu = frameRoot.locator(".wb-library");
  await menu.waitFor({ timeout: 8000 });
  await tapControl(page, menu.locator("[data-shell=close-nav]"));
  await menu.waitFor({ state: "hidden", timeout: 8000 });
  await tapControl(page, frameRoot.locator("[data-shell=export]"));
  await frameRoot.locator("#output").waitFor({ timeout: 8000 });
  await frameRoot.locator("[data-shell=close]").press("Enter");
  return true;
}

async function verifyPrevious(page, record, width) {
  if (!embedded && record.entry.id === 1 && width === 1440) {
    await page.goto(record.previous.url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await inspectCover(
      page.locator(`dialog iframe[title="${record.entry.name}"]:visible`),
      record.previous.sha256,
      true,
    );
    evidence.priorVersion = true;
  }
}
async function checkHost(page, { entry, url }, width) {
  const host = page.locator(`dialog iframe[title="${entry.name}"]:visible`);
  const marker = `R${entry.id} · ${width}`;
  const current = async () => {
    await waitForReader(page, host);
    return openPreview(host, entry.sha256, url);
  };
  const root = await current();
  await resetFixture(root);
  const business = await checkAppResults(page, root, entry.id, marker);
  await page.reload({ waitUntil: "domcontentloaded" });
  const again = await current();
  await checkPersisted(again, marker, business.readings);
  await clearFixture(again);
  await page.reload({ waitUntil: "domcontentloaded" });
  const clean = await current();
  await clean.locator("[data-shell=save]").click();
  assert.equal((await clean.locator("#versions").innerText()).trim(), "");
  return { ...business, restored: true, cleared: true };
}
async function exercise(browser, state, releases, width, interrupted) {
  const context = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 900 },
    locale: "zh-CN",
    hasTouch: width === 390,
    reducedMotion: "reduce",
    colorScheme: width === 390 ? "dark" : "light",
  });
  await context.addCookies([state.cookie]);
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("requestfailed", (request) => {
    if (request.failure()?.errorText === "net::ERR_NETWORK_CHANGED") interrupted.add(width);
  });
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /TypeError|ReferenceError|React error|dynamically imported/.test(message.text())
    )
      console.error("Fixture browser", message.text().slice(0, 180));
  });
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (response.status() >= 400 && path.startsWith("/pm/assets/")) {
      errors.push(`Missing PM asset ${path}`);
    }
  });
  page.on("pageerror", (err) => errors.push(err.message.slice(0, 80)));
  try {
    const recent = `/pm/${state.workspace}/projects/${projectId}/workbench?view=recent`;
    const target = embedded ? "/project-management?pmPath=" + encodeURIComponent(recent) : recent;
    await page.goto(state.origin + target, { waitUntil: "domcontentloaded", timeout: 60000 });
    const reader = embedded ? page.frameLocator("iframe[data-pm-theme=paseo]").first() : page;
    if (await waitForReader(reader, reader.locator('[data-wb-key^="release:"]').first())) {
      evidence.reloaded ??= [];
      evidence.reloaded.push(width);
    }
    // The album contains the same modules as all ten standalone files.
    const selected = embedded
      ? releases.filter((record) => record.entry.id === 0)
      : releases.toReversed();
    for (const record of selected) {
      if (evidence.results.some((r) => r.id === record.entry.id && r.width === width)) continue;
      interrupted.delete(width);
      const key = `${record.entry.id}-${width}`;
      let touched = false;
      const capture = async (stage, host) => {
        if (stage === "running")
          await host.screenshot({ path: out + `${lane}/${key}-app.png`, animations: "disabled" });
        if (record.entry.id === 0)
          await page.screenshot({
            path: out + `${lane}/${key}-${stage}.png`,
            animations: "disabled",
          });
        if (!record.entry.id && width === 390 && stage === "running")
          touched = await tapExport(page, host);
      };
      const test = await readRelease(reader, {
        ...record,
        width,
        capture,
        keyboard: Boolean(embedded && width === 390),
        async checkDownloads() {
          const downloaded = [];
          for (const file of record.downloads) {
            const link = reader
              .locator(`a[href="${downloadUrl(state.workspace, file.ref)}"]:visible`)
              .first();
            await link.waitFor();
            const pending = page.waitForEvent("download");
            if (embedded && width === 390) await link.press("Enter");
            else await link.click();
            const result = await pending;
            assert.equal(result.suggestedFilename(), file.name);
            assert.equal(hash(readFileSync(await result.path())), file.sha256);
            downloaded.push(file.name);
          }
          return downloaded;
        },
        openGallery: !record.entry.id,
      });
      if (!embedded && record.entry.id) {
        if (width >= 1440) assert(test.inner > 650, "live view should use the available width");
        test.business = await checkHost(page, record, width);
      }
      if (!record.entry.id && width === 390) {
        assert(touched);
        test.touchExport = true;
      }
      await verifyPrevious(page, record, width);
      assert.deepEqual(errors, []);
      evidence.results.push(test);
      writeFileSync(checkpoint, JSON.stringify(evidence, null, 2) + "\n");
      console.log("PM", key, "passed", test.inner);
    }
  } catch (error) {
    console.error(
      "Last visible content",
      (await page.locator("body").innerText()).slice(-460),
      errors,
    );
    await page.screenshot({ path: out + lane + "/failed.png", timeout: 10000 }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

async function checkWidth(browser, state, releases, width) {
  const expected = embedded ? 1 : files.length;
  if (evidence.results.filter((r) => r.width === width).length === expected) return;
  // Loopback requests can be cancelled when an unrelated Docker network
  // changes. Keep completed, hash-checked results from this fixture only.
  const interrupted = new Set();
  for (let attempt = 0; attempt < 3; attempt++) {
    interrupted.clear();
    try {
      await exercise(browser, state, releases, width, interrupted);
      assert.equal(evidence.results.filter((r) => r.width === width).length, expected);
      return;
    } catch (error) {
      const disconnected = error.message === "Interactive file did not open.";
      if (
        (!interrupted.has(width) && !disconnected) ||
        error.name === "AssertionError" ||
        attempt === 2
      )
        throw error;
      console.log(
        "Retrying interrupted browser checks",
        width,
        disconnected ? "missing frame" : "network change",
      );
    }
  }
}
function resumeStandalone() {
  // A partial check contains no PM identities. Resume only identical browser,
  // reader and HTML inputs, and always create a fresh temporary project.
  assert(!embedded, "Resume only applies to standalone PM");
  const partial = JSON.parse(readFileSync(checkpoint, "utf8"));
  assert.equal(partial.web, evidence.web);
  assert.equal(partial.browser, evidence.browser);
  assert.deepEqual(partial.models, evidence.models);
  const seen = new Set();
  // A changed album does not invalidate byte-identical standalone files.
  // Rerun each changed file and any album that links to a changed file.
  const hashes = new Map(files.map(({ id, sha256 }) => [id, sha256]));
  const updated = partial.results.filter((r) => hashes.get(r.id) !== r.sha256);
  partial.results = partial.results.filter(
    (r) => hashes.get(r.id) === r.sha256 && (r.id !== 0 || !updated.length),
  );
  if (updated.some((r) => r.id === 1)) delete partial.priorVersion;
  for (const row of partial.results) {
    const key = row.id + "-" + row.width;
    assert(widths.includes(row.width) && !seen.has(key));
    seen.add(key);
    assert.equal(files.find((f) => f.id === row.id)?.sha256, row.sha256);
    assert(
      (row.id || row.static) && row.actions && row.preserved && row.automatic && row.fullscreen,
    );
    if (row.width === 1440 && row.id === 1) assert(partial.priorVersion);
  }
  Object.assign(evidence, partial, { resumed: partial.results.length });
  console.log("Previously verified with identical inputs", evidence.resumed);
}
assert.equal(files.length, 11);
files.forEach(checkBuild);
await withDatabase(repo, (create) =>
  withWorkspace(
    create,
    repo,
    { pm: web, paseo: embedded ?? web },
    { projects: 1, tasksPerProject: 1 },
    async (state) => {
      const releases = [];
      await registerModels(state);
      for (const entry of files) releases.push(await upload(state, entry, releases));
      const browser = await chromium.launch({
        channel: "chrome",
        chromiumSandbox: true,
        args: ["--no-proxy-server", "--site-per-process"],
      });
      evidence.browser = browser.version();
      try {
        if (process.argv.includes("--resume")) resumeStandalone();
        for (const width of widths) {
          await checkWidth(browser, state, releases, width);
          assert.equal(hash(readFileSync(web + "/index.html")), evidence.web);
          const batch = { ...evidence, results: evidence.results.filter((r) => r.width === width) };
          writeFileSync(out + lane + "/" + width + ".json", JSON.stringify(batch, null, 2) + "\n");
        }
        if (embedded) evidence.paseo = hash(readFileSync(embedded + "/index.html"));
        writeFileSync(out + lane + ".json", JSON.stringify(evidence, null, 2) + "\n");
      } finally {
        await browser.close();
      }
    },
  ),
);
