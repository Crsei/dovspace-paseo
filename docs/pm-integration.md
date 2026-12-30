# PM integration

Use the [Chinese developer handbook](developer/README.md) to choose a Skill, CLI command
or HTTP operation. Its [isolated example](developer/examples/README.md) compares the same
task revision across all three data access paths. Run `npm run pm:docs:check` to check
the local reference against the current PM checkout.

Paseo links to a separately deployed Project Management service. PM owns accounts,
sessions, workspaces, projects, Markdown, attachments, commands, and SSE; Paseo owns the
entry point, workspace mapping, and status surface. The services keep separate storage.
On a shared web origin, Workbench and PM share the browser session and sidebar preferences.

Two delivery paths share one PM build:

- Host split (scheme A): `paseo.localhost` → Paseo, `pm.localhost` → PM. PM pages run in
  PM's own origin; Paseo never reimplements them.
- Same-origin embed (scheme B): one host serves Paseo at `/`, PM web at `/pm/`, and the
  PM gateway at `/pm-api/`. Paseo's `/project-management` route renders PM in a same-origin
  iframe (Web/Electron); mobile keeps using the system browser for now.

Scheme B requires accepting that Paseo's JavaScript shares a browser trust domain with
PM: same-origin scripts can send requests to `/pm-api` with PM's cookies. `HttpOnly`
prevents reading the cookie, not sending it. If that boundary is unacceptable, keep the
host split.

## Baseline

| Fact           | Value                                                                              |
| -------------- | ---------------------------------------------------------------------------------- |
| PM repository  | `https://github.com/Crsei/project-management-agent-v4`                             |
| Local checkout | `../project-management-agent-v4` (sibling; keep its pnpm workspace and lockfile)   |
| PM commit      | `pmCommit` in [`pm-integration-baseline.json`](pm-integration-baseline.json)       |
| PM version     | `0.1.1-preview.2`                                                                  |
| OpenAPI        | `docs/contracts/openapi.yaml` in the PM checkout; the baseline records its SHA-256 |
| Operations     | [Generated contract baseline](pm-integration-baseline.json)                        |
| Paseo commit   | recorded by `docs/pm-integration-clone.json` at each refresh                       |

The [baseline](pm-integration-baseline.json) pins the PM commit, package version and
SHA-256 of its OpenAPI document. Both sync and check compare the local schema and
package version with that commit. Unrelated worktree changes can stay in place.
The [clone record](pm-integration-clone.json) describes the checkout used for the last
refresh. Its Paseo commit is the source revision before generating the snapshots.

The [Projects baseline and design samples](qa-evidence/projects/README.md) identify
the builds used for standalone PM and the embedded page. Use those revisions to
repeat the measurements.

Do not add PM to Paseo's npm workspace. PM remains a pnpm workspace; the two repositories
are built and installed independently.

## Ports

| Service                             | Port    | Notes                                                        |
| ----------------------------------- | ------- | ------------------------------------------------------------ |
| PM gateway (public app + API proxy) | `3225`  | The adapter's default base URL                               |
| PM API                              | `4195`  | Fastify; gateway proxies `/api`, `/health`, `/openapi.json`  |
| PM Agent API                        | `4325`  | Reached through the gateway's `/agent/api` and `/mcp` routes |
| PM worker                           | no HTTP | Required for readiness                                       |
| Unified edge                        | `7000`  | `deploy/pm-integration/Caddyfile`                            |

## Dedicated local stack

Use the repository launcher for the PM stack managed by the persistent terminal.
By default it runs PM on `3225` with its private API on `4195`. The paired release
mode below also serves the public PM installation at `3224`.

```bash
npm run pm:local:start   # API, worker, Agent API and gateway; logs in .dev/pm-integration
npm run pm:local:status
npm run pm:local:stop
```

Use Linux with Node 24 in the PM checkout. Build the PM backend and web first.
Keep `.env`, `.env.worker` and `.env.agent` in that checkout. Run only one API
and worker against the same database and data root. Default mode leaves `3224`/`4194` alone. For the local Paseo task connector, keep `task-sessions.json`
and its private `paseo-host-credential` in `.dev/pm-integration/deployed-config/`.
Do not commit either file.

For read-only repository references in **Project → Knowledge base**, use the PM
document sources or put `knowledge.json` in that same private directory before
starting the API. It takes an array of grants: each names one `workspaceId`,
`projectId`, a unique `sourceId` starting with `repo-`, a display `name`, an
absolute repository `root` and `files` (explicit relative Markdown paths).
Use the private `PM_KNOWLEDGE_CATALOG` file setting on a standalone PM API.
Grant only files every project reader may see. This doesn't authorize a checkout,
scripts, or writes. If a file changes, review its current version in PM before
dispatching another task that requires it. The existing source's own permissions
still apply when reading it through another surface.

**Task → Development basis** previews the role, paths, stage and reading list.
Previewing is not delivery. A context export records retrieval; an Agent tool
receipt identifies the delivered versions. Neither proves model comprehension,
Skill execution or task acceptance. Review proposed changes in **Knowledge base**
with the PM account, not a delegated Agent tool.

Start and status return nonzero if a role is missing, PM is not ready or the
Agent API is unreachable directly or through the gateway. An Agent access
response checks connectivity, not the user's project grants. Use the PM
diagnostics page to locate a failed storage check. Deleting a project in PM
does not release its registered storage: keep the project directory and its
`.dovspace` metadata, even when cleaning up test data.

### Paired PM release

Use this mode only for a reviewed local PM release. Both gateways run in one
process. A single PM API serves `4194` and `4195` with the corresponding loopback
origins. The two entries share the worker, the Agent service on `4325`, storage
and the session database. The integration entry keeps its existing PM Web assets.
Do not start a separate PM stack with `services:start` against those resources.

1. Check `dovspace-paseo status`, the PID and cwd for each PM role and active
   generations. Build the selected PM sources and frozen dependencies under
   `PM/.local/releases/<name>`. Keep the two Web builds, compiled API, worker,
   Agent, gateway sources and installed dependencies together. Verify the
   provenance of the actual distribution. Do not replace a running release.
2. Build the [Agent SDK](developer/agent-sdk.md) and extract the archive into
   `<name>/sdk`. Check `manifest.json` against each installed file. Keep this
   folder writable only by the operator. The manifest detects drift within a
   trusted installation. It does not authenticate the publisher.
3. Back up the Agent store and retain the old release and configuration. During a
   controlled stop of the four PM roles, set the private file
   `.dev/pm-integration/deployed-config/paired-release` to the release directory
   name using lowercase letters, numbers and hyphens. The sibling
   `agent-sdk-mode` defaults to `read`. Setting it to `write` exposes the SDK
   write tool under the current PM permissions and approval policy. Do not put
   credentials in either file. Switch only after the old processes exit.
4. Use `npm run pm:local:start` and `npm run pm:local:status`. Check both
   gateways, including PM and Agent Web. To roll back, stop the owned roles,
   check the old Agent against a private copy of the current store, restore
   the selector and mode, and restart via the same launcher. Older builds may
   reject the `pm-sdk:journal-v1` namespace after a session writes a checkpoint.
   Keep the current store intact. Use a compatible Agent or a reviewed recovery
   plan that accounts for new conversations and pending operations.
   Without a selector the launcher uses its original checkout entries. The
   persistent terminal may start missing roles automatically. Hold the stack
   lock during the switch and check the selected release before restart.

Run `PM_SDK_RELEASE=/absolute/release PM_SDK_CLIENTS=1 npm run pm:sdk:session`
to exercise the PM generation bridge in a disposable fixture. See
[session verification](qa-evidence/pm-agent-sdk/session-parity.md) for the inputs
and verification boundaries. The host's write switch does not change the PM
workspace policy. Check the acting member's project access and the live tool
catalog before executing any steps.

### Bots room identity

The Bots directory plugin can use the same-user PM Unix socket without a PM
login. Workspace integration policy still applies. A chat linked to one task
can read its current decision excerpts and refresh them with `read_task_decisions`.
The socket does not expose the full change history, draft alternatives or a
way to approve a decision. Task displays are PM comments; publishing requires
write access. The gateway and PM TCP API still require their usual sessions.
If you override the default API port `4195`, set `PM_BOOTS_LOCAL_API_PORT` in
the Paseo daemon environment.

In a [Bots team conversation](developer/bots.md#什么时候会启动助手), **Room identity → Use PM account**
requires a signed-in browser and the local PM service on the same host. PM issues
a 15-minute handle for that host, team, workspace, project and membership version.
The daemon receives no browser cookie. Reading requires `domain.read`, posting a
discussion requires `intent.propose`, and assigning work requires `planning.edit`.
Reconnect after expiry or changing accounts. Already admitted work rechecks the
member's current grant independently of the browser session. This identifies the
requester on a trusted host; it does not restrict the host operator's own tools
or filesystem access.

### Storyboard

The Storyboard product partner shows questions and options in the embedded
chat. Reviewing a candidate does not share it. The project receives only the
proposal you submit, not the chat or personal notes.

## Project work

Follow the [development scope](../CLAUDE.md#pm-development-scope) before using live
PM data. Keep the operator's `origin` (the local gateway), `actorId`, `email`, `workspaceId` and
`projectId` in `~/.pm-cli-sessions/dovspace-paseo/work.json` (0600, directory
0700). Never put a password or token in that file. Run `npm run pm:work -- login`
to renew the private CLI session. The page verifier's account is only for QA.

Match the workspace ID returned by `workspace identity` to its row in `workspace list`.
Check the row's project grants against `npm run pm:work -- entity list --entity project`.
Project IDs can repeat across workspaces. A project grant gives no access to sibling
projects. Check both IDs again when changing tasks or resuming a session.

`npm run pm:work -- task list`, `task create` and knowledge commands default to the pinned
project. The wrapper checks both `--project ID` and `--project=ID`. Use a PM checkout with
`runProjectCli`. It checks task and entity ownership on ID-based edits and checks the
parsed target of `plugin call` and `plugin result` before dispatch. Workspace discovery and
the personal notification inbox retain their native scope.

For `task update` and `entity update`, pass the reviewed `--revision` even outside the
wrapper. Use `data.sourceRevision` from `task read` for a task. If it changed, compare
the new content with your intended edit before writing. Keep the original key after
an uncertain create and query `creation-attempt get KEY --kind task`. For tool calls,
use `plugin result --file ORIGINAL` and validate the returned projection with `plugin check`.

Use `npm run pm:work -- --help` for local help without logging in. The profile also
supplies the project for `task brief`, `gallery list|get` and `progress get|report|result`.
For machine-readable failures put `--json-errors` before the command. Read the last
stderr line for `error.code`, `error.status` and `error.message`. Keep the original
checkpoint file and request ID for `progress result`. A stale gallery cursor requires
a new read from the first page.

The browser session, the CLI operator, the built-in PM plugin and the Workbench
directory plugin authenticate separately. A healthy gateway or an open page cannot
confirm the actor. For Agent execution, also match the host, PM workspace, project,
actor grant and destination Paseo workspace in the task connector. The Workbench
plugin uses its own project mappings for delivery. Never copy sessions between them.

After changing `task-sessions.json`, check for active Agent runs, then use
`scripts/pm/start-local.sh restart-agent` to reload only the PM Agent API.

### Dedicated PM browser

For [方式 A](../CLAUDE.md#pm-development-scope), run these commands from the Paseo root
on the development host under the same OS user as the Agent. The local gateway,
Chrome and the [private CLI profile](#project-work) must be available.

1. **First sign-in or expired browser session.** In your own SSH terminal, run
   `npm run pm:browser -- login`. Check the displayed account and gateway. At
   `PM password (hidden):`, enter the PM password. The command fills the PM sign-in
   form in headless Chrome. With a graphical display, use
   `npm run pm:browser -- login --headed` to type directly into the Chrome window.
   Chrome closes and reopens to verify persistence. Never send credentials in chat.
2. **Each invocation.** The Agent runs `npm run pm:browser -- check`. It runs the
   `pm:work` account, workspace, grant and project reads, then independently checks
   the browser session, workspace identity, project grant and the PRJ-004 overview.
   The browser blocks writes including project visit automation. Only explicit sign-in
   permits a login submission. Success prints `PM_BROWSER_OK` and exits 0.
3. **If blocked.** For `PM_BROWSER_LOGIN_REQUIRED`, repeat step 1. For CLI errors,
   check `npm run pm:work -- account me` and renew the CLI separately if needed.
   Resolve mismatches or service errors before retrying. Wait for any other check or
   sign-in to close the profile. Never remove a running browser's lock.

The [browser command](../scripts/pm/work-browser.mjs) uses the configured loopback
gateway and a private Chrome profile under
`~/.pm-cli-sessions/dovspace-paseo/agent-browser/<port>/` (0700). Keep it on the
host. It contains a signed-in session. This check does not grant write permission,
verify task revisions or change how standalone `pm:work` commands run.

## Adapter

`packages/pm-integration` is Paseo's server-side PM API client. It has no runtime dependency
beyond `fetch`.

- `src/generated/operations.gen.ts` is generated from PM's OpenAPI by
  `scripts/pm/sync-contract.mjs`. Every contract operation is addressable by its
  `operationId`; the manifest carries method, path, auth class, path params, and body/media
  types.
- `src/http.ts` is a dependency-free transport used by the adapter and vendored into the
  built-in plugin. It handles bearer/cookie auth, timeouts, error envelopes, downloads,
  and SSE reconnect with `Last-Event-ID`.
- `src/client.ts` exposes `PmClient.request(operationId)`, `probe()`, `download()`,
  `subscribe()`, `executeCommand()`, and `getCommandReceipt()`.
- `src/pages.ts` registers production deep links, including `project-story`,
  `project-workbench` and `project-displays`, with their auth level, parameters and PM dependencies.
  Lab routes are excluded. With PM's Display feature enabled, `project-displays` opens the
  authorized result view. `?view=overview` keeps the library; `?view=display&focus=TASK-001`
  narrows the view to one task. Pass IDs only, not questions, credentials or signed URLs.
  PM owns snapshot history and permission checks. The host does not initiate planning.

Writes never retry. `PmClient.executeCommand()` throws
`PmCommandOutcomeUnknownError` when a write may have committed; callers must query the
original `commandId` with `getCommandReceipt()`. A `409` is a real conflict, not an
unknown outcome.

### Refresh the contract

In the PM checkout, run `pnpm contracts:generate` and `pnpm contracts:check`.
Review and commit intended changes in PM before syncing. To inspect a different
revision, use a separate checkout. Set `PM_REPO` to its absolute path for the sync and check scripts.

From the Paseo root, use `npm run pm:clone` to clone or fetch the sibling PM
checkout and refresh the snapshots and clone record. Fetch leaves its HEAD and
working files in place. To refresh from the current commit without fetching, run

```bash
npm run pm:contract:sync
node scripts/pm/sync-plugin-vendor.mjs
npm run pm:contract:check
npm run typecheck --workspace=@getpaseo/pm-integration
```

For a read-only comparison, run `npm run pm:contract:check`. It checks the manifest,
baseline and plugin copies. Keep the [page registry](../packages/pm-integration/src/pages.ts)
in sync with PM routes separately. Run `npx vitest run test/contract-sync.test.ts --bail=1`
from `packages/pm-integration` for generator changes and `test/pages.test.ts` for page changes.

### Live route probe

```bash
npm run pm:probe -- --base-url http://127.0.0.1:3225 --json artifacts/pm-contract-probe.json
```

The probe calls every manifest operation. Reads use the configured session; writes are
sent without credentials and with `{}` so PM rejects them before mutating. A 404 counts as
reachable only with PM's `{error:{code},requestId}` envelope; Fastify's route-missing 404
fails the probe. Pass `--token`, `--cookie`, or set `PM_INTEGRATION_TOKEN` /
`PM_INTEGRATION_COOKIE` to authenticate reads.

## Paseo plugin

`plugins/dovspace-pm` is a built-in plugin:

- daemon RPCs: `pm.status`, `pm.session`, `pm.workspaces`, `pm.projects`, `pm.pages`,
  `pm.target`
- a full screen with health, session, workspace/project selection, and every PM page
  grouped by scope
- a sidebar entry, workspace-row `PM` badge for mapped workspaces, Command Center
  entries for status and settings, and a host-scoped settings screen
- settings (host-scoped): PM base URL, open mode, and Paseo workspace ↔ PM workspace/project
  mappings

See [Better Paseo Tasks vs. PM](better-paseo-tasks-vs-pm.md) for the separate Agent
board's source inventory and how its interactions and state differ from PM work items.
The [PM experience roadmap](pm-experience-roadmap.md) lists the workspace and review
flows, their acceptance criteria, and the planned Agent analysis features.
See the [plugin and automation plan](pm-plugin-automation-plan.md) for the changes by page.

The host's integration credentials stay in the daemon environment. They are not a web login:

```bash
PM_INTEGRATION_BASE_URL=http://127.0.0.1:3225   # optional override of the setting
PM_INTEGRATION_TOKEN=...                        # opaque PM session token (bearer)
PM_INTEGRATION_COOKIE=pm_v4_session=...         # alternative; token wins
```

The session must belong to a dedicated PM account. Never use another person's session
cookie, and never expose the token to the Paseo app client.

Built-in plugins load on daemon start. Editing the plugin requires a daemon restart (or a
Paseo dev restart); directory-plugin reload does not apply to built-ins.

## Edge

`deploy/pm-integration/Caddyfile` serves both hosts on `:7000`:

- `paseo.localhost` → `6768` (WebSocket and API untouched)
- `pm.localhost` → `3225`, with `/api/v1/internal/*` blocked, SSE unbuffered, and
  Cookie/Origin/Last-Event-ID preserved
- `/agent/api/*`, `/mcp`, `/oauth/*`, `/.well-known/*` stay on the PM gateway
- On the Paseo host, `/pm` and `/pm/*` go to the PM gateway; `/pm-api/*` goes to the same
  gateway with the prefix stripped. Both PM routes run before the Paseo catch-all, and the
  prefixed private API path is blocked alongside the unprefixed one.

PM's `PUBLIC_ORIGIN` must equal the PM external origin (for example
`http://pm.localhost:7000`). PM does not enable CORS; Paseo-side reads go through the
plugin daemon, never the browser.

### Same-origin embed

The PM gateway serves its web build under `/pm/` and aliases its own public routes under
`/pm-api/`. Clients keep their `/api/v1/...` paths behind the alias, so
`/pm-api/api/v1/capabilities` reaches PM's `/api/v1/capabilities` and
`/pm-api/agent/api/...` reaches the Agent API. PM's gateway and the Paseo edge implement
the same prefix, so standalone PM and the embedded PM use identical URLs.

| Path on the shared host | Destination                                         |
| ----------------------- | --------------------------------------------------- |
| `/`                     | Paseo web/daemon                                    |
| `/pm/`                  | PM web build (assets, SPA routes, `/pm/legal.html`) |
| `/pm-api/api/*`         | PM API                                              |
| `/pm-api/agent/api/*`   | PM Agent API                                        |
| `/pm-api/health/*`      | PM readiness/liveness                               |

Build and runtime knobs:

- `PM_WEB_BASE` (default `/pm/`) sets Vite's base. Its value must end with `/`.
- `PM_API_BASE` defaults to `/pm-api`; `VITE_PM_API_BASE` overrides it for a legacy
  root mount.
- `PUBLIC_ORIGIN` is the shared origin, for example `https://paseo.example.com`.
- `PM_SESSION_COOKIE_PATH` defaults to `/`; the default keeps `/oauth/mcp/*` consent
  working because it reads the browser session on a top-level navigation. A deployment
  that never exposes `/oauth` on the shared host may set `/pm-api`. Cookie Path does not
  isolate same-origin JavaScript.
- App HTML is served with `frame-ancestors 'self'`. Account security, password recovery,
  recovery-email verification, invitation acceptance, and `/pm/connect-agent` use
  `frame-ancestors 'none'`, `no-store`, and `no-referrer`; those pages belong in a
  top-level popup.

Paseo's container:

- `packages/app/src/app/project-management.tsx` opens `@/features/pm-container`.
- `index.web.tsx` renders a same-origin iframe at `/pm/`; Electron uses the same file.
  The sandbox keeps `allow-same-origin` so PM's HttpOnly session survives; the frame is
  trusted, same-origin content, not an untrusted embed.
- With the Workbench tabs active, Paseo owns the sidebar, its width and the mobile
  drawer. Embedded PM shows page content without a second navigation rail.
  Standalone PM and embeds without Workbench keep their own navigation.
- Paseo waits for PM's `pm:ready` before showing the iframe: a browser load event also
  fires for a gateway error page. If the wait is noticeable, Paseo shows its standard
  loading animation. You can go back while waiting, or reload the requested PM page if
  it fails.
- `?pmPath=/pm/...` selects the initial route. PM posts `pm:ready`, `pm:route`,
  `pm:auth`, `pm:logout`, `pm:unauthorized`, `pm:workspace-lost`, `pm:error`, and
  `pm:exit` to the parent; the parent checks both `event.origin` and `event.source`
  against the frame and ignores everything else.
- In **New project**, **Create with Agent** opens a separate conversation using the
  current Paseo workspace's Agent settings. Hiding it keeps the conversation; closing
  the editor disconnects it. Each send shares the editable project fields and brief,
  not the local directory or creation journal. A reply can update the draft, not
  submit it or overwrite a field changed while the Agent was answering.
- The conversation uses the existing Paseo runtime. PM offers a slot in the trusted
  iframe document (`pm:project-draft-agent:v1`); Paseo fits its chat panel over that slot.
  Standalone PM keeps the manual editor without connecting to another Agent provider.
- Open `Project Management` from the Command Center or use the **Workbench** sidebar.
  On the shared web origin, sign in or out once in either view. The browser requests
  the current account's workspace and project directory from `/pm-api`. No PM session
  is copied to the daemon. Signing out does not close local agents or terminals.
- **Agent** restores Paseo's workspace list, History, Search, Schedules and installed
  plugin rows. Click the Dovspace logo to browse PM and project tools without
  leaving the current page. A PM task link opens its saved brief before you launch.
  In local development, open PM and Workbench on the same port. A task link keeps
  the hostname you signed in on: `localhost` and `127.0.0.1` don't share cookies.
- Open **Settings** at the bottom of the sidebar. **General** and **Appearance**
  apply to Agent and PM. Search for a page or topic, such as SLA, templates or
  GitHub. Choose a workspace before changing its settings. **My teams** opens
  one team's members, workflow and planning options. Manage host plugins under
  **Host → Plugins**.
- Appearance stays on your device. PM syncs personal preferences to your account.
  Workspace admins publish shared libraries and team rules. Import previous
  local drafts explicitly; importing a shared library publishes it to others.
- Preview **SLA** and **My teams → Automation** before enabling a schedule.
  Team writes run as the publishing administrator. Inbox alerts work without
  email. To receive mail, verify your recovery address and opt in. The worker
  needs SMTP and `NOTIFICATION_MAIL_ENABLED=true`.
- Open **Integration catalog** in Settings or select a project in **Project
  Management status** and open **Project integrations**. A verified automation
  connection does not turn on general issue sync. Select a project to check
  GitHub task links and review recent receipts for each provider's event endpoints.
  **Connections & events** and
  **Project run history** open Agent Web outside the PM frame. For the shared
  production origin, set `EXPO_PUBLIC_PM_URL` to the public HTTPS PM gateway
  that serves `/agent/` for this same deployment. Development uses the configured
  PM gateway. Sign in on that origin if prompted.
- **Authorized applications** separates personal connections and OAuth grants
  from workspace limits. PM tools start read-only. To use an outbound provider,
  approve its HTTPS origin and access level. The project connection and existing
  tool or repository allowlists still apply. A **Deployment draft** grants no access.
- **Usage & limits** estimates costs from observed runs and administrator rates,
  without billing or hard caps. For workspace or archived team deletion, check
  the export and confirm your password. Cancel on the same page within 30 days.
  This retires access, not source files, backups or retained audit records.
- **Inbox** contains your notifications. Use **Activity** for workspace changes.
  Open **Page notices** in the inbox to check connection warnings and action
  results from the current PM page. These notices have a separate unread
  indicator. Reading them leaves your personal notifications unchanged.
  With a notification focused, press **M** to toggle read, **E** to archive or
  return it, or **O** to open its target. **Ctrl/Cmd+Z** undoes the last change.
  **Delivery alerts** counts tasks, not unread messages. A **+** marks a partial
  count. Open it to check current PR, test and Agent issues by task. Choose
  **For me** for assignments, watches and response requests, or **All accessible**
  to include other tasks. Opening an alert doesn't change notification state.
- The top tabs switch between open pages. Standalone PM shows the current
  workspace's pages. In Paseo, the window's tab bar also includes Agent and
  plugin pages. The project name, views and member controls share one row
  inside the rounded content panel. On wide screens, click the project name
  to switch projects.
  Drag a tab to move it. Right-click to pin it, close others or close tabs
  to its right. Pinned tabs stay open. Use **+ → Reopen closed page** to
  restore the last group. In Paseo, **Alt+Shift+R** restores it and **Alt+Shift+W** closes
  a page; browsers can reserve **Ctrl/Cmd+W** for the whole window tab.
  Closing an Agent page doesn't stop its sessions.
- In integrated PM, choose **Ask Agent** on a work page. Check the Paseo host,
  workspace and model. The selected page chip attaches the title and path.
  Deselect it to omit both. The message excludes URL parameters and page contents.
  Each send starts a visible Agent conversation in the chosen workspace.
  **Open chat** shows the source page alongside the chat on wide screens.
  **Run in background** keeps PM open. Use **View chat** to read the reply or
  respond to a permission request. The Agent sidebar links back to the source
  and lists up to three other recent PM conversations. This window remembers
  up to 20 links for the same PM account and checks page access on reload.
  Creating a conversation leaves PM task assignment and status unchanged.
- Select a task's **Delivery (PR / CI)** badge to check the linked PRs and sessions.
  **Project Management status** also links to **Task board** and **Project delivery
  alerts** when a project is selected. Opening those pages doesn't contact GitHub.
- Overview, Workbench, Storyboard, Board and other project views share a tab.
  The underline marks the current view. Return to the tab for the last view
  and filters. A task's Back button returns to the originating view.
  Reloading restores tabs in this window for the same account, subject to
  current access. Select the Agent header's project to check the execution
  directory, open its linked task or jump to **Task results**, **Product storyboard**
  or **Result library**.
- **Project → Workbench** opens Pending on first visit. Use **Deliveries**
  for the queue or recent releases and **Scenarios** for product stories.
  Saved Results and Storyboard links still open their targets. See the [Workbench guide](workbench.md)
  for Agent handoff, evidence, sign-off, panels, presentations and exports.
- **Knowledge base → Session notes** collects deliberately
  shared recaps. `pm_read_gallery` reads those notes and current publications
  together; it does not read private chats or partner notes. Copying a handoff
  never dispatches work.
- Switch between **Auto**, **Guided** and **Expert** anywhere in a project. The
  choice changes the level of explanation, not permissions or approval requirements.
- In **Workbench → Scenarios**, use the [product map](storyboard-refactor.md)
  to browse the story tree by topic or find shared notes and decisions by tag
  or task. Numbered links open the same reader. Open a cited version in
  Workbench or copy a handoff. Pins and unread markers are personal.
  Start with an idea or review a saved requirement edit under **Changes**.
  Compare options, check affected tasks, then share a proposal. A decision records
  your choice. Apply the listed edits individually. Replanning, implementation,
  verification and confirming the outcome are separate actions. Unknown outcomes
  must be reconciled against the original request, never submitted as a new one.
- **History → Development** places dated recaps alongside real publications.
  A recap cites a source; it cannot backdate a publication or attest to approval.
  **Decisions** replays formal decisions and compares display versions. Usage covers only
  observable turns attributed to the change. Missing data is not zero cost.
  **Memory** controls project-scoped notes in this browser. Only confirmed notes
  with sharing enabled guide new partner prompts. Agent Chat retains messages
  separately. Paseo conversations use the selected workspace's actual permissions.
- A PM task Agent can publish a static HTML page, a blackboard of Markdown cards
  or a report when it delivers work. To request another display from an available
  PM session, select **Task results → Ask Agent to generate**. Publication uses
  task comment permissions and doesn't close the task. Project readers and
  authorized Agents can read the source without access to the original chat.
  Hiding the comment removes its preview and canvas card, not its history.
  For a read-only Agent integration, a workspace administrator can grant a
  named member **Task development updates** for one project in **Authorized
  applications**. A signed development session on the current task revision can
  post progress or displays and propose knowledge for review. This doesn't
  authorize other writes, external clients, acceptance or deployment. Changing
  the membership invalidates the grant. Blocking the Agent disables it.
- **Display canvas** connects publications in time order. Dashed lines show task
  relationships, not execution order. Pan, zoom or drag a card to arrange the view.
  Play the timeline, scrub to a result, or choose **Go to related display**.
  Double-click a card to read it, or select **Open task** for its original context.
  Use the version indicators to update only an affected display. An earlier
  publication is not evidence that the new requirement has passed.
- Use **Ctrl/Cmd+K** for projects, tasks, documents, Agent titles, workspaces
  and actions. **/** searches within the project list or a task collection.
  In Workbench, use a project's menu to favorite, pin or move it. The logo
  brings the navigation back from Agent or the collapsed icon rail.
- **Home** shows active sessions across authorized workspaces and connected hosts.
  Filter by host, project, provider or source to find a Bot, scheduled run or
  independent chat. The review queue is based on PM workflow status. Offline
  hosts and unavailable sources do not count as completed runs.
- In Agent, choose **Task** above the composer or in the project menu. A step
  count comes from the current plan. **Find or create a task** searches the
  mapped project. Confirm an existing task, an addition, a subtask or a new
  task; sending an ordinary chat message never creates a task.
- On a board, select an execution summary to open the task's **Agent** tab.
  Open the original conversation to answer requests or continue work. To run
  another Agent on the same revision, give it a distinct role in the handoff.
  Roles share the checkout. Use **Review** to check delivery separately from
  the run outcome, **Changes** for diffs and **Activity** for audit events.
- Choose a PM workspace by name at the top of Workbench or in PM. The last choice is
  scoped to the browser origin and PM account and checked against current memberships.
  If several are available and none is selected, choose one. Choose **All workspaces**
  to bypass restoration. Switching does not change the open checkout or grant project access.
- PM links keep their original workspace, project and task. A link to a workspace you
  cannot access opens the chooser instead. Sign in with another account or request an invitation.
- The native Command Center entry uses the build's `EXPO_PUBLIC_PM_URL`. If it is
  unset, open `Project Management settings` in the Command Center, set the Base URL,
  and open PM from the sidebar.
- In the Expo dev server, `packages/app/metro.config.cjs` proxies `/pm` and `/pm-api` to
  `PASEO_PM_DEV_ORIGIN` (default `http://127.0.0.1:3225`) and rewrites the dev Origin to
  that target for PM's origin check. This is dev-only; the production edge must set PM's
  `PUBLIC_ORIGIN` to the shared origin and leave Origin unchanged. `PM_PUBLIC_ORIGIN` on
  the PM process must name that same target, as `npm run pm:local:start` does when it is
  unset. A value left over from the unified edge rejects every POST with
  `403 origin_forbidden` while GETs still load, so saved-change review reads fail and the
  task description shows "Saved changes unavailable".
- On Web and Electron, the plugin sidebar opens `/project-management` in Paseo. Links
  from Workbench, Bots and PM to pages on the shared origin or Expo's configured
  PM gateway open in that same tab. The address keeps the page, filters and evidence
  anchor in `pmPath`. In PM, a normal click on a local Workbench link returns to
  that surface in the same tab. Other PM deployments, protected account flows and
  standalone Agent pages use the external opener. On native, the sidebar opens `/pm/` at the
  plugin's configured Base URL in the browser.
- In standalone PM, open **Settings** at the bottom of the sidebar. Choose
  **Interface & appearance** for theme, language and page layouts.
- In Paseo Web and Electron, open **Settings** from Agent or PM. **Agent + PM**
  contains **General** (interface language) and **Appearance** (theme and fonts).
  PM supports Simplified Chinese and English. Other languages show PM, including
  project drafting, in English without changing the language of Agent.
- In **PM**, choose display preferences, account, workspace, notifications,
  integrations, billing, workflows and data, or Agent extensions. The workspace
  name above the editor switches workspaces. A link to a particular PM setting
  keeps its workspace and opens that editor in Settings. The host's **PM
  connection & mappings** controls the plugin connection, not your PM login.
- On a shared origin, hidden PM tabs release their live subscriptions. Where Web
  Locks are available, one visible window subscribes; the others refresh their
  own authorized snapshots every 15 seconds. Windows do not exchange task data.

#### Visual contract

Paseo's default `light` and `dark` themes mirror PM's palette and type roles. The container
passes the host appearance into the frame through a same-origin adapter: on `pm:ready` and
whenever Paseo's theme changes, the adapter sets the frame document's scheme and PM's CSS
variables on `documentElement`. The frame's `data-pm-theme="paseo"` marks Paseo as the
theme owner. PM links back to the shared controls instead of showing a second picker.
PM's settings catalog owns the editors within each group. The frame announces the
group with the PM route, so a deep link selects the matching Settings row.

The adapter does not write PM's preference store. PM keeps its own language, fonts,
theme and accent for standalone use, even when a PM-only preference is saved from
Settings. Theme variants are forwarded the same way. The iframe background follows the host surface from
first paint, which avoids a white flash before PM mounts. This contract applies to the
same-origin embed; on the host split, PM runs on its own origin and keeps its own theme.
The plan and its verification record are in `docs/refactors/pm-style-alignment.md`.

## Verification

Check the local contract and compile the plugin without starting a service.

```bash
npm run pm:contract:check
npm run pm:plugin:check
```

Run `npm run pm:work:verify` to compare one task revision in PM Web, the CLI, the PM
tool catalog and the host client. Use Node 24, Chrome, Docker and the sibling PM
checkout with its dependencies installed. Build PM Web for `/pm/` with the
`/pm-api` proxy. The check serves `apps/web/dist` by default. Set `PM_FLOW_WEB`
to select a separate build and `PM_FLOW_EVIDENCE` to save screenshots locally.
It creates a disposable PostgreSQL 16 database, worker, API and private CLI home.
The test revokes access in that fixture only. See the [recorded run](qa-evidence/pm-project-flow/README.md)
for coverage and limitations.

For the [publishing Run check](qa-evidence/pm-publication/README.md), run
`npm run pm:publication:verify`. This starts two real Pi runs against a local
`qwen3:8b` model on Ollama at `127.0.0.1:11434`. Install Pi and load the model
before the check. To exercise a second local model, set `PM_FLOW_MODEL=qwen3.6:27b`.
The check uses a temporary home, a new PM account, a loopback Agent
service and the same Web build options as the previous check. It opens the exact
publication and version in Chrome, compares the PM and Agent receipts, then
edits one publication and revokes access in the fixture. A failed generation or
an ordinary text reply without a complete display fails this check. Review the
content separately before accepting any deliverable.

When consuming `subscribeEvents`, retain only complete frames. A transient
interruption resumes from the last delivered cursor. A revoked grant or expired
cursor stops the stream. Clear inaccessible data, obtain a fresh authorized
snapshot and subscribe with its cursor. Never replay a write during recovery.

Use an isolated PM deployment and test account for live checks. Point
`PM_INTEGRATION_BASE_URL` at the test gateway and `PASEO_RPC_URL` at the test daemon.
The [route probe](#live-route-probe) exercises the full contract. Use the page ID
for the flow you changed in the browser check.

```bash
npm run pm:probe
npm run pm:pages:verify -- --only project-workbench
npm run pm:plugin:rpc
```

Check the selected IDs and the passed, failed and skipped counts in
`artifacts/pm-pages-report.json`. Each run replaces this file. A successful exit can include
skipped pages or an empty selection. Record the tested IDs and build with the results.
The page check detects login redirects, missing pages and bootstrap failures. Exercise
the affected interactions separately. Verify that `/health/ready` returns 200 before
trusting writes or page data.

## Historical verification

These results cover the 2026-11-26 build on the local PM gateway (`:3225`) and the rebuilt
PM API. For later work, check the [current scope and evidence](dovspace-tasks.md#开发进度)
against the [contract baseline](pm-integration-baseline.json) and page registry.

| Check                           | Result                                                                                                                                                                                                |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract manifest               | 187 operations, 174 paths, OpenAPI SHA-256 matches the baseline                                                                                                                                       |
| Live route probe (anonymous)    | 187/187 reachable; writes rejected before mutation                                                                                                                                                    |
| Live route probe (test session) | 187/187 reachable (45 × 200, 67 × 400, 40 × 401, 2 × 403, 30 × 404, 3 × 503)                                                                                                                          |
| Page matrix (3225/4195)         | 34/34 production pages passed with an isolated PM test account and Chrome                                                                                                                             |
| Direct sidebar entry            | Opens `/project-management` on the Paseo origin; PM owns the login page when no browser session exists.                                                                                               |
| Plugin                          | typecheck + lint clean; real compiler produced client/server bundles; an isolated daemon loaded all six RPCs and returned live status, the test actor, one workspace, and an explicit unmapped target |
| PM ready                        | **200** after removing the stale `859e19a1…/PRJ-001` mount and its project blob registration                                                                                                          |
| PM web base build               | `PM_WEB_BASE=/pm/`; clean `dist` has 0 root-relative `/assets` URLs, all HTML script/link URLs under `/pm/`, and the provenance marker matches every emitted file                                     |
| Same-origin gateway             | `/pm/`, `/pm/assets/*`, `/pm/agent/*`, `/pm/legal.html`, `/pm-api/api/*`, `/pm-api/health/*` return 200; `/pm-api/api/v1/internal/*` returns 404; legacy `/api/*` unchanged                           |
| Same-origin browser load        | `/pm/` boots to the PM login page; requests use `/pm-api/api/v1/*`; an iframe receives `pm:ready` and `pm:route` from PM                                                                              |
| Paseo container                 | Built web export; `/project-management` renders the sandboxed `/pm/` iframe; no Paseo or PM workspace top bar; PM's sidebar/back control returns to the previous Paseo page via `pm:exit`             |

The page matrix used a dedicated account created with PM's `scripts/create-account.ts`,
a sample workspace, and the session in `artifacts/pm-test-session.json` (ignored, 0600).

## Known gaps

- The stale `859e19a1…/PRJ-001` mount and its project blob registration were removed on
  2026-11-26 because the project directory no longer existed. Do not recreate a fake
  project directory; a new project starts from an existing source or an explicit upload.
- Same-origin embedding was verified against the built web bundle, the PM gateway, and a
  browser iframe. The Caddyfile was not run in this checkout (`caddy` is not installed);
  run `caddy validate --config deploy/pm-integration/Caddyfile` before deploying.
- The PM Agent API and `/mcp` are routed by the PM gateway. Paseo proxies only
  `/pm-api/agent/api/*` on the shared origin; `/mcp` and `/oauth/*` stay on the PM host.
