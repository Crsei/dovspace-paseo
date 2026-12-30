import { button, icon, testCase, toggle } from "./ui.mjs";

// A fixed puzzle and its isolated lesson use the same optics, score and controls.
const lesson = { start: 2, basket: [3, 0], mirrors: [[3, 2, false]] };
const levels = [
  {
    start: 3,
    basket: [6, 1],
    mirrors: [
      [2, 3, false],
      [2, 1, false],
    ],
  },
  {
    start: 1,
    basket: [5, 0],
    mirrors: [
      [2, 1, true],
      [2, 3, true],
      [5, 3, false],
    ],
  },
];
export function createGame(round, isolated = true, level = 0, score = 0) {
  const board = isolated ? lesson : levels[level];
  const mirrors = board.mirrors.map(([x, y, slash]) => ({
    x,
    y,
    slash: (isolated && round > 1) || slash,
  }));
  return {
    round,
    isolated,
    level,
    score,
    mirrors,
    start: board.start,
    basket: board.basket,
    shots: 0,
    won: false,
    result: null,
  };
}
export function rotate(g, i) {
  g.mirrors[i].slash = !g.mirrors[i].slash;
  g.result = null;
}
function path(g) {
  let x = 0,
    y = g.start,
    dx = 1,
    dy = 0;
  const points = [[x, y]];
  for (let step = 0; step < 7 * 5 * 4; step++) {
    x += dx;
    y += dy;
    if (x < 0 || x >= 7 || y < 0 || y >= 5) break;
    if (g.basket[0] === x && g.basket[1] === y) return { hit: true, points: [...points, [x, y]] };
    const mirror = g.mirrors.find((m) => m.x === x && m.y === y);
    if (mirror) {
      points.push([x, y]);
      [dx, dy] = mirror.slash ? [-dy, -dx] : [dy, dx];
    }
  }
  return { hit: false, points: [...points, [x - dx * 0.5, y - dy * 0.5]] };
}
export function fire(g) {
  g.result = path(g);
  g.shots++;
  if (g.result.hit) {
    // Reproduce the double award in the second build.
    if (g.round === 2 || !g.won) g.score++;
    g.won = true;
  }
}
export function checkGame(round) {
  const g = createGame(round);
  if (round > 1) rotate(g, 0);
  fire(g);
  const checks = [
    testCase("镜面反射", "单镜朝右下，水平发射，检查出界后的得分", "0 星", g.score + " 星"),
  ];
  rotate(g, 0);
  fire(g);
  checks.push(
    testCase("镜面反射", "旋转镜子至右上方，重新发射", "入篓", g.result.hit ? "入篓" : "落空"),
  );
  if (round > 1) {
    fire(g);
    checks.push(testCase("关卡计分", "保持命中角度，同一关再发一次", "1 星", g.score + " 星"));
  }
  if (round === 3) {
    const first = createGame(round, false);
    rotate(first, 0);
    rotate(first, 1);
    fire(first);
    const last = createGame(round, false, 1, first.score);
    rotate(last, 0);
    rotate(last, 1);
    rotate(last, 2);
    fire(last);
    checks.push(
      testCase("关卡计分", "逐一旋转两关的全部镜子，各命中一次", "2 星", last.score + " 星"),
    );
    checks.push(
      testCase(
        "重新开始",
        "重新创建第一关，检查初始分数",
        "0 星",
        createGame(round, false).score + " 星",
      ),
    );
  }
  return checks;
}
const star = "M0 -20L6 -7L21 -5L10 5L13 20L0 13L-13 20L-10 5L-21 -5L-6 -7Z";
const point = ([x, y]) => [x * 80 + 40, y * 80 + 40];
function scene(g) {
  const trace = g.result?.points.map(point).join(" L");
  const dots = Array.from(
    { length: 85 },
    (_, i) =>
      `<circle fill="#fff" opacity="${(2 + (i % 6)) / 10}" cx="${(101 + i * 191) % 559}" cy="${(45 + i * i * 7) % 358}" r="${i % 5 ? 1 : 2}"/>`,
  ).join("");
  return `<svg class="sky" viewBox="0 0 560 400" role="img" aria-label="星星从左向右出发，目标在第 ${g.basket[0] + 1} 列第 ${g.basket[1] + 1} 行。">
 <defs>
 <linearGradient id="space" x2=".3" y2="1"><stop stop-color="#111932"/><stop offset=".6" stop-color="#303365"/><stop offset="1" stop-color="#ad7093"/></linearGradient>
 <linearGradient id="moon" x2=".3" y2=".9"><stop stop-color="#ffa284"/><stop offset="1" stop-color="#8b69ad"/></linearGradient>
 <pattern id="tiles" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M80 0H0V80" fill="none" stroke="#fff" opacity=".13"/></pattern>
 <radialGradient id="halo"><stop stop-color="#ffcb62" stop-opacity=".55"/><stop offset="1" stop-color="#ffae53" stop-opacity="0"/></radialGradient>
 </defs>
 <rect fill="url(#space)" width="560" height="400"/>${dots}
 <g transform="translate(92 64) rotate(-24)" opacity=".73"><circle r="33" fill="url(#moon)"/><path d="M-33-6C-105-4 -20 28 47 7Q78 0 33-5" fill="none" stroke="#f5beb7" stroke-width="5"/></g>
 <path d="M0 324L48 299L147 359L218 340L263 369L394 307L426 333L511 292L560 322V400H0Z" fill="#38345f"/>
 <path d="M0 345L112 379L198 360L257 387L423 366L479 346L560 361V400H0Z" fill="#161e40"/>
 <rect width="560" height="400" fill="url(#tiles)"/>
 <g transform="translate(${point(g.basket)})" stroke="#ffe5a7" stroke-width="3">
 <path d="M-25-4L-17 20H17L25-4Z" fill="#ce763e"/><path d="M-11-4L-7 20M0-4V20M11-4L7 20M-22 8H22" stroke="#ffbd5a"/>
 <rect x="-28" y="-11" width="56" height="8" rx="4" fill="#ffd362"/>
 </g>
 ${trace ? `<path d="M${trace}" fill="none" stroke="${g.result.hit ? "#ffd769" : "#ffaca7"}" stroke-width="4" stroke-dasharray="7 6"/>` : ""}
 <g transform="translate(40 ${g.start * 80 + 40})"><circle r="42" fill="url(#halo)"/>
 <path d="${star}" fill="#ffda64" stroke="#fff5c8" stroke-width="2"/><path d="M-5 -3v4M5 -3v4" stroke="#7d4920" stroke-width="3" stroke-linecap="round"/>
 <path d="M28 0h24m-8 -6l8 6-8 6" fill="none" stroke="#ffe397" stroke-width="3"/></g>
 ${trace ? `<g class="spark" transform="translate(${point(g.result.points.at(-1))})"><path d="${star}" fill="#fff49d" stroke="#ffdb57" stroke-width="2"/></g>` : ""}
 </svg>`;
}
function guide({ isolated, round, mirrors, level, score, result }) {
  if (!result) {
    if (!isolated) return "点镜子切换斜面，让星星依次经过所有镜子。";
    if (!mirrors[0].slash) return "转动镜面，让星星折向上方。";
    return round === 1 ? "已对准篮子，发射星星。" : "已对准篮子。连续发射两次，看同一关会加几分。";
  }
  if (!result.hit) return "落空了。顺着虚线，调整转错方向的镜子。";
  if (!isolated) return level === 1 ? "两关全部点亮！可以再玩一次。" : "接到了！试试下一关。";
  if (score > 1) return "同一关重复加分了，去测试里查看原因。";
  return round === 1 ? "已入篓。切换到第二轮检查连续命中。" : "已入篓。再发一次，检查分数。";
}
export function game(g) {
  const { round, isolated, won, level } = g;
  const feedback = guide(g);
  return `<div class="arcade">
 <div class="gamebar"><h2>${icon("star")} 星光入篓</h2>
 ${round === 3 ? `<div class="switch">${toggle("practice", "单练计分", isolated)}${toggle("full", "完整游戏", !isolated)}</div>` : `<span>单练 · ${round === 1 ? "反射" : "计分"}</span>`}</div>
 <div class="playfield"><div class="board">${scene(g)}
 ${g.mirrors.map(({ x, y, slash }, i) => button("rotate:" + i, "<i></i>", "mirror " + (slash ? "slash" : ""), `style="left:${(100 * x) / 7}%;top:${20 * y}%" aria-label="镜子 ${i + 1}，第 ${x + 1} 列第 ${y + 1} 行，${slash ? "右上" : "右下"}倾斜，点击旋转"`)).join("")}</div>
 <div class="pad"><div class="scores"><span>${isolated ? "练习场" : "第 " + (level + 1) + " / 2 关"}</span><strong data-score>${g.score} 星</strong></div>
 <div class="micro">发射 ${g.shots} 次</div><p aria-live="polite">${feedback}</p>
 ${button("fire", icon("star") + (g.shots ? "再发一次" : "发射星星"), "launch")}
 ${won && level === 0 && round === 3 ? button(isolated ? "full" : "level", isolated ? "挑战完整游戏" : "下一关", "advance") : ""}
 ${button("restart", icon("reset") + "重新开始", "restart")}
 </div></div></div>`;
}
export function animateShot(g, root) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const coords = g.result.points.map(point);
  let length = 0;
  const frames = coords.map(([x, y], i) => {
    if (i) length += Math.hypot(x - coords[i - 1][0], y - coords[i - 1][1]);
    return { transform: `translate(${x}px,${y}px)`, offset: length };
  });
  frames.forEach((f) => {
    f.offset /= length;
  });
  root.querySelector(".spark").animate(frames, { duration: length * 1.6, easing: "linear" });
}
