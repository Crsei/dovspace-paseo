export function layout(
  { initialHome, fitPanels, move, resize, titles, kinds },
  _,
  { button, icon },
) {
  const init = () => ({
    draft: initialHome(),
    saved: initialHome(),
    undo: null,
    msg: "试试把项目进度移到第一行，仅在这里生效。",
  });
  const names = (k) => titles[k][0];
  const samples = {
    inbox: "<strong>2</strong> 条待答复　 <strong>1</strong> 项待复核",
    sessions: '<span class="dot"></span> 首页改版　<span class="muted">执行中</span>',
    projects:
      '<div class="row"><b>工作台优化</b><b>75%</b></div><div class="meter"><i style="width:75%"></i></div>',
    tasks: '<span class="box"></span> 核对日期边界',
    deadlines: "<b>03 / 01</b>　交付复核",
    activity: "已更新 · 交付体验",
    stats: "<strong>4</strong> 个项目　<strong>12</strong> 项任务",
  };
  function act(s, id, value) {
    const { draft, saved } = s;
    const items = draft.panels;
    const update = (next, msg) => ({ ...s, draft: next, msg });
    if (id === "apply")
      return { ...s, saved: draft, undo: saved, msg: "已应用到本次体验。可以重载或撤销。" };
    if (id === "cancel" || id === "reload")
      return update(saved, id === "cancel" ? "已放弃未应用的编辑。" : "已重载本次应用的布局。");
    if (id === "undo" && s.undo)
      return { saved: s.undo, draft: s.undo, undo: null, msg: "已回到上次应用前的布局。" };
    if (id === "default") return update(initialHome(), "已预览默认布局，应用后生效。");
    if (id === "move") {
      const [from, to] = value.map((x) => items.findIndex((p) => p.kind === x));
      return update(move(draft, from, to), "已移动组件。");
    }
    const [cmd, kind] = id.split("-"),
      i = items.findIndex((p) => p.kind === kind),
      label = names(kind);
    if (cmd === "add" && i < 0)
      return update({ ...draft, panels: [...items, { kind, width: 6 }] }, "已添加" + label);
    if (cmd === "hide" && items.length > 1)
      return update(
        { ...draft, panels: items.filter((p) => p.kind !== kind) },
        "已隐藏" + label + "，可从组件栏加回。",
      );
    if (cmd === "width")
      return update(resize(draft, i, Number(value)), "已调整桌面宽度，窄屏保持单列。");
    if (cmd === "first") return update(move(draft, i, 0), label + "已置顶。");
    return update(move(draft, i, cmd === "up" ? i - 1 : i + 1), "已移动" + label);
  }
  function render(s) {
    const panels = s.draft.panels,
      widths = fitPanels(panels),
      changed = JSON.stringify(s.draft) !== JSON.stringify(s.saved);
    const hidden = kinds.filter((k) => !panels.some((p) => p.kind === k));
    const label = { 5: "窄", 6: "半宽", 7: "宽", 12: "整行" };
    const at = panels.findIndex((p) => p.kind === "projects");
    return `<div class="row toolbar"><b>${changed ? "预览中" : "当前布局"} · ${panels.length} 项</b>
     <div class="buttons">${button("undo", "撤销", { disabled: !s.undo })}${button("cancel", "取消", { disabled: !changed })}${button("apply", icon("check") + "应用布局", { kind: "primary", disabled: !changed })}</div></div>
     <div class="tip"><span role="status">${s.msg}</span>${at > 0 ? button("first-projects", "进度置顶", { kind: "link" }) : ""}</div>
     ${hidden.length ? `<div class="buttons restore">${hidden.map((k) => button("add-" + k, icon("plus") + names(k))).join("")}</div>` : ""}
     <div class="tiles">${panels
       .map(({ kind: k }, i) => {
         const action = (id, name, disabled) =>
           button(id + "-" + k, icon(id === "hide" ? "remove" : id, 15), {
             kind: "quiet",
             label: name + " · " + names(k),
             disabled,
           });
         return `<article class="paper tile ${k}" data-tile="${k}" draggable="true" style="--span:${widths[i]}">
       <div class="row"><b>${icon("hold")}${names(k)}</b><div class="buttons">${action("up", "上移", !i)}${action("down", "下移", i === panels.length - 1)}${action("hide", "隐藏", panels.length === 1)}</div></div>
       <div class="summary">${samples[k]}</div>
       <label>桌面宽度 <select aria-label="桌面宽度 · ${names(k)}" data-do="width-${k}">${[5, 6, 7, 12].map((n) => `<option value="${n}" ${n === widths[i] ? "selected" : ""}>${label[n]} · ${n}/12</option>`).join("")}</select></label></article>`;
       })
       .join("")}</div>
     <div class="buttons bottom">${button("default", "恢复默认")}${button("reload", icon("history") + "重载布局")}</div>`;
  }
  return { init, act, render };
}
