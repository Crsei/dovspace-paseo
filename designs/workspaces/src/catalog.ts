import { lazy, type ComponentType } from "react";
import { BookOpen, Box, FileText, Film, PenTool, Sheet } from "lucide-react";
import routes from "./routes.json";
import { categories, type Route } from "./shell";

const modules = import.meta.glob<{ default: ComponentType<{ slug: string }> }>([
  "./editors/*.tsx",
  "!./editors/*-*.tsx",
]);
const sections: Record<string, string[]> = {
  writing: [
    "word-processor",
    "document-editor",
    "collaborative-document",
    "wiki-editor",
    "document-editing",
  ],
  legal: ["contract-redlines", "agreement-preparation", "pdf-editor", "pdf-workbench"],
  control: ["document-control"],
  slides: ["presentation", "slide-studio"],
  feed: ["docs-home"],
  planning: ["release-timeline", "team-goals"],
  notes: [
    "notebook",
    "minimal-notebook",
    "knowledge-pages",
    "knowledge-pages-2",
    "knowledge-pages-3",
    "linked-notes",
  ],
  sheets: ["spreadsheet", "spreadsheet-workbench", "sheet-canvas"],
  records: [
    "database-studio",
    "roadmap-base",
    "owner-list",
    "sales-pipeline",
    "release-overview",
    "onboarding-tracker",
  ],
  photos: ["image-editor", "image-studio", "photo-development", "layer-painting"],
  design: [
    "design-studio",
    "interface-design",
    "website-editing",
    "editorial-layout",
    "social-design",
  ],
  drawing: [
    "illustration-studio",
    "vector-design",
    "whiteboard",
    "drawing-boards",
    "garment-design",
  ],
  animation: ["motion-design", "vector-animation"],
  timeline: ["video-editing", "transcript-editor", "short-form", "review", "colour-grading"],
  audio: ["audio-editing", "mastering", "music-studio", "recording-studio"],
  scene: ["3d-modeling", "3d-editor", "radial-scene", "game-scene", "terrain-editor"],
};
const editors = new Map<string, ComponentType<{ slug: string }>>();
for (const [name, slugs] of Object.entries(sections)) {
  const load = modules["./editors/" + name + ".tsx"];
  if (load) {
    const editor = lazy(load);
    for (const slug of slugs) editors.set(slug, editor);
  }
}
export function editorFor(slug: string) {
  return editors.get(slug);
}
const icons = [FileText, Sheet, PenTool, Film, Box];
export function categoryIcon(category: string) {
  return icons[categories.indexOf(category)] ?? BookOpen;
}

const synonyms = [
  "文字处理 文档",
  "文档编辑器",
  "协作文档",
  "维基 百科",
  "合同 修订",
  "协议准备 签署",
  "文档控制 管理",
  "AI 文档编辑",
  "演示文稿 幻灯片",
  "幻灯片 演示工作室",
  "经典笔记本",
  "极简笔记本",
  "知识库 页面",
  "知识库 表格",
  "知识库 指南",
  "双向链接 笔记",
  "文档首页",
  "发布 时间线 甘特图",
  "团队目标",
  "PDF 编辑器",
  "PDF 工作台",
  "电子表格",
  "电子表格 工作台",
  "表格画布",
  "数据库 工作室",
  "路线图",
  "负责人 列表",
  "销售 管道 商机",
  "发布 概览",
  "入职 跟踪",
  "图像 编辑器",
  "图像 工作室",
  "设计 工作室",
  "插画 工作室",
  "界面 设计",
  "网站 编辑",
  "矢量 设计",
  "照片 调色",
  "白板",
  "画板",
  "出版 排版",
  "社交 设计",
  "服装 设计",
  "图层 绘画",
  "动效 设计",
  "视频 剪辑",
  "转录 字幕",
  "短视频",
  "审核 批准",
  "调色",
  "音频 剪辑",
  "母带",
  "音乐 工作室",
  "矢量 动画",
  "录制 直播 工作室",
  "3D 建模",
  "3D 编辑器",
  "径向 场景",
  "游戏 场景",
  "地形 编辑器",
];
export function matches(route: Route, query: string) {
  const index = routes.findIndex((r) => r.slug === route.slug);
  const parts = query.toLowerCase().trim().split(/\s+/);
  const text = [route.name, route.slug, route.category, synonyms[index]].join(" ").toLowerCase();
  return parts.every((part) => text.includes(part));
}
export function pathFor(slug: string) {
  return "/workspaces" + (slug ? "/" + slug : "");
}
export function navigate(slug: string) {
  const path = pathFor(slug);
  if (location.pathname !== path || location.search) history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
