// Manual diagnostic, run against a disposable local build or the requested
// anonymous demonstration. The script does not use a user's browser profile.
import { chromium } from "playwright";
import { preview } from "vite";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { probe } from "./probe.mjs";
const routes = JSON.parse(
  await readFile(new URL("../../src/routes.json", import.meta.url), "utf8"),
);
const [target, ...only] = process.argv.slice(2);
if (!["source", "before", "after"].includes(target))
  throw new Error("Choose source, before or after");
const external = target === "source";
const retry = Number(process.env.RETRY || 0);
const detail = process.env.DETAIL === "yes";
const simple = process.env.CONTROLS === "yes";
const replay = process.env.REPLAY === "yes";
const keyMode = process.env.KEYBOARD === "yes";
const tabsOnly = process.env.TABS === "yes";
function keyboardOrder(item) {
  if (
    item.role === "checkbox" ||
    item.role === "slider" ||
    item.role === "range" ||
    item.role === "number" ||
    item.role === "text"
  )
    return 0;
  if (
    item.role === "tab" ||
    item.menu === "menu" ||
    /^(group|ungroup|start over|all |filter|view |play|undo|redo|expand|collapse|close|hide panel|remove |accept all|reject all|delete|toggle sidebar|Open|Refresh|New |Save|.* view$|Sheets & Datatables|Media & Motion|Documents & Notes|2.5 launch|Issues without an epic|My |Template|Pr(oject|operties)|Only mine|Controls|Render|List|Select all)/i.test(
      item.name,
    )
  )
    return 6;
  if (
    /^(?:table|Status|Assignee|Category|Owner|Brightness|Select |Hide |.*options$|Fit|Hide fields|Jump |Show |Toggle |Note|Settings|Select|.* menu$)/i.test(
      item.name,
    )
  )
    return 4;
  return 1;
}

const passLimit = Number(process.env.PAGE_TIME || 150) * 1000;
const globalClock = () => performance.now();

const worked = (a) => ["click", "pointer", "select", "input", "key"].includes(a.status);
const labelKey = (a) => (a.trail || []).join(">") + "::" + flat(a);
const ribbon =
  /^(?:File|Home|Edit|Insert|Layout|Review|View|Draw|Page|Design|Format|References|Tools|Table|Help|Data|Formulas|Mailings|Text|Properties|Inspector|Library|Layers|Assets|Presets|Comments|History|AI chat|Effects|Animation|Tasks|Appearance|Prototype|Adjustments|Audio|Media|Versions|Details|Slides|Control|Reviews|Baselines|My work|Style|Arrange|Work|Decisions|Risks|Learnings|About|Play|Release|Notes|Master|Scene|Sources)$/;
function retryPriority(a) {
  if (a.role === "checkbox" || a.role === "radio") return 0;
  if (
    /^(?:Remove|Delete|Undo|Redo|Discard|New |Create |Add |Hide |Close|Collapse|Toggle|Open |.*panel$|Play$|Next |Previous |Cancel|Save|Export|Send|Accept all|Reject all|New$|Clear|Reset|Refresh|Mode:|Zoom|Fit|Pages$|On this page|Layers$|Minimize|Maximize|Select visible|Save view|Only mine|^All |^No |^List|^Grid)/i.test(
      a.name,
    )
  )
    return 7;
  if (a.role === "tab" || ribbon.test(a.name)) return 6;
  if (a.menu) return 5;
  if (["combobox", "select", "slider", "range"].includes(a.role)) return 4;
  return 2;
}
const dir = join(process.env.WS_COMPARE || "verify-output/compare", target);
await mkdir(dir, { recursive: true });
const server = external
  ? null
  : await preview({
      build: { outDir: process.env.WS_DIST || "dist" },
      preview: { host: "127.0.0.1", port: 0 },
    });
const base = external
  ? "https://shadcnblocks-admin.vercel.app"
  : "http://127.0.0.1:" + server.httpServer.address().port;
const executablePath =
  process.env.WS_CHROME ||
  (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
const browser = await chromium.launch({
  executablePath,
  args: ["--enable-unsafe-swiftshader", "--mute-audio"],
  ...(external && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
});
const queue = only.length ? only : routes.map((r) => r.slug);
for (const slug of queue) if (!routes.some((r) => r.slug === slug)) throw Error(slug);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const short = (e) => e.message.split("\n")[0].slice(0, 160);
const compact = ({ id: _id, ...item }) => item;
const flat = ({ role, name, n }) => role + "|" + name + "|" + n;
const menus =
  /^(File|Edit|View|Help|Object|Tools|Window|Insert|Layout|Type|Format|More|Layer|Layers|Image|Select|Filter|Modify|Arrange|Data|Text|Preferences|Composition|Animation|Effect|Playback|Page|Project|Shape|Color|Canvas|Table|Settings|Export|Style|Scene|Create|Doc|Sprint|Workspace|Share|Assets|Options)( |$)/;
const unstable =
  /^(?:New |Create |Open |Close|Hide |Toggle |Add |Delete|Remove|Cancel|Zoom |View |Show |Reset|Next |Previous |Collapse|Expand|Play|Stop|Record|Save)/i;
const skipSensitive =
  /\b(sign in|sign up|log out|login|purchase|checkout now|send email|share via|invite|go live|start live|connect account|buy now|allow access|request permission|share screen|capture screen|start streaming|camera device|microphone input)\b/i;
function score(i) {
  if (i.menu === "menu" || menus.test(i.name)) return 0;
  if (i.role === "select" || i.role === "combobox") return 1;
  if (i.role === "tab") return 4;
  return unstable.test(i.name) ? 3 : 2;
}
async function explore(slug, mode) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 940 },
    reducedMotion: external && slug === "agreement-preparation" ? "no-preference" : "reduce",
    acceptDownloads: false,
    permissions: [],
    serviceWorkers: "block",
  });
  const started = globalClock();
  const data = {
    slug,
    target,
    renderedAt: new Date().toISOString(),
    errors: [],
    blocked: [],
    actions: [],
  };
  const filename = join(dir, slug + ".json");
  const earlier =
    retry && existsSync(filename) ? JSON.parse(await readFile(filename, "utf8")) : null;
  const past = earlier?.actions || [];
  const completed = new Set(past.filter(worked).map(labelKey));
  const pendingMenu = new Set(
    past
      .filter((a) => !worked(a) && !a.disabled && a.trail.length && !completed.has(labelKey(a)))
      .map((a) => a.trail[0]),
  );
  const url = base + "/workspaces/" + slug;
  const page = await ctx.newPage();
  const side = [];
  const seen = new Set();
  const exploredPanels = new Set();
  let ready = false;
  page.setDefaultTimeout(4800);
  await ctx.addInitScript(probe);
  await ctx.addInitScript(() => {
    window.print = () => window.dispatchEvent(new Event("workspace-print"));
    window.addEventListener("workspace-print", () => {
      window.wsPrint = true;
    });
  });
  const intercept = async (route) => {
    const request = route.request(),
      u = new URL(request.url());
    const doc = request.isNavigationRequest() && request.frame() === page.mainFrame();
    if (!["http:", "https:"].includes(u.protocol)) return route.continue();
    if (
      !["GET", "HEAD"].includes(request.method()) ||
      u.origin !== base ||
      (doc && u.pathname !== new URL(url).pathname) ||
      (external && /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(u.pathname))
    ) {
      if (data.blocked.length < 12)
        data.blocked.push(request.method() + " " + u.origin + " " + request.resourceType());
      return route.abort();
    }
    try {
      if (external) return await route.continue();
      const response = await route.fetch({ timeout: 45000 });
      return await route.fulfill({ response });
    } catch {
      return route.abort();
    }
  };
  const warmup = external && slug === "agreement-preparation";
  if (!warmup) await ctx.route("**/*", intercept);
  page.on("pageerror", (e) => {
    if (ready && data.errors.length < 32) data.errors.push(short(e));
  });
  page.on("download", (d) => {
    side.push("download");
    d.cancel().catch(() => {});
  });
  page.on("filechooser", () => side.push("chooser"));
  page.on("popup", (p) => {
    side.push("popup");
    p.close().catch(() => {});
  });
  page.on("dialog", (d) => {
    side.push(d.type());
    d.dismiss().catch(() => {});
  });
  async function inventory(area = "base") {
    return page.evaluate((a) => window.workspaceProbe.list(a), area);
  }
  async function inspect(id = 0) {
    return page.evaluate((k) => window.workspaceProbe.state(k), id);
  }
  async function clean() {
    await page.keyboard.press("Escape");
    await pause(external ? 135 : 45);
    for (let i = 0; i < 2; i++) {
      const surface = await inspect();
      if (!surface.dialog && !surface.menus) break;
      if (surface.dialog) {
        const x = page
          .locator('[role="dialog"] button, [role="alertdialog"] button')
          .filter({ visible: true });
        const close = await x.evaluateAll((nodes) =>
          nodes.findIndex((n) =>
            /^(close|cancel|dismiss|back|done|not now)( |$)/i.test(
              n.ariaLabel || n.title || n.innerText.trim(),
            ),
          ),
        );
        if (close >= 0) {
          await x
            .nth(close)
            .click({ timeout: 500 })
            .catch(() => {});
          await pause(145);
        }
      }
      await page.keyboard.press("Escape");
      await pause(90);
    }
    const dismiss = page
      .locator(
        "[role=dialog] button,[role=alertdialog] button,dialog button,[aria-modal=true] button",
      )
      .filter({ visible: true });
    const index = await dismiss.evaluateAll((els) =>
      els.findIndex((e) =>
        /^(cancel|close|discard changes|back|dismiss|not now|done|stay|keep editing)( |$)/i.test(
          e.ariaLabel || e.title || e.innerText.trim(),
        ),
      ),
    );
    if (index >= 0) {
      await dismiss
        .nth(index)
        .click({ timeout: 600 })
        .catch(() => {});
      await pause(160);
    }
    if (
      external &&
      (await page.evaluate(() => getComputedStyle(document.body).pointerEvents === "none"))
    )
      await pause(210);
  }
  function record(item, trail, result) {
    data.actions.push({ ...compact(item), trail, ...result });
  }
  function restricted(item) {
    if (item.href && !item.href.startsWith("#")) return "link";
    if (item.disabled) return "disabled";
    if (skipSensitive.test(item.name)) return "permission";
    return null;
  }
  async function coords(item, area) {
    return page.evaluate(([i, a]) => window.workspaceProbe.position(i, a), [item, area]);
  }
  async function press(item, area = "base", wait = 40) {
    const reason = restricted(item);
    if (reason) return { status: reason };
    let pos = await coords(item, area);
    if (pos.skip && pos.skip !== "disabled") {
      await pause(60);
      pos = await coords(item, area);
    }
    if (pos.skip === "obscured" && area === "base") {
      const exit = page
        .getByRole("button", {
          name: /^(cancel|close dialog|dismiss|not now|discard changes|keep editing|close window)$/i,
        })
        .filter({ visible: true })
        .last();
      if (await exit.count()) await exit.click({ timeout: 520 }).catch(() => {});
      await pause(external ? 210 : 70);
      pos = await coords(item, area);
    }
    if (pos.skip && area === "base" && retry && pos.skip !== "disabled") {
      await clean();
      pos = await coords(item, area);
    }
    if (pos.skip === "obscured" && area === "base" && (retry || detail)) {
      const active = await page.evaluate((k) => window.workspaceProbe.focus(k), item.id);
      if (active) {
        await page.evaluate((k) => window.workspaceProbe.arm(k), item.id);
        await page.keyboard.press("Enter");
        await pause(50);
        const after = await page.evaluate((k) => window.workspaceProbe.read(k), item.id);
        if (after.trusted)
          return {
            status: "key",
            effect: ["Enter"],
            menuOpen: after.menus,
            dialogOpen: after.dialog,
            panel: after.panel,
          };
      }
    }
    if (pos.skip) {
      if (pos.skip === "obscured" && !data.obstruction) {
        data.obstruction = await page.evaluate(() => [
          getComputedStyle(document.body).pointerEvents,
          document
            .elementFromPoint(innerWidth / 2, innerHeight / 2)
            ?.className?.toString()
            .slice(0, 140),
          document.body.innerText.slice(-120),
        ]);
      }
      return { status: pos.skip };
    }
    const before = await page.evaluate((k) => window.workspaceProbe.arm(k), item.id);
    side.length = 0;
    if (pos.options) {
      const choice = await page.evaluateHandle((k) => window.workspaceProbe.refs.get(k), item.id);
      const available = pos.options.filter((o) => !o.disabled);
      for (const option of available)
        await choice.asElement().selectOption({ index: option.index }, { timeout: 650 });
      await choice.dispose();
      return { status: "select", options: available.map((o) => o.text) };
    }
    if (pos.tag === "a" && item.href && !item.href.startsWith("#")) return { status: "link" };
    if (item.role === "slider" || item.role === "range") {
      await page.mouse.move(pos.x, pos.y);
      await page.mouse.down();
      await page.mouse.move(pos.x + 8, pos.y, { steps: 3 });
      await page.mouse.up();
    } else await page.mouse.click(pos.x, pos.y);
    await pause(wait);
    const after = await page.evaluate((k) => window.workspaceProbe.read(k), item.id);
    if (!after.trusted && !after.inputs && !side.length && !after.down)
      return { status: "miss", panel: after.panel };
    const result = {
      status: after.trusted ? "click" : after.inputs ? "input" : "pointer",
      effect: [],
      panel: after.panel || undefined,
    };
    if (before.surface !== after.surface) result.effect.push("text length");
    if (before.mark !== after.mark) result.effect.push("state");
    if (after.inputs) result.effect.push("input");
    if (
      after.focus &&
      ["search", "text", "textarea", "number"].includes(item.role) &&
      !after.panel
    ) {
      await page.keyboard.press("Control+End");
      await page.keyboard.type(item.role === "number" ? "1" : "a");
      const changed = await page.evaluate((k) => window.workspaceProbe.read(k), item.id);
      if (changed.inputs) result.effect.push("typed");
      if (changed.focus && changed.inputs) await page.keyboard.press("Backspace");
    }
    if (before.panel !== after.panel && after.panel) result.effect.push("overlay");
    if (after.focus) result.effect.push("focus");
    if (after.menus) result.menuOpen = true;
    if (after.dialog) result.dialogOpen = true;
    if (side.length) result.effect.push(...side);
    return result;
  }
  async function reopen(path) {
    await clean();
    for (const [index, trigger] of path.entries()) {
      const hit = await press(trigger, index ? "popup" : "base", 44);
      if (!["click", "pointer", "input", "key"].includes(hit.status)) return false;
    }
    return true;
  }
  async function drill(trigger, trail = [], area = "base") {
    const label = trail.map((t) => t.name);
    const key = label.join(">") + "::" + flat(trigger);
    if (seen.has(key)) return;
    seen.add(key);
    let result;
    try {
      result = await press(trigger, area, trigger.menu ? 68 : 42);
    } catch (error) {
      record(trigger, label, { status: "error", error: short(error) });
      return;
    }
    record(trigger, label, result);
    if (!result.menuOpen && !result.dialogOpen && !result.panel) return;
    if (trail.length >= 3 || (trail.length && (!trigger.menu || trigger.role === "option"))) return;
    if (trail.length && result.menuOpen && trigger.menu !== "menu" && trigger.menu !== "listbox")
      return;
    const path = [...trail, trigger];
    let children = await inventory(result.menuOpen ? "menu" : "popup");
    if (!children.length && result.panel) {
      await pause(100);
      children = await inventory("popup");
    }
    if (trail.length && !result.menuOpen) {
      if (
        trail.some((t) => t.role === "option" || t.role === "menuitem") ||
        (area === "popup" && trigger.role === "button")
      )
        return;
    }
    const fingerprint = children.map(flat).join("_");
    if (fingerprint && exploredPanels.has(fingerprint) && !result.menuOpen) return;
    if (fingerprint) exploredPanels.add(fingerprint);
    const unique = children
      .filter((c) => !path.some((t) => flat(c) === flat(t)))
      .toSorted(
        (a, b) =>
          Number(/^(New |Open |Reset|Delete|Clear|Start over|Close)/.test(a.name)) -
          Number(/^(New |Open |Reset|Delete|Clear|Start over|Close)/.test(b.name)),
      );
    let open = true;
    for (const child of unique) {
      if (globalClock() - started > passLimit) {
        record(
          child,
          path.map((t) => t.name),
          { status: "deferred" },
        );
        continue;
      }
      if (retry && completed.has(labelKey({ ...child, trail: path.map((t) => t.name) }))) continue;
      if (trail.length && children.length > 1 && child.menu === "menu" && trigger.menu === "menu")
        continue;
      if (restricted(child)) {
        record(
          child,
          path.map((t) => t.name),
          { status: restricted(child) },
        );
        continue;
      }
      if (!open) {
        const ok = await reopen(path);
        if (!ok) {
          record(
            child,
            path.map((t) => t.name),
            { status: "parent unavailable" },
          );
          continue;
        }
      }
      const length = data.actions.length;
      await drill(child, path, "popup");
      open =
        data.actions.length === length ||
        ["disabled", "link", "obscured", "permission"].includes(data.actions.at(-1)?.status);
    }
  }
  try {
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    data.http = response?.status();
    if (data.http !== 200) throw Error("HTTP " + data.http);
    await page.waitForFunction(() => document.querySelectorAll("main button").length > 5, null, {
      timeout: 30000,
    });
    await page.evaluate(() => document.fonts.ready);
    await pause(external ? 1900 : 400);
    ready = true;
    if (external) {
      await page
        .waitForFunction(
          () =>
            !document.querySelector("[data-ready=false]") &&
            document.querySelectorAll("main button").length > 8,
          null,
          { timeout: 6800 },
        )
        .catch(() => {});
      await pause(retry ? 4300 : 1800);
    }
    if (external)
      await page
        .waitForFunction(() => window.workspaceProbe.ready() >= 12, null, { timeout: 24000 })
        .catch(() => {});
    if (warmup)
      await page
        .getByRole("button", { name: "Review & send" })
        .last()
        .click({ trial: true, timeout: 45000 })
        .catch(() => {});
    if (warmup) await ctx.route("**/*", intercept);
    const root = await inventory();
    data.initial = root.map(compact);
    if (!retry || !earlier?.initial || root.length > earlier.initial.length)
      await page.screenshot({ path: join(dir, slug + ".png"), timeout: 24000 }).catch(() => {});
    const save = () => (retry ? Promise.resolve() : writeFile(filename, JSON.stringify(data)));
    await save();
    if (mode === "inventory") return;
    if (replay) {
      if (!retry || !earlier) throw Error("Replay requires a previous scan and RETRY");
      const pending = new Map();
      for (const control of [...(earlier.initial || []), ...past]) {
        if (!completed.has(labelKey(control)) && !restricted(control)) {
          pending.set(labelKey(control), control);
        }
      }
      // Keep siblings in the same panel whenever it stays open. Re-locate after
      // every transition: an editor may replace an entire ribbon or dialog.
      const sections = Map.groupBy([...pending.values()], (a) => JSON.stringify(a.trail || []));
      let serial = 0;
      async function locate(control, area) {
        const actual = await inventory(area);
        const found = actual.find((el) => flat(el) === flat(control));
        return found && !restricted(found) ? found : null;
      }
      async function traverse(trail) {
        await clean();
        let area = "base";
        for (const [level, name] of trail.entries()) {
          const trigger = (await inventory(area)).find((el) => el.name === name && !restricted(el));
          if (!trigger) return null;
          let result;
          if (level > 0 && trigger.menu === "menu") {
            const p = await coords(trigger, area);
            if (!p.skip) {
              await page.mouse.move(p.x, p.y);
              await pause(270);
              if ((await inspect()).menus) result = { panel: true };
            }
          }
          if (!result) result = await press(trigger, area, external ? 185 : 85);
          if (result.status && !worked(result)) return null;
          area = result.panel || result.dialogOpen || result.menuOpen ? "popup" : "base";
        }
        return area;
      }
      async function reset() {
        if (!external)
          await page.evaluate(() => {
            localStorage.clear();
            sessionStorage.clear();
          });
        await page.reload({ waitUntil: "domcontentloaded", timeout: 36000 });
        await page.waitForFunction(() => window.workspaceProbe.ready() > 8, null, {
          timeout: 20000,
        });
        await pause(external ? 2900 : 490);
      }
      const groups = [...sections].toSorted(
        ([a, x], [b, y]) => Number(b === "[]") - Number(a === "[]") || y.length - x.length,
      );
      for (const [s, controls] of groups) {
        if (globalClock() - started > passLimit) break;
        const trail = JSON.parse(s);
        if (!trail.length && process.env.CHILD_ONLY) continue;
        if (trail.length && process.env.ROOT_ONLY) continue;
        let area = null,
          misses = 0;
        const ordered = controls.toSorted(
          (a, b) =>
            Number(unstable.test(a.name)) - Number(unstable.test(b.name)) ||
            b.n - a.n ||
            (retry % 2 ? b.xy[1] - a.xy[1] : a.xy[1] - b.xy[1]),
        );
        for (const control of ordered) {
          if (globalClock() - started > passLimit || page.isClosed()) break;
          try {
            if (misses >= 2 && serial < (external ? 1 : 4) && !warmup) {
              serial++;
              await reset();
              area = null;
              misses = 0;
            }
            let el = area ? await locate(control, area) : null;
            if (!el) {
              area = await traverse(trail);
              if (area) el = await locate(control, area);
            }
            if (!el) {
              misses++;
              record(control, trail, { status: area ? "unavailable" : "parent unavailable" });
              if (misses >= 3 && !area) break;
              continue;
            }
            const tap = await press(el, area, external ? 90 : 55);
            if (!worked(tap) && tap.status !== "disabled") {
              const active = await page.evaluate((id) => window.workspaceProbe.focus(id), el.id);
              if (active) {
                const key = ["range", "slider", "spinbutton", "number"].includes(el.role)
                  ? "ArrowUp"
                  : el.role === "checkbox"
                    ? "Space"
                    : "Enter";
                const before = await page.evaluate((id) => window.workspaceProbe.arm(id), el.id);
                await page.keyboard.press(key);
                await pause(80);
                const now = await page.evaluate((id) => window.workspaceProbe.read(id), el.id);
                if (
                  now.trusted ||
                  now.inputs ||
                  (now.key &&
                    (before.mark !== now.mark ||
                      before.panel !== now.panel ||
                      before.surface !== now.surface))
                ) {
                  tap.status = "key";
                  tap.effect = [key, now.trusted ? "click" : now.inputs ? "input" : "state"];
                  tap.panel = now.panel;
                }
              }
            }
            record(el, trail, tap);
            misses = worked(tap) ? 0 : misses + 1;
            if ((area === "base" && tap.panel) || (area === "popup" && !tap.panel)) {
              if (tap.panel) await clean();
              area = null;
            }
          } catch (e) {
            record(control, trail, { status: "error", error: short(e) });
            area = null;
          }
        }
      }
      data.finished = true;
      return;
    }
    if (simple) {
      const targets = root.filter(
        (item) => !completed.has(labelKey(item)) && !item.disabled && !restricted(item),
      );
      const sorted = targets.toSorted((a, b) => {
        if (keyMode)
          return (
            keyboardOrder(a) - keyboardOrder(b) ||
            b.n - a.n ||
            (retry % 2 ? b.xy[1] - a.xy[1] : a.xy[1] - b.xy[1])
          );
        if (retry === 3)
          return (
            b.n - a.n ||
            Number(unstable.test(a.name)) - Number(unstable.test(b.name)) ||
            a.xy[1] - b.xy[1]
          );
        if (retry === 4)
          return (
            Number(unstable.test(a.name)) - Number(unstable.test(b.name)) ||
            b.n - a.n ||
            b.xy[0] - a.xy[0] ||
            b.xy[1] - a.xy[1]
          );
        if (retry > 4) return b.xy[0] - a.xy[0] || b.xy[1] - a.xy[1];
        return retryPriority(a) - retryPriority(b) || b.n - a.n || b.xy[1] - a.xy[1];
      });
      let failures = 0;
      let restarts = 0;
      for (const item of sorted) {
        if (globalClock() - started > passLimit || page.isClosed()) break;
        try {
          if (keyMode) {
            const focused = await page.evaluate((i) => {
              const bridge = window.workspaceProbe;
              const el = bridge.refs.get(i.id);
              if (!el?.isConnected || el.disabled || el.closest("[inert],[hidden]")) return false;
              el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
              return bridge.focus(i.id);
            }, item);
            if (focused && !["select", "combobox"].includes(item.role)) {
              const k = ["slider", "range", "spinbutton", "number"].includes(item.role)
                ? "ArrowUp"
                : item.role === "checkbox"
                  ? "Space"
                  : item.role === "text" || item.role === "search" || item.role === "textarea"
                    ? "a"
                    : "Enter";
              const start = await page.evaluate((i) => window.workspaceProbe.arm(i), item.id);
              await page.keyboard.press(k);
              await pause(40);
              const result = await page.evaluate((i) => window.workspaceProbe.read(i), item.id);
              if (
                result.trusted ||
                result.inputs ||
                (result.key &&
                  (start.mark !== result.mark ||
                    result.panel !== start.panel ||
                    result.surface !== start.surface))
              ) {
                record(item, [], {
                  status: "key",
                  effect: [k, result.trusted ? "click" : result.inputs ? "input" : "state"],
                  panel: result.panel,
                });
                if (result.panel) await clean();
                if (result.inputs && k === "a" && result.focus)
                  await page.keyboard.press("Backspace");
                failures = 0;
                continue;
              }
            }
          }
          const tap = await press(item, "base", retry > 2 ? 62 : 32);
          if (["obscured", "miss", "unavailable"].includes(tap.status) && retry >= 3) {
            const focus = await page.evaluate((k) => window.workspaceProbe.focus(k), item.id);
            if (focus) {
              const key = ["slider", "spinbutton", "range"].includes(item.role)
                ? "ArrowRight"
                : item.role === "checkbox"
                  ? "Space"
                  : "Enter";
              await page.evaluate((k) => window.workspaceProbe.arm(k), item.id);
              await page.keyboard.press(key);
              await pause(50);
              const state = await page.evaluate((k) => window.workspaceProbe.read(k), item.id);
              if (state.inputs || state.trusted) {
                tap.status = "key";
                tap.effect = [key];
                tap.panel = state.panel;
              }
            }
          }
          record(item, [], tap);
          if (tap.panel || tap.menuOpen || tap.dialogOpen || tap.status === "miss") await clean();
          if (worked(tap)) failures = 0;
          else failures++;
          if (failures === 3) {
            await page.keyboard.press("Escape");
            await page.keyboard.press("Escape");
            await pause(320);
            if (restarts < 2 && (!external || !warmup) && retry >= 4) {
              restarts++;
              await page.reload({ waitUntil: "domcontentloaded", timeout: 36000 });
              await page
                .waitForFunction(() => window.workspaceProbe.ready() > 8, null, { timeout: 12000 })
                .catch(() => {});
              await pause(external ? 1700 : 550);
              failures = 0;
            }
          }
        } catch (e) {
          record(item, [], { status: "error", error: short(e) });
        }
      }
      data.finished = true;
      return;
    }
    if (detail) {
      const changes = new Set(root.map(flat));
      const candidates = root.filter(
        (item) =>
          !restricted(item) &&
          (!tabsOnly || item.role === "tab" || ribbon.test(item.name)) &&
          (item.role === "tab" ||
            ribbon.test(item.name) ||
            item.menu === "menu" ||
            item.role === "combobox" ||
            item.role === "summary" ||
            /^More |^Show |^Open .*(panel|menu)|^New doc$/.test(item.name)),
      );
      for (const item of candidates) {
        if (globalClock() - started > passLimit) break;
        try {
          await clean();
          const tap = await press(item, "base", 105);
          record(item, [], tap);
          if (!worked(tap)) continue;
          const panel = tap.panel || tap.menuOpen;
          const area = panel ? "popup" : "base";
          let exposed = await inventory(area);
          if (globalClock() - started > passLimit) break;
          if (!panel)
            exposed = exposed.filter(
              (c) =>
                !changes.has(flat(c)) &&
                [
                  "button",
                  "menuitem",
                  "checkbox",
                  "select",
                  "combobox",
                  "slider",
                  "radio",
                  "tab",
                  "range",
                  "switch",
                  "summary",
                ].includes(c.role),
            );
          for (const child of exposed) {
            if (globalClock() - started > passLimit) break;
            const route = { ...child, trail: [item.name] };
            if (completed.has(labelKey(route)) || restricted(child)) {
              if (restricted(child)) record(child, [item.name], { status: restricted(child) });
              continue;
            }
            if (
              (area === "popup" && !(await inspect()).panel) ||
              (area === "base" && (await coords(child, area)).skip)
            ) {
              await clean();
              await press(item, "base", 95);
            }
            await drill(child, [item], area);
            if (area === "base" && (await inspect()).panel) await clean();
          }
        } catch (e) {
          record(item, [], { status: "error", error: short(e) });
        }
      }
      data.finished = true;
      return;
    }
    const work = root
      .filter((i) => !retry || !completed.has(labelKey(i)) || pendingMenu.has(i.name))
      .toSorted((a, b) => {
        if (!retry) return score(a) - score(b);
        if (retry === 1) return retryPriority(a) - retryPriority(b) || b.xy[1] - a.xy[1];
        if (retry === 2) return Number(!a.menu) - Number(!b.menu) || b.xy[1] - a.xy[1];
        return b.xy[1] - a.xy[1] || b.xy[0] - a.xy[0];
      });
    for (const [i, item] of work.entries()) {
      if (globalClock() - started > passLimit) {
        record(item, [], { status: "deferred" });
        continue;
      }
      try {
        if ((await inspect()).panel) await clean();
        if (retry && item.role === "button" && item.menu === "menu" && item.name !== "Toggle theme")
          await pause(50);
        await drill(item);
        const recent = data.actions.at(-1);
        if (recent?.menuOpen || recent?.panel || recent?.dialogOpen) await clean();
        if (!retry && i % 12 === 0) await save();
      } catch (error) {
        record(item, [], { status: "error", error: short(error) });
        if (page.isClosed()) break;
      }
    }
    data.finished = true;
  } catch (error) {
    data.error = short(error);
  } finally {
    if (earlier) {
      data.attempts = [
        ...(earlier.attempts || [
          { at: earlier.renderedAt, count: earlier.initial?.length, error: earlier.error },
        ]),
        { at: data.renderedAt, count: data.initial?.length, error: data.error },
      ];
      if (earlier.initial && (!data.initial || earlier.initial.length > data.initial.length))
        data.initial = earlier.initial;
      for (const action of data.actions) action.round = retry;
      data.actions = [...past, ...data.actions];
      data.errors = [...earlier.errors, ...data.errors];
      data.blocked = [...new Set([...earlier.blocked, ...data.blocked])];
      if (earlier.finished) {
        data.finished = true;
        data.http = earlier.http;
        delete data.error;
      }
    }
    await writeFile(filename, JSON.stringify(data));
    await ctx.close().catch(() => {});
    console.log(
      slug,
      data.http,
      data.initial?.length,
      data.actions.length,
      data.actions.filter((a) => worked(a)).length,
      data.error || "",
    );
  }
}
async function worker() {
  while (queue.length) {
    const slug = queue.shift();
    if (
      retry &&
      !detail &&
      !process.env.REFRESH_INVENTORY &&
      existsSync(join(dir, slug + ".json"))
    ) {
      const prior = JSON.parse(await readFile(join(dir, slug + ".json"), "utf8"));
      const ok = new Set(prior.actions.filter(worked).map(labelKey));
      if (
        simple &&
        prior.finished &&
        prior.initial?.length >= 10 &&
        prior.initial.every((a) => ok.has(labelKey(a)) || a.disabled || a.href)
      )
        continue;
      if (
        prior.finished &&
        prior.initial?.length >= 10 &&
        prior.actions.every(
          (a) =>
            worked(a) ||
            ok.has(labelKey(a)) ||
            a.disabled ||
            ["link", "permission"].includes(a.status),
        )
      )
        continue;
    }
    if (process.env.RESUME && existsSync(join(dir, slug + ".json"))) {
      const last = JSON.parse(await readFile(join(dir, slug + ".json"), "utf8"));
      if (last.finished) continue;
    }
    try {
      await explore(slug, process.env.MODE);
    } catch (e) {
      console.warn(slug, short(e));
    }
  }
}
try {
  await Promise.all(Array.from({ length: Number(process.env.JOBS || 3) }, worker));
} finally {
  await browser.close();
  if (server) await server.close();
}
