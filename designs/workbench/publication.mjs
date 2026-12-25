export const name = "workbench-delivery-demo.html";
export const title = "Workbench 交付体验 · 8 个交互示例（演示）";
export function publication(versionId) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(versionId))
    throw new Error("An artifact version is required");
  return [
    "```pm-display markdown " + title,
    '<!--pm-layout {"primary":{"type":"LivePreview"},"secondary":[]}-->',
    "[打开交付体验](pm-attachment:" + versionId + ")",
    "",
    "确认来源后选择「信任并运行此文件」。从跨月周报切换初版和修正版，点「边界复测」运行用例，也可在「Agent 生成」修改任务和材料。全屏查看更方便。",
    "",
    "项目截图与冷开样本来自 12 月 25 日隔离环境。周报、接口与协作使用演练数据，生成规则在本地执行。操作不联网、不写回任务，不构成正式验收。",
    "```",
  ].join("\n");
}
