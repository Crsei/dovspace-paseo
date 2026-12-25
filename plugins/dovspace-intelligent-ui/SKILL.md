---
name: dovspace-intelligent-ui
description: Use in Dovspace or Paseo chat for task reports, decisions, sortable tables, linked dashboards, native widgets and interactive diagrams.
---

# dovspace-intelligent-ui

Follow requested output formats exactly; never add UI to structured responses. Use prose for simple answers. In a final chat reply, lead with the conclusion in the user's language. Choose one UI dialect only. Insert a tool's returned fence verbatim once, at top level. If validation fails, correct once, then fall back to prose.

- **Progress or handoff** → `dovspace_ui_report`. Send new snapshots oldest first. Reuse board `id` and `taskId`, change event `id`. Attribute reports; use `review` for pending checks, `done` only for reported completion. Example input:
  `{"id":"release","title":"Release","reports":[{"id":"fix","taskId":"login","title":"Login","group":"Web","agent":"Dev","status":"review","summary":"Fix reported; QA pending"}]}`
- **Decision** → `dovspace_ui_generate` with `choose`, `compare` for tradeoffs, or `configure` for independent questions. Example:
  `{"id":"scope","intent":"choose","title":"Test scope?","groups":[{"id":"tests","items":[{"key":"focus","label":"Focused","detail":"Changed paths"},{"key":"all","label":"Full","detail":"All paths"}]}]}`
  To revise, keep stable keys, pass the last `revision.token` as `previous` and supply all options.
- **Table or dashboard** → same tool, `present` with a `Table` block (`columns`, `rows` with `id` and `cells`), or `compose` for linked filters, charts and choices. Omit `root` for automatic layout. Use `—` for missing measurements. Check custom JSON with `dovspace_ui_validate` before fencing as `dovspace-ui`.
- **Orca** → for interactive plots and diagrams on web/desktop, search `visual_list`, then give `visual_render` its example as a JSON string in `source`, or restricted JSX rooted at `<UI>`. Return the `orca-ui` fence. No scripts or external assets.

Keep secrets, private links and project IDs out. Label estimates and gaps. Chat reports are not verified PM facts; selections are not approval. Offer a user-initiated check via `inspect` (e.g. `focus: "tests"`). A card can hand off a draft, never publish, sign off or change PM records. When a tool isn't available, use a supported inline format or plain text; don't ask for extra permissions to present an answer.

## GenUI

For native what-if controls use one `ui` fence with inline data, one statement per line:

```ui
$seats = 2
Card("Estimate", [Slider($seats, 1, 10, label: "Seats"), Metric("Total", $seats * 12)])
```

Default chats use fences only, without file or network access. If `render_ui` is available, it displays the checked card directly; don't repeat it. Never infer permission from tool availability.
