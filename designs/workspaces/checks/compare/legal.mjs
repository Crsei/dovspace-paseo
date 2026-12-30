// Run against a standalone development or preview server. All documents remain local.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { unzipSync } from "fflate";

const browser = await chromium.launch(
  existsSync("/usr/bin/google-chrome") ? { channel: "chrome" } : {},
);
const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
const main = page.locator("main");
const dialog = page.getByRole("dialog");
const click = (name) => main.getByRole("button", { name, exact: true }).first().click();
const apply = (name) => dialog.getByRole("button", { name, exact: true }).first().click();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.setDefaultTimeout(14000);
async function choose(group, name) {
  await click(group);
  await page.locator("[role=menu]").getByText(name, { exact: false }).first().click();
}
async function download(name) {
  const [result] = await Promise.all([page.waitForEvent("download"), apply(name)]);
  return readFileSync(await result.path());
}
async function open(slug) {
  const host = process.env.WS_URL || "http://127.0.0.1:4176";
  await page.goto(host + "/workspaces/" + slug);
  await main.locator(".ws-header").waitFor();
}

try {
  await open("contract-redlines");
  await click("Next change");
  await main.getByText("Change 1 of 11").waitFor();
  await click("Previous change");
  await main.getByText("Change 11 of 11").waitFor();
  await click("Reject");
  await click("Undo");
  await main.getByText("11 open changes").waitFor();
  await click("Final");
  await click("All markup");
  await click("Accept all");
  await main.getByText("No open changes").waitFor();
  await click("Undo");
  await click("Send redline");
  await page
    .locator(".ws-toast")
    .filter({ hasText: /Daniel/ })
    .waitFor();
  await main.locator(".lg-contract p[tabindex]").first().click();
  await main.locator(".lg-inline-clause").fill(" Example revision");
  await page.keyboard.press("Enter");
  await main.getByText("Change 1 of 12").waitFor();
  console.log("Contract review, inline suggestions and undo passed");
  await open("pdf-editor");
  await choose("Insert", "Page numbers");
  await choose("Insert", "Watermark");
  await dialog.locator("input").fill("DEMO");
  await apply("Apply");
  assert.equal(await main.locator(".lg-stack").getByText("DEMO").count(), 4);
  await click("Signature");
  await apply("Type");
  await dialog.getByLabel("Signature text").fill("Example");
  await apply("Place signature");
  await choose("Stamp", "APPROVED");
  await main.getByText("APPROVED").first().waitFor();
  await click("Style for new marks");
  await apply("Apply to selection");
  await choose("Page", "Duplicate");
  assert.equal(await main.locator(".lg-stack>.lg-frame").count(), 5);
  await click("Export");
  await apply("Page image");
  const png = await download("Save png");
  assert.equal(png.toString("ascii", 1, 4), "PNG");
  await click("Export");
  await dialog.getByLabel("Pages to export").selectOption("Custom range");
  await dialog.getByLabel("Page range").fill("2, 4");
  const pdf = await download("Save pdf");
  assert.equal(pdf.toString("ascii", 0, 4), "%PDF");
  await choose("View", "Organize pages");
  await apply("Select all");
  await apply("Extract selected pages");
  await page.keyboard.press("Escape");
  await click("File");
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("menuitem", { name: "Open PDF", exact: true }).click(),
  ]);
  await picker.setFiles({ name: "pages.pdf", mimeType: "application/pdf", buffer: pdf });
  await main.locator(".lg-stack img.lg-scan").first().waitFor();
  assert.equal(await main.locator(".lg-stack>.lg-frame").count(), 2);
  console.log("PNG, signature, page numbers, watermark, range export and PDF re-import passed");
  await open("pdf-workbench");
  await choose("File menu", "Single page");
  assert.equal(await main.locator(".lg-stack>.lg-frame:visible").count(), 1);
  await click("Next page");
  await choose("File menu", "Two-page view");
  await click("Edit");
  await click("Add link");
  await dialog.getByLabel("Add link").fill("https://example.org/");
  await apply("Apply");
  await click("Browse links");
  await dialog
    .getByText(/https:\/\/example.org/)
    .first()
    .click();
  await click("E-Sign");
  await click("Add approval stamp");
  await click("Convert");
  await click("Split into single-page PDFs");
  const archive = unzipSync(await download("Save zip"));
  assert.equal(Object.keys(archive).length, 6);
  for (const bytes of Object.values(archive))
    assert.equal(Buffer.from(bytes).toString("ascii", 0, 4), "%PDF");
  await click("Documents");
  await main.getByText("Document library").first().waitFor();
  await click("Return to document");
  console.log("Page views, links, stamp, document library and six PDF files passed");
  await open("agreement-preparation");
  await click("Add signature field");
  await main
    .locator(".lg-stack .lg-page")
    .first()
    .click({ position: { x: 250, y: 300 } });
  await main.getByText(/21 fields across 4 pages/).waitFor();
  await click("Comments");
  await main.getByLabel("Add a comment", { exact: true }).fill("Local draft comment");
  await click("Post comment");
  await main.getByText("Local draft comment").waitFor();
  await click("AI chat");
  await click("Insert signature");
  await click("Apply");
  await click("Prepare");
  await main.getByText(/22 fields across 4 pages/).waitFor();
  await click("Review & send");
  await dialog.getByLabel("Message to recipients").fill("Local only");
  await apply("Send for signature");
  await click("Back to agreements");
  await main.locator(".lg-collection").waitFor();
  await click("Contacts");
  await click("Add contact");
  await dialog.getByLabel("Name").fill("Alex");
  await dialog.getByLabel("Email").fill("alex@studio.example");
  await apply("Add contact");
  await click("Reports");
  await main.locator("progress").first().waitFor();
  await click("Templates");
  await click("Confidentiality agreement");
  await apply("Create agreement");
  await main.locator(".lg-stack").waitFor();
  console.log("Agreement staging, contacts, reports and template creation passed");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
