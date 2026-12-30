import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { blank, type Paper } from "./legal-content";

GlobalWorkerOptions.workerSrc = workerUrl;

// Keep the original PDF local. Each background is rendered once so existing tools
// can annotate, duplicate and reorder imported pages like the built-in examples.
export async function importPdf(file: File) {
  const task = getDocument({ data: await file.arrayBuffer() });
  const result: Paper[] = [];
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 24) throw new RangeError("Use a PDF with at most 24 pages in local mode.");
    let bytes = 0;
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: Math.min(2, 1440 / Math.max(size.width, size.height)),
      });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const image = canvas.toDataURL("image/webp", 0.86);
      const text = await page.getTextContent();
      const summary = text.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .slice(0, 16000);
      bytes += image.length + summary.length;
      if (bytes > 2200000)
        throw new RangeError("These pages exceed the local draft size. Try a smaller PDF.");
      result.push({ ...blank(), title: file.name + " · " + i, summary, image });
      page.cleanup();
    }
    return result;
  } finally {
    await task.destroy();
  }
}
