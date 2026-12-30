// Use the browser's native text editing and IME. The read-only ink layer
// scrolls in lockstep and only handles common JS/TS/JSON token categories.
import { html } from "./catalog.mjs";

const words =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|\b(?:abstract|function|from|export|import|class|return|if|else|type|interface|const|switch|let|var|for|while|continue|as|true|false|null|undefined|void|number|boolean|string|try|catch|throw|new|async|await|default|enum|break|case|in|of|extends)\b|\b\d+(?:\.\d+)?\b/g;
function color(line) {
  let start = 0,
    markup = "";
  for (const m of line.matchAll(words)) {
    const token = m[0];
    let type = "word";
    if (token[0] === "/") type = "comment";
    else if (token[0] === "'" || token[0] === '"') type = "literal";
    else if (/^\d/.test(token)) type = "num";
    markup +=
      html(line.slice(start, m.index)) +
      '<span class="ink-' +
      type +
      '">' +
      html(token) +
      "</span>";
    start = m.index + token.length;
  }
  return markup + html(line.slice(start));
}

export function editorMarkup(text, issue) {
  const plain = text.length > 36000;
  const lines = text.split("\n").length;
  const highlight = !plain
    ? `<div class="editor-numbers" aria-hidden="true">${Array.from({ length: lines }, (_, i) => (i + 1 === issue ? "<b>" + (i + 1) + "</b>" : i + 1)).join("\n")}</div><div aria-hidden="true" class="editor-ink">${color(text)}\n</div>`
    : "";
  return `<div class="editor${plain ? "" : " highlighted"}">${highlight}<textarea class="editor-input" wrap="off" autocapitalize="off" aria-label="编辑源文件" data-act="source-code" data-entry="live" autocomplete="off" spellcheck="false">${html(text)}</textarea></div>`;
}
export function syncInk(input) {
  const ink = input.previousElementSibling;
  if (!ink) return;
  ink.scrollLeft = input.scrollLeft;
  ink.scrollTop = input.scrollTop;
  ink.previousElementSibling.scrollTop = input.scrollTop;
}
export const editorStyles = `
.project-body .editor {position:relative;isolation:isolate;--source-font:13px/22px var(--mono)}
.project-body .editor :is(.editor-input,.editor-ink,.editor-numbers){tab-size:2;font:var(--source-font);letter-spacing:0;font-variant-ligatures:none;white-space:pre;text-align:left;}
.project-body .editor .editor-input{padding:12px;color:var(--ink);display:block;min-height:200px;height:clamp(273px,47dvh,490px);border:none;background:transparent;resize:vertical;overflow:auto;}
.project-body .highlighted .editor-input{position:relative;color:transparent;caret-color:var(--ink);padding-left:50px;z-index:1;}
.project-body .highlighted .editor-input::selection {background:color-mix(in srgb,var(--blue) 20%,transparent);color:var(--ink)}
.project-body .editor-ink,.project-body .editor-numbers{position:absolute;inset:0;pointer-events:none;overflow:hidden;padding:12px;white-space:pre;color:var(--ink)}
.project-body .editor-ink{left:38px}
.project-body .editor .editor-numbers{right:auto;width:38px;padding:12px 8px 12px 0;text-align:right;color:var(--muted);font-size:11px;border-right:1px solid var(--line)}
.project-body .editor-numbers b{color:var(--bad);font-weight:700}
.project-body .ink-literal{color:light-dark(#086748,#92d6b9)}
.project-body .ink-word{color:light-dark(#7543a3,#d6b2f5)}
.project-body .ink-comment{color:var(--muted)}
.project-body .ink-num{color:var(--blue)}
@media (forced-colors:active) {
  .project-body .editor-ink{display:none}
  .project-body .highlighted .editor-input{color:CanvasText}
}
`;
