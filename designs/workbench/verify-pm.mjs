// Run after build.mjs. Never reads an operator profile or uses a shared workspace.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { withDatabase, withWorkspace } from "../../scripts/pm/projects-fixture.mjs";
import { name, publication, title } from "./publication.mjs";
import { exercise } from "./verify.mjs";
const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const web = pm + "apps/web/dist";
const out = fileURLToPath(new URL("../../artifacts/workbench-demo/", import.meta.url));
const source = readFileSync(out + "workbench.html");
const hash = createHash("sha256").update(source).digest("hex");
const projectId = "PRJ-001",
  taskId = "TASK-001";
await withDatabase(pm, (create) =>
  withWorkspace(
    create,
    pm,
    { pm: web, paseo: web },
    { projects: 1, tasksPerProject: 1 },
    async ({ fixture: f, workspace, origin, cookie }) => {
      assert.match(origin, /^http:\/\/127\.0\.0\.1:/);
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
      assert.equal(artifactVersion.data.sha256, hash);
      const content = publication(artifactVersion.id);
      const post = await f.command(
        "CreateTaskComment",
        { content },
        { extra: { projectId, targetId: taskId } },
      );
      assert.equal(post.version, 1);
      const posted = await f.request(
        `/api/v1/workspaces/${workspace}/tasks/${taskId}/comments?projectId=${projectId}&limit=100`,
      );
      assert.equal(posted.body.items.find((i) => i.id === post.id).content, content);
      console.log("Isolated PM verified publication and file", hash);
      const results = [];
      const browser = await chromium.launch({
        executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
        args: ["--no-sandbox"],
      });
      try {
        for (const width of [1440, 390]) {
          const context = await browser.newContext({
            viewport: { width, height: width === 390 ? 844 : 900 },
            locale: "zh-CN",
            timezoneId: "Asia/Shanghai",
          });
          await context.addCookies([cookie]);
          const page = await context.newPage();
          const errors = [];
          page.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
          page.setDefaultNavigationTimeout(45000);
          page.setDefaultTimeout(20000);
          try {
            await page.goto(
              `${origin}/pm/${workspace}/projects/${projectId}/workbench?view=recent`,
              { waitUntil: "domcontentloaded" },
            );
            await page.locator(`[data-wb-key="release:${post.id}:1"]`).click();
            await page.waitForURL(
              (url) =>
                url.searchParams.get("display") === post.id &&
                url.searchParams.get("version") === "1",
            );
            const host = page.locator(`dialog iframe[title="${name}"]:visible`);
            const frame = host.contentFrame().frameLocator("iframe");
            const staticPreview = async () => {
              await host.waitFor();
              assert.equal(await host.getAttribute("sandbox"), "");
              const inner = host.contentFrame().locator("iframe");
              await inner.waitFor();
              assert.equal(await inner.getAttribute("sandbox"), "");
              assert.equal(await inner.getAttribute("srcdoc"), source.toString());
            };
            const play = page.getByRole("button", { name: "信任并运行此文件", exact: true });
            await play.scrollIntoViewIfNeeded();
            await staticPreview();
            await page.screenshot({ path: out + "pm-" + width + "-before.png" });
            const stop = page.getByRole("button", { name: "停止并重置", exact: true }).first();
            // Chrome 138 can omit a nested srcdoc from Playwright's frame tree.
            // Re-open only when the outer frame has no instrumented child.
            const attach = async () => {
              for (let attempt = 1; attempt <= 4; attempt++) {
                await play.click();
                await stop.waitFor();
                await host.contentFrame().locator('iframe[sandbox="allow-scripts"]').waitFor();
                await page.waitForTimeout(600);
                const outer = await (await host.elementHandle()).contentFrame();
                if (outer?.childFrames().length) {
                  await frame.locator("#bench:not([inert])").waitFor();
                  return attempt;
                }
                console.log("Chrome did not attach inner frame", width, attempt);
                await stop.click();
                await play.waitFor();
                await staticPreview();
              }
              throw new Error("Chrome did not attach to the application frame");
            };
            const attachments = await attach();
            await page.mouse.move(0, 0);
            await page.screenshot({ path: out + "pm-" + width + "-after.png" });
            const firstFrame = await host.screenshot();
            const viewport = await frame.locator("body").evaluate(() => [innerWidth, innerHeight]);
            console.log("PM reader", width, "app surface", viewport);
            await page.getByRole("button", { name: "全屏查看", exact: true }).click();
            await frame.locator('[data-do="version"][data-val="1"]').click();
            await page.screenshot({ path: out + "pm-" + width + "-fullscreen.png" });
            await page.getByRole("button", { name: "退出全屏", exact: true }).click();
            assert.equal(await frame.locator(".table > div").count(), 12);
            await frame.locator('[data-do="version"][data-val="2"]').click();
            await exercise(frame, width, out + "embedded-", true);
            await page.getByRole("button", { name: "停止并重置", exact: true }).first().click();
            await play.waitFor();
            await staticPreview();
            await play.click();
            await page.getByRole("button", { name: "停止并重置", exact: true }).first().waitFor();
            // Check the visible surface, including the selected version, after PM replaces both frames.
            await host.waitFor();
            await page.mouse.move(0, 0);
            let restored = false;
            for (let attempt = 0; attempt < 10 && !restored; attempt++) {
              await page.waitForTimeout(120);
              restored = firstFrame.equals(await host.screenshot());
            }
            assert.ok(restored, "Restart must restore the original rendered surface");
            assert.deepEqual(errors, []);
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            );
            results.push({ width, viewport, attachments, stoppedAndReset: true });
          } catch (e) {
            console.error(
              "During",
              width,
              errors,
              (await page.locator("body").innerText()).slice(-400),
            );
            await page.screenshot({ path: out + "pm-error.png" });
            throw e;
          } finally {
            await context.close();
          }
        }
        writeFileSync(
          out + "pm-checks.json",
          JSON.stringify({ sha256: hash, results, browser: browser.version() }, null, 2),
        );
      } finally {
        await browser.close();
      }
    },
  ),
);
