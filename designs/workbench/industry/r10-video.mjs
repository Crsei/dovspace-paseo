import { parseTrack, duration, project, timing } from "./r10-track.mjs";

// Keep File handles and object URLs outside any saved draft or generated HTML.
// Explicitly choosing a new clip rechecks the same subtitle track against it.
const clips = new Map();
let playback;
export const connected = (t) => !!t.video && clips.has(t.video.token);
function metadata(file) {
  const node = document.createElement("video");
  node.muted = true;
  node.playsInline = true;
  node.preload = "metadata";
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("读取视频超时。请换用浏览器支持的 MP4 或 WebM。")),
      20000,
    );
    node.addEventListener(
      "loadedmetadata",
      () => {
        clearTimeout(timer);
        const ms = Math.round(node.duration * 1000);
        if (
          !node.videoWidth ||
          !node.videoHeight ||
          !Number.isFinite(ms) ||
          ms < 1 ||
          ms >= 360000000
        ) {
          reject(Error("视频需要可读画面和有效时长。"));
          return;
        }
        resolve({
          name: file.name,
          width: node.videoWidth,
          height: node.videoHeight,
          duration: ms,
          token: crypto.getRandomValues(new Uint32Array(4)).join("-"),
        });
      },
      { once: true },
    );
    node.addEventListener(
      "error",
      () => {
        clearTimeout(timer);
        reject(Error("当前浏览器不能解码此视频，请选择可播放的 MP4 或 WebM。"));
      },
      { once: true },
    );
    node.src = url;
  }).finally(() => {
    node.removeAttribute("src");
    node.load();
    URL.revokeObjectURL(url);
  });
}
export async function readMedia(files, key) {
  const [file] = files;
  if (!file?.size) throw Error("请提供有内容的字幕或视频文件。");
  if (key === "movie") {
    if (!/\.(?:mp4|webm|mov|m4v)$/i.test(file.name)) throw Error("请选择 MP4、MOV 或 WebM 视频。");
    const video = await metadata(file);
    clips.set(video.token, file);
    if (clips.size > 6) clips.delete(clips.keys().next().value);
    return {
      action: "cut-video",
      value: JSON.stringify(video),
      message: "已关联本机视频。请核对字幕和底片版本。",
    };
  }
  if (file.size > 1024 * 1024) throw Error("单轨字幕超过 1 MiB，请按章节拆分。");
  let source;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    throw Error("字幕需要使用 UTF-8 编码。");
  }
  const result = parseTrack(source);
  const normalized = result.normalized ? "。只保留时间和纯文本，样式与注释已忽略。" : "";
  return {
    action: "cut-track",
    value: JSON.stringify({ name: file.name, cues: result.cues }),
    message: `已导入 ${result.cues.length} 段字幕${normalized}`,
  };
}

export function disconnect() {
  if (!playback) return;
  const { node, url } = playback;
  playback = null;
  node.pause();
  node.removeAttribute("src");
  node.load();
  URL.revokeObjectURL(url);
}

export function restore(s) {
  disconnect();
  if (s.track) s.track.muted = true;
}

function pickMovie(t) {
  return playback?.token === t.video?.token ? playback?.node : null;
}
function playhead(s) {
  const t = s.track;
  const node = pickMovie(t);
  if (node) {
    t.position = Math.round(node.currentTime * 1000);
    if (node.ended || t.position >= t.video.duration) {
      t.position = t.video.duration;
      s.playing = false;
    }
  } else {
    const stop = duration(t);
    t.position = Math.min(stop, Math.max(0, Math.round(performance.now() - s.started)));
    if (t.position >= stop) s.playing = false;
  }
}

export function movieAction(s, key, value) {
  if (key === "tick") {
    if (s.playing) playhead(s);
    return;
  }
  if (key === "play") {
    const t = s.track;
    if (!s.playing) {
      if (t.position >= (connected(t) ? t.video.duration : duration(t))) t.position = 0;
      s.started = performance.now() - t.position;
    }
    s.playing = !s.playing;
    return;
  }
  if (key === "cut-mute") {
    s.track.muted = !s.track.muted;
    return;
  }
  s.playing = false;
  if (key === "cut-mode") {
    s.editing = value === "subtitles";
    if (!s.editing) {
      disconnect();
      return;
    }
  }
  if (!s.track) {
    s.track = project();
    if (s.caseIndex)
      Object.assign(s.track, {
        demo: false,
        cues: [],
        name: "空白轨道",
        active: null,
        position: 0,
      });
  }
  const t = s.track;
  if (key === "cut-video") {
    disconnect();
    s.editing = true;
    const fields = t.demo && !t.dirty ? { cues: [], active: null, name: "本地轨道" } : {};
    s.track = {
      ...t,
      ...fields,
      video: JSON.parse(value),
      demo: false,
      muted: true,
      position: 0,
      message: "",
      dirty: true,
    };
    return;
  }
  if (key === "cut-track") {
    const data = JSON.parse(value);
    s.editing = true;
    s.track = {
      ...t,
      ...data,
      demo: false,
      active: data.cues[0].id,
      position: data.cues[0].start,
      message: "",
      query: "",
      filter: false,
      dirty: true,
    };
    return;
  }
  if (key === "cut-problem") {
    t.message = "视频播放失败。请重新选择兼容的本地视频。";
    return;
  }
  if (key === "cut-detach") disconnect();
  if (key !== "cut-mode") timing(t, key.slice(4), value);
}

export function syncMovie(root, s, send) {
  const t = s.track;
  const node = root.querySelector("video[data-managed]");
  if (!node || !connected(t)) {
    disconnect();
    return;
  }
  if (node !== playback?.node || playback.token !== t.video.token) {
    disconnect();
    const file = clips.get(t.video.token);
    const url = URL.createObjectURL(file);
    playback = { node, url, token: t.video.token };
    node.muted = true;
    node.playsInline = true;
    const mount = playback;
    node.addEventListener(
      "error",
      () => {
        if (playback === mount && node.error) send("cut-problem");
      },
      { once: true },
    );
    node.src = url;
  }
  node.muted = t.muted;
  if (!s.playing) {
    if (!node.paused) node.pause();
    const dest = Math.min(t.position, t.video.duration) / 1000;
    if (Math.abs(dest - node.currentTime) > 0.0006) node.currentTime = dest;
  } else if (node.paused && !playback.starting) {
    if (node.ended || Math.abs(node.currentTime - t.position / 1000) > 0.1)
      node.currentTime = t.position / 1000;
    const current = playback;
    current.starting = true;
    node
      .play()
      .catch((error) => {
        if (error.name !== "AbortError" && playback === current && s.playing) send("cut-problem");
      })
      .finally(() => {
        current.starting = false;
      });
  }
}
