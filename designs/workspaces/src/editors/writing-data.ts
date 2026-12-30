import type { Ink } from "./writing-model";
export function table(rows: string[][]) {
  return (
    "<table><tbody>" +
    rows
      .map((row, i) => {
        const td = i ? "td" : "th";
        return "<tr>" + row.map((c) => "<" + td + ">" + c + "</" + td + ">").join("") + "</tr>";
      })
      .join("") +
    "</tbody></table>"
  );
}
export function tasks(items: string[], done = 0) {
  return items
    .map(
      (t, i) =>
        '<div class="wr-task"><input type="checkbox" aria-label="Task ' +
        (i + 1) +
        '" ' +
        (i < done ? "checked" : "") +
        "><span>" +
        t +
        "</span></div>",
    )
    .join("");
}
const launch = `<h1>Admin Kit 2.5 launch brief</h1><p>Admin Kit 2.5 introduces a new family of full-screen applications alongside updates to navigation and data tables. This brief sets out the changes, the audience and the announcement schedule for <u>shadcnblocks.com</u>.</p>
<h2>What we are shipping</h2><p>Three updates will go live together, with room to move individual dates if needed.</p>
<ul><li><b>Application workspaces.</b> Our document, spreadsheet, illustration and media editors share typography, shortcuts and controls.</li><li><b>Sidebar groups.</b> The menu organizes the editors by discipline, so there is less scrolling between related tools.</li><li><b>Data table blocks.</b> We added a dozen layouts with sort controls, fixed columns and <mark>server pagination</mark>.</li></ul>
<h2>Who it is for</h2><p>Small teams use the kit to get their first admin screens in front of customers while they work on their own business logic. For agencies, these editors offer a starting point for building tools that meet a client’s needs.</p><blockquote>A useful starting point should give a team enough time to try the product with their customers before they commit to the design.</blockquote>
<h2>Launch plan</h2>${table([
  ["Date", "Channel", "Owner"],
  ["Nov 10", "Changelog and documentation", "Lena Fischer"],
  ["Nov 12", "Customer newsletter", "Marcus Bell"],
  ["Nov 13", "Launch article", "Aiko Tanaka"],
])}
<h2>Upgrade path</h2><p>Use the CLI to update an existing installation, then check the imports for local overrides.</p><pre>npx shadcn add @shadcnblocks/admin-kit-2-5</pre>
<h2>Before we announce</h2>${tasks(["Approve editor previews", "Compare plans and pricing", "Record the launch video", "Publish upgrade instructions"], 2)}`;
const team = `<h1>Admin Kit 2.5 launch plan</h1><p>Our new workspaces take the Admin Kit beyond dashboards. This plan assigns ownership and tracks the decisions we need to make before launch.</p><h2>What ships</h2><p>There are 47 screens across five categories. Each owner reviews their screens and prepares the release announcement.</p>${table(
  [
    ["Group", "Screens", "Owner", "Status"],
    ["Documents & Notes", "16", "Maya Chen", "Ready"],
    ["Sheets & Datatables", "3", "Jonas Berg", "Ready"],
    ["Design & Illustration", "15", "TBC", "In review"],
    ["Media & Motion", "6", "Maya Chen", "Ready"],
    ["3D & Materials", "7", "Jonas Berg", "Ready"],
  ],
)}
<h2>Launch checklist</h2>${tasks(["Freeze features on 3 November", "Complete screen reviews", "Prepare changelog", "Approve preview build", "Schedule announcement"], 2)}
<h2>Open questions</h2><ul><li>Which drawing tools can wait until 2.6?</li><li>Who will explain the upgrade steps?</li></ul>`;
const wiki = `<h1>Release process</h1><p>Every other Tuesday we publish a new version of the kit. Follow this checklist to get your work reviewed, tagged and delivered to customers. <b class="wr-tag">@Lena Fischer</b> manages releases and <b class="wr-tag">@Owen Clarke</b> updates this guide.</p>
<h2>Release calendar</h2><p>Code freezes on Thursday afternoon. Late submissions move to the next release, except for urgent customer fixes.</p>
${table([
  ["Step", "When", "Owner", "Sign off"],
  ["Code freeze", "Thursday, 17:00 UTC", "Lena Fischer", "Engineering"],
  ["Visual review", "Friday", "Aiko Tanaka", "Design"],
  ["Registry publish", "Monday", "Tomás Rivera", "Engineering"],
  ["Changelog and email", "Tuesday, 15:00 UTC", "Marcus Bell", "Marketing"],
])}
<h2>Cutting a release</h2><p>After merging the final changes, publish a version tag from main. The registry uses this tag to start the build for each block.</p><pre>pnpm changeset version
git tag v2.5.0 &amp;&amp; git push origin v2.5.0
pnpm registry:publish --tag latest</pre><h3>Before you tag</h3>${tasks(["Check the latest build on main", "Capture light and dark previews", "Publish the upgrade guide", "Brief support on the release"], 2)}
<h2>Rolling back</h2><p>Restore the previous version in the registry and ask <b class="wr-tag">@Nadia Haddad</b> to follow up with affected customers.</p><pre>pnpm registry:promote v2.4.3 --tag latest</pre>
<h2>After the release</h2><p>Monitor issues for two days, then meet on Thursday to review what went well and update the procedure.</p>`;
const word = `<small>Shadcnblocks · Internal</small><h1>Workspaces release plan</h1><p class="wr-deck">Shadcnblocks Admin · Q4 2026 · Draft for review</p>
<p><b>Summary.</b> We plan to release <mark><del>fifty-eight</del><ins>sixty</ins></mark> interactive workspaces as part of the next Admin Kit update. This draft describes the scope of the release, the review calendar and the questions our team needs to answer before the launch.</p>
<h2>1. Goals</h2><ul><li>Help a new team get started with useful layouts for work they already do, from planning a release to editing a video.</li><li>Bring typography, keyboard navigation, <ins>motion</ins> and spacing into line across the whole collection.</li><li>Give each screen a realistic document or project to explore before customers create their own work.</li></ul>
<h2>2. What ships</h2><p>The launch build includes these five groups. Additional <i>variants</i> for popular tools will follow after the team has reviewed feedback on the first release.</p>
${table([
  ["Category", "Workspaces", "Highlights"],
  ["Documents & Notes", "21", "AI document editing, notebook, PDF editor"],
  ["Sheets & Datatables", "9", "Database studio, pipeline, tracker"],
  ["Design & Illustration", "14", "Image editor, whiteboard, vector editor"],
  ["Media & Motion", "11", "Recording, video editor, grading"],
  ["3D & Materials", "5", "Modeling, scenes and terrain"],
])}
<div class="wr-break">Page 1 of 2</div><small>Shadcnblocks · Internal</small><h2>3. Timeline</h2><ol><li>Week 1 — Review design and component choices.</li><li>Week 2 — Finalize example projects.</li><li>Week 3 — Verify accessibility<ins>, screen reader support</ins> and narrow layouts.</li><li>Week 4 — Test the release build and prepare the announcement.</li></ol><h3>3.1 Release criteria</h3><p>Test the primary tools, editing history and error handling in each workspace before approval.</p><h2>4. Risks</h2><ul><li>Review time for new layouts<del>, especially 3D</del>.</li><li>Rendering performance on older computers.</li><li>Missing installation instructions.</li></ul><h2>5. Open questions</h2><p>Should each variant get a separate menu item? Ask Maya and Jonas to review this with the team.</p><h2>Appendix: naming</h2><p>Each label should help readers choose the right screen for their task.</p><p>Sign-off: Maya Chen and Jonas Berg.</p>`;
const mast = (name: string) =>
  `<div class="wr-mast">⬡　 SHADCNBLOCKS / ADMIN KIT<span>${name}</span></div>`;
const ai = `${mast("LAUNCH BRIEF · NOVEMBER 2026")}<b class="wr-kicker">ADMIN KIT 2.6 · SHIPS JANUARY 12, 2027</b><h1>Admin Kit 2.6.<br>Made for whole teams.</h1><p class="wr-deck">The January launch plan brings together release scope, customer goals and the checks we need to finish before the announcement.</p><div class="wr-meta"><div><b>Launch owner</b>Lena Fischer</div><div><b>Release</b>January 12, 2027</div><div><b>Status</b>Draft for review</div></div>
<div class="wr-metrics"><div>Jan 12<b>Release date</b><small>Beta opens December 15</small></div><div>4,500<b>Licence target</b><small>First 30 days. 2.5 sold 3,899</small></div><div>$820K<b>Revenue target</b><small>First 30 days. 2.5 made $710K</small></div></div>
<h2>Executive summary</h2><p>With version 2.6, <mark>data tables, Figma files and new MCP guides</mark> arrive together for teams using the kit. In its first month, 2.5 sold 3,899 licences, ahead of our forecast by 22%. Upgrades represented 41% of revenue.</p><p>Developers told us the ability to start with a working admin interface helped them get a prototype into review quickly. The first screen we show in January should be a familiar task from the daily routine of a customer.</p><blockquote>Start with the work a team does every day.</blockquote>
<div class="wr-break">Admin Kit 2.6 launch brief　/　2026　　 01</div>${mast("LAUNCH SCOPE · 02")}<b class="wr-kicker">WHAT SHIPS ON JANUARY 12</b><h1>Four updates.<br>Scope closes November 13.</h1><h2>01　What ships</h2><p>Publish the updated blocks to the registry and provide design files to teams on eligible plans.</p>${table(
  [
    ["Item", "Deliverable", "Owner"],
    ["Data tables", "Tables and sidebars", "Tomás Rivera"],
    ["Figma kit", "Workspace components", "Aiko Tanaka"],
    ["MCP docs", "Install instructions", "Marcus Bell"],
    ["Upgrade guide", "2.5 to 2.6 changes", "Owen Clarke"],
  ],
)}<h2>02　Launch channels</h2><p>Start with the changelog after checking the registry. Send the customer newsletter and update the website on Tuesday afternoon.</p>
<div class="wr-break">Admin Kit 2.6 launch brief　/　2026　　 02</div>${mast("REVIEW & HANDOFF · 03")}<b class="wr-kicker">BEFORE WE ANNOUNCE</b><h1>Getting ready<br>for launch day.</h1><h2>03　Release checks</h2>${tasks(["Run the upgrade", "Verify registry installs", "Check the themes", "Review accessibility", "Compare Figma layouts"])}<h2>04　Handoff notes</h2><p>Send the guide and the list of known issues to support on January 8. Review sales figures after one week and again after a month.</p><h2>Release decision</h2><p>Meet at 10:00 UTC on January 11 to confirm the launch date.</p>`;
export const newArticle = (
  title: string,
  html: string,
  folder = "",
  status = "Draft",
  time = "just now",
) => ({
  id: crypto.getRandomValues(new Uint32Array(2)).join("-"),
  title,
  html,
  folder,
  status,
  time,
});
function articles(slug: string) {
  switch (slug) {
    case "word-processor":
      return [newArticle("Workspaces release plan", word)];
    case "document-editing":
      return [newArticle("Admin Kit 2.6 launch brief", ai)];
    case "collaborative-document":
      return [newArticle("Admin Kit 2.5 launch plan", team)];
    case "wiki-editor":
      return [
        newArticle("Release process", wiki, "Engineering", "Verified", "Oct 28"),
        newArticle(
          "Theming tokens",
          "<h1>Theming tokens</h1><p>Use semantic names for colors throughout a component.</p><h2>Surfaces</h2><p>Pair each background with an appropriate foreground.</p><h2>Contrast</h2><p>Test all interactive states in both themes.</p>",
          "Engineering",
          "Verified",
          "Oct 27",
        ),
        newArticle(
          "Block design review",
          "<h1>Block design review</h1><h2>First pass</h2>" +
            tasks(["Check typography", "Test keyboard controls", "Compare themes"]) +
            "<h2>Signoff</h2><p>Attach preview images for the reviewer.</p>",
          "Design",
          "Verified",
          "Oct 19",
        ),
        newArticle(
          "Support playbook",
          "<h1>Support playbook</h1><h2>Intake</h2><p>Collect the version, platform and steps to reproduce.</p><h2>Follow-up</h2><p>Recheck the fix with the customer.</p>",
          "Support",
          "Verified",
          "Oct 22",
        ),
      ];
    default:
      return [
        newArticle("Admin Kit 2.5 launch brief", launch, "", "In review", "2 hours ago"),
        newArticle(
          "Block authoring guidelines",
          "<h1>Block authoring guidelines</h1><p>Build each example around a common job and use realistic data.</p><h2>Before review</h2>" +
            tasks(["Review responsive layout", "Check keyboard access", "Add sample data"], 2),
          "",
          "Published",
          "Oct 24",
        ),
        newArticle(
          "October changelog",
          "<h1>October changelog</h1><h2>New this month</h2><ul><li>Improved sidebar navigation</li><li>New data table layouts</li><li>Updated installation guide</li></ul>",
          "",
          "Draft",
          "yesterday",
        ),
        newArticle(
          "Customer story: Northwind Labs",
          "<h1>Customer story: Northwind Labs</h1><p>The Northwind team launched their operations portal this spring.</p><h2>The first month</h2><p>With one shared dashboard, the team cut their weekly reporting time in half.</p>",
          "",
          "Draft",
          "Oct 21",
        ),
      ];
  }
}
export function initial(slug: string) {
  const docs = articles(slug);
  return {
    docs,
    ink: [] as Ink[],
    index: 0,
    versions: [
      {
        id: "initial",
        name: "Review draft",
        html: team.replace(/<h2>Open questions[\s\S]*/, ""),
        time: "30 Oct, 23:20",
      },
      {
        id: "outline",
        name: "First outline",
        time: "27 Oct, 17:45",
        html: team.slice(0, team.indexOf("<table>")),
      },
    ],
    comments:
      slug === "word-processor"
        ? [
            {
              id: crypto.getRandomValues(new Uint32Array(2)).join("-"),
              name: "Jonas Berg",
              text: "The release count is 60 with the extra variants scheduled for later.",
              time: "Oct 21, 6:02 PM",
              resolved: false,
              replies: ["Thanks, I added a note in section 2."],
            },
            {
              id: crypto.getRandomValues(new Uint32Array(2)).join("-"),
              name: "Maya Chen",
              text: "Could we separate the illustration tools?",
              time: "Oct 22, 4:20 PM",
              resolved: false,
              replies: [] as string[],
            },
            {
              id: crypto.getRandomValues(new Uint32Array(2)).join("-"),
              name: "Jonas Berg",
              text: "Can we reuse this in the article?",
              time: "Oct 23, 12:45 AM",
              resolved: false,
              replies: [] as string[],
            },
          ]
        : slug === "document-editing"
          ? [
              {
                id: "c1",
                name: "Maya Chen",
                time: "Oct 30",
                resolved: false,
                replies: [] as string[],
                text: "Can we link the table previews?",
              },
              {
                id: "c2",
                name: "Jonas Berg",
                time: "Oct 31",
                resolved: false,
                replies: [] as string[],
                text: "What if beta feedback arrives after January 8?",
              },
            ]
          : [],
    track: false,
  };
}
