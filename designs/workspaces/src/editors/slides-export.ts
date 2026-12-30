import { download } from "../ui";
import type { Deck } from "./slides-model";

function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const file = new FileReader();
    file.addEventListener("load", () => resolve(String(file.result)));
    file.addEventListener("error", reject);
    file.readAsDataURL(blob);
  });
}
async function standalone(node: SVGSVGElement) {
  const svg = node.cloneNode(true) as SVGSVGElement;
  svg.setAttribute("width", "1280");
  svg.setAttribute("height", "720");
  for (const picture of svg.querySelectorAll("image")) {
    const src = picture.getAttribute("href") || "";
    if (src.startsWith("/")) {
      const file = await fetch(src);
      if (!file.ok) throw Error("Missing preview");
      picture.setAttribute("href", await dataUrl(await file.blob()));
    }
  }
  return new XMLSerializer().serializeToString(svg);
}
export async function exportSlides(deck: Deck, root: HTMLElement, index: number, format: string) {
  const slides = Array.from(root.querySelectorAll<SVGSVGElement>("svg.sl-art"));
  if (format === "Print") {
    window.print();
    return;
  }
  if (format === "Export JSON") {
    download(deck.name + ".deck.json", JSON.stringify(deck, null, 2), "application/json");
    return;
  }
  if (format === "PowerPoint (.pptx)") {
    const { powerpoint } = await import("./slides-pptx");
    download(
      deck.name + ".pptx",
      await powerpoint(deck, async (i) => raster(await standalone(slides[i]))),
    );
    return;
  }
  if (format === "Offline presentation") {
    const pages = await Promise.all(
      slides.filter((_, i) => !deck.slides[i].hidden).map(standalone),
    );
    download(
      deck.name + ".html",
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Presentation</title><style>body{margin:0;background:#111;display:grid;place-items:center;height:100dvh}body>svg{width:min(100vw,177.777vh);height:auto}svg[hidden]{display:none}nav{position:fixed;bottom:8px;background:#111b;color:white;padding:8px 12px;border-radius:20px;font:14px Arial}button{cursor:pointer;border:none;background:transparent;color:white;font:inherit;margin-inline:10px}@media print{body,svg[hidden]{display:block}body>svg{break-after:page}nav{display:none}}</style><body>' +
        pages.join("") +
        '<nav><button aria-label="Previous slide">←</button><span></span><button aria-label="Next slide">→</button></nav><script>const pages=document.querySelectorAll("body>svg"),buttons=document.querySelectorAll("button");let at=0;function move(n){at=Math.min(pages.length-1,Math.max(0,at+n));pages.forEach((p,i)=>p.toggleAttribute("hidden",i!==at));document.querySelector("span").textContent=(at+1)+" / "+pages.length}buttons[0].onclick=()=>move(-1);buttons[1].onclick=()=>move(1);document.onkeydown=e=>{if([" ","ArrowRight","PageDown"].includes(e.key))move(1);if(["ArrowLeft","PageUp"].includes(e.key))move(-1)};move(0)</script></body></html>',
      "text/html",
    );
    return;
  }
  const svg = await standalone(slides[index]);
  if (format === "Current slide SVG") {
    download(deck.name + ".svg", svg, "image/svg+xml");
    return;
  }
  download(deck.name + ".png", await raster(svg));
}
async function raster(svg: string) {
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1920;
  canvas.height = 1080;
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error("Image encoding failed"));
      resolve(blob);
    }),
  );
}
export function parseDeck(text: string): Deck {
  const d = JSON.parse(text) as Deck;
  if (
    typeof d.name !== "string" ||
    !Array.isArray(d.slides) ||
    !d.slides.length ||
    d.slides.length > 150 ||
    d.slides.every((s) => s.hidden)
  )
    throw Error();
  for (const slide of d.slides) {
    if (
      !Array.isArray(slide.items) ||
      !Array.isArray(slide.comments) ||
      typeof slide.notes !== "string" ||
      typeof slide.id !== "string" ||
      !/^#[\da-f]{6}$/i.test(slide.fill)
    )
      throw Error();
    for (const item of slide.items) {
      if (
        ![item.x, item.y, item.w, item.h, item.size].every(Number.isFinite) ||
        typeof item.id !== "string" ||
        typeof item.text !== "string"
      )
        throw Error();
      if (
        (item.kind === "image" || item.kind === "laptop") &&
        !/^(?:data:image\/(?:webp|png|jpeg);base64,|\/previews\/[\w-]+\.webp$|\/mark\.svg$)/.test(
          item.text,
        )
      )
        throw Error();
      if (item.data && !item.data.every((row) => Array.isArray(row) && row.every(Number.isFinite)))
        throw Error();
    }
  }
  return d;
}
