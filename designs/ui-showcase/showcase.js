const one = (selector) => document.querySelector(selector);
const all = (selector) => Array.from(document.querySelectorAll(selector));
const days = ["02/24", "02/25", "02/26", "02/27", "02/28", "02/29", "03/01"];
const boards = all(".board");
const pages = all("[data-page]");
const current = () => one(".current");
const hints = {
  projects: "点任务切换状态，仅本页有效。",
  bots: "点文件查首版，消息仅作演示。",
  paseo: "点终端看执行记录，指令不会外发。",
  workbench: "选版本和岗位，下载示例 CSV。",
};
function pressed(element, value) {
  element.setAttribute("aria-pressed", String(value));
}
function activate(elements, active) {
  for (const element of elements) pressed(element, element === active);
}
function showPage() {
  const target = boards.find((board) => board.id === location.hash.slice(1)) ?? boards[0];
  for (const board of boards) board.classList.toggle("current", board === target);
  const index = boards.indexOf(target);
  activate(pages, pages[index]);
  pressed(one("#theme"), target.classList.contains("dark"));
  one("#hint").textContent = hints[target.id];
  one("#next span").textContent = ["去群聊", "看改动", "核对工时", "回到项目"][index];
  window.scrollTo(0, 0);
}
function navigate(id) {
  history.replaceState(null, "", "#" + id);
  showPage();
}
for (const page of pages) page.addEventListener("click", () => navigate(page.dataset.page));
function advance(step) {
  const index = (boards.indexOf(current()) + step + boards.length) % boards.length;
  navigate(boards[index].id);
  pages[index].focus({ preventScroll: true });
}
one("#next").addEventListener("click", () => advance(1));
window.addEventListener("hashchange", showPage);
document.addEventListener("keydown", (event) => {
  if (
    event.target.matches("input,select,textarea") ||
    one("dialog[open]") ||
    event.altKey ||
    event.metaKey ||
    event.ctrlKey
  )
    return;
  if (event.key === "/" && current().id === "projects") {
    event.preventDefault();
    one("#query input").focus();
  }
  if (["ArrowRight", "ArrowLeft"].includes(event.key)) {
    event.preventDefault();
    advance(event.key === "ArrowRight" ? 1 : -1);
  }
});
function openDialog(dialog) {
  dialog.classList.toggle("dark", current().classList.contains("dark"));
  dialog.showModal();
}
for (const opener of all("[data-dialog]"))
  opener.addEventListener("click", () =>
    openDialog(document.getElementById(opener.dataset.dialog)),
  );
for (const close of all("[data-close]"))
  close.addEventListener("click", () => close.closest("dialog").close());
one("#reset").addEventListener("click", () => location.reload());
one("#expand").addEventListener("click", (event) =>
  pressed(event.currentTarget, document.body.classList.toggle("large")),
);
one("#theme").addEventListener("click", (event) => {
  pressed(event.currentTarget, current().classList.toggle("dark"));
  updateFooter(current());
});

function hex(board, key) {
  return getComputedStyle(board)
    .getPropertyValue("--" + key)
    .trim()
    .toUpperCase();
}
const shades = ["p1", "p2", "p3", "p4", "p5"];
function updateFooter(board) {
  const colors = board.querySelector(".inks");
  const selector = one("#palette");
  board.querySelector(".palette-title").textContent = selector.selectedOptions[0].textContent;
  colors.replaceChildren();
  for (const key of shades) {
    const chip = document.createElement("span");
    chip.style.setProperty("--ink", "var(--" + key + ")");
    chip.textContent = hex(board, key);
    colors.append(chip);
  }
}
function applyPalette() {
  document.documentElement.dataset.palette = one("#palette").value;
  for (const board of boards) updateFooter(board);
}
one("#palette").addEventListener("change", applyPalette);
const labels = {
  surface1: "背景",
  foreground: "正文",
  accent: "强调色",
  p1: "浅底",
  p2: "选中",
  p3: "图形",
  p4: "深色",
  p5: "主色",
};
async function copyText(node, status) {
  const value = node.textContent;
  try {
    await navigator.clipboard.writeText(value);
    status.textContent = node.tagName === "CODE" ? "已复制 " + value : "已复制回复。";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(node);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    status.textContent = "内容已选中，请手动复制。";
  }
}
function palette(format) {
  const board = current();
  const keys = ["surface1", "foreground", "accent", ...shades];
  const seen = new Set();
  const list = one(".palette");
  list.replaceChildren();
  for (const key of keys) {
    const color = hex(board, key);
    if (seen.has(color)) continue;
    seen.add(color);
    const button = document.createElement("button");
    button.type = "button";
    button.style.setProperty("--ink", color);
    const value =
      format === "HEX"
        ? color
        : "rgb(" +
          color
            .slice(1)
            .match(/../g)
            .map((pair) => parseInt(pair, 16))
            .join(", ") +
          ")";
    button.textContent = labels[key];
    button.appendChild(document.createElement("code")).textContent = value;
    button.addEventListener("click", () =>
      copyText(button.querySelector("code"), one("#copy-note")),
    );
    list.append(button);
  }
  one("#copy-note").textContent = "点一行复制色值。";
}
function showSpecs() {
  const board = current();
  const fonts = one("#fonts");
  fonts.textContent = board.querySelector(".type-info").innerText.replace("\n", " · ");
  const title = board.querySelector("h1");
  const size = (element) => Math.round(parseFloat(getComputedStyle(element).fontSize)) + " px";
  fonts.appendChild(document.createElement("small")).textContent =
    "标题 " + size(title) + "　正文 " + size(board.querySelector(".reply p") ?? board);
  palette(one("[data-format][aria-pressed=true]").dataset.format);
  openDialog(one("#design"));
}
for (const format of all("[data-format]"))
  format.addEventListener("click", () => {
    activate(all("[data-format]"), format);
    palette(format.dataset.format);
  });
for (const link of all("#specs,footer button")) link.addEventListener("click", showSpecs);
applyPalette();
showPage();
function projects() {
  const tasks = [
    { name: "确认导出时区", state: "done", date: "2 月 28 日", id: 1 },
    { name: "修复跨月导出", state: "doing", date: "2 月 29 日", id: 2 },
    { name: "复核截止日记录", state: "todo", date: "3 月 1 日", id: 3 },
  ];
  const states = { todo: "待办", doing: "进行中", done: "已完成" };
  days.forEach((date, i) => {
    const tile = document.createElement("div");
    tile.textContent = "周" + "六日一二三四五"[i];
    tile.appendChild(document.createElement("b")).textContent = date.slice(-2);
    one(".week").append(tile);
  });
  const list = one(".task-list");
  const search = one("#query input");
  const filter = one(".filter select");
  const layouts = all("[data-layout]");
  let boardMode = false;
  for (const layout of layouts)
    layout.addEventListener("click", () => {
      boardMode = layout.dataset.layout === "board";
      activate(layouts, layout);
      list.classList.toggle("kanban", boardMode);
      refresh();
    });

  function refresh() {
    const done = tasks.filter((task) => task.state === "done").length;
    one(".progress").hidden = !one("#show-progress").checked;
    one("progress").max = tasks.length;
    one("progress").value = done;
    one("#progress").textContent = done + " / " + tasks.length + " 任务";
    one("#progress").setAttribute(
      "aria-label",
      "已完成 " + done + " 项，共 " + tasks.length + " 项",
    );
    list.replaceChildren();
    const columns = {};
    if (boardMode) {
      for (const [key, label] of Object.entries(states)) {
        if (filter.value && filter.value !== key) continue;
        const column = document.createElement("div");
        column.appendChild(document.createElement("h4")).textContent = label;
        columns[key] = column;
        list.append(column);
      }
    }
    for (const task of tasks) {
      const id = "TASK-" + String(task.id).padStart(3, "0");
      if (
        (filter.value && filter.value !== task.state) ||
        !(task.name + " " + id).toLowerCase().includes(search.value.trim().toLowerCase())
      )
        continue;
      const row = document.createElement("button");
      row.type = "button";
      row.dataset.id = task.id;
      row.title = states[task.state] + " · 点击切换状态";
      row.setAttribute("aria-label", task.name + "，" + row.title);
      row.innerHTML =
        '<span class="state ' + task.state + '"></span><span class="task-title"></span>';
      const title = row.lastElementChild;
      title.textContent = task.name;
      if (one("#show-id").checked)
        title.appendChild(document.createElement("small")).textContent = id;
      if (!boardMode)
        row.appendChild(document.createElement("span")).textContent = states[task.state];
      if (one("#show-date").checked)
        row.appendChild(document.createElement("time")).textContent = task.date;
      row.addEventListener("click", () => {
        task.state = { todo: "doing", doing: "done", done: "todo" }[task.state];
        refresh();
        (list.querySelector('[data-id="' + task.id + '"]') ?? filter).focus({
          preventScroll: true,
        });
      });
      (boardMode ? columns[task.state] : list).append(row);
    }
    if (!list.querySelector("button")) list.replaceChildren();
    if (!list.childElementCount)
      list.appendChild(document.createElement("p")).textContent = "没有匹配的任务";
  }
  one(".star").addEventListener("click", (event) =>
    pressed(event.currentTarget, event.currentTarget.getAttribute("aria-pressed") !== "true"),
  );
  search.addEventListener("input", refresh);
  filter.addEventListener("change", refresh);
  one("#settings").addEventListener("change", refresh);
  const dialog = one("#create");
  const input = dialog.querySelector("input");
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!input.value.trim()) return input.focus();
    tasks.unshift({
      name: input.value.trim(),
      state: "todo",
      date: "3 月 1 日",
      id: tasks.length + 1,
    });
    dialog.close();
    input.value = search.value = filter.value = "";
    refresh();
    list.scrollTop = 0;
  });
  refresh();
}
function bots() {
  const people = all("#members [data-person]");
  const sections = all(".sections button");
  const detail = one(".chat-detail");
  const composer = one("#compose");
  const message = composer.querySelector("input");
  const examples = [
    ["按项目时区统计，2 月 24 日到 3 月 1 日一共 7 天，首尾两天都要算。", "请确认周报的统计范围。"],
    ["导出时用了“小于截止日”，所以 3 月 1 日的记录都被排除了。", "请修复截止日的筛选条件。"],
    ["首版只导出到 2 月 29 日。3 月 1 日的 8 小时漏掉了。", "请复测最后一天的导出结果。"],
  ];
  const panels = [
    [
      ["林溪", "确认统计范围"],
      ["明远", "修复跨月导出"],
      ["阿岚", "核对首尾日期"],
    ],
    [
      ["weekly.csv", "导出数据"],
      ["weekly.ts", "代码差异"],
      ["weekly.test.ts", "日期边界测试"],
    ],
    [
      ["林溪", "负责人"],
      ["明远", "开发"],
      ["阿岚", "测试"],
    ],
  ];
  function selectSection(button) {
    const index = sections.indexOf(button);
    activate(sections, button);
    one("#thread").hidden = composer.hidden = index !== 0;
    detail.hidden = index === 0;
    one("#sent").hidden = index !== 0;
    detail.replaceChildren();
    if (index) {
      for (const [name, role] of panels[index - 1]) {
        const item = document.createElement("p");
        item.textContent = name;
        item.appendChild(document.createElement("span")).textContent = role;
        detail.append(item);
      }
    }
  }
  for (const section of sections) section.addEventListener("click", () => selectSection(section));
  let recipient = 2;
  function selectPerson(index) {
    examples[recipient][1] = message.value;
    recipient = index;
    const person = people[index];
    activate(people, person);
    selectSection(sections[0]);
    one("#speaker").replaceChildren(person.querySelector(".avatar").cloneNode(true));
    one(".reply b").textContent = person.dataset.person;
    one(".byline span").textContent = person.querySelector("small").textContent;
    one("#sent").textContent = "";
    one(".quoted").hidden = true;
    one(".reply p").textContent = examples[index][0];
    message.value = examples[index][1];
    updateMention();
  }
  function updateMention() {
    const discuss = one("#discuss").checked;
    one("#mention").textContent = people[recipient].dataset.person;
    one("#recipient").hidden = discuss;
  }
  one("#recipient").addEventListener("click", () => selectPerson((recipient + 1) % people.length));
  one("#copy-reply").addEventListener("click", () => copyText(one(".reply p"), one("#sent")));
  one("#quote").addEventListener("click", () => {
    one(".quoted span").textContent =
      people[recipient].dataset.person + " · " + one(".reply p").textContent;
    one(".quoted").hidden = false;
    message.focus();
  });
  one(".quoted button").addEventListener("click", () => {
    one(".quoted").hidden = true;
    message.focus();
  });
  people.forEach((person, index) => {
    person.addEventListener("click", () => selectPerson(index));
  });
  one("#discuss").addEventListener("change", updateMention);
  composer.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!message.value.trim()) return message.focus();
    one("#sent").textContent = one("#discuss").checked
      ? "仅讨论 · 未派发工作。"
      : "本地演示 · 已选中" + people[recipient].dataset.person + "，未向外发送。";
    one(".quoted").hidden = true;
    message.value = "";
    message.placeholder = "输入消息";
  });
  one("#first").addEventListener("click", () => {
    navigate("workbench");
    // The attached file includes every role, even after a filtered preview.
    if (!one("#all").checked) one("#all").click();
    one("[data-version='1']").click();
    one("[data-version='1']").focus({ preventScroll: true });
  });
  selectPerson(recipient);
}
// This demo uses zero-padded MM/DD values from a single year.
function inRange(day, start, end, version) {
  return day >= start && (version === 1 ? day < end : day <= end);
}
function paseo() {
  const full = one("#full");
  one("#diff-mode").addEventListener("click", (event) => {
    const expanded = full.hidden;
    full.hidden = !expanded;
    one(".short-diff").hidden = expanded;
    event.currentTarget.setAttribute("aria-expanded", String(expanded));
    event.currentTarget.querySelector("span").textContent = expanded ? "只看改动" : "完整差异";
  });
  const tools = all("[data-tool]");
  for (const button of tools)
    button.addEventListener("click", () => {
      activate(tools, button);
      one("#cases").hidden = button.dataset.tool === "file";
      for (const row of all("[data-kind]"))
        row.hidden = !!button.dataset.tool && button.dataset.tool !== row.dataset.kind;
    });
  function testDates() {
    const tests = [
      ["02/29", true],
      ["03/01", true],
      ["03/02", false],
    ];
    const pass = tests.filter(
      ([date, expected]) => inRange(date, days[0], days.at(-1), 2) === expected,
    );
    const summary = one("#cases");
    summary.replaceChildren();
    for (const [date] of tests) {
      const item = document.createElement("div");
      item.textContent = date;
      item.appendChild(document.createElement("b")).textContent = inRange(
        date,
        days[0],
        days.at(-1),
        2,
      )
        ? "计入"
        : "排除";
      summary.append(item);
    }
    one(".tool-list strong span").textContent = pass.length + " 项通过";
    return pass.length;
  }
  testDates();
  one(".draft").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = one(".draft input");
    if (!input.value.trim()) return input.focus();
    one("#run").textContent = "未发送 · 本地复测通过 " + testDates() + " 项";
    one("[data-tool=terminal]").click();
    input.value = "";
    input.placeholder = "继续对话";
  });
}
function workbench() {
  // Both the preview and the CSV come from these same sample rows.
  const jobs = [
    { name: "开发", hours: [1, 2, 2, 4, 3, 3, 4] },
    { name: "设计", hours: [1, 2, 1, 2, 1, 1, 2] },
    { name: "测试", hours: [0, 0, 0, 1, 1, 2, 2] },
  ];
  const versions = all("[data-version]");
  let version = 2;
  const table = one(".results tbody");
  const allJobs = one("#all");
  const sort = one("#sort");
  const download = one("#export");
  const sum = (values) => values.reduce((total, value) => total + value, 0);
  let shape = "line";
  const plot = one("#plot");
  // The SVG stretches with the sheet. Keep its markers circular on narrow displays.
  new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (width) plot.style.setProperty("--point-scale", (700 * height) / (132 * width));
  }).observe(plot);
  const chartTypes = all("[data-chart]");
  for (const option of chartTypes)
    option.addEventListener("click", () => {
      shape = option.dataset.chart;
      activate(chartTypes, option);
      refresh();
    });
  const rows = one("#rows");
  one("#preview").addEventListener("click", () => openDialog(rows));
  function drawChart(selected, count) {
    const totals = days.map((_, i) => sum(selected.map((job) => job.hours[i])));
    plot.replaceChildren();
    plot.setAttribute(
      "aria-label",
      "每日导出工时，" + (count ? totals.slice(0, count).join("、") + " 小时" : "未选择岗位"),
    );
    const points = totals
      .slice(0, count)
      .map((hours, index) => [50 + 100 * index, 130 - hours * 13]);
    const line = points.map((point) => point.join(",")).join(" ");
    const grid = [26, 78, 130].map((y) => `<path d="M0 ${y}H700" class="gridline"/>`).join("");
    const series =
      shape === "line" && count
        ? `<polygon class="area" points="50,130 ${line} ${points.at(-1)[0]},130"/><polyline points="${line}"/>`
        : "";
    const marks = points
      .map(([x, y]) => {
        if (shape === "line") return `<circle cx="${x}" cy="${y}" r="6"/>`;
        return `<rect x="${x - 24}" y="${y}" width="48" height="${130 - y}" rx="4"/>`;
      })
      .join("");
    plot.innerHTML = `<svg viewBox="0 0 700 132" preserveAspectRatio="none" aria-hidden="true">${grid}${series}${marks}</svg>`;
    for (const [i, day] of days.entries()) {
      const label = document.createElement("div");
      label.appendChild(document.createElement("small")).textContent = day;
      const value = label.appendChild(document.createElement("b"));
      value.textContent = i < count ? totals[i] : "—";
      value.style.bottom = (((i < count ? totals[i] * 13 : 0) + 13) * 100) / 132 + "%";
      plot.append(label);
    }
    one(".days").textContent = count + " 天";
    one(".total strong").textContent = sum(totals.slice(0, count));
  }
  function refresh() {
    const count = days.filter((day) => inRange(day, days[0], days.at(-1), version)).length;
    for (const job of jobs) {
      job.exported = sum(job.hours.slice(0, count));
      const diff = sum(job.hours) - job.exported;
      job.row.cells[2].textContent = job.exported;
      job.row.cells[4].textContent = diff ? "缺失" : "一致";
      job.row.cells[4].classList.toggle("mismatch", !!diff);
      const result = job.row.cells[3].firstChild;
      result.textContent = diff ? "−" + diff : "0";
    }
    const selected = jobs.filter((job) => job.checkbox.checked);
    allJobs.checked = selected.length === jobs.length;
    allJobs.indeterminate = selected.length > 0 && !allJobs.checked;
    one("#selection").textContent = `已选 ${selected.length} 个岗位`;
    const missing = sum(selected.map((job) => sum(job.hours) - job.exported));

    drawChart(selected, selected.length ? count : 0);
    one("#preview").disabled = !selected.length;
    one(".check").classList.toggle("error", !!missing || !selected.length);
    if (!selected.length) {
      one(".check span").textContent = "勾选要核对和导出的岗位";
      download.removeAttribute("href");
      download.setAttribute("aria-disabled", "true");
      return;
    }
    download.removeAttribute("aria-disabled");
    one(".check span").textContent = missing
      ? "CSV 缺少 3 月 1 日的 " + missing + " 小时"
      : "3 月 1 日的 " + sum(selected.map((job) => job.hours.at(-1))) + " 小时已计入";
    const csv = ["日期,岗位,工时"];
    for (const [index, date] of days.slice(0, count).entries()) {
      for (const job of selected) csv.push(`2024/${date},${job.name},${job.hours[index]}`);
    }
    rows.querySelector("tbody").replaceChildren();
    for (const entry of csv.slice(1)) {
      const row = rows.querySelector("tbody").insertRow();
      for (const cell of entry.split(",")) row.insertCell().textContent = cell;
    }
    rows.querySelector("p").textContent =
      (version === 1 ? "首版" : "修复版") + " · " + (csv.length - 1) + " 条记录";
    download.download = "weekly-v" + version + ".csv";
    download.href =
      "data:text/csv;charset=utf-8," + encodeURIComponent("\uFEFF" + csv.join("\r\n"));
  }
  function reorder() {
    const direction = sort.classList.contains("ascending") ? 1 : -1;
    sort.parentElement.setAttribute("aria-sort", direction === 1 ? "ascending" : "descending");
    for (const job of jobs.toSorted((a, b) => direction * (a.exported - b.exported)))
      table.append(job.row);
  }
  for (const job of jobs) {
    job.row = table.insertRow();
    job.row.innerHTML =
      '<td><label><input type="checkbox" checked>' +
      job.name +
      "</label></td><td>" +
      sum(job.hours) +
      "</td><td></td><td><span></span></td><td></td>";
    job.checkbox = job.row.querySelector("input");
    job.checkbox.addEventListener("change", refresh);
  }
  allJobs.addEventListener("change", () => {
    for (const job of jobs) job.checkbox.checked = allJobs.checked;
    refresh();
  });
  sort.addEventListener("click", () => {
    sort.classList.toggle("ascending");
    reorder();
  });
  for (const button of versions)
    button.addEventListener("click", () => {
      version = Number(button.dataset.version);
      activate(versions, button);
      refresh();
      reorder();
    });
  refresh();
  reorder();
}

projects();
bots();
paseo();
workbench();
