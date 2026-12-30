import type { PmClient } from "@getpaseo/pm-integration";

// 这是正文分页所用的字段子集。审阅和派发还需检查简报的来源、缺口及截断标记。
interface BriefPage {
  task: {
    workspaceId: string;
    projectId: string;
    taskId: string;
    revision: string;
    body: string;
    bodyOffset: number;
    nextBodyOffset: number | null;
  };
}

export async function readTaskBody(
  client: PmClient,
  workspaceId: string,
  projectId: string,
  taskId: string,
  revision: string,
  bodyLimit = 48000,
) {
  let bodyOffset = 0;
  const parts: string[] = [];
  for (;;) {
    const { task } = await client.request<BriefPage>("taskBrief", {
      path: { workspaceId, projectId, taskId },
      query: { revision, stage: "review", bodyOffset, bodyLimit },
    });
    if (
      task.workspaceId !== workspaceId ||
      task.projectId !== projectId ||
      task.taskId !== taskId ||
      task.revision !== revision ||
      task.bodyOffset !== bodyOffset ||
      typeof task.body !== "string"
    )
      throw new Error("简报目标、修订或分页内容有误");
    parts.push(task.body);
    if (task.nextBodyOffset === null) return parts.join("");
    if (!Number.isSafeInteger(task.nextBodyOffset) || task.nextBodyOffset <= bodyOffset)
      throw new Error("分页没有前进");
    bodyOffset = task.nextBodyOffset;
  }
}
