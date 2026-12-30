import { button, esc, icon, testCase } from "./ui.mjs";

const people = ["阿青", "小夏", "阿禾"];
const all = [0, 1, 2];
export const sample = () => [
  { name: "菌菇炖鸡", price: "38.00", who: [0, 1, 2] },
  { name: "松子南瓜", price: "26.00", who: [0, 1] },
  { name: "葱油拌面", price: "18.00", who: [2] },
];
const money = (n) => "¥" + (n / 100).toFixed(2);
function cents(value) {
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(value)) return 0;
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export function split(rows, round) {
  const parts = [0, 0, 0];
  const total = rows.reduce((s, row) => s + cents(row.price), 0);
  const invalid = rows.findIndex(
    (row) => !row.name.trim() || !cents(row.price) || (round > 1 && !row.who.length),
  );
  if (invalid >= 0) return { invalid };
  // The first two teaching versions intentionally preserve their original rounding errors.
  function share(price, who) {
    const count = who.length;
    who.forEach((person, i) => {
      parts[person] +=
        round < 3
          ? Math.round(price / count)
          : Math.floor(price / count) + Number(i < price % count);
    });
  }
  if (round === 1) share(total, all);
  else for (const row of rows) share(cents(row.price), row.who);
  const sum = parts.reduce((s, v) => s + v, 0);
  return { total, parts, sum, delta: sum - total };
}
export function checkBill(round) {
  const rows = sample(),
    s = split(rows, round);
  const checks = [
    testCase("小票录入", "输入 38、26、18 元，合计三道菜", "¥82.00", money(s.total)),
    testCase(
      "金额分摊",
      round === 1
        ? "将整单平分给三人，再加总个人金额"
        : "炖鸡三人分，南瓜前两人分，面归阿禾，再加总",
      "¥82.00",
      money(s.sum),
    ),
  ];
  if (round > 1) {
    rows[0].who = [];
    checks.push(
      testCase(
        "小票录入",
        "取消炖鸡的所有用餐人",
        "提示第 1 行",
        split(rows, round).invalid === 0 ? "提示第 1 行" : "仍可结算",
      ),
    );
    if (round === 3)
      checks.push(
        testCase(
          "金额分摊",
          "只留 0.01 元，共三人，按姓名显示顺序分余数",
          "1 / 0 / 0 分",
          split([{ ...rows[0], price: "0.01", who: all }], round).parts.join(" / ") + " 分",
        ),
      );
  }
  return checks;
}
export function receiptPanel(rows, round) {
  const { invalid, parts, sum, delta, total } = split(rows, round);
  if (invalid !== undefined)
    return `<p role="alert" class="issue">请检查第 ${invalid + 1} 道菜。填写菜名、0.01 到 99999.99 元的金额并至少选一人。</p>`;
  const status = delta
    ? `合计${delta > 0 ? "多收" : "少收"} ${Math.abs(delta)} 分`
    : "合计与小票一致";
  return `<div class="price-line"><b>小票总额</b><strong>${money(total)}</strong></div>
 <div class="bar" aria-hidden="true">${parts.map((amount, i) => `<i class="p${i}" style="flex:${amount}"></i>`).join("")}</div>
 ${people.map((name, i) => `<div class="share"><i class="p${i}"></i>${name}<b>${money(parts[i])}</b></div>`).join("")}
 <div class="price-line total"><span>三人合计</span><b data-sum>${money(sum)}</b></div>
 <div class="balance ${delta ? "issue" : ""}">${icon(delta ? "close" : "check")}${status}</div>
 ${round === 3 ? "<small>余下的分币按参加者的显示顺序分配。</small>" : ""}
 <details class="settle"><summary>查看分账单</summary><p>${rows.map((r) => `${esc(r.name)} · ${money(cents(r.price))} · ${(round === 1 ? all : r.who).map((i) => people[i]).join("、")}`).join("<br>")}</p>
 ${parts.map((n, i) => people[i] + " " + money(n)).join("　")}</details>`;
}
const stamp = `<svg width="58" height="49" viewBox="0 0 68 56" fill="none" aria-hidden="true">
<circle cx="33" cy="29" r="25" fill="#ffcb69"/><path d="M7 28Q9 43 26 47L25 51H43L42 47Q58 43 61 28Z" fill="#fa6947" stroke="#34342c" stroke-width="2"/>
<path d="M12 27q7-13 13-6q4-10 9-1q10-6 14 2q7-2 9 5ZM36 26L60 5M41 26L65 12" fill="#fff7e8" stroke="#34342c" stroke-width="2" stroke-linecap="round"/><path d="M22 37q11 12 22 0" stroke="white" stroke-width="2"/></svg>`;
export function bill(rows, round) {
  return `<div class="restaurant">
 <div class="shop">${stamp}<div><h2>小满食堂</h2><span>午餐小票　/　${["仅看账单", "三人平分", "按菜分账", "按菜分账"][round]}</span></div>
 ${round ? button("b-reset", icon("reset") + "恢复示例", "light") : ""}</div>
 <div class="paper"><div class="dishes"><div class="dish labels"><span>菜品</span><span>金额 / 元</span>${round > 1 ? "<span>谁吃了这道菜</span>" : ""}</div>
 ${rows
   .map(
     (r, i) => `<div class="dish">
 ${
   round
     ? `<input data-row="${i}" data-key="name" aria-label="菜名 ${i + 1}" maxlength="18" value="${esc(r.name)}">
 <input data-row="${i}" data-key="price" maxlength="8" inputmode="decimal" aria-label="金额 ${i + 1}" value="${esc(r.price)}">`
     : `<b>${r.name}</b><b>${r.price}</b>`
 }
 ${round > 1 ? `<div class="eaters">${people.map((p, j) => button(`person:${i}:${j}`, p, "p" + j, `aria-pressed="${r.who.includes(j)}" aria-label="第 ${i + 1} 道菜 ${p}"`)).join("")}</div>` : ""}
 ${round ? button("remove:" + i, icon("close"), "remove", `aria-label="删除第 ${i + 1} 道菜" ${rows.length === 1 ? "disabled" : ""}`) : ""}
 </div>`,
   )
   .join("")}
 ${round ? button("b-add", icon("add") + "添加菜品", "light", rows.length >= 12 ? "disabled" : "") : ""}
 </div><div class="split" aria-live="polite">${round ? receiptPanel(rows, round) : "小票总额　¥82.00"}</div></div></div>`;
}
