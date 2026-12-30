// Public case metadata. No project identities or operator-specific paths are embedded.
export const fields = {
  1: [
    "代码构建",
    "TypeScript 编译与安装复验",
    "定位问题",
    "M3 7l9-5 9 5v10l-9 5-9-5Z M3 7l9 5 9-5M12 12v10M7.5 4.5l9 5",
  ],
  2: [
    "机械设计",
    "夹爪选型与公差分析",
    "比较方案",
    "M3 4h18v4H3zM5 8v10h4v-4H8V8M19 8v10h-4v-4h1V8M12 12v10",
  ],
  3: ["电子设计", "波形测量与事件定位", "定位问题", "M2 12h5l3-9 4 18 3-9h5M3 6h2m14 12h2"],
  4: [
    "系统性能",
    "耗时分析与版本对照",
    "定位问题",
    "M4 18a10 10 0 1 1 16 0H4M12 14l5-6M6 13h1m10 0h1m-6-7v1",
  ],
  5: [
    "数学论文",
    "LaTeX 审校与极值算例",
    "核对依据",
    "M3 5q4-2 9 1 5-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14M6 9l3 1m-3 3 3 1m6-4 3-1m-3 5 3-1",
  ],
  6: [
    "运动控制",
    "轨迹回放与调速试算",
    "回放与批注",
    "M3 21h9M6 21v-4l2-5m3-3 4-4m1 2 3 5M16 14l3-2 3 2m-5 2 2 2 2-2M5 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0M13 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  ],
  7: ["金融量化", "日线回测与成交复盘", "核对依据", "M3 4v16h18M6 14l5-5 3 4 7-8M16 5h5v5"],
  8: [
    "视觉质检",
    "图像批检与缺陷复核",
    "比较方案",
    "M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M10 12l2 2 3-4",
  ],
  9: [
    "物流配送",
    "线路优化与时间窗",
    "比较方案",
    "M6 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6M18 22a3 3 0 1 0 0-6 3 3 0 1 0 0 6M9 5h7a3.5 3.5 0 0 1 0 7H8a3.5 3.5 0 0 0 0 7h7",
  ],
  10: [
    "影视动效",
    "视频字幕与时间轴",
    "回放与批注",
    "M3 4h18v16H3zM7 4v16M17 4v16M3 9h4m10 0h4M3 15h4m10 0h4M10 9l4 3-4 3Z",
  ],
};
export const ids = Object.keys(fields).map(Number);
export const filename = (id) =>
  id ? `workbench-r${String(id).padStart(2, "0")}.html` : "index.html";
export const field = (id) => fields[id]?.[0] ?? "行业工作台";
export const headline = (id) =>
  id ? `R${id} · ${field(id)}｜${fields[id][1]}` : "行业工作台 · 十个交互案例与工位联合评审";
export function html(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
