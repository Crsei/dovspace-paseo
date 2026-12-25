// Isolated, deterministic execution adapter for the real Bots dispatcher and
// Workbench ledger. No model credentials, running daemon or shared plugin data.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { tsImport } from "tsx/esm/api";

const bots = (relative) => tsImport("../../../dovspace-bots/" + relative + ".ts", import.meta.url);
export async function deliveryRoom(directory, ref, readTask) {
  const { TeamRooms } = await bots("server/team-chat");
  const { TeamDispatch } = await bots("server/team-dispatch");
  const { BotSchema, TeamSchema, BOT_LABEL } = await bots("shared/bot");
  const { PM_SCOPE_METADATA } = await bots("shared/pm");
  const { Ledger } = await tsImport(
    "../../../dovspace-workbench/server/ledger.ts",
    import.meta.url,
  );
  const { workspaceId, projectId, taskId, revision } = ref;
  const scope = { teamId: "weekly", workspaceId, projectId };
  const pm = { workspaceId, projectIds: [projectId], defaultProjectId: projectId, snapshotAt: "" };
  const members = ["lead", "developer"].map((id) =>
    BotSchema.parse({ id, name: id, pm, provider: "local", createdAt: "", updatedAt: "" }),
  );
  const team = TeamSchema.parse({
    id: "weekly",
    name: "周报",
    leadBotId: "lead",
    memberIds: ["developer"],
    createdAt: "",
    updatedAt: "",
  });
  async function authorize(s) {
    assert.deepEqual(s, scope);
    const task = await readTask();
    assert.equal(task.id, taskId);
    assert.equal(task.projectId, projectId);
    assert.equal(task.workspaceId, workspaceId);
    assert.equal(task.data.sourceRevision, revision);
    return { team, lead: members[0], members, pm };
  }
  const rooms = new TeamRooms(
    {
      require: authorize,
      requireLive: authorize,
      task: async (s, id) => {
        await authorize(s);
        assert.equal(id, taskId);
        return { id, title: "周报导出支持跨月日期范围" };
      },
      knowledge: async (s, bot, input) => {
        await authorize(s);
        assert.equal(input.taskId, taskId);
        return { revision, text: "只验证本项目的日期边界。" };
      },
    },
    path.join(directory, "rooms"),
  );
  const runs = new Map();
  const api = {
    agents: {
      list: async ({ filter }) => ({
        entries: [...runs.values()]
          .filter((a) => Object.entries(filter.labels).every(([k, v]) => a.labels[k] === v))
          .map((agent) => ({ agent })),
        pageInfo: { hasMore: false },
      }),
      ref: (id) => ({
        setMetadata: async (patch) => Object.assign(runs.get(id).metadata, patch),
        timeline: {
          refetch: async () => ({
            agent: runs.get(id),
            entries: [
              { item: { type: "user_message", text: "导出周报" } },
              { item: { type: "assistant_message", text: runs.get(id).reply } },
            ],
          }),
        },
      }),
    },
  };
  const dispatch = new TeamDispatch(rooms, { requirePaseo: () => api }, async (input) => {
    await input.beforeCreate();
    assert.equal(input.labels["dovspace-bots.task"], taskId);
    assert.equal(input.labels["dovspace-bots.task-revision"], revision);
    assert.ok(!runs.has(input.agentId));
    runs.set(input.agentId, {
      id: input.agentId,
      status: "running",
      labels: { [BOT_LABEL]: input.bot.id, ...input.labels },
      metadata: { [PM_SCOPE_METADATA]: input.scope, ...input.metadata },
      attentionReason: null,
      reply: "",
    });
    return { agentId: input.agentId, workspaceId: "weekly-fixture" };
  });
  const start = await rooms.send({
    scope,
    clientRequestId: randomUUID(),
    text: "跨月周报需要导出结束日。",
    taskRef: taskId,
    discussionOnly: true,
  });
  await dispatch.step();
  assert.equal(runs.size, 0);
  const input = {
    scope,
    clientRequestId: randomUUID(),
    text: "核实项目时区，验证跨月导出。",
    taskRef: taskId,
    mentionRefs: ["developer"],
    expectedRecipients: ["developer"],
    replyTo: start.message.id,
  };
  const { message } = await rooms.send(input);
  await dispatch.step();
  assert.equal((await rooms.send(input)).message.id, message.id);
  await dispatch.step();
  assert.equal(runs.size, 1, "a repeated message must result in one dispatch");
  const run = [...runs.values()][0];
  const ledger = new Ledger(path.join(directory, "ledger"));
  const connection = { hostId: "fixture", api: "local-fixture" };
  const binding = ledger.reserve(connection, ref, "weekly-fixture", "周报", "fixture", input.text);
  ledger.ready(binding.agentId);
  function record() {
    const id = randomUUID();
    const evidence = {
      runId: id,
      hostId: connection.hostId,
      paseoWorkspaceId: "weekly-fixture",
      agentId: binding.agentId,
      revision,
      finishedAt: new Date().toISOString(),
      outcome: "completed",
      branch: null,
      commit: null,
      changedFiles: null,
      tests: [],
      pullRequest: null,
    };
    ledger.save(binding.agentId, evidence);
    ledger.failed(binding.agentId, id, "Fixture: disconnected before acknowledgement");
    assert.equal(ledger.run(binding.agentId, id).state, "pending");
    return {
      id,
      ack: () => {
        ledger.acknowledge(binding.agentId, id);
        assert.equal(ledger.run(binding.agentId, id).state, "published");
      },
    };
  }
  return {
    discussion: start.message.id,
    dispatch: message.id,
    agent: run.id,
    session: binding.agentId,
    record,
    async finish(reply) {
      Object.assign(run, { status: "idle", attentionReason: "finished", reply });
      await dispatch.step();
      const page = await rooms.list({ scope });
      assert.ok(page.messages.some((m) => m.text.includes(reply)));
      assert.equal(runs.size, 1);
      assert.equal(ledger.recent(binding.agentId).length, 2);
    },
    async close() {
      await dispatch.stop();
      ledger.close();
    },
  };
}
