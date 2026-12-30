export const name = "astra-workbench.html";
export const title = "Astra 交付回放 · 聚餐分账、星光入篓与周报复验（示例）";
export function publication(versionId) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(versionId))
    throw new Error("Missing artifact version");
  return [
    "```pm-display markdown " + title,
    '<!--pm-layout {"primary":{"type":"LivePreview"},"secondary":[]}-->',
    "[打开三种工作流](pm-attachment:" + versionId + ")",
    "",
    "确认来源后选择「信任并运行此文件」。先找出 82 元账单多收的 1 分，再在游戏里连续发射两次。打开「审查记录」筛选重复退回，回到具体轮次。",
    "",
    "分账和游戏用教学对话与可运行版本。周报回放引用 R12.1 隔离试点，不是本任务的验收证据。复测和个人审查保存在本次运行中，停止前可复制留存。不会写入项目或签核。",
    "```",
  ].join("\n");
}
