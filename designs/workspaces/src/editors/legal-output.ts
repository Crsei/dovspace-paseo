import type { Paper, Project } from "./legal-content";
import { download } from "../ui";

export const formats = [
  "PDF",
  "Flattened PDF",
  "Page image",
  "Text",
  "Comments",
  "Project",
  "Split into single-page PDFs",
] as const;
export type Format = (typeof formats)[number];

function pageRange(input: string, total: number) {
  if (!input.trim()) return Array.from({ length: total }, (_, i) => i);
  const indices = new Set<number>();
  for (const part of input.split(",")) {
    const pair = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part.trim());
    if (!pair) throw Error("Enter a page or range, for example 1, 3-4.");
    const from = Number(pair[1]),
      to = Number(pair[2] || pair[1]);
    if (from < 1 || to > total || to < from)
      throw Error("Range must be between 1 and " + total + ".");
    for (let i = from - 1; i < to; i++) indices.add(i);
  }
  return [...indices];
}

const toBlob = (canvas: HTMLCanvasElement, format: string) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => {
        if (!b) {
          reject(Error("Image encoding failed."));
          return;
        }
        resolve(b);
      },
      format,
      0.94,
    ),
  );

interface Surface {
  image: Uint8Array;
  w: number;
  h: number;
  paper: Paper;
}
async function render(frame: HTMLElement, paper: Paper, interactive: boolean) {
  const node = frame.querySelector<HTMLElement>(".lg-transform")!.cloneNode(true) as HTMLElement;
  const w = parseFloat(node.style.width),
    h = parseFloat(node.style.height);
  node.style.transform = "none";
  node.querySelectorAll(".lg-grip").forEach((v) => v.remove());
  node.querySelectorAll(".lg-current").forEach((v) => v.classList.remove("lg-current"));
  if (interactive && !paper.turn && !paper.crop)
    node.querySelectorAll(".lg-comment,.lg-text-field").forEach((v) => v.remove());
  const rules = Array.from(document.styleSheets).flatMap((sheet) => {
    try {
      return Array.from(sheet.cssRules)
        .filter((rule) => rule instanceof CSSStyleRule && rule.selectorText.includes(".lg-"))
        .map((rule) => rule.cssText);
    } catch {
      return [];
    }
  });
  const style = document.createElement("style");
  style.textContent =
    "*{box-sizing:border-box}p,h1,h2,h3,h4,ol,ul{margin:0} :root{color-scheme:light} .lg-transform{font:14px/1.45 Arial,sans-serif}" +
    rules.join("\n");
  node.prepend(style);
  const data = new XMLSerializer().serializeToString(node);
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    '" height="' +
    h +
    '"><foreignObject width="100%" height="100%">' +
    data +
    "</foreignObject></svg>";
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = w * 2;
  canvas.height = h * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, w, h };
}

function pdfString(text: string) {
  let value = "feff";
  for (let i = 0; i < text.length; i++) value += text.charCodeAt(i).toString(16).padStart(4, "0");
  return "<" + value + ">";
}

// Page images and PDF annotations are separate objects. A flattened export contains no form objects or hidden original text.
function makePDF(surfaces: Surface[], interactive: boolean) {
  const encoder = new TextEncoder();
  const objects: Uint8Array[] = [];
  function bytes(parts: (string | Uint8Array)[]) {
    const spans = parts.map((p) => (typeof p === "string" ? encoder.encode(p) : p));
    const output = new Uint8Array(spans.reduce((total, p) => total + p.byteLength, 0));
    let pos = 0;
    for (const item of spans) {
      output.set(item, pos);
      pos += item.length;
    }
    return output;
  }
  const add = (...parts: (string | Uint8Array)[]) => objects.push(bytes(parts));
  add("");
  add("");
  const kids: string[] = [],
    fields: string[] = [];
  for (const { image, w, h, paper } of surfaces) {
    const img = add(
      "<< /Type /XObject /Subtype /Image /Width " +
        w * 2 +
        " /Height " +
        h * 2 +
        " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
        image.length +
        " >>\nstream\n",
      image,
      "\nendstream",
    );
    const paint = "q " + w + " 0 0 " + h + " 0 0 cm /Bg Do Q";
    const content = add("<< /Length " + paint.length + " >>\nstream\n" + paint + "\nendstream");
    const notes: string[] = [];
    if (interactive && !paper.turn && !paper.crop) {
      for (const mark of paper.marks) {
        const rect = [mark.x, h - mark.y - mark.h, mark.x + mark.w, h - mark.y].join(" ");
        const start = "<< /Type /Annot /Rect [" + rect + "] /F 4 ";
        if (mark.kind === "Comment") {
          const note = add(start + "/Subtype /Text /Contents " + pdfString(mark.text) + " >>");
          notes.push(note + " 0 R");
        }
        if (mark.kind === "Text field") {
          const field = add(
            start +
              "/Subtype /Widget /FT /Tx /T " +
              pdfString(mark.id) +
              " /V " +
              pdfString(mark.text) +
              " /DA (/Helv 12 Tf 0 g) >>",
          );
          fields.push(field + " 0 R");
          notes.push(field + " 0 R");
        }
        if (mark.kind === "Link" && /^https?:\/\//i.test(mark.text)) {
          const link = add(
            start +
              "/Subtype /Link /Border [0 0 0] /A << /S /URI /URI " +
              pdfString(mark.text) +
              " >> >>",
          );
          notes.push(link + " 0 R");
        }
      }
    }
    const page = add(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " +
        w +
        " " +
        h +
        "] /Resources << /XObject << /Bg " +
        img +
        " 0 R >> >> /Contents " +
        content +
        " 0 R /Annots [" +
        notes.join(" ") +
        "] >>",
    );
    kids.push(page + " 0 R");
  }
  const forms = fields.length
    ? " /AcroForm << /Fields [" +
      fields.join(" ") +
      "] /NeedAppearances true /DR << /Font << /Helv << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>"
    : "";
  objects[0] = encoder.encode("<< /Type /Catalog /Pages 2 0 R" + forms + " >>");
  objects[1] = encoder.encode(
    "<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + kids.length + " >>",
  );
  const segments: Uint8Array[] = [encoder.encode("%PDF-1.7\n")];
  let index = "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  let offset = segments[0].length;
  objects.forEach((data, i) => {
    index += String(offset).padStart(10, "0") + " 00000 n \n";
    const item = bytes([i + 1 + " 0 obj\n", data, "\nendobj\n"]);
    segments.push(item);
    offset += item.length;
  });
  return bytes([
    ...segments,
    index +
      "trailer\n<< /Size " +
      (objects.length + 1) +
      " /Root 1 0 R >>\nstartxref\n" +
      offset +
      "\n%%EOF\n",
  ]);
}

export async function exportPages(
  stack: HTMLElement,
  project: Project,
  mode: Format,
  range: string,
  current: number,
) {
  const indices = mode === "Page image" ? [current] : pageRange(range, project.pages.length);
  const file = project.title || "Document";
  const pages = indices.map((i) => project.pages[i]);
  if (mode === "Comments") {
    const comments = indices.flatMap((i) =>
      project.pages[i].marks
        .filter((m) => m.kind === "Comment")
        .map((mark) => Object.assign({ page: i + 1, author: project.author }, mark)),
    );
    download(file + "-comments.json", JSON.stringify(comments, null, 2), "application/json");
    return;
  }
  if (mode === "Project") {
    download(
      file + ".json",
      JSON.stringify({ ...project, shelf: undefined, pages }, null, 2),
      "application/json",
    );
    return;
  }
  if (mode === "Text") {
    const content = indices.map((i) => {
      const page = project.pages[i];
      const node = stack.children[i].querySelector(".lg-page")!.cloneNode(true) as HTMLElement;
      node.querySelectorAll("[data-mark]").forEach((element) => element.remove());
      const lines = Array.from(node.querySelectorAll("p,h1,h2,h3,li,tr,section>b,section>div")).map(
        (v) => v.textContent,
      );
      return [
        "Page " + (i + 1),
        page.title,
        page.summary,
        ...lines,
        ...page.marks.filter((m) => m.kind !== "Image").map((m) => m.text),
      ].join("\n");
    });
    download(file + ".txt", content.join("\n\n"));
    return;
  }
  const surfaces: Surface[] = [];
  for (const i of indices) {
    const paper = project.pages[i];
    const { canvas, w, h } = await render(stack.children[i] as HTMLElement, paper, mode === "PDF");
    if (mode === "Page image") {
      download(file + "-page-" + (i + 1) + ".png", await toBlob(canvas, "image/png"));
      return;
    }
    const image = new Uint8Array(await (await toBlob(canvas, "image/jpeg")).arrayBuffer());
    surfaces.push({ image, w, h, paper });
    canvas.width = 0;
  }
  if (mode === "Split into single-page PDFs") {
    const { zipSync } = await import("fflate");
    const items = Object.fromEntries(
      surfaces.map((s, i) => ["page-" + (indices[i] + 1) + ".pdf", makePDF([s], false)]),
    );
    download(
      file + "-pages.zip",
      new Blob([Uint8Array.from(zipSync(items, { level: 0 }))], { type: "application/zip" }),
    );
    return;
  }
  download(
    file + ".pdf",
    new Blob([makePDF(surfaces, mode === "PDF")], { type: "application/pdf" }),
  );
}
