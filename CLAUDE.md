# Dovspace development guide

`AGENTS.md` links to `CLAUDE.md`. Edit `CLAUDE.md` and keep the symlink intact.

Dovspace uses Paseo to run and monitor coding agents on your hosts. Project Management (PM)
owns project data, permissions, tasks, evidence and reviews. Paseo owns the host connection,
agent sessions and the container that opens PM pages. Supported providers include Claude Code,
Codex, GitHub Copilot, OpenCode, Pi, Antigravity and Muse Code.

## Start here

- For non-trivial work, list `docs/` and read the relevant [guides](#docs) first. Requests to
  check "the docs" refer to this repository's `docs/` directory. Check it before going online.
- For Dovspace feature plans, changes and reviews, use the [shared acceptance standard](docs/developer/acceptance.md).
  Reuse existing criteria and failure cases. Add only task-specific checks and constraints.
  Report evidence for the version tested, what needs rechecking and any applicable resource limits.
- For UI work, [choose the layout for the task](docs/design.md#choose-the-layout-for-the-task)
  before styling. Use the [UI review](docs/qa.md#ui-review) to check the result.
- For current scope, evidence and remaining work, start with the [Dovspace checklist](docs/dovspace-tasks.md).
  Check the working tree in each affected repository. When updating the checklist, link
  to the evidence for the version and platform tested.
- **Never restart the main daemon on port 6767 without permission.** It manages running agents.
  A timeout alone does not justify a restart. See [daemon logs](docs/development.md#daemon-logs).
- **Never run the full test suite locally.** Use [targeted checks](#verification).
- Before starting services, check the [persistent terminal](#quick-start).

## PM development scope

Use **PM integration 2026-11-25** for development and only projects granted to the
[pinned operator](docs/pm-integration.md#project-work) in that workspace. The current
operator is **Local Administrator** and the default project is **Dovspace · Paseo × PM** (`PRJ-004`).

1. Before live PM work, run `npm run pm:work -- account me` and
   `npm run pm:work -- workspace identity`. Match the actor, email and workspace ID to
   the private work profile. Check `npm run pm:work -- workspace list` for project grants.
2. Before writing, verify the same account, workspace and target project in the browser.
   For 方式 A, the [dedicated Chrome check](docs/pm-integration.md#dedicated-pm-browser)
   performs step 1 and this browser check together. Check the task's project and revision
   separately. Stop PM writes if any value differs or cannot be verified.
3. The Workbench plugin has a separate service identity. Its local `PRJ-001` mapping does
   not authorize `PRJ-004`. Never substitute another project, the verifier's session or
   a plugin credential to get past a missing grant.

### 方式 A · Record the current session in PRJ-004

When the user instructs you to **按方式 A** or **按方式A**, reconcile the current session
once with **Dovspace · Paseo × PM** (`PRJ-004`) for development and testing. Defining,
quoting or discussing the convention does not trigger it. Apply the scope checks above
and the [project write rules](docs/pm-integration.md#project-work).

Run `npm run pm:browser -- check` yourself on each invocation and again when resuming
before writing. Require exit 0 and `PM_BROWSER_OK`. Do not ask the user to verify their
personal Chrome. On `PM_BROWSER_LOGIN_REQUIRED`, direct them to run
`npm run pm:browser -- login` in their own terminal, then rerun the check yourself.
Never request a password or copy a session. On any failure, keep PM read-only and
report what could not be verified. A successful check alone never triggers a backfill.

1. **Cover the whole session.** Start at the first exchange, including turns before the
   request. Record a chronological account of each user request and Agent response,
   decisions, corrections, attempts, results and open questions. Follow the latest user
   direction. Exclude secrets, private transcripts, raw tool logs and other sessions.
   Report gaps if earlier turns are unavailable.
2. **Inspect the project first.** Run `npm run pm:work -- task list --archived include`.
   Read related tasks, revisions, dependencies, comments and Workbench results. Match by
   task ID, goal and acceptance criteria. Use a stable session reference and turn ranges
   to identify prior entries. On repeat, write only new or changed material.
3. **Manage tasks automatically.** Update matching tasks. Reopen them only if work resumes.
   For each distinct goal without a task, create one with acceptance criteria, including
   work already done. Link related tasks, preserve others' edits and set status from
   evidence. Record each exchange on the relevant task or in a project note for
   discussion without a task.
4. **Clean up related test tasks.** Archive superseded test tasks. Permanently delete only
   verified disposable duplicates or mistakes from this work with no dependencies,
   inbound references, other contributors' work or delivery evidence. Archive first,
   reread the revision and pass the exact task ID to `--confirm`. Leave uncertain cases intact.
5. **Adapt [Workbench](docs/workbench.md) to the user's goal.** Where useful, add or
   update a [hands-on example, comparison or test replay](docs/workbench-experience.md#先决定要验证的动作).
   Link it to the task, revision and evidence. Preserve prior versions. Keep publication,
   completion and formal review separate. This instruction grants no review approval.
6. **Verify and report.** Read back changes and check original receipts for uncertain
   writes before retrying. Return task IDs, actions and reasons, Workbench links,
   session coverage and any unresolved items.

## Repository map

This checkout uses npm workspaces. See [where to make changes](docs/dovspace-tasks.md#去哪里改)
for sibling repositories and their source paths.

| Area                                         | Owner                                                               |
| -------------------------------------------- | ------------------------------------------------------------------- |
| Expo app and Electron wrapper                | `packages/app` and `packages/desktop`                               |
| Agent lifecycle, WebSocket API and MCP       | `packages/server`                                                   |
| Wire schemas, client SDK and encrypted relay | `packages/protocol`, `packages/client` and `packages/relay`         |
| CLI and plugin SDK                           | `packages/cli` and `packages/plugin`                                |
| PM adapter and page IDs                      | `packages/pm-integration`                                           |
| Embedded PM navigation and presentations     | `packages/app/src/features/pm-container`                            |
| Bundled plugins                              | `plugins/`, including `dovspace-pm` and the Intelligent UI snapshot |
| Paseo website                                | `packages/website`                                                  |

PM's pages, API and Dovspace marketing site live in `../project-management-agent-v4`, a separate
pnpm workspace. Keep PM UI changes there. The Workbench directory plugin and the PM Workbench
page have [different responsibilities](docs/workbench.md).

The [project skills](.agents/skills/) cover planning, progress, work logs, reporting and delivery.
Edit their source in `.agents/skills/` and keep the matching `.claude/skills/` symlinks.

## Quick start

On `algernon`, run **`dovspace-paseo status`** first. Reuse the [persistent terminal](docs/development.md#persistent-dovspace-terminal)
for Web (8081), the dev daemon (6768) and PM (3225). Run `dovspace-paseo` to attach,
then press `Ctrl+b` followed by `d` to detach. If the user service is inactive and you
need the stack, run `dovspace-paseo start`. Don't launch duplicate servers.

For manual development without the service, use the Node version in
[`.tool-versions`](.tool-versions). Run each dev server in its own terminal.

```bash
npm run dev                   # Dev daemon on 127.0.0.1:6768
npm run dev:app               # Expo on 8081
npm run dev:desktop           # Electron with its own Expo server
npm run cli -- daemon status
npm run cli -- ls -a -g
```

Dev scripts and the repo CLI default to `.dev/paseo-home`. Packaged desktop uses `~/.paseo`.
Honor the injected environment in managed worktrees. See [development](docs/development.md)
for setup, overrides and debugging. Daemon logs live in `$PASEO_HOME/daemon.log`.

For an APK requested by Mo, use `npm run build:apk:arm64`. It writes
`artifacts/paseo-dogfood-arm64.apk` with diagnostics without starting a device.
`npm run build:apk` builds all four Android architectures.

## Verification

**Run `npm run typecheck` and `npm run lint` after every change.** Use the root npm scripts
for linting and formatting. They run oxlint and oxfmt. Run `npm run format` before committing.

```bash
npm run format:check                  # Check the tree without writing
npm run format:check:files -- CLAUDE.md
npm run format:files -- CLAUDE.md     # Format only the named files
npm run lint -- packages/app/src/components/message.tsx
```

- Before diagnosing cross-package type errors, [rebuild the owning stack](docs/development.md#built-workspace-packages).
  Use `npm run build:client` for client declarations or `npm run build:server` for the daemon and CLI.
  Stale `dist/` declarations can break inference. Avoid duplicate types or callback annotations
  that mask stale declarations.
- Run `npx vitest run <file> --bail=1` only for the test file you changed. Target individual
  Playwright specs for affected flows. Use CI for full coverage. Never run workspace-wide tests
  unless explicitly requested. Redirect output from an authorized broad run to a file.
- Reuse existing suites, npm scripts and CI jobs. Do not repeat checks another agent reported
  green for the same changes. Never add authentication checks to tests. Providers own auth.
- For PM changes, follow [PM verification](docs/pm-integration.md#verification).
  For generated files, use the [contract refresh](docs/pm-integration.md#refresh-the-contract)
  and [bundled plugin](docs/plugins.md#built-in-plugins) instructions. Never edit generated snapshots by hand.
- Follow [testing](docs/testing.md) and [QA](docs/qa.md). Record what you exercised and which
  platforms remain untested. Keep credentials and private project data out of shared evidence.

## Routing and protocol

- Read [Expo Router](docs/expo-router.md) before changing routes, startup routing, remembered
  workspace restore or active workspace selection.
- Read [protocol compatibility](docs/protocol-compatibility.md) before touching `packages/protocol`.
  Old and new clients and daemons must parse each other's messages. Add optional fields only.
  Never narrow or remove fields. Keep wire schemas free of `.transform()`, `.catch()` and `.preprocess()`.
- Gate each feature once on `server_info.features.*`. Run the feature or ask the user to update
  the host. Do not add fallback paths. Tag each shim at the deletion site with
  `// COMPAT(name): added in vX, remove after <date>`.
- Use [dotted RPC names](docs/rpc-namespacing.md) with matching `.request` and `.response` suffixes.

## Platform gating

Share code across iOS, Android, browsers and Electron. Follow [Unistyles](docs/unistyles.md)
for theme changes. Never add `useUnistyles()` calls. Import runtime gates from
`@/constants/platform` and the layout hook from `@/constants/layout`.

| Need                                               | Use                                         |
| -------------------------------------------------- | ------------------------------------------- |
| DOM access, including refs cast to `HTMLElement`   | Guard with `isWeb`                          |
| Haptics, camera, push tokens or other native APIs  | `isNative`                                  |
| Electron preload bridge, file dialogs or title bar | `getIsElectron()`                           |
| Phone vs. tablet or desktop layout                 | `useIsCompactFormFactor()`                  |
| OS-specific behavior                               | Inline `Platform.OS` check only for that OS |

Use Metro file extensions for separate implementations. Import the module without a suffix.
Use `.native.ts(x)` or the base file for native, `.web.ts(x)` for browsers and `.electron.ts(x)`
for Electron-specific code. With `PASEO_WEB_PLATFORM=electron`, Metro tries the Electron file
before the web file. Keep inline gates small.

Follow [hover](docs/hover.md) for web controls. Track `onPointerEnter` and `onPointerLeave` on a plain outer
`View` and put press actions inside it. Native controls must never depend on pointer or hover
events. Reveal actions with `isHovered || isNative || isCompact`.

## Docs

### Dovspace

- [Dovspace design principles and walkthrough (中文)](docs/dovspace-design-principles.md)
- [Component motion plan and interaction checks (中文)](docs/component-motion-plan.md)
- [Shared acceptance standard](docs/developer/acceptance.md) · [Worked examples](docs/developer/examples/acceptance.md)
- [Standalone proposal review plan and examples (中文)](docs/proposal-review-plan.md)
- [Agent SDK for Python and TypeScript](docs/developer/agent-sdk.md) · [SDK verification](docs/qa-evidence/pm-agent-sdk/README.md)
- [Developer handbook (中文)](docs/developer/README.md) · [Bots guide](docs/developer/bots.md) · [Skill, CLI and API mapping](docs/developer/capability-mapping.md)
- [Bots architecture and roadmap (中文)](docs/developer/bots-architecture.md)
- [Alma personal assistant routing and design notes for Dovspace Bots](docs/alma-personal-agent-routing.md)
- [Delivery checklist](docs/dovspace-tasks.md) · [PM integration](docs/pm-integration.md) · [Theme alignment](docs/refactors/pm-style-alignment.md)
- [User journey checklist from sign-up to delivery review (中文)](docs/developer/usage-checklist.md)
- [Dovspace Account setup](services/account/README.md) · [Account and local mode plan (中文)](docs/dovspace-account-plan.md) · [Verification](docs/qa-evidence/dovspace-account/README.md)
- [Dovspace website inventory and plan](docs/dovspace-website-plan.md) · [Marketing site verification](docs/qa-evidence/marketing/README.md)
- [Workbench](docs/workbench.md) · [Storyboard](docs/storyboard-refactor.md) · [Workbench content plan](docs/workbench-content-plan.md) · [Bots collaboration](docs/bots-collaboration.md)
- [Workbench interactive delivery plan](docs/workbench-experience.md)
- [PM project list, task preview and overview plan (中文)](docs/projects-refactor-plan.md)
- [PM Workbench page refactor plan (中文)](docs/workbench-refactor-plan.md) · [Workbench and task interface plan (中文)](docs/workbench-task-refactor-plan.md)
- [Inbox design plan (中文)](docs/inbox-design-plan.md) · [PM documents refactor plan (中文)](docs/documents-refactor-plan.md)
- [PM experience roadmap](docs/pm-experience-roadmap.md) · [Plugins and automation plan](docs/pm-plugin-automation-plan.md) · [Task feature comparison](docs/better-paseo-tasks-vs-pm.md)

### App and interaction

- [Product](docs/product.md) · [UI terminology](docs/glossary.md) · [Design](docs/design.md) · [Unistyles](docs/unistyles.md) · [App translations](docs/i18n.md) · [Website translations](docs/website-i18n.md)
- [Forms](docs/forms.md) · [Hover](docs/hover.md) · [Floating panels](docs/floating-panels.md) · [Menus](docs/menus.md) · [Keyboard shortcuts](docs/keyboard-shortcuts.md)
- [Expo Router](docs/expo-router.md) · [Notifications](docs/notifications.md) · [Mobile panels](docs/mobile-panels.md) · [Explorer sidebar](docs/explorer-sidebar.md) · [File icons](docs/file-icons.md)
- [Timeline sync](docs/timeline-sync.md) · [Stream performance](docs/agent-stream-performance.md) · [Expand and collapse](docs/agent-stream-disclosure.md) · [Markdown](docs/markdown-renderer.md) · [Native selection](docs/native-text-selection.md)
- [Terminal worker](docs/terminal-worker.md) · [Activity](docs/terminal-activity.md) · [Rendering](docs/terminal-rendering.md) · [Latency](docs/terminal-performance.md)

### Daemon, providers and access

- [Architecture](docs/architecture.md) · [Agent lifecycle](docs/agent-lifecycle.md) · [Data model](docs/data-model.md) · [File observation](docs/file-observation.md)
- [Providers](docs/providers.md) · [Custom providers](docs/custom-providers.md) · [OpenCode event baseline](docs/opencode-global-event-baseline.md) · [Git forges](docs/forge-providers.md) · [Plugins](docs/plugins.md)
- [Protocol compatibility](docs/protocol-compatibility.md) · [Validation](docs/protocol-validation.md) · [RPC names](docs/rpc-namespacing.md) · [Service proxy](docs/service-proxy.md)
- [Connected hosts](docs/connected-hosts.md) · [Permissions](docs/permissions.md) · [Hub](docs/hub.md) · [Hub security](public-docs/hub/security.md) · [Relay security](docs/relay-endpoint-security.md) · [Threat model](SECURITY.md)

### Development and delivery

- [Development](docs/development.md) · [Coding standards](docs/coding-standards.md) · [Testing](docs/testing.md) · [QA](docs/qa.md)
- [Mobile testing](docs/mobile-testing.md) · [Isolated daemon](docs/ad-hoc-daemon-testing.md) · [Electron capture](docs/browser-capture-harness.md)
- [Android builds](docs/android.md) · [Docker](docs/docker.md) · [Release](docs/release.md)

### Writing docs

- Update the section that owns the subject. Remove obsolete text. Keep one source for each fact
  and link to it elsewhere. Add new guides to the relevant group above and link from related docs.
- Keep this file and `CONTRIBUTING.md` as entry points. Put activity requirements in testing or
  QA and subject-specific constraints in the corresponding guide.
- Explain cross-package constraints, tradeoffs and pitfalls. Keep implementation details in code
  comments and link to the file when a reference helps.
- Match the guide's language. Use short sentences and second person. State the rule first and
  explain the reason when needed. Cut repetition, rhetorical contrasts, unsupported claims of
  importance, hedging and filler. Avoid “honest”, “robust”, “seamless”, “powerful”, “simply”,
  “just” and “delightful”.

## Release branches

Merge normal PRs into `main`, including while a beta soaks or a release is being finalized. Each
release builds in a short-lived release workspace from `origin/main` or a release tag. See
[release base and source](docs/release.md#release-base-and-source).

## Doop canvases

For each new Doop canvas you create for this repository, set **Share → Anyone with the link can… → Edit**. If `.dev/doop-share-recipient` exists, invite the account listed there directly as an editor so the canvas appears in their Doop home. Verify the link setting and any configured invitation before sending the link. Keep the recipient file local.
