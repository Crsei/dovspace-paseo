// Disposable Electron renderer for the real PM bundle. The parent owns the DB and account.
const { app, BrowserWindow, session } = require("electron");
const { writeFileSync } = require("node:fs");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
app
  .whenReady()
  .then(async () => {
    let raw = "";
    for await (const chunk of process.stdin) raw += chunk;
    const { cookie, link, shot } = JSON.parse(raw);
    const origin = new URL(link).origin;
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error("Expected a local fixture");
    await session.defaultSession.cookies.set({
      url: origin,
      name: cookie.name,
      value: cookie.value,
      path: "/",
      httpOnly: true,
      sameSite: "strict",
    });
    const win = new BrowserWindow({
      width: 1440,
      height: 900,
      useContentSize: true,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    win.setMenu(null);
    const view = win.webContents;
    async function until(js) {
      for (let i = 0; i < 200; i++) {
        if (await view.executeJavaScript(js)) return;
        await wait(180);
      }
      throw new Error("Timed out waiting for " + js.slice(0, 60));
    }
    await win.loadURL(link);
    await until(
      '!!document.querySelector("[data-wb-task] button")&&!!document.querySelector("dialog iframe[title]")',
    );
    await view.executeJavaScript(
      'document.querySelector("dialog iframe[title]").parentElement.querySelector("button").click()',
    );
    await until("!!document.querySelector('dialog iframe[sandbox=\"allow-scripts\"]')");
    await wait(700);
    await view.executeJavaScript('document.querySelector("[data-wb-task] button").click()');
    await until('!!document.querySelector(\'[role="dialog"] a[href*="TASK-001"]\')');
    await wait(400);
    writeFileSync(shot, (await view.capturePage()).toPNG());
    console.log("Electron " + process.versions.electron + " verified");
    return app.exit(0);
  })
  .catch((error) => {
    console.error(error.message);
    app.exit(1);
  });
