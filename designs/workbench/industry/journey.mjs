import assert from "node:assert/strict";

export async function openLibrary(root, activate = (button) => button.click()) {
  const sidebar = root.locator(".wb-library");
  if (!(await sidebar.isVisible())) await activate(root.locator("[data-shell=menu]"));
  await sidebar.waitFor();
}

// The same task in an ordinary page or inside PM's isolated srcdoc.
export async function journey(root, snap = async () => {}, activate = (button) => button.click()) {
  const cases = root.locator("button[data-route=case]");
  assert.equal(await cases.count(), 10);
  const press = (selector) => activate(root.locator(selector).first());
  const config = (code) => press(`.wb-chain [data-config="${code}"]`);
  const read = () => root.locator(".wb-review").innerText();
  await openLibrary(root, activate);
  await press("button[data-route=joint]");
  assert.match(await read(), /G1.*0\.2 mm/);
  await press('.wb-review-row[data-id="2"]');
  assert.match(await root.locator("#verdict").innerText(), /0\.2 mm/);
  await press('.wb-current [data-act="config"][data-val="B"]');
  assert.match(await root.locator("#verdict").innerText(), /0\.6 mm/);
  await press('[data-route="forward"][data-id="3"]');
  assert.match(await root.locator("#verdict").innerText(), /2\.94 V/);
  await press('.wb-current [data-act="config"][data-val="C"]');
  assert.match(await root.locator("#verdict").innerText(), /3\.14 V/);
  await press('[data-route="forward"][data-id="6"]');
  assert.match(await root.locator("#verdict").innerText(), /1\.6 mm/);
  await press('.wb-current [data-act="config"][data-val="D"]');
  assert.match(await root.locator("#verdict").innerText(), /0\.7 mm/);
  await press('[data-route="review"]');
  assert.match(await read(), /D.*缺少.*TP3/);
  assert.doesNotMatch(await read(), /3\.14 V/);
  await snap("joint");
  await press('[data-route="sample"]');
  assert.match(await read(), /已载入/);
  await press('.wb-review-row[data-id="3"]');
  assert.match(await root.locator("#verdict").innerText(), /3\.08 V/);
  await press('[data-route="review"]');
  assert.match(await read(), /3\.08 V/);
  assert.match(await read(), /同次联测/);
  await press('[data-route="sample"]');
  assert.match(await read(), /D.*缺少.*TP3/);
  await config("C");
  assert.match(await read(), /3\.14 V/);
  await config("D");
  await press('.wb-review-row[data-id="3"]');
  await press('button[data-shell="handoff"]');
  assert.match(await root.locator("textarea#handoff").inputValue(), /TP3/);
  await press('dialog button[data-shell="close"]');
  await press('[data-route="review"]');
  assert.match(await read(), /D.*缺少.*TP3/);
}
