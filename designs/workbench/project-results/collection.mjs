import { readFileSync, writeFileSync } from "node:fs";
import { catalog, filename } from "./catalog.mjs";
const out = new URL("../../../artifacts/workbench-project-results/", import.meta.url);
const data = catalog.map((t) => ({
  id: t.id,
  title: t.title,
  intro: t.intro,
  note: t.note,
  html: readFileSync(new URL(filename(t.id), out), "utf8"),
}));
const nav = catalog
  .map((t) => `<a href="#${t.id}" style="--accent:${t.color}"><span>${t.id}</span>${t.title}</a>`)
  .join("");
const page = `<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>近期交付 · 工作台</title>
<style>
:root{color-scheme:light dark;--ink:light-dark(#192436,#e4edfa);--sub:light-dark(#58677e,#b7c5d4);--border:light-dark(#dce3eb,#39434e);--paper:light-dark(#fff,#202830);font:14px/1.6 system-ui,sans-serif;color:var(--ink);background:var(--paper)}
*{box-sizing:border-box}body{margin:0}h1,h2,p{margin:0}main{max-width:1300px;margin:auto;padding:clamp(14px,3.5vw,44px);display:grid;grid-template-columns:250px minmax(0,1fr);gap:36px}
h1{font-size:24px;letter-spacing:-.5px;margin:5px 0 22px}h2{font-size:15px;margin:20px 0 6px}
small,p,span{color:var(--sub)}small,span{font-size:12px;letter-spacing:.45px}p{line-height:1.8}
nav{display:grid;gap:8px}a{border:1px solid var(--border);border-radius:11px;padding:12px 16px;color:var(--ink);text-decoration:none;font-weight:600;font-size:16px}a span{display:block;margin-bottom:3px;font-weight:500}
a:hover,a[aria-current=page]{border-color:var(--accent);box-shadow:inset 4px 0 var(--accent);background:color-mix(in srgb,var(--accent) 6%,var(--paper))}
section{border-top:1px solid var(--border);margin-top:20px}iframe{width:100%;height:calc(100dvh - 88px);min-height:560px;border:1px solid var(--border);border-radius:18px;display:block}
details{margin-top:12px}summary{cursor:pointer;color:var(--sub);font-size:13px}details p{font-size:13px;margin-top:9px}
@media(max-width:850px){main{grid-template-columns:1fr;gap:14px}h1{font-size:19px;margin:2px 0 11px}nav{grid-template-columns:repeat(4,1fr)}a{font-size:14px;padding:8px 10px}section{margin:8px 0 0;border-top:none}section h2{display:none}section p{font-size:13px}details{margin-top:4px}iframe{height:72dvh;min-height:440px}}
@media(max-width:550px){nav{grid-template-columns:1fr 1fr;gap:6px}a{padding:7px 11px}a span{font-size:11px;margin:0}}
</style>
<main><aside><small>Dovspace　/　PRJ-004</small><h1>近期交付 · 工作台</h1><nav aria-label="选择交付">${nav}</nav><section><h2>试一试</h2><p id="intro"></p>
<details><summary>使用范围与说明</summary><p id="note"></p><p>离线体验只保留当前页的临时修改。切换任务会重新载入。正式原件和版本记录保存在项目工作台。</p></details></section></aside>
<iframe title="交付体验" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe></main>
<script>
const items=${JSON.stringify(data).replaceAll("<", "\\u003c")};
function openItem(){
 const item=items.find(t=>t.id===location.hash.slice(1))||items[0]
 document.querySelectorAll('nav a').forEach(a=>a.setAttribute('aria-current',a.hash==='#'+item.id?'page':'false'))
 document.querySelector('#intro').textContent=item.intro
 document.querySelector('#note').textContent=item.note
 const board=document.querySelector('iframe');board.title=item.title;board.srcdoc=item.html;
}
window.addEventListener('hashchange',openItem);openItem()
</script></html>`;
writeFileSync(new URL("index.html", out), page);
