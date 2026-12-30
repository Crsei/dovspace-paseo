// Disposable PM, its own PostgreSQL, owner, project and origin. No operator
// profile, real workspace or credentials are read by this check.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { withDatabase, withWorkspace } from "../../../scripts/pm/projects-fixture.mjs";
import { offlineAppLimit } from "../offline-app-limit.mjs";
import { waitForReader } from "../industry/reader.mjs";
import { filename, headline, sha, reader, compare, checkPair, saveResult } from "./reader.mjs";

const repo = fileURLToPath(new URL("../../../../project-management-agent-v4/", import.meta.url));
const web = resolve(process.env.PM_FLOW_WEB ?? repo + "apps/web/dist");
const shell = process.env.WB_PASEO ? resolve(process.env.WB_PASEO) : null;
const src = readFileSync(
  new URL("../../../artifacts/workbench-pen-spin/index.html", import.meta.url),
);
const app = sha(src);
const build = sha(readFileSync(web + "/index.html"));
const output = fileURLToPath(
  new URL(
    `../../../.plans/pen-spin/checks/${app.slice(0, 12)}/pm-${build.slice(0, 12)}${shell ? "-embedded" : ""}/`,
    import.meta.url,
  ),
);
mkdirSync(output, { recursive: true });
const result = { build, app, bytes: src.length, embedded: !!shell };
const browserOpts = {
  channel: "chrome",
  chromiumSandbox: true,
  args: ["--no-proxy-server", "--site-per-process"],
};
const projectId = "PRJ-001",
  task = "TASK-001";
const view = async (page, label) => {
  await page.screenshot({ path: join(output, label + ".png"), animations: "disabled" });
};

async function publish(page, screen) {
  const start = screen.locator("[data-create-display]:visible").first();
  const menu = screen.getByRole("button", { name: /任务与工具|Task and tools/ }).first();
  await start.or(menu).first().waitFor();
  if (!(await start.isVisible())) await menu.click();
  await waitForReader(screen, start);
  await start.click();
  const form = screen.locator("[data-composer]");
  await form.locator("select").first().selectOption(task);
  await form.locator("select").nth(1).selectOption("app");
  const upload = form.locator("input[type=file]");
  const commands = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().endsWith("/commands")) {
      const type = req.postDataJSON().commandType;
      if (["StageUpload", "RegisterArtifact", "CreateTaskComment"].includes(type)) {
        console.log("Sent", type);
        commands.push(type);
      }
    }
  });
  const choose = (buffer) =>
    upload.setInputFiles({ name: filename, mimeType: "text/html", buffer });
  await choose(Buffer.alloc(offlineAppLimit + 1, 65));
  await form.locator("[role=alert]").filter({ hasText: "8 MiB" }).waitFor();
  assert.equal(await form.locator('iframe[title="静态预览"]').count(), 0);
  await choose(src);
  await form.getByText(app.slice(0, 12), { exact: false }).waitFor();
  const cover = form.locator("iframe[sandbox='']");
  const inner = cover.contentFrame().locator("iframe[sandbox='']");
  await inner.waitFor();
  assert.equal(sha(await inner.getAttribute("srcdoc")), app);
  await form.getByLabel(/发布标题|Release title/).fill(headline);
  await form.getByLabel(/补充说明|Notes/).fill("对比同一组初始条件下的转笔轨迹");
  await view(page, "cover");
  const confirm = form.locator("[data-publish]");
  await confirm.click();
  assert.deepEqual(commands, []);
  await confirm.click();
  const readback = form.locator("[data-published]");
  await readback.or(form.locator("[role=alert]")).first().waitFor({ timeout: 150000 });
  if (!(await readback.count())) throw Error(await form.locator("[role=alert]").innerText());
  assert.deepEqual(commands, ["StageUpload", "RegisterArtifact", "CreateTaskComment"]);
  result.commands = commands;
  console.log("PM confirmed publication");
  return readback.getAttribute("data-published");
}

async function exercise(state) {
  const { origin, cookie, workspace, fixture } = state;
  const overview = origin + `/pm/${workspace}/projects/${projectId}/workbench?view=recent`;
  const browser = await chromium.launch(browserOpts);
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    locale: "zh-CN",
    reducedMotion: "reduce",
    acceptDownloads: true,
  });
  await ctx.addCookies([cookie]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message.slice(0, 165));
    console.error(errors.at(-1));
  });
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      /blocked form|Content Security|TypeError|WebAssembly/i.test(m.text())
    )
      console.log("Chrome", m.text().slice(0, 130));
  });
  page.on("response", (r) => {
    if (r.status() >= 400) console.log("HTTP", r.status(), new URL(r.url()).pathname.slice(0, 115));
  });
  page.on("requestfailed", (req) => {
    const reason = req.failure()?.errorText;
    if (reason && reason !== "net::ERR_ABORTED")
      console.log("Request failed", reason, new URL(req.url()).pathname.slice(0, 98));
  });
  page.setDefaultTimeout(50000);
  page.setDefaultNavigationTimeout(75000);
  const screen = shell ? page.frameLocator("iframe[data-pm-theme=paseo]").first() : page;
  const navigate = async (url) => {
    const href = shell
      ? origin + "/project-management?pmPath=" + encodeURIComponent(url.slice(origin.length))
      : url;
    await page.goto(href, { waitUntil: "domcontentloaded" });
  };
  try {
    await navigate(overview);
    const id = await publish(page, screen);
    const api = "/api/v1/workspaces/" + workspace;
    const list = (
      await fixture.request(
        api + "/tasks/" + task + "/comments?projectId=" + projectId + "&limit=100",
      )
    ).body;
    const post = list.items.find((c) => c.id === id);
    assert.equal(post.version, 1);
    const fileId = post.content.match(/pm-attachment:([\da-f-]+)/)[1];
    const version = (await fixture.request(api + "/entities/" + fileId)).body;
    assert.equal(version.data.sha256, app);
    assert.equal(version.data.size, src.length);
    const url = overview + `&task=${task}&display=${id}&version=1&section=live`;
    await navigate(overview);
    const card = screen.locator(`[data-wb-key="release:${id}:1"]`).first();
    await waitForReader(screen, card);
    const cover = card.locator("xpath=ancestor::article[1]").locator('iframe[sandbox=""]').first();
    await cover.contentFrame().locator('iframe[sandbox=""]').waitFor();
    await page.waitForTimeout(450);
    await view(page, "gallery");
    await card.click();
    const { frame, initial } = await reader(screen, app, url);
    result.initial = initial;
    await view(page, "reader");
    const full = screen.getByRole("button", { name: /全屏查看|Full screen/i }).first();
    await full.click();
    await screen
      .getByRole("button", { name: /退出全屏|Exit full screen/i })
      .first()
      .waitFor();
    await frame.waitForFunction((width) => innerWidth > width, initial.width);
    await frame.waitForFunction(() => document.querySelector("#notice").hidden, null, {
      timeout: 180000,
    });
    await view(page, "full");
    await frame.locator("#scrub").press("End");
    await frame.getByText("30.72", { exact: true }).waitFor();
    await frame.locator("#download").click();
    const track = (await saveResult(screen, frame, "motion")).trim().split(/\r?\n/);
    assert.equal(track.length, 12002);
    assert.equal(track[0].split(",").length, 59);
    const python = await saveResult(screen, frame, "python");
    assert.match(python, /def /);
    await frame.locator("#dismiss").click();
    result.stats = await compare(frame);
    result.failure = await checkPair(screen, frame);
    await view(page, "failure");
    await navigate(url);
    const next = await reader(screen, app, url);
    await next.frame.locator("#sessions").click();
    const saved = next.frame.locator(".historyrow");
    assert.equal(await saved.count(), 2);
    await saved.nth(1).click();
    assert.equal(await next.frame.locator("#failureCount").innerText(), "1");
    await view(page, "restored");
    result.restored = true;
    await page.setViewportSize({ width: 390, height: 844 });
    await navigate(url);
    await page.waitForTimeout(550);
    const mobile = await reader(screen, app, url);
    result.mobile = mobile.initial;
    await view(page, "compact");
    await mobile.frame.locator("#setup").click();
    await mobile.frame.locator("[name=seed]").fill("845230");
    await mobile.frame.locator("[name=seed]").press("Enter");
    await mobile.frame.locator("#modal").waitFor({ state: "hidden" });
    assert.equal(await mobile.frame.locator("#seed").innerText(), "#845230");
    assert.deepEqual(errors, []);
    assert.equal(sha(readFileSync(web + "/index.html")), build);
    writeFileSync(output + "verified.json", JSON.stringify(result, null, 2) + "\n");
    console.log("VERIFIED", JSON.stringify(result));
  } catch (e) {
    await view(page, "error").catch(() => {});
    console.log(
      "State",
      await screen
        .locator("body")
        .innerText({ timeout: 2500 })
        .then((s) => s.slice(-375))
        .catch(() => "unavailable"),
    );
    throw e;
  } finally {
    await browser.close();
  }
}

await withDatabase(repo, (create) =>
  withWorkspace(
    create,
    repo,
    { pm: web, paseo: shell ?? web },
    { projects: 1, tasksPerProject: 1 },
    exercise,
  ),
);
