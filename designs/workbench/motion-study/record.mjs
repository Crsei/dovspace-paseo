import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
import { stages } from "./director.mjs";

const out = new URL("../../../artifacts/workbench-motion/", import.meta.url);
const entry = new URL("index.html", out);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sha256 = hash(await readFile(entry));
const width = 1080,
  height = 1350,
  fps = 30,
  frames = 20 * fps;
const filename = "robotics.mp4";
const markers = new URL("chapters.ffmeta", out);
const chapter = stages.map(
  (stage, i) => `[CHAPTER]
TIMEBASE=1/1000
START=${i * 3200}
END=${i === 5 ? 20000 : (i + 1) * 3200}
title=${stage.cn} · ${stage.name}`,
);
await writeFile(
  markers,
  [";FFMETADATA1", "title=O56 · Robotics engineering", ...chapter].join("\n") + "\n",
);
const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
  args: ["--no-proxy-server"],
});
const errors = [];
const snapshots = new Map([
  [0, "start"],
  [38, "assembly"],
  [87, "cooler"],
  [177, "processor"],
  [265, "camera"],
  [371, "header"],
  [453, "core"],
  [536, "feedback"],
  [598, "finish"],
]);
const release = new URL(filename, out);
const encoder = spawn(
  "ffmpeg",
  [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-threads",
    "4",
    "-f",
    "image2pipe",
    "-framerate",
    String(fps),
    "-c:v",
    "png",
    "-i",
    "pipe:0",
    "-f",
    "ffmetadata",
    "-i",
    fileURLToPath(markers),
    "-map",
    "0:v:0",
    "-map_metadata",
    "1",
    "-map_chapters",
    "1",
    "-an",
    "-vcodec",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "15",
    "-preset",
    "fast",
    "-threads",
    "8",
    "-movflags",
    "+faststart",
    fileURLToPath(release),
  ],
  { stdio: ["pipe", "ignore", "inherit"] },
);
const finished = once(encoder, "close");
try {
  const capture = async () => {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
      offline: true,
      reducedMotion: "reduce",
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(entry.href + "#reel");
    await page.locator("[data-ready=yes]").waitFor();
    const cdp = await page.context().newCDPSession(page);
    return async (frame) => {
      const state = await page.evaluate((t) => window.showFrame(t), frame / fps);
      assert.equal(state.stage, Math.min(5, Math.floor(frame / 96)));
      const { data } = await cdp.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
        fromSurface: true,
        optimizeForSpeed: true,
      });
      const bytes = Buffer.from(data, "base64");
      assert.equal(bytes.readUInt32BE(16), width);
      assert.equal(bytes.readUInt32BE(20), height);
      if (snapshots.has(frame)) await writeFile(new URL(snapshots.get(frame) + ".png", out), bytes);
      return bytes;
    };
  };
  const slots = await Promise.all([capture(), capture(), capture()]);
  for (let i = 0; i < frames; i += slots.length) {
    const shots = await Promise.all(slots.map((render, j) => render(i + j)));
    for (const shot of shots) if (!encoder.stdin.write(shot)) await once(encoder.stdin, "drain");
    assert.deepEqual(errors, []);
    if (i % 30 === 0) console.log(new Date().toISOString(), i, frames);
  }
  encoder.stdin.end();
  const [result] = await finished;
  assert.equal(result, 0);
  assert.equal(hash(await readFile(entry)), sha256);
  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration,size:stream=codec_name,width,height,nb_frames:chapter=start_time:chapter_tags=title",
        "-of",
        "json",
        fileURLToPath(release),
      ],
      { encoding: "utf8" },
    ),
  );
  assert.equal(Number(probe.format.duration), 20);
  assert.equal(probe.chapters.length, 6);
  const video = probe.streams.find((stream) => stream.codec_name === "h264");
  assert.deepEqual([video.width, video.height, Number(video.nb_frames)], [width, height, frames]);
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-threads",
    "3",
    "-i",
    fileURLToPath(release),
    "-map",
    "0:v",
    "-f",
    "null",
    "-",
  ]);
  const report = {
    file: filename,
    source: sha256,
    sha256: hash(await readFile(release)),
    browser: browser.version(),
    ...probe,
  };
  await writeFile(new URL("recording.json", out), JSON.stringify(report, null, 2) + "\n");
  console.log(report);
} finally {
  if (!encoder.stdin.writableEnded) encoder.stdin.end();
  await browser.close();
}
