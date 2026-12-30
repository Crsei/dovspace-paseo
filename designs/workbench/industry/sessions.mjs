import { field, html } from "./catalog.mjs";

// Undo is transient. Named checkpoints and the active document share the app store.
export function session(main) {
  const standalone = window.self === window.top;
  const template = main.outerHTML;
  const prior = document.querySelector("#wb-resume");
  const initial = prior ? JSON.parse(prior.textContent) : null;
  const stack = new Map();
  const versions = new Map();
  let group;
  const history = (key) => {
    if (!stack.has(key)) stack.set(key, { past: [], future: [] });
    return stack.get(key);
  };
  const snapshots = (key) => {
    if (!versions.has(key)) versions.set(key, []);
    return versions.get(key);
  };
  function remember(key, state, action) {
    const current = history(key);
    const now = performance.now();
    if (group?.key !== key || group.action !== action || now - group.time > 480 || !action) {
      current.past.push(state);
      if (current.past.length > 60) current.past.shift();
    }
    group = { key, action, time: now };
    current.future.length = 0;
  }
  function move(key, direction, state) {
    const { past, future } = history(key);
    const [src, dst] = direction === "undo" ? [past, future] : [future, past];
    if (!src.length) return;
    group = null;
    dst.push(structuredClone(state));
    return src.pop();
  }
  function show(key, id, status, { available, packages }, paused, collection) {
    return `<div class="stack">
      <label for="checkpoint">保存当前${field(id)}的编辑</label>
      <div class="ed-line"><input id="checkpoint" maxlength="48" placeholder="给这次修改起个名字" style="flex:1"><button class="primary" data-shell="keep">保存节点</button></div>
      <p class="sub"><span data-storage-note role="status">${html(status)}</span>。${standalone ? "按浏览器和文件路径区分。" : "按账号和文件版本隔离。"}图片和视频等原始素材需要重新关联。</p>
      <section class="stack ed-group"><h3>继续编辑</h3><p class="sub">副本包含当前案例的参数、输入和批注。分享前请确认内容。</p>
        ${packages ? '<button data-shell="editable">保存可编辑副本 · ZIP</button>' : ""}
        ${standalone ? '<button data-shell="fork">另存为可编辑 HTML</button>' : '<button data-shell="fork">复制可编辑 HTML</button><p class="sub">把完整内容粘贴到本地文本文件，存为 .html 后用浏览器打开。</p><textarea aria-label="可编辑 HTML 副本" readonly hidden spellcheck="false"></textarea>'}
      </section>
      <div class="stack" id="versions">${rows(key)}</div>
      <p role="status" class="wb-feedback"></p>
      ${
        available
          ? `<details class="wb-storage">
        <summary>本机存档设置</summary>
        <p class="sub">清除这份${collection ? "合辑中所有案例" : "单页应用"}的本机存档后，本页仍可编辑。关闭后，本次输入、交接单和保存节点将不再恢复。不会改动项目文件和其他应用。</p>
        ${paused ? '<button data-shell="resume-save">恢复自动保存并写入当前进度</button>' : '<button data-shell="confirm-forget">清除本机存档并暂停保存</button>'}
      </details>`
          : ""
      }
    </div>`;
  }
  function rows(key) {
    const list = snapshots(key);
    return list.length
      ? list
          .map(
            ({ title, date }, i) =>
              `<div class="ed-line"><span style="flex:1">${html(title)}<small class="sub">${html(date ?? "")}</small></span><button data-shell="restore" data-index="${i}">恢复</button><button data-shell="remove" data-index="${i}" aria-label="移除节点 ${i + 1}">移除</button></div>`,
          )
          .join("")
      : "";
  }
  function saveHtml(data) {
    const code = [...document.body.children]
      .filter((el) => el.matches("script[data-editor-source]"))
      .map((el) => el.outerHTML)
      .join("");
    const json = JSON.stringify(data).replaceAll("<", "\\u003c");
    const snapshot = document.createElement("script");
    snapshot.type = "application/json";
    snapshot.id = "wb-resume";
    snapshot.textContent = json;
    const body = template + snapshot.outerHTML + code;
    const file =
      '<!doctype html><html lang="zh-CN">' +
      document.head.outerHTML +
      "<body>" +
      body +
      "</body></html>";
    if (!standalone) return file;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([file], { type: "text/html;charset=utf-8" }));
    link.download = `R${data.id}-${field(data.id)}-编辑副本.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return {
    initial,
    list: () => [...versions].filter(([key, entries]) => typeof key === "number" && entries.length),
    forget: () => versions.clear(),
    history,
    remember,
    move,
    show,
    rows,
    snapshots,
    saveHtml,
    split: () => {
      group = null;
    },
    clear: (key) => {
      group = null;
      stack.delete(key);
    },
  };
}
