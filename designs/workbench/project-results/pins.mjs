export function pins({ resolvePin, putPin }, sample, { button, icon, picker }) {
  const { a, b, history, pin } = sample;
  function init() {
    let board = putPin({ scope: "current", panels: [] }, { ...pin, version: "latest" });
    board = putPin(board, pin);
    return { board, head: "2", access: "read", other: true, seen: { first: 1, latest: 1 } };
  }
  function act(s, id, value) {
    if (id === "other") return { ...s, other: value };
    if (id.startsWith("step-")) {
      const [, k, page] = id.split("-");
      return { ...s, seen: { ...s.seen, [k]: Number(page) } };
    }
    const [k, v] = id.split("-");
    return { ...s, [k]: v, seen: {} };
  }
  function render(s) {
    const head = Number(s.head),
      rev = history[head - 1];
    const main = {
      ...a,
      content: rev.content,
      version: rev.version,
      deletedAt: s.access === "remove" ? "2026-03-02" : null,
    };
    const list = s.other ? [b] : [];
    if (s.access !== "revoke") list.push(main);
    const rows = s.access === "missing" ? [] : history.slice(0, head);
    let message = "发布 A 不可用，两张卡都停止显示内容。";
    if (s.access === "missing")
      message = head === 1 ? "当前正是初版，无需额外读取历史。" : "历史不完整时只能读取当前版本。";
    if (s.access === "read")
      message =
        head === 1
          ? "两张卡都指向初版，切换到 v2 观察变化。"
          : "固定版保留原来的两步，跟随版增加了 3 月 1 日的复核。";
    function tile(p) {
      const chosen = resolvePin(p, a.workspaceId, list, rows);
      const fixed = p.version !== "latest",
        name = fixed ? "固定 v1" : "跟随更新",
        key = fixed ? "first" : "latest";
      const steps = chosen?.layout.primary.steps;
      const index = s.seen[key] || 0;
      const tip =
        { missing: "暂时读不到历史版本", remove: "原发布已删除" }[s.access] ?? "原发布不可读";
      return `<article class="paper pin-card" data-pin="${key}"><div class="row pin-head"><b>${icon(fixed ? "pin" : "history")}${name}</b><em>${chosen ? "v" + chosen.comment.version : "不可用"}</em></div>
      ${
        chosen
          ? `<h2>${chosen.title}</h2><div class="progress">${steps.map((_, i) => `<span class="${i <= index ? "lit" : ""}"></span>`).join("")}</div>
      <div class="step"><small>步骤 ${index + 1} / ${steps.length}</small><strong>${steps[index].action}</strong><p>${steps[index].expected}</p></div>
      <div class="buttons">${button("step-" + key + "-" + (index - 1), "上一步", { disabled: !index })}${button("step-" + key + "-" + ((index + 1) % steps.length), index + 1 === steps.length ? "回到开头" : "下一步", { kind: "primary" })}</div>`
          : `<div class="gap"><b>${tip}</b><p>已清除卡片内容。恢复来源后重新读取。</p></div>`
      }</article>`;
    }
    return `<div class="row"><b>工作台样本 A</b>${picker(
      "head",
      s.head,
      [
        ["1", "初版 v1"],
        ["2", "更新到 v2"],
      ],
      "源版本",
    )}</div>
    <div class="row source">${picker(
      "access",
      s.access,
      [
        ["read", "可读"],
        ["missing", "缺历史"],
        ["revoke", "模拟撤权"],
        ["remove", "模拟删除"],
      ],
      "来源状态",
    )}
    <label><input type="checkbox" data-do="other" ${s.other ? "checked" : ""}>加入同名发布 B</label></div>
    <div class="pair">${s.board.panels.map(tile).join("")}</div>
    <div class="tip" role="status">${message}${s.other ? " 同名 B 未被选用。" : ""}</div>`;
  }
  return { init, act, render };
}
