// Generate the cover from the same mesh and camera as the interactive view.
// The PM reader intentionally disables JavaScript until the user opts in.
import sharp from "sharp";
export async function renderCover(item, markup) {
  if (!item.thumbnail) return markup;
  const { data, width, height } = item.thumbnail(616, 360);
  const bytes = await sharp(data, { raw: { width, height, channels: 4 } })
    .webp({ quality: 72 })
    .toBuffer();
  const image = `<img class="me-canvas" src="data:image/webp;base64,${bytes.toString("base64")}" alt="${item.title} · 静态首帧">`;
  const cover = markup.replace(/<canvas\b[^>]*\bme-canvas\b[^>]*>[\s\S]*?<\/canvas>/, image);
  if (cover === markup) throw Error("Missing mechanical viewport in cover");
  return cover;
}
