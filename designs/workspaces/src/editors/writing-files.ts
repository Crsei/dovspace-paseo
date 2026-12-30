import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { download } from "../ui";
import type { Ink } from "./writing-model";
import { newArticle } from "./writing-data";

function encode(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
function runs(node: Node, properties = ""): string {
  if (node.nodeType === Node.TEXT_NODE) {
    if (!node.textContent) return "";
    const parts = encode(node.textContent)
      .split("\n")
      .join('</w:t><w:br/><w:t xml:space="preserve">');
    return (
      "<w:r><w:rPr>" + properties + '</w:rPr><w:t xml:space="preserve">' + parts + "</w:t></w:r>"
    );
  }
  if (!(node instanceof HTMLElement)) return "";
  if (node.matches("br")) return "<w:r><w:br/></w:r>";
  if (node instanceof HTMLInputElement)
    return runs(document.createTextNode(node.checked ? "☑ " : "☐ "));
  const variants: Record<string, string> = {
    B: "<w:b/>",
    STRONG: "<w:b/>",
    I: "<w:i/>",
    EM: "<w:i/>",
    MARK: '<w:highlight w:val="yellow"/>',
    U: '<w:u w:val="single"/>',
    DEL: "<w:strike/>",
    S: "<w:strike/>",
    INS: '<w:u w:val="single"/>',
  };
  const format = properties + (variants[node.tagName] || "");
  return Array.from(node.childNodes, (child) => runs(child, format)).join("");
}
function wordBlock(node: HTMLElement): string {
  if (node.matches("table")) {
    const rows = Array.from(
      (node as HTMLTableElement).rows,
      (row) =>
        "<w:tr>" +
        Array.from(row.cells, (c) => "<w:tc>" + wordBlock(c) + "</w:tc>").join("") +
        "</w:tr>",
    ).join("");
    const lines = ["top", "bottom", "left", "right", "insideV", "insideH"]
      .map((k) => "<w:" + k + ' w:val="single" w:sz="4" w:color="cccccc"/>')
      .join("");
    return (
      "<w:tbl><w:tblPr><w:tblBorders>" + lines + "</w:tblBorders></w:tblPr>" + rows + "</w:tbl>"
    );
  }
  if (node.matches("ul,ol,.wr-meta,.wr-metrics"))
    return Array.from(node.children, (n) => wordBlock(n as HTMLElement)).join("");
  if (node.classList.contains("wr-break")) return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  const heading = /H[1-3]/.test(node.tagName) ? +node.tagName[1] : 0;
  const style = heading ? '<w:b/><w:sz w:val="' + (48 - 6 * heading) + '"/>' : "";
  const list = node.matches("li") ? '<w:r><w:t xml:space="preserve">• </w:t></w:r>' : "";
  const meta = heading ? '<w:pPr><w:outlineLvl w:val="' + (heading - 1) + '"/></w:pPr>' : "";
  return "<w:p>" + meta + list + runs(node, style) + "</w:p>";
}
export function exportWord(root: HTMLElement, name: string) {
  const body = Array.from(root.childNodes, (n) =>
    n instanceof HTMLElement
      ? wordBlock(n)
      : n.textContent?.trim()
        ? "<w:p>" + runs(n) + "</w:p>"
        : "",
  ).join("");
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const archive = zipSync({
    "[Content_Types].xml": strToU8(
      xml +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      xml +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    "word/document.xml": strToU8(
      xml +
        '<w:document xmlns:w="' +
        ns +
        '"><w:body>' +
        body +
        "<w:sectPr/></w:body></w:document>",
    ),
  });
  download(
    name + ".docx",
    new Blob([Uint8Array.from(archive)], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }),
  );
}
export function markdown(root: HTMLElement) {
  return Array.from(root.children, (node) => {
    if (node.matches("h1,h2,h3"))
      return "#".repeat(Number(node.tagName[1])) + " " + node.textContent;
    if (node.matches("ul,ol"))
      return Array.from(node.children, (li) => "- " + li.textContent).join("\n");
    if (node.matches("pre")) return "\x60\x60\x60\n" + node.textContent + "\n\x60\x60\x60";
    if (node.matches("blockquote")) return "> " + node.textContent;
    if (node.matches(".wr-task"))
      return "- [" + (node.querySelector("input")?.checked ? "x" : " ") + "] " + node.textContent;
    if (node.matches("table"))
      return Array.from(
        (node as HTMLTableElement).rows,
        (row) => "| " + Array.from(row.cells, (c) => c.textContent).join(" | ") + " |",
      ).join("\n");
    return node.textContent;
  }).join("\n\n");
}
function readWord(xml: Uint8Array) {
  const doc = new DOMParser().parseFromString(strFromU8(xml), "application/xml");
  const main = doc.getElementsByTagNameNS(ns, "body")[0];
  if (!main) throw Error("This document has no readable pages");
  return Array.from(main.children, (n) => {
    if (n.localName === "tbl")
      return (
        "<table><tbody>" +
        Array.from(
          n.getElementsByTagNameNS(ns, "tr"),
          (row) =>
            "<tr>" +
            Array.from(
              row.getElementsByTagNameNS(ns, "tc"),
              (cell) => "<td>" + encode(cell.textContent || "") + "</td>",
            ).join("") +
            "</tr>",
        ).join("") +
        "</tbody></table>"
      );
    if (n.localName !== "p") return "";
    if (n.getElementsByTagNameNS(ns, "br")[0]?.getAttributeNS(ns, "type") === "page")
      return '<div class="wr-break">Page break</div>';
    const level = n.getElementsByTagNameNS(ns, "outlineLvl")[0]?.getAttributeNS(ns, "val");
    const style = n
      .getElementsByTagNameNS(ns, "pStyle")[0]
      ?.getAttributeNS(ns, "val")
      ?.match(/^heading([123])$/i)?.[1];
    const tag = style ? "h" + style : level && /^[012]$/.test(level) ? "h" + (+level + 1) : "p";
    const body = Array.from(n.getElementsByTagNameNS(ns, "r"), (r) => {
      let el = Array.from(r.children, (t) =>
        t.localName === "br" ? "<br>" : t.localName === "t" ? encode(t.textContent || "") : "",
      ).join("");
      for (const k of ["b", "i", "u"])
        if (r.getElementsByTagNameNS(ns, k).length) el = "<" + k + ">" + el + "</" + k + ">";
      return el;
    }).join("");
    return "<" + tag + ">" + body + "</" + tag + ">";
  }).join("");
}
function clean(input: string) {
  const template = document.createElement("template");
  template.innerHTML = input;
  const allowed =
    "p,h1,h2,h3,h4,blockquote,pre,code,ol,ul,li,table,thead,tbody,tr,th,td,b,strong,i,em,span,div,br,mark,del,ins,s,u,small,sup,sub,a,hr,input,font,img";
  const nodes = template.content.querySelectorAll("*");
  for (const node of nodes) {
    if (!node.matches(allowed)) {
      node.replaceWith(document.createTextNode(node.textContent || ""));
      continue;
    }
    for (const attr of Array.from(node.attributes)) {
      if (attr.name === "class" && /^wr-[\w-]+$/.test(attr.value)) continue;
      if (attr.name === "href" && /^(https?:\/\/|mailto:)/i.test(attr.value)) continue;
      if (attr.name === "src" && /^data:image\/(jpeg|webp|png|gif);base64,/i.test(attr.value))
        continue;
      if (attr.name === "style" && !/url|\\|@|image|position/i.test(attr.value)) continue;
      if (["alt", "checked", "color", "face"].includes(attr.name)) continue;
      node.removeAttribute(attr.name);
    }
    if (node instanceof HTMLInputElement) node.type = "checkbox";
  }
  return template.innerHTML;
}
export async function importDocument(
  file: File,
): Promise<ReturnType<typeof newArticle> & { ink?: Ink[] }> {
  const name = file.name.replace(/\.[^.]+$/, "");
  if (file.size > 4000000) throw Error("Choose a document under 4 MB");
  if (/\.docx$/i.test(file.name)) {
    const archive = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (entry) => entry.name === "word/document.xml" && entry.originalSize <= 4000000,
    });
    if (!archive["word/document.xml"]) throw Error("Unsupported or oversized Word document");
    return newArticle(name, readWord(archive["word/document.xml"]));
  }
  const text = await file.text();
  if (/\.json$/i.test(file.name)) {
    const data = JSON.parse(text);
    if (typeof data.html !== "string") throw Error("Choose a document JSON file");
    const ink = Array.isArray(data.ink)
      ? data.ink.filter(
          (n: Ink) =>
            n &&
            typeof n.id === "string" &&
            typeof n.color === "string" &&
            /^#[0-9a-f]{6,8}$/i.test(n.color) &&
            Number.isFinite(n.size) &&
            typeof n.path === "string" &&
            /^[ML\s0-9-]+$/.test(n.path),
        )
      : [];
    return {
      ...newArticle(typeof data.title === "string" ? data.title : name, clean(data.html)),
      ink,
    };
  }
  if (/\.html?$/i.test(file.name))
    return newArticle(name, clean(text.replace(/<head[\s\S]*?<\/head>/i, "")));
  const md = /\.md$/i.test(file.name);
  return newArticle(
    name,
    text
      .split(/\r?\n/)
      .map((line) => {
        const match = md ? line.match(/^(#{1,3})\s+/) : null;
        const tag = match ? "h" + match[1].length : "p";
        return (
          "<" +
          tag +
          ">" +
          (encode(match ? line.slice(match[0].length) : line) || "<br>") +
          "</" +
          tag +
          ">"
        );
      })
      .join(""),
  );
}
