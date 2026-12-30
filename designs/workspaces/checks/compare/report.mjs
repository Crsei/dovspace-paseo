import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const capture = process.env.WS_COMPARE || "verify-output/compare";
const results = process.env.WS_RESULTS || "verify-output";
const out = join(results, "parity");
const stages = ["source", "before", "after"];
const routes = JSON.parse(await readFile("src/routes.json", "utf8"));
const findings = JSON.parse(await readFile(new URL("./findings.json", import.meta.url), "utf8"));
const success = new Set(["click", "pointer", "key", "select", "input"]);
const nameOf = (item) => [...(item.trail || []), item.name].join(" › ");
const identity = (item) => JSON.stringify([item.trail || [], item.role, item.name, item.n]);
const folders = ["source", "before", "after", "mobile", "local-mobile"];
for (const key of folders) await mkdir(join(out, key), { recursive: true });
function controls(data) {
  const rows = new Map();
  for (const item of [...(data.initial || []), ...data.actions]) {
    const key = identity(item);
    const entry = rows.get(key) || {
      name: nameOf(item),
      role: item.role,
      number: item.n + 1,
      menu: !!item.trail?.length,
      disabled: !!item.disabled,
      link: !!item.href,
      status: item.disabled ? "disabled" : "unknown",
      attempts: 0,
      effect: [],
    };
    if (item.status) {
      entry.attempts++;
      if (!success.has(entry.status) || success.has(item.status)) {
        entry.status = item.status;
        if (success.has(item.status)) entry.disabled = false;
      }
      if (success.has(item.status))
        entry.effect = [...new Set([...entry.effect, ...(item.effect || [])])];
      if (item.options?.length) entry.options = item.options;
    } else {
      entry.root = true;
      entry.enabledAtStart = !item.disabled && !item.href;
    }
    rows.set(key, entry);
  }
  return [...rows.values()].map((row) => Object.assign(row, { hit: success.has(row.status) }));
}
function counts(list) {
  const usable = list.filter((r) => !r.disabled && !r.link && r.status !== "permission");
  const triggered = usable.filter((r) => r.hit);
  return {
    triggered: triggered.length,
    usable: usable.length,
    initial: usable.filter((r) => r.enabledAtStart).length,
    triggeredInitial: triggered.filter((r) => r.enabledAtStart).length,
    unresolved: usable.length - triggered.length,
    buttons: triggered.filter((r) => ["button", "tab"].includes(r.role)).length,
    submenus: triggered.filter((r) => r.menu).length,
    disabled: list.filter((r) => r.disabled).length,
    excluded: list.length - usable.length - list.filter((r) => r.disabled).length,
  };
}
const metrics = { source: [], before: [], after: [] };
function sum(key) {
  return counts(metrics[key]);
}
function pngPath(folder, slug) {
  return join(folder, slug + ".png");
}
async function screenshot(folder, slug, path) {
  if (!existsSync(path)) return false;
  await sharp(path)
    .webp({ quality: 88 })
    .toFile(join(out, folder, slug + ".webp"));
  return true;
}
const fallback = process.env.WS_REFERENCE;
const data = [];
const acceptance = JSON.parse(await readFile(join(results, "actions/report.json"), "utf8"));
const rendering = JSON.parse(await readFile(join(results, "report.json"), "utf8"));
const records = [];
for (const { slug, name, category } of routes) {
  if (!findings[slug]) throw Error("Missing review for " + slug);
  const row = {
    slug,
    name,
    category,
    findings: findings[slug],
    states: {},
    screens: {},
    flow: acceptance.report.find((x) => x.slug === slug)?.action,
  };
  const reference = pngPath(join(capture, "desktop"), slug);
  const refreshed =
    existsSync(reference) &&
    !JSON.parse(await readFile(join(capture, "desktop", slug + ".json"), "utf8")).metrics?.pending;
  const chosen = refreshed ? reference : pngPath(join(capture, "source"), slug);
  const useFallback = fallback && (process.env.WS_EARLIER || "").split(",").includes(slug);
  const original = useFallback ? pngPath(fallback, slug) : chosen;
  row.earlier = !!useFallback;
  row.screens.source = await screenshot("source", slug, original);
  const baseline = pngPath(join(capture, "base-images"), slug);
  row.screens.before = await screenshot(
    "before",
    slug,
    existsSync(baseline) ? baseline : pngPath(join(capture, "before"), slug),
  );
  row.screens.after = await screenshot("after", slug, pngPath(join(results, "desktop"), slug));
  row.screens.mobile = await screenshot("mobile", slug, pngPath(join(capture, "mobile"), slug));
  row.screens["local-mobile"] = await screenshot(
    "local-mobile",
    slug,
    pngPath(join(results, "mobile"), slug),
  );
  for (const stage of stages) {
    const path = join(capture, stage, slug + ".json");
    if (!existsSync(path)) {
      row.states[stage] = { list: [], counts: counts([]), error: "Missing" };
      continue;
    }
    const source = JSON.parse(await readFile(path, "utf8"));
    const list = controls(source);
    metrics[stage].push(...list);
    row.states[stage] = {
      list,
      counts: counts(list),
      error: source.error,
      events: source.errors.length,
    };
    for (const r of list)
      records.push([
        slug,
        stage,
        r.name,
        r.number,
        r.role,
        r.status,
        r.hit,
        r.attempts,
        r.effect.join(" / "),
        r.root ? "initial" : r.menu ? "expanded" : "other state",
        r.disabled
          ? "disabled"
          : r.link || r.status === "permission"
            ? "excluded"
            : r.hit
              ? "triggered"
              : "unconfirmed",
      ]);
  }
  data.push(row);
}
const totals = Object.fromEntries(stages.map((stage) => [stage, sum(stage)]));
const version = rendering.version;
if (
  !rendering.libraryPassed ||
  !acceptance.libraryPassed ||
  rendering.report.length !== 2 * routes.length ||
  acceptance.report.length !== routes.length ||
  rendering.errors.length ||
  acceptance.errors.length
)
  throw Error("Expected complete rendering and workflow checks");
if (version !== acceptance.version)
  throw Error("Rebuild the two acceptance reports from the same version");
const absent = data.filter(
  (r) =>
    !Object.values(r.screens).every(Boolean) ||
    !r.flow ||
    Object.values(r.states).some((s) => !s.list.length || s.error),
);
if (absent.length) throw Error("Incomplete data: " + absent.map((r) => r.slug).join(", "));
const proof = {
  version,
  agent: rendering.browser,
  routes: data.length,
  totals,
  pagesWithUnconfirmed: Object.fromEntries(
    stages.map((k) => [k, data.filter((r) => r.states[k].counts.unresolved > 0).length]),
  ),
  flows: acceptance.report.length,
  rendered: rendering.report.length,
  errors: [...acceptance.errors, ...rendering.errors].length,
};
const text = JSON.stringify({ proof, data }).replaceAll("<", "\\u003c");
const template = await readFile(new URL("./report.html", import.meta.url), "utf8");
await writeFile(
  join(out, "index.html"),
  template.replace(/\/\*DATA\*\/\s*null/, () => text),
);
await writeFile(join(out, "summary.json"), JSON.stringify(proof, null, 2));
const csv = [
  [
    "slug",
    "stage",
    "control",
    "occurrence",
    "role",
    "event",
    "triggered",
    "attempts",
    "signals",
    "context",
    "classification",
  ],
  ...records,
];
await writeFile(
  join(out, "controls.csv"),
  "\uFEFF" +
    csv
      .map((line) =>
        line
          .map(
            (cell) =>
              '"' +
              String(cell)
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n"),
);
await copyFile("PAGES.md", join(out, "PAGES.md"));
const notes = [
  "# 逐页复查记录",
  "",
  "使用浏览器打开同目录的 [逐页对照](index.html) 查看对照图片及控件状态。原站和复刻版都用隔离的示例数据进行了操作。以下按页面列出本轮改动和还需核对的差异。",
  "",
  "本地构建 `" +
    version +
    "`，Chrome " +
    rendering.browser +
    "。带结果断言的主流程 " +
    proof.flows +
    " 项，渲染检查 " +
    proof.rendered +
    " 次。",
  "",
  "|界面|初始控件触发 / 可操作|所有已发现条目触发 / 可操作|未触发|禁用|链接与权限|",
  "|---|---:|---:|---:|---:|---:|",
  ...stages.map((k, i) => {
    const c = totals[k];
    return (
      "|" +
      ["原站", "修复前", "修复后"][i] +
      "|" +
      c.triggeredInitial +
      " / " +
      c.initial +
      "|" +
      c.triggered +
      " / " +
      c.usable +
      "|" +
      c.unresolved +
      "|" +
      c.disabled +
      "|" +
      c.excluded +
      "|"
    );
  }),
  "",
  "初始控件取页面入口首次呈现且启用的控件。全部条目合并同阶段各轮记录，按页面、路径、角色、标题和同名序号去重。不同内容、视图和时间码会产生额外条目。触发事件只表明实际操作过，不能证明功能一致。原站媒体读取、登录和外部发送受限。原站与修复前的操作范围和等待时长不同，请勿用总数推算功能还原率。",
  "",
];
for (const [i, page] of data.entries())
  notes.push(
    "## " + (i + 1) + ". [" + page.name + "](index.html#" + page.slug + ")",
    "",
    ...page.findings.map((item) => "- " + item),
    "- 原站尚有 " +
      page.states.source.counts.unresolved +
      " 项未触发，修复后尚有 " +
      page.states.after.counts.unresolved +
      " 项未触发。",
    "",
  );
await writeFile(join(out, "REVIEW.md"), notes.join("\n"));
console.log(proof);
