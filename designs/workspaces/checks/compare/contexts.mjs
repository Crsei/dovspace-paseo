// Repeat controls which depend on a previous selection, ribbon or open panel.
// Only anonymous contexts are used. The public reference cannot send writes.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { probe } from "./probe.mjs";
const [stage, ...slugs] = process.argv.slice(2);
if (!slugs.length || !["source", "after"].includes(stage))
  throw Error("Specify source or after followed by route slugs");
const external = stage === "source";
const root = join(process.env.WS_COMPARE || "verify-output/compare", stage);
const origin = new URL(
  external
    ? "https://shadcnblocks-admin.vercel.app"
    : process.env.WS_URL || "http://127.0.0.1:4176",
);
if (!external && !["127.0.0.1", "localhost"].includes(origin.hostname))
  throw Error("Expected a local showcase");
const browser = await chromium.launch({
  executablePath:
    process.env.WS_CHROME ||
    (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined),
  args: ["--mute-audio", "--enable-unsafe-swiftshader"],
  ...(external && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
});
const identity = (a) => JSON.stringify([a.trail || [], a.role, a.name, a.n]);
const success = new Set(["key", "click", "pointer", "select", "input"]);
const protectedAction =
  /\b(sign in$|sign up|log out|login$|purchase|checkout now|send email|share via|invite|go live|start live|connect account|buy now|allow access|request permission|share screen|capture screen|start streaming|camera device|microphone input)\b/i;
const wait = (ms) => new Promise((f) => setTimeout(f, ms));
const rank = (item) =>
  /^(?:Collapse|Remove|Delete|Clear|Lock |Hide |Add |Close|Cancel|Undo|Paste|Toggle |Table$|Play$|Export|Reset)/.test(
    item.name,
  )
    ? 3
    : item.name === "Insert block" || item.name === "Move or edit block"
      ? 0
      : 1;
async function check(slug) {
  if (!/^[a-z0-9-]+$/.test(slug)) throw Error(slug);
  const file = join(root, slug + ".json");
  const data = JSON.parse(await readFile(file, "utf8"));
  const done = new Set(data.actions.filter((a) => success.has(a.status)).map(identity));
  const pending = [
    ...new Map(
      [...data.initial, ...data.actions]
        .filter(
          (a) =>
            !a.disabled &&
            !a.href &&
            (!external || !protectedAction.test(a.name)) &&
            !done.has(identity(a)) &&
            (!external || !a.trail?.length),
        )
        .map((a) => [identity(a), a]),
    ).values(),
  ];
  if (!pending.length) return;
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
    permissions: [],
    acceptDownloads: false,
    serviceWorkers: "block",
  });
  page.on("pageerror", (e) => data.errors.push(e.message.slice(0, 140)));
  page.on("download", (d) => d.cancel().catch(() => {}));
  page.on("filechooser", () => {});
  page.on("popup", (p) => p.close().catch(() => {}));
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  const path = "/workspaces/" + slug;
  await page.context().route("**/*", async (r) => {
    const req = r.request(),
      url = new URL(req.url());
    if (!["http:", "https:"].includes(url.protocol)) return r.continue();
    if (
      !["GET", "HEAD"].includes(req.method()) ||
      url.origin !== origin.origin ||
      (req.isNavigationRequest() && url.pathname !== path) ||
      (external &&
        (req.resourceType() === "media" || /\.(mp3|wav|ogg|flac|aac|m4a)$/i.test(url.pathname)))
    )
      return r.abort();
    if (!external) {
      try {
        return await r.fulfill({ response: await r.fetch() });
      } catch {
        return r.abort();
      }
    }
    return r.continue();
  });
  await page.addInitScript(probe);
  await page.addInitScript(() => {
    window.print = () => {};
  });
  const list = async () =>
    page.evaluate(() => [
      ...window.workspaceProbe.list("popup"),
      ...window.workspaceProbe.list("base"),
    ]);
  const clean = async () => {
    await page.keyboard.press("Escape");
    await wait(external ? 190 : 65);
    if (slug === "owner-list") {
      const button = page
        .locator("main button")
        .and(
          page.getByRole("button", {
            name: /^(Close record|Close panel|Close details|Close expanded record|Close record details|Close|Collapse sidebar)$/i,
          }),
        )
        .last();
      if (await button.isVisible()) await button.click({ timeout: 750 }).catch(() => {});
      const screens = page.getByRole("tab", { name: /^Screens\b/ });
      if (
        (await screens.isVisible()) &&
        !(await page.getByRole("button", { name: "Collapse Aiko Tanaka", exact: true }).count())
      ) {
        await screens.click({ timeout: 900 }).catch(() => {});
        await wait(220);
        if (
          external &&
          !(await page.getByRole("button", { name: "Collapse Aiko Tanaka", exact: true }).count())
        )
          await load();
      }
    }
  };
  const load = async () => {
    if (!external && page.url().startsWith(origin.origin))
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await page.goto(origin.origin + path, { waitUntil: "domcontentloaded", timeout: 33000 });
        await page.waitForFunction(() => window.workspaceProbe.ready() >= 10, null, {
          timeout: external ? 33000 : 5500,
        });
        break;
      } catch (error) {
        if (external || attempt) throw error;
      }
    }
    await page.evaluate(() => document.fonts.ready);
    await wait(external ? 4600 : 340);
  };
  async function pressId(id, role, gesture = false) {
    const ref = await page.evaluateHandle((k) => window.workspaceProbe.refs.get(k), id);
    const el = ref.asElement();
    if (!el) return null;
    const before = await page.evaluate((k) => window.workspaceProbe.arm(k), id);
    if (role === "select") {
      const opts = await el.evaluate((e) =>
        Array.from(e.options, (o) => o.index).filter((i) => !e.options[i].disabled),
      );
      if (!opts.length) return null;
      await el.selectOption({ index: opts.at(-1) }, { timeout: 1000 });
      await ref.dispose();
      return { status: "select", effect: ["input"] };
    }
    const custom = await el.evaluate(
      (e) => e.namespaceURI?.includes("svg") || e.localName === "label",
    );
    if (slug === "photo-development") {
      const toggle = await el.evaluateHandle(
        (e) => e.closest("details:not([open])")?.querySelector("summary") || null,
      );
      if (toggle.asElement()) {
        await toggle
          .asElement()
          .click({ timeout: 1200 })
          .catch(() => {});
        await wait(240);
      }
      await toggle.dispose();
    }
    const scroll = async () => {
      await el.evaluate((e) =>
        e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }),
      );
      await wait(external ? 95 : 42);
    };
    await scroll();
    if (gesture || role === "slider" || role === "range") {
      const rect = await el.boundingBox();
      if (rect) {
        await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
        await page.mouse.down();
        await page.mouse.move(rect.x + rect.width / 2 + 6, rect.y + rect.height / 2 + 3, {
          steps: 3,
        });
        await page.mouse.up();
      }
    } else {
      if (role === "radio" || role === "checkbox") {
        const label = await el.evaluateHandle((e) => e.closest("label") || e);
        await label
          .asElement()
          ?.click({ timeout: 900 })
          .catch(() => {});
        await label.dispose();
      } else if (custom) await el.press("Enter", { timeout: 600 }).catch(() => {});
      else await el.click({ timeout: 750 }).catch(() => {});
    }
    await wait(external ? 80 : 45);
    let r = await page.evaluate((k) => window.workspaceProbe.read(k), id);
    if (!r.inputs && !r.down && !r.trusted && !r.key && (await el.isVisible())) {
      await el
        .press(
          ["number", "range", "slider"].includes(role)
            ? "ArrowRight"
            : ["radio", "checkbox"].includes(role)
              ? "Space"
              : "Enter",
          { timeout: 540 },
        )
        .catch(() => {});
      await wait(65);
      r = await page.evaluate((k) => window.workspaceProbe.read(k), id);
    }
    await ref.dispose();
    const changes =
      r.mark !== before.mark || r.panel !== before.panel || r.surface !== before.surface;
    if (!r.trusted && !r.down && !r.inputs && !(r.key && changes)) return null;
    const effect = [];
    if (changes) effect.push("state");
    if (r.inputs) effect.push("input");
    if (r.panel) effect.push("overlay");
    if (gesture && r.down) effect.push("drag");
    return {
      status: r.trusted ? "click" : r.down ? "pointer" : r.inputs ? "input" : "key",
      effect,
    };
  }
  async function setup(name) {
    const candidates = await list();
    const el = candidates.find(
      (t) =>
        !t.href && !t.disabled && (name instanceof RegExp ? name.test(t.name) : t.name === name),
    );
    if (!el || (external && protectedAction.test(el.name))) return false;
    const r = await pressId(el.id, el.role);
    await wait(60);
    return !!r;
  }
  async function prepare(trail) {
    if (!external) {
      if (slug.startsWith("knowledge-pages") && trail[0] === "Comments") {
        await setup("Home");
        if (slug === "knowledge-pages-2" && (await page.locator(".nk-block").count()) < 23) {
          const kinds = [
            "Text",
            "Heading 1",
            "Heading 2",
            "Heading 3",
            "To-do list",
            "Bulleted list",
            "Numbered list",
            "Toggle list",
            "Quote",
            "Callout",
            "Code",
            "Divider",
            "Image",
            "File",
            "Link to page",
            "Database",
          ];
          for (const kind of kinds) {
            await page
              .locator('main button[aria-label="Insert block"]')
              .first()
              .click({ timeout: 1300 });
            await page.getByRole("menuitem", { name: kind, exact: true }).click({ timeout: 1000 });
            await wait(75);
          }
          const links = page.getByLabel("Link destination").first();
          if (await links.isVisible()) await links.selectOption({ index: 1 });
        }
      }
      if (["design-studio", "interface-design"].includes(slug) && trail[0] === "Text") {
        await setup("Assets");
        await setup("Card");
        await setup("Inspector");
      }
      if (slug === "document-control" && trail[0] === "AI chat") {
        await page
          .locator("main tbody tr")
          .filter({ hasText: "HBR-MEP-3003" })
          .first()
          .click({ timeout: 2200 });
      }
      if (slug === "word-processor" && trail[0] === "View") await setup("Revisions and comments");
      if (slug === "image-studio") {
        await page.keyboard.press("v");
        await wait(120);
        if (!(await page.locator(".ph-guide").count())) await setup("Show transform controls");
      }
      if (slug === "radial-scene") await setup("Cube");
      if (["notebook", "minimal-notebook"].includes(slug)) await setup("Add page");
      if (slug === "mastering") {
        if (trail[0] === "Play") {
          await setup("Release");
          await page
            .getByRole("button", { name: "Play", exact: true })
            .last()
            .click({ timeout: 1200 });
          return;
        }
        if (trail[0] === "Master") {
          await setup("Master");
          const play = page.getByRole("button", { name: "Play", exact: true }).last();
          await play.click({ timeout: 1200 });
          return;
        }
      }
      const pages = /Page (\d+) of (\d+)/.exec(trail[1] || "");
      if (pages && ["word-processor", "document-editing"].includes(slug)) {
        await setup("Insert");
        for (let i = 0; i < 6; i++) {
          const current = (await list()).find((x) => /^Page \d+ of \d+$/.test(x.name));
          if (!current || Number(current.name.split(" ").at(-1)) >= Number(pages[2])) break;
          await setup(slug === "word-processor" ? "Page Break" : "Page break");
        }
        const switchPage = (await list()).find((x) => /^Page \d+ of \d+$/.test(x.name));
        if (switchPage && switchPage.name !== trail[1]) {
          await setup(switchPage.name);
          await setup("Page " + pages[1]);
        }
      }
      if (
        slug === "document-editing" &&
        !pages &&
        trail[0] &&
        [
          "Draw",
          "Design",
          "Layout",
          "Review",
          "References",
          "View",
          "Comments",
          "AI chat",
        ].includes(trail[0])
      ) {
        await setup("Insert");
        for (const item of ["Cover page", "Blank page", "Page break"]) {
          await setup(item);
          await clean();
        }
        if (["View", "AI chat"].includes(trail[0])) await setup("Comments");
        if (trail[0] === "Review") {
          if (!(await setup("Navigation"))) {
            await setup("View");
            await setup("Navigation pane");
          }
        }
        if (trail[1] === "Reading") {
          await setup("Editing");
          await setup("Reading");
        }
      }
      if (
        slug === "pdf-workbench" &&
        ["Draw", "Comments", "Text", "Properties"].includes(trail[0])
      ) {
        await setup("Edit");
        await setup("Page numbers");
        for (let n = 0; n < 2; n++) {
          await setup("Arrow");
          const box = await page.locator("main .lg-page").first().boundingBox();
          if (box) {
            const x = box.x + box.width * 0.5,
              y = box.y + 100 + n * 48;
            await page.mouse.move(x, y);
            await page.mouse.down();
            await page.mouse.move(x + 86, y + 28, { steps: 4 });
            await page.mouse.up();
          }
        }
      }
      if (slug === "pdf-editor" && trail[0] === "Page") {
        await setup("Page");
        await setup("Add bookmark");
      }
      if (slug === "whiteboard" && trail[0]?.startsWith("More compact")) {
        const el = page
          .locator("main [data-piece]")
          .and(page.getByRole("button", { name: trail[0], exact: true }))
          .first();
        await el.dblclick({ timeout: 900 }).catch(() => {});
        return;
      }
      if (slug === "whiteboard" && trail[0] === "Layers") {
        if (!(await page.locator(".dw-layer").count())) await setup("Layers");
        return;
      }
      if (slug === "slide-studio" && trail[0] && trail[0] !== "File") await setup("Comments");
    }
    for (const part of trail) await setup(part);
    if (["onboarding-tracker", "sales-pipeline"].includes(slug)) {
      if (trail[0] === "Sort") await setup("Add sort");
      if (trail[0] === "Group") await setup("Add group");
    }
  }
  let count = 0;
  try {
    await load();
    const groups = Map.groupBy(pending, (item) => JSON.stringify(item.trail || []));
    let first = true;
    for (const [key, items] of groups) {
      const trail = JSON.parse(key);
      if (!first && !external) await load();
      first = false;
      let refresh = true;
      for (const item of items.toSorted(
        (a, b) =>
          (slug === "owner-list"
            ? Number(b.name.startsWith("Collapse ")) - Number(a.name.startsWith("Collapse "))
            : 0) ||
          rank(a) - rank(b) ||
          b.n - a.n ||
          b.xy[1] - a.xy[1],
      )) {
        try {
          if (refresh) await prepare(trail);
          const identify = (t) =>
            t.name === item.name &&
            t.role === item.role &&
            t.n === item.n &&
            !t.href &&
            !t.disabled;
          let el = (await list()).find(identify);
          if (!el && !refresh && trail.length) {
            await clean();
            await prepare(trail);
            el = (await list()).find(identify);
          }
          if (
            !el &&
            external &&
            slug === "minimal-notebook" &&
            ["Move note", "Resize note"].includes(item.name)
          ) {
            const handle = page.locator('main button[aria-label="' + item.name + '"]').nth(item.n);
            const parent = handle.locator("..");
            await parent.evaluate((e) => e.scrollIntoView({ block: "center" })).catch(() => {});
            await parent.hover({ timeout: 850 }).catch(() => {});
            await parent.click({ timeout: 500, position: { x: 20, y: 12 } }).catch(() => {});
            await wait(90);
            if (await handle.isVisible()) {
              const id = await handle.evaluate(
                (e) =>
                  window.workspaceProbe
                    .list("base")
                    .find((t) => window.workspaceProbe.refs.get(t.id) === e)?.id,
              );
              if (id) el = { ...item, id };
            }
          }
          if (
            !el &&
            !external &&
            trail.length &&
            ["menuitem", "menuitemcheckbox", "menuitemradio"].includes(item.role)
          ) {
            await load();
            await prepare(trail);
            el = (await list()).find(identify);
          }
          refresh = false;
          if (!el) continue;
          const r = await pressId(el.id, el.role, external && slug === "minimal-notebook");
          if (!r) continue;
          data.actions.push({ ...item, ...r, trail, round: 12 });
          count++;
          if (external && slug === "owner-list" && item.name.startsWith("Collapse ")) {
            await setup(item.name.replace("Collapse ", "Expand "));
          }
          if (slug === "whiteboard" && trail[0] === "Layers") continue;
          if (external || !item.role.startsWith("menuitem")) await clean();
          else {
            if (trail.length === 1 || !/^Page \d+ of/.test(trail[1])) await load();
            refresh = true;
          }
        } catch (error) {
          console.log(slug, item.name, error.message.slice(0, 85));
        }
      }
    }
    await writeFile(file, JSON.stringify(data));
    console.log(slug, count, "of", pending.length);
  } finally {
    await page.close();
  }
}
async function worker() {
  while (slugs.length)
    try {
      await check(slugs.shift());
    } catch (e) {
      console.error(e.message.slice(0, 150));
    }
}
try {
  await Promise.all(Array.from({ length: Number(process.env.JOBS || 2) }, worker));
} finally {
  await browser.close();
}
