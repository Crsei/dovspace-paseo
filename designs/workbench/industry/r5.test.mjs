import assert from "node:assert/strict";

export async function check(root) {
  if ((await root.locator("select[data-case]").inputValue()) !== "0")
    await root.locator("select[data-case]").selectOption("0");
  const board = root.locator(".wb-grid");
  const click = (key, value = "") =>
    board
      .locator(
        `:is(.wb-current,.wb-properties) button[data-act="${key}"]${value ? `[data-val="${value}"]` : ""}`,
      )
      .click();
  const verdict = root.locator("#verdict");
  const article = board.locator(".paper");
  const example = board.locator(".example");
  const states = board.locator(".audit");
  const select = root.locator("select[data-case]");

  const note = board.locator("textarea[data-act=note]");
  const text = "<i>批注</i> 检查端点 \\input{remark} #1%";
  await board.locator('input[data-act="heading"]').fill("条件审阅 #1");
  await board.locator('input[data-act="heading"]').press("Tab");
  assert.match(await article.innerText(), /条件审阅 #1/);
  await click("annotate", "7");
  await note.fill(text);
  await note.press("Tab");
  await click("annotate", "8");
  assert.equal(await note.inputValue(), "");
  await click("annotate", "7");
  assert.equal(await note.inputValue(), text);
  await click("write");
  assert.equal(await board.locator(".review i").count(), 0);
  assert.match(await board.locator(".review").innerText(), /<i>批注<\/i>/);
  await root.locator('button[data-shell="export"]').click();
  const tex = await root.locator("#output").inputValue();
  assert.match(tex, /\\documentclass.*第 7 行.*\\textbackslash\{\}input\\\{remark\\\} \\#1\\%/s);
  assert.doesNotMatch(tex, /\\input/);
  assert(tex.includes("条件审阅 \\#1"));
  await root.locator("dialog button[data-shell=close]").click();
  await select.selectOption("1");
  await root.getByRole("button", { name: "保留草稿" }).click();
  assert.equal(await select.inputValue(), "0");
  assert.match(await board.locator(".review").innerText(), /检查端点/);
  await click("edition", "1");
  await click("annotate", "7");
  assert.equal(await note.inputValue(), "");
  await click("write");
  assert.match(await article.innerText(), /定理 2.*\[0, 1\].*07.*\[0, 1\]/s);
  assert.match(await verdict.innerText(), /条件一致.*推论 3/);
  await click("counter");
  await click("endpoint");
  assert.match(await example.innerText(), /f\(1\) = 1.*最大值/s);
  assert.match(await states.innerText(), /机器检查.*未执行/s);

  await click("edition", "0");
  await click("anchor", "2");
  assert.match(await article.innerText(), /定理 2.*\(0, 1\).*07.*\[0, 1\]/s);
  assert.match(await board.locator(".paths").innerText(), /引理 1.*定理 2.*推论 3/s);
  await click("counter");
  assert.match(await example.innerText(), /0\.40.*0\.70/s);
  await example.locator('input[type="range"]').press("ArrowRight");
  assert.match(await example.innerText(), /0\.50.*0\.75/s);
  assert.match(await verdict.innerText(), /开区间.*最大值/);
  await root.locator('button[data-shell="handoff"]').first().click();
  const handoff = root.locator("#handoff");
  assert.match(await handoff.inputValue(), /第 7 行.*0\.50.*0\.75.*推论 3/s);
  assert.match(await handoff.inputValue(), /第 7 行.*<i>批注<\/i>/s);
  await handoff.press("Escape");
  await click("annotate", "7");
  await note.fill("");
  await note.press("Tab");
  await click("write");

  await select.selectOption("1");
  assert.match(await states.innerText(), /机器检查.*未知/s);
  assert.match(await verdict.innerText(), /目标声明.*公理/);

  await select.selectOption("2");
  assert.match(await states.innerText(), /命题一致性.*不一致/s);
  assert.match(await verdict.innerText(), /命题不一致.*闭区间/);
  await click("edition", "1");
  assert.match(await states.innerText(), /命题一致性.*声明相符/s);
  assert.match(await states.innerText(), /机器检查.*未执行/s);
}

export async function checkBusiness(root) {
  const action = (key) => root.locator('[data-act="' + key + '"]').first();
  const tab = (value) => root.locator('[data-act=doc-tab][data-val="' + value + '"]').click();
  const verdict = root.locator("#verdict");
  await root.locator(".doc-page math").first().waitFor();
  assert.match(await verdict.innerText(), /eq:vertex/);
  await action("replace-label").selectOption({ label: "eq:curve" });
  await action("apply-label").click();
  assert.match(await verdict.innerText(), /已检查 9 个公式/);
  await tab("changes");
  assert.match(await root.locator(".doc-diff").innerText(), /eq:vertex[\s\S]*eq:curve/);
  await tab("calc");
  const bounds = root.locator(".bounds");
  assert.match(await bounds.innerText(), /1\/4[\s\S]*不能取到/);
  await action("coef-lc").check();
  assert.doesNotMatch(await bounds.innerText(), /不能取到/);
  await action("insert-proof").click();
  assert.match(await root.locator(".doc-page").innerText(), /极值核算/);
  const text = String.raw`\section{测量结果}
参见 \ref{missing}。给定 $f(x)=3x+1$。
\label{result}据此继续复核。`;
  await root
    .locator("input[data-import=paper]")
    .setInputFiles({ name: "lines.tex", mimeType: "text/plain", buffer: Buffer.from(text) });
  await verdict.filter({ hasText: "missing" }).waitFor();
  await action("replace-label").selectOption({ label: "result" });
  await action("apply-label").click();
  await root.locator('[data-act=note-line][data-val="2"]').click();
  const note = action("doc-note");
  await note.fill("请复核 x 的取值区间");
  await note.press("Tab");
  await action("add-note").click();
  await root.locator("[data-shell=export]").click();
  const output = root.locator("#output");
  assert.match(await output.inputValue(), /\\ref\{result\}/);
  await root.locator("[data-file-choice]").selectOption({ label: "审稿单 · JSON" });
  const review = JSON.parse(await output.inputValue());
  assert.equal(review.notes[0].text, "请复核 x 的取值区间");
  assert.equal(review.issues.length, 0);
  await root.locator("button[data-shell=close]").click();
  return { issueCount: review.issues.length, remarks: review.notes.length };
}
