import { isDeepStrictEqual } from "node:util";
import {
  AgentPermissionRequestPayloadSchema,
  type AgentPermissionResponseMessage,
} from "@getpaseo/protocol/messages";
import type { Logger } from "pino";

import type { AgentPermissionResponse, AgentPermissionResult } from "./agent-sdk-types.js";
import { startAgentRun, type AgentRunController } from "./agent-prompt.js";

export interface PermissionResponseAgentManager extends AgentRunController {
  respondToPermission(
    agentId: string,
    requestId: string,
    response: AgentPermissionResponse,
  ): Promise<AgentPermissionResult | void>;
}

export interface RespondToAgentPermissionParams {
  agentManager: PermissionResponseAgentManager;
  agentId: string;
  requestId: string;
  response: AgentPermissionResponse;
  reviewed?: AgentPermissionResponseMessage["reviewed"];
  logger: Logger;
}

export async function respondToAgentPermission(
  params: RespondToAgentPermissionParams,
): Promise<void> {
  const { agentManager, agentId, requestId, response, logger } = params;
  logger.debug(
    { agentId, requestId },
    `Handling permission response for agent ${agentId}, request ${requestId}`,
  );

  if (params.reviewed) {
    // Capture and compare immediately before provider submission; a fresh directory read alone is racy.
    const live = agentManager.getAgent(agentId);
    const pending = live?.pendingPermissions.get(requestId);
    if (
      !pending ||
      live?.activeTurnId !== params.reviewed.activeTurnId ||
      !isDeepStrictEqual(
        AgentPermissionRequestPayloadSchema.parse(JSON.parse(JSON.stringify(pending))),
        params.reviewed.request,
      )
    ) {
      throw new Error("agent_permission_changed");
    }
  }
  const result = await agentManager.respondToPermission(agentId, requestId, response);
  logger.debug({ agentId }, `Permission response forwarded to agent ${agentId}`);

  if (result?.followUpPrompt) {
    logger.debug({ agentId }, "Permission response requires follow-up turn, starting agent stream");
    if (params.reviewed) {
      const turn = agentManager.getAgent(agentId)?.activeTurnId ?? null;
      if (turn !== null && turn !== params.reviewed.activeTurnId)
        throw new Error("agent_permission_follow_up_not_started");
      // The provider already received the decision. A lost follow-up must not be retried as a new approval.
      try {
        await startAgentRun(agentManager, agentId, result.followUpPrompt, logger, {
          expectedActiveTurnId: turn,
        });
      } catch (cause) {
        throw new Error("agent_permission_follow_up_not_started", { cause });
      }
      return;
    }
    await startAgentRun(agentManager, agentId, result.followUpPrompt, logger, {
      replaceRunning: true,
    });
  }
}
