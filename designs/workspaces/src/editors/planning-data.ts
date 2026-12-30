export const groups = [
  "Sheets & Datatables",
  "Documents & Notes",
  "Media & Motion",
  "2.5 launch",
  "Issues without an epic",
];
export const status = ["To do", "In progress", "In review", "Done"];
export const owners = ["Jonas", "Maya", "Sam", "Priya", "You"];
export const types = ["Story", "Bug", "Task"];
const seeds = [
  [
    "Grid row windowing",
    "Frozen column shadow in dark mode",
    "Sheet canvas sample data",
    "Named lines in the forecast model",
    "Scenario compare view",
    "Retain formula bar focus on Enter",
    "Chart inspector for Sheet canvas",
    "CSV import for Roadmap base",
    "Restore card covers on undo",
    "Keyboard navigation pass",
    "Move board cards with the keyboard",
    "Sticky headers in Safari",
  ],
  ["Shared editor page links", "Review reminders", "Backlink search", "Second wiki layout"],
  ["Preserve transcript selection", "Audio mastering screen", "Podcast multitrack view"],
  [
    "Replace default avatars",
    "Capture the release screens",
    "Freeze checklist",
    "Upgrade guide",
    "Team plan pricing",
    "Starter kit for agencies",
    "Support launch notes",
  ],
  ["Measure chart bundle size", "Compact date picker", "Rebuild search on deploy"],
];
const ids = [
  [212, 213, 214, 215, 216, 217, 218, 220, 221, 222, 230, 231],
  [223, 224, 229, 232],
  [226, 234, 235],
  [219, 225, 227, 228, 236, 239, 240],
  [233, 237, 238],
];
export function task(id: number, name: string, group = 0, start = 46) {
  return {
    id,
    name,
    group,
    start,
    length: 4,
    owner: owners[0],
    kind: types[0],
    state: status[0],
    points: 5,
    priority: "High",
    sprint: "Sprint 41",
    tags: [] as string[],
    detail: "",
    checks: [] as { label: string; done: boolean }[],
    questions: [false, true],
    comments: [] as string[],
    audit: ["Issue created"],
    links: [] as number[],
  };
}
export type Issue = ReturnType<typeof task>;
const issues = seeds.flatMap((set, group) =>
  set.map((name, i) => {
    const item = task(
      ids[group][i],
      name,
      group,
      [40, 39, 43, 43, 46, 49, 44, 40, 45, 48][i] || 53 + (i % 9) * 3 + group,
    );
    item.owner = owners[(i + group) % 4];
    item.kind = types[(i + 1) % 3];
    item.length = [5, 5, 3, 4, 4, 2, 4, 5, 2, 3][i] || 5;
    if (!group) item.state = i < 4 ? "Done" : i < 8 ? "In progress" : "To do";
    return item;
  }),
);
Object.assign(issues[4], {
  state: "In review",
  owner: "Jonas",
  kind: "Story",
  tags: ["model"],
  detail: "Finance reviewers need two scenarios side by side without switching between sheets.",
  checks: [
    "Compare picker in the header",
    "Delta column",
    "Pinned totals",
    "Export both scenarios",
  ].map((label, i) => ({ label, done: i < 2 })),
  comments: [
    "Jonas · Keep both totals visible when scrolling.",
    "Maya · Let’s check the figures in the sample workbook.",
  ],
  links: [217, 218],
});
export const goals = [
  "Ship Admin Kit 2.5 to every customer",
  "Every Sheets & Datatables screen passes review",
  "Media screens open in under two seconds",
];
export const targetStates = [
  "On track · 0.7",
  "On track · 0.8",
  "At risk · 0.4",
  "Off track · 0.2",
  "Complete · 1.0",
];
export const plan = {
  sprintNames: ["Sprint 41", "Sprint 42", "Backlog"],
  sprintGoal: "Complete the launch review",
  boardColumns: status,
  issues,
  goals: goals.map((title, i) => ({
    title,
    following: true,
    month: "Dec 2026",
    status: targetStates[i],
    owner: owners[[1, 0, 2][i]],
    about: "Release the workspace collection with complete keyboard and small screen coverage.",
    entries: {
      Updates: [
        "The first review pass is complete.",
        "Six data views are ready.",
        "Scope agreed for the release.",
      ],
      Learnings: ["Review the empty states early."],
      Risks: ["Check video load times on slower connections."],
      Decisions: ["Ship all editors together."],
    } as Record<string, string[]>,
  })),
};
export const calendar = (n: number) =>
  new Date(Date.UTC(2026, 8, 14 + n)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
