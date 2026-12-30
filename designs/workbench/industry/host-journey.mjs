// The same browser operations run in an isolated fixture and as a release
// smoke check. The app saves into the current browser only.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import { offlineAppLimit } from "../offline-app-limit.mjs";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const action = (root, tool) => root.locator(`button[data-shell="${tool}"]`).first();
const normalize = (input) => input.replaceAll("\r\n", "\n");

export async function confirmedFile(page, button, name, cancelFirst = false) {
  const prompt = page.getByRole("dialog", { name: /保存应用导出文件|Save app export/ });
  if (cancelFirst) {
    await button.click();
    await prompt.getByRole("button", { name: "取消", exact: true }).click();
    await prompt.waitFor({ state: "hidden" });
  }
  await button.click();
  await prompt.waitFor({ timeout: 14000 });
  assert((await prompt.innerText()).includes(name), "missing expected export name");
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    prompt.getByRole("button", { name: "保存文件", exact: true }).click(),
  ]);
  assert.equal(dl.suggestedFilename(), name);
  const data = await readFile(await dl.path());
  assert(data.length > 0 && data.length <= offlineAppLimit);
  await prompt.waitFor({ state: "hidden" });
  return data;
}
const expectedMember = [
  null,
  "report.zip",
  "gripper-contact.dxf",
  "TP3-events.csv",
  "profile-failures.csv",
  "review.json",
  "scara-scan.csv",
  "fill-log.csv",
  "inspection-regions.csv",
  "orders.csv",
  "captions.vtt",
];
async function checkPack(root, page, id, name, file) {
  const archive = await confirmedFile(page, action(root, "pack"), "R" + id + "-results.zip");
  const packed = unzipSync(archive);
  assert.equal(digest(packed[name]), digest(file));
  assert(packed[expectedMember[id]]?.length, "Missing " + expectedMember[id]);
  if (id === 1) {
    const report = JSON.parse(file);
    assert.equal(digest(packed["report.zip"]), report.archive);
    assert(unzipSync(packed["report.zip"])["report.cjs"].length);
  }
  return { hash: digest(archive), members: Object.keys(packed) };
}
export async function checkAppResults(page, root, id, marker) {
  const { checkBusiness } = await import("./r" + id + ".test.mjs");
  const details = await checkBusiness(root);
  const readings = await root.locator(".wb-readings tbody").innerText();
  await action(root, "save").click();
  await root.locator("#checkpoint").fill(marker);
  await action(root, "keep").click();
  await root.locator("[data-storage-note]").filter({ hasText: "已保存在此浏览器" }).waitFor();
  assert((await root.locator("#versions").innerText()).includes(marker));
  await action(root, "close").click();
  await action(root, "export").click();
  const button = action(root, "download");
  const name = await button.getAttribute("data-filename");
  const data = await confirmedFile(page, button, name, id === 1);
  const text = await root.locator("#output").inputValue();
  assert.equal(normalize(data.toString()), normalize(text));
  const pack = await checkPack(root, page, id, name, data);
  await action(root, "close").click();
  return { id, details, readings, name, hash: digest(data), bytes: data.length, pack };
}

export async function checkPersisted(root, marker, readings) {
  assert.equal(await root.locator(".wb-readings tbody").innerText(), readings);
  await action(root, "save").click();
  assert((await root.locator("#versions").innerText()).includes(marker));
  await action(root, "close").click();
}

export async function resetFixture(root) {
  await action(root, "reset").click();
  const dialog = root.locator("dialog[open] [data-shell=confirm-reset]");
  if (await dialog.count()) await dialog.click();
  await root.locator("dialog[open]").waitFor({ state: "hidden" });
}
export async function clearFixture(root) {
  await action(root, "save").click();
  await root.locator("details.wb-storage summary").click();
  await action(root, "confirm-forget").click();
  await root.locator("[data-storage-note]").filter({ hasText: "本机存档已清除" }).waitFor();
  await action(root, "close").click();
}
