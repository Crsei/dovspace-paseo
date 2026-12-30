import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { test, expect } from "../support/fixtures";
import { seedMockAgentWorkspace, openAgentRoute } from "../support/helpers/mock-agent";
import {
  waitForQuestionPrompt,
  chooseQuestionOption,
  continueToNextQuestion,
  fillQuestionAnswer,
  submitQuestionAnswers,
} from "../support/helpers/questions";

test("weekly baseline: questions and replay of long output", async ({ page }, info) => {
  info.setTimeout(180_000);
  const out = process.env.WB_OUT ?? info.outputDir;
  await mkdir(out, { recursive: true });
  const samples: object[] = [];
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("Performance.enable");
  async function taskDuration() {
    const { metrics } = await devtools.send("Performance.getMetrics");
    return metrics.find((entry) => entry.name === "TaskDuration")!.value;
  }
  let lastDuration = await taskDuration();
  let requests = 0;
  page.on("request", () => requests++);
  const start = Date.now();
  await page.addInitScript(() => {
    let total = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        if (!Reflect.get(e, "hadRecentInput")) total += Number(Reflect.get(e, "value"));
      document.documentElement.dataset.observedCls = String(total);
    }).observe({ type: "layout-shift", buffered: true });
  });
  async function record(label: string, since: number) {
    const duration = await taskDuration();
    samples.push({
      label,
      ms: Date.now() - since,
      mainThreadMs: Math.round((duration - lastDuration) * 1000),
      requests,
      ...(await page.evaluate(() => ({
        scroll: Math.max(0, ...Array.from(document.querySelectorAll("*"), (el) => el.scrollTop)),
        focus: document.activeElement?.getAttribute("role") ?? document.activeElement?.tagName,
        cls: Number(document.documentElement.dataset.observedCls || 0),
        resources: performance.getEntriesByType("resource").length,
      }))),
    });
    lastDuration = duration;
    await page.screenshot({ path: path.join(out, label + ".png") });
  }
  const session = await seedMockAgentWorkspace({
    repoPrefix: "weekly-questions-",
    title: "TASK-001 · 跨月周报",
    initialPrompt: "Emit synthetic questions.",
  });
  try {
    await openAgentRoute(page, session);
    await waitForQuestionPrompt(page, 90_000);
    await record("chat-questions", start);
    await chooseQuestionOption(page, "App");
    await continueToNextQuestion(page);
    await chooseQuestionOption(page, "Behind feature flag");
    await continueToNextQuestion(page);
    await fillQuestionAnswer(page, {
      question: "What success criteria should we use?",
      answer: "Include March 1 in the CSV, Asia/Shanghai.",
    });
    await record("chat-third", start);
    await submitQuestionAnswers(page);
  } finally {
    await session.cleanup();
  }
  const response = [
    "## Weekly review",
    "A cross-month check. ".repeat(60),
    "| Date | CSV |\n|---|---|\n| Feb 29 | yes |\n| Mar 1 | no |",
    "```ts\nconst end = '2024-03-01';\n```",
    "```diff\n" +
      Array.from({ length: 120 }, (_, i) => "-old " + i + "\n+new " + i).join("\n") +
      "\n```",
    "Weekly replay complete",
  ].join("\n\n");
  const agent = await seedMockAgentWorkspace({
    repoPrefix: "weekly-history-",
    title: "TASK-001 · 核查",
    initialPrompt: "Check the exported dates.",
    featureValues: {
      mockStreamingAssistantResponse: response,
      mockStreamingAssistantIntervalMs: 1,
    },
  });
  try {
    lastDuration = await taskDuration();
    const opened = Date.now();
    await openAgentRoute(page, agent);
    const marker = page.getByText("Weekly replay complete", { exact: false }).first();
    await expect(marker).toBeVisible({ timeout: 60000 });
    await record("chat-report", opened);
    lastDuration = await taskDuration();
    const replay = Date.now();
    await page.reload({ waitUntil: "commit" });
    await expect(marker).toBeVisible({ timeout: 45000 });
    await record("chat-replay", replay);
    await writeFile(path.join(out, "chat.json"), JSON.stringify(samples, null, 2));
  } finally {
    await agent.cleanup();
  }
});
