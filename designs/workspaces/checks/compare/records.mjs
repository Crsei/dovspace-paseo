// Exercise each record workspace on a fresh, local demo instance.
import { chromium } from "playwright";
import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const url = new URL(process.env.WS_URL || "http://127.0.0.1:4176");
if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw Error("Use the local demo");
const browser = await chromium.launch(
  existsSync("/usr/bin/google-chrome") ? { channel: "chrome" } : {},
);
const page = await browser.newPage({
  viewport: { width: 1440, height: 940 },
  reducedMotion: "reduce",
});
page.setDefaultTimeout(16000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const main = page.locator("main");
const button = (name) => main.getByRole("button", { name, exact: true }).first();
const click = (name) => button(name).click();
const dialog = page.getByRole("dialog");
const submit = (name) => dialog.getByRole("button", { name, exact: true }).first().click();
const rows = main.locator(".rec-record");
async function menu(label, item) {
  await click(label);
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}
async function database() {
  await click("File");
  await main.getByText("Database information").waitFor();
  await click("Back");
  await click("UK Customer Accounts");
  assert.equal(await rows.count(), 4);
  await click("Customers");
  await click("Filter");
  await dialog.getByLabel("WHERE expression").fill("Country = 'UK'");
  await submit("OK");
  assert.equal(await rows.count(), 4);
  await click("Remove filter");
  assert.equal(await rows.count(), 18);
  await click("Database tools");
  await click("SQL Query");
  await dialog
    .getByLabel("SQL")
    .fill("SELECT Company, City FROM Customers WHERE Country = 'UK' ORDER BY City DESC LIMIT 2");
  await dialog.getByLabel("Name").fill("Contacts query");
  await submit("Run");
  assert.equal(await rows.count(), 2);
  assert.match(await rows.first().innerText(), /Oxford/);
  await click("Validate database");
  await dialog.getByText(/tables checked/).waitFor();
  await submit("Close");
  await click("Create");
  await click("Form");
  await dialog.getByLabel("Name").fill("Customer entry");
  await submit("Create");
  await main.locator(".rec-sheet-form").waitFor();
  await click("File");
  const event = page.waitForEvent("download");
  await click("Export database");
  const dl = await event;
  const buffer = readFileSync(await dl.path());
  const project = JSON.parse(buffer.toString());
  assert.equal(project.tables.length, 4);
  assert.equal(project.queries.length, 1);
  await click("New");
  await click("Create database");
  await main.getByText("Table1", { exact: true }).first().waitFor();
  await click("File");
  const chooser = page.waitForEvent("filechooser");
  await click("Open");
  await (
    await chooser
  ).setFiles({ name: dl.suggestedFilename(), mimeType: "application/json", buffer });
  await click("Contacts query");
  assert.equal(await rows.count(), 2);
}
async function list(slug) {
  if (slug === "owner-list") {
    const selected = () => main.locator('.rec-tabs [aria-selected="true"]').innerText();
    await main.locator(".rec-nested .rec-list-line").first().click();
    assert.match(await selected(), /Feedback/);
    await click("Close record");
    await main.locator('.rec-tabs [aria-selected="true"]').press("Home");
    assert.match(await selected(), /Screens/);
    await main.locator(".rec-record").first().waitFor();
    await main.locator('.rec-tabs [aria-selected="true"]').press("ArrowRight");
    assert.match(await selected(), /Releases/);
    await page.reload();
    await main.locator(".rec-nested").first().waitFor();
  }
  await click("Document editor");
  await dialog.getByLabel("Screen", { exact: true }).fill("Screen launch");
  await submit("Save changes");
  await button("Screen launch").waitFor();
  await click(slug === "owner-list" ? "Sub-records: Feedback" : "Sub-records");
  await page.getByRole("menuitemcheckbox", { name: "Owner", exact: true }).click();
  assert((await main.locator(".rec-nested").count()) > 0);
  await main.locator(".rec-nested .rec-list-line").first().click();
  assert.match(await main.locator('.rec-tabs [aria-selected="true"]').innerText(), /People/);
  await click("Close record");
  await main.locator('.rec-tabs [aria-selected="true"]').press("Home");
  await main.locator(".rec-nested").first().waitFor();
}
async function grid(slug) {
  const count = await rows.count();
  if (slug === "onboarding-tracker") {
    await main.getByLabel("Complete", { exact: true }).last().check();
    assert.match(await main.locator(".rec-summary").innerText(), /50%/);
  } else {
    await main.locator(".rec-record .rec-cell").first().dblclick();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Release plan");
    await page.keyboard.press("Enter");
    await page.reload();
    await main.getByText("Release plan", { exact: true }).first().waitFor();
  }
  await click("Add record");
  assert.equal(await rows.count(), count + 1);
  await click("Expand record 1");
  await dialog.locator("input").first().waitFor();
  await click("Next record");
  await click("Close record");
  await menu("Data", "New table");
  await dialog.getByLabel("Name").fill("Status");
  await submit("Create");
  await menu("Data", "Rename table");
  await dialog.getByLabel("Name").fill("Review");
  await submit("Rename");
  await menu("Data", "Delete table");
  await submit("Delete");
  assert.equal(await rows.count(), count + 1);
}
try {
  for (const slug of [
    "database-studio",
    "roadmap-base",
    "owner-list",
    "sales-pipeline",
    "release-overview",
    "onboarding-tracker",
  ]) {
    await page.setViewportSize({ width: 1440, height: 940 });
    await page.goto(new URL("/workspaces/" + slug, url).href, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await main.locator(".rec-app").waitFor();
    if (slug === "database-studio") await database();
    else {
      if (slug === "owner-list" || slug === "release-overview") await list(slug);
      else await grid(slug);
      for (const [name, action] of [
        ["Filter", "Add condition"],
        ["Group", "Add group"],
        ["Sort", "Add sort"],
      ]) {
        await click(name);
        await submit(action);
        await page.keyboard.press("Escape");
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await main.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
    console.log(slug, "OK");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
