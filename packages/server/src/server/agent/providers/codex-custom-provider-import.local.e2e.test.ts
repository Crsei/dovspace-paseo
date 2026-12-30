import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, test } from "vitest";

import { createTestLogger } from "../../../test-utils/test-logger.js";
import { spawnProcess } from "../../../utils/spawn.js";
import { CodexAppServerAgentClient, CodexAppServerAgentSession } from "./codex-app-server-agent.js";

// Runs the real `codex` binary against a local Responses endpoint standing in
// for a custom provider's OPENAI_BASE_URL, so no login is needed.

function sse(events: Array<Record<string, unknown>>): string {
  return events
    .map((event) => `event: ${String(event.type)}\ndata: ${JSON.stringify(event)}\n\n`)
    .join("");
}

function finalAnswer(): string {
  return sse([
    { type: "response.created", response: { id: "resp-1" } },
    {
      type: "response.output_item.done",
      item: {
        type: "message",
        role: "assistant",
        id: "msg-1",
        content: [{ type: "output_text", text: "done" }],
      },
    },
    {
      type: "response.completed",
      response: {
        id: "resp-1",
        usage: {
          input_tokens: 0,
          input_tokens_details: null,
          output_tokens: 0,
          output_tokens_details: null,
          total_tokens: 0,
        },
      },
    },
  ]);
}

async function startResponsesEndpoint(): Promise<{
  baseUrl: string;
  server: Server;
  requestCount: () => number;
}> {
  let requests = 0;
  const server = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      if (req.method !== "POST" || req.url !== "/v1/responses") {
        res.statusCode = 404;
        res.end();
        return;
      }
      requests += 1;
      res.setHeader("content-type", "text/event-stream");
      res.end(finalAnswer());
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no server address");
  return {
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    server,
    requestCount: () => requests,
  };
}

async function closeServer(server: Server): Promise<void> {
  server.close();
  await once(server, "close");
}

describe("Codex custom provider import list", () => {
  const cleanups: Array<() => void | Promise<void>> = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).toReversed()) await cleanup();
  });

  test.runIf(process.platform === "linux")(
    "reads and syncs a locked Codex thread without a writer, then continues the original after release",
    async () => {
      const home = mkdtempSync(path.join(os.tmpdir(), "codex-writer-home-"));
      const cwd = mkdtempSync(path.join(os.tmpdir(), "codex-writer-cwd-"));
      cleanups.push(() => rmSync(home, { recursive: true, force: true }));
      cleanups.push(() => rmSync(cwd, { recursive: true, force: true }));
      const { baseUrl, server } = await startResponsesEndpoint();
      cleanups.push(() => closeServer(server));
      const client = new CodexAppServerAgentClient(
        createTestLogger(),
        { env: { CODEX_HOME: home, OPENAI_BASE_URL: baseUrl, OPENAI_API_KEY: "test-key" } },
        { customProvider: { id: "my-codex", label: "My Codex", extends: "codex" } },
      );
      const config = { provider: "codex", cwd, model: "mock-model" };
      const context = { config, storedConfig: config };
      const original = await client.createSession(config);
      const list = () => client.listImportableSessions({ cwd, projectImport: true });
      let handle: string;
      try {
        await original.run("original question");
        handle = original.describePersistence()!.sessionId;
        expect((await list())[0]?.details).toMatchObject({ state: "idle", writerLocked: true });
        const reader = await client.resumeSession(
          { sessionId: handle, metadata: { codexProjectLink: true } },
          config,
          undefined,
          { purpose: "history" },
        );
        try {
          const readMessages = async () => {
            const items = [];
            for await (const event of reader.streamHistory()) {
              if (event.type === "timeline" && event.item.type === "user_message")
                items.push(event.item.text);
            }
            return items;
          };
          expect(await readMessages()).toEqual(["original question"]);
          expect(await reader.linkedHistoryState!()).toEqual({ changed: false, state: "occupied" });
          await original.run("external follow-up");
          expect((await reader.linkedHistoryState!()).changed).toBe(true);
          expect(await readMessages()).toEqual(["original question", "external follow-up"]);
          expect(await reader.linkedHistoryState!()).toEqual({ changed: false, state: "occupied" });
        } finally {
          await reader.close();
        }
      } finally {
        await original.close();
      }
      expect(
        (await list()).find((row) => row.providerHandleId === handle)?.details?.writerLocked,
      ).toBeFalsy();
      const resumed = await client.importSession({ cwd, providerHandleId: handle }, context);
      try {
        expect(resumed.persistence.sessionId).toBe(handle);
        expect(JSON.stringify(resumed.timeline)).toContain("external follow-up");
        await resumed.session.run("continue the original");
        expect(resumed.session.describePersistence()?.sessionId).toBe(handle);
        expect((await list()).map((s) => s.providerHandleId)).toEqual([handle]);
      } finally {
        await resumed.session.close();
      }
    },
    120_000,
  );

  test.each([
    { providerId: "my-codex", seedLegacy: false, seedBuiltin: false },
    { providerId: "ollama", seedLegacy: false, seedBuiltin: false },
    { providerId: "my-codex", seedLegacy: true, seedBuiltin: false },
    { providerId: "ollama", seedLegacy: false, seedBuiltin: true },
  ])(
    "lists and imports sessions for $providerId (legacy: $seedLegacy, native: $seedBuiltin)",
    async ({ providerId, seedLegacy, seedBuiltin }) => {
      const codexHome = mkdtempSync(path.join(os.tmpdir(), "codex-custom-import-home-"));
      const cwd = mkdtempSync(path.join(os.tmpdir(), "codex-custom-import-cwd-"));
      cleanups.push(() => rmSync(codexHome, { recursive: true, force: true }));
      cleanups.push(() => rmSync(cwd, { recursive: true, force: true }));
      const { baseUrl, server, requestCount } = await startResponsesEndpoint();
      cleanups.push(() => closeServer(server));

      const logger = createTestLogger();
      if (seedLegacy || seedBuiltin) {
        // Seed an old custom session or a native built-in session with real Codex.
        const environment = {
          ...process.env,
          CODEX_HOME: codexHome,
          CODEX_OSS_BASE_URL: baseUrl,
          OPENAI_API_KEY: "test-key",
        };
        const legacy = new CodexAppServerAgentSession(
          { provider: "codex", cwd, model: "mock-model" },
          null,
          logger,
          async () =>
            spawnProcess("codex", ["app-server"], { cwd, env: environment, stdio: "pipe" }),
          {
            environment,
            customCodexConfig: {
              model_provider: providerId,
              model_providers: seedBuiltin
                ? {}
                : {
                    [providerId]: {
                      name: "My Codex",
                      base_url: baseUrl,
                      wire_api: "responses",
                      env_key: "OPENAI_API_KEY",
                      requires_openai_auth: false,
                    },
                  },
            },
          },
        );
        try {
          await legacy.run("hello from the legacy provider");
        } finally {
          await legacy.close();
        }
      }
      const customCodex = new CodexAppServerAgentClient(
        logger,
        { env: { CODEX_HOME: codexHome, OPENAI_BASE_URL: baseUrl, OPENAI_API_KEY: "test-key" } },
        { customProvider: { id: providerId, label: "My Codex", extends: "codex" } },
      );
      const stockCodex = new CodexAppServerAgentClient(logger, { env: { CODEX_HOME: codexHome } });

      const session = await customCodex.createSession({
        provider: "codex",
        cwd,
        model: "mock-model",
      });
      try {
        await session.run("hello from the custom provider");
      } finally {
        await session.close();
      }

      const customSessions = await customCodex.listImportableSessions({ cwd });
      const stockSessions = await stockCodex.listImportableSessions({ cwd });

      expect(customSessions.map((entry) => entry.firstPromptPreview).sort()).toEqual(
        seedLegacy
          ? ["hello from the custom provider", "hello from the legacy provider"]
          : ["hello from the custom provider"],
      );
      expect(stockSessions).toEqual([]);

      const config = { provider: "codex", cwd, model: "mock-model" };
      const sessionToImport = seedLegacy
        ? customSessions.find(
            (entry) => entry.firstPromptPreview === "hello from the legacy provider",
          )!
        : customSessions[0];
      const imported = await customCodex.importSession(
        { providerHandleId: sessionToImport.providerHandleId, cwd },
        { config, storedConfig: config },
      );
      const requestsBeforeImportedTurn = requestCount();
      try {
        await imported.session.run("hello again after import");
      } finally {
        await imported.session.close();
      }
      expect(requestCount()).toBeGreaterThan(requestsBeforeImportedTurn);
    },
    120_000,
  );
});
