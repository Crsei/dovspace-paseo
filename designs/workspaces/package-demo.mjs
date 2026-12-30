import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { zipSync, strToU8 } from "fflate";

const base = fileURLToPath(new URL(".", import.meta.url));
const files = {};
async function collect(folder) {
  for (const entry of await readdir(base + folder, { withFileTypes: true })) {
    const path = folder + "/" + entry.name;
    if (entry.isDirectory()) await collect(path);
    if (entry.isFile()) files[path] = await readFile(base + path);
  }
}
await collect("dist");
const routes = JSON.parse(await readFile(base + "src/routes.json", "utf8"));
for (const { slug } of routes)
  if (!files["dist/previews/" + slug + ".webp"]) throw Error("Missing preview for " + slug);
files["serve.mjs"] = await readFile(base + "serve.mjs");
files["README.txt"] = strToU8(
  [
    "Workspaces · 60 个本地编辑器",
    "",
    "解压整个目录。在本目录运行 node serve.mjs，打开 http://127.0.0.1:4176/workspaces 。",
    "需要 Node.js 20.19 或更高版本。启动时无需安装依赖或联网。用 Ctrl+C 停止。",
    "右上角切换主题。按 Ctrl+K 或 ⌘K 搜索。可搜索中文关键词，例如「调色」「文档」。",
    "演示只保存在当前浏览器。协作、审批、签名和助手均基于本地数据。请勿使用机密文件。",
    "本地示例由公开交互独立实现。参考 https://shadcnblocks-admin.vercel.app/workspaces/document-editor",
    "摄影来源见 dist/media/sources.json。字体许可证见 dist/inter-OFL.txt。",
    "",
    ...routes.map(({ name, slug, category }) => category + " · " + name + "   /workspaces/" + slug),
  ].join("\r\n"),
);
const lock = JSON.parse(await readFile(base + "package-lock.json", "utf8"));
for (const [path, info] of Object.entries(lock.packages)) {
  if (!path || info.dev || info.optional) continue;
  const items = await readdir(base + path);
  const license = items.find((name) => /^license(\.(txt|md))?$/i.test(name));
  if (license)
    files["licenses/" + path.replace("node_modules/", "").replaceAll("/", "-") + ".txt"] =
      await readFile(base + path + "/" + license);
}
await mkdir(base + "verify-output", { recursive: true });
const zip = zipSync(files, { level: 6 });
await writeFile(base + "verify-output/workspaces-showcase.zip", zip);
console.log(
  "verify-output/workspaces-showcase.zip · " + (zip.length / 1024 / 1024).toFixed(1) + " MiB",
);
