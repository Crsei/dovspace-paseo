import { expect, it } from "vitest";
import { parseTarget, publication } from "./catalog";

it("opens only project Workbench or Storyboard links and decodes filters once", () => {
  const base = "/pm/e4923cb2-5d8d-429a-a121-1b469571c614/projects/PRJ-009";
  expect(
    parseTarget(`${base}/story?task=TASK-002&display=published&version=4&q=abc%2520`),
  ).toMatchObject({ taskId: "TASK-002", page: "story", revision: "4", query: "" });
  expect(parseTarget(`${base}/workbench?view=recent&q=abc%2520`)?.query).toBe("abc%20");
  expect(parseTarget(`${base}/workbench?view=story&entry=note%3A1&version=3&q=old`)).toMatchObject({
    page: "story",
    revision: null,
    display: null,
    query: "",
  });
  expect(parseTarget(`${base}/workbench`)?.projectId).toBe("PRJ-009");
  expect(parseTarget(`${base}/issues`)).toBeNull();
  expect(parseTarget(`${base}%2F..%2Fother/workbench`)).toBeNull();
  expect(parseTarget(`https://elsewhere.invalid${base}/story`)).toBeNull();
});
it("separates a complete delivery from quoted Markdown, metadata, nested blocks and trailing prose", () => {
  const lines = [
    "````pm-display markdown 展示",
    '<!--pm-recap {"entries":[{"day":"2026-07-06","request":"哪一步改变了？","change":"允许暂停"}]}-->',
    "<!--pm-layout {}-->",
    "演示说明",
    "```dovspace-ui",
    '{"blocks":[{"kind":"Timeline","events":[{"label":"安装","detail":"配置完成"}]}]}',
    "```",
    "````",
  ];
  const body = lines.join("\n");
  expect(publication(lines.join("\r\n"))).toMatchObject({
    description: "演示说明",
    points: [{ label: "安装", detail: "配置完成" }],
    entries: [{ request: "哪一步改变了？" }],
  });
  expect(publication(lines.slice(0, -1).join("\n"))).toBeNull();
  expect(publication(`说明\n${body}`)).toBeNull();
  expect(publication(`${body}\n不是作品\n\`\`\`\``)).toBeNull();
});
it("does not import an HTML document, action or script into the presentation", () => {
  const scene = publication("```pm-display html 工具\n<script>document.title='x'</script>\n```");
  expect(JSON.stringify(scene)).not.toContain("document.title");
  expect(scene?.description).toContain("原工作台");
});
