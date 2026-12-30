# PM 与 Agent CLI 参数索引

[返回指南](../cli.md) · 由 `npm run pm:docs:sync` 生成，请在来源处修改。

按命令族保留当前 `pnpm run pm --help` 原文。行首的 `pm` 代表 `pnpm run pm`，省略前缀的子命令也需接在它后面。方括号表示可选项，竖线分隔互斥选择。

## 登录、插件、任务与 Markdown 核心

```text
Markdown PM Lab — operate the same live workspace as the browser

Usage:
  pm [--json-errors] COMMAND    Report failures as JSON on stderr (exit 1)
  pm login [--email EMAIL]
  pm logout
  pm protocol
  pm plugin tools
  pm plugin workspaces
  pm plugin call|result --file ORIGINAL_REQUEST.json
  pm plugin check --file RESULT.json
  pm plugin generate|install|update --root ABSOLUTE_PRIVATE_DIR --origin CONCRETE_ORIGIN
  pm plugin uninstall --root ABSOLUTE_PRIVATE_DIR
  pm file ID
  pm context ID
  pm task list [--project ID] [--status todo] [--priority high] [--q text] [--sort id] [--archived exclude|include|only]
  pm task read ID        Use data.sourceRevision for Markdown edits, data.contentRevision for delivery
  pm task create --title TEXT [--project ID] [--kind task] [--idempotency-key KEY]
  pm entity list [--entity KIND] [--project ID] [--status STATUS] [--archived exclude|include|only]
  pm entity create --entity KIND --title TEXT [fields] [--set JSON] [--idempotency-key KEY]
  pm task|entity source ID --file SOURCE.md --revision HASH [--idempotency-key KEY]
  pm task|entity body ID --file BODY.md --revision HASH [--idempotency-key KEY]
  pm task|entity update ID --revision HASH [fields] [--set JSON] [--unset FIELD,FIELD]
  pm task|entity archive ID --revision HASH
  pm task|entity restore ID --revision HASH
  pm task|entity delete ID --revision HASH --confirm ID
  pm creation-attempt get|recover KEY [--kind task|entity]
  pm command receipt UUID
  pm config get
  pm config set --file PATH --revision REV
  pm view list
  pm view get ID
  pm view query --file PATH [--archived exclude|include|only]
  pm view save ID --file PATH [--revision REV]
  pm migration list
  pm migration preview --file PATH
  pm migration apply ID --revision REV --confirm ID
  pm migration restore ID --revision REV --confirm ID

Kinds: project | work_item | document | cycle | milestone | module |
       requirement | release | goal. Sprint is the UI label for cycle.

Fields (entity applicability is enforced):
  --title TEXT          First Markdown H1
  --project ID         Project reference
  --kind KIND          epic | task | bug | subtask
  --status STATUS      Configured workflow state ID
  --priority PRIORITY  low | medium | high | urgent
  --parent ID          Parent work item, module, or goal
  --blocked-by IDS     Comma-separated dependency IDs
  --related-to IDS     Comma-separated related IDs
  --labels LABELS      Comma-separated labels
  --assignee TEXT      Work item assignee
  --owner TEXT         Entity owner
  --goal TEXT          Project goal
  --document-kind KIND note | design | decision | specification
  --start YYYY-MM-DD   Start date (where applicable)
  --due YYYY-MM-DD     Due date (where applicable)
  --cycle ID           Cycle reference
  --milestone ID       Milestone reference
  --module ID          Module reference
  --requirement ID     Requirement reference
  --release ID         Release reference
  --goals IDS          Comma-separated goal references
  --target NUMBER      Goal target (number)
  --unit TEXT          Goal target unit
  --version TEXT       Release version
  --set JSON           Object of typed fields; e.g. '{"x-points":3,"x-ready":true}'
  --archived BOOLEAN  true | false (archive/restore commands are also available)
  --body TEXT          Markdown body (create only)

Empty array options clear arrays; --unset removes optional fields using null.
File inputs accept JSON or YAML objects, at most 5 MiB; YAML aliases are disabled.
View query files contain a view configuration; view save also requires name.
Existing views require --revision; new views must omit it. Config set replaces
the configuration with CAS (--revision absent creates the first config).
Updates require the reviewed revision. On conflict, read again and review the changes before editing.
Source saves require the complete Markdown source and an explicit current revision.
Body saves replace only the Markdown suffix (including the unchanged # Title);
frontmatter bytes, identity, metadata and formal relationships are preserved.
Source/body files are UTF-8, at most 4 MiB including retained frontmatter.
On an unconfirmed save, compare pm file ID with the printed expected source hash;
do not blindly retry. Creation prints its original key on stderr before dispatch.
Query that key with its original --kind; recover repairs only that original attempt.
not_found/pending is not permission to allocate a new key or recreate a deleted item.
Migration preview never changes business files; inspect its diff/diagnostics
before apply. Apply and restore both require matching revision and confirmation.
PM_API_URL defaults to http://127.0.0.1:4194 and must point at this v4 PM API.
Authentication (first match wins): PM_SESSION_TOKEN, complete PM_EMAIL + PM_PASSWORD,
or a private, unexpired session saved by pm login for this service origin.
Login prompts for a hidden password (no password command-line option).
Session storage defaults to $XDG_CONFIG_HOME/dovspace/pm-cli, or
~/.config/dovspace/pm-cli. PM_CLI_SESSION_DIR selects an absolute private directory.
Remote services require
HTTPS; HTTP is allowed only on loopback. Logout revokes the server session and
removes only this origin's saved session; failures retain local credentials.
PM_WORKSPACE_ID selects the workspace; otherwise the CLI uses the single
workspace the account can access.
PM commands use their native workspace/core services; Agent commands use independent Agent access.
Plugin adapters use the same PM login, explicit targets, revisions and native
business service. Keep the original request file and operationId. Repeated
plugin call attempts query /result only; unknown is never redispatched.
plugin call/result exit 0 means transport/projection handling, NOT business success.
Only visibility=visible AND status=succeeded AND result present AND error=null
allows a consumer to continue. Use:
pm plugin result --file ORIGINAL_REQUEST.json > RESULT.json && pm plugin check --file RESULT.json && YOUR_NEXT_COMMAND
failed, unknown, pending_approval, running, redacted and unavailable must stop.
plugin check is a local, schema-validated success assertion; it sends no requests.
Plugin distribution never rewrites native client configs or reads their tokens.
```

## 简报、进度与成果

```text

Project delivery (all commands require --project PRJ-ID, JSON output):
  pm task brief TASK --revision HASH --stage analysis|development|review|recovery [--body-offset N] [--body-limit 1..48000]
  pm gallery list [--task TASK] [--section all|summary|requirements|design|handoff] [--limit 1..20] [--cursor CURSOR]
  pm gallery get ENTRY [--task TASK] [--section SECTION] [--cursor CURSOR]
  pm progress get TASK [--after COMMENT_UUID] [--limit 1..100]
  pm progress report TASK --file CHECKPOINT.json --request-id UUID
  pm progress result TASK --file CHECKPOINT.json --request-id UUID
  Use data.sourceRevision from task read. Continue task.nextBodyOffset
  and nextCursor until null. On stale reads restart from the first page with the new snapshot.
  CHECKPOINT contains {stage,summary,next,previous}. Start with previous:null. Continue only from the
  confirmed {id,version,operationId} of the last report. Never infer this from progress get.
  On uncertain write use progress result with the same file and UUID. This never starts a second write.
  Exit 0 means a confirmed result. Otherwise stop and check the original operation or conflict.
```

## 评论、变更、通知与事件

```text

  comment list TASK --project PROJECT [--after UUID] [--limit 1..100]
  comment create TASK --project PROJECT (--content TEXT|--file UTF8) --request-id UUID
  comment edit TASK COMMENT --project PROJECT --version N (--content TEXT|--file UTF8) --request-id UUID
  comment delete|restore TASK COMMENT --project PROJECT --version N --request-id UUID
  comment history TASK COMMENT --project PROJECT [--after VERSION] [--limit 1..100]
  comment receipt --request-id UUID
  changes list [--after CURSOR] [--project PROJECT]
  changes history (--id ENTITY|--source SOURCE --path PATH) [--related true|false] [--head SEQUENCE] [--cursor SEQUENCE] [--limit 1..100]
  changes get CHANGE_UUID
  changes diff (--id ENTITY|--source SOURCE --path PATH) [--from UUID|baseline] [--to UUID] [--through SEQUENCE]
  changes review-state --file JSON_OR_YAML
  changes ack (--id ENTITY|--source SOURCE --path PATH) --through SEQUENCE --observation-token UUID
  notifications inbox [--origin routed|legacy_activity] [--after CURSOR] [--through HEAD]
  notifications ack EVENT_UUID --version N --read true|false --request-id UUID
  notifications archive EVENT_UUID --version N --archived true|false --request-id UUID
  notifications receipt --request-id UUID
  audit list PROJECT [--cursor CURSOR] [--limit 1..100] [--command-id ID] [--operation-id UUID]
  events watch [--after CURSOR] [--project PROJECT] [--duration-ms 1..300000] [--max-events 1..10000] [--reconnects 0..10]
  History/inbox reads never acknowledge. Preserve exact heads/tokens. Receipt queries never replay writes.
```

## 账号、工作区、组织与成员

```text

Administration (all writes are explicit; JSON/YAML --file never accepts commandType):
  workspace list | identity
  workspace create --file request.json --request-id UUID
  workspace creation-status UUID
  workspace creation-recover UUID --expected-actor UUID
  workspace update --file command.json --command-id UUID
  account me | profile | security
  account profile-update --file command.json --command-id UUID
  account password --private-file password.json
  account sessions-revoke --file action.json
  account action UUID | action-recover UUID --file kind.json
  account recovery-email-begin|recovery-email-confirm|recovery-email-cancel|recovery-email-unbind --private-file input.json
  account recovery-request|recovery-request-status|recovery-request-recover|recovery-inspect|recovery-complete|recovery-action-status|recovery-action-recover --private-file input.json
  members list | directory
  members set|role|revoke --file command.json --command-id UUID
  invitations list | create|revoke|resend --file command.json --command-id UUID
  invitations inspect|accept|receipt --private-file input.json
  teams list | create|rename|update|members|maintainers|archive|projects --file command.json --command-id UUID
  capacity set --file command.json --command-id UUID
  workload get
  project extras | directory
  project favorite|order|cover|scope --file command.json --command-id UUID
  project copy --file command.json --command-id UUID --expected-actor UUID
  project copy-status UUID | copy-recover UUID --expected-actor UUID
  directories settings | list [--path ABSOLUTE_SERVER_PATH]
  directories defaults|probe|preview --file input.json
  directories initialize --file input.json --request-id KEY --expected-actor UUID
  directories initialization-status KEY | initialization-recover KEY --expected-actor UUID
  directories location PRJ-ID
  directories migrate|relocate PRJ-ID --file input.json --request-id KEY --expected-actor UUID
Command files contain only {targetId?,projectId?,expectedVersions?,payload}; native versions and directory identities are never inferred. Store original IDs before sending. Secrets require owned regular 0600 JSON files in private 0700 directories; passwords/tokens are never argv/stdout. Recovery does not automatically replay unknown writes. SMTP queue acceptance is not verified mailbox delivery.
```

## 文档来源、文件与附件

```text

  sources list
  sources directories [--project PRJ-N] [--path SERVER_DIRECTORY]
  sources configure --file JSON_OR_YAML  (projectId, expectedRevision, paths; [] unlinks only)
  external-file list SOURCE [--cursor CURSOR] [--limit 1..1000]
  external-file read SOURCE --path RELATIVE_MD [--output NEW_LOCAL_FILE]
  external-file create|save SOURCE --path RELATIVE_MD --source-revision N --operation-id UUID --file UTF8_MD [--revision FILE_REVISION for save]
  external-file rename SOURCE --path RELATIVE_MD --target-path RELATIVE_MD --source-revision N --revision FILE_REVISION --operation-id UUID
  external-file move SOURCE --path RELATIVE_MD --target-source SOURCE --target-source-revision N --target-path RELATIVE_MD --source-revision N --revision FILE_REVISION --operation-id UUID
  external-file delete SOURCE --path RELATIVE_MD --source-revision N --revision FILE_REVISION --operation-id UUID
  external-file result SOURCE --operation-id ORIGINAL_UUID
  upload stage --project PRJ-N --file LOCAL_FILE --media-type TYPE --request-id UUID [--name DISPLAY_FILENAME]
  upload list --project PRJ-N [--after CURSOR] [--limit 1..100]
  upload read UUID | upload result --request-id ORIGINAL_UUID
  artifact list|versions --project PRJ-N [--visibility visible|hidden|all] [--after CURSOR] [--limit 1..100]
  artifact read|version|copy-origin UUID
  artifact download VERSION_UUID --output NEW_LOCAL_FILE
  artifact register --project PRJ-N --upload UUID --upload-version N --title TEXT --kind KIND --request-id UUID
  artifact add-version UUID --project PRJ-N --version N --upload UUID --upload-version N --request-id UUID
  artifact rename|hide|restore UUID --project PRJ-N --version N --request-id UUID [--title TEXT for rename]
  artifact copy VERSION_UUID --project DEST_PRJ --project-version N --source-artifact UUID --source-artifact-version N --source-version N --title TEXT --kind KIND --request-id UUID
  artifact result --request-id ORIGINAL_UUID
```

## 项目知识

```text

Project knowledge (PM login, current project permissions; every command requires --project PRJ-ID):
  pm knowledge list [--query TEXT] [--folder PATH]
  pm knowledge get|history ID
  pm knowledge activity [--task TASK-ID] [--id ID]
  pm knowledge context|inspect --file FILE
    context: {basis:{taskId,revision,role,stage,paths,include,exclude,provider}}; inspect: {taskId,paths}
    Use the current Markdown revision. Empty role, paths or provider inherit saved values.
  pm knowledge basis --file FILE --request-id UUID          {version,basis}
  pm knowledge deliver --file FILE --request-id UUID        {basis,sessionId,fingerprint}
    Use the unblocked context fingerprint. Export logs retrieval, not model execution.
  pm knowledge propose --file FILE --request-id UUID        {id,version,sourceRevision,draft,taskId,reason}
  pm knowledge save --file FILE --request-id UUID --human-confirm true
    {id,version,sourceRevision,draft}; new: null,0,null; edits: use get's version and currentRevision.
  pm knowledge review --file FILE --request-id UUID --human-confirm true
    {proposalId,decision:"accept"|"reject",note}; save and review are human operations, not Agent tools.
  pm knowledge receipt --request-id UUID
    Files contain only the fields shown, not action, projectId or operationId. Retain the original UUID.
    On an uncertain outcome inspect its receipt; never resend the write or claim it succeeded.
```

## 个人记录、会议与看板

```text

  notes list [--after OFFSET] [--limit 1..20]
  notes create|update|complete|reopen|delete --command-id UUID --file JSON_OR_YAML
  meetings list [--project ID] [--after OFFSET] [--limit 1..20]
  meetings participants --project ID [--after OFFSET] [--limit 1..20]
  meetings create|update|cancel --command-id UUID --file JSON_OR_YAML
  watch list [--project ID] [--after OFFSET] [--limit 1..20]
  watch add|remove --command-id UUID --file JSON_OR_YAML
  presence read [--after OFFSET] [--limit 1..20]
  presence set|heartbeat --command-id UUID --file JSON_OR_YAML
  timer read
  timer start|stop --command-id UUID --file JSON_OR_YAML
  worklog list [--project ID] [--after OFFSET] [--limit 1..20]
  worklog totals
  worklog record --command-id UUID --file JSON_OR_YAML
  portfolio current|health-history|spend|financial-history [--project ID] [--after OFFSET] [--limit 1..20]
  portfolio totals
  portfolio set-health|set-budget|set-remaining-estimate|record-spend|void-spend|correct-spend --command-id UUID --file JSON_OR_YAML
  planning projects|dependencies|tasks|milestones [--project ID] [--after OFFSET] [--limit 1..20]
  planning critical-path --project ID [--section tasks|paths|reasons] [--after OFFSET] [--limit 1..20]
  planning set-dependencies|set-duration|update-milestone --command-id UUID --file JSON_OR_YAML
  sprint-metrics sprints|tasks|history|history-members [--project ID] [--sprint ID] [--after OFFSET] [--limit 1..20]
  Dashboard writes: file has payload plus projectId/targetId/expectedVersions when required.
  IDs/expected versions are original service values. No write retries; retain --command-id for receipt lookup.
  Presence reads do not heartbeat. Exiting/cancelling the CLI does not stop a server timer.
  Worklog totals are actor-wide server facts; portfolio --project omits all-project totals (use portfolio totals separately).
```

## 规划、交付与审核

```text

Planning and independent delivery (actual PM identity and native capabilities):
  evidence|submission|review|conversation|intent|decision list [--project PRJ-ID] [--limit 1..100] [--after CURSOR]
  evidence|submission|review|conversation|intent|decision read UUID
  evidence record | submission create|return | conversation create|append
  intent propose|revise|accept|reject|withdraw|task | decision record
    --file FILE --request-id UUID
    Body: {projectId,targetId,expectedVersions:[{id,version}],payload}.
    Artifact/evidence/PM-record references use actual UUIDs; native projects/tasks retain original IDs.
    Before submission create, run pm task read TASK-ID. Check data.acceptanceCriteria (Markdown checklist).
    Use version in expectedVersions and data.contentRevision in payload.contentRevision, not the Markdown revision hash.
  review record --file FILE --request-id UUID --human-confirm true
    Native human-operator only; no model approval tool.
  roadmap read|mapping|drift --project PRJ-ID [--release UUID (mapping/drift only)]
  roadmap save|publish --file FILE --request-id UUID
    save: {projectId,revision,plan}; publish: {projectId,revision,releaseId,confirm:true}
  roadmap materialize --file FILE
    {projectId,releaseId,nodeIds:[original published node UUIDs],confirm:true}; includes dependency closure.
  roadmap inspect --file FILE
    {projectId,input: original save|publish|materialize action}; no write/replay, original commandId for save/publish.
  Integrated delivery evidence: agent preview project candidate --workspace-id UUID --project-id PRJ-ID --release-id UUID [--refresh true]
    Requires independent Agent operator identity and explicit current PM context. Success/review/CI never completes a task.
  On connection loss retain the original file/request ID, inspect/read mapping first; never replace a key or automatically retry.
```

## 自动化

```text

automation capabilities --project PRJ-ID [--action prompt|script|template]
automation templates [--id TEMPLATE] [--source pm]
automation timezones [--search TEXT]
automation definitions [--project PRJ-ID] [--quick-access true|false] [--cursor UUID]
automation definition ID
automation create|validate --file FILE
automation update|status|remove|run|test ID --file FILE
automation executions [--project PRJ-ID] [--definition UUID] [--cursor UUID]
automation execution|query ID
automation cancel ID --file FILE
automation logs ID [--cursor SEQUENCE]
automation receipt REQUEST-ID
automation snapshot|result EXECUTION-ID
automation candidate edit|preview|apply|ignore EXECUTION-ID CANDIDATE-ID --file FILE
automation review-receipt REQUEST-ID
automation import-preview|import|bundle-upload --file FILE
automation import-receipt|bundle-receipt REQUEST-ID
automation export DEFINITION-ID [--format bundle|source]
automation git status --project PRJ-ID
automation git save|check|sync|reconcile --file FILE
automation git receipt REQUEST-ID
Files use the exact native request schema, including an explicit original requestId for writes and expectedRevision for CAS. create uses {requestId,config}; validate uses {config}. Trigger/timezone/quickAccess are saved within config. Saving never runs. test REALLY executes and can have external side effects. Candidate preview writes only its native audit receipt, not business objects. Unknown writes are never retried: receipt/review-receipt/import-receipt/bundle-receipt/git receipt inspect the original request; query inspects the original execution. Git save/check --file requires an owned regular 0600 file under protected directories; parse/schema failures never print source values. Never put secrets in arguments or model tools.
```

## 集成

```text

Integration management (current PM actor; saved / verified / sent are distinct):
  integration list [--project PRJ-N] | definitions --project PRJ-N
  integration save --id UUID --file CONFIG.json --request-id UUID --revision N [--private-file PRIVATE.json|-]
  integration verify|revoke --id UUID --request-id UUID --revision N
  integration receipt UUID | operation UUID [--result-file PRIVATE-NEW.json]
  event-endpoint list [--project PRJ-N]
  event-endpoint save --id UUID --file CONFIG.json --request-id UUID --revision N [--private-file PRIVATE.json|-]
  event-endpoint revoke --id UUID --request-id UUID --revision N
  event-endpoint events UUID [--cursor UUID] | receipt UUID
  webhook status | deliveries UUID [--cursor CURSOR] [--limit 1..100] | delivery UUID
  webhook create --file PAYLOAD.json --request-id UUID
  webhook state --id UUID --state enabled|paused|retired --version N --request-id UUID
  webhook reauthorize|reconcile --id UUID --version N --request-id UUID
  webhook signing-key --id UUID --key-id KEY --version N --request-id UUID
  webhook resume --id UUID --receipt-id UUID --version N --request-id UUID
  webhook receipt UUID
  im status | link-code --out-file PRIVATE-NEW.json
  im notifications --id UUID --enabled true|false | revoke --id UUID
Private files must be owned regular 0600 files under protected directories; private stdin is bounded.
Integration CONFIG is the native config only; private input is {nativePrivateHeaders:{...}}.
Event CONFIG is the native event config only; private input is {secret:"..."}. Omit private input to retain.
Link codes and raw original provider results are written only to explicit new protected files, never stdout.
After a lost response inspect the SAME receipt/operation/delivery; no automatic resend or fresh identity.
IM platform /use remains the legal default-project flow. SMTP account/invitation commands and delivery-admin scripts remain separate.
```

## Agent 连接

```text

Agent service connection (PM permissions remain independent):
  pm agent login [--origin URL] [--token-file ABSOLUTE_PRIVATE_FILE | --token-stdin true]
  pm agent status [--origin URL]
  pm agent logout [--origin URL]

Set PM_AGENT_URL explicitly for Agent commands; gateway URLs include /agent.
Unconfigured loopback services connect directly: no Agent login or token is needed.
Status reports local_unprotected; no cookie, credential file or expiry is invented.
Configured services still require login, using a hidden token or explicit private file/stdin.
PM_AGENT_SESSION_DIR selects a private absolute credential directory.
Saved Agent cookies expire locally after 8 hours. Logout removes this CLI identity,
not copied server cookies; actual server revocation requires deployment-token rotation.
```

## 执行目录、会话与消息

```text

  agent folder list | directories [--path SERVER_ABSOLUTE_PATH]
  agent folder register --path SERVER_ABSOLUTE_PATH [--name NAME]
  agent folder rename ID --revision N --name NAME
  agent folder close|reopen ID --revision N
  agent session list [--status regular|archived|all] | read|execution|actions ID
  agent session create --file CREATE.json
  agent session update ID --file PATCH.json
  agent session classify ID --revision N [--creator TEXT] [--waiting-for TEXT] [--stage TEXT] [--tags A,B] [--topics A,B] [--clear creator,waiting-for,stage,tags,topics,all]
  agent session rename ID --revision N --title TITLE
  agent session archive|restore ID --lifecycle-revision N
  agent session delete ID --operation ORIGINAL_KEY --lifecycle-revision N --confirm true --generation ID|none --stop-active true|false
  agent session lifecycle-result ID ORIGINAL_KEY
  agent session pin|unpin|settle|unsettle|wake|mark-unread|visit ID --revision SIDEBAR_REVISION
  agent session snooze ID --revision SIDEBAR_REVISION --until ISO_TIMESTAMP
  agent session auto-settle ID --revision SIDEBAR_REVISION --enabled true|false
  agent session regenerate-title ID --revision N | restart-native ID
  agent session history ID [--limit N] [--before ORIGINAL_PAGE_CURSOR] [--format FORMAT]
  agent message list SESSION_ID [--limit N] [--before ORIGINAL_PAGE_CURSOR] [--format FORMAT]
  agent message save SESSION_ID --file STORED_MESSAGE.json
  agent message context SESSION_ID MESSAGE_ID
  agent message resolve-references --file REFERENCES.json
  agent message send SESSION_ID --file CHAT.json [--follow true|false] [--timeout-ms N] [--max-events N]
  agent message submission SESSION_ID ORIGINAL_KEY
  agent message queue|stash SESSION_ID
  agent message enqueue|stash-save SESSION_ID --file SAVED_DRAFT.json
  agent message queue-edit|queue-move|queue-remove|queue-send|queue-reconcile SESSION_ID DRAFT_ID --file ACTION.json
  agent message saved SESSION_ID queue|stash DRAFT_ID | stash-delete SESSION_ID DRAFT_ID
  agent message fork GENERATION_ID --file FORK.json | native-fork GENERATION_ID --file OPERATION.json
  agent message rewind SESSION_ID --file REWIND.json
  agent generation list|status SESSION_ID [--generation GENERATION_ID]
  agent generation lifecycle SESSION_ID --generation GENERATION_ID
  agent generation output GENERATION_ID [--follow true|false] [--after SEQUENCE] [--timeout-ms N] [--max-events N]
  agent generation command-output GENERATION_ID ITEM_ID [--follow true|false] [--timeout-ms N] [--max-events N]
  agent generation stream GENERATION_ID [--timeout-ms N] [--max-events N]
  agent generation stop SESSION_ID --generation GENERATION_ID [--message MESSAGE_ID]
  agent generation continue GENERATION_ID --confirm-side-effects true|false
  agent generation steer SESSION_ID --file STEER.json
  agent generation respond GENERATION_ID REQUEST_ID --file RESPONSE.json
  agent approval list|changes SESSION_ID | read|reconcile|approve|reject OPERATION_ID
  agent approval respond GENERATION_ID REQUEST_ID --file RESPONSE.json
  All commands accept --origin AGENT_SERVICE_URL. Unconfigured loopback needs no Agent login; configured access remains independent from PM login.
  Chat/history/output/approval commands accept --pm-context true to explicitly attach current native PM identity.
  Session classification (creator/waiting/stage/tags/topics) is display/filter metadata only; it never grants PM approval or marks work complete.
  Lifecycle reads and stop checks expose only original identities/status/timestamps, never content or PM authority.
  Pure Agent-only commands never require or automatically read PM credentials.
  JSON/YAML files use the existing native service schemas; no actor/grant/HTTP-path overrides.
  Send requires original id, message IDs, idempotencyKey and saved config.threadSettingsRevision.
  Output defaults to one snapshot; send/stream follow for at most 300000ms by default.
  Disconnect/SIGINT only detach streams, never stop execution or roll back committed PM writes.
  Unknown writes are not replayed; inspect their original identity before any further action.
```

## Provider 管理

```text

Agent Provider commands (local unprotected access or configured Agent login):
  agent provider list|drivers --consent native-probe
  agent provider get|home|env|health ID --consent native-probe
  agent provider create --file PRIVATE.json --consent native-probe
  agent provider update|setup ID --file PRIVATE.json --consent native-probe
  agent provider enable|disable ID --revision N --consent native-probe
  agent provider reset ID --revision N --confirm reset --consent native-probe
  agent provider delete ID --confirm delete
  agent provider health-settings get
  agent provider health-settings set --file PRIVATE.json [--consent native-probe]
  agent provider login ID [--method METHOD] [--values-file PRIVATE.json] --consent authenticate [--interaction-file PRIVATE.json]
  agent provider logout ID --consent logout
  agent provider auth status ID --consent native-probe [--interaction-file PRIVATE.json]
  agent provider auth watch ID --flow FLOW --consent native-probe [--seconds 300] [--interaction-file PRIVATE.json]
  agent provider auth input ID --flow FLOW --input-file PRIVATE.txt [--interaction-file PRIVATE.json]
  agent provider auth cancel ID --flow FLOW [--interaction-file PRIVATE.json]
  agent provider maintenance get|cancel ID
  agent provider maintenance install|update|remove ID --revision N --consent install|update|remove
  agent provider profiles list ID
  agent provider profiles select|delete ID --profile PROFILE --revision N [--confirm delete]
  agent provider registry search --query TEXT [--limit 30]
  agent provider registry prepare ID --agent-id AGENT --consent prepare
  agent models list ID --consent native-probe
  agent models options ID --model MODEL --consent native-probe
  agent models set ID --file PRIVATE.json --consent native-probe
  agent settings chat-defaults get --consent native-probe
  agent usage summary|refresh --file PRIVATE.json
  agent usage settings|prices get
  agent usage settings|prices set --file PRIVATE.json
  agent usage limits get
  agent usage limits refresh [--file PRIVATE.json]
  agent usage limits reset --file PRIVATE.json --consent redeem-reset-credit
  agent usage sources list
  agent usage sources create --file PRIVATE.json
  agent usage sources update ID --file PRIVATE.json
  agent usage sources delete ID --revision N --confirm delete
  agent usage thread ID
  agent diagnostics get|storage
  agent diagnostics report [--output-file PRIVATE.json]
  agent quota recovery list
  agent quota recovery enable ID --consent quota-recovery
  agent quota recovery disable ID
  agent quota dispatches [--run ID]
Files are explicit absolute owned regular 0600 files in private directories; input is JSON except auth input text.
Catalog reads and configuration writes returning a catalog execute native status probes; ACP npx/uvx probes may prepare/download packages. --consent native-probe acknowledges this effect, not an authorization grant.
Login/maintenance use only existing driver capabilities; unsupported stays unsupported. No automatic browser opening, download approval, service restart, write retry, account import or model invocation.
Auth URLs/codes/terminal output are withheld from stdout; --interaction-file explicitly saves the native flow to a private file. Provider expiresAt is flow expiry, NOT Agent cookie expiry.
Usage unknown/missing fields remain absent; costs are not subscription bills. Quota recovery is Agent Chat only, NOT PM Automation Studio; enable can resume the original generation after its reset time.
```

## MCP 与 Skill 管理

```text

Agent extension management (local unprotected access or configured Agent login):
  agent extensions targets
  agent extensions contexts [--workspace-id UUID --project-id PRJ-ID --pm-session true]
  agent extensions resolve --provider INSTANCE
  agent extensions resolve-enabled [--context ID]
  agent extensions bind --file BINDING.json
  agent extensions rebind --context ID --file BINDING.json
  agent extensions unbind --context ID --confirm true
  agent extensions settings --context ID [--pm-session true]
  agent extensions settings-save --context ID --file SETTINGS.json [--pm-session true]
  agent extensions events --context ID [--seconds 30] [--pm-session true]
  agent mcp catalog
  agent mcp list|management|import-preview --context ID [--pm-session true]
  agent mcp definition-save|upsert|configure --context ID --private-file ABSOLUTE_0600.json [--pm-session true]
  agent mcp assign|import-apply|delete|sync|checks-start|checks-cancel|validate --context ID --file ARGS.json [--pm-session true]
  agent skills list|scan-native|scan-unmanaged|repos|backups|updates-check|sync --context ID
  agent skills discover|discover-repo|search|install|uninstall|install-zip|import|assign|update --context ID --file ARGS.json
  agent skills backup-delete|backup-restore|storage-migrate|repo-add|repo-remove|browse|read --context ID --file ARGS.json
  agent skills upload --context ID --file SKILLS.zip
  agent apps snapshot|tools --thread ID --item ID [--pm-session true]
  agent apps call|resource|context --thread ID --item ID --file ARGS.json [--pm-session true]
  agent apps clear-context --thread ID --item ID [--pm-session true]
  agent grants list
  agent grants revoke --id UUID --confirm true
Arguments are the exact native API argument objects, not command envelopes. MCP credential entry uses only an explicit private file; no OAuth, host, registry, import, merge, probe or restart is implicit. Skills install/assignment is not proof of loading or invocation. Apps require the existing producing live capability; history never restores it. Grants require the existing PM browser session, not the Agent operator cookie. Writes are never retried; reconcile management/installed state after an unknown result. Events are bounded and never reconnect or replay writes.
```

## 文件、Git、终端与运行时

```text

  agent files list --session ID [--path RELATIVE]
  agent files read --session ID --path RELATIVE
  agent files search --session ID --query TEXT
  agent files media --session ID --path RELATIVE  (binary stdout; redirect to a file)
  agent git status --session ID
  agent git diff --session ID [--path RELATIVE] [--staged true|false]
  agent terminal list (--session ID | --workspace ID --revision N) [--request-id UUID]
  agent terminal create (--session ID | --workspace ID --revision N) --request-id UUID --service-id UUID [--path RELATIVE] [--cols N --rows N]
  agent terminal get|close --id UUID --service-id UUID
  agent terminal attach --id UUID --service-id UUID [--after-seq N] [--client-id ID] [--close-on-exit true|false]
  agent terminal input --id UUID --service-id UUID (--text TEXT | --file FILE) [--client-id ID]
  agent terminal resize --id UUID --service-id UUID --cols N --rows N [--client-id ID]
  agent browser status|list --desktop-file ABSOLUTE
  agent browser create --desktop-file ABSOLUTE --id ID [--url HTTP_URL]
  agent browser state|close|back|forward|reload|stop|capture|pick|cancel-pick|pip-open|pip-close|devtools --desktop-file ABSOLUTE --id ID
  agent browser navigate --desktop-file ABSOLUTE --id ID --url HTTP_URL
  agent browser open-external --desktop-file ABSOLUTE --url HTTP_URL
  Runtime: local unprotected access or configured Agent login; server-resolved cwd only.
  PTY: Ctrl+] detaches; Ctrl+C is sent to the PTY. OS signals detach, not recreate.
  Browser: requires the matching live LOCAL Electron desktop browser-cli.json; never a headless/remote fallback.
```

## 代码交付、工作流与预览

```text

  pm agent delivery list --workspace-id UUID --project-id PRJ-N --task-id TASK-N
  pm agent delivery prepare --file REQUEST.json
  pm agent delivery get UUID
  pm agent delivery brief UUID --stage analysis|development|review|recovery
  pm agent delivery develop UUID --file DEVELOPMENT.json
  pm agent delivery test UUID --command COMMAND --confirm true
  pm agent delivery commit UUID --fingerprint FINGERPRINT --confirm true
  pm agent delivery push|draft-pr UUID --head SHA --confirm true
  pm agent delivery refresh UUID
  pm agent delivery new-session UUID --selection-file SELECTION.json --confirm true
  pm agent workflow catalog --workspace-id UUID --project-id PRJ-N --task-id TASK-N [--selection-file SELECTION.json]
  pm agent workflow save-definition --file DEFINITION.json
  pm agent workflow start --file START.json
  pm agent workflow get UUID
  pm agent workflow pause|resume|approve|confirm-transition UUID --version N --confirm true
  pm agent workflow new-session UUID --version N --selection-file SELECTION.json --confirm true
  pm agent preview task status UUID
  pm agent preview task start UUID --head SHA --confirm true
  pm agent preview task stop UUID --confirm true
  pm agent preview project candidate --workspace-id UUID --project-id PRJ-N --release-id UUID [--refresh true]
  pm agent preview project status UUID --workspace-id UUID --project-id PRJ-N --release-id UUID
  pm agent preview project start UUID --workspace-id UUID --project-id PRJ-N --release-id UUID --head SHA --confirm true
  pm agent preview project stop UUID --workspace-id UUID --project-id PRJ-N --release-id UUID --confirm true

Delivery/workflow/preview require Agent service access (PM_AGENT_URL) and current
native PM login (PM_API_URL). Unconfigured loopback needs no Agent login; configured
Agent access still requires its token. Neither grants PM permissions.
Use the same public origin with /agent, or literal loopback.
Input files use the existing strict API schemas (JSON/YAML, at most 5 MiB).
prepare requires your stable id, taskRevision, baseBranch, scope and explicit v2
executionSelection. develop files contain providerInstanceId, model and optional
purpose/instruction/allowWorktreeWrite; never an action, cwd or endpoint.
Selection files contain {version:2,agentWorkspaceId,agentWorkspaceRevision}.
save-definition includes id, scope, expectedRevision, graph and publish.
start includes a stable id, scope/taskRevision, definitionId/definitionVersion,
baseBranch/repository, Provider/model, executionSelection and separate consent
for execute, worktreeWrite, commit, push, draftPr and (if used) taskStatus.
Only the current finite node types/immutable published versions are supported;
this does not restore the retired Runner or authorize arbitrary DAG execution.
get/brief/candidate/status are observations, not development or task completion.
refresh explicitly reconciles the ORIGINAL delivery/generation/Git/PR/CI receipt;
unknown writes are never retried, and an unknown test cannot be inferred passed.
Changed requirements, code fingerprints or HEAD make old evidence stale. Review
receipts/diff before EACH commit, push and Draft PR authorization. Execution,
workflow/CI success and preview health NEVER mark a task Done. pause does not
cancel in-flight work; new-session preserves evidence and does not run a model.
Preview runs only committed app/server.mjs through the existing Linux namespace
protocol; unavailable isolation is rejection, never an ordinary-process fallback.
A lost preview start/stop response must be queried with status before another action.
```

## 评估

```text

  agent evaluation status
  agent evaluation configure --file SCOPED_METADATA_POLICY.json
  agent evaluation pause|revoke --file ORIGINAL_POLICY_REVISION.json
  agent evaluation export [--pm-context true]
  agent evaluation delete --file OBSERVATION_DELETION.json
  agent evaluation retention
  agent evaluation window-create --file PREREGISTERED_WINDOW.json
  agent evaluation window UUID [--pm-context true]
  agent evaluation decision --file AUDITED_DECISION.json
  agent evaluation decisions [--pm-context true]
  All commands accept --origin AGENT_SERVICE_URL and explicit --pm-context true|false.
  Sampling defaults OFF; release identities come only from deployment-owned service configuration.
  Configure requires an exact Session scope, purpose, expiry/retention and separate random/failure/unknown probabilities.
  Export is sanitized technical metadata, never Chat content or release authorization.
  Pause affects new metadata admissions only; rollback records do not cancel executions, deploy, restore databases or undo PM facts.
  Unknown writes are not retried. Read status/original window/decisions before any new command.
```
