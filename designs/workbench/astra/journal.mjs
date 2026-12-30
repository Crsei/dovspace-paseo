import { button, esc, icon, toggle } from "./ui.mjs";
import { flows } from "./rounds.mjs";

export function baseline(rounds) {
  return rounds
    .flat()
    .filter((r) => r.checks.length)
    .map((r) => ({
      flow: r.flow,
      index: r.index,
      area: r.area,
      verdict: r.verdict,
      reason: r.review,
      checks: r.checks,
      kind: r.run ? "历史核查" : "示例审查",
    }));
}
export function rankedReturns(entries) {
  const counts = new Map();
  for (const e of entries)
    if (e.verdict === "退回") counts.set(e.area, (counts.get(e.area) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
export function reviewAreas(turn) {
  return [
    ...new Set([
      ...turn.checks.map((c) => c.area),
      ...(turn.run ? ["执行记录"] : ["界面布局", "操作体验"]),
    ]),
  ];
}
// Only the local actions travel. Never overwrite the bundled evidence or trust imported test results.
export function encode(items, key) {
  return JSON.stringify(
    { version: 1, key, entries: items.map(({ checks: _checks, ...rest }) => rest) },
    null,
    2,
  );
}
function fail() {
  throw new Error("记录格式或版本不匹配");
}
function validateIdentity({ flow, index, id, at }, rounds) {
  if (
    !Number.isInteger(flow) ||
    !Number.isInteger(index) ||
    !rounds[flow]?.[index] ||
    typeof id !== "string" ||
    !/^[a-z0-9-]{10,48}$/.test(id) ||
    !Number.isSafeInteger(at) ||
    at < 0 ||
    at > 8640000000000000
  )
    fail();
}
export function merge(text, key, rounds, existing) {
  if (text.length > 1000000) throw new Error("记录过大");
  const data = JSON.parse(text);

  if (data.version !== 1 || data.key !== key || !Array.isArray(data.entries)) fail();
  const map = new Map(existing.map((e) => [e.id, e]));
  for (const { flow, index, id, at, kind, area, verdict, reason } of data.entries) {
    validateIdentity({ flow, index, id, at }, rounds);
    const r = rounds[flow][index];
    let entry = { flow, index, id, at, kind, area, verdict, reason };
    if (kind === "本地审查") {
      if (
        !reviewAreas(r).includes(area) ||
        !["退回", "通过", "补测"].includes(verdict) ||
        typeof reason !== "string" ||
        !reason.trim() ||
        reason.length > 500
      )
        fail();
    } else if (kind === "本地复测" && !r.run) {
      const checks = flows[flow].run(r.num);
      const status = checks.every((c) => c.pass) ? "测试通过" : "测试失败";
      if (verdict !== status || area !== "固定用例" || reason !== "") fail();
      entry = { ...entry, checks };
    } else fail();
    if (!map.has(id)) map.set(id, entry);
  }
  return [...map.values()].sort((a, b) => a.at - b.at);
}
function caseRows(checks) {
  return checks
    .map(
      (c) => `<div class="checkline">
   <b class="${c.pass ? "green" : "red"}">${c.pass ? "通过" : "失败"}</b>
   <div><strong>${esc(c.area)}</strong>　${esc(c.steps)}
    <div class="result"><span>预期　${esc(c.expected)}</span><span class="${c.pass ? "" : "red"}">实际　${esc(c.actual)}</span></div></div>
   </div>`,
    )
    .join("");
}
export function checksPanel(r, entries) {
  const recent = entries.filter((e) => e.flow === r.flow && e.index === r.index);
  const retest = recent.filter((e) => e.kind === "本地复测");
  return `<div class="checks">
 <div class="tools"><h3>${r.run ? "独立核查回放" : "固定样例测试"} · ${r.passed}/${r.checks.length} 通过</h3>
 ${r.run ? "" : button("run", icon("reset") + "复测本版", "secondary")}</div>
 <small>${r.run ? "取自该步骤的 node check.mjs 记录。" : "直接复算本版逻辑，保留试用区的临时输入。"}${retest.length ? ` 已追加 ${retest.length} 次复测。` : ""}</small>
 ${caseRows(retest.at(-1)?.checks ?? r.checks)}
 <div class="review-result"><b class="${r.verdict === "退回" ? "red" : "green"}">${r.run ? "历史核查" : "示例审查"} · ${r.verdict}</b><p>${esc(r.review)}</p><p>${esc(r.followUp)}</p></div></div>`;
}
export function reviewForm(r, draft) {
  return `<div class="review-form">
 <div class="tools"><h3>记录本轮审查 · ${flows[r.flow].name} / ${r.label}</h3>${button("cancel", icon("close"), "", `aria-label="关闭审查"`)}</div>
 <div class="review-fields"><label>位置 <select id="area">${reviewAreas(r)
   .map((a) => `<option ${(draft?.area ?? r.area) === a ? "selected" : ""}>${a}</option>`)
   .join("")}</select></label>
 <label>结论 <select id="verdict">${["退回", "补测", "通过"].map((v) => `<option ${draft?.verdict === v ? "selected" : ""}>${v}</option>`).join("")}</select></label></div>
 <textarea id="reason" maxlength="500" rows="3" aria-label="审查依据" placeholder="写下复现操作、预期和实际结果。请勿填写私密信息。">${esc(draft?.reason ?? "")}</textarea>
 <div class="tools"><small>仅加入本地记录，不参与正式签核。</small>${button("save", "加入记录", "primary")}</div>
 </div>`;
}

function tone(verdict) {
  if (verdict === "退回" || verdict === "测试失败") return "red";
  return verdict === "补测" ? "dim" : "green";
}
export function journal(state) {
  const { entries, local, filter, area, rounds, transfer, key } = state;
  const all = [...entries, ...local];
  const groups = rankedReturns(all);
  const shown = all.filter(
    (e) =>
      (!area || e.area === area) &&
      (filter === "全部" ||
        (filter === "有失败" && e.checks?.some((c) => !c.pass)) ||
        (filter === "本地" && e.id) ||
        filter === e.verdict),
  );
  return `<section class="journal">
 <div class="tools"><h1>测试与审查记录</h1>${button("transfer", icon("export") + "带走或接续记录", "secondary", `aria-expanded="${!!transfer}"`)}</div>
 <p class="dim">只按退回次数排序。同一次审查的多个失败用例计一次，重复复测另记。点击问题可筛选。</p>
 ${
   transfer
     ? `<section class="transfer"><h3>本地记录 · ${local.length} 条</h3><p>复制下框内容留存。下次运行同一文件时，粘贴记录并合并。相同编号只保留一次，示例和历史回执不变。</p>
 <textarea rows="4" id="portable" aria-label="本地记录 JSON">${esc(transfer.value ?? encode(local, key))}</textarea>
 <div class="tools">${button("select", "全选以复制", "secondary")}${button("restore", "合并记录", "primary")}</div></section>`
     : ""
 }
 <div class="groups">${groups.map(([name, count]) => button("group:" + name, `${esc(name)} <b>${count} 次</b>`, "", `aria-pressed="${area === name}"`)).join("")}</div>
 <div class="tools"><div class="switch">${["全部", "退回", "有失败", "本地"].map((s) => toggle("filter:" + s, s, s === filter)).join("")}</div>
 <small>${shown.length} 条 · 示例按轮次、历史按步骤、本地按记录时间</small></div>
 <div class="log">${
   shown
     .map((e) => {
       const r = rounds[e.flow][e.index],
         checks = e.checks ?? [];
       const passed = checks.filter((c) => c.pass).length;
       return `<article>
     <div class="who"><b>${flows[e.flow].name} · ${r.label}</b><small>${e.kind} ${e.id ? new Date(e.at).toLocaleString("zh-CN") : ""}</small></div>
     <div><b class="${tone(e.verdict)}">${e.verdict}</b> · ${esc(e.area)}
       <p>${esc(e.reason)}</p>${checks.length ? `<details><summary>查看步骤与结果 · ${passed}/${checks.length} 通过</summary>${caseRows(checks)}</details>` : ""}</div>
     <div class="actions">${!e.id && e.verdict === "退回" ? button(`replay:${e.flow}:${e.index}`, "复现退回", "secondary") : ""}
     ${button(`goto:${e.flow}:${e.index}`, "回到本轮" + icon("next"), "link")}</div>
   </article>`;
     })
     .join("") || "<p>没有匹配记录。</p>"
 }</div>
 <small>示例审查为教学情境。历史核查来自 R12.1 的隔离试点。本地记录只在本次运行保留，停止前请复制留存。</small></section>`;
}
