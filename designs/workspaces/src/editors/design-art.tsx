import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { shapePath } from "./design-operations";
import { useId } from "react";
import { download, notify } from "../ui";
import { type Layer, type Board } from "./design-data";

function Facade({ detail }: { detail: boolean }) {
  const id = useId().replaceAll(":", "");
  return (
    <svg
      viewBox={detail ? "0 203 600 154" : "0 0 600 846"}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={id + "sun"} x1="0" y1="0" x2="0.32" y2="1">
          <stop stopColor="#a99f85" />
          <stop offset=".5" stopColor="#d2c7ab" />
          <stop offset="1" stopColor="#79765f" />
        </linearGradient>
        <linearGradient id={id + "shade"} x1=".2" x2="1" y1="1" y2="0">
          <stop stopColor="#3f4439" />
          <stop offset="1" stopColor="#a79c84" />
        </linearGradient>
        <linearGradient id={id + "sky"} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#8c9c94" />
          <stop offset="1" stopColor="#d5cdb4" />
        </linearGradient>
      </defs>
      <rect width="600" height="846" fill={"url(#" + id + "sky)"} />
      <path fill="#bdb398" d="M0 88L438 37 600 97 196 180 0 118Z" />
      <path fill="#636859" d="M540 69L600 97V846H0V681Z" />
      <path fill={"url(#" + id + "shade)"} d="M0 107L179 141V670L0 730Z" />
      <path fill={"url(#" + id + "sun)"} d="M179 141L549 74V615L179 683Z" />
      <path fill="#918a71" d="M178 141L549 74V83L178 149Z" />
      <g stroke="#857a64" strokeWidth="1" opacity=".36">
        {[0, 1, 2, 3, 4].map((n) => (
          <path key={n} d={"M179 " + (243 + 90 * n) + "l370 -66"} />
        ))}
        <path d="M289 123V618M416 100V605" />
      </g>
      {(detail ? [97, 360] : [249]).map((x) => (
        <g transform={"translate(" + x + " 0)"} key={x}>
          <path fill="#818166" d="M0 670V378C0 254 210 215 210 320V638Z" />
          <path fill="#aba485" d="M19 663V385C23 282 198 246 198 334V628Z" />
          <path fill="#525b48" d="M47 661V385C48 300 217 253 217 341V628Z" />
          <path fill="#414c3e" d="M48 661V387C48 322 190 292 190 358V637Z" />
          <path fill="#8b8d70" d="M81 655V450C81 385 158 368 158 432V632Z" />
          <path fill="#b3b398" d="M96 655V465C96 415 148 406 148 443V635Z" />
          <path fill="#68735a" d="M96 613V562L148 532V585Z" />
        </g>
      ))}
      <path d="M0 818L550 622 600 688V846H0Z" fill="#77785f" />
      {[0, 1, 2, 3].map((n) => (
        <g key={n} transform={"translate(" + n * 3 + " " + n * 25 + ")"}>
          <path d="M60 711L551 615 566 630 42 731Z" fill="#98947a" />
          <path d="M42 731L566 630V642L42 743Z" fill="#5e604e" />
        </g>
      ))}
      <path d="M0 846L0 789 308 738 600 806V846Z" fill="#363c31" opacity=".34" />
    </svg>
  );
}
function Promo({ index }: { index: number }) {
  const id = useId().replaceAll(":", "");
  return (
    <svg viewBox="0 0 610 675" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
      <defs>
        <linearGradient id={id + "base"} x2="1" y2="1">
          <stop stopColor="#fffcf0" />
          <stop offset=".45" stopColor="#8e9091" />
          <stop offset="1" stopColor="#edeae6" />
        </linearGradient>
        <linearGradient id={id + "table"} x2=".3" y2="1">
          <stop stopColor="#dbc6a9" />
          <stop offset=".5" stopColor="#f1dfc8" />
          <stop offset="1" stopColor="#bea084" />
        </linearGradient>
        <linearGradient id={id + "wall"} x2="0" y2="1">
          <stop stopColor={index === 5 ? "#252521" : "#e9e9e4"} />
          <stop offset="1" stopColor={index === 5 ? "#101612" : "#d8d6cb"} />
        </linearGradient>
      </defs>
      <rect width="610" height="675" fill={"url(#" + id + "wall)"} />
      <rect y="372" width="610" height="303" fill={"url(#" + id + "table)"} />
      <path
        fill="none"
        d="M0 616L610 612M0 468L610 464M172 618L159 675"
        stroke="#795937"
        strokeWidth="4"
        opacity=".6"
      />
      <ellipse fill="#302211" opacity=".4" cx="305" cy="553" rx="277" ry="17" />
      <rect x="75" y="121" width="460" height="330" rx="16" fill="#262c30" />
      <rect x="88" y="134" width="434" height="304" rx="4" fill="#fafafa" />
      <g fontFamily="Arial" fontSize="7" fill="#161619">
        <text x="103" y="150" fontWeight="bold">
          ◉ Application Dashboard
        </text>
        <text x="102" y="181" fontWeight="bold" fontSize="10">
          Welcome back, Jordan!
        </text>
        {["$189,540.75", "21,847", "4,975", "$8,473.00"].map((s, i) => (
          <g key={s} transform={"translate(" + (101 + i * 104) + " 198)"}>
            <rect width="97" height="53" fill="#ffffff" stroke="#e5e5e5" rx="3" />
            <text x="6" y="12" fill="#777777">
              {["Revenue", "Orders", "Customers", "Refunds"][i]}
            </text>
            <text x="6" y="28" fontSize="11" fontWeight="bold">
              {s}
            </text>
            <text x="6" y="43" fill={i === 3 ? "#cc4040" : "#118e50"}>
              +20.8% this month
            </text>
          </g>
        ))}
        <rect x="102" y="261" width="260" height="165" rx="3" fill="#ffffff" stroke="#e5e5e5" />
        <text x="112" y="278" fontWeight="bold">
          Total revenue
        </text>
        <text x="112" y="301" fontWeight="bold" fontSize="13">
          $633,000.00
        </text>
        <path d="M111 380Q166 339 191 356T267 342 316 339 355 332V412H111Z" fill="#dfdfdf" />
        <path
          d="M111 380Q166 339 191 356T267 342 316 339 355 332"
          fill="none"
          stroke="#151515"
          strokeWidth="2"
        />
        <circle cx="438" cy="335" r="41" strokeWidth="15" stroke="#d2d2d2" fill="none" />
        <circle
          cx="438"
          cy="335"
          r="41"
          strokeWidth="15"
          stroke="#222222"
          strokeDasharray="93 20 54 180"
          fill="none"
        />
      </g>
      <path
        d="M75 451H535L583 535Q582 554 563 554H47Q28 554 27 535Z"
        fill={"url(#" + id + "base)"}
      />
      <path d="M75 451H535L579 537H31Z" fill="#d6d6d8" />
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          {Array.from({ length: 16 }, (_, j) => j).map((j) => (
            <rect
              key={j}
              x={86 - i * 4 + j * (27 + i * 0.52)}
              y={454 + i * 10}
              width={25 + i * 0.52}
              height="8"
              rx="1.8"
              fill="#424449"
            />
          ))}
        </g>
      ))}
      <path d="M221 508H389L394 533H217Z" fill="#c4c6cb" stroke="#b2b2b8" />
      {index > 0 && index < 5 && (
        <g transform={"translate(0 60) rotate(" + (index === 3 ? -12 : 0) + " 300 300)"}>
          <rect
            y="-160"
            x="-100"
            width="820"
            height="880"
            fill={["", "#ffffff", "#3534e8", "#f06448", "#7060ed"][index]}
          />
          {["Free", "Pro", "Team"].map((s, i) => (
            <g
              key={s}
              transform={"translate(" + (12 + i * 198) + " 102)"}
              fill={i === 2 ? "#ffffff" : "#19191b"}
            >
              <rect
                width="187"
                height="367"
                fill={i === 2 ? "#18181b" : "#ffffff"}
                rx="14"
                stroke="#e2e2e2"
              />
              <text x="18" y="35" fontSize="22">
                {s}
              </text>
              <text x="18" y="100" fontWeight="bold" fontSize="43">
                {["$0", "$149", "$399"][i]}
              </text>
              {[0, 1, 2, 3, 4].map((n) => (
                <rect
                  key={n}
                  x="18"
                  y={143 + n * 31}
                  width={85 + (n % 3) * 26}
                  height="6"
                  opacity=".38"
                />
              ))}
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
function Art({ name }: { name: string }) {
  if (name === "Courtyard" || name === "Strip") return <Facade detail={name === "Strip"} />;
  return <Promo index={Number(name.split(" ")[1]) || 0} />;
}
function Content({ l, selected, show }: { l: Layer; selected?: string[]; show: boolean }) {
  const uid = "paint-" + useId().replaceAll(":", "");
  if (l.hidden || ((!show || l.resolved) && l.kind === "Comment")) return null;
  const { w, h, x, y, color, kind, text = "", size = 14 } = l;
  const focused = selected?.includes(l.id);
  return (
    <g
      data-ds={l.id}
      data-kind={l.kind}
      aria-label={
        kind === "Comment"
          ? "Comment by " + (l.name === "AK" ? "Ana Kim" : l.name === "JL" ? "Jordan Lee" : "You")
          : undefined
      }
      role={kind === "Comment" ? "button" : undefined}
      tabIndex={kind === "Comment" ? 0 : undefined}
      style={{
        filter: l.shadow ? "drop-shadow(0px 5px 9px #0003)" : undefined,
        mixBlendMode: l.blend as React.CSSProperties["mixBlendMode"],
      }}
      stroke={l.stroke}
      strokeWidth={l.strokeWidth}
      transform={
        "translate(" +
        x +
        " " +
        y +
        ") rotate(" +
        (l.angle || 0) +
        " " +
        w / 2 +
        " " +
        h / 2 +
        ") translate(" +
        (l.flipX ? w : 0) +
        " " +
        (l.flipY ? h : 0) +
        ") scale(" +
        (l.flipX ? -1 : 1) +
        " " +
        (l.flipY ? -1 : 1) +
        ")"
      }
      opacity={(l.opacity ?? 100) / 100}
      fill={l.gradient && l.gradient !== "Solid" ? "url(#" + uid + ")" : color}
    >
      {l.gradient && l.gradient !== "Solid" && (
        <defs>
          {l.gradient === "Linear" ? (
            <linearGradient id={uid} x2="1" y2="1">
              <stop stopColor={color} />
              <stop offset="1" stopColor={l.secondary || "#ffffff"} />
            </linearGradient>
          ) : (
            <radialGradient id={uid}>
              <stop stopColor={color} />
              <stop offset="1" stopColor={l.secondary || "#ffffff"} />
            </radialGradient>
          )}
        </defs>
      )}
      {kind === "Frame" && (
        <>
          <rect
            width={w}
            height={h}
            rx={l.radius || 0}
            stroke={l.stroke || "#999999"}
            strokeOpacity={l.stroke ? 1 : l.color === "transparent" ? 0 : 0.18}
            strokeWidth={l.strokeWidth ?? Math.min(1.4, w / 178)}
          />
          {l.composite && l.children?.length ? (
            <Composite layer={l} id={uid + "-mask"} />
          ) : (
            l.children?.map((c) => <Content key={c.id} l={c} selected={selected} show={show} />)
          )}
        </>
      )}
      {kind === "Art" && (
        <svg width={w} height={h}>
          <Art name={text} />
        </svg>
      )}
      {kind === "Rectangle" && <rect width={w} height={h} rx={l.radius || 0} />}
      {kind === "Ellipse" && <ellipse rx={w / 2} ry={h / 2} cx={w / 2} cy={h / 2} />}
      {["Polygon", "Arrow", "Star"].includes(kind) && <path d={shapePath(l)} />}
      {kind === "Line" && <line x2={w} y2={h} stroke={color} strokeWidth={size} />}
      {kind === "Image" &&
        (l.url ? (
          <image
            href={l.url}
            width={w}
            height={h}
            preserveAspectRatio={l.fit ? "xMidYMid meet" : "xMidYMid slice"}
          />
        ) : (
          <g stroke="#888">
            <rect width={w} height={h} />
            <path d={"M0 0L" + w + " " + h + "M0 " + h + "L" + w + " 0"} />
          </g>
        ))}
      {kind === "Pen" && (
        <polyline
          fill="none"
          points={l.path?.map(([a, b]) => a + "," + b).join(" ")}
          stroke={color}
          strokeWidth={size}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {kind === "Comment" && (
        <>
          <circle cx={w / 2} cy={h / 2} r={w / 2} stroke="#ffffff" strokeWidth="2" />
          <text fill="#fff" fontSize={w * 0.44} x={w / 2} y={h * 0.65} textAnchor="middle">
            {l.name}
          </text>
        </>
      )}
      {kind === "Text" && (
        <text
          fontFamily={l.font || "Inter, Arial, sans-serif"}
          fontSize={size}
          fontStyle={l.italic ? "italic" : "normal"}
          letterSpacing={l.tracking || 0}
          fontWeight={l.bold ? 700 : 400}
          textAnchor={l.align || "start"}
        >
          {text.split("\n").map((line, i) => (
            <tspan
              key={line + String(size * i)}
              x={l.align === "middle" ? w / 2 : l.align === "end" ? w : 0}
              y={size * (0.82 + i * (l.leading || 1.16))}
            >
              {line}
            </tspan>
          ))}
        </text>
      )}
      {focused && (
        <g data-ds-decoration="">
          <rect
            width={w}
            height={h}
            stroke="currentColor"
            strokeWidth="1"
            fill="transparent"
            vectorEffect="non-scaling-stroke"
          />
          {!l.locked && (
            <g transform={"translate(" + w / 2 + " " + h + ")"}>
              <path d="M0 0v24" stroke="currentColor" vectorEffect="non-scaling-stroke" />
              <circle
                cy="26"
                r="8"
                stroke="currentColor"
                fill="white"
                data-resize="rotate"
                cursor="grab"
              />
            </g>
          )}
          {!l.locked &&
            [
              [0, 0],
              [w / 2, 0],
              [w, 0],
              [w, h / 2],
              [w, h],
              [w / 2, h],
              [0, h],
              [0, h / 2],
            ].map(([a, b]) => (
              <rect
                key={a + "x" + b}
                data-resize={a === w ? "right" : a === 0 ? "left" : "center"}
                data-edge={b === h ? "bottom" : b === 0 ? "top" : "center"}
                x={a - 5}
                y={b - 5}
                width="10"
                height="10"
                stroke="currentColor"
                vectorEffect="non-scaling-stroke"
                fill="#fff"
                cursor="nwse-resize"
              />
            ))}
        </g>
      )}
    </g>
  );
}
export function Artwork({
  page,
  selected,
  show = false,
}: {
  page: Board;
  selected?: string[];
  show?: boolean;
}) {
  return (
    <svg
      className="ds-art"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={page.name}
      viewBox={`0 0 ${page.w} ${page.h}`}
      width="100%"
      height="100%"
    >
      <rect width={page.w} height={page.h} fill={page.fill} />
      {page.layers.map((l) => (
        <Content key={l.id} l={l} selected={selected} show={show} />
      ))}
    </svg>
  );
}
function silhouette(child: Layer, fill: string) {
  return (
    <Content
      key={child.id}
      show={false}
      l={{ ...child, color: fill, opacity: 100, stroke: undefined, gradient: undefined }}
    />
  );
}
function Composite({ layer: l, id }: { layer: Layer; id: string }) {
  const parts = l.children || [];
  const first = parts[0];
  if (!first) return null;
  function maskAt(index: number): React.ReactNode {
    const part = parts[index];
    if (index === 0) return silhouette(part, "white");
    return <g mask={"url(#" + id + "-" + index + ")"}>{maskAt(index - 1)}</g>;
  }
  return (
    <>
      <defs>
        {parts.map((part, i) => (
          <mask key={part.id} id={id + "-" + i}>
            {silhouette(part, "white")}
          </mask>
        ))}
        <mask id={id}>
          {l.composite === "Intersect"
            ? maskAt(parts.length - 1)
            : parts.map((part, i) => (
                <g
                  key={part.id}
                  style={{ mixBlendMode: l.composite === "Exclude" ? "difference" : "normal" }}
                >
                  {silhouette(part, i > 0 && l.composite === "Subtract" ? "black" : "white")}
                </g>
              ))}
        </mask>
      </defs>
      <rect
        width={l.w}
        height={l.h}
        fill={l.color === "transparent" ? first.color : l.color}
        mask={"url(#" + id + ")"}
      />
    </>
  );
}
function markup(page: Board) {
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() => root.render(<Artwork page={page} />));
  const svg = host.querySelector("svg")!;
  svg.setAttribute("width", String(page.w));
  svg.setAttribute("height", String(page.h));
  const raw = new XMLSerializer().serializeToString(svg);
  root.unmount();
  return raw;
}
async function render(page: Board, scale: number) {
  const canvas = document.createElement("canvas");
  const ratio = Math.min(
    scale,
    8192 / Math.max(page.w, page.h),
    Math.sqrt(20000000 / (page.w * page.h)),
  );
  canvas.width = Math.ceil(page.w * ratio);
  canvas.height = Math.ceil(page.h * ratio);
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup(page));
  await image.decode();
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
function encode(canvas: HTMLCanvasElement, type: string) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (data) => {
        if (!data) {
          reject(Error("Unable to convert image"));
          return;
        }
        resolve(data);
      },
      type,
      0.94,
    ),
  );
}
export async function exportArt(page: Board, format: string, scale = 1) {
  try {
    if (format === "SVG") {
      download(page.name + ".svg", markup(page), "image/svg+xml");
      return;
    }
    const canvas = await render(page, scale);
    const jpeg = format === "JPEG";
    download(
      page.name + (jpeg ? ".jpg" : ".png"),
      await encode(canvas, jpeg ? "image/jpeg" : "image/png"),
    );
  } catch {
    notify("Unable to render this board. Try SVG export.");
  }
}
async function pdf(pages: Board[], scale: number) {
  const chunks: BlobPart[] = [];
  const offsets: number[] = [];
  let length = 0;
  function write(chunk: string | Blob) {
    const data = typeof chunk === "string" ? new Blob([chunk]) : chunk;
    chunks.push(data);
    length += data.size;
  }
  function object(num: number, body: string, stream?: Blob) {
    offsets[num] = length;
    write(num + " 0 obj\n" + body);
    if (stream) {
      write("\nstream\n");
      write(stream);
      write("\nendstream");
    }
    write("\nendobj\n");
  }
  write("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(
    2,
    "<< /Type /Pages /Count " +
      pages.length +
      " /Kids [" +
      pages.map((_, i) => i * 3 + 3 + " 0 R").join(" ") +
      "] >>",
  );
  for (const [i, p] of pages.entries()) {
    const c = await render(p, scale),
      img = await encode(c, "image/jpeg");
    const n = i * 3 + 3;
    object(
      n,
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
        p.w +
        " " +
        p.h +
        "] /Resources << /XObject << /X " +
        (n + 1) +
        " 0 R >> >> /Contents " +
        (n + 2) +
        " 0 R >>",
    );
    object(
      n + 1,
      "<< /Type /XObject /Subtype /Image /Width " +
        c.width +
        " /Height " +
        c.height +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
        img.size +
        " >>",
      img,
    );
    const data = new Blob(["q " + p.w + " 0 0 " + p.h + " 0 0 cm /X Do Q"]);
    object(n + 2, "<< /Length " + data.size + " >>", data);
  }
  const xref = length;
  write("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  for (const offset of offsets.slice(1)) write(String(offset).padStart(10, "0") + " 00000 n \n");
  write("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF");
  return new Blob(chunks, { type: "application/pdf" });
}
async function video(pages: Board[]) {
  const frame = document.createElement("canvas");
  const ratio = Math.min(1, 1920 / pages[0].w, 1080 / pages[0].h);
  frame.width = pages[0].w * ratio;
  frame.height = pages[0].h * ratio;
  const ctx = frame.getContext("2d")!;
  const chunks: Blob[] = [];
  const stream = frame.captureStream(12);
  const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
  recorder.addEventListener("dataavailable", (e) => chunks.push(e.data));
  const complete = new Promise<void>((resolve) =>
    recorder.addEventListener("stop", () => resolve(), { once: true }),
  );
  try {
    recorder.start();
    for (const page of pages) {
      const c = await render(page, 1);
      const paint = () => ctx.drawImage(c, 0, 0, frame.width, frame.height);
      paint();
      const id = setInterval(paint, 100);
      await new Promise<void>((resolve) => setTimeout(resolve, page.seconds * 1000));
      clearInterval(id);
    }
  } finally {
    recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
  }
  await complete;
  return new Blob(chunks, { type: "video/webm" });
}
export async function exportPublication(pages: Board[], format: string, title: string, scale = 1) {
  const movie = format === "WebM";
  try {
    notify(movie ? "Recording timed slides…" : "Preparing pages…");
    const output = movie ? await video(pages) : await pdf(pages, scale);
    download(title + (movie ? ".webm" : ".pdf"), output);
  } catch {
    notify("This browser could not export " + format + ". Try a lower resolution or SVG.");
  }
}
