import { STEPS, STRIDE } from "./policy.mjs";

let serial = 0;
export function newTrack() {
  return {
    frames: new Float32Array(STRIDE * (STEPS + 1)),
    last: -1,
    calculated: -1,
    floor: null,
    info: null,
  };
}

// Each tab owns its workers. A reserved foreground worker can replay a
// selected failure without changing the queue or its statistics.
class Channel {
  constructor(source, assets) {
    this.thread = new Worker(source);
    this.thread.addEventListener("message", (e) => this.receive(e.data));
    this.thread.addEventListener("error", (e) => this.fail(e.message));
    this.thread.addEventListener("messageerror", () => this.fail("无法读取仿真数据"));
    this.thread.postMessage({ type: "setup", ...assets }, []);
  }
  run(options, track, { progress, finish, error }) {
    this.id = ++serial;
    this.track = track;
    this.progress = progress;
    this.finish = finish;
    this.error = error;
    this.waiting = false;
    this.thread.postMessage({ type: "run", options, id: this.id }, []);
  }
  fail(message) {
    this.closed = true;
    this.thread.terminate();
    this.error?.(message);
  }
  resume() {
    this.paused = false;
    if (this.waiting) this.advance();
  }
  advance() {
    this.waiting = this.paused;
    if (!this.paused) this.thread.postMessage({ type: "advance", id: this.id }, []);
  }
  receive(data) {
    if (this.closed) return;
    if (data.type === "error") {
      this.fail(data.message);
      return;
    }
    if (data.id !== this.id) return;
    if (data.type === "result") {
      this.track.info = data.result;
      this.track.last = data.result.end;
      this.finish(data.result, this.track);
      return;
    }
    const { chunk, start, end, meta, floor } = data;
    this.track.frames.set(chunk, start * STRIDE);
    this.track.last = Math.max(this.track.last, end);
    this.track.calculated = end;
    if (meta) this.track.info = meta;
    this.track.floor = floor;
    this.advance();
    this.progress(this.track);
  }
  dispose() {
    this.closed = true;
    this.thread.terminate();
  }
}

export class Engine {
  constructor(worker, assets) {
    this.url = URL.createObjectURL(new Blob([worker], { type: "text/javascript" }));
    this.assets = assets;
    this.reset();
  }
  reset() {
    this.queue = [];
    this.threads = [];
    this.paused = false;
    this.done = 0;
  }
  inspect(options, track, watch) {
    if (!this.preview || this.preview.closed) this.preview = new Channel(this.url, this.assets);
    this.preview.run(options, track, watch);
  }
  cancelPreview() {
    this.preview?.dispose();
    this.preview = null;
  }
  toggle() {
    this.paused = !this.paused;
    for (const ch of this.threads) {
      if (this.paused) ch.paused = true;
      else ch.resume();
    }
    return this.paused;
  }
  stop() {
    this.threads.forEach((ch) => ch.dispose());
    this.reset();
  }
  run(jobs, watch) {
    this.stop();
    this.queue = jobs.slice();
    const max = window.innerWidth < 680 ? 2 : 4;
    const concurrency = Math.min(
      max,
      jobs.length,
      Math.max(1, Math.floor((navigator.hardwareConcurrency || 4) / 2)),
    );
    const start = (channel) => {
      const item = this.queue.shift();
      if (!item) return;
      const track = newTrack();
      watch.start(item, track);
      channel.run(item, track, {
        progress: () => watch.progress(item, track),
        finish: (result) => {
          this.done++;
          watch.finish(item, result, track);
          if (this.done === jobs.length) {
            this.stop();
            watch.complete();
          } else start(channel);
        },
        error: (msg) => {
          this.stop();
          watch.error(msg);
        },
      });
    };
    for (let i = 0; i < concurrency; i++) {
      const channel = new Channel(this.url, this.assets);
      this.threads.push(channel);
      start(channel);
    }
  }
  destroy() {
    this.stop();
    this.cancelPreview();
    URL.revokeObjectURL(this.url);
  }
}
