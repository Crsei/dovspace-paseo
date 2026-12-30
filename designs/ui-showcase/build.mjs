// The poster palettes are scoped to the showcase. Production theme tokens stay unchanged.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";
import { avatarGeometry } from "../../../dovspace-bots/shared/avatar.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url));
const source = (path) => read(path).toString("utf8");
const uri = (type, bytes) => `data:${type};base64,${bytes.toString("base64")}`;
const fonts = "../../node_modules/@fontsource-variable/noto-sans-sc/";
export const output = new URL("../../artifacts/dovspace-ui-v3/", import.meta.url);

function avatar(index) {
  // Keep the plugin's face geometry but let each of the two palettes supply its own inks.
  const { layers } = avatarGeometry({ seed: `weekly-${index}`, palette: index, style: "modern" });
  const fills = [
    "var(--body-ink)",
    "var(--chest)",
    "var(--eyes)",
    "var(--eyes)",
    "var(--beak)",
    "var(--p1)",
  ];
  const face = layers
    .map(
      ({ x, y, width, height, radius, opacity }, i) =>
        `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${fills[i]}" opacity="${opacity ?? 1}"/>`,
    )
    .join("");
  return `<svg class="avatar avatar-${index}" viewBox="0 0 100 100" aria-hidden="true">${face}</svg>`;
}
function icon(name) {
  if (!icons[name]) throw new Error(`Unknown icon: ${name}`);
  return renderToStaticMarkup(
    createElement(icons[name], { "aria-hidden": true, size: "1em", strokeWidth: 1.8 }),
  );
}
const sheets = {
  projects: ["Dovspace", "项目管理"],
  bots: ["Bots", "群聊协作"],
  paseo: ["Paseo", "智能体会话"],
  workbench: ["Workbench", "交付核对"],
};
function heading(id) {
  const [name, label] = sheets[id];
  const marks = {
    projects: '<span class="mono-mark"></span>',
    bots: icon("Bot"),
    paseo: '<span class="butterfly"></span>',
    workbench: icon("ClipboardList"),
  };
  return `<header class="mast"><div><h1>${name}</h1><span>${label}</span></div>${marks[id]}</header>`;
}
function footer(id) {
  const index = Object.keys(sheets).indexOf(id) + 1;
  const code = id === "paseo";
  return `<footer>
    <div class="specimen">
      <button type="button" class="face${code ? " mono" : ""}" aria-label="查看字体和配色">
        <b>Aa</b><span class="type-info">${code ? "Monospace" : "Inter"}<small>${code ? "代码与终端" : "Noto Sans SC"}</small></span>
      </button>
      <button type="button" class="color-key" aria-label="查看和复制色值">
        <span class="palette-title"></span>
        <span class="inks"></span>
      </button>
    </div>
    <div class="colophon"><span>dovspace.cn</span><span>界面设计示例　0${index} / 04</span></div>
  </footer>`;
}

const css = `
@font-face{font-family:Inter;font-weight:100 900;src:url("${uri("font/woff2", read("../better-paseo-tasks/assets/inter-normal-latin.woff2"))}")}
${source(fonts + "wght.css").replaceAll(/url\(\.\/(files\/[^)]+)\)/g, (_, file) => `url("${uri("font/woff2", read(fonts + file))}")`)}
:root {
  --logo:url("${uri("image/svg+xml", read("../../../project-management-agent-v4/apps/web/public/dovspace-monochrome.svg"))}");
  --paseo:url("${uri("image/svg+xml", read("../../assets/brand/marks/paseo-black.svg"))}");
}
${source("showcase.css")}`;

const licenses = [
  "../../node_modules/lucide-react/LICENSE",
  "../better-paseo-tasks/assets/inter-OFL.txt",
  fonts + "LICENSE",
].map(source);
const html = source("boards.html").replaceAll(/\{\{(\w+)(?:\.(\w+))?\}\}/g, (_, name, key) => {
  if (name === "css") return css;
  if (name === "script") return `<script>${source("showcase.js")}</script>`;
  if (name === "avatar") return avatar(Number(key));
  if (name === "heading") return heading(key);
  if (name === "footer") return footer(key);
  if (name === "codex") return source("../../packages/app/assets/icons/codex.svg");
  if (name === "landscape") return source("landscape.svg");
  return icon(name);
});
mkdirSync(output, { recursive: true });
writeFileSync(
  new URL("index.html", output),
  html + "\n<!--\n" + licenses.join("\n").replaceAll("--", "—") + "\n-->",
);
console.log("Built", output.pathname + "index.html");
