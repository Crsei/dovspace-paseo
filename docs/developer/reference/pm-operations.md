# PM HTTP 操作索引

[返回指南](../pm-api.md) · 由 `npm run pm:docs:sync` 生成，请在来源处修改。

OpenAPI 3.1.0 · 193 条路径 · 209 个操作。按 operationId 搜索。路径占位符需替换，查询及请求头参数后缀 ? 表示可选。JSON 表示内联结构，详细字段见 `PM/docs/contracts/openapi.yaml`。认证栏只描述契约声明，具体权限按当前目标核对。

## 服务与账号

- `getAgentContexts` · `GET /api/v1/agent-contexts`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `authorizeAgentContext` · `POST /api/v1/agent-contexts/authorize`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `identifyBotsRoomMember` · `POST /api/v1/auth/bots-room`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `login` · `POST /api/v1/auth/login`
  - 未声明 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 429 / 503
- `logout` · `POST /api/v1/auth/logout`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getMe` · `GET /api/v1/auth/me`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getOnboarding` · `GET /api/v1/auth/onboarding`
  - PM 会话 · 成功 `OnboardingState` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `updateOnboarding` · `PATCH /api/v1/auth/onboarding`
  - PM 会话 · 请求 `UpdateOnboardingRequest` · 成功 `OnboardingState` · 200 / 400 / 401 / 409 / 503
- `lookupPasswordResetAction` · `POST /api/v1/auth/password-recovery/actions/lookup`
  - 未声明 · 请求 `RecoveryActionInput` · 成功 `PasswordResetActionLookup` · 200 / 400 / 401 / 403 / 409 / 429 / 503
- `recoverPasswordResetAction` · `POST /api/v1/auth/password-recovery/actions/recover`
  - 未声明 · 请求 `RecoveryActionInput` · 成功 `PasswordResetActionLookup` · 200 / 400 / 401 / 403 / 409 / 429 / 503
- `completePasswordRecovery` · `POST /api/v1/auth/password-recovery/complete`
  - 未声明 · 请求 `CompletePasswordRecovery` · 成功 `PasswordResetAction` · 200 / 400 / 401 / 403 / 409 / 429 / 503
- `inspectPasswordRecovery` · `POST /api/v1/auth/password-recovery/inspect`
  - 未声明 · 请求 `RecoveryToken` · 成功 `RecoveryInspection` · 200 / 400 / 401 / 403 / 409 / 429 / 503
- `requestPasswordRecovery` · `POST /api/v1/auth/password-recovery/requests`
  - 未声明 · 请求 `RecoveryRequest` · 成功 `RecoveryRequestResult` · 202 / 400 / 401 / 403 / 409 / 429 / 503
- `lookupRecoveryRequest` · `POST /api/v1/auth/password-recovery/requests/lookup`
  - 未声明 · 请求 `RecoveryRequestId` · 成功 `RecoveryRequestLookup` · 200 / 400 / 401 / 403 / 409 / 429 / 503
- `recoverRecoveryRequest` · `POST /api/v1/auth/password-recovery/requests/recover`
  - 未声明 · 请求 `RecoveryRequestId` · 成功 `RecoveryRequestLookup` · 200 / 400 / 401 / 403 / 409 / 429 / 503
- `register` · `POST /api/v1/auth/register`
  - 未声明 · 请求 `RegisterRequest` · 成功 `RegisterResponse` · 200 / 400 / 403 / 409 / 413 / 429 / 503
- `getAccountSecurity` · `GET /api/v1/auth/security`
  - PM 会话 · 成功 `AccountSecurity` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAccountSecurityAction` · `GET /api/v1/auth/security/actions/{actionId}`
  - PM 会话 · 成功 `AccountSecurityActionLookup` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `recoverAccountSecurityAction` · `POST /api/v1/auth/security/actions/{actionId}/recover`
  - PM 会话 · 请求 `RecoverAccountSecurityAction` · 成功 `AccountSecurityActionLookup` · 200 / 400 / 401 / 403 / 404 / 409 / 429 / 503
- `changeOwnPassword` · `POST /api/v1/auth/security/password`
  - PM 会话 · 请求 `ChangeOwnPassword` · 成功 `AccountSecurityAction` · 200 / 400 / 401 / 403 / 404 / 409 / 429 / 503
- `beginRecoveryEmail` · `POST /api/v1/auth/security/recovery-email`
  - PM 会话 · 请求 `BeginRecoveryEmail` · 成功 `AccountSecurityAction` · 200 / 400 / 401 / 403 / 409 / 429 / 503
- `cancelRecoveryEmail` · `POST /api/v1/auth/security/recovery-email/cancel`
  - PM 会话 · 请求 `CancelRecoveryEmail` · 成功 `AccountSecurityAction` · 200 / 400 / 401 / 403 / 409 / 429 / 503
- `confirmRecoveryEmail` · `POST /api/v1/auth/security/recovery-email/confirm`
  - PM 会话 · 请求 `ConfirmRecoveryEmail` · 成功 `AccountSecurityAction` · 200 / 400 / 401 / 403 / 409 / 429 / 503
- `unbindRecoveryEmail` · `POST /api/v1/auth/security/recovery-email/unbind`
  - PM 会话 · 请求 `UnbindRecoveryEmail` · 成功 `AccountSecurityAction` · 200 / 400 / 401 / 403 / 409 / 429 / 503
- `revokeOwnSessions` · `POST /api/v1/auth/security/sessions/revoke`
  - PM 会话 · 请求 `RevokeOwnSessions` · 成功 `AccountSecurityAction` · 200 / 400 / 401 / 403 / 404 / 409 / 429 / 503
- `receiveAutomationWebhook` · `POST /api/v1/automation-webhooks/{endpointId}`
  - 未声明 · 请求 `JSON` · 成功 `JSON` · 200 / 202 / 400 / 401 / 409 / 413
- `getCapabilities` · `GET /api/v1/capabilities`
  - 未声明 · 成功 `Capabilities` · 200
- `acceptMemberInvitation` · `POST /api/v1/invitations/accept`
  - 未声明 · 请求 `JSON` · 成功 `InvitationAccept` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 429 / 503
- `inspectMemberInvitation` · `POST /api/v1/invitations/inspect`
  - 未声明 · 请求 `JSON` · 成功 `InvitationInspect` · 200 / 400 / 403 / 404 / 409 / 410 / 429 / 503
- `getMemberInvitationAcceptance` · `POST /api/v1/invitations/receipt`
  - 未声明 · 请求 `JSON` · 成功 `InvitationReceipt` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 429 / 503
- `setup` · `POST /api/v1/setup`
  - 未声明 · 请求 `SetupRequest` · 成功 `SetupResponse` · 200 / 400 / 403 / 409 / 413 / 429 / 503
- `setupStatus` · `GET /api/v1/setup/status`
  - 未声明 · 成功 `InstanceSetupStatus` · 200 / 400 / 403 / 503
- `getWorkspaceCreation` · `GET /api/v1/workspace-creations/{key}`
  - PM 会话 · 成功 `WorkspaceCreationResult` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `recoverWorkspaceCreation` · `POST /api/v1/workspace-creations/{key}/recover`
  - PM 会话 · 请求 `WorkspaceCreationRecoveryRequest` · 成功 `WorkspaceCreationResult` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listWorkspaces` · `GET /api/v1/workspaces`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `createWorkspace` · `POST /api/v1/workspaces`
  - PM 会话 · 参数 `header Idempotency-Key` · 请求 `WorkspaceCreationRequest` · 成功 `WorkspaceCreationResult` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getLiveness` · `GET /health/live`
  - 未声明 · 成功 `JSON` · 200
- `getReadiness` · `GET /health/ready`
  - 未声明 · 成功 `Readiness` · 200 / 503
- `getOpenApi` · `GET /openapi.json`
  - 未声明 · 成功 `JSON` · 200

## agent-file-area

- `saveWorkspaceAgentFileArea` · `PUT /api/v1/workspaces/{workspaceId}/agent-file-area`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## agent-storage-settings

- `getAgentStorageSettings` · `GET /api/v1/workspaces/{workspaceId}/agent-storage-settings`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `saveAgentStorageSettings` · `PUT /api/v1/workspaces/{workspaceId}/agent-storage-settings`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## agent-tools

- `listPmAgentTools` · `GET /api/v1/workspaces/{workspaceId}/agent-tools`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `callPmAgentTool` · `POST /api/v1/workspaces/{workspaceId}/agent-tools/call`
  - PM 会话 · 请求 `PmToolRequest` · 成功 `PmToolCallRecord` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listPmAgentCoreFiles` · `GET /api/v1/workspaces/{workspaceId}/agent-tools/core-files`
  - PM 会话 · 参数 `projectId` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `reconcilePmAgentTool` · `POST /api/v1/workspaces/{workspaceId}/agent-tools/result`
  - PM 会话 · 请求 `PmToolRequest` · 成功 `PmToolCallRecord` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## artifact-versions

- `downloadArtifactVersion` · `GET /api/v1/workspaces/{workspaceId}/artifact-versions/{id}/content`
  - PM 会话 · 成功 `application/octet-stream` · 200 / 400 / 401 / 403 / 404 / 503
- `getArtifactCopyOrigin` · `GET /api/v1/workspaces/{workspaceId}/artifact-versions/{id}/copy-origin`
  - PM 会话 · 成功 `ArtifactCopyOriginResponse` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## automations

- `getAutomationCapabilities` · `GET /api/v1/workspaces/{workspaceId}/automations/capabilities`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listAutomationStudioDefinitions` · `GET /api/v1/workspaces/{workspaceId}/automations/definitions`
  - PM 会话 · 参数 `cursor?, projectId?, quickAccess?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `createAutomationStudioDefinition` · `POST /api/v1/workspaces/{workspaceId}/automations/definitions`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationStudioDefinition` · `GET /api/v1/workspaces/{workspaceId}/automations/definitions/{id}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `updateAutomationStudioDefinition` · `PUT /api/v1/workspaces/{workspaceId}/automations/definitions/{id}`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `deleteAutomationStudioDefinition` · `DELETE /api/v1/workspaces/{workspaceId}/automations/definitions/{id}`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `runAutomationStudioDefinition` · `POST /api/v1/workspaces/{workspaceId}/automations/definitions/{id}/run`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `setAutomationStudioDefinitionStatus` · `POST /api/v1/workspaces/{workspaceId}/automations/definitions/{id}/status`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `testAutomationStudioDefinition` · `POST /api/v1/workspaces/{workspaceId}/automations/definitions/{id}/test`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `validateAutomationStudioConfig` · `POST /api/v1/workspaces/{workspaceId}/automations/definitions/validate`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listAutomationEventEndpoints` · `GET /api/v1/workspaces/{workspaceId}/automations/event-endpoints`
  - PM 会话 · 参数 `projectId?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `saveAutomationEventEndpoint` · `PUT /api/v1/workspaces/{workspaceId}/automations/event-endpoints/{id}`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listAutomationWebhookReceipts` · `GET /api/v1/workspaces/{workspaceId}/automations/event-endpoints/{id}/events`
  - PM 会话 · 参数 `cursor?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `revokeAutomationEventEndpoint` · `POST /api/v1/workspaces/{workspaceId}/automations/event-endpoints/{id}/revoke`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listAutomationStudioExecutions` · `GET /api/v1/workspaces/{workspaceId}/automations/executions`
  - PM 会话 · 参数 `cursor?, definitionId?, projectId?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationStudioExecution` · `GET /api/v1/workspaces/{workspaceId}/automations/executions/{id}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `cancelAutomationStudioExecution` · `POST /api/v1/workspaces/{workspaceId}/automations/executions/{id}/cancel`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationStudioExecutionLogs` · `GET /api/v1/workspaces/{workspaceId}/automations/executions/{id}/logs`
  - PM 会话 · 参数 `cursor?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `queryAutomationStudioExecution` · `POST /api/v1/workspaces/{workspaceId}/automations/executions/{id}/query`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationGitSync` · `GET /api/v1/workspaces/{workspaceId}/automations/git-sync`
  - PM 会话 · 参数 `projectId` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `saveAutomationGitSync` · `PUT /api/v1/workspaces/{workspaceId}/automations/git-sync`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `checkAutomationGitSync` · `POST /api/v1/workspaces/{workspaceId}/automations/git-sync/check`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationGitReceipt` · `GET /api/v1/workspaces/{workspaceId}/automations/git-sync/receipts/{requestId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `reconcileAutomationGitSync` · `POST /api/v1/workspaces/{workspaceId}/automations/git-sync/reconcile`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `runAutomationGitSync` · `POST /api/v1/workspaces/{workspaceId}/automations/git-sync/sync`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationIntegrationReceipt` · `GET /api/v1/workspaces/{workspaceId}/automations/integration-receipts/{id}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listAutomationIntegrations` · `GET /api/v1/workspaces/{workspaceId}/automations/integrations`
  - PM 会话 · 参数 `projectId?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `saveAutomationIntegration` · `PUT /api/v1/workspaces/{workspaceId}/automations/integrations/{id}`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `revokeAutomationIntegration` · `POST /api/v1/workspaces/{workspaceId}/automations/integrations/{id}/revoke`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `verifyAutomationIntegration` · `POST /api/v1/workspaces/{workspaceId}/automations/integrations/{id}/verify`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listAutomationManagedMcpDefinitions` · `GET /api/v1/workspaces/{workspaceId}/automations/integrations/definitions`
  - PM 会话 · 参数 `projectId` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationIntegrationOperation` · `GET /api/v1/workspaces/{workspaceId}/automations/integrations/operations/{id}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `executeAutomationScopedIntegration` · `POST /api/v1/workspaces/{workspaceId}/automations/integrations/runtime`
  - 自动化令牌 · 请求 `JSON` · 成功 `JSON` · 200 / 401 / 403 / 409 / 503
- `editPmAutomationCandidate` · `PATCH /api/v1/workspaces/{workspaceId}/automations/pm/executions/{executionId}/candidates/{candidateId}`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `applyPmAutomationCandidate` · `POST /api/v1/workspaces/{workspaceId}/automations/pm/executions/{executionId}/candidates/{candidateId}/apply`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `ignorePmAutomationCandidate` · `POST /api/v1/workspaces/{workspaceId}/automations/pm/executions/{executionId}/candidates/{candidateId}/ignore`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `previewPmAutomationCandidate` · `POST /api/v1/workspaces/{workspaceId}/automations/pm/executions/{executionId}/candidates/{candidateId}/preview`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `getPmAutomationResult` · `GET /api/v1/workspaces/{workspaceId}/automations/pm/executions/{executionId}/result`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `publishPmAutomationResult` · `POST /api/v1/workspaces/{workspaceId}/automations/pm/executions/{executionId}/result`
  - 自动化令牌 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `getPmAutomationSnapshot` · `GET /api/v1/workspaces/{workspaceId}/automations/pm/executions/{executionId}/snapshot`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `capturePmAutomationSnapshot` · `POST /api/v1/workspaces/{workspaceId}/automations/pm/executions/{executionId}/snapshot`
  - 自动化令牌 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `getPmAutomationReceipt` · `GET /api/v1/workspaces/{workspaceId}/automations/pm/receipts/{requestId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `receivePmAutomationSignal` · `POST /api/v1/workspaces/{workspaceId}/automations/pm/signals`
  - 信号签名 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `recordPmAutomationVisit` · `POST /api/v1/workspaces/{workspaceId}/automations/pm/visits`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `getAutomationReceipt` · `GET /api/v1/workspaces/{workspaceId}/automations/receipts/{requestId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listAutomationRules` · `GET /api/v1/workspaces/{workspaceId}/automations/rules`
  - PM 会话 · 参数 `cursor?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `createAutomationRule` · `POST /api/v1/workspaces/{workspaceId}/automations/rules`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `updateAutomationRule` · `PUT /api/v1/workspaces/{workspaceId}/automations/rules/{id}`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `deleteAutomationRule` · `DELETE /api/v1/workspaces/{workspaceId}/automations/rules/{id}`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `runAutomationRule` · `POST /api/v1/workspaces/{workspaceId}/automations/rules/{id}/run`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `setAutomationRuleStatus` · `POST /api/v1/workspaces/{workspaceId}/automations/rules/{id}/status`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listAutomationRuns` · `GET /api/v1/workspaces/{workspaceId}/automations/runs`
  - PM 会话 · 参数 `cursor?, ruleId?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationRun` · `GET /api/v1/workspaces/{workspaceId}/automations/runs/{id}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationStudioCapabilities` · `GET /api/v1/workspaces/{workspaceId}/automations/studio-capabilities`
  - PM 会话 · 参数 `projectId, actionKind?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationStudioReceipt` · `GET /api/v1/workspaces/{workspaceId}/automations/studio-receipts/{requestId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `testAutomationReport` · `POST /api/v1/workspaces/{workspaceId}/automations/test`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `uploadAutomationScriptBundle` · `POST /api/v1/workspaces/{workspaceId}/automations/transfer/bundles`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationScriptBundleReceipt` · `GET /api/v1/workspaces/{workspaceId}/automations/transfer/bundles/receipts/{requestId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `exportAutomationDefinition` · `GET /api/v1/workspaces/{workspaceId}/automations/transfer/definitions/{id}`
  - PM 会话 · 参数 `format?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `importAutomationDefinition` · `POST /api/v1/workspaces/{workspaceId}/automations/transfer/imports`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getAutomationImportReceipt` · `GET /api/v1/workspaces/{workspaceId}/automations/transfer/imports/{requestId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `previewAutomationImport` · `POST /api/v1/workspaces/{workspaceId}/automations/transfer/preview`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## change-history

- `readChangeHistoryDetail` · `GET /api/v1/workspaces/{workspaceId}/change-history/{changeId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `acknowledgeChangeHistory` · `POST /api/v1/workspaces/{workspaceId}/change-history/acknowledge`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `readTaskAttention` · `POST /api/v1/workspaces/{workspaceId}/change-history/attention`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `compareChangeHistory` · `POST /api/v1/workspaces/{workspaceId}/change-history/compare`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `queryChangeHistory` · `POST /api/v1/workspaces/{workspaceId}/change-history/query`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## changes

- `getChanges` · `GET /api/v1/workspaces/{workspaceId}/changes`
  - PM 会话 · 参数 `projectId?, after?` · 成功 `Changes` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 503

## commands

- `executeCommand` · `POST /api/v1/workspaces/{workspaceId}/commands`
  - PM 会话 · 请求 `Command` · 成功 `CommandReceipt` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 503
- `getCommandReceipt` · `GET /api/v1/workspaces/{workspaceId}/commands/{commandId}`
  - PM 会话 · 成功 `CommandReceipt` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `recoverCommand` · `POST /api/v1/workspaces/{workspaceId}/commands/{commandId}/recover`
  - PM 会话 · 请求 `JSON` · 成功 `CommandReceipt` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503

## core

- `getCoreCreationAttempt` · `GET /api/v1/workspaces/{workspaceId}/core/creation-attempts/{key}`
  - PM 会话 · 参数 `kind?` · 成功 `CoreCreationAttempt` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `recoverCoreCreationAttempt` · `POST /api/v1/workspaces/{workspaceId}/core/creation-attempts/{key}/recover`
  - PM 会话 · 参数 `kind?` · 请求 `JSON` · 成功 `CoreCreationAttempt` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `queryCoreGraph` · `POST /api/v1/workspaces/{workspaceId}/core/graph`
  - PM 会话 · 请求 `GraphQuery` · 成功 `GraphData` · 200 / 400 / 401 / 403 / 404 / 422 / 503

## dashboard

- `getPersonalDashboard` · `GET /api/v1/workspaces/{workspaceId}/dashboard/personal`
  - PM 会话 · 成功 `PersonalDashboard` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getPlanningDashboard` · `GET /api/v1/workspaces/{workspaceId}/dashboard/planning`
  - PM 会话 · 成功 `PlanningDashboard` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getPortfolioDashboard` · `GET /api/v1/workspaces/{workspaceId}/dashboard/portfolio`
  - PM 会话 · 成功 `PortfolioDashboard` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getSprintsDashboard` · `GET /api/v1/workspaces/{workspaceId}/dashboard/sprints`
  - PM 会话 · 成功 `SprintsDashboard` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getTimeDashboard` · `GET /api/v1/workspaces/{workspaceId}/dashboard/time`
  - PM 会话 · 成功 `TimeDashboard` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## document-sources

- `listDocumentSources` · `GET /api/v1/workspaces/{workspaceId}/document-sources`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `readDocumentSourceContent` · `GET /api/v1/workspaces/{workspaceId}/document-sources/{sourceId}/content`
  - PM 会话 · 参数 `path` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `listDocumentSourceFiles` · `GET /api/v1/workspaces/{workspaceId}/document-sources/{sourceId}/files`
  - PM 会话 · 参数 `cursor?, limit?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `mutateDocumentSource` · `POST /api/v1/workspaces/{workspaceId}/document-sources/{sourceId}/operations`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `queryDocumentSourceMutation` · `GET /api/v1/workspaces/{workspaceId}/document-sources/{sourceId}/operations/{operationId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `configureDocumentSources` · `PUT /api/v1/workspaces/{workspaceId}/document-sources/configuration`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503
- `listDocumentSourceDirectories` · `GET /api/v1/workspaces/{workspaceId}/document-sources/directories`
  - PM 会话 · 参数 `path?, projectId?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 422 / 503

## entities

- `listEntities` · `GET /api/v1/workspaces/{workspaceId}/entities`
  - PM 会话 · 参数 `kind, projectId?, visibility?, limit?, after?` · 成功 `EntityPage` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getEntity` · `GET /api/v1/workspaces/{workspaceId}/entities/{id}`
  - PM 会话 · 成功 `Entity` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## events

- `subscribeEvents` · `GET /api/v1/workspaces/{workspaceId}/events`
  - PM 会话 · 参数 `projectId?, after?, header Last-Event-ID?` · 成功 `text/event-stream` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 503

## identity

- `getWorkspaceIdentity` · `GET /api/v1/workspaces/{workspaceId}/identity`
  - PM 会话 · 成功 `WorkspaceIdentity` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## im

- `getImSettings` · `GET /api/v1/workspaces/{workspaceId}/im`
  - PM 会话 · 成功 `ImSettings` · 200 / 400 / 401 / 403 / 404 / 409 / 429 / 503
- `setImBindingNotify` · `PATCH /api/v1/workspaces/{workspaceId}/im/bindings/{bindingId}`
  - PM 会话 · 请求 `JSON` · 成功 `ImBinding` · 200 / 400 / 401 / 403 / 404 / 409 / 429 / 503
- `revokeImBinding` · `POST /api/v1/workspaces/{workspaceId}/im/bindings/{bindingId}/revoke`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 429 / 503
- `createImLinkCode` · `POST /api/v1/workspaces/{workspaceId}/im/link-codes`
  - PM 会话 · 请求 `JSON` · 成功 `ImLinkCode` · 200 / 400 / 401 / 403 / 404 / 409 / 429 / 503

## local-projects

- `listLocalProjectDirectories` · `GET /api/v1/workspaces/{workspaceId}/local-projects/directories`
  - PM 会话 · 参数 `path?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `initializeLocalProject` · `POST /api/v1/workspaces/{workspaceId}/local-projects/initializations`
  - PM 会话 · 参数 `header Idempotency-Key` · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `getLocalProjectInitialization` · `GET /api/v1/workspaces/{workspaceId}/local-projects/initializations/{key}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `recoverLocalProjectInitialization` · `POST /api/v1/workspaces/{workspaceId}/local-projects/initializations/{key}/recover`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `previewLocalProject` · `POST /api/v1/workspaces/{workspaceId}/local-projects/preview`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `probeLocalProjectPath` · `POST /api/v1/workspaces/{workspaceId}/local-projects/probe`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `getLocalProjectLocation` · `GET /api/v1/workspaces/{workspaceId}/local-projects/projects/{projectId}/location`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `migrateLocalProject` · `POST /api/v1/workspaces/{workspaceId}/local-projects/projects/{projectId}/migrate`
  - PM 会话 · 参数 `header Idempotency-Key` · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `relocateLocalProject` · `POST /api/v1/workspaces/{workspaceId}/local-projects/projects/{projectId}/relocate`
  - PM 会话 · 参数 `header Idempotency-Key` · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `getLocalProjectSettings` · `GET /api/v1/workspaces/{workspaceId}/local-projects/settings`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503
- `saveLocalProjectSettings` · `PUT /api/v1/workspaces/{workspaceId}/local-projects/settings`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 500 / 503

## members

- `listMembers` · `GET /api/v1/workspaces/{workspaceId}/members`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getMemberDirectory` · `GET /api/v1/workspaces/{workspaceId}/members/directory`
  - PM 会话 · 成功 `MemberDirectory` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listMemberInvitations` · `GET /api/v1/workspaces/{workspaceId}/members/invitations`
  - PM 会话 · 成功 `InvitationList` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## notification-inbox

- `getNotificationInbox` · `GET /api/v1/workspaces/{workspaceId}/notification-inbox`
  - PM 会话 · 参数 `origin?, after?, through?` · 成功 `NotificationInboxPage` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## organization

- `getWorkspaceOrganization` · `GET /api/v1/workspaces/{workspaceId}/organization`
  - PM 会话 · 成功 `WorkspaceOrganization` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## people

- `lookupPeopleAccount` · `GET /api/v1/workspaces/{workspaceId}/people/account`
  - PM 会话 · 参数 `email` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listPeopleCandidates` · `GET /api/v1/workspaces/{workspaceId}/people/candidates`
  - PM 会话 · 参数 `purpose, projectId?, q?, after?, limit?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getMemberHandover` · `GET /api/v1/workspaces/{workspaceId}/people/handovers/{operationId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `continueMemberHandover` · `POST /api/v1/workspaces/{workspaceId}/people/handovers/{operationId}/continue`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `reconcileMemberHandover` · `POST /api/v1/workspaces/{workspaceId}/people/handovers/{operationId}/reconcile`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getSelfDepartureReceipt` · `GET /api/v1/workspaces/{workspaceId}/people/members/{userId}/departure-receipts/{commandId}`
  - PM 会话 · 成功 `CommandReceipt` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listMemberHandovers` · `GET /api/v1/workspaces/{workspaceId}/people/members/{userId}/handovers`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getMemberDepartureImpact` · `GET /api/v1/workspaces/{workspaceId}/people/members/{userId}/impact`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `readProjectPeople` · `GET /api/v1/workspaces/{workspaceId}/people/projects/{projectId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## projects

- `saveProjectAgentFileArea` · `PUT /api/v1/workspaces/{workspaceId}/projects/{projectId}/agent-file-area`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getProjectAudit` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/audit`
  - PM 会话 · 参数 `cursor?, limit?, commandId?, operationId?` · 成功 `ProjectAuditPage` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getDisplayContext` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/display-context`
  - PM 会话 · 参数 `taskIds?, batchId?, studyId?, buildId?, locale?` · 成功 `DisplayContext` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 413 / 422 / 429 / 503
- `setDisplayPreferences` · `PUT /api/v1/workspaces/{workspaceId}/projects/{projectId}/display-preferences`
  - PM 会话 · 请求 `DisplayPreferenceInput` · 成功 `DisplayPreference` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 413 / 422 / 429 / 503
- `requestDisplay` · `POST /api/v1/workspaces/{workspaceId}/projects/{projectId}/display-requests`
  - PM 会话 · 请求 `DisplayRequest` · 成功 `DisplayReceipt` · 202 / 400 / 401 / 403 / 404 / 409 / 410 / 413 / 422 / 429 / 503
- `getDisplayRequest` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/display-requests/{requestId}`
  - PM 会话 · 成功 `DisplayReceipt` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 413 / 422 / 429 / 503
- `cancelDisplayRequest` · `POST /api/v1/workspaces/{workspaceId}/projects/{projectId}/display-requests/{requestId}/cancel`
  - PM 会话 · 成功 `DisplayReceipt` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 413 / 422 / 429 / 503
- `getDisplay` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/displays/{displayId}`
  - PM 会话 · 参数 `version?` · 成功 `DisplayRevision` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 413 / 422 / 429 / 503
- `getDisplayFacts` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/displays/{displayId}/facts`
  - PM 会话 · 参数 `version, sourceId?, key?, after?, limit?` · 成功 `DisplayFactPage` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 413 / 422 / 429 / 503
- `recordDisplayFeedback` · `POST /api/v1/workspaces/{workspaceId}/projects/{projectId}/displays/{displayId}/feedback`
  - PM 会话 · 请求 `DisplayFeedback` · 成功 `DisplayFeedbackResult` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 413 / 422 / 429 / 503
- `projectKnowledge` · `POST /api/v1/workspaces/{workspaceId}/projects/{projectId}/knowledge`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getProjectMentionCandidates` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/mention-candidates`
  - PM 会话 · 参数 `q?, after?, limit?` · 成功 `MentionCandidatesPage` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `readProductChanges` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/product-changes`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 503
- `actOnProductChange` · `POST /api/v1/workspaces/{workspaceId}/projects/{projectId}/product-changes`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 503
- `inspectProductChange` · `POST /api/v1/workspaces/{workspaceId}/projects/{projectId}/product-changes/inspect`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 503
- `readProductRoadmap` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/product-roadmap`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `changeProductRoadmap` · `POST /api/v1/workspaces/{workspaceId}/projects/{projectId}/product-roadmap`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `readProductDesign` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/product-roadmap/design/{versionId}`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 503
- `inspectProductRoadmapOperation` · `POST /api/v1/workspaces/{workspaceId}/projects/{projectId}/product-roadmap/inspect`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `planResultLayout` · `POST /api/v1/workspaces/{workspaceId}/projects/{projectId}/result-layout`
  - PM 会话 · 请求 `ResultLayoutRequest` · 成功 `ResultLayoutReply` · 200 / 400 / 401 / 403 / 404 / 409 / 410 / 413 / 422 / 429 / 503
- `taskBrief` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/brief`
  - PM 会话 · 参数 `revision, stage, bodyOffset?, bodyLimit?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `searchTaskKnowledge` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/knowledge`
  - PM 会话 · 参数 `revision, query, projectIds?, limit?, cursor?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `listPaseoRuns` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/paseo-runs`
  - PM 会话 · 参数 `cursor?` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 413 / 503
- `recordPaseoRun` · `POST /api/v1/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/paseo-runs`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 201 / 400 / 401 / 403 / 404 / 409 / 413 / 503
- `readTaskProductDecisions` · `GET /api/v1/workspaces/{workspaceId}/projects/{projectId}/tasks/{taskId}/product-decisions`
  - PM 会话 · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 422 / 503
- `getProjectDirectory` · `GET /api/v1/workspaces/{workspaceId}/projects/directory`
  - PM 会话 · 成功 `ProjectDirectory` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getProjectExtras` · `GET /api/v1/workspaces/{workspaceId}/projects/extras`
  - PM 会话 · 成功 `ProjectExtras` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## settings

- `getSettings` · `GET /api/v1/workspaces/{workspaceId}/settings`
  - PM 会话 · 成功 `SettingsSnapshot` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `updateSetting` · `PATCH /api/v1/workspaces/{workspaceId}/settings`
  - PM 会话 · 请求 `UpdateSetting` · 成功 `SettingEntry` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getSettingActivity` · `GET /api/v1/workspaces/{workspaceId}/settings/activity`
  - PM 会话 · 参数 `key` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getSettingHistory` · `GET /api/v1/workspaces/{workspaceId}/settings/history`
  - PM 会话 · 参数 `key` · 成功 `SettingHistory` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `manageRetirement` · `POST /api/v1/workspaces/{workspaceId}/settings/retirement`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## tasks

- `getTaskComments` · `GET /api/v1/workspaces/{workspaceId}/tasks/{taskId}/comments`
  - PM 会话 · 参数 `projectId, after?, limit?` · 成功 `TaskCommentsPage` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getTaskCommentHistory` · `GET /api/v1/workspaces/{workspaceId}/tasks/{taskId}/comments/{commentId}/history`
  - PM 会话 · 参数 `projectId, after?, limit?` · 成功 `TaskCommentHistoryPage` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getTaskMentionCandidates` · `GET /api/v1/workspaces/{workspaceId}/tasks/{taskId}/mention-candidates`
  - PM 会话 · 参数 `projectId, q?, after?, limit?` · 成功 `MentionCandidatesPage` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## teams

- `getTeamDirectory` · `GET /api/v1/workspaces/{workspaceId}/teams/directory`
  - PM 会话 · 成功 `TeamDirectory` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getTeamWorkload` · `GET /api/v1/workspaces/{workspaceId}/teams/workload`
  - PM 会话 · 成功 `TeamWorkload` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## webhook-deliveries

- `getWebhookDelivery` · `GET /api/v1/workspaces/{workspaceId}/webhook-deliveries/{deliveryId}`
  - PM 会话 · 成功 `WebhookDeliveryDetail` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## webhooks

- `getWebhooks` · `GET /api/v1/workspaces/{workspaceId}/webhooks`
  - PM 会话 · 成功 `WebhookOverview` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `getWebhookDeliveries` · `GET /api/v1/workspaces/{workspaceId}/webhooks/{endpointId}/deliveries`
  - PM 会话 · 参数 `cursor?, limit?` · 成功 `WebhookDeliveryPage` · 200 / 400 / 401 / 403 / 404 / 409 / 503

## workflow-task-transitions

- `applyWorkflowTaskTransition` · `POST /api/v1/workspaces/{workspaceId}/workflow-task-transitions`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
- `reconcileWorkflowTaskTransition` · `POST /api/v1/workspaces/{workspaceId}/workflow-task-transitions/reconcile`
  - PM 会话 · 请求 `JSON` · 成功 `JSON` · 200 / 400 / 401 / 403 / 404 / 409 / 503
