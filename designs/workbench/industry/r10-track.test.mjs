import test from "node:test";
import assert from "node:assert/strict";
import {
  frameAt,
  atFrame,
  project,
  parseTrack,
  tracks,
  review,
  timing,
  visible,
  rateOptions,
  selected,
  milliseconds,
  timestamp,
} from "./r10-track.mjs";
import movie from "./r10.mjs";

test("R10 • UTF-8 VTT and SRT keep text and millisecond times through export and import", () => {
  const source =
    "\ufeffWEBVTT\r\n\r\nNOTE provenance\r\n\r\nfirst\r\n00:01.250 --> 00:03.780 align:start\r\n<i>画面</i> &amp; &lt;字幕&gt;\r\n换行";
  const parsed = parseTrack(source);
  assert.equal(parsed.normalized, true);
  assert.deepEqual(parsed.cues, [{ id: 1, start: 1250, end: 3780, text: "画面 & <字幕>\n换行" }]);
  for (const ext of ["srt", "vtt"])
    assert.deepEqual(parseTrack(tracks(parsed, ext).text).cues, parsed.cues);
  for (const ms of [0, 1, 999, 60000, 3599999, 3600456, 359999999])
    assert.equal(milliseconds(timestamp(ms)), ms);
  for (const input of ["", "00:60.100", "00:00:00.04", "-1:00:00.000", "00:00:60.500"])
    assert.equal(milliseconds(input), null);
  for (const bad of [
    "00:00.300 --> 00:00.240\n反向",
    "00:01.123 --> 00:02.321\n",
    "WEBVTT\n00:01.000 --> 00:01.001\n缺空行",
  ])
    assert.throws(() => parseTrack(bad));
});

test("R10 • exclusive cue ends, overlap and clipping recalc after trim, late shifts stay atomic", () => {
  const track = project();
  const before = review(track);
  assert.equal(before.rows[1].overlap, 240);
  assert.equal(before.rows[3].excess, 170);
  assert.equal(visible(track).length, 2);
  timing(track, "trim", "");
  assert.equal(review(track).problems.length, 0);
  assert.equal(visible(track).length, 1);
  assert.equal(visible(track)[0].text, "先看清刻度");
  const start = track.cues[0].start;
  timing(track, "offset", "-200");
  timing(track, "offset-all", "");
  assert.equal(track.cues[0].start, start);
  assert.match(track.message, /未做修改/);
  timing(track, "offset", "100");
  timing(track, "offset-all", "");
  assert.equal(review(track).rows[3].excess, 100);
});

test("R10 • nominal frame steps use absolute boundaries without accumulated rounding drift", () => {
  for (const fps of rateOptions) {
    const t = { ...project(), position: 0, fps, demo: false, video: { duration: 150000 } };
    for (let i = 1; i <= 2500; i++) {
      t.position = atFrame(t, 1);
      assert.equal(frameAt(t), i);
      assert.equal(t.position, Math.round((i * 1000) / fps));
    }
    for (let i = 0; i < 2500; i++) t.position = atFrame(t, -1);
    assert.equal(t.position, 0);
  }
  const t = { ...project(), position: 999, fps: 25 };
  assert.equal(atFrame(t, 1), 1000);
  assert.equal(atFrame(t, -1), 960);
});

test("R10 • split, trim, merge and delete preserve a valid selection, blank cues prevent malformed files", () => {
  const t = project();
  timing(t, "trim", "");
  timing(t, "pos", "1723");
  timing(t, "split", "");
  assert.equal(t.cues.length, 5);
  assert.equal(selected(t).start, 1723);
  timing(t, "text", "");
  assert.equal(tracks(t).text, "");
  timing(t, "text", "已修订");
  timing(t, "in", "");
  timing(t, "drag", "1710,2300");
  assert.equal(selected(t).end, 2300);
  timing(t, "merge", "");
  assert.equal(t.cues.length, 4);
  assert.match(selected(t).text, /已修订\n/);
  timing(t, "delete", "");
  assert.equal(t.cues.length, 3);
  assert(selected(t));
  while (t.cues.length) timing(t, "delete", "");
  assert.equal(selected(t), undefined);
  timing(t, "add", "");
  assert.equal(t.cues.length, 1);
});

test("R10 • imported text is inert and missing frame records never manufacture additional footage", async () => {
  const s = movie.init(1);
  movie.act(s, "cut-mode", "subtitles");
  assert.equal(s.track.cues.length, 0);
  assert.equal(s.track.demo, false);
  const data = await movie.readFiles(
    [new File(["1\n00:00:00,000 --> 00:00:01,235\n<img onerror=alert(1)>"], "local.srt")],
    "captions",
    s,
  );
  movie.act(s, data.action, data.value);
  assert.doesNotMatch(movie.view(s).html, /<img/);
  assert.match(movie.view(s).html, /&lt;img/);
  assert.match(movie.view(s).verdict, /未核对片长/);
  const saved = JSON.stringify(s.track);
  await assert.rejects(
    movie.readFiles([new File([new Uint8Array([255])], "bad.srt")], "captions", s),
    /UTF-8/,
  );
  assert.equal(JSON.stringify(s.track), saved);
});
