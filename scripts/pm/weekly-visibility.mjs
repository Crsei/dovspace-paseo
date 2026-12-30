// Playwright forces focus for every managed page. Use a disposable browser
// without focus emulation to measure a real background tab.
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
export async function measureHiddenBoard({ origin, workspace, cookie }, projectId) {
  const dir = await mkdtemp(path.join(tmpdir(), "weekly-chrome-"));
  const proc = spawn(
    "google-chrome",
    [
      "--user-data-dir=" + dir,
      "--headless=new",
      "--password-store=basic",
      "--use-mock-keychain",
      "--no-default-browser-check",
      "--disable-features=MediaRouter,OptimizationHints",
      "--no-proxy-server",
      "--no-first-run",
      "--disable-background-networking",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let socket;
  try {
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      port = await readFile(path.join(dir, "DevToolsActivePort"), "utf8")
        .then((s) => Number(s.split("\n")[0]))
        .catch(() => 0);
      if (!port) await wait(150);
    }
    assert.ok(port, "Chrome did not start");
    const endpoint = "http://127.0.0.1:" + port + "/json/";
    const tabs = await (await fetch(endpoint + "list")).json();
    const tab = tabs.find((t) => t.type === "page");
    socket = new WebSocket(tab.webSocketDebuggerUrl);
    await once(socket, "open");
    let id = 0,
      requests = 0;
    const pending = new Map();
    socket.addEventListener("message", (e) => {
      const msg = JSON.parse(e.data);
      if (msg.method === "Network.requestWillBeSent") requests++;
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    });
    const command = (method, params = {}) =>
      new Promise((resolve, reject) => {
        const n = ++id;
        const timer = setTimeout(() => {
          pending.delete(n);
          reject(new Error(method + " timed out"));
        }, 35000);
        pending.set(n, (m) => {
          clearTimeout(timer);
          if (m.error) reject(new Error(m.error.message));
          else resolve(m.result);
        });
        socket.send(JSON.stringify({ id: n, method, params }));
      });
    const evaluate = async (expression) =>
      (await command("Runtime.evaluate", { expression, returnByValue: true })).result.value;
    await command("Network.enable");
    await command("Network.setCookie", cookie);
    await command("Page.navigate", {
      url: origin + "/pm/" + workspace + "/projects/" + projectId + "/issues?view=kanban",
    });
    for (
      let i = 0;
      i < 150 && !(await evaluate("document.querySelector('.card-title') !== null"));
      i++
    )
      await wait(400);
    assert.ok(await evaluate("document.querySelector('.card-title') !== null"));
    await wait(1200);
    const start = await evaluate("document.visibilityState");
    await fetch(endpoint + "new?about:blank", { method: "PUT" });
    await wait(800);
    const background = await evaluate("document.visibilityState");
    assert.equal(background, "hidden");
    const base = requests;
    await wait(60000);
    const during = requests - base;
    await fetch(endpoint + "activate/" + tab.id);
    await wait(600);
    const returned = await evaluate("document.visibilityState");
    assert.equal(returned, "visible");
    return { start, background, seconds: 60, requests: during, returned };
  } finally {
    socket?.close();
    if (proc.exitCode === null && proc.signalCode === null) {
      const done = once(proc, "exit");
      proc.kill();
      await done;
    }
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
