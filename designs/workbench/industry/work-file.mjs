import { gzipSync, gunzipSync, strToU8, strFromU8, zipSync } from "fflate";
import { offlineAppLimit } from "../offline-app-limit.mjs";

const compact = "gz1:";
const maxRaw = offlineAppLimit * 2;
const sandbox = "dovspace:offline-app:1";
const common = ["csv", "json", "txt", "py"];
const extent = (name) => name.split(".").at(-1).toLowerCase();
const types = {
  csv: "text/csv",
  json: "application/json",
  py: "text/x-python",
  srt: "application/x-subrip",
  vtt: "text/vtt",
  svg: "image/svg+xml",
  tex: "application/x-tex",
  zip: "application/zip",
  dxf: "image/vnd.dxf",
};
export function bytes64(bytes) {
  let result = "";
  for (let i = 0; i < bytes.length; i += 24576)
    result += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
  return result;
}
export function binary64(text) {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function encodeProject(record) {
  const text = JSON.stringify(record);
  const bytes = strToU8(text);
  if (bytes.length > maxRaw) throw Error("当前素材较大，请先导出结果，再减少已保存的节点。");
  if (bytes.length < 196608) return text;
  const packed = compact + bytes64(gzipSync(bytes, { level: 1 }));
  if (packed.length > offlineAppLimit) throw Error("已超过本机工作区容量。请导出结果并减少节点。");
  return packed;
}
export function decodeProject(data) {
  if (!data) return;
  if (data.length > offlineAppLimit) throw Error("存档超出范围");
  if (!data.startsWith(compact)) return JSON.parse(data);
  const packed = binary64(data.slice(compact.length));
  if (packed.length < 18 || new DataView(packed.buffer).getUint32(packed.length - 4, true) > maxRaw)
    throw Error("存档格式不符");
  return JSON.parse(strFromU8(gunzipSync(packed)));
}

export function bundleFiles(files) {
  const data = Object.create(null);
  for (const file of files) {
    if (!file.name || !/^[a-zA-Z0-9_-][\w.-]{0,148}$/.test(file.name) || data[file.name])
      throw Error("请检查导出文件的名称。");
    if (file.text || file.bytes) data[file.name] = file.bytes ?? strToU8(file.text);
  }
  if (!Object.keys(data).length) throw Error("尚无可导出的结果。");
  return zipSync(data, { level: 5 });
}

async function channel(notify) {
  if (window.parent === window || location.href !== "about:srcdoc" || window.origin !== "null")
    return;
  const { port1, port2 } = new MessageChannel();
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, 3200);
  });
  const ready = new Promise((resolve) => {
    port1.addEventListener("message", ({ data }) => {
      if (data?.type === "ready") resolve(data);
      else if (data?.type === "storage-error")
        notify("error", "本次修改未保存。请导出文件并检查浏览器存储。");
      else if (data?.type === "stored") notify("stored", data.revision);
      else if (data?.type === "export-error")
        notify("warning", "保存未获许可。请在当前窗口重新点保存。");
    });
    port1.start();
    window.parent.parent.postMessage(sandbox, "*", [port2]);
  });
  const response = await Promise.race([ready, timeout]);
  clearTimeout(timer);
  if (response) return { port: port1, ...response };
  port1.close();
}

export async function openWorkspace(main, notify) {
  const host = await channel(notify);
  const standalone = window.top === window;
  const key = "industry/v5/" + main.dataset.build + "/" + location.pathname;
  const formats = host?.formats ?? common;
  let data;
  let available = false;
  try {
    if (standalone) {
      data = localStorage.getItem(key);
      available = true;
    } else if (host) {
      available = typeof host.value === "string";
      data = host.value;
    }
    data = decodeProject(data);
  } catch {
    data = undefined;
    notify("warning", "无法读取这份本机存档，已打开原始材料。");
  }
  function store(value, revision) {
    if (!available) throw Error("浏览器未开放本机存储，本次修改只在当前页面保留。");
    const text = value ? encodeProject(value) : "";
    if (host) {
      host.port.postMessage({ type: "store", value: text, revision }, []);
      if (!host.ack) notify("submitted", revision);
    } else {
      if (value) localStorage.setItem(key, text);
      else localStorage.removeItem(key);
      notify("stored", revision);
    }
  }
  function fileName(file) {
    if (!/^[\p{L}\p{N}_-][\p{L}\p{N} _-]{0,149}\.[a-z0-9]+$/iu.test(file.name))
      throw Error("请检查导出文件名。");
    if (standalone || formats.includes(extent(file.name))) return file.name;
    if (formats.includes("zip")) return file.name.replace(/\.\w+$/, "-files.zip");
    return file.name.replace(/\./g, "-") + ".txt";
  }
  function download(file) {
    const name = fileName(file);
    const ext = extent(name);
    const archive = name !== file.name && ext === "zip";
    const payload = archive ? bundleFiles([file]) : (file.bytes ?? file.text);
    if (!payload || (!standalone && !host))
      throw Error("当前阅读器不支持保存文件。可复制文本，或在项目中重新打开应用。");
    if (file.bytes && ext !== extent(file.name) && !archive)
      throw Error("当前阅读器不支持这类文件，请重新打开应用。");
    const blob = new Blob([payload], {
      type: (types[ext] ?? "text/plain") + (file.bytes || archive ? "" : ";charset=utf-8"),
    });
    if (host) {
      if (blob.size > offlineAppLimit) throw Error("结果大于 8 MiB。请缩小范围后再导出。");
      host.port.postMessage({ type: "export", name, blob }, []);
    } else {
      const link = document.createElement("a");
      link.download = name;
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
    return name;
  }
  return {
    data,
    store,
    download,
    fileName,
    standalone,
    available,
    packages: !!host && formats.includes("zip"),
    supported: !!host || standalone,
  };
}

export function modelFile(project) {
  const data = gunzipSync(binary64(project.data));
  if (data.length !== project.bytes || strFromU8(data.subarray(0, 7)) !== "BLENDER")
    throw Error("预设工程文件不完整。");
  return { name: project.name, bytes: data };
}
