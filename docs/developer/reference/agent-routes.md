# Agent HTTP 路由索引

[返回指南](../agent-api.md) · 由 `npm run pm:docs:sync` 生成，请在来源处修改。

来自 `PM/apps/server/agent/src/app.ts` 的 228 个方法与路径组合。按服务直连路径列出，经过 PM 网关时在前面加 `/agent`。用实际值替换冒号参数。排除中间件、内部接口、独立的 MCP 和 OAuth 路径及 WebSocket 升级。

## access

```http
DELETE /api/access
GET /api/access
POST /api/access
```

## agent-workspaces

```http
GET /api/agent-workspaces
GET /api/agent-workspaces/directories
PATCH /api/agent-workspaces/:id
POST /api/agent-workspaces/open
```

## automation

```http
GET /api/automation/dispatches
GET /api/automation/recovery
PUT /api/automation/recovery/:runId
```

## chat

```http
DELETE /api/chat/threads/:id
DELETE /api/chat/threads/:id/stash/:draftId
DELETE /api/chat/threads/:id/worktree
GET /api/chat/generations/:id/items/:itemId/output
GET /api/chat/generations/:id/output
GET /api/chat/generations/:id/subagents/:itemId/session
GET /api/chat/streams/:id
GET /api/chat/threads
GET /api/chat/threads/:id
GET /api/chat/threads/:id/actions
GET /api/chat/threads/:id/compaction
GET /api/chat/threads/:id/execution
GET /api/chat/threads/:id/generations
GET /api/chat/threads/:id/generations/:generationId/lifecycle
GET /api/chat/threads/:id/history
GET /api/chat/threads/:id/lifecycle-operations/:operationId
GET /api/chat/threads/:id/messages/:messageId/context
GET /api/chat/threads/:id/queue
GET /api/chat/threads/:id/saved-drafts/:kind/:draftId
GET /api/chat/threads/:id/skill-evidence
GET /api/chat/threads/:id/stash
GET /api/chat/threads/:id/submissions/:submissionId
GET /api/chat/threads/:id/worktree
POST /api/chat
POST /api/chat/fanout
POST /api/chat/generations/:id/continue
POST /api/chat/generations/:id/fork
POST /api/chat/generations/:id/native-fork
POST /api/chat/generations/:id/plans/:itemId/implement
POST /api/chat/generations/:id/requests/:requestId/respond
POST /api/chat/threads
POST /api/chat/threads/:id/cancel
POST /api/chat/threads/:id/compact
POST /api/chat/threads/:id/context/resolve
POST /api/chat/threads/:id/native-session/restart
POST /api/chat/threads/:id/queue
POST /api/chat/threads/:id/queue/:queueId
POST /api/chat/threads/:id/regenerate-title
POST /api/chat/threads/:id/rewind
POST /api/chat/threads/:id/sidebar
POST /api/chat/threads/:id/stash
POST /api/chat/threads/:id/steer
POST /api/chat/threads/:id/worktree
PUT /api/chat/threads/:id
PUT /api/chat/threads/:id/classification
PUT /api/chat/threads/:id/history
```

## collaboration

```http
GET /api/collaboration/agents
GET /api/collaboration/agents/:id
GET /api/collaboration/capabilities
GET /api/collaboration/inbox
GET /api/collaboration/requests/:requestId
GET /api/collaboration/runs
GET /api/collaboration/runs/:id
GET /api/collaboration/runs/:id/generations/:generationId/output
GET /api/collaboration/runs/:id/operations/:operationId
GET /api/collaboration/task-sessions
GET /api/collaboration/task-sessions/:id/detail
GET /api/collaboration/task-sessions/:id/events
GET /api/collaboration/task-sessions/:id/receipts/:messageId
GET /api/collaboration/task-sessions/events
GET /api/collaboration/task-sessions/product-changes/:changeId
GET /api/collaboration/task-sessions/title-models
GET /api/collaboration/teams
GET /api/collaboration/teams/:id
POST /api/collaboration/agents
POST /api/collaboration/agents/:id/copy
POST /api/collaboration/agents/:id/restore-version
POST /api/collaboration/runs
POST /api/collaboration/runs/:id/cancel
POST /api/collaboration/runs/:id/reconcile
POST /api/collaboration/task-sessions/:id/commands
POST /api/collaboration/task-sessions/product-changes/:changeId
POST /api/collaboration/task-sessions/title-suggestion
POST /api/collaboration/teams
POST /api/collaboration/teams/:id/copy
POST /api/collaboration/teams/:id/restore-version
PUT /api/collaboration/agents/:id
PUT /api/collaboration/teams/:id
```

## evaluation

```http
GET /api/evaluation/decisions
GET /api/evaluation/status
GET /api/evaluation/windows/:id
POST /api/evaluation/decisions
POST /api/evaluation/export
POST /api/evaluation/observations/delete
POST /api/evaluation/policies
POST /api/evaluation/policies/pause
POST /api/evaluation/policies/revoke
POST /api/evaluation/retention
POST /api/evaluation/windows
```

## extensions

```http
DELETE /api/extensions/contexts/:contextId
GET /api/extensions/bundled-skills
GET /api/extensions/contexts
GET /api/extensions/contexts/:contextId/events
GET /api/extensions/mcp/catalog
GET /api/extensions/providers/:providerInstanceId/bundled-skills
GET /api/extensions/targets
POST /api/extensions/contexts
POST /api/extensions/contexts/:contextId/binding
POST /api/extensions/contexts/:contextId/invoke
POST /api/extensions/contexts/:contextId/uploads
POST /api/extensions/contexts/resolve-enabled
POST /api/extensions/providers/:providerInstanceId/bundled-skills
POST /api/extensions/providers/:providerInstanceId/context
```

## inspector

```http
DELETE /api/inspector/terminals/:id
GET /api/inspector/file
GET /api/inspector/files
GET /api/inspector/git
GET /api/inspector/git/diff
GET /api/inspector/media
GET /api/inspector/search
GET /api/inspector/terminals
GET /api/inspector/terminals/:id
POST /api/inspector/terminals
```

## mcp

```http
GET /api/mcp/clients
GET /api/mcp/local-access
POST /api/mcp/clients/:id/revoke
POST /api/mcp/local-access
POST /api/mcp/local-access/disable
```

## mcp-apps

```http
GET /api/mcp-apps/:threadId/:itemId/snapshot
GET /api/mcp-apps/:threadId/:itemId/tools
POST /api/mcp-apps/:threadId/:itemId/call
POST /api/mcp-apps/:threadId/:itemId/context
POST /api/mcp-apps/:threadId/:itemId/resource
```

## pm-capabilities

```http
GET /api/pm-capabilities
```

## pm-core-changes

```http
GET /api/pm-core-changes
GET /api/pm-core-changes/:id
POST /api/pm-core-changes/refresh
```

## pm-tools

```http
GET /api/pm-tools/calls/:operationId
GET /api/pm-tools/threads/:threadId/calls
GET /api/pm-tools/threads/:threadId/changes
GET /api/pm-tools/workspaces
POST /api/pm-tools/calls/:operationId/approve
POST /api/pm-tools/calls/:operationId/reconcile
POST /api/pm-tools/calls/:operationId/reject
```

## product-canvases

```http
GET /api/product-canvases
GET /api/product-canvases/runs/:id
POST /api/product-canvases/repository
POST /api/product-canvases/runs
POST /api/product-canvases/runs/:id/control
```

## project-app-previews

```http
GET /api/project-app-previews/:id
POST /api/project-app-previews/:id
```

## project-roadmap-deliveries

```http
GET /api/project-roadmap-deliveries
```

## providers

```http
DELETE /api/providers/:instanceId
DELETE /api/providers/:instanceId/codex/profiles/:profileId
DELETE /api/providers/:instanceId/maintenance
GET /api/providers
GET /api/providers/:instanceId/auth
GET /api/providers/:instanceId/auth/stream
GET /api/providers/:instanceId/codex/profiles
GET /api/providers/:instanceId/maintenance
GET /api/providers/acp-registry/search
GET /api/providers/settings
PATCH /api/providers/settings
POST /api/providers
POST /api/providers/:instanceId/auth/cancel
POST /api/providers/:instanceId/auth/input
POST /api/providers/:instanceId/auth/start
POST /api/providers/:instanceId/codex/profiles/:profileId/select
POST /api/providers/:instanceId/logout
POST /api/providers/:instanceId/maintenance
POST /api/providers/:instanceId/reset
POST /api/providers/:instanceId/skills/refresh
POST /api/providers/:instanceId/test
POST /api/providers/acp-registry/prepare
PUT /api/providers/:instanceId
```

## runtime

```http
GET /api/runtime
```

## settings

```http
GET /api/settings/chat-defaults
GET /api/settings/diagnostics
GET /api/settings/diagnostics/report
GET /api/settings/storage
```

## source-control

```http
DELETE /api/source-control/threads/:threadId/pull-requests/:number
GET /api/source-control/actions/:id
GET /api/source-control/capabilities
GET /api/source-control/diff
GET /api/source-control/pull-requests
GET /api/source-control/pull-requests/:owner/:repo/:number
GET /api/source-control/pull-requests/:owner/:repo/:number/activity
GET /api/source-control/pull-requests/:owner/:repo/:number/diff
GET /api/source-control/status
GET /api/source-control/threads/:threadId/pull-requests
POST /api/source-control/actions
POST /api/source-control/pull-requests/:owner/:repo/:number/actions
POST /api/source-control/pull-requests/:owner/:repo/:number/worktree
POST /api/source-control/threads/:threadId/pull-requests
```

## task-deliveries

```http
GET /api/task-deliveries
GET /api/task-deliveries/:id
GET /api/task-deliveries/:id/brief
GET /api/task-deliveries/:id/diff
GET /api/task-deliveries/:id/preview
GET /api/task-deliveries/diff
GET /api/task-deliveries/links
GET /api/task-deliveries/signals
POST /api/task-deliveries
POST /api/task-deliveries/:id/actions
POST /api/task-deliveries/:id/preview
POST /api/task-deliveries/check
POST /api/task-deliveries/links
```

## task-workflows

```http
GET /api/task-workflows
GET /api/task-workflows/runs/:id
POST /api/task-workflows/definitions
POST /api/task-workflows/runs
POST /api/task-workflows/runs/:id/control
```

## usage

```http
DELETE /api/usage/sources/:id
GET /api/usage/limits
GET /api/usage/settings
GET /api/usage/sources
GET /api/usage/threads/:threadId
PATCH /api/usage/settings
POST /api/usage/limits/refresh
POST /api/usage/limits/reset
POST /api/usage/refresh
POST /api/usage/sources
POST /api/usage/summary
PUT /api/usage/sources/:id
```

## workspace

```http
GET /api/workspace/runs
GET /api/workspace/runs/:id
GET /api/workspace/runs/:id/events
POST /api/workspace/runs/:id/cancel
```
