import {
  SlidersHorizontal,
  UserRound,
  UsersRound,
  Bell,
  Blocks,
  CreditCard,
  Database,
  Sparkle,
  CircleCheck,
  FolderKanban,
  GitPullRequest,
  Workflow,
  Shield,
  KeyRound,
  Users,
} from "lucide-react-native";
import type { PmSettingsSection } from "@/utils/host-routes";

const PM_ICONS: Record<PmSettingsSection, typeof SlidersHorizontal> = {
  "pm-display": SlidersHorizontal,
  "pm-account": UserRound,
  "pm-workspace": UsersRound,
  "pm-notifications": Bell,
  "pm-integrations": Blocks,
  "pm-billing": CreditCard,
  "pm-data": Database,
  "pm-agent": Sparkle,
  "pm-issues": CircleCheck,
  "pm-projects": FolderKanban,
  "pm-code": GitPullRequest,
  "pm-features": Workflow,
  "pm-admin": Shield,
  "pm-developer": KeyRound,
  "pm-team": Users,
};

function pmItems(...sections: PmSettingsSection[]) {
  return sections.map((id) => ({
    id,
    labelKey: `settings.pm.${id}`,
    icon: PM_ICONS[id],
    webOnly: true,
  }));
}

export const pmSettingsSearch = {
  "pm-display":
    "时间 日期 动效 密度 首页 启动页 上次访问 拼写 快捷键 布局 指针 下划线 提及 图表 自动分配 输入 发送 周起始 桌面 音效 外观 偏好 preferences date time motion density spellcheck shortcuts layouts home assign diagram markdown audio 操作偏好 appearance 语言与拼写 language & spelling 日期与时间 date & time 键盘快捷键 keyboard shortcuts 设计系统 design system 页面布局 page layouts 密度与动效 density & motion",
  "pm-account":
    "密码 会话 安全 头像 邮箱 用户名 个人资料 时区 通行密钥 双因素 已关联账号 离开工作区 profile email username password session security avatar passkeys two-factor accounts 登录会话 sessions 双因素认证 two-factor authentication 安全与访问 security & access connected accounts",
  "pm-code":
    "代码 评审 拉取请求 分支 合并 外部工具 编码工具 code reviews pr git merge branch tools cursor claude codex 代码与评审 code & reviews 外部编码工具 external coding tools",
  "pm-agent":
    "个性化 个人指引 模型 技能 编程 skills guidance model code mcp Agent 扩展 agent extensions Agent 个性化 agent personalization AI 与 Agent ai & agents Agent 编程 agent code",
  "pm-notifications":
    "邮件 推送 提及 收件箱 优先级 桌面 手机 email mobile push inbox priority slack 通知概览 notifications 桌面通知 desktop 邮件通知 mentions 任务分配 assignments 优先通知 移动通知 Slack",
  "pm-issues":
    "任务标签 任务模板 服务级别 时限 issue labels templates sla issue templates 服务时限 · SLA slas",
  "pm-projects":
    "项目模板 项目状态 项目更新 项目标签 project templates status updates labels projects project labels project statuses project updates 项目设置 团队与封面 项目封面 任务卡片 自动标题 看板 project settings task cards auto titles board cover",
  "pm-features":
    "自动化 战略计划 文档模板 客户请求 发布 摘要 需求 表情 automations initiatives documents customers releases pulse asks emoji customer requests 动态摘要 需求收集 自定义表情 custom emoji",
  "pm-integrations":
    "邮件 即时通讯 集成目录 github webhook smtp im slack integration catalog email Webhook instant messaging GitHub",
  "pm-workspace":
    "团队 成员 邀请 权限 teams members invite permissions 工作区资料 workspace identity 设置概览 overview 管理员 工作区管理员 管理成员 成员管理 角色 管理权限 admin administrator workspace administrator manage members roles",
  "pm-admin":
    "安全 域名 邀请 访问策略 security domains policy saml scim 工作区安全 workspace security",
  "pm-developer":
    "应用 连接器 授权 已授权应用 工作区权限上限 agent · pm 工具 mcp · 委托访问 pm 允许已授权的写入 api oauth mcp connectors authorized applications workspace access limits agent · pm tools mcp · delegated pm access allow approved writes webhook MCP 连接器 API",
  "pm-billing":
    "用量 限额 发票 usage limits credits invoices 套餐与用量 plans & usage 账单服务 billing service 用量与限额 usage & limits",
  "pm-data":
    "导入 导出 数据 工作流 迁移 本地存储 诊断 import export csv migrations diagnostics storage 导入与导出 import & export 工作流与字段 workflows & fields 本地项目存储 local project storage 协议迁移 protocol migrations",
  "pm-team":
    "分流 周期 估算 团队规则 层级 归档 重复任务 工作流 triage cycles estimates rules hierarchy recurring workflow 团队设置 team settings",
} satisfies Record<PmSettingsSection, string>;

export const pmSettingsGroups = [
  {
    labelKey: "settings.groups.personal",
    items: pmItems("pm-display", "pm-account", "pm-notifications", "pm-code"),
  },
  { labelKey: "settings.groups.planning", items: pmItems("pm-issues", "pm-projects") },
  {
    labelKey: "settings.groups.tools",
    items: pmItems("pm-agent", "pm-features", "pm-integrations"),
  },
  {
    labelKey: "settings.groups.admin",
    items: pmItems("pm-workspace", "pm-admin", "pm-developer", "pm-billing", "pm-data", "pm-team"),
  },
];
