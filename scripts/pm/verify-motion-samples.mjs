// Use local PM builds with disposable data, or exercise the exported standalone preview offline.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "./projects-fixture.mjs";

const [standalone, embeddedBuild] = process.argv.slice(2);
assert(
  standalone,
  "Pass a PM dist directory, optionally followed by embedded dist, or a preview HTML file",
);
const offline = standalone.endsWith(".html");
const out = path.resolve(process.env.PM_MOTION_OUT || "artifacts/pm-motion-samples");
const repo = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
await mkdir(out, { recursive: true });
const report = [];
function frameHost(url, _req, res) {
  if (url.pathname !== "/sample-frame") return false;
  res.setHeader("Content-Type", "text/html");
  res.end(`<!doctype html><style>body{margin:0}iframe{width:100vw;height:100vh;border:0;display:block}</style>
    <iframe data-pm-theme="paseo" data-pm-settings="personal" data-pm-navigation="tabs" data-pm-locale="zh-CN"></iframe>
    <script>document.querySelector('iframe').src='/pm/'+encodeURIComponent(location.search.slice(1))+'/settings/design-system'</script>`);
  return true;
}

async function exercise(browser, kind, width, hash, fixture) {
  const name = kind + "-" + width;
  const video = process.env.PM_MOTION_VIDEO === "1" && offline && width === 1280;
  const context = await browser.newContext({
    locale: "zh-CN",
    viewport: { width, height: width === 390 ? 844 : 860 },
    offline,
    ...(video ? { recordVideo: { dir: out, size: { width, height: 860 } } } : {}),
  });
  if (fixture) await context.addCookies([fixture.cookie]);
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("requestfailed", (request) => {
    if (["script", "stylesheet"].includes(request.resourceType())) {
      console.log(
        name,
        path.basename(new URL(request.url()).pathname),
        request.failure()?.errorText,
      );
    }
  });
  await p.addInitScript(() => {
    window.addEventListener("vite:preloadError", (event) =>
      console.error("Preload", event.payload?.message),
    );
  });
  p.on("console", (message) => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource"))
      console.log(name, message.text().slice(0, 360));
  });
  p.setDefaultTimeout(18000);
  const test = { name, hash, browser: browser.version(), checks: [] };
  let variant = "a";
  const pass = (label) => {
    test.checks.push(variant + " " + label);
    console.log(name, variant, label);
  };
  const embedded = kind === "embedded";
  const page = embedded ? p.frameLocator("iframe") : p;
  const root = page.locator("[data-motion-gallery]");
  const sample = (id) => root.locator('[data-sample="' + id + '"]');
  const select = (key) => root.locator('[data-value="' + key + '"]').click();
  const switchTo = async (version) => {
    await select(version);
    await page.locator('[data-motion-gallery][data-version="' + version + '"]').waitFor();
  };
  const pause = (ms) => p.waitForTimeout(ms);
  const shot = async (id) => {
    await pause(380);
    await root.screenshot({ path: path.join(out, name + "-" + variant + "-" + id + ".png") });
    assert(
      await root.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "horizontal overflow: " + id,
    );
  };
  async function checkControls(isB) {
    await shot("controls");
    const save = sample("save"),
      btn = save.locator("button").first();
    const sizes = () =>
      save.evaluate((el) =>
        [...el.querySelectorAll("button,input")]
          .slice(0, 3)
          .map((b) => [b.offsetLeft, b.offsetTop, b.offsetWidth]),
      );
    const before = await sizes();
    await btn.click();
    await save.locator('[aria-busy="true"]').waitFor();
    assert.deepEqual(await sizes(), before);
    await save.locator('[data-saved="true"]').waitFor();
    assert.deepEqual(await sizes(), before);
    test.saveWidth = before[1][2];

    pass("stable date field and buttons during pending and success");
    if (isB) await select("slow");
    await select("list");
    if (isB) {
      await pause(85);
      assert(
        await sample("layout")
          .locator('[data-tint="0"]')
          .evaluate((el) => getComputedStyle(el).transform !== "none"),
      );
      await select("normal");
    }
    await select("table");
    await select("grid");
    await select("4");
    await select("6");
    await select("5");
    await pause(510);
    const position = await root
      .locator('[data-value="5"]')
      .evaluate((b) =>
        Math.abs(
          b.getBoundingClientRect().x -
            (b.querySelector("span") ?? b.parentElement.firstElementChild).getBoundingClientRect()
              .x,
        ),
      );
    assert(position < 1);
    const toggles = sample("toggles");
    const checkbox = toggles.getByRole("checkbox").first();
    assert.equal(await checkbox.getAttribute("aria-checked"), "mixed");
    await checkbox.focus();
    await p.keyboard.press("Space");
    assert.equal(await checkbox.getAttribute("aria-checked"), "true");
    await toggles.getByRole("switch").click();
    assert(await checkbox.isDisabled());
    await toggles.getByRole("switch").click();
    await toggles.locator("button[aria-pressed]").click();
    if (isB) await select("slow");
    await sample("counts").locator("button[aria-label]").nth(1).click();
    if (isB) {
      const digits = sample("counts").locator("button b number-flow-react");
      assert(
        await digits.evaluate((el) => el.shadowRoot.getAnimations().length > 0),
        "no rolling digits",
      );
      await pause(510);
      assert(
        await toggles
          .locator("button[aria-pressed] svg")
          .evaluate((el) => el.getBoundingClientRect().width > 12),
        "favorite vanished",
      );
      await switchTo("a");
      assert.equal(await toggles.locator("[aria-pressed]").getAttribute("aria-pressed"), "true");
      assert.equal(await root.locator('[data-value="5"]').getAttribute("aria-checked"), "true");
    }
    assert.equal(await sample("counts").locator("button b").innerText(), "10");
    if (isB) {
      await switchTo("b");
      await select("normal");
      pass("Motion layout and NumberFlow animation, star endpoint and state on A/B switch");
    }
    await sample("counts").locator("button").nth(2).click();
    assert.equal(await sample("counts").locator("button b").count(), 0);
    pass("selection retargeted, mixed and disabled controls, counter 9/10/0");
    const log = await root.evaluate(() => window.sampleLog);
    if (!isB)
      assert(
        log.includes("transform") && log.includes("translate"),
        "missing transitions: " + log.join(","),
      );
    await save.locator("select").selectOption("error");
    await btn.click();
    await save.locator('[data-error="true"]').waitFor();
    await save.locator("select").selectOption("unknown");
    await btn.click();
    await save.locator("button").nth(2).click();
    await save.locator('[data-saved="true"]').waitFor();
    pass("rejection and original receipt");
  }

  async function checkInteractions(isB) {
    await select("slow");
    await select("everyday");
    await pause(980);
    await shot("everyday");
    const people = sample("people"),
      email = people.locator("input");
    await email.fill("alex@");
    await email.press("Enter");
    assert.equal(await email.getAttribute("aria-invalid"), "true");
    await email.fill("alex@example.com");
    await email.press("Enter");
    assert.equal(await email.inputValue(), "");
    await people.locator("[aria-expanded]").click();
    await people.getByText("alex@example.com", { exact: true }).waitFor();
    await people.locator("[aria-expanded]").click();
    await select("normal");
    const reader = sample("reader");
    await reader.locator("button").first().click();
    const search = reader.locator("input");
    assert(await search.evaluate((e) => document.activeElement === e));
    await search.fill("PM-02");
    assert.equal(await reader.locator("button[aria-pressed]").count(), 1);
    await reader.locator("button[aria-pressed]").click();
    await search.press("Escape");
    await search.press("Escape");
    await reader.locator('[aria-haspopup="dialog"]').click();
    await page.getByRole("dialog").filter({ hasText: "PM-02" }).waitFor();
    await pause(360);
    await p.keyboard.press("Escape");
    await page.getByRole("dialog").filter({ hasText: "PM-02" }).waitFor({ state: "hidden" });
    await reader.locator('button[aria-haspopup="menu"]').first().click();
    await page.getByRole("menuitem").last().click();
    assert.equal(await reader.locator("button[aria-pressed]").count(), 2);
    await reader.locator("button").last().click();
    assert.equal(await reader.locator("button[aria-pressed]").count(), 3);
    pass("validation, fold, search, drawer, archive and restore");
    const files = sample("files"),
      chat = sample("chat");
    await files.locator("button").first().click();
    await chat.getByRole("switch").click();
    await chat.locator("button[type=submit]").click();
    await chat.locator("input").fill("Draft");
    if (isB) {
      await switchTo("a");
      assert.equal(await files.locator("li").count(), 2);
      assert.equal(await chat.locator("input").inputValue(), "Draft");
      await switchTo("b");
    }
    await files.locator('li[data-error="true"] button').click();
    await chat.getByRole("button", { name: /重试发送|Retry send/ }).click();
    await files.locator("li button").waitFor({ state: "detached" });
    await chat.getByText(/已发送到示例对话|Sent to sample chat/).waitFor();
    assert.equal(await chat.locator("input").inputValue(), "Draft");
    pass("file registration retry and message retry keep draft");
  }

  async function checkWorkflows(isB) {
    await select("workflows");
    await shot("workflows");
    const exec = sample("execution");
    await exec.locator("[aria-expanded]").click();
    await pause(400);
    for (let n = 0; n < 6; n++) {
      await exec.locator("button").nth(1).click();
      await pause(320);
      if (isB && n === 2) {
        const state = await exec.locator("[aria-expanded]").innerText();
        await switchTo("a");
        assert.equal(await exec.locator("[aria-expanded]").innerText(), state);
        await switchTo("b");
        assert.equal(await exec.locator("[aria-expanded]").getAttribute("aria-expanded"), "true");
      }
    }
    await exec.getByText(/已发布|Published/).waitFor();
    await exec.locator("[aria-expanded]").click();
    const versions = sample("versions");
    await versions.locator('[aria-label="v3"]').click();
    if (isB) {
      await versions.locator("button").last().click();
      assert.equal(await versions.locator("svg[viewBox='0 0 360 158']").count(), 0);
      await versions.locator("button").last().click();
    }
    await versions.locator('[aria-label="v1"]').click();
    await select("compare");
    await versions.locator("input").focus();
    await p.keyboard.press("ArrowRight");
    assert.equal(await versions.locator("input").inputValue(), "51");
    await versions.locator("button").last().click();
    assert.equal(await versions.locator("svg[viewBox='0 0 360 158']").count(), 0);
    await versions.locator("button").last().click();
    assert.equal(await versions.locator("svg[viewBox='0 0 360 158']").count(), 2);
    pass("execution to publication, comparison and immediate revoke");
    const board = sample("board"),
      handle = board.locator('[data-task="0"] button').first();
    await board.scrollIntoViewIfNeeded();
    const start = await handle.boundingBox();
    const target = await board.locator('[data-lane="2"]').boundingBox();
    await p.mouse.move(start.x + 10, start.y + 10);
    await p.mouse.down();
    await p.mouse.move(target.x + target.width / 2, target.y + 36, { steps: 14 });
    await p.mouse.up();
    await board.locator('[data-lane="2"] [data-task="0"]').waitFor();
    if (isB) await select("slow");
    await handle.press("ArrowLeft");
    await board.locator('[data-lane="1"] [data-task="0"]').waitFor();
    if (isB) {
      await pause(80);
      assert(await board.locator('[data-task="0"]').evaluate((el) => !!el.style.translate));
      await switchTo("a");
      await pause(100);
      assert(
        await board
          .locator("[data-task]")
          .evaluateAll((cards) => cards.every((el) => !el.style.translate)),
      );
      assert.equal(await versions.locator("input").inputValue(), "51");
      await switchTo("b");
      await select("normal");
      pass("A/B during queue, execution and card travel, revoke mid-transition");
    }
    await board.getByRole("switch").click();
    await handle.press("ArrowRight");
    assert.equal(await board.locator('[data-lane="1"] [data-task="0"]').count(), 1);
    pass("pointer drag, keyboard move, conflict rollback");
  }

  async function checkPreferences() {
    await select("reduce");
    await select("controls");
    await select("table");
    assert.equal(await root.locator("number-flow-react").count(), 0);
    assert.equal(
      await root.evaluate(
        (el) =>
          el.getAnimations({ subtree: true }).filter((a) => a.effect.getTiming().duration > 1)
            .length,
      ),
      0,
    );
    await select("normal");
    await p.emulateMedia({ reducedMotion: "reduce" });
    await page.locator('[data-motion-gallery][data-pace="reduce"]').waitFor();
    assert.equal(await root.locator("number-flow-react").count(), 0);
    await p.emulateMedia({ reducedMotion: "no-preference" });
    await page.locator('[data-motion-gallery][data-pace="normal"]').waitFor();
    await root
      .getByRole("button", { name: /重置|Reset/ })
      .first()
      .click();
    assert.equal(
      await sample("toggles").getByRole("checkbox").first().getAttribute("aria-checked"),
      "mixed",
    );
    assert.equal(await root.getAttribute("data-version"), variant);
    pass("reduced motion, runtime preference, reset");
  }

  try {
    const url = fixture
      ? fixture.origin +
        (embedded
          ? "/sample-frame?" + fixture.workspace
          : "/pm/" + fixture.workspace + "/settings/design-system")
      : pathToFileURL(path.resolve(standalone)).href;
    await p.goto(url, { waitUntil: "domcontentloaded" });
    await root.waitFor({ timeout: 65000 });
    if (!offline) assert.equal(await page.locator("[data-pm-design-system]").count(), 1);
    await pause(700);
    assert.equal(await root.locator("[data-sample]").count(), 11);
    assert.equal(await root.getAttribute("data-version"), "a");
    const engineRequests = () =>
      root.evaluate(
        () =>
          performance
            .getEntriesByType("resource")
            .filter((item) => item.name.includes("/motion-engine-")).length,
      );
    assert.equal(await engineRequests(), 0);
    await root.evaluate((el) => {
      window.sampleLog = [];
      for (const type of ["animationstart", "transitionrun"])
        el.addEventListener(type, (e) => {
          window.sampleLog.push(e.propertyName || e.animationName);
        });
    });
    const widths = [];
    for (variant of ["a", "b"]) {
      const isB = variant === "b";
      if (isB) {
        await switchTo("b");
        if (!offline) assert.equal(await engineRequests(), 1);
        await root.locator("number-flow-react").first().waitFor();
      }
      assert.equal(await root.locator("[data-sample]").count(), 11);
      await checkControls(isB);
      widths.push(test.saveWidth);
      await checkInteractions(isB);
      await checkWorkflows(isB);
      await checkPreferences();
    }
    assert.equal(widths[0], widths[1]);
    assert.deepEqual(errors, []);
    report.push(test);
    await writeFile(path.join(out, "checks.json"), JSON.stringify(report, null, 2) + "\n");
  } catch (error) {
    console.log("failed", name, errors.slice(0, 3));
    await p.screenshot({ path: path.join(out, "failed-" + name + ".png") }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}
const browser = await chromium.launch({ channel: "chrome", args: ["--no-proxy-server"] });
try {
  if (offline) {
    const hash = createHash("sha256")
      .update(await readFile(standalone))
      .digest("hex");
    for (const width of [1280, 390]) await exercise(browser, "offline", width, hash);
  } else
    await withDatabase(repo, async (create) => {
      for (const [kind, dist] of [
        ["standalone", standalone],
        ["embedded", embeddedBuild],
      ]) {
        if (!dist) continue;
        const hash = createHash("sha256")
          .update(await readFile(path.join(dist, "index.html")))
          .digest("hex");
        await withWorkspace(
          create,
          repo,
          { pm: path.resolve(dist), intercept: frameHost },
          { projects: 1, tasksPerProject: 1 },
          async (fixture) => {
            for (const width of [1440, 390]) await exercise(browser, kind, width, hash, fixture);
          },
        );
      }
    });
} finally {
  await browser.close();
}
