export function dates(_, rows, { picker, button, icon }) {
  const start = "2026-02-28",
    end = "2026-03-01";
  const init = () => ({ from: start, to: end, zone: "Asia/Shanghai", extra: false });
  function act(s, id, value) {
    if (id === "first") return { ...s, from: start, to: start };
    if (id === "both") return { ...s, from: start, to: end };
    if (id === "last") return { ...s, from: end, to: end };
    if (id === "source") return { ...s, extra: !s.extra };
    if (id.startsWith("zone-")) return { ...s, zone: id.slice(5) };
    return { ...s, [id]: value };
  }
  function render(s) {
    const fmt = new Intl.DateTimeFormat("sv-SE", {
      timeZone: s.zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    const valid = s.from && s.to && s.from <= s.to;
    const all = rows.map((r) => {
      const stamp = fmt.format(new Date(r.utc)),
        day = stamp.slice(0, 10);
      const included = valid && day >= s.from && day <= s.to;
      return {
        ...r,
        day,
        time: stamp.slice(-8),
        included,
        outcome: included ? "纳入" : "排除",
        ok: day === r.date && included === r.expected,
      };
    });
    const same = s.from === start && s.to === end && s.zone === "Asia/Shanghai";
    const count = all.filter((r) => r.included).length;
    const input = (k, name) =>
      `<label>${name}<input type="date" data-do="${k}" value="${s[k]}" min="2026-01-01" max="2026-12-31"></label>`;
    return `<div class="row"><div class="dates">${input("from", "开始日期")}${input("to", "结束日期")}</div>
    ${picker(
      "zone",
      s.zone,
      [
        ["Asia/Shanghai", "上海"],
        ["UTC", "UTC"],
      ],
      "时区",
    )}</div>
    <div class="presets">${button("first", "仅 2 月 28 日")}${button("both", "跨月两天")}${button("last", "仅 3 月 1 日")}</div>
    ${valid ? `<section class="band" role="status"><div><b>${count}</b> / ${all.length} 条纳入 <small>含首尾日期</small></div><strong>${same ? "与原报告一致 " + all.filter((r) => r.ok).length + "/4" : "自定义试算"}</strong></section>` : '<p class="warning" role="alert">请填写完整日期，结束日期不能早于开始日期。</p>'}
    <section class="paper"><div class="tr th"><span>UTC 原始时间</span><span>${s.zone === "UTC" ? "UTC" : "上海时间"}</span><span>筛选</span></div>
    ${all.map((r) => `<div class="tr sample ${r.included ? "included" : ""}"><time>${r.utc.slice(5, 10)} <span>${r.utc.slice(11, 19)}</span></time><time>${r.day.slice(5)} <span>${r.time}</span></time><em>${valid ? r.outcome : "—"}</em></div>`).join("")}</section>
    <div class="row bottom"><span>${s.zone === "UTC" ? "切换时区后，同一个时间点可能落在前一天。" : "边界相差一秒，试试切换到 UTC。"}</span>${button("source", icon("history") + "原始判定", { active: s.extra })}</div>
    ${s.extra ? `<section class="paper inset">原报告 · 上海 2026-02-28 至 03-01<p>${rows.map((r) => (r.expected ? "纳入" : "排除")).join("　/　")}</p></section>` : ""}`;
  }
  return { init, act, render };
}
