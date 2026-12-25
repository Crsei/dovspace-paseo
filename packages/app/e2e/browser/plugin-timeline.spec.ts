import { expect, test } from "../support/fixtures";
import { submitMessageWithButton } from "../support/helpers/composer";
import { openAgentRoute, seedMockAgentWorkspace } from "../support/helpers/mock-agent";
import {
  expectChatHistoryAttachment,
  forkMostRecentAssistantTurnToNewTab,
  observeForkAttachment,
} from "../support/helpers/assistant-fork";
import { installDaemonWebSocketGate } from "../support/helpers/daemon-websocket-gate";
import {
  ASSISTANT_TEXT,
  withTimelinePlugin,
  viewInlineThinkingExample,
  requestPluginTimeline,
  interactWithStreamingCard,
  expectWholeCompletedCard,
  expectBothConsecutiveTools,
  trackPluginChatRecovery,
  reconnectPluginChat,
} from "../support/helpers/plugin-timeline";

test("bundled Intelligent UI renders assistant cards and the interactive demo", async ({
  page,
}, info) => {
  const session = await seedMockAgentWorkspace({
    repoPrefix: "ui-cards-",
    title: "Release checklist",
    initialPrompt: "How many tasks are ready for release, by project?",
    featureValues: {
      mockAssistantResponse: [
        "```ui",
        '$team = "Web"',
        'Card("Release checklist", [',
        '  Choice($team, ["Web", "Mobile"]),',
        '  Metric("Verified tasks", $team == "Web" ? "7 of 8" : "5 of 6")',
        "])",
        "```",
      ].join("\n"),
    },
  });
  try {
    await openAgentRoute(page, session);
    await expect(page.getByText("7 of 8", { exact: true })).toBeVisible();
    await page.getByText("Mobile", { exact: true }).click();
    await expect(page.getByText("5 of 6", { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("assistant-card.png") });
    await submitMessageWithButton(page, "/genui-demo ");
    await expect(page.getByText("Go with Pro", { exact: true })).toBeVisible();
    await page.getByText("Basic", { exact: true }).click();
    await expect(page.getByText("Go with Basic", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 820 });
    const suggest = page.getByRole("button", { name: "Suggest cards on next open", exact: true });
    await expect(suggest).toBeHidden();
    await expect(page.getByText("Go with Basic", { exact: true })).toBeInViewport();
    await page.screenshot({ path: info.outputPath("card-demo-mobile.png") });
    await page.getByRole("button", { name: /^Select model \(/ }).click();
    const capture = page.getByRole("button", {
      name: "Automatic session review (includes history)",
      exact: true,
    });
    await expect(suggest).toContainText("On");
    await expect(capture).toContainText("Off");
    await capture.scrollIntoViewIfNeeded();
    await expect(suggest).toBeInViewport({ ratio: 1 });
    await expect(capture).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath("card-preferences.png") });
  } finally {
    await session.cleanup();
  }
});

for (const width of [1100, 390]) {
  test(`assistant plugin receives the whole streaming message at width ${width}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const gate = await installDaemonWebSocketGate(page);
    await withTimelinePlugin(page, info, "assistant", async (agent) => {
      await requestPluginTimeline(agent);
      await interactWithStreamingCard(page);
      await agent.client.waitForFinish(agent.agentId, 30_000);
      await expectWholeCompletedCard(page);
      // Local state is checked during growth; the viewport remounts on the history handoff.
      const recovery = trackPluginChatRecovery(page);
      // A chat with a cached cursor answers current and never fetches, so hold the subscribe itself.
      gate.holdNextClientRequest("agent.timeline.set_subscription.request");
      await page.reload({ waitUntil: "domcontentloaded" });
      await gate.waitForHeldClientRequest();
      await recovery.expectCatalogWithoutRetransmission();
      gate.releaseHeldClientRequest();
      await expectWholeCompletedCard(page);
      await recovery.expectRecoveredWithoutRetransmission();
      recovery.reset();
      await reconnectPluginChat(page, gate);
      await recovery.expectRecoveredWithoutRetransmission();
      await expectWholeCompletedCard(page);
    });
  });
}

test("Overview preserves both consecutive tool plugin cards", async ({ page }, info) => {
  await withTimelinePlugin(page, info, "tools", async (agent) => {
    await requestPluginTimeline(agent);
    await agent.client.waitForFinish(agent.agentId, 30_000);
    await expectBothConsecutiveTools(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expectBothConsecutiveTools(page);
  });
});

test("inline-thinking example renders a streamed thought through host UI", async ({
  page,
}, info) => {
  await viewInlineThinkingExample(page, info);
});

test("plugin-transformed assistant reply keeps copy, fork, and turn duration in its footer", async ({
  page,
}, info) => {
  const forkAttachment = observeForkAttachment(page);
  await withTimelinePlugin(page, info, "assistant", async (agent) => {
    await requestPluginTimeline(agent);
    await agent.client.waitForFinish(agent.agentId, 30_000);
    await expectWholeCompletedCard(page);

    const footer = page.getByTestId("turn-footer").last();
    await expect(footer).toBeVisible();
    await expect(footer.getByRole("button", { name: "Copy turn" })).toBeVisible();
    await expect(footer.getByRole("button", { name: "Fork chat from here" })).toBeVisible();
    await expect(footer.getByText(/^Worked for /)).toBeVisible();

    await forkMostRecentAssistantTurnToNewTab(page);
    await expectChatHistoryAttachment(page);
    expect(await forkAttachment.waitForText()).toContain(ASSISTANT_TEXT);
  });
});
