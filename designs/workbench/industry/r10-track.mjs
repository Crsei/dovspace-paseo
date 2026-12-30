import { csvText } from "./csv.mjs";

// Keep cue times as integer milliseconds with an exclusive end. Frame steps
// round the absolute time of the next frame, never a sum of rounded offsets.
const last = 100 * 3600000 - 1;
const maxCues = 5000;
export const rateOptions = [23.976, 24, 25, 29.97, 30, 50, 60];
const sample = [
  { id: 1, start: 120, end: 1580, text: "在指针转动之前" },
  { id: 2, start: 1340, end: 2310, text: "先看清刻度" },
  { id: 3, start: 2500, end: 3150, text: "让每一秒" },
  { id: 4, start: 3150, end: 4170, text: "都有自己的重量" },
];

export function project() {
  return {
    cues: structuredClone(sample),
    name: "刻度之间",
    demo: true,
    video: null,
    active: 2,
    position: 1340,
    fps: 24,
    offset: 100,
    min: 500,
    cps: 18,
    limit: 18,
    filter: false,
    query: "",
    message: "",
    muted: true,
    dirty: false,
  };
}
const pad = (val, len = 2) => String(val).padStart(len, "0");
export function timestamp(ms, separator = ".") {
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}${separator}${pad(ms % 1000, 3)}`;
}
export function milliseconds(value) {
  const m = /^(?:(\d{1,2}):)?([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(value.trim());
  if (!m) return null;
  return (Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000 + Number(m[4]);
}
const cleanText = (text) =>
  text
    .trim()
    .replace(/\r\n?/g, "\n")
    .replace(/\n[ \t]*\n+/g, "\n");
const decodeLines = (text) =>
  text.replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll("&amp;", "&");
const encodeLines = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function parseBlock(block, i, vtt, id) {
  let normalized = false;
  const lines = block.trim().split("\n");
  if (!lines[0].includes("-->") && (vtt || /^\d+$/.test(lines[0].trim()))) lines.shift();
  const match = /^(\S+)\s+-->\s+(\S+)(?:[ \t]+(.+))?$/.exec(lines.shift()?.trim() ?? "");
  const error = (reason) => Error(`第 ${i + 1} 段${reason}，原轨道已保留。`);
  if (!match) throw error("缺少有效的起止时间");
  const start = milliseconds(match[1]),
    end = milliseconds(match[2]);
  if (start == null || end == null || end <= start) throw error("时间无效");
  let words = cleanText(lines.join("\n"));
  if (!words || words.includes("-->")) throw error("文字为空或缺少分隔行");
  if (match[3] || /<\/?(?:i|b|u|c|v|font|lang)(?:\b|[ .])[^>]*>/i.test(words)) normalized = true;
  words = words.replace(/<\/?(?:i|b|u|c|v|font|lang)(?:\b|[ .])[^>]*>/gi, "");
  if (vtt) words = decodeLines(words);
  if (!words.trim()) throw error("缺少正文");

  return { entry: { id, start, end, text: words }, normalized };
}
export function parseTrack(source) {
  const text = source
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!text || /\p{Cc}/u.test(text.replaceAll("\u0009", "").replaceAll("\u000a", "")))
    throw Error("文件为空或含非法字符，请选择 UTF-8 字幕。");
  const blocks = text.split(/\n[ \t]*\n+/);
  const vtt = /^WEBVTT(?:[ \t]|$)/m.test(blocks[0].split("\n")[0]);
  if (vtt) {
    if (blocks[0].includes("-->")) throw Error("WEBVTT 文件头后需要空行。");
    blocks.shift();
  }
  const cues = [];
  let normalized = false;
  for (const [i, block] of blocks.entries()) {
    if (vtt && /^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(block)) {
      normalized = true;
      continue;
    }

    const parsed = parseBlock(block, i, vtt, cues.length + 1);
    normalized ||= parsed.normalized;
    cues.push(parsed.entry);
    if (cues.length > maxCues) throw Error("单轨最多 5,000 段，请按章节拆分字幕。");
  }
  if (!cues.length) throw Error("没有找到可编辑的字幕段。");
  cues.sort(compare);
  return { cues, normalized };
}
function compare(a, b) {
  return a.start - b.start || a.id - b.id;
}

export function tracks(t, format = "srt") {
  const isVtt = format === "vtt";
  const stamp = (ms) => timestamp(ms, isVtt ? "." : ",");
  const valid =
    t.cues.length > 0 && t.cues.every((cue) => cue.text.trim() && !cue.text.includes("-->"));
  const lines = t.cues.map((cue, i) =>
    [
      String(i + 1),
      `${stamp(cue.start)} --> ${stamp(cue.end)}`,
      isVtt ? encodeLines(cue.text) : cue.text,
    ].join("\n"),
  );
  return {
    name: "captions." + format,
    label: "字幕 · " + format.toUpperCase(),
    text: valid ? (isVtt ? "WEBVTT\n\n" : "") + lines.join("\n\n") + "\n" : "",
    help: valid
      ? "导出当前纯文本字幕，按入点排序，保留刻意重叠的对白。时间精确到毫秒，未包含视频。"
      : "请补全空字幕并移除正文中的时间分隔符。",
  };
}
export function auditExport(t) {
  const rows = review(t).rows;
  return {
    name: "caption-checks.csv",
    label: "时序检查",
    help: "问题按当前时长、行宽、字速设置检查。重叠仅作审阅提示，可保留多人同时说话的字幕。",
    text: csvText([
      ["序号", "入点", "出点", "时长 ms", "字/秒", "重叠 ms", "超出片尾 ms", "提示", "字幕"],
      ...rows.map((r, i) => [
        i + 1,
        timestamp(r.cue.start),
        timestamp(r.cue.end),
        r.cue.end - r.cue.start,
        r.cps.toFixed(1),
        r.overlap,
        film(t) ? r.excess : "",
        r.messages.join("、"),
        r.cue.text,
      ]),
    ]),
  };
}
export const film = (t) => t.video?.duration ?? (t.demo ? 4000 : 0);
export const duration = (t) => Math.max(1000, film(t), ...t.cues.map((cue) => cue.end));
export const selected = (t) => t.cues.find((cue) => cue.id === t.active);
export const visible = (t) =>
  t.cues.filter((cue) => cue.start <= t.position && t.position < cue.end);

// The active row and playback clock change often. Diagnostics are independent
// of selection and time, so cache only the report, outside serialized state.
const reports = new WeakMap();
export function review(t) {
  const prior = reports.get(t);
  if (prior) return prior;
  let horizon = 0,
    overlaps = 0,
    beyond = 0;
  const stop = film(t);
  const rows = t.cues.map((cue) => {
    const messages = [];
    const span = cue.end - cue.start;
    const cps = (Array.from(cue.text.replace(/\s/g, "")).length * 1000) / span;
    const overlap = Math.max(0, Math.min(horizon, cue.end) - cue.start);
    const excess = stop ? Math.max(0, cue.end - stop) : 0;
    if (!cue.text) messages.push("空字幕");
    if (cue.text.includes("-->")) messages.push("存在时间分隔符");
    if (overlap) {
      overlaps++;
      messages.push(`重叠 ${overlap} ms`);
    }
    if (excess) {
      beyond++;
      messages.push(`超片尾 ${excess} ms`);
    }
    if (span < t.min) messages.push(`仅 ${span} ms`);
    if (cps > t.cps) messages.push(`${cps.toFixed(1)} 字/秒`);
    const lines = cue.text.split("\n");
    if (lines.length > 2) messages.push("超过两行");
    if (lines.some((line) => Array.from(line).length > t.limit)) messages.push("单行过长");
    horizon = Math.max(horizon, cue.end);
    return { cue, messages, cps, overlap, excess };
  });
  const result = { rows, overlaps, beyond, problems: rows.filter((row) => row.messages.length) };
  reports.set(t, result);
  return result;
}
export function frameAt(t) {
  const raw = (t.position * t.fps) / 1000;
  const near = Math.round(raw);
  return t.position === Math.round((near * 1000) / t.fps) ? near : Math.floor(raw);
}
export function atFrame(t, direction) {
  const f = frameAt(t);
  const next = direction > 0 ? f + 1 : f - Number(t.position === Math.round((f * 1000) / t.fps));
  return Math.min(duration(t), Math.max(0, Math.round((next * 1000) / t.fps)));
}
function relocate(t, entry) {
  if (!entry) return;
  t.active = entry.id;
  t.position = entry.start;
}
export function timing(t, key, value) {
  const num = Number(value);
  t.message = "";
  switch (key) {
    case "pos":
      if (Number.isInteger(num)) t.position = Math.max(0, Math.min(duration(t), num));
      return;
    case "step":
      t.position = atFrame(t, num > 0 ? 1 : -1);
      return;
    case "cue":
      relocate(
        t,
        t.cues.find((row) => row.id === num),
      );
      return;
    case "rate":
      if (rateOptions.includes(num)) t.fps = num;
      return;
    case "filter":
      t.filter = !t.filter;
      return;
    case "search":
      t.query = value.trim().slice(0, 100);
      return;
    case "offset":
      if (!Number.isInteger(num) || Math.abs(num) > last) t.message = "请输入整数毫秒。";
      else t.offset = num;
      return;
    case "next": {
      const problems = review(t).problems;
      if (!problems.length) {
        t.message = "当前时间轴没有待检查的字幕。";
        return;
      }
      const index = problems.findIndex((item) => item.cue.id === t.active);
      const row = index < 0 ? problems[0] : problems[(index + 1) % problems.length];
      relocate(t, row.cue);
      return;
    }
    default:
      break;
  }

  reports.delete(t);
  return adjustTrack(t, key, value);
}
function adjustTrack(t, key, value) {
  const num = Number(value);
  if (["add", "split"].includes(key)) return createCue(t, key);
  if (["offset-all", "trim", "detach"].includes(key)) return retime(t, key);
  if (["limit", "cps", "min"].includes(key)) {
    if (Number.isInteger(num) && num > 0 && num <= (key === "min" ? 60000 : 500)) t[key] = num;
    else t.message = "字数和字速可设 1–500，时长可设 1–60000 ms。";
    return;
  }
  editCue(t, key, value);
}
function retime(t, key) {
  if (key === "detach") {
    t.video = null;
    t.demo = false;
    t.position = Math.min(t.position, duration(t));
    t.dirty = true;
    return;
  }
  if (key === "offset-all") {
    if (t.cues.some((row) => row.start + t.offset < 0 || row.end + t.offset > last)) {
      t.message = "平移后有字幕越出时间范围，未做修改。";
      return;
    }
    for (const row of t.cues) {
      row.start += t.offset;
      row.end += t.offset;
    }
    t.position = Math.min(duration(t), Math.max(0, t.position + t.offset));
    t.message = `已平移 ${t.cues.length} 段，偏移 ${t.offset} ms。`;
    t.dirty = true;
    return;
  }
  if (key === "trim") {
    let edits = 0;
    for (const [i, row] of t.cues.entries()) {
      const next = t.cues[i + 1];
      const end = Math.min(row.end, next?.start ?? last, film(t) || last);
      if (end > row.start && end < row.end) {
        row.end = end;
        edits++;
      }
    }
    t.position = Math.min(t.position, duration(t));
    t.message = `已缩短 ${edits} 段。同一入点或整段越过片尾时需手动调整。`;
    if (edits) t.dirty = true;
    return;
  }
}
function createCue(t, key) {
  const cue = selected(t);
  if (t.cues.length >= maxCues) {
    t.message = "单轨最多 5,000 段。";
    return;
  }
  const start = t.position;
  if (start >= last) {
    t.message = "请将播放头移至可用位置。";
    return;
  }
  const id = 1 + Math.max(0, ...t.cues.map((row) => row.id));
  const next = t.cues.find((row) => row.start > start);
  const extra = { id, start, end: Math.min(start + 1500, last, next?.start ?? last), text: "" };
  if (key === "split") {
    if (!cue || start <= cue.start || start >= cue.end) {
      t.message = "将播放头移至选中字幕的入点和出点之间。";
      return;
    }
    const chars = Array.from(cue.text);
    const midpoint = Math.ceil(chars.length / 2);
    extra.end = cue.end;
    extra.text = chars.slice(midpoint).join("").trim();
    cue.text = chars.slice(0, midpoint).join("").trim();
    cue.end = start;
  }
  t.cues.push(extra);
  t.cues.sort(compare);
  t.filter = false;
  t.query = "";
  relocate(t, extra);
  t.message = key === "split" ? "已按播放头拆分时段，请核对两段文字。" : "请填写新字幕。";

  t.dirty = true;
}
function editCue(t, key, value) {
  const cue = selected(t);
  const index = t.cues.indexOf(cue);
  if (!cue) return;
  if (key === "delete") {
    t.cues.splice(index, 1);
    const next = t.cues[index] ?? t.cues.at(-1);
    t.active = next?.id ?? null;
    t.position = next?.start ?? 0;
  } else if (key === "merge") {
    const after = t.cues[index + 1];
    if (!after) return;
    cue.end = Math.max(cue.end, after.end);
    cue.text = cleanText([cue.text, after.text].join("\n"));
    t.cues.splice(index + 1, 1);
  } else if (key === "text") {
    if (value.includes("-->")) t.message = "请移除字幕正文中的时间分隔符。";
    cue.text = cleanText(value);
  } else {
    if (!adjustBounds(t, cue, key, value)) return;
  }
  t.dirty = true;
}
function adjustBounds(t, cue, key, value) {
  if (!["start", "end", "in", "out", "drag"].includes(key)) return false;
  let start = cue.start,
    end = cue.end;
  if (key === "drag") [start, end] = value.split(",").map(Number);
  if (key === "start") start = milliseconds(value);
  if (key === "end") end = milliseconds(value);
  if (key === "in") start = t.position;
  if (key === "out") end = t.position;
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end > last ||
    start >= end
  ) {
    t.message = "请按 00:00:00.000 输入，出点应晚于入点。";
    return;
  }
  cue.start = start;
  cue.end = end;
  t.position = start;
  t.cues.sort(compare);

  return true;
}
