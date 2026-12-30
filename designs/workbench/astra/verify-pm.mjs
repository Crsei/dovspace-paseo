// Exercise the real PM reader with disposable project records only.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { withDatabase, withWorkspace } from "../../../scripts/pm/projects-fixture.mjs";
import { chrome, hash, out, read } from "./capture.mjs";
import { name, title, publication } from "./publication.mjs";
import { exercise } from "./exercise.mjs";
const pm = fileURLToPath(new URL("../../../../project-management-agent-v4/", import.meta.url));
const web = process.env.PM_FLOW_WEB ?? pm + "apps/web/dist";
const source = readFileSync(new URL(name, out));
const sha256 = hash(source);
assert.equal(JSON.parse(read(new URL("browser.json", out))).sha256, sha256);
const proof = { web: hash(readFileSync(web + "/index.html")), sha256, results: [] };
const projectId = "PRJ-001",
  taskId = "TASK-001";

// PM applies CSS zoom to the whole desktop reader on phones. Playwright's
// nested-frame hit test uses unscaled offsets. Tap the actual screen coordinates.
async function tapInReader(page, host, target) {
  await target.evaluate((el) =>
    el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" }),
  );
  const point = await target.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    if (!el.contains(document.elementFromPoint(x, y))) throw Error("Target is covered");
    return [x / innerWidth, y / innerHeight];
  });
  const box = await host.boundingBox();
  const x = box.x + point[0] * box.width,
    y = box.y + point[1] * box.height;
  assert(
    await host.evaluate((el, [px, py]) => document.elementFromPoint(px, py) === el, [x, y]),
    JSON.stringify({ box, point, x, y }),
  );
  await page.touchscreen.tap(x, y);
}
async function publish(f) {
  const { upload } = await f.command(
    "StageUpload",
    { contentBase64: source.toString("base64"), fileName: name, mediaType: "text/html" },
    { extra: { projectId } },
  );
  const { artifactVersion } = await f.command(
    "RegisterArtifact",
    { uploadId: upload.id, title, kind: "document" },
    { extra: { projectId, expectedVersions: { [upload.id]: upload.version } } },
  );
  assert.equal(artifactVersion.data.sha256, sha256);
  const content = publication(artifactVersion.id);
  const post = await f.command(
    "CreateTaskComment",
    { content },
    { extra: { projectId, targetId: taskId } },
  );
  assert.equal(post.version, 1);
  return post.id;
}
async function verify(page, url, width) {
  const shot = async (stage) =>
    page.screenshot({
      path: new URL(`pm-${width}-${stage}.png`, out).pathname,
      animations: "disabled",
    });
  const action = (label) => page.getByRole("button", { name: label, exact: true }).first();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 150)));
  page.setDefaultTimeout(18000);
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  const host = page.locator(`dialog iframe[title="${name}"]:visible`);
  const inner = host.contentFrame().locator("iframe");
  const cover = async () => {
    await action("信任并运行此文件").scrollIntoViewIfNeeded();
    await host.waitFor();
    await inner.waitFor();
    assert.equal(await host.getAttribute("sandbox"), "");
    assert.equal(await inner.getAttribute("sandbox"), "");
    assert.equal(hash(await inner.getAttribute("srcdoc")), sha256);
  };
  const launch = async () => {
    for (let i = 0; i < 3; i++) {
      await action("信任并运行此文件").click();
      await action("停止并重置").waitFor();
      await host.contentFrame().locator('iframe[sandbox="allow-scripts"]').waitFor();
      const app = inner.contentFrame();
      if (
        await app
          .locator("#app[data-ready=yes]")
          .waitFor({ timeout: 6000 })
          .then(
            () => true,
            () => false,
          )
      )
        return app;
      // Chrome can miss a nested srcdoc replacement. Only reset this fixture's offline preview.
      await action("停止并重置").click();
      await cover();
    }
    throw Error("Application frame unavailable");
  };
  try {
    await cover();
    await shot("static");
    const app = await launch();
    const viewport = await app.locator("body").evaluate(() => [innerWidth, innerHeight]);
    await shot("live");
    await action("全屏查看").click();
    await action("退出全屏").waitFor();
    const mobile = width === 390;
    await exercise(
      app,
      shot,
      mobile,
      mobile ? (target) => tapInReader(page, host, target) : undefined,
    );
    await action("退出全屏").click();
    await action("说明").click();
    await page.getByText("确认来源后选择", { exact: false }).first().waitFor();
    await action("试用").click();
    await app.locator(".log article").first().waitFor();
    assert.equal(await app.locator(".log article").count(), 2);
    await action("停止并重置").click();
    await cover();
    const fresh = await launch();
    assert.equal(await fresh.locator("[data-sum]").innerText(), "¥82.00");
    await fresh.locator('[data-act="history"]').press("Enter");
    assert.equal(await fresh.locator(".log article").count(), 8);
    await action("停止并重置").click();
    await cover();
    assert.deepEqual(errors, []);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    proof.results.push({
      width,
      viewport,
      staticPreview: true,
      fullscreen: true,
      allCases: true,
      notesPreserved: true,
      stopReset: true,
    });
    console.log("Passed Workbench", width, viewport);
  } catch (e) {
    console.log("PM state", errors, (await page.locator("body").innerText()).slice(-450));
    await shot("failed");
    throw e;
  }
}
await withDatabase(pm, (create) =>
  withWorkspace(
    create,
    pm,
    { pm: web, paseo: web },
    { projects: 1, tasksPerProject: 1 },
    async ({ fixture, workspace, origin, cookie }) => {
      assert.match(origin, /^http:\/\/127\.0\.0\.1:/);
      const id = await publish(fixture);
      const url = `${origin}/pm/${workspace}/projects/${projectId}/workbench?view=recent&task=${taskId}&display=${id}&version=1&section=live`;
      const browser = await chrome();
      proof.browser = browser.version();
      try {
        for (const width of [1440, 390]) {
          const page = await browser.newPage({
            viewport: { width, height: width === 390 ? 844 : 900 },
            locale: "zh-CN",
            hasTouch: width === 390,
            reducedMotion: "reduce",
          });
          try {
            await page.context().addCookies([cookie]);
            await verify(page, url, width);
          } finally {
            await page.close();
          }
        }
        assert.equal(hash(readFileSync(web + "/index.html")), proof.web);
        writeFileSync(new URL("pm.json", out), JSON.stringify(proof, null, 2) + "\n");
      } finally {
        await browser.close();
      }
    },
  ),
);
