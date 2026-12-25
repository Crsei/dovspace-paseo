// Build the local reference from a trusted PM checkout without starting a service.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSON_SCHEMA, load } from "js-yaml";
import { format } from "oxfmt";
import { checkGuides } from "./check-developer-guides.mjs";
import {
  PM_CONTRACT,
  PM_OPERATIONS,
} from "../../packages/pm-integration/src/generated/operations.gen.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const repo = path.resolve(process.env.PM_REPO ?? path.join(root, "../project-management-agent-v4"));
const docs = path.join(root, "docs/developer");
const source = (name) => import(pathToFileURL(path.join(repo, name)));
const check = process.argv[2] === "--check";
if (process.argv.length !== (check ? 3 : 2))
  throw new Error("Usage: sync-developer-docs.mjs [--check]");

const code = (value) => "`" + value + "`";
const title = (label, guide) =>
  `# ${label}\n\n[返回指南](../${guide}.md) · 由 ${code("npm run pm:docs:sync")} 生成，请在来源处修改。\n\n`;

function pmOperations(document) {
  let out = title("PM HTTP 操作索引", "pm-api");
  out += `OpenAPI ${document.openapi} · ${Object.keys(document.paths).length} 条路径 · ${PM_OPERATIONS.length} 个操作。按 operationId 搜索。路径占位符需替换，查询及请求头参数后缀 ? 表示可选。JSON 表示内联结构，详细字段见 ${code("PM/docs/contracts/openapi.yaml")}。认证栏只描述契约声明，具体权限按当前目标核对。\n\n`;
  const auth = {
    session: "PM 会话",
    public: "未声明",
    automation: "自动化令牌",
    service: "信号签名",
  };
  const media = (ref, type) => ref ?? (type === "application/json" ? "JSON" : type);
  const groups = Map.groupBy(
    PM_OPERATIONS,
    (op) => op.path.split("/{workspaceId}/")[1]?.split("/")[0] ?? "服务与账号",
  );
  for (const [group, ops] of groups) {
    out += "\n## " + group + "\n\n";
    for (const op of ops) {
      const spec = document.paths[op.path][op.method.toLowerCase()];
      if (spec.operationId !== op.id) throw new Error("Mismatched operation " + op.id);
      const fields = (spec.parameters ?? [])
        .filter((p) => p.in !== "path")
        .map((p) => (p.in === "header" ? "header " : "") + p.name + (p.required ? "" : "?"));
      const statuses = Object.keys(spec.responses).join(" / ");
      const detail = [
        auth[op.auth] ?? op.security.join(" / "),
        fields.length && "参数 " + code(fields.join(", ")),
        op.requestType && "请求 " + code(media(op.request, op.requestType)),
        op.successType && "成功 " + code(media(op.success, op.successType)),
        statuses,
      ].filter(Boolean);
      out += `- ${code(op.id)} · ${code(op.method + " " + op.path)}\n  - ${detail.join(" · ")}\n`;
    }
  }
  return out;
}

function agentRoutes(routes) {
  const groups = Map.groupBy(routes, (route) => route.split("/")[2]);
  let out = title("Agent HTTP 路由索引", "agent-api");
  out += `来自 ${code("PM/apps/server/agent/src/app.ts")} 的 ${routes.length} 个方法与路径组合。按服务直连路径列出，经过 PM 网关时在前面加 ${code("/agent")}。用实际值替换冒号参数。排除中间件、内部接口、独立的 MCP 和 OAuth 路径及 WebSocket 升级。\n`;
  for (const group of [...groups.keys()].sort()) {
    out += "\n## " + group + "\n\n```http\n" + groups.get(group).join("\n") + "\n```\n";
  }
  return out;
}

function pmTools({ AGENT_CHAT_TOOL_REGISTRY: tools, agentChatToolDefinitions }) {
  const schemas = new Map(
    agentChatToolDefinitions.map(({ function: fn }) => [
      fn.name,
      fn.parameters.properties.arguments,
    ]),
  );
  const scopes = { project: "项目", workspace: "工作区", "workspace-admin": "工作区管理" };
  let out = title("PM 工具索引", "capability-mapping");
  out += `静态注册表共有 ${tools.length} 个工具。按范围和名称排序。每行依次列出读写标记、声明的能力和 ${code("arguments")} 字段。? 表示可省略，可空字段仍可能必填。用 ${code("pnpm run pm plugin tools")} 查询当前身份实际可用的工具。\n`;
  for (const [scope, rows] of Map.groupBy(tools, (t) => t.scope)) {
    out += "\n## " + (scopes[scope] ?? scope) + "\n\n";
    for (const tool of rows.sort((a, b) => a.name.localeCompare(b.name, "en"))) {
      const args = schemas.get(tool.name);
      const keys = Object.keys(args.properties).map(
        (name) => name + (args.required?.includes(name) ? "" : "?"),
      );
      const values = [
        code(tool.name),
        tool.write ? "写" : "读",
        tool.capabilities.join(" + ") || "无静态要求",
        code(keys.join(", ") || "{}"),
      ];
      out += "- " + values.join(" · ") + "\n";
    }
  }
  return out;
}

function skills(catalog) {
  let out = title("Skill 来源与版本", "skills");
  out += `以下为 PM 分发目录中的 ${catalog.length} 份原始说明。版本列为原始文件的 SHA-256。用完整摘要核对来源。\n`;
  for (const { id, sourcePath, description, sha256 } of catalog) {
    out += `\n## ${id}\n\n${description}\n\n- 来源 ${code("PM/" + sourcePath)}\n- 版本 ${code(sha256)}\n`;
  }
  return out;
}

// Preserve the actual syntax and warnings. A renamed section requires reviewing its guide.
function cli() {
  let help = execFileSync(
    process.execPath,
    [path.join(repo, "packages/pm-cli/index.ts"), "--help"],
    { cwd: repo, encoding: "utf8", env: { PATH: process.env.PATH }, timeout: 30000 },
  ).replaceAll("\r\n", "\n");
  const sections = [
    ["Usage:", "登录、插件、任务与 Markdown 核心"],
    ["Project delivery (", "简报、进度与成果"],
    ["  comment list ", "评论、变更、通知与事件"],
    ["Administration (", "账号、工作区、组织与成员"],
    ["  sources list", "文档来源、文件与附件"],
    ["Project knowledge (", "项目知识"],
    ["  notes list", "个人记录、会议与看板"],
    ["Planning and independent delivery (", "规划、交付与审核"],
    ["automation capabilities ", "自动化"],
    ["Integration management (", "集成"],
    ["Agent service connection (", "Agent 连接"],
    ["  agent folder list", "执行目录、会话与消息"],
    ["Agent Provider commands (", "Provider 管理"],
    ["Agent extension management (", "MCP 与 Skill 管理"],
    ["  agent files list", "文件、Git、终端与运行时"],
    ["  pm agent delivery list", "代码交付、工作流与预览"],
    ["  agent evaluation status", "评估"],
  ];
  let out = title("PM 与 Agent CLI 参数索引", "cli");
  out +=
    "按命令族保留当前 " +
    code("pnpm run pm --help") +
    " 原文。行首的 " +
    code("pm") +
    " 代表 " +
    code("pnpm run pm") +
    "，省略前缀的子命令也需接在它后面。方括号表示可选项，竖线分隔互斥选择。\n";
  for (const [i, [prefix, label]] of sections.entries()) {
    if (!help.includes("\n" + prefix)) throw new Error("Review CLI help section " + label);
    const end = i + 1 === sections.length ? help.length : help.indexOf("\n" + sections[i + 1][0]);
    if (end < 0) throw new Error("Review CLI help after " + label);
    out += "\n## " + label + "\n\n```text\n" + help.slice(0, end).trimEnd() + "\n```\n";
    help = help.slice(end);
  }
  return out;
}

const raw = await readFile(path.join(repo, PM_CONTRACT.openapiPath), "utf8");
if (createHash("sha256").update(raw).digest("hex") !== PM_CONTRACT.openapiSha256) {
  throw new Error(
    "PM OpenAPI differs from the adapter. Follow docs/pm-integration.md#refresh-the-contract first.",
  );
}
const { readBundledPmSkills } = await source("packages/skill-resources/catalog.ts");
const catalog = await readBundledPmSkills(repo);
const registry = await source("packages/application/src/agent-chat-tools.ts");
const { app } = await source("apps/server/agent/src/app.ts");
// Hono registers middleware and multiple handlers for a single endpoint.
const routes = [
  ...new Set(
    app.routes
      .filter((r) => r.path.startsWith("/api/") && r.method !== "ALL")
      .map((r) => r.method + " " + r.path),
  ),
].sort();
const documents = {
  "pm-operations.md": pmOperations(load(raw, { schema: JSON_SCHEMA })),
  "cli-options.md": cli(),
  "skills.md": skills(catalog),
  "pm-tools.md": pmTools(registry),
  "agent-routes.md": agentRoutes(routes),
};
const reference = path.join(docs, "reference");
if (!check) await mkdir(reference, { recursive: true });
const errors = [];
for (const [name, text] of Object.entries(documents)) {
  const filename = path.join(reference, name);
  const formatted = await format(filename, text);
  if (formatted.errors.length) throw new Error("Could not format " + name);
  if (check) {
    const current = await readFile(filename, "utf8").catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (current !== formatted.code) errors.push(name);
  } else await writeFile(filename, formatted.code);
}
if (check) {
  for (const name of await readdir(reference))
    if (name.endsWith(".md") && !Object.hasOwn(documents, name)) errors.push(name);
}
if (errors.length)
  throw new Error(
    "Stale developer reference: " +
      errors.join(", ") +
      ". Run npm run pm:docs:sync and review the diff.",
  );
console.log(
  (check ? "Checked " : "Generated ") + Object.keys(documents).length + " developer references.",
);

if (check)
  await checkGuides({
    docs,
    repo,
    tools: new Set(registry.AGENT_CHAT_TOOL_REGISTRY.map((t) => t.name)),
    routes: new Set([...routes, ...PM_OPERATIONS.map((op) => op.method + " " + op.path)]),
    operations: new Set(PM_OPERATIONS.map((op) => op.id)),
    skills: catalog,
  });
