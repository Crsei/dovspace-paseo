import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile, appendFile, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "../support/fixtures";
import { seedWorkspace } from "../support/helpers/seed-client";
import { gotoAppShell } from "../support/helpers/app";

// Real Codex app-server, synthetic rollouts. Never contact a model or use the user's home.
test.skip(process.platform !== "linux", "Exercises the Linux Codex writer lock");
test.use({
  e2eDaemonEnvironment: async ({ browserName: _browserName }, provide) => {
    const home = await mkdtemp(path.join(tmpdir(), "codex-link-"));
    try {
      await mkdir(path.join(home, "tmp"));
      await provide({
        HOME: home,
        TMPDIR: path.join(home, "tmp"),
        CODEX_HOME: path.join(home, ".codex"),
      });
    } finally {
      await rm(home, { recursive: true, force: true });
    }
  },
});

function turn(id: string, prompt: string, answer: string) {
  const rows = [
    {
      type: "event_msg",
      payload: {
        type: "task_started",
        turn_id: id,
        model_context_window: 20000,
        collaboration_mode_kind: "default",
      },
    },
    {
      type: "response_item",
      payload: { type: "message", role: "user", content: [{ type: "input_text", text: prompt }] },
    },
    {
      type: "event_msg",
      payload: {
        type: "user_message",
        message: prompt,
        images: [],
        local_images: [],
        text_elements: [],
      },
    },
    {
      type: "response_item",
      payload: {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: answer }],
      },
    },
    { type: "event_msg", payload: { type: "agent_message", message: answer } },
    {
      type: "event_msg",
      payload: { type: "task_complete", turn_id: id, last_agent_message: answer },
    },
  ];
  return (
    rows.map((row) => JSON.stringify({ timestamp: new Date().toISOString(), ...row })).join("\n") +
    "\n"
  );
}

async function seedThread(home: string, cwd: string, id: string) {
  const timestamp = new Date().toISOString();
  const dir = path.join(home, "sessions", ...timestamp.slice(0, 10).split("-"));
  const locks = path.join(home, "thread-writer-locks");
  await mkdir(dir, { recursive: true });
  await mkdir(locks, { recursive: true });
  const rollout = path.join(
    dir,
    "rollout-" + timestamp.slice(0, 19).replaceAll(":", "-") + "-" + id + ".jsonl",
  );
  const header = {
    timestamp,
    type: "session_meta",
    payload: {
      id,
      timestamp,
      cwd,
      originator: "codex_cli_rs",
      cli_version: "0.179.0",
      source: "cli",
      model_provider: "openai",
      base_instructions: { text: "fixture" },
    },
  };
  const initial =
    JSON.stringify(header) +
    "\n" +
    turn("first", "Verify the February export", "Checked the dates.") +
    Array.from({ length: 4 }, (_, i) =>
      turn("turn-" + i, "Check date " + i, "Confirmed date " + i),
    ).join("");
  await writeFile(rollout, initial);
  const writer = spawn("flock", [
    "-x",
    path.join(locks, id + ".lock"),
    "sh",
    "-c",
    "echo ready; cat",
  ]);
  await once(writer.stdout, "data");
  return { writer, rollout, initial, dir };
}

for (const width of [1280, 390]) {
  test(`links and continues a locked original Codex session at ${width}px`, async ({
    page,
    e2eDaemonEnvironment,
  }, info) => {
    test.setTimeout(180000);
    const workspace = await seedWorkspace({ repoPrefix: "calendar-" });
    const id =
      width === 1280
        ? "019a0000-0111-7333-8444-000000000001"
        : "019a0000-0111-7333-8444-000000000002";
    const { writer, rollout, initial, dir } = await seedThread(
      e2eDaemonEnvironment.CODEX_HOME!,
      workspace.repoPath,
      id,
    );
    try {
      await page.addInitScript(() =>
        localStorage.setItem("@paseo:app-settings", JSON.stringify({ language: "zh-CN" })),
      );
      await page.setViewportSize({ width, height: 844 });
      await gotoAppShell(page);
      if (width === 390) await page.getByTestId("menu-button").first().click();
      else await page.getByTestId("sidebar-project-row-" + workspace.projectKey).hover();
      await page.getByTestId("sidebar-project-kebab-" + workspace.projectKey).click();
      await page.getByTestId("sidebar-project-menu-import-" + workspace.projectKey).click();
      await page.getByTestId("project-import-provider-codex").click({ timeout: 45000 });
      const row = page.getByTestId("project-import-row-" + id);
      await expect(row).toContainText("已占用", { timeout: 35000 });
      await page.getByTestId("project-import-all").click();
      await expect(page.getByText("已选 1 个", { exact: true })).toBeVisible();
      await page.screenshot({ path: info.outputPath("locked.png") });
      await page.getByTestId("project-import-review").click();
      await expect(page.getByTestId("project-import-sessions")).toHaveCount(0, { timeout: 40000 });
      const reader = page.getByTestId("codex-link-reader");
      const resume = page.getByTestId("codex-link-continue");
      const composer = page.getByTestId("message-input-root").filter({ visible: true });
      const sidebar = page.getByTestId("project-linked-" + id);
      await expect(reader).toContainText("其他客户端", { timeout: 30000 });
      // The oldest answer precedes the six-message discovery preview.
      await expect(page.getByText("Checked the dates.", { exact: true }).first()).toBeVisible();
      await expect(composer).toHaveCount(0);
      await expect(page.getByTestId("rewind-menu-trigger")).toHaveCount(0);
      await expect(resume).toHaveCount(0);
      expect(await readFile(rollout, "utf8")).toBe(initial);
      const next = turn("new", "Follow up", "From the other client");
      const split = next.indexOf("\n") + 1;
      await appendFile(rollout, next.slice(0, split));
      await expect(reader).toContainText("运行中", { timeout: 35000 });
      await expect(resume).toHaveCount(0);
      await appendFile(rollout, next.slice(split));
      const latest = page.getByText("From the other client", { exact: true });
      await expect(latest.first()).toBeVisible({ timeout: 35000 });
      await expect(page.getByText("Checked the dates.", { exact: true })).toHaveCount(1);
      await page.screenshot({ path: info.outputPath("synced.png") });
      await page.reload();
      if (width === 390) await page.getByTestId("menu-button").first().click();
      await expect(sidebar).toBeInViewport();
      await sidebar.click();
      await expect(latest.first()).toBeVisible();
      await expect(reader).toContainText("其他客户端");
      expect(await readFile(rollout, "utf8")).toBe(initial + next);
      writer.stdin.end();
      await expect(resume).toBeVisible({ timeout: 20000 });
      await page.screenshot({ path: info.outputPath("ready.png") });
      await resume.click();
      await expect(composer.first()).toBeVisible({ timeout: 35000 });
      await expect(latest.first()).toBeVisible();
      expect(
        (await readdir(dir)).filter((name) => name.endsWith(".jsonl") && name.includes(id)),
      ).toEqual([path.basename(rollout)]);
      await page.screenshot({ path: info.outputPath("resumed.png") });
    } finally {
      writer.stdin.end();
      await workspace.cleanup();
    }
  });
}
