---
title: Orchestration skills
description: Reusable workflows for handing off tasks, getting a second opinion, and planning with multiple agents.
nav: Skills
order: 33
category: Orchestration
---

# Orchestration skills

Skills give your agents reusable instructions for delegation, handoffs, and reviews. You can also [ask for these workflows directly](/docs/orchestration-workflows) without installing skills.

| Skill              | Use it to                                                            |
| ------------------ | -------------------------------------------------------------------- |
| `/paseo`           | Look up how to manage agents, workspaces, schedules, and heartbeats. |
| `/paseo-handoff`   | Transfer a task and its context to another agent.                    |
| `/paseo-committee` | Get two independent analyses of a difficult problem.                 |
| `/paseo-advisor`   | Get a second opinion on your current work.                           |

## Installation

- **In Paseo:** Open **Settings → your host → Agents → Orchestration skills** and choose which skills to install on that host.
- **From the terminal:** Run `npx skills add getpaseo/paseo` on the machine where your agents run.

Use the same settings card to update or uninstall skills. The host also refreshes selected installed Paseo skills on startup.

## Interactive displays

On a Dovspace host, **Dovspace Intelligent UI** includes a skill for ordinary interactive chats. Ask for a comparison, a task board or an interactive plot. For example:

> Compare a local draft and cloud sync. Estimate two and five days respectively. Let me choose.

The agent can return a Dovspace card, a GenUI control or an Orca diagram. Simple replies can stay text. Turn off **Suggest cards** in the composer before starting a chat, or **Suggest cards on next open** in an existing one. The skill follows the plugin, not the orchestration skill selection. No files are added to provider skill directories.

- **Permissions:** the default card tools don't read your files or publish to PM. `/genui` in an idle chat opts that agent into workspace reads and the `render_ui` tool. Network and GitHub lookups, automatic repair and session review are off by default. Enabling automatic review also covers available history. A handoff to Workbench or Storyboard creates a draft, not an approval.
- **Updates:** update the host to update its bundled plugin and skill together. An existing manual Dovspace Intelligent UI or GenUI installation takes precedence and keeps its own update policy.
- **Disable or remove:** open **Settings → your host → Plugins → Installed**. Disabling keeps the settings. Uninstalling clears them and stops automatic loading across upgrades. It does not delete chats, saved reviews or project data. A running turn is not interrupted.
- **Restore:** choose **Install from source** and enter `bundled:dovspace-intelligent-ui`, or use the CLI below. This uses the host's own copy without enabling external plugins.

```bash
paseo plugin install bundled:dovspace-intelligent-ui
```

## `/paseo`, Paseo Reference

The foundational reference used by the other skills. It teaches agents to check your [agent profiles and their notes](/docs/agent-profiles#guide-delegation-with-notes) before delegating, then apply the selected launch settings. If no profile fits, it directs them to discover available providers and models and tell you about the fallback.

> /paseo show me how to create an agent in a workspace with worktree isolation

## `/paseo-handoff`, Task Handoff

Transfer the current task with a briefing: relevant files, progress, decisions, constraints, and acceptance criteria. The skill checks profiles before choosing the receiving agent; you can name the profile you want.

> /paseo-handoff hand off the auth fix to an implementation agent in its own worktree

The receiving agent gets the context it needs to continue. Ask for a separate worktree when it should edit independently.

## `/paseo-committee`, Committee Planning

Get two agents to analyze a difficult problem independently. The skill checks profile notes for planning and analysis, preferring different provider families when possible.

> /paseo-committee why are the websocket connections dropping under load?

Committee members return analyses without editing files. The main agent synthesizes their plans, implements the solution, and sends the diff back for review.

## `/paseo-advisor`, Advisor

Get another agent's judgment on a design, diff, or question. The skill chooses a profile whose notes fit the work, or uses the profile you name.

> /paseo-advisor did I miss anything in this migration plan?

The advisor returns a second opinion without editing files.
