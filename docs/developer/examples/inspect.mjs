// 从本地 PM 签出读取字段定义。无需网络、服务或登录。
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSON_SCHEMA, load } from "js-yaml";

const repo = resolve(
  process.env.PM_REPO ??
    fileURLToPath(new URL("../../../../project-management-agent-v4/", import.meta.url)),
);
const [kind, name] = process.argv.slice(2);

function findOperation(paths, id) {
  if (!id) return undefined;
  for (const [path, methods] of Object.entries(paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      if (operation.operationId === id) return { path, method: method.toUpperCase(), ...operation };
    }
  }
}

let result;
if (kind === "tool") {
  const { agentChatToolDefinitions } = await import(
    pathToFileURL(join(repo, "packages/application/src/agent-chat-tools.ts"))
  );
  result = agentChatToolDefinitions.find((item) => item.function.name === name)?.function;
} else if (kind === "api" || kind === "schema") {
  const spec = load(await readFile(join(repo, "docs/contracts/openapi.yaml"), "utf8"), {
    schema: JSON_SCHEMA,
  });
  if (kind === "schema") {
    if (Object.hasOwn(spec.components.schemas, name)) result = spec.components.schemas[name];
  } else {
    result = findOperation(spec.paths, name);
  }
}
if (!result) {
  console.error("未找到定义。用法为 node docs/developer/examples/inspect.mjs api|schema|tool NAME");
  process.exitCode = 1;
} else console.log(JSON.stringify(result, null, 2));
