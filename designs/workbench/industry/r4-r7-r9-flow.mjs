import assert from "node:assert/strict";

// Browser checks use a disposable reader or a fresh QA profile. Keep them
// independent of whether the app is a standalone page or an album chapter.
export async function switchCase(root, number) {
  const select = root.locator("select[data-case]");
  if ((await select.inputValue()) !== String(number)) {
    await select.selectOption(String(number));
    const confirm = root.locator("dialog[open] [data-shell=confirm-reset]");
    if (await confirm.count()) await confirm.click();
  }
  assert.equal(await select.inputValue(), String(number));
}
export const click = (root, action) => root.locator(`button[data-act="${action}"]`).first().click();
export const edit = async (root, key, value) => {
  const field = root.locator(`input[data-act="${key}"]`);
  await field.fill(String(value));
  await field.press("Tab");
};
export async function applySample(root) {
  await click(root, "op-paste");
  await click(root, "op-example");
  await click(root, "op-apply");
  await root.locator(".op-paste").waitFor({ state: "detached" });
}
export async function refuse(root, text, error) {
  const prior = await root.locator("#verdict").innerText();
  await click(root, "op-paste");
  const field = root.locator("textarea[data-act=op-text]");
  await field.fill(text);
  await field.press("Tab");
  await click(root, "op-apply");
  assert.match(await root.locator(".op-problem").innerText(), error);
  assert.equal(await root.locator("#verdict").innerText(), prior);
  await click(root, "op-cancel");
}
export async function exported(root, index = 0) {
  await root.locator("button[data-shell=export]").click();
  const dialog = root.locator("dialog[open]");
  if (index) await dialog.locator("[data-file-choice]").selectOption(String(index));
  const text = await dialog.locator("#output").inputValue();
  await dialog.locator("[data-shell=close]").click();
  return text;
}
export async function restart(root) {
  await root.locator("button[data-shell=reset]").click();
  const confirm = root.locator("dialog[open] [data-shell=confirm-reset]");
  if (await confirm.count()) await confirm.click();
}
