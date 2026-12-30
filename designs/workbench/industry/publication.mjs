// Produces a pm-display body only. The caller supplies verified IDs after
// upload; this module neither reads credentials nor writes to a workspace.
import { headline } from "./catalog.mjs";
export function description(entry) {
  return entry.id
    ? entry.instruction
    : "先播放机械臂轨迹，点「最大偏差」检查误差，再用「调速试算」比较不同节拍。左上角「案例」或 / 可搜索并切换十个工作台。";
}
const details = [
  "用「分拣工位换型」串联夹爪、供电和轨迹。各工具可独立导入材料，联合评审只使用配套样例。计算留在浏览器内，不连接设备或交易账户。",
  "支持相对路径模块、UTF-8 文本、单个命令行参数和同步程序。esbuild 转译后，QuickJS 分别验证源目录与解压包中的输出。请在目标环境另做类型检查和集成测试。",
  "可按工件号筛选不匹配项，修改夹爪开口和工件尺寸，再导出批量结果与 DXF。间隙按夹持面矩形外包络计算，整机装配仍需复核。",
  "可导入自己的示波器记录，定位连续低压和曝光缺少照明的区段。拖动双游标复核局部统计，再导出波形与事件表。",
  "本机实测比较两种查找实现。导入项目的逐次耗时记录后，可按版本对照延迟、超时和失败样本，调整复测预算。",
  "可一起打开 TeX 和 BibTeX 文本。核对引用、公式和审稿批注，将区间极值算例写入原稿。预览使用 KaTeX，数学论证仍需人工复核。",
  "可载入路径和反馈，核对限值与工具中心偏差，导出轨迹和 Blender 脚本。调速试算采用一阶跟随模型，仅供离线比较。",
  "导入日线，比较信号形成和下一次开盘成交的时间，逐笔核对费用、拒单和回撤。结果只用于离线研究。",
  "按局部灰度差或基准图差异标记候选区域，逐件确认或手工修框后导出清单。结果需要人工复核。",
  "导入订单和路段时长，比较补货、等待和超窗。小规模线路可穷举，较多站点采用启发式搜索。按本地输入计算，不使用实时路况。",
  "可将本地视频与 SRT 或 WebVTT 关联，拆分字幕、调整入出点，导出字幕轨和时序报告。浏览器负责播放，原视频保持不变。",
];
// The reader uses pm-attachment to bind an immutable version. Its notes
// renderer allows relative links, so the download uses the same-origin
// gateway, with the current user's permissions checked on each GET.
export function downloadUrl(workspace, ref) {
  return `/pm-api/api/v1/workspaces/${encodeURIComponent(workspace)}/artifact-versions/${encodeURIComponent(ref)}/content`;
}
export function publication(entry, revision, file, links = [], { workspace, models = [] } = {}) {
  const projects = models.filter((model) => !entry.id || entry.id === model.id);
  const attachment = (name, ref, download) =>
    `[${name}](pm-attachment:${ref})${workspace ? `　[下载 ${download}](${downloadUrl(workspace, ref)})` : ""}`;
  const text = [
    "```pm-display markdown " + headline(entry.id),
    '<!--pm-layout {"primary":{"type":"LivePreview"},"secondary":[]}-->',
    attachment(entry.id ? "单页应用" : "十个案例合辑", file, "HTML"),
    "",
    description(entry),
    "",
    ...(projects.length
      ? [
          "**Blender 工程**",
          "",
          ...projects.map((m) => `- ${attachment(m.label, m.ref, m.name)}`),
          "",
          "预设工程保留初始工况。要带走当前修改，点「导出」保存 Python 脚本，在 Blender 文本编辑器打开，核对后按 Alt+P。",
          "",
        ]
      : []),
    details[entry.id],
    "",
    "在当前浏览器自动保存。点保存图标可命名节点、另存副本或清除本机存档。合辑与单页分别保存，重新打开后需重新关联原图和视频。点「导出」选择文件，在工作台确认保存即可。",
    "",
    ...links.map(({ title, url }) => `- [${title}](${url})`),
    "",
    `任务源修订 ${revision.slice(0, 12)} · 文件摘要 ${entry.sha256.slice(0, 12)} · 内含示例材料，正式验收另行进行。`,
    "```",
  ];
  return text.join("\n");
}
export function workbenchUrl(workspace, project, task, comment) {
  const query = new URLSearchParams({
    view: "recent",
    task,
    display: comment.id,
    version: String(comment.version),
    section: "live",
  });
  return `/pm/${workspace}/projects/${project}/workbench?${query}`;
}
