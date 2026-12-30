import type { Page } from "@playwright/test";
import { test, expect } from "../support/fixtures";
import { openAgentRoute, seedMockAgentWorkspace } from "../support/helpers/mock-agent";
import { daemonWsRoutePattern } from "../support/helpers/daemon-port";
import { fillComposerDraft, expectComposerDraft } from "../support/helpers/composer";
import {
  chooseQuestionOption,
  continueToNextQuestion,
  fillQuestionAnswer,
} from "../support/helpers/questions";

test.use({ hasTouch: true });

async function changeDisplay(page: Page, mode: string) {
  await page.getByTestId("chat-display-menu").click();
  await page.getByTestId("chat-display-" + mode).click();
}

// Inject failure into one of the mock provider's completed shell calls. Do not
// launch anything, and leave the subsequent successful command in the timeline.
async function failFirstShell(page: Page, agentId: string) {
  let failed: string | undefined;
  const calls = new Set<string>();
  await page.routeWebSocket(daemonWsRoutePattern(), (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((data) => server.send(data));
    server.onMessage((data) => {
      const raw = data.toString();
      if (!raw.includes('"tool_call"') || !raw.includes(agentId)) return ws.send(data);
      const input = JSON.parse(raw);
      let changed = false;
      function visit(value: unknown) {
        if (!value || typeof value !== "object") return;
        const item = value as Record<string, unknown>;
        if (
          item.type === "tool_call" &&
          typeof item.callId === "string" &&
          item.status === "completed"
        ) {
          calls.add(item.callId);
          const detail = item.detail as Record<string, unknown> | undefined;
          if (detail?.type === "shell") {
            failed ??= item.callId;
            if (item.callId === failed) {
              detail.exitCode = 1;
              detail.output = "Missing March 1";
              detail.command = "npm test -- weekly-report";
              item.status = "failed";
              item.error = "Missing March 1";
              changed = true;
            }
          }
          return;
        }
        for (const child of Object.values(item)) visit(child);
      }
      visit(input);
      ws.send(changed ? JSON.stringify(input) : data);
    });
  });
  return () => calls.size;
}

test("the failed command and original edit remain inspectable across display modes", async ({
  page,
}, info) => {
  test.setTimeout(150000);
  await page.setViewportSize({ width: 1440, height: 930 });
  await page.addInitScript(() =>
    localStorage.setItem(
      "@paseo:app-settings",
      JSON.stringify({ chatDisplay: "collapseToolCalls", autoExpandReasoning: true }),
    ),
  );
  const session = await seedMockAgentWorkspace({
    repoPrefix: "weekly-failure-",
    title: "Weekly report",
    model: "ten-second-stream",
  });
  try {
    const count = await failFirstShell(page, session.agentId);
    await openAgentRoute(page, session);
    await session.client.sendAgentMessage(session.agentId, "Investigate the weekly export");
    await session.client.waitForFinish(session.agentId, 30000);
    const group = page
      .getByTestId("tool-call-group")
      .filter({ hasText: /Failed/i })
      .first();
    await expect(group).toBeVisible();
    const original = count();
    await group.scrollIntoViewIfNeeded();
    const originalTop = await group.evaluate((el) => Math.round(el.getBoundingClientRect().top));
    await group.getByRole("button").first().press("Enter");
    await group.getByTestId("work-filter-failed").click();
    const filteredTop = await group.evaluate((el) => Math.round(el.getBoundingClientRect().top));
    expect(Math.abs(originalTop - filteredTop)).toBeLessThanOrEqual(4);
    await expect(group.getByTestId("tool-call-badge")).toHaveCount(1);
    await group.getByTestId("tool-call-badge").first().getByRole("button").first().press("Enter");
    await expect(group).toContainText("Missing March 1");
    await page.screenshot({ path: info.outputPath("failure.png") });
    await group.getByTestId("work-filter-files").click();
    await group.getByTestId("tool-call-badge").first().getByRole("button").first().press("Enter");
    await expect(group).toContainText("NEAR_BOTTOM_PX");
    await page.screenshot({ path: info.outputPath("diff.png") });
    await fillComposerDraft(page, "include March 1");
    const prompt = page.getByTestId("user-message").first();
    await prompt.scrollIntoViewIfNeeded();
    await expect(prompt).toBeInViewport();
    for (const mode of ["full", "collapseTurns", "collapseToolCalls"]) {
      await changeDisplay(page, mode);
      await expectComposerDraft(page, "include March 1");
      await expect(prompt).toBeInViewport();
      await expect(page.getByText(/end of synthetic stream/).last()).toBeVisible();
      if (mode === "collapseTurns")
        await expect(page.getByTestId("turn-summary").first()).toContainText(/failed/i);
      if (mode === "full") await expect(page.getByText(/weekly-report/).first()).toBeVisible();
    }
    await expect(group).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await group.getByRole("button").first().click();
    const sheet = page.getByTestId("tool-call-group-sheet");
    await sheet.getByTestId("work-filter-failed").tap();
    await expect(sheet.getByTestId("tool-call-badge")).toHaveCount(1);
    await expect(sheet).toContainText("weekly-report");
    await page.screenshot({ path: info.outputPath("compact-failure.png") });
    expect(count()).toEqual(original);
  } catch (error) {
    await page.screenshot({ path: info.outputPath("diagnostic.png") });
    throw error;
  } finally {
    await session.cleanup();
  }
});

test("compact questions keep answers when keyboard space shrinks or display mode changes", async ({
  page,
}, info) => {
  test.setTimeout(150000);
  const session = await seedMockAgentWorkspace({
    repoPrefix: "weekly-question-",
    title: "Weekly questions",
    initialPrompt: "Emit synthetic questions.",
  });
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAgentRoute(page, session);
    const card = page.getByTestId("question-form-card").first();
    await expect(card).toBeVisible();
    for (const mode of ["full", "collapseToolCalls", "collapseTurns"]) {
      await changeDisplay(page, mode);
      await expect(card).toBeVisible();
      await expect(card.getByText("App", { exact: true })).toBeInViewport({ ratio: 1 });
    }
    await page.addStyleTag({
      content:
        '[data-testid="question-form-card"] [dir=auto] { font-size: 22px !important; line-height: 30px !important }',
    });
    await chooseQuestionOption(page, "App");
    await continueToNextQuestion(page);
    await chooseQuestionOption(page, "Behind feature flag");
    await continueToNextQuestion(page);
    await page.setViewportSize({ width: 390, height: 490 });
    await fillQuestionAnswer(page, {
      question: "What success criteria should we use?",
      answer: "March 1 must be included",
    });
    const submit = card.getByTestId("question-form-primary-action");
    await submit.scrollIntoViewIfNeeded();
    await expect(submit).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath("large-answer.png") });
    await card.getByTestId("question-form-question-nav-1").click();
    await card.getByTestId("question-form-question-nav-3").click();
    await expect(card).toBeVisible();
    await expect(card.locator("textarea,input").first()).toHaveValue("March 1 must be included");
    await card.getByTestId("question-form-dismiss").click();
    await expect(card).toBeHidden();
  } catch (error) {
    await page.screenshot({ path: info.outputPath("diagnostic.png") });
    throw error;
  } finally {
    await session.cleanup();
  }
});

test("approval remains actionable in each display mode and chat preferences survive reload", async ({
  page,
}, info) => {
  test.setTimeout(150000);
  const session = await seedMockAgentWorkspace({
    repoPrefix: "weekly-approval-",
    title: "Weekly approval",
    initialPrompt: "Emit synthetic plan approval.",
  });
  try {
    await openAgentRoute(page, session);
    const approval = page.getByTestId("permission-plan-card");
    await expect(approval).toBeVisible();
    for (const mode of ["collapseTurns", "full", "collapseToolCalls"]) {
      await changeDisplay(page, mode);
      await expect(approval).toHaveCount(1);
      await expect(approval).toContainText("README");
    }
    await page.reload({ waitUntil: "commit" });
    await expect(approval).toBeVisible();
    await expect(page.getByTestId("chat-display-menu")).toContainText("Collapse tool calls");
    await page.goto("/settings/chat");
    const preview = page.getByTestId("chat-display-preview");
    await expect(preview).toContainText("Collapse tool calls");
    const selected = () =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem("@paseo:app-settings") ?? "{}").chatDisplay,
      );
    const before = await selected();
    await preview.getByText("Mobile", { exact: true }).click();
    await expect(preview).toContainText("Needs input");
    await page.screenshot({ path: info.outputPath("settings-mobile.png") });
    await preview.getByText("Desktop", { exact: true }).click();
    expect(await selected()).toBe(before);
    await page.reload({ waitUntil: "commit" });
    await expect(preview).toContainText("Collapse tool calls");
  } finally {
    await session.cleanup();
  }
});
