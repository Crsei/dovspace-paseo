// The live reader uses a pair of opaque-origin sandboxed frames. Offer the host
// an empty capability channel. Standalone files keep their native storage and
// downloads. No application state travels on the window message bus.
let port;
let snapshot;

export async function connectHost(onError) {
  if (window === window.parent || location.href !== "about:srcdoc" || window.origin !== "null")
    return;
  const { port1, port2 } = new MessageChannel();
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, 3000);
  });
  const connected = new Promise((resolve) => {
    port1.addEventListener("message", ({ data }) => {
      if (data?.type === "ready") resolve(data);
      else if (data?.type === "storage-error") {
        snapshot = null;
        onError("storage");
      } else if (data?.type === "export-error") onError("export");
    });
    port1.start();
    window.parent.parent.postMessage("dovspace:offline-app:1", "*", [port2]);
  });
  const ready = await Promise.race([connected, timeout]);
  clearTimeout(timer);
  if (!ready) {
    port1.close();
    return;
  }
  port = port1;
  snapshot = typeof ready.value === "string" ? ready.value : null;
}

export function readHistory(name) {
  return port ? snapshot : localStorage.getItem(name);
}

export function writeHistory(name, value) {
  if (!port) {
    localStorage.setItem(name, value);
    return true;
  }
  if (snapshot === null) return false;
  snapshot = value;
  port.postMessage({ type: "store", value });
  return true;
}

export function exportFile(name, blob) {
  if (!port) return false;
  port.postMessage({ type: "export", name, blob });
  return true;
}
