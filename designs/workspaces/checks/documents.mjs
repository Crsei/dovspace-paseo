import assert from "node:assert/strict";

const click = async (locator) => locator.first().click();
export async function checkDocuments(page, base) {
  const main = page.locator("main");
  const go = async (slug) => {
    await page.goto(base + "/workspaces/" + slug, { waitUntil: "domcontentloaded" });
    await main.locator(".ws-header").waitFor();
  };

  const button = (name) => main.getByRole("button", { name, exact: true });
  const menu = (name) => page.getByRole("menuitem", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const errorLog = [];
  page.on("pageerror", (e) => errorLog.push(e.message));
  await go("knowledge-pages-2");
  await main.locator(".nk-newrow").click();
  const title = dialog.locator('input[aria-label="Project name"]');
  await title.fill("Keyboard support check");
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await page.reload();
  await main.getByText("Keyboard support check", { exact: true }).first().waitFor();
  await main.getByText("Board", { exact: true }).first().click();
  await main.locator(".nk-board").getByText("Keyboard support check").waitFor();
  console.log("Knowledge pages: new record, reload and board");
  await go("document-control");
  await main.locator("tbody tr").first().waitFor();
  assert.equal(await main.locator("tbody tr").count(), 15);
  await click(main.getByText("02 · Design development", { exact: true }));
  await main.getByPlaceholder("Search in this location").fill("Access");
  assert.equal(await main.locator("tbody tr").count(), 2);
  await button("Card view").click();
  assert.equal(await main.locator(".dc-cards article").count(), 2);
  await button("List view").click();
  await main.locator("tbody tr").first().click();
  await button("Versions").click();
  await main.locator(".dc-detail").getByText("P01").first().waitFor();
  await button("Preview").click();
  await main.locator(".dc-detail img").waitFor();
  await button("Close inspector").click();
  await button("Upload").click();
  await dialog.getByLabel("Name or title", { exact: true }).fill("Access card");
  await dialog.getByText("Create document").click();
  await main.locator("tbody").getByText("Access card", { exact: true }).waitFor();
  await button("Undo").click();
  assert.equal(await main.locator("tbody").getByText("Access card", { exact: true }).count(), 0);
  await button("Redo").click();
  await button("Save workspace").click();
  await page.reload();
  await main.locator("tbody").getByText("Access card", { exact: true }).waitFor();
  await main.getByRole("tab", { name: "Baselines" }).click();
  await click(button("Compare & inspect"));
  await dialog
    .getByText(/Unchanged/)
    .first()
    .waitFor();
  await page.keyboard.press("Escape");
  console.log(
    "Document control: folder + search, cards, preview, version, upload, undo, redo, save, baseline",
  );
  const file = await page.pdf({ format: "A4" });
  await go("pdf-editor");
  await button("File").click();
  const chooser = page.waitForEvent("filechooser");
  await menu("Open PDF").click();
  await (
    await chooser
  ).setFiles({ name: "Review document.pdf", mimeType: "application/pdf", buffer: file });
  await main.locator(".lg-scan").first().waitFor({ timeout: 20000 });
  await button("Text").first().click();
  await main.locator(".lg-page .lg-scan").last().click({ force: true });
  await page.reload();
  await main.locator(".lg-scan").first().waitFor();
  console.log("PDF editor: import local PDF and reload");
  assert.deepEqual(errorLog, []);
}
