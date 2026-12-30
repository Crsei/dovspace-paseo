import {
  Link2,
  Underline,
  Strikethrough,
  ArrowRight,
  ArrowUpRight,
  AtSign,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CaseUpper,
  CheckSquare,
  Circle,
  Crop,
  EyeOff,
  Hand,
  Hash,
  Highlighter,
  ImagePlus,
  ListFilter,
  MessageSquarePlus,
  MousePointer2,
  PenLine,
  Pencil,
  Ruler,
  Signature,
  Square,
  Stamp,
  TextCursorInput,
  Type,
  UserRound,
} from "lucide-react";

export const tools = {
  Select: MousePointer2,
  Pan: Hand,
  Text: Type,
  Highlight: Highlighter,
  Comment: MessageSquarePlus,
  Draw: Pencil,
  Rectangle: Square,
  Ellipse: Circle,
  Line: PenLine,
  "Text field": TextCursorInput,
  Checkbox: CheckSquare,
  Redact: EyeOff,
  "Crop page": Crop,
  Image: ImagePlus,
  Signature,
  Stamp,
  Measure: Ruler,
  Link: Link2,
  Arrow: ArrowRight,
  Underline,
  Strikethrough,
  Initials: CaseUpper,
  Name: UserRound,
  Email: AtSign,
  Date: CalendarDays,
  Dropdown: ListFilter,
  Number: Hash,
  Company: Building2,
  Title: BriefcaseBusiness,
};
export type ToolName = keyof typeof tools;
export const fields: ToolName[] = [
  "Signature",
  "Initials",
  "Name",
  "Email",
  "Date",
  "Text",
  "Checkbox",
  "Dropdown",
  "Number",
  "Company",
  "Title",
];
export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };
export type Mark = Box & {
  id: string;
  kind: ToolName;
  text: string;
  color: string;
  points?: Point[];
  owner?: number;
  required?: boolean;
  done?: boolean;
  stroke?: number;
  font?: number;
  intent?: "watermark" | "number";
};
export type Paper = {
  id: string;
  title: string;
  summary: string;
  layout: number;
  turn: number;
  marks: Mark[];
  image?: string;
  crop?: Box;
  bookmark?: boolean;
};
export type Person = { name: string; email: string; role: string; color: string };
export type Project = {
  shelf?: import("./legal-library").Shelf;
  title: string;
  author: string;
  subject: string;
  pages: Paper[];
  people: Person[];
  activity: string[];
  sent: boolean;
  notes?: { id: string; text: string; author: string }[];
  documentId?: string;
  message?: string;
  expires?: string;
  status?: string;
};
const recipients: Person[] = [
  { name: "Alex Morgan", email: "alex@studio.example", role: "Signer", color: "#7051e7" },
  { name: "Sam Rivera", email: "sam@studio.example", role: "Approver", color: "#1764aa" },
  { name: "Jordan Lee", email: "jordan@cedar.example", role: "Signer", color: "#ae6710" },
  { name: "Taylor Brooks", email: "taylor@cedar.example", role: "Gets a copy", color: "#62626b" },
];
export const size = (book: boolean) => (book ? { w: 596, h: 842 } : { w: 612, h: 792 });
export function blank(): Paper {
  return {
    id: crypto.randomUUID(),
    title: "Blank page",
    summary: "",
    layout: -1,
    turn: 0,
    marks: [],
  };
}
export function defaults(agreement: boolean, book: boolean): Project {
  const entries = agreement
    ? [
        [
          "Master services agreement",
          "Design and engineering for Cedar Bridge’s new customer experience",
        ],
        ["Fees and payment", "The figures below apply to the current statement of work."],
        [
          "Confidentiality",
          "Both teams will handle customer data with the same care as their own.",
        ],
        ["Signature page", "Please sign this page after reviewing all exhibits."],
      ]
    : book
      ? [
          [
            "Good blocks.\nBetter products.",
            "How the Shadcnblocks team goes from an idea to a reusable interface.",
          ],
          [
            "Start with a screen.\nMake it your own.",
            "Most products share familiar patterns. Each block puts the essentials in place so teams can focus on their users.",
          ],
          ["From an idea\nto a release.", "Our four steps from research to release."],
          [
            "Design with real content.",
            "Use believable numbers and long names to expose problems early.",
          ],
          ["Build for everyone.", "Check interaction across screen sizes and input methods."],
          [
            "A final walkthrough.",
            "Confirm that each flow works before sharing it with customers.",
          ],
        ]
      : [
          ["Release plan 2026.", "Fewer steps to a finished admin."],
          ["Where we are.", "Our first look at usage and the most requested additions."],
          ["What ships next.", "Three priorities guide the next iteration of the product."],
          ["Timeline and sign-off.", "Release checkpoints and owners for the year ahead."],
        ];
  const pages: Paper[] = entries.map(([title, summary], layout) => ({
    turn: 0,
    marks: [],
    title,
    summary,
    layout,
    id: String(layout),
  }));
  if (agreement) {
    function add(
      n: number,
      owner: number,
      kind: ToolName,
      text: string,
      x: number,
      y: number,
      w = 216,
      h = 20,
    ) {
      pages[n].marks.push({
        id: n + "-" + pages[n].marks.length,
        kind,
        text,
        x,
        y,
        w,
        h,
        owner,
        required: true,
        color: recipients[owner].color,
      });
    }
    add(0, 0, "Date", "Effective date", 64, 300);
    add(0, 0, "Dropdown", "Governing law", 320, 300, 228);
    for (let n = 0; n < 4; n++) {
      add(n, 0, "Initials", "AM", 104, 728, 40);
      add(n, 2, "Initials", "JL", 150, 728, 40);
    }
    for (const [x, owner] of [
      [64, 0],
      [328, 2],
    ]) {
      add(3, owner, "Signature", "Signature", x, 216, 216, 36);
      add(3, owner, "Name", "Full name", x, 274);
      add(3, owner, "Title", "Title", x, 318);
      add(3, owner, "Date", "Date signed", x, 362, 125);
    }
    add(3, 1, "Name", "Approved by", 64, 506);
    add(3, 1, "Date", "Date approved", 328, 506, 135);
  } else if (!book) {
    for (const n of [0, 1])
      pages[n].marks.push({
        id: "note-" + n,
        x: n ? 534 : 532,
        y: n ? 352 : 262,
        w: 24,
        h: 24,
        kind: "Comment",
        color: "#f59e0b",
        text: n ? "Check the final quarterly totals." : "Confirm owners before publishing.",
      });
  }
  return {
    pages,
    people: recipients,
    title: agreement
      ? pages[0].title
      : book
        ? "Block design handbook"
        : "Shadcnblocks Admin - Release plan 2026",
    author: "Shadcnblocks",
    subject: agreement
      ? "Cedar Bridge Studio LLC"
      : book
        ? "Design principles"
        : "Release plan for Shadcnblocks Admin",
    sent: false,
    activity: ["Draft created"],
  };
}
const terms = [
  [
    [
      "Services",
      "The Provider will design and build features described in the joint statement of work. Each signed statement becomes an exhibit to this agreement.",
      "The Provider will assign qualified people to the work and take reasonable care in delivering the services.",
      "Either team may ask for a change in writing. The parties will review its effect on the delivery date, costs and scope before proceeding.",
    ],
    [
      "Term",
      "The initial term is 24 months from the date above. The parties can end it sooner under section 9.",
      "At the end of the term the agreement renews annually unless a party gives 60 days’ written notice.",
    ],
    [
      "Customer responsibilities",
      "The Customer will provide timely access to accounts, materials and people needed to complete the services.",
      "A single product lead will review milestones and speak for the Customer when providing feedback.",
      "The parties will adjust dates together when access or approvals take longer than planned.",
    ],
  ],
  [
    [
      "Fees and payment",
      "The Provider will invoice the Customer monthly for time and materials. Invoices are payable within 30 days.",
      "The Provider will submit receipts with any travel expense that the Customer approved in advance.",
    ],
    [
      "Intellectual property",
      "The Customer owns the project deliverables after final payment. The Provider retains ownership of its pre-existing development tools.",
      "The Provider will identify third party libraries and include licence information with the handover package.",
    ],
    [
      "Confidentiality",
      "Each party will restrict access to non-public information to the people working on this project.",
      "The parties will agree on a deletion schedule for materials that they no longer need.",
    ],
    [
      "Data protection",
      "The teams will only collect personal data needed for the product and follow the data processing schedule.",
      "The Provider will report any loss of data promptly to the project lead.",
    ],
  ],
  [
    [
      "Liability",
      "Neither party will be liable for costs outside this engagement. The limits apply equally to both parties.",
    ],
    [
      "Termination",
      "The parties will receive 30 days to resolve a material breach after written notice.",
      "When services end, the parties will arrange a final handover and settle fees for completed work.",
    ],
    [
      "General",
      "Any change to this document must be approved in writing by both parties.",
      "The contacts listed on the signature page will receive notices connected with this agreement.",
    ],
  ],
];
function AgreementPage({ p }: { p: Paper }) {
  return (
    <div className="lg-msa">
      <div className="lg-doc-top">
        <b>SHADCNBLOCKS</b>
        <span>Master services agreement&nbsp; · &nbsp;MSA-2026-0418</span>
      </div>
      <h1>{p.title}</h1>
      <p>{p.summary}</p>
      {p.layout === 0 && (
        <>
          <div className="lg-facts">
            {[
              [
                "Provider",
                "Shadcnblocks Pty Ltd",
                "Level 4, 80 Collins Street, Melbourne VIC 3000",
              ],
              ["Customer", "Cedar Bridge Studio LLC", "218 Harbour Road, Portland OR 97209"],
              ["Agreement no.", "MSA-2026-0418", "Governed by the jurisdiction agreed below"],
            ].map(([field, value, info]) => (
              <div key={field}>
                <span>{field}</span>
                <span>
                  <b>{value}</b>
                  <br />
                  {info}
                </span>
              </div>
            ))}
          </div>
          <div className="lg-dateheads">
            <span>Effective date</span>
            <span>Governing law</span>
          </div>
        </>
      )}
      {terms[p.layout]?.map(([label, ...lines], i) => {
        const n = [1, 4, 8][p.layout] + i;
        return (
          <section key={label}>
            <b>
              <span>{n}</span>
              {label}
            </b>
            {lines.map((line, j) => (
              <div key={line}>
                <span>
                  {n}.{j + 1}
                </span>
                {line}
              </div>
            ))}
            {n === 4 && (
              <table>
                <tbody>
                  {[
                    ["Work", "Rate", "Hours", "Total"],
                    ["Concept & design", "$150", "40", "$6,000"],
                    ["Engineering", "$180", "96", "$17,280"],
                    ["Quality review", "$115", "24", "$2,760"],
                    ["Total", "", "160", "$26,040"],
                  ].map((row) => (
                    <tr key={row[0]}>
                      {row.map((v) => (
                        <td key={v}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
      {p.layout === 3 && (
        <>
          <div className="lg-signers">
            {["Shadcnblocks Pty Ltd", "Cedar Bridge Studio LLC"].map((name) => (
              <div key={name}>
                <h3>{name}</h3>
                <p>Authorized representative</p>
                {["Signature", "Full name", "Title", "Date signed"].map((v) => (
                  <div key={v}>{v}</div>
                ))}
              </div>
            ))}
          </div>
          <h3>Internal approval</h3>
          <p>Complete after review of the agreement and fee schedule.</p>
        </>
      )}
      <div className="lg-doc-foot">
        <span>Initials</span>
        <span>Page {p.layout + 1} of 4</span>
      </div>
    </div>
  );
}
const features = [
  [
    "Complete workflows",
    "Connect the pages that people use together.",
    "Start with onboarding, reporting and the settings that support them.",
  ],
  [
    "One design language",
    "Give every page the same rhythm.",
    "Align typography, motion and keyboard interactions across the kit.",
  ],
  [
    "Easy to adapt",
    "Keep data separate from the layout.",
    "Examples use local data that developers can replace with their own services.",
  ],
];
function Bars({ values }: { values: number[] }) {
  return (
    <div className="lg-chart">
      {values.map((v) => (
        <span key={v} style={{ height: v + "%" }} />
      ))}
    </div>
  );
}
function ReleasePage({ p }: { p: Paper }) {
  return (
    <div className="lg-release">
      <div className="lg-doc-top">
        <b>SHADCNBLOCKS</b>
        <span>RELEASE PLAN</span>
      </div>
      {!p.layout && <div className="lg-badge">ADMIN &nbsp;/&nbsp; 2026</div>}
      <h1>{p.title}</h1>
      <p>{p.summary}</p>
      {!p.layout ? (
        <>
          <p className="lg-intro">
            Our roadmap for the year, the teams behind each launch
            <br />
            and the checks we’ll run before release.
          </p>
          <div className="lg-black">
            <b>
              Every screen,
              <br />
              one system.
            </b>
            <p>
              Built on shadcn/ui.
              <br />
              Typed components and themes.
            </p>
            <small>Q1 - Q4</small>
            <Bars values={[34, 47, 59, 74, 87, 100]} />
          </div>
          <div className="lg-year">
            <b>2026</b>
            <div>
              <small>PREPARED FOR</small>
              <br />
              The Shadcnblocks product team
            </div>
          </div>
        </>
      ) : p.layout === 1 ? (
        <>
          <div className="lg-figures">
            {[
              ["1,200+", "Components"],
              ["34", "Dashboards"],
              ["12", "Themes"],
            ].map(([n, k]) => (
              <span key={n}>
                <b>{n}</b>
                {k}
              </span>
            ))}
          </div>
          <h2>Blocks shipped per quarter</h2>
          <Bars values={[48, 61, 80, 100]} />
        </>
      ) : p.layout === 2 ? (
        <div className="lg-features">
          {features.map(([key, a, b], i) => (
            <section key={key}>
              <span>0{i + 1}</span>
              <div>
                <h2>{key}</h2>
                <em>{a}</em>
                <p>{b}</p>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <>
          <table>
            <tbody>
              {[
                ["Checkpoint", "Owner", "Due", "Status"],
                ["Foundations", "Alex", "March 15", "Complete"],
                ["Publishing tools", "Jordan", "June 4", "In review"],
                ["Team workspace", "Sam", "September 1", "Scheduled"],
                ["Handbook", "Taylor", "December 8", "Planned"],
              ].map((row) => (
                <tr key={row[0]}>
                  {row.map((cell) => (
                    <td key={cell}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <h2>Review and sign-off</h2>
          <p>Confirm each release owner has reviewed the scope and target date.</p>
          <div className="lg-signature-line">
            Product lead<span>Engineering lead</span>
          </div>
        </>
      )}
      <div className="lg-doc-foot">
        <span>Shadcnblocks Admin &nbsp;/&nbsp; Internal</span>
        <b>0{p.layout + 1}</b>
      </div>
    </div>
  );
}
function Handbook({ p }: { p: Paper }) {
  const list = [
    ["Use shared parts", "Work with real content", "Think across screen sizes"],
    ["Research", "Design", "Build", "Publish"],
    ["Plan for empty states", "Try long names", "Compare data ranges"],
    ["Keyboard access", "Contrast and focus", "Touch targets"],
    ["Review all screens", "Write usage notes", "Share the release"],
  ];
  return (
    <div className="lg-handbook">
      <div className="lg-doc-top">
        <span>SHADCNBLOCKS</span>
        <small>DESIGN HANDBOOK / 2026</small>
      </div>
      <div className="lg-kicker">
        {
          [
            "THE BLOCK DESIGN HANDBOOK",
            "01 / PRINCIPLES",
            "02 / PROCESS",
            "03 / CONTENT",
            "04 / ACCESSIBILITY",
            "05 / RELEASE",
          ][p.layout]
        }
      </div>
      <h1>{p.title}</h1>
      <p>{p.summary}</p>
      {p.layout === 0 ? (
        <>
          <div className="lg-photo">
            <div className="lg-laptop">
              <div>
                <b>Welcome back, John!</b>
                <div className="lg-row">
                  {["$45,259.75", "180,457", "$4,975"].map((value) => (
                    <span key={value}>
                      {value} <ArrowUpRight size={7} />
                    </span>
                  ))}
                </div>
                <div className="lg-monitor">
                  <svg viewBox="0 0 200 80">
                    <defs>
                      <linearGradient id="lg-gradient" x1="0%" x2="0%" y1="0%" y2="100%">
                        <stop offset="0%" stopColor="#aaa" />
                        <stop offset="100%" stopColor="#fdfdfd" />
                      </linearGradient>
                    </defs>
                    <path
                      fill="url(#lg-gradient)"
                      stroke="#444"
                      d="M0 45Q12 44 27 39T62 33T90 22T125 25T159 14T200 18V80H0Z"
                    />
                  </svg>
                  <i />
                </div>
              </div>
            </div>
          </div>
          <div className="lg-caption">01 — ONE KIT FOR EVERY SCREEN</div>
          <div>
            Patterns for building useful, responsive products
            <br />
            with a shared set of shadcn/ui components.
          </div>
        </>
      ) : (
        <div className="lg-features">
          {list[p.layout - 1].map((label, i) => (
            <section key={label}>
              <span>0{i + 1}</span>
              <div>
                <h2>{label}</h2>
                <p>{features[i % 3][2]}</p>
              </div>
            </section>
          ))}
        </div>
      )}
      <div className="lg-doc-foot">
        <small>BLOCK DESIGN HANDBOOK / SHADCNBLOCKS</small>
        <span>0{p.layout + 1}</span>
      </div>
    </div>
  );
}
export function PrintedPage({
  p,
  book,
  agreement,
}: {
  p: Paper;
  book: boolean;
  agreement: boolean;
}) {
  if (p.image) return <img className="lg-scan" alt={p.title} src={p.image} />;
  if (p.layout < 0) return null;
  return agreement ? <AgreementPage p={p} /> : book ? <Handbook p={p} /> : <ReleasePage p={p} />;
}
