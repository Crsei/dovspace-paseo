import { writeFile } from "node:fs/promises";
import { test, expect } from "../support/fixtures";
import { seedMockAgentWorkspace, openAgentRoute } from "../support/helpers/mock-agent";
import { holdAssistantStream } from "../support/helpers/agent-timeline-gate";
import { expectComposerVisible } from "../support/helpers/composer";
import {
  readScrollMetrics,
  scrollChatAwayFromBottom,
  waitForScrollableChat,
} from "../support/helpers/agent-bottom-anchor";

const text = [
  "## Weekly review",
  "A cross-month check. ".repeat(60),
  "| Date | CSV |\n|---|---|\n| Feb 29 | yes |\n| Mar 1 | no |",
  "```ts\nconst end = '2024-03-01';\n```",
  "```diff\n" +
    Array.from({ length: 120 }, (_, i) => "-old " + i + "\n+new " + i).join("\n") +
    "\n```",
  "Weekly replay complete",
].join("\n\n");

for (let sample = 1; sample <= Number(process.env.STREAM_SAMPLES ?? 1); sample++)
  test(
    "long report stays readable during streaming and after replay " + sample,
    async ({ page }, info) => {
      test.setTimeout(180000);
      await page.setViewportSize({ width: 1280, height: 800 });
      const devtools = await page.context().newCDPSession(page);
      await devtools.send("Performance.enable");
      const duration = async () =>
        (await devtools.send("Performance.getMetrics")).metrics.find(
          (entry) => entry.name === "TaskDuration",
        )!.value;
      await page.addInitScript(() => {
        let shifts = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries())
            if (!Reflect.get(entry, "hadRecentInput"))
              shifts += Number(Reflect.get(entry, "value"));
          document.documentElement.dataset.sampleCls = String(shifts);
        }).observe({ type: "layout-shift", buffered: true });
      });
      const cls = () =>
        page.evaluate(() => Number(document.documentElement.dataset.sampleCls ?? 0));
      const session = await seedMockAgentWorkspace({
        repoPrefix: "weekly-stream-",
        title: "Weekly export replay",
        featureValues: {
          mockStreamingAssistantResponse: text,
          mockStreamingAssistantIntervalMs: 2,
        },
      });
      const frames = await holdAssistantStream(page, session.agentId);
      try {
        await openAgentRoute(page, session);
        await expectComposerVisible(page);
        await frames.waitForInitialTimeline();
        const marker = page.getByText("Weekly replay complete", { exact: false }).first();
        const start = await duration(),
          initialCls = await cls();
        await session.client.sendAgentMessage(session.agentId, "Check February 29 to March 1.");
        await frames.showUntil("+new 60");
        await expect(page.getByTestId("assistant-message").last()).toContainText("+new 60");
        await waitForScrollableChat(page, { minScrollableDistance: 750, timeout: 45000 });
        await scrollChatAwayFromBottom(page, { deltaY: -380, minDistanceFromBottom: 200 });
        const away = await readScrollMetrics(page);
        frames.release();
        await session.client.waitForFinish(session.agentId, 45000);
        await expect(marker).toBeVisible({ timeout: 45000 });
        const finished = await readScrollMetrics(page);
        const message = page.getByTestId("assistant-message").last();
        const streamingMs = Math.round(((await duration()) - start) * 1000);
        const shifts = (await cls()) - initialCls;
        await expect(message).toContainText("2024-03-01");
        await expect(message).toContainText("+new 119");
        await expect(message.locator("table").first()).toBeVisible();
        expect(finished.contentHeight).toBeGreaterThan(away.contentHeight);
        expect(finished.distanceFromBottom).toBeGreaterThan(100);
        expect(Math.abs(finished.offsetY - away.offsetY)).toBeLessThan(30);
        const selected = await message.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const selection = window.getSelection()!;
          selection.removeAllRanges();
          selection.addRange(range);
          const value = selection.toString();
          selection.removeAllRanges();
          return value;
        });
        expect(selected).toContain("Weekly review");
        expect(selected).toContain("Weekly replay complete");
        await page.screenshot({ path: info.outputPath("report.png") });
        const previous = await message.innerText();
        const cpu = await duration();
        const now = Date.now();
        await page.reload({ waitUntil: "commit" });
        await expect(marker).toBeVisible({ timeout: 45000 });
        const replay = Date.now() - now;
        const replayMs = Math.round(((await duration()) - cpu) * 1000);
        expect(await message.innerText()).toBe(previous);
        const samples = {
          streamingMs,
          shifts,
          replay,
          replayMs,
          replayCls: await cls(),
          away,
          finished,
        };
        console.log("report metrics", JSON.stringify(samples));
        await writeFile(info.outputPath("metrics.json"), JSON.stringify(samples));
      } catch (error) {
        await page.screenshot({ path: info.outputPath("diagnostic.png") });
        throw error;
      } finally {
        frames.release();
        await session.cleanup();
      }
    },
  );
