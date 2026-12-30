// Shared by the isolated reader and collaboration checks.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
const pm = fileURLToPath(new URL("../../../project-management-agent-v4/", import.meta.url));
const projectId = "PRJ-001",
  taskId = "TASK-001";
const criteria = [
  "日期区间包含首尾两天",
  "CSV 记录与页面一致",
  "不包含次日记录",
  "清空筛选可恢复全部记录",
];
const action = "选择 2 月 29 日至 3 月 1 日，导出周报";
const expected = "包含 2 月 29 日、3 月 1 日，排除 3 月 2 日";
const target = { projectId, targetId: taskId };
const dates = ["2024-02-29", "2024-03-01", "2024-03-02"];
function report(upper) {
  assert.ok(upper === "<" || upper === "<=");
  return `<!DOCTYPE html><html lang="zh"><meta charset="utf-8">
<style>body{background:#f5f9fa;color:#21333b;margin:0;padding:clamp(12px,3vw,28px);font:14px/1.6 system-ui}h2{margin:0 0 12px;font-size:20px}strong{color:#0b7963;font-size:12px}section{display:flex;flex-wrap:wrap;gap:8px;align-items:center}input,button{border:1px solid #d8e1e2;background:white;border-radius:6px;padding:7px;font:inherit;min-width:0}button{background:#086e61;color:white;padding-inline:14px}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{text-align:left;padding:10px;border-bottom:1px solid #dae4e6}th{font-size:12px;color:#59707b}td{background:#fff}pre{white-space:pre-wrap}</style>
<strong>项目周报　/　研发</strong><h2>周报明细</h2><section><input type="date" id="from" value="2024-02-29" aria-label="开始"><span>至</span><input id="to" type="date" value="2024-03-01" aria-label="结束"><button>导出 CSV</button></section>
<table><thead><tr><th>日期</th><th>工作</th><th>工时</th></tr></thead><tbody></tbody></table><pre></pre>
<script>
const rows=${JSON.stringify(dates)}.map((d,i)=>[d,['设计评审','跨月验证','下周计划'][i],[4,6,2][i]]);
const start=document.querySelector('#from'), end=document.querySelector('#to');
function render(){document.querySelector('tbody').innerHTML=rows.filter(([d])=>d>=start.value&&(!end.value||d<=end.value)).map(r=>'<tr><td>'+r.join('</td><td>')+'</td></tr>').join('')}
start.oninput=end.oninput=render;render();
document.querySelector('button').onclick=()=>{document.querySelector('pre').textContent=rows.filter(([d])=>d>=start.value&&(!end.value||d${upper}end.value)).map(r=>r.join(',')).join('\\n')};
</script></html>`;
}
async function publish(f, browser, revision, fixed, options = {}) {
  // Use only the approved operator. Inject the original regression on the negative control.
  const source = report(fixed ? (options.models?.dev.revised ?? "<=") : "<");
  // Headless Chrome sometimes omits nested srcdoc frames from Playwright.
  // Only the isolated rail test reports its own button position and rendered output.
  const html = options.observeClicks
    ? source.replace(
        "</html>",
        `<script>
    const reportOutput=()=>{
      const rect=document.querySelector("button").getBoundingClientRect();
      parent.parent.postMessage({type:"weekly-fixture",edition:"${fixed ? "second" : "first"}",
        point:[rect.x+rect.width/2,rect.y+rect.height/2],
        rows:document.querySelectorAll("tbody tr").length,output:document.querySelector("pre").textContent},"*");
    };
    window.addEventListener("resize",reportOutput);
    new ResizeObserver(reportOutput).observe(document.body);
    document.querySelector("button").addEventListener("click",reportOutput);
    reportOutput();
  </script></html>`,
      )
    : source;
  const runner = await browser.newPage();
  await runner.setContent(html);
  await runner.locator("button").click();
  const csv = await runner.locator("pre").innerText();
  const shown = await runner.locator("tbody tr td:first-child").allTextContents();
  await runner.locator("#from").fill("");
  await runner.locator("#to").fill("");
  assert.equal(await runner.locator("tbody tr").count(), 3);
  await runner.close();
  assert.deepEqual(shown, dates.slice(0, 2));
  const actual = csv.split("\n").map((r) => r.split(",")[0]);
  assert.deepEqual(actual, dates.slice(0, fixed ? 2 : 1));
  const passed = JSON.stringify(shown) === JSON.stringify(actual);
  const file = async (fileName, mediaType, content) => {
    const { upload } = await f.command(
      "StageUpload",
      { contentBase64: Buffer.from(content).toString("base64"), fileName, mediaType },
      { extra: { projectId } },
    );
    const { artifactVersion } = await f.command(
      "RegisterArtifact",
      { uploadId: upload.id, title: fileName, kind: "document" },
      { extra: { projectId, expectedVersions: { [upload.id]: upload.version } } },
    );
    return artifactVersion.id;
  };
  const buildId = await file("weekly.html", "text/html", html);
  const outputId = await file("weekly.csv", "text/csv", csv);
  const attachments = [];
  const extraFiles = [];
  for (const extra of options.attachments ?? []) {
    const id = await file(extra.name, extra.type, extra.content);
    extraFiles.push(id);
    attachments.push("[" + extra.name + "](pm-attachment:" + id + ")");
  }
  const scope = {
    taskRevision: revision,
    criterion: 2,
    buildId,
    outputId,
    environment: options.environment ?? "Chrome · Asia/Shanghai",
    screen: shown.join("、"),
    actual: actual.join("、"),
    screenResult: "pass",
  };
  if (options.models) {
    const { verifiedRunPair } = await import("./verify-model-review.mjs");
    scope.review = await verifiedRunPair({
      f,
      revision,
      html,
      csv,
      models: options.models,
      taskId,
      projectId,
      folder: options.out,
    });
  }
  const { evidence } = await f.command(
    "RecordEvidence",
    {
      subjectRefs: [taskId],
      artifactVersionRefs: [buildId, outputId],
      method: "dovspace.check.v1",
      scope: JSON.stringify(scope),
      result: passed ? "pass" : "fail",
      observedAt: new Date().toISOString(),
    },
    { extra: { projectId } },
  );
  const layout = {
    primary: { type: "LivePreview" },
    secondary: [{ type: "FlowReplay", steps: [{ action, expected, evidence: evidence.id }] }],
  };
  const content = [
    "```pm-display markdown 跨月周报 · " + (options.edition ?? (fixed ? "复验版" : "首次交付")),
    "<!--pm-layout " + JSON.stringify(layout) + "-->",
    "[周报应用](pm-attachment:" + buildId + ") · [导出明细](pm-attachment:" + outputId + ")",
    "",
    "选择起止日期，导出周报后核对首尾两天的明细。",
    ...attachments,
    "```",
  ].join("\n");
  if (options.edit) {
    const initial = await f.command(
      "CreateTaskComment",
      { content: "```pm-display markdown 采集说明\n首版记录，仅核对采集条件。\n```" },
      { extra: target },
    );
    const edited = await f.command(
      "UpdateTaskComment",
      { commentId: initial.id, content },
      { extra: { ...target, expectedVersions: { [initial.id]: initial.version } } },
    );
    assert.equal(edited.version, 2);
    return { post: edited.id, buildId, outputId, evidence: evidence.id, passed };
  }
  const cmd = {
    commandType: "CreateTaskComment",
    commandId: randomUUID(),
    ...target,
    payload: { content },
  };
  const post = await f.send(cmd);
  assert.equal(post.body.status, "committed", JSON.stringify(post.body));
  const duplicate = await f.send(cmd);
  assert.equal(duplicate.body.result.id, post.body.result.id);
  return {
    post: post.body.result.id,
    buildId,
    outputId,
    evidence: evidence.id,
    passed,
    extraFiles,
  };
}
async function story({ fixture: f, workspace }, first) {
  const { emptyKnowledgeDraft } = await import(
    pathToFileURL(pm + "packages/agent-contracts/src/project-knowledge.ts")
  );
  const draft = {
    ...emptyKnowledgeDraft(),
    title: "跨月周报的日期约定",
    tags: ["gallery"],
    status: "active",
    references: ["task:" + taskId, "display:" + first.post + ":v1:" + taskId],
    body: "跨月周报必须按上海时区包含结束日。",
  };
  const saved = await f.request(
    "/api/v1/workspaces/" + workspace + "/projects/" + projectId + "/knowledge",
    {
      method: "POST",
      body: {
        action: "save",
        operationId: randomUUID(),
        id: null,
        version: 0,
        sourceRevision: null,
        draft,
      },
    },
  );
  assert.equal(saved.status, 200, JSON.stringify(saved.body.error));
  return saved.body.entries[0].id;
}
export { projectId, taskId, target, criteria, action, publish, story };
