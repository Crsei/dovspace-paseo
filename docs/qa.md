# QA

QA is the main bottleneck of Paseo's product development.

The bar is four questions:

1. Does it work well?
2. Does it regress anything else?
3. Was it tested on every platform it affects?
4. Is there automated coverage, and is that coverage real?

Every pull request needs evidence for the questions its change touches. Pull requests without evidence get closed.

For plugin changes, verify the [SDK import boundaries](plugins.md#sdk-import-boundaries) before
exercising contributions. Include the boundary tests and both runtime loaders in the evidence.

## Evidence

Use the [Dovspace acceptance standard](developer/acceptance.md) to connect a requirement to its
reproduction steps, tested version, evidence and retest conditions. The [worked examples](developer/examples/acceptance.md)
show how to keep a failed check visible after a fix.

Evidence is something someone else can look at:

- The commands you ran, pasted with their output
- The tests you added and their results
- Before and after screenshots
- A video of the interaction
- Logs, requests, responses

Redact what you need to, keep the technical details. If an agent did the work, submit its raw output. A summary drops the details someone else needs to check it.

## Does it work well

A feature that works but stutters, shifts the layout, or misaligns by two pixels is not done.

### UI review

Use the [design rules](design.md#choose-the-layout-for-the-task) and the same representative data before and after the change. Run the checks that apply to the task. Record the device, viewport, theme and any gaps in coverage.

- **First glance.** Show the screen at reduced size for three seconds. Ask what drew attention first. At normal size, can the reviewer name the task and the next action without a hint? Check that each value clearly belongs to its label and that [glyphs align](design.md#8-alignment).
- **Reading.** Read a full passage on wide and narrow layouts. Increase the text size. Check Chinese line breaks, long names, dates and code for clipping or page overflow. Measure [contrast](design.md#3-hierarchy) in light and dark themes, including hovered and selected rows.
- **Interaction.** Complete the task by keyboard and check where focus returns. On a phone, scroll and tap adjacent controls one-handed. Tapping a row menu must not open the row. Record emulation separately from a physical device.
- **Loading and motion.** Watch a cold load on a slow connection. A late badge or count must leave the target under the pointer. Repeat the action with reduced motion and check that the result stays visible and usable.
- **Product demos.** Watch once muted with captions off. Can you identify the problem, the action and the outcome?

## Does it regress anything else

Paseo is composable by design, which means your change sits next to features you didn't touch. Open the surfaces around it. A change to the agent list affects archive, subagents, and tabs; a change to git actions affects worktrees and the checkout flow.

Performance is part of this. The app is Expo React Native, not a web app in a native shell. You are not writing CSS, styles resolve differently, and performance characteristics differ per platform. What feels instant in a desktop dev build can be visibly slow on a phone.

If your change touches a hot path such as the terminal, the message list, or git polling, submit before and after numbers. [terminal-performance.md](terminal-performance.md) has the terminal pipeline and its benchmarks, and [development.md](development.md) covers renderer and React profiling.

## Every platform it affects

Your code does not only run on the platform you tested it on. The same app ships to iOS, Android, browser web, and Electron on macOS, Windows, and Linux, and the daemon runs on all three desktop operating systems plus Docker.

You aren't expected to own every device. You are expected to say what you covered:

| Platform        | Tested | Notes |
| --------------- | ------ | ----- |
| iOS             |        |       |
| Android         |        |       |
| Web             |        |       |
| Desktop macOS   |        |       |
| Desktop Windows |        |       |
| Desktop Linux   |        |       |

Install what you reasonably can. An iOS simulator and an Android emulator cover most of the gap on a single machine, see [development.md](development.md) and [android.md](android.md).

For the rules about which code runs where, read the platform gating section in [CLAUDE.md](../CLAUDE.md). The recurring traps have their own docs: [hover.md](hover.md), [unistyles.md](unistyles.md), [floating-panels.md](floating-panels.md), [mobile-panels.md](mobile-panels.md), [expo-router.md](expo-router.md).

App and daemon versions also drift, in both directions. That has its own contract: [protocol-compatibility.md](protocol-compatibility.md).

## Automated coverage that means something

Tests are evidence only when they exercise the real thing.

- A bug fix needs a regression test that fails on the old code for the reported reason.
- A feature needs tests that go through the same interface a user or a caller uses.
- Web flows need an actual Playwright run, not a mocked-out approximation of one.
- Agent provider work needs manual verification against the real provider by someone who can tell that it worked. A fixture and a mock prove the fixture parses, nothing more.

Tests that mock away the behavior, assert on internals, or pass against the broken code claim coverage that isn't there.

[testing.md](testing.md) is the standard, including how to run suites without freezing your machine. For driving a real daemon in a test, see [ad-hoc-daemon-testing.md](ad-hoc-daemon-testing.md). For mobile flows, [mobile-testing.md](mobile-testing.md). For Electron screenshots, [browser-capture-harness.md](browser-capture-harness.md).
