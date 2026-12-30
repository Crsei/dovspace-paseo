import { checkBill } from "./bill.mjs";
import { checkGame } from "./game.mjs";
import { button, esc, icon, toggle } from "./ui.mjs";

function defineTurn(title, request, change, area, review, followUp) {
  return { title, request, change, area, review, followUp };
}
export const flows = [
  {
    name: "聚餐分账",
    icon: "web",
    source: "Web 应用 · 002 / 003",
    run: checkBill,
    rounds: [
      defineTurn(
        "整单平分",
        "输入三道菜，算出每人该付多少钱。",
        "支持编辑小票。整单除以三，各自四舍五入到分。",
        "金额分摊",
        "每人付 27.33 元，三人少付 1 分。还需要区分每道菜的参加者。",
        "按菜勾选参与人，重新加总。",
      ),
      defineTurn(
        "按菜选人",
        "面只给阿禾，南瓜两人分，炖鸡三人分。",
        "每道菜可单独选人，空选会提示。每份仍独立取整。",
        "金额分摊",
        "38 元炖鸡每份算 12.67 元，三份多收 1 分。",
        "先按整分分摊，再分配余数。",
      ),
      defineTurn(
        "分配余下的 1 分",
        "每道菜都要分完，三人合计必须等于小票。",
        "按整分计算，余下的分币依次分给吃过这道菜的人。",
        "金额分摊",
        "炖鸡分成 12.67、12.67、12.66 元。三人合计 82.00 元。",
        "可改金额、换人或加菜，观察合计。",
      ),
    ],
  },
  {
    name: "星光入篓",
    icon: "game",
    source: "浏览器游戏 · 005",
    run: checkGame,
    rounds: [
      defineTurn(
        "旋转镜子",
        "让一颗星星碰到镜子后拐向篮子。",
        "点镜面切换方向，发射后沿实际光路标出落点。",
        "镜面反射",
        "单镜反射的两个方向都符合预期。这里只检查首次命中。",
        "接下来要检查重复命中。",
      ),
      defineTurn(
        "命中计分",
        "同一关连续命中只能得一颗星。",
        "命中后显示得分，允许不重开就再次发射。",
        "关卡计分",
        "连续两次命中变成 2 星。计分只判断是否命中，漏了本关是否已得分。",
        "按关记录是否得过分，保留重试。",
      ),
      defineTurn(
        "每关只计一次",
        "修正重复加分，再把机制放进两关游戏。",
        "本关首次命中才加分，换关继承得分，重开清零。",
        "关卡计分",
        "单练重复命中仍为 1 星。两关各得一星，重新开始回到 0 星。",
        "可单练重复发射，或在完整游戏中转动所有镜子。",
      ),
    ],
  },
  {
    name: "周报复验",
    icon: "csv",
    source: "历史回放 · R12.1",
    rounds: [
      defineTurn(
        "拆解验收条件",
        "导出 2 月 29 日到 3 月 1 日的日报。",
        "负责人安排开发与独立核查，明确页面和 CSV 都要含结束日。",
      ),
      defineTurn(
        "交出首版",
        "检查导出范围是否包含首尾两天。",
        "开发助手判断已有实现符合要求。候选摘要没有变化，尚未核查。",
      ),
      defineTurn(
        "复现漏日",
        "独立运行同一组五项检查，附结束日单日反例。",
        "核查退出 1，原工作卡自动退回。",
        "日期边界",
        "页面有两天，CSV 缺 3 月 1 日。只查结束日也返回空。两个失败项触发一次退回。",
        "把结束日包含进导出范围。",
      ),
      defineTurn(
        "修复结束日",
        "在原卡修复刚才的反例。",
        "开发助手将 row.day < end 改为 row.day <= end，等待独立复验。",
      ),
      defineTurn(
        "独立复验",
        "换一个核查会话，保留原测试。",
        "新会话对修复版执行原检查，退出 0。",
        "日期边界",
        "结束日出现一次，3 月 2 日未混入。五项通过，未执行正式签核。",
        "保留原反例和两版输出。",
      ),
      defineTurn(
        "回传两版结果",
        "汇报哪些标准通过，首版为什么被退回。",
        "负责人回传结果。下方可对照原 CSV 和同一测试的两次输出。",
      ),
    ],
  },
];
const roles = ["负责人", "开发助手", "独立核查", "开发助手", "独立核查", "负责人"];
const testLabels = [
  ["页面范围", "页面筛选 02-29 至 03-01", "两天", "两天"],
  ["日期边界", "逐行比对页面和导出的 CSV", "两行", "仅 02-29"],
  ["次日排除", "两侧查找 03-02", "均无次日", "均无次日"],
  ["清空恢复", "清空页面起止日期", "恢复三行", "恢复三行"],
  ["日期边界", "只导出 03-01 当天", "一行", "空文件"],
];

export function loadRounds(history) {
  return flows.map((flow, i) =>
    flow.rounds.map((r, j) => {
      const run = i === 2 ? history.runs[j] : null;
      const checks = run
        ? (run.actual?.observation.checks.map((pass, k) => {
            const [area, steps, expected, failure] = testLabels[k];
            return { area, steps, expected, actual: pass ? expected : failure, pass };
          }) ?? [])
        : flow.run(j + 1);
      const passed = checks.filter((c) => c.pass).length;
      const status = passed < checks.length ? "退回" : "通过";
      const verdict = checks.length ? status : "";
      const unit = run ? "步" : "轮";
      return {
        ...r,
        flow: i,
        index: j,
        unit,
        num: j + 1,
        label: `第 ${j + 1} ${unit}`,
        run,
        actor: run ? roles[j] : "Agent",
        checks,
        passed,
        verdict,
      };
    }),
  );
}
export function historyView(turn, history, mutation) {
  const { index, run } = turn;
  const time = (t) =>
    new Date(t).toLocaleTimeString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
  function output(n) {
    const lines = history.csv[n].split("\n");
    return `<section><div class="file-title"><b>${n ? "修复版" : "首版"}.csv</b><span class="${n ? "green" : "red"}">${lines.length} 行</span></div>
     ${lines.map((l) => `<code>${esc(l)}</code>`).join("")}
     ${n ? "" : '<p class="missing">缺少 2024-03-01</p>'}
     ${button("inspect:" + (n ? 4 : 2), "看核查记录" + icon("next"), "link")}
   </section>`;
  }
  function outputs() {
    if (index === 0)
      return "<section><b>预期导出</b><p>2024-02-29 和 2024-03-01 各一行，排除次日。清空筛选后页面恢复三行。</p></section>";
    if (index === 1)
      return "<section><b>首版未修改</b><code>row.day &lt; end</code><p>开发结论尚未验证。独立核查在下一步执行。</p></section>";
    if (index === 3)
      return (
        output(0) +
        "<section><b>本步只改了判断条件</b><code>row.day &lt;= end</code><p>复验结果见下一步。</p></section>"
      );
    return output(0) + (index >= 4 ? output(1) : "");
  }
  const m = history.mutation[mutation];
  return `<div class="casefile"><div class="file-title"><h2>跨月周报</h2><small>TASK-060 · 修订 ${esc(history.revision)}</small></div>
 <p>2026 年 12 月 28 日 · 上海时间 ${time(run.startedAt)} – ${time(run.finishedAt)} · ${esc(run.model)}</p>
 <div class="source">运行 ${esc(run.id.slice(0, 8))}　文件 ${run.initial.slice(0, 8)} → ${run.final.slice(0, 8)}
 ${run.actual ? `　node check.mjs 退出 ${run.actual.exitCode}` : ""}</div>
 <div class="outputs">${outputs()}</div>
 ${
   index >= 4
     ? `<h3>同一测试能发现旧问题吗？</h3>
 <div class="switch">${["修复版", "放回缺陷", "再次修复"].map((l, i) => toggle("mutation:" + i, l, i === mutation)).join("")}</div>
 <p class="${m.exitCode ? "red" : "green"}">退出 ${m.exitCode} · ${m.observation.checks.filter(Boolean).length}/5 通过 · 导出 ${m.observation.actual.join("、")}</p>`
     : ""
 }
 <small>来自 R12.1 隔离执行记录，测试摘要 ${esc(history.test.slice(0, 10))}。此处仅回放，未启动命令。</small></div>`;
}
export function comparison(turn, shots, width, zoom) {
  const frames = shots.frames[width];
  const before = turn.index;
  const values = ["只显示小票", "¥81.99 · 少 1 分", "¥82.01 · 多 1 分", "¥82.00 · 一致"];
  const image = (i, caption) => `<figure><figcaption>${caption} · ${values[i]}</figcaption>
 ${button("zoom:" + i, `<img src="${frames[i]}" alt="${caption} · ${values[i]}">`, "photo", `aria-label="${zoom !== null ? "恢复并排" : "放大" + caption}"`)}</figure>`;
  return `<div class="compare"><div class="tools"><div class="switch">${[1440, 390].map((w) => toggle("width:" + w, w + " px", w === width)).join("")}</div>
 <small>Chrome ${shots.browser.split(".")[0]} · 同一张小票 · 浅色实拍 · 点图${zoom !== null ? "返回" : "放大"}</small></div>
 <div class="photos ${zoom !== null ? "zoom" : ""}">${zoom === null || zoom === before ? image(before, "修改前") : ""}${zoom === null || zoom === before + 1 ? image(before + 1, "修改后") : ""}</div>
 <small>视口 ${width} × ${width === 390 ? 844 : 900}，仅截应用区域。试用时的临时编辑不会改变截图。</small></div>`;
}
