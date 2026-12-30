import { strToU8, zipSync, unzipSync, strFromU8 } from "fflate";
import type { Deck } from "./slides-model";

const mime = "application/vnd.openxmlformats-officedocument.presentationml";
const base = "http://schemas.openxmlformats.org/";
const office = base + "officeDocument/2006/relationships";
const ns = `xmlns:p="${base}presentationml/2006/main" xmlns:a="${base}drawingml/2006/main" xmlns:r="${office}"`;
const size = 'cx="12192000" cy="6858000"';
const tree =
  '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>';
const shape =
  '<p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ' +
  size +
  '/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>';
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export async function powerpoint(deck: Deck, render: (index: number) => Promise<Blob>) {
  const files: Record<string, Uint8Array> = {};
  const contentTypes = [
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="png" ContentType="image/png"/>',
    '<Default Extension="json" ContentType="application/json"/>',
  ];
  function xml(path: string, contents: string, kind?: string) {
    files[path] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + contents);
    if (kind)
      contentTypes.push(`<Override PartName="/${path}" ContentType="${mime}.${kind}+xml"/>`);
  }
  function links(path: string, ...targets: string[][]) {
    const i = path.lastIndexOf("/") + 1;
    xml(
      path.slice(0, i) + "_rels/" + path.slice(i) + ".rels",
      `<Relationships xmlns="${base}package/2006/relationships">${targets.map(([type, target], idx) => `<Relationship Id="rId${idx + 1}" Type="${office}/${type}" Target="${target}"/>`).join("")}</Relationships>`,
    );
  }
  links("", ["officeDocument", "ppt/presentation.xml"]);
  links(
    "ppt/presentation.xml",
    ["slideMaster", "slideMasters/master.xml"],
    ...deck.slides.map((_, i) => ["slide", `slides/slide${i + 1}.xml`]),
  );
  xml(
    "ppt/presentation.xml",
    `<p:presentation ${ns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${deck.slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${2 + i}"/>`).join("")}</p:sldIdLst><p:sldSz ${size}/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    "presentation.main",
  );
  const blank = `<p:cSld><p:spTree>${tree}</p:spTree></p:cSld>`;
  links("ppt/slideMasters/master.xml", ["slideLayout", "../slideLayouts/blank.xml"]);
  xml(
    "ppt/slideMasters/master.xml",
    `<p:sldMaster ${ns}>${blank}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`,
    "slideMaster",
  );
  links("ppt/slideLayouts/blank.xml", ["slideMaster", "../slideMasters/master.xml"]);
  xml(
    "ppt/slideLayouts/blank.xml",
    `<p:sldLayout ${ns} type="blank">${blank}</p:sldLayout>`,
    "slideLayout",
  );
  for (const [i, slide] of deck.slides.entries()) {
    const name = "slide" + (i + 1);
    const path = "ppt/slides/" + name + ".xml";
    const notes = "ppt/notesSlides/" + name + ".xml";
    files["ppt/media/" + name + ".png"] = new Uint8Array(await (await render(i)).arrayBuffer());
    links(
      path,
      ["slideLayout", "../slideLayouts/blank.xml"],
      ["image", "../media/" + name + ".png"],
      ["notesSlide", "../notesSlides/" + name + ".xml"],
    );
    links(notes, ["slide", "../slides/" + name + ".xml"]);
    xml(
      path,
      `<p:sld ${ns} show="${slide.hidden ? 0 : 1}"><p:cSld><p:spTree>${tree}<p:pic><p:nvPicPr><p:cNvPr id="2" name="${name}"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>${shape}</p:pic></p:spTree></p:cSld></p:sld>`,
      "slide",
    );
    xml(
      notes,
      `<p:notes ${ns}><p:cSld><p:spTree>${tree}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${escape(slide.notes)}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:notes>`,
      "notesSlide",
    );
  }
  // Preserve the editable workspace model alongside images that retain the SVG appearance.
  files["workspace.deck.json"] = strToU8(JSON.stringify(deck));
  xml(
    "[Content_Types].xml",
    `<Types xmlns="${base}package/2006/content-types">${contentTypes.join("")}</Types>`,
  );
  return new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: mime + ".presentation" });
}
export async function readWorkspaceDeck(file: File) {
  if (!/\.pptx$/i.test(file.name)) return file.text();
  const path = "workspace.deck.json";
  const contents = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (e) => e.name === path && e.originalSize < 30000000,
  });
  if (!contents[path]) throw Error("Missing workspace data");
  return strFromU8(contents[path]);
}
