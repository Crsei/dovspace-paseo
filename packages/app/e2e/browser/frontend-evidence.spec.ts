import { fillComposerDraft, expectComposerDraft } from "../support/helpers/composer";
import { test, expect } from "../support/fixtures";
import { openAgentRoute, seedMockAgentWorkspace } from "../support/helpers/mock-agent";

test("compact answer progress and in-chat work filters preserve the conversation", async ({
  page,
}, info) => {
  test.setTimeout(200_000);
  const snap = async (name: string) => {
    await page.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });
  };
  await page.addInitScript(() =>
    localStorage.setItem("@paseo:app-settings", JSON.stringify({ chatDisplay: "collapseTurns" })),
  );
  for (const ask of [true, false]) {
    const session = await seedMockAgentWorkspace({
      repoPrefix: "weekly-report-",
      title: "Weekly report",
      model: "ten-second-stream",
      initialPrompt: ask
        ? "Choose the export settings. Emit synthetic questions."
        : "Review scroll anchoring while checking the weekly report.",
    });
    try {
      await page.setViewportSize(ask ? { width: 390, height: 844 } : { width: 1440, height: 930 });
      if (!ask) await session.client.waitForFinish(session.agentId, 30000);
      await openAgentRoute(page, session);
      if (ask) {
        const card = page.getByTestId("question-form-card").first();
        await expect(card).toBeVisible();
        await expect(card.getByTestId("question-form-progress")).toHaveText("0 / 3");
        await expect(card.getByText("App", { exact: true })).toBeInViewport({ ratio: 1 });
        await snap("question");
        await card.getByText("App", { exact: true }).click();
        await expect(card.getByTestId("question-form-progress")).toHaveText("1 / 3");
        await card.getByTestId("question-form-primary-action").click();
        await expect(card.getByTestId("question-form-current-question")).toContainText("rollout");
        await card.getByText("surface", { exact: true }).click();
        await expect(card.getByTestId("question-form-progress")).toHaveText("1 / 3");
      } else {
        const summary = page.getByTestId("turn-summary").first();
        await expect(summary).toBeVisible();
        const menu = page.getByTestId("chat-display-menu");
        await expect(menu).toBeVisible();
        const draft = "Keep the end date inclusive";
        await fillComposerDraft(page, draft);
        await snap("chat");
        const switchMode = async (mode: string) => {
          await menu.click();
          await page.getByTestId("chat-display-" + mode).click();
          await expectComposerDraft(page, draft);
        };
        await switchMode("collapseToolCalls");
        const group = page.getByTestId("tool-call-group").filter({ hasText: /file/i }).last();
        await expect(group).toBeVisible();
        await group.scrollIntoViewIfNeeded();
        const toggle = group.getByRole("button").first();
        await toggle.press("Enter");
        await snap("unfold");
        const files = page.getByTestId("work-filter-files").first();
        await expect(files).toBeVisible();
        await files.click();
        await expect(group).not.toContainText("simulate-stream-burst");
        await expect(group).toContainText("use-scroll-anchor");
        await snap("steps");
        await switchMode("full");
        await expect(page.getByTestId("tool-call-group")).toHaveCount(0);
        await switchMode("collapseTurns");
        await expect(summary).toBeVisible();
      }
    } catch (error) {
      await snap("diagnostic");
      throw error;
    } finally {
      await session.cleanup();
    }
  }
  await page.goto("/settings/chat");
  const preview = page.getByTestId("chat-display-preview");
  await expect(preview).toBeVisible();
  await preview.getByText("Mobile", { exact: true }).click();
  await snap("chat-settings");
});
