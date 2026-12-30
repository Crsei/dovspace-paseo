export const states = ["Work in progress", "Shared", "Published", "Archived"];
export const disciplines: Record<string, string> = {
  ARC: "Architecture",
  STR: "Structures",
  MEP: "Building services",
  GEN: "General",
};
export const projects: Record<string, string> = {
  HBR: "Harborside Exchange",
  WLK: "Willow Creek Bridge",
  MRC: "Meridian Research Campus",
};
export const folders = [
  "01 · Project information",
  "02 · Design development",
  "03 · Shared coordination",
  "04 · Published deliverables",
  "05 · Federated coordination",
];
const examples: [string, string, string, number, number, number][] = [
  ["ARC-1001", "Arrival-hall.svg", "Arrival hall · General arrangement", 2, 1, 10],
  ["ARC-1002", "Platform-access.svg", "Platform access · General arrangement", 2, 1, 10],
  ["ARC-1003", "Canopy-plan.svg", "Canopy roof · Plan and elevations", 2, 1, 5],
  ["ARC-1004", "Access-strategy.md", "Step-free access strategy", 2, 0, 6],
  ["ARC-1005", "Exchange-massing.obj", "Exchange massing · Coordination model", 5, 0, 7],
  ["GEN-0001", "Project-brief.md", "Project delivery brief", 1, 2, 8],
  ["GEN-0002", "Delivery-plan.csv", "Master information delivery plan", 1, 0, 9],
  ["MEP-3001", "Services-zones.svg", "Building services · Coordination", 3, 1, 10],
  ["MEP-3002", "Equipment-register.csv", "Building systems equipment register", 3, 0, 11],
  ["MEP-3003", "Coordination-notes.txt", "Services coordination notes", 3, 0, 12],
  ["MEP-4002", "Services.mesh.json", "Mechanical services · Federated source", 5, 0, 6],
  ["STR-2001", "Foundation-plan.svg", "Foundation layout · Sector A", 2, 1, 3],
  ["STR-2002", "Column-schedule.csv", "Column schedule · Preliminary", 2, 0, 4],
  ["STR-4001", "Frame.mesh.json", "Structural frame · Federated source", 5, 0, 5],
  ["STR-4003", "Coordination-plan.dxf", "Structural coordination · Native DXF", 4, 0, 7],
];
export interface Doc {
  watching?: boolean;
  number?: string;
  revisionLabel?: string;
  zone?: string;
  originator?: string;
  suitability?: string;
  due?: string;
  user?: string;
  id: string;
  file: string;
  title: string;
  folder: string;
  discipline: string;
  status: string;
  date: string;
  content: string;
  rev: number;
  prior: string[];
  audit: string[];
  comments: string[];
  tags: string;
  checked: boolean;
  ready: boolean;
  bin?: boolean;
  hold?: boolean;
  favorite?: boolean;
  data?: string;
}
export const revision = (doc: Doc) => doc.revisionLabel || "P" + String(doc.rev).padStart(2, "0");
export function makeDoc(
  id: string,
  file: string,
  title: string,
  folder: string,
  discipline: string,
  status = states[0],
  date = "Today",
): Doc {
  return {
    id,
    file,
    title,
    folder,
    discipline,
    status,
    date,
    content: title,
    rev: 1,
    prior: [],
    comments: [],
    tags: "",
    checked: false,
    ready: false,
    audit: [date + " · Document created"],
  };
}
const documents = Object.keys(projects).flatMap((project) => {
  const sample = project === "HBR" ? examples : examples.slice(0, 3);
  return sample.map(([number, name, title, folder, status, day]) => {
    const id = project + "-" + number;
    const doc = makeDoc(
      id,
      id + "_" + name,
      title,
      folders[folder - 1],
      disciplines[number.split("-")[0]],
      states[status],
      day + " Oct 2026",
    );
    doc.content =
      title +
      "\n\n" +
      projects[project] +
      "\n\nDesign assurance review\n\nCheck the access routes, coordinate adjacent services and confirm the issue date before sharing the package.";
    doc.tags = "Coordination, Sector A";
    doc.checked = number === "MEP-3003" || number === "STR-2002";
    if (day === 10 && number.startsWith("ARC")) {
      doc.rev = 2;
      doc.prior.push(title + " · Draft");
      doc.audit.unshift("10 Oct 2026 · Revision P02 shared");
    }
    return doc;
  });
});
export function snapshot(name: string, docs: Doc[]) {
  return {
    name,
    entries: docs.map(({ file, id, rev, title, status, content }) => ({
      file,
      id,
      rev,
      title,
      status,
      content,
    })),
  };
}
export const columns = [
  "File name",
  "Description",
  "Document number",
  "Workflow state",
  "Version",
  "Modified",
  "Discipline",
  "Folder",
  "Tags",
  "Handover ready",
  "Checked out by",
  "Format",
  "Long description",
  "Modified by",
  "Bytes",
  "Due date",
  "Zone",
  "Originator",
  "Suitability code",
];
export const ext = (d: Doc) => (d.file.split(".").pop() ?? "").toUpperCase();
const encoder = new TextEncoder();
function byteLength({ data, content }: Doc) {
  if (!data) return encoder.encode(content).length;
  const offset = data.indexOf(";base64,");
  if (offset < 0) return encoder.encode(data).length;
  const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  return Math.floor(((data.length - offset - 8) * 3) / 4) - padding;
}
export const values = (d: Doc) => [
  d.file,
  d.title,
  d.number || d.id,
  d.status,
  revision(d),
  d.date,
  d.discipline,
  d.folder,
  d.tags,
  d.ready ? "Yes" : "—",
  d.checked ? "Alex Rivera" : "Available",
  ext(d),
  d.content,
  d.user || "Alex Rivera",
  String(byteLength(d)),
  d.due || "—",
  d.zone || "All sectors",
  d.originator || d.id.split("-")[0],
  d.suitability || "—",
];
export const initial = {
  documents,
  folders,
  projects,
  views: [] as {
    name: string;
    query: string;
    folder: string;
    discipline: string;
    status: string;
    project: string;
    conditions?: import("./control-tools").Criteria;
    allProjects?: boolean;
    filters?: Record<string, string>;
  }[],
  columns: columns.slice(0, 6),
  prefix: "DOC",
  next: 100,
  reviews: [
    {
      name: "Project brief · Client acceptance",
      docs: ["HBR-GEN-0001"],
      status: "Approved",
      note: "Brief ready to issue.",
    },
    {
      name: "Hall & platforms · Design review",
      docs: ["HBR-ARC-1001", "HBR-ARC-1002"],
      status: "In review",
      note: "Check entrances, circulation routes and accessibility.",
    },
    {
      name: "Foundation check · Sector A",
      docs: ["HBR-STR-2001"],
      status: "In review",
      note: "Confirm column grid alignment.",
    },
  ],
  baselines: [
    snapshot("Stage 3 · Delivery register", documents.slice(0, 5)),
    snapshot("Stage 3 · Coordination freeze", documents.slice(2, 7)),
  ],
  issues: ["Coordinate entrance gate clearance"],
  transmittals: [] as string[],
};
