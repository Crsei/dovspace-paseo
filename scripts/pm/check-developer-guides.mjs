import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

// Use the same Markdown parser and heading rules as PM's check:docs.
export async function checkGuides({ docs, repo, tools, routes, operations, skills }) {
  const pm = createRequire(path.join(repo, "package.json"));
  const { unified } = pm("unified");
  const { toString } = pm("mdast-util-to-string");
  const Slugger = pm("github-slugger").default;
  const parser = unified().use(pm("remark-parse").default);
  const errors = [];
  const seenSkills = new Set();
  const cache = new Map();
  // PM Chat adds control tools outside the static business tool catalog.
  const host = await readFile(path.join(repo, "apps/server/agent/src/pm-tools.ts"), "utf8");
  const controls = new Set(
    Array.from(
      host.matchAll(
        /const (?:discoveryTool|operationResultTool)\s*=\s*\{\s*name:\s*["'](pm_\w+)["']/g,
      ),
      (match) => match[1],
    ),
  );

  async function readDoc(file) {
    if (cache.has(file)) return cache.get(file);
    const slugger = new Slugger();
    const anchors = new Set();
    const links = [];
    const code = [];
    function visit(node) {
      if (node.type === "heading") anchors.add(slugger.slug(toString(node)));
      if (node.type === "link" || node.type === "definition" || node.type === "image")
        links.push(node.url);
      if (node.type === "inlineCode") code.push(node.value);
      node.children?.forEach(visit);
    }
    visit(parser.parse(await readFile(file, "utf8")));
    const result = { anchors, links, code };
    cache.set(file, result);
    return result;
  }

  function checkCode(entry, text) {
    if (
      text !== "pm_v4_session" &&
      /^pm_[a-z0-9_]+$/.test(text) &&
      !tools.has(text) &&
      !controls.has(text)
    )
      errors.push(entry + " unknown tool " + text);
    if (/^(GET|POST|PUT|PATCH|DELETE) \/api\//.test(text) && !routes.has(text))
      errors.push(entry + " unknown route " + text);
    if (entry === "capability-mapping.md" && /^[a-z]+[A-Z]\w+$/.test(text) && !operations.has(text))
      errors.push(entry + " unknown PM operation " + text);
  }

  const entries = await readdir(docs, { recursive: true });
  let checked = 0;
  for (const entry of entries.filter((name) => name.endsWith(".md"))) {
    const file = path.join(docs, entry);
    const { links, code } = await readDoc(file);
    for (const href of links) {
      if (/^(?:[a-z]+:|\/\/)/i.test(href)) continue;
      const [part, anchor] = href.split("#");
      const target = part ? path.resolve(path.dirname(file), decodeURIComponent(part)) : file;
      if (!existsSync(target)) {
        errors.push(entry + " missing " + href);
        continue;
      }
      if (anchor && !(await readDoc(target)).anchors.has(decodeURIComponent(anchor)))
        errors.push(entry + " invalid anchor " + href);
      if (entry === "skills.md" && href.startsWith("reference/skills.md#")) seenSkills.add(anchor);
      checked++;
    }
    if (!entry.startsWith("reference" + path.sep)) {
      for (const text of code) checkCode(entry, text);
    }
  }
  for (const skill of skills)
    if (!seenSkills.has(skill.id)) errors.push("skills.md missing " + skill.id);
  if (errors.length) throw new Error(errors.join("\n"));
  console.log("Checked " + checked + " handbook links, skill coverage and referenced API names.");
}
