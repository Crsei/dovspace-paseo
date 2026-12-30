export function scope({ homeRows, homeRestrictions }, _, { picker, icon, button }) {
  const here = "home",
    project = "PRJ-001",
    past = "PRJ-002",
    live = new Set([project]),
    archived = new Set([past]);
  const init = () => ({ range: "here", mode: "past", outage: false, detail: false });
  const samples = [
    ["产品交付", "核对截止日期", "待答复", "产品"],
    ["产品交付", "修订首页布局", "执行中", "设计"],
    ["产品交付", "对照交付版本", "已完成", "复核"],
    ["团队协作", "排期看板更新", "待答复", "排期"],
    ["团队协作", "整理反馈", "执行中", "反馈"],
  ].map(([group, name, progress, badge], i) => ({
    group,
    name,
    progress,
    badge,
    workspaceId: i < 3 ? here : "second",
    projectId: project,
  }));
  function act(s, id, value) {
    if (id === "outage") return { ...s, outage: value };
    if (id === "detail") return { ...s, detail: !s.detail };
    const [k, v] = id.split("-");
    return { ...s, [k]: v };
  }
  function render(s) {
    const current = s.range === "here",
      external = !current && s.outage;
    const rows = homeRows(
      samples.filter((x) => !s.outage || x.workspaceId === here),
      here,
      current,
      live,
    );
    const connected = current ? "仅查询当前工作区。" : "两个来源均可用。";
    const hidden = { past: [past, past], active: [past, project], clear: [] }[s.mode].map(
      (projectId) => ({ canRead: false, projectId, source: "native" }),
    );
    const { denied, past: excluded } = homeRestrictions(hidden, here, live, archived, {});
    const total = rows.length,
      reply = rows.filter((x) => x.progress === "待答复").length;
    return `<div class="row"><b>会话范围</b>${picker(
      "range",
      s.range,
      [
        ["here", "当前工作区"],
        ["all", "全部授权范围"],
      ],
      "会话范围",
    )}</div>
   <div class="band stats" role="status">${[
     [total, "可见会话"],
     [reply, "需要答复"],
     [current ? 1 : 2, "订阅范围"],
     [denied, "当前受限"],
   ]
     .map(([n, k]) => `<div><b>${n}</b><span>${k}</span></div>`)
     .join("")}</div>
   <section class="paper inset">
   <div class="row"><b>受限记录</b>${picker(
     "mode",
     s.mode,
     [
       ["past", "归档 2 条"],
       ["active", "各 1 条"],
       ["clear", "无"],
     ],
     "记录分布",
   )}</div>
   <div class="row source"><label><input type="checkbox" data-do="outage" ${s.outage ? "checked" : ""}> 另一工作区的来源离线</label>${button("detail", "来源详情 " + icon(s.detail ? "up" : "down"), { kind: "quiet", active: s.detail })}</div>
   <div class="signal ${external || denied ? "warn" : ""}"><span></span><div>${external ? "团队协作 · 来源暂时不可用。" : ""}${denied ? " 当前有 " + denied + " 条会话只显示状态。" : ""}${!external && !denied ? connected : ""}${s.detail ? `<p>已排除归档项目的 ${excluded} 条受限会话。${current ? "已停止查询其他工作区。" : "订阅了两个工作区。"}</p>` : ""}</div></div>
   </section>
   <div class="row sub"><b>继续会话</b><span>${external ? "已连接的来源" : "当前选择"} · ${total} 条</span></div>
   <section class="paper">${rows.map((x) => `<div class="session"><i>${x.badge}</i><b>${x.name}</b><small>${x.group}</small><em>${x.progress}</em></div>`).join("")}</section>`;
  }
  return { init, act, render };
}
