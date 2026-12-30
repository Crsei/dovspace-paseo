import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUp,
  Captions,
  ChevronDown,
  Clapperboard,
  Diamond,
  Eye,
  Film,
  Flag,
  Hand,
  Layers,
  Magnet,
  MessageSquare,
  Minus,
  MousePointer2,
  Music2,
  PanelLeftClose,
  PanelRight,
  Plus,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  SquareSplitHorizontal,
  Type,
  type LucideIcon,
} from "lucide-react";
import { Button, Tool, Menu, Modal, download } from "../ui";
import {
  TimelineHeader,
  Transport,
  Fullscreen,
  Wave,
  SaveButton,
  Tabs,
  RenderOverlay,
  useRender,
  clamp,
  percent,
  position,
  stamp,
  fps,
  timecode,
  frameSource,
  defaults,
  photo,
  drawFrame,
  drawText,
  useFrame,
  looks,
  filter,
  png,
} from "./timeline-base";
import {
  clip,
  useMovie,
  trackNames,
  getValues,
  type Clip,
  type Key,
  type Movie,
} from "./timeline-model";
function Program({ m }: { m: Movie }) {
  const { clock: c, screen, current, caption, t, short, s } = m;
  const source = current?.src || "";
  const attachment = m.sources[source];
  const src = source.startsWith("local:") ? attachment : source;
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const importedAudio = s.clips.find(
    (k) => k.track === "A1" && k.enabled && k.src && k.start <= t && k.end > t,
  );
  function paint(ctx: CanvasRenderingContext2D, img: HTMLImageElement | HTMLVideoElement) {
    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (current && src) {
      const values = m.monitorSource ? { ...defaults } : getValues(current, t);
      if (!m.monitorSource && current.transition === "Dissolve") {
        const previous = s.clips.find(
          (k) =>
            k.track === "V1" &&
            k !== current &&
            k.enabled &&
            Math.abs(k.end - current.start) < 1 / fps,
        );
        const fraction = clamp((t - current.start) / Math.min(0.6, current.end - current.start));
        if (previous && !previous.video && fraction < 1) {
          const ref = m.sources[previous.src] || previous.src;
          if (ref && !ref.startsWith("local:")) {
            const background = frameSource(ref);
            const a = getValues(previous, previous.end);
            if (!short) a.brightness *= 0.76;
            drawFrame(ctx, background, a);
            values.opacity *= fraction;
          }
        }
      }
      if (!short && !m.monitorSource) values.brightness *= 0.76;
      if (!m.monitorSource && current.transition === "Fade")
        values.opacity *= Math.min(1, (t - current.start) * 2, (current.end - t) * 2);
      if (!m.monitorSource && current.transition === "Push")
        values.x += Math.max(0, 1 - (t - current.start) * 2) * 100;
      if (!m.monitorSource && current.transition === "Zoom")
        values.scale += Math.max(0, 1 - (t - current.start) * 2) * 40;
      drawFrame(ctx, img, values);
    }
    if (caption) {
      const values = getValues(caption, t);
      ctx.save();
      ctx.globalAlpha = values.opacity / 100;
      ctx.translate((values.x * ctx.canvas.width) / 100, (values.y * ctx.canvas.height) / 100);
      drawText(
        ctx,
        caption.name,
        short,
        s.color,
        ((s.size === "Medium" ? 1 : s.size === "Small" ? 0.8 : 1.24) * values.scale) / 100,
        s.position,
      );
      ctx.restore();
    }
  }
  useFrame(screen, current?.video || !src ? photo("city") : src, (ctx, img) => {
    if (current?.video && src && video.current) paint(ctx, video.current);
    else paint(ctx, img);
  });
  useEffect(() => {
    function sync(player: HTMLMediaElement | null, k?: Clip) {
      if (!player || !k) return;
      const seek = t - k.start + k.offset;
      if (
        Number.isFinite(player.duration) &&
        Math.abs(player.currentTime - seek) > (c.playing ? 0.16 : 0.018)
      )
        player.currentTime = clamp(seek, 0, player.duration);
      player.volume = clamp((m.volume * k.gain) / 100);
      player.muted = m.muted;
      player.playbackRate = c.speed;
      if (c.playing && player.paused) void player.play().catch(() => {});
      if (!c.playing) player.pause();
    }
    sync(video.current, current);
    sync(audio.current, importedAudio);
  }, [current, importedAudio, t, c.playing, c.speed, m.muted, m.volume]);
  const tall = short && m.format !== "Square";
  return (
    <div className="tl-program ws-column">
      <div className="ws-toolbar">
        {short ? (
          <>
            <select
              className="ws-input"
              aria-label="Safe area guide"
              value={m.safe ? m.format : "No guides"}
              onChange={(e) => {
                m.guide(e.target.value !== "No guides");
                if (e.target.value !== "No guides") m.shape(e.target.value);
              }}
            >
              {["No guides", "TikTok", "Instagram Reels", "YouTube Shorts", "Square"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <Tool
              icon={Eye}
              label={m.safe ? "Hide safe area" : "Show safe area"}
              active={m.safe}
              onClick={() => m.guide(!m.safe)}
            />
            <span className="ws-spacer" />
            <small>00:{stamp(m.duration)}</small>
          </>
        ) : (
          <Tabs
            options={["Edit", "Color", "Review"]}
            active={m.mode}
            onSelect={(v) => {
              m.view(v);
              m.show("Properties");
              m.inspect(true);
            }}
          />
        )}
      </div>
      <div className="tl-film">
        <div className={"tl-picture " + (tall ? "tl-tall" : short ? "tl-square" : "")}>
          <canvas
            aria-label="Program preview"
            ref={screen}
            width={tall ? (m.quality * 9) / 16 : m.quality}
            height={short ? m.quality : (m.quality * 9) / 16}
            onClick={c.toggle}
          />
          {short && m.safe && (
            <div className="tl-guide" data-format={m.format}>
              <i />
              <i />
            </div>
          )}
          {current && !src && (
            <span className="tl-unlinked">Reattach {current.name} through Import media</span>
          )}
          {current?.video && src && (
            <video
              hidden
              playsInline
              ref={video}
              src={src}
              onLoadedMetadata={(e) => {
                e.currentTarget.currentTime = t - current.start + current.offset;
              }}
              onSeeked={(e) => {
                const ctx = screen.current?.getContext("2d");
                if (ctx) paint(ctx, e.currentTarget);
              }}
            />
          )}
          {importedAudio && <audio ref={audio} src={m.sources[importedAudio.src]} />}
        </div>
      </div>
      <div className="ws-toolbar tl-player">
        <Button variant="ghost" onClick={() => m.modal("Monitor")}>
          {m.monitorSource ? "Source" : "Program"}
        </Button>
        <span className="ws-spacer" />
        <Transport clock={c} edits={s.clips.filter((k) => k.track === "V1").map((k) => k.start)} />
        <span className="ws-spacer" />
        <button className="tl-time" onClick={() => m.modal("Go to timecode")}>
          00:{stamp(t)}
        </button>
        <Fullscreen screen={screen} />
      </div>
    </div>
  );
}

function Timeline({ m }: { m: Movie }) {
  const { s, t, duration, active, tool, short } = m;
  const body = useRef<HTMLDivElement>(null);
  const labels: LucideIcon[] = [Type, Layers, Film, Music2];
  const drag = useRef<{
    clip: Clip;
    x: number;
    start: number;
    end: number;
    edge: string;
    node: HTMLElement;
    width: number;
  } | null>(null);
  const pan = useRef<number | null>(null);
  const tick = short ? 5 : 5;
  function snapped(n: number, k: Clip) {
    if (!m.snap) return n;
    const boundaries = [
      m.t,
      ...s.markers.map((i) => i.time),
      ...s.clips.filter((v) => v !== k).flatMap((v) => [v.start, v.end]),
    ];
    return boundaries.find((value) => Math.abs(value - n) < duration * 0.008) ?? n;
  }
  function row(k: Clip, index: number) {
    const top = trackNames.indexOf(k.track);
    const chosen = k === active;
    const audio = k.track === "A1";
    const at = audio && short ? (index === 0 ? 18 : 50) : 10;
    function begin(e: React.PointerEvent<HTMLButtonElement>) {
      e.stopPropagation();
      if (tool === "Hand") {
        e.currentTarget.setPointerCapture(e.pointerId);
        pan.current = e.clientX + (body.current?.scrollLeft || 0);
        return;
      }
      const ratio = position(e),
        time = k.start + (k.end - k.start) * ratio;
      if (tool === "Blade") {
        m.split(k, time);
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = {
        clip: k,
        x: e.clientX,
        start: k.start,
        end: k.end,
        edge: (e.target as HTMLElement).dataset.edge || "",
        node: e.currentTarget,
        width: e.currentTarget.parentElement!.clientWidth,
      };
      m.focus(k, time);
    }
    function move(e: React.PointerEvent<HTMLButtonElement>) {
      if (
        tool === "Hand" &&
        pan.current !== null &&
        body.current &&
        e.currentTarget.hasPointerCapture(e.pointerId)
      ) {
        body.current.scrollLeft = pan.current - e.clientX;
        return;
      }
      const d = drag.current;
      if (!d || d.clip !== k || Math.abs(e.clientX - d.x) < 2) return;
      const delta = ((e.clientX - d.x) / d.width) * duration;
      if (d.edge === "end") d.end = Math.max(k.start + 0.08, snapped(k.end + delta, k));
      else {
        d.start = clamp(
          snapped(k.start + delta, k),
          0,
          d.edge === "start" ? k.end - 0.08 : duration,
        );
        if (!d.edge) d.end = d.start + k.end - k.start;
      }
      d.node.style.left = percent(d.start / duration);
      d.node.style.width = percent((d.end - d.start) / duration);
    }
    function finish() {
      const d = drag.current;
      drag.current = null;
      if (d && (d.start !== k.start || d.end !== k.end))
        m.timing(k, d.start, d.end, d.edge === "start");
    }
    return (
      <button
        type="button"
        className={"tl-clip tl-track" + top}
        key={k.id}
        title={k.name}
        aria-label={k.name}
        aria-pressed={chosen}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onClick={(e) => {
          if (!e.detail) m.focus(k);
        }}
        style={{
          left: percent(k.start / duration),
          width: percent((k.end - k.start) / duration),
          top: at + "%",
          opacity: k.enabled ? 1 : 0.4,
        }}
      >
        <span>{k.name}</span>
        {k.src && !k.video && !audio && (
          <i style={{ backgroundImage: "url(" + (m.sources[k.src] || k.src) + ")" }} />
        )}
        {audio && <Wave seed={index + 4} />}
        {chosen && (
          <>
            <em data-edge="start" />
            <em data-edge="end" />
          </>
        )}
      </button>
    );
  }
  const tools: [string, LucideIcon][] = [
    ["Select", MousePointer2],
    ["Blade", Scissors],
    ["Hand", Hand],
  ];
  return (
    <section className="tl-timeline ws-column">
      <div className="ws-toolbar">
        {tools.map(([name, icon]) => (
          <Tool
            icon={icon}
            label={name}
            key={name}
            active={name === tool}
            onClick={() => m.pick(name)}
          />
        ))}
        <span className="ws-divider" />
        <Tool label="Add title" icon={Type} onClick={() => m.run("Add title")} />
        <Tool label="Add marker" icon={Flag} onClick={() => m.run("Add marker")} />
        <Tool label="Snapping" icon={Magnet} active={m.snap} onClick={() => m.snapping(!m.snap)} />
        <Menu
          trigger="More"
          items={[
            "Split at playhead",
            "Duplicate",
            "Delete",
            m.magnetic ? "Disable magnetic edit" : "Enable magnetic edit",
            "Import media",
            "Loop playback",
          ].map((label) => ({ label, onClick: () => m.run(label) }))}
        />
        <span className="ws-spacer" />
        <Tool
          icon={Minus}
          label="Zoom out timeline"
          onClick={() => m.scale(Math.max(1, m.zoom - 0.5))}
        />
        <Button variant="ghost" onClick={() => m.scale(1)}>
          Fit
        </Button>
        <Tool
          icon={Plus}
          label="Zoom in timeline"
          onClick={() => m.scale(Math.min(8, m.zoom + 0.5))}
        />
      </div>
      <div className="ws-split">
        <div className="tl-labels tl-rows">
          <small>TRACKS</small>
          {trackNames.map((name, i) => {
            const Icon = labels[i];
            return (
              <small key={name}>
                <Icon size={12} />
                {name}
              </small>
            );
          })}
        </div>
        <div className="ws-scroll" ref={body}>
          <div className="tl-rows tl-grid" style={{ width: m.zoom * 100 + "%" }}>
            <div
              className="tl-area"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                if (tool === "Hand") pan.current = e.clientX + (body.current?.scrollLeft || 0);
                else m.clock.seek(position(e) * duration);
              }}
              onPointerMove={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                if (tool === "Hand" && pan.current && body.current)
                  body.current.scrollLeft = pan.current - e.clientX;
                else m.clock.seek(position(e) * duration);
              }}
            >
              {Array.from({ length: Math.ceil(duration / tick) }, (_, i) => i * tick).map((n) => (
                <span key={n} style={{ left: percent(n / duration) }}>
                  00:{stamp(n)}
                </span>
              ))}
              {s.markers.map((k) => (
                <button
                  key={k.time}
                  type="button"
                  title={k.name}
                  aria-label={k.name}
                  style={{ left: percent(k.time / duration) }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => m.clock.seek(k.time)}
                />
              ))}
              <i style={{ left: percent(t / duration) }} />
            </div>
            {trackNames.map((k) => (
              <div
                className="tl-lane"
                key={k}
                data-tool={tool}
                onClick={(e) => {
                  if (e.target === e.currentTarget) m.clock.seek(position(e) * duration);
                }}
              >
                {s.clips.filter((c) => c.track === k).map(row)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
const fieldMap: Record<Key, [string, number, number]> = {
  x: ["Position X", -100, 100],
  y: ["Position Y", -100, 100],
  scale: ["Scale", 10, 400],
  opacity: ["Opacity", 0, 100],
  crop: ["Crop", 0, 49],
  rotate: ["Rotation", -180, 180],
  brightness: ["Brightness", 0, 200],
  contrast: ["Contrast", 0, 200],
  saturation: ["Saturation", 0, 200],
  warmth: ["Temperature", -100, 100],
  blur: ["Blur", 0, 40],
};
function Control({ m, field, slider = false }: { m: Movie; field: Key; slider?: boolean }) {
  const [label, min, max] = fieldMap[field],
    v = Math.round(m.values[field] * 100) / 100;
  const props = {
    value: v,
    min,
    max,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      m.adjust(field, clamp(+e.target.value, min, max)),
  };
  return (
    <>
      <div className="tl-property">
        <label>
          {label}
          <input className="ws-input" type="number" step=".01" {...props} />
        </label>
        <Tool
          icon={Diamond}
          label={label + " keyframe"}
          active={!!m.active.keys[field]?.length}
          onClick={() => m.adjust(field, v, true)}
        />
      </div>
      {slider && (
        <input
          aria-label={label + " slider"}
          type="range"
          style={{
            background:
              "linear-gradient(to right,var(--fg) " +
              percent((v - min) / (max - min)) +
              ",var(--hover) 0)",
          }}
          {...props}
        />
      )}
    </>
  );
}
function Group({
  name,
  show = false,
  children,
}: {
  name: string;
  show?: boolean;
  children: ReactNode;
}) {
  const [open, toggle] = useState(show);
  return (
    <section className="tl-group">
      <button type="button" aria-expanded={open} onClick={() => toggle(!open)}>
        {name}
        <ChevronDown size={14} />
      </button>
      {open && <div>{children}</div>}
    </section>
  );
}
function Media({ m }: { m: Movie }) {
  const [asset, choose] = useState("city");
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(4);
  const [head, scrub] = useState(0);
  const span = end - start;
  function place(mode: string) {
    const time = mode === "Append" ? m.duration : Math.round(m.t * fps) / fps;
    const item = clip(mode === "Connect" ? "V2" : "V1", asset, time, time + span, photo(asset));
    item.offset = start;
    if (mode !== "Insert") {
      m.add(item);
      return;
    }
    const clips = m.s.clips.flatMap((k) => {
      if (k.start >= time) return [{ ...k, start: k.start + span, end: k.end + span }];
      if (k.track !== "V1" || k.end <= time) return [k];
      return [
        { ...k, end: time },
        {
          ...k,
          id: crypto.randomUUID(),
          start: time + span,
          end: k.end + span,
          offset: k.offset + time - k.start,
        },
      ];
    });
    m.update(
      {
        clips: [...clips, item],
        markers: m.s.markers.map((marker) =>
          marker.time < time ? marker : { ...marker, time: marker.time + span },
        ),
      },
      "Inserted " + asset,
    );
    m.focus(item);
  }
  return (
    <div className="tl-media">
      <Button onClick={() => m.run("Import media")}>Import media</Button>
      <Button onClick={() => m.run("Add studio tour")}>Studio tour</Button>
      <div className="tl-source-edit">
        <b>{asset}</b> · {stamp(start)} – {stamp(end)}
        <input
          type="range"
          aria-label="Source playhead"
          min={0}
          max={4 * fps}
          value={Math.round(head * fps)}
          onChange={(e) => scrub(+e.target.value / fps)}
        />
        <div className="tl-tags">
          <Button disabled={head >= end} onClick={() => setStart(head)}>
            Mark in
          </Button>
          <Button disabled={head <= start} onClick={() => setEnd(head)}>
            Mark out
          </Button>
          <Button
            onClick={() => {
              setStart(0);
              setEnd(4);
              scrub(0);
            }}
          >
            Full source
          </Button>
          {["Append", "Insert", "Connect"].map((action) => (
            <Button key={action} onClick={() => place(action)}>
              {action}
            </Button>
          ))}
        </div>
      </div>
      {[
        "city",
        "desk",
        "office",
        "portrait",
        "architecture",
        "forest",
        "mountain",
        "sunset",
        "coast",
        "sea",
      ].map((name) => (
        <button
          type="button"
          key={name}
          title={"Select " + name}
          aria-pressed={asset === name}
          onClick={() => choose(name)}
        >
          <img src={photo(name)} alt="" />
          {name}
          <Plus size={13} />
        </button>
      ))}
    </div>
  );
}
function Properties({ m }: { m: Movie }) {
  const { active: k, short, s, mode } = m;
  const [comment, write] = useState("");
  const review = mode === "Review";
  const fields = Object.keys(k.keys) as Key[];
  const options = ["Properties", "Media", "History"];
  return (
    <aside className="tl-inspector ws-column">
      <div className="ws-toolbar">
        {short ? (
          "Properties"
        ) : (
          <Tabs
            options={options}
            active={m.panel}
            onSelect={(value) => {
              m.show(value);
              if (review) m.view("Edit");
            }}
          />
        )}
      </div>
      <div className="ws-scroll">
        {review ? (
          <div className="tl-form">
            <b>Review notes</b>
            {s.notes.map((n) => (
              <button key={n.time + n.text} type="button" onClick={() => m.clock.seek(n.time)}>
                {stamp(n.time)} · {n.text}
              </button>
            ))}
            <input
              className="ws-input"
              placeholder="Add a note"
              value={comment}
              onChange={(e) => write(e.target.value)}
            />
            <Button
              disabled={!comment.trim()}
              onClick={() => {
                m.update({ notes: [...s.notes, { time: m.t, text: comment }] }, "Comment added");
                write("");
              }}
            >
              Comment
            </Button>
          </div>
        ) : m.panel === "Media" ? (
          <Media m={m} />
        ) : m.panel === "History" ? (
          <div className="tl-form">
            <b>{s.project}</b>
            <ol>
              {s.history.map((action, i) => (
                <li key={String(s.history.length - i) + action}>{action}</li>
              ))}
            </ol>
            <Button disabled={!m.history.undo} onClick={m.history.undo}>
              Undo last edit
            </Button>
            <Button disabled={!m.history.redo} onClick={m.history.redo}>
              Redo
            </Button>
            <b>Markers</b>
            {s.markers.map((marker) => (
              <Button key={marker.time} onClick={() => m.clock.seek(marker.time)}>
                {marker.name} · {stamp(marker.time)}
              </Button>
            ))}
          </div>
        ) : (
          <>
            <div className="tl-source">
              <Film size={17} />
              <div>
                <b>{k.name}</b>
                <small>
                  00:{stamp(k.end - k.start)} · {k.track === "V1" ? "primary" : k.track}
                </small>
              </div>
              <span className="ws-spacer" />
              <Tool
                icon={RotateCcw}
                label="Reset clip effects"
                onClick={() => m.run("Reset clip effects")}
              />
            </div>
            {k.track === "T1" && (
              <div className="tl-form">
                <input
                  className="ws-input"
                  aria-label="Title text"
                  value={k.name}
                  onChange={(e) => m.patch(k, { name: e.target.value }, "Edited title")}
                />
              </div>
            )}
            <Group name="Compositing" show>
              <label className="tl-pair">
                Clip enabled
                <input
                  type="checkbox"
                  checked={k.enabled}
                  onChange={() => m.patch(k, { enabled: !k.enabled }, "Toggled clip")}
                />
              </label>
              <Control m={m} field="opacity" slider />
            </Group>
            <Group name="Transform" show={mode === "Edit"} key={mode}>
              <Control m={m} field="x" />
              <Control m={m} field="y" />
              <Control m={m} field="scale" slider />
              <Control m={m} field="rotate" />
              <p>Add a keyframe, move the playhead and adjust a value to animate.</p>
            </Group>
            <Group name="Crop">
              <Control m={m} field="crop" slider />
            </Group>
            <Group name="Color" key={"color" + mode} show={mode === "Color"}>
              {(["brightness", "contrast", "saturation", "warmth", "blur"] as const).map(
                (field) => (
                  <Control key={field} field={field} m={m} slider />
                ),
              )}
            </Group>
            <Group name="Timing">
              <label className="tl-pair">
                Start
                <input
                  className="ws-input"
                  type="number"
                  min={0}
                  step=".04"
                  value={k.start}
                  onChange={(e) => m.timing(k, +e.target.value, +e.target.value + k.end - k.start)}
                />
              </label>
              <label className="tl-pair">
                End
                <input
                  className="ws-input"
                  type="number"
                  min={k.start + 0.08}
                  step=".04"
                  value={k.end}
                  onChange={(e) => m.timing(k, k.start, +e.target.value)}
                />
              </label>
            </Group>
            <Group name="Audio">
              <label className="tl-pair">
                Volume
                <input
                  type="range"
                  value={k.gain}
                  onChange={(e) => m.patch(k, { gain: +e.target.value }, "Volume changed")}
                />
              </label>
              <Button onClick={() => m.run("Import media")}>Attach audio</Button>
            </Group>
            <Group name="Keyframes">
              {fields.flatMap((f) =>
                k.keys[f]?.map((item) => (
                  <Button key={f + item.at} onClick={() => m.clock.seek(k.start + item.at)}>
                    {fieldMap[f][0]} · {stamp(item.at)}
                  </Button>
                )),
              )}
            </Group>
          </>
        )}
      </div>
      {!short && (
        <div className="ws-status">
          {s.clips.length} clips · 00:{stamp(m.duration)}
        </div>
      )}
    </aside>
  );
}
function Assistant({ m }: { m: Movie }) {
  const [request, write] = useState(""),
    [pending, offer] = useState("");
  function suggest(raw: string) {
    offer(
      /mono|gray|black/i.test(raw)
        ? "Monochrome"
        : /fade/i.test(raw)
          ? "Fade in and out"
          : "Cinematic color",
    );
    write("");
  }
  return (
    <aside className="tl-assistant ws-column">
      <div className="ws-toolbar">
        <b>Workspaces Video</b>
        <span className="ws-spacer" />
        <Tool icon={PanelLeftClose} label="Hide AI chat" onClick={() => m.toggleChat(false)} />
      </div>
      <div className="ws-toolbar tl-muted">{m.s.project}</div>
      <div className="tl-conversation ws-scroll">
        <p>Cut a short launch film from our studio footage.</p>
        <span>
          The rough cut runs {m.duration.toFixed(1)} seconds. The opening shot leads into the design
          process and the final build.
        </span>
        <small>Choose a local edit for the selected clip and review it before applying.</small>
        {pending && (
          <div className="tl-form">
            <b>
              {pending} · {m.active.name}
            </b>
            <Button
              onClick={() => {
                m.preset(pending);
                offer("");
              }}
            >
              Apply
            </Button>
            <Button onClick={() => offer("")}>Dismiss</Button>
          </div>
        )}
      </div>
      <div className="tl-hints">
        {["Cinematic color", "Fade in and out", "Monochrome"].map((v) => (
          <Button key={v} onClick={() => suggest(v)}>
            {v}
          </Button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          suggest(request);
        }}
      >
        <input
          placeholder="Describe an edit…"
          value={request}
          onChange={(e) => write(e.target.value)}
        />
        <div className="tl-pair">
          {m.active.name}
          <Button
            type="submit"
            variant="primary"
            aria-label="Send message"
            disabled={!request.trim()}
          >
            <ArrowUp size={16} />
          </Button>
        </div>
      </form>
    </aside>
  );
}
const drawers: [string, LucideIcon][] = [
  ["Media", Film],
  ["Text", Type],
  ["Captions", Captions],
  ["Transitions", SquareSplitHorizontal],
  ["Looks", SlidersHorizontal],
  ["Music", Music2],
];
function Library({ m }: { m: Movie }) {
  const { drawer, s } = m;
  const cuts = Math.max(0, s.clips.filter((c) => c.track === "V1").length - 1);
  return (
    <>
      <nav className="tl-rail">
        {drawers.map(([title, Icon]) => (
          <button
            key={title}
            type="button"
            aria-pressed={drawer === title && m.library}
            onClick={() => {
              m.open(title);
              m.browse(drawer !== title || !m.library);
              if (innerWidth <= 900) m.inspect(false);
            }}
          >
            <Icon size={16} />
            {title}
          </button>
        ))}
      </nav>
      {m.library && (
        <section className="tl-library ws-column">
          <div className="ws-toolbar">{drawer}</div>
          {drawer === "Media" && (
            <div className="ws-scroll">
              <Media m={m} />
            </div>
          )}
          {drawer === "Music" && (
            <div className="tl-form">
              <p>Attach your own audio for local playback.</p>
              <Button onClick={() => m.run("Import media")}>Import audio</Button>
              {s.clips
                .filter((c) => c.track === "A1")
                .map((c) => (
                  <Button key={c.id} onClick={() => m.focus(c)}>
                    {c.name}
                  </Button>
                ))}
            </div>
          )}
          {drawer === "Looks" && (
            <div className="ws-scroll tl-media">
              <Button
                onClick={() =>
                  m.update(
                    {
                      clips: s.clips.map((c) =>
                        c.track.startsWith("V")
                          ? {
                              ...c,
                              adjust: {
                                ...c.adjust,
                                contrast: m.values.contrast,
                                brightness: m.values.brightness,
                                saturation: m.values.saturation,
                                warmth: m.values.warmth,
                              },
                            }
                          : c,
                      ),
                    },
                    "Applied look to all shots",
                  )
                }
              >
                Use this look on every shot
              </Button>
              {Object.entries(looks).map(([name, a]) => (
                <button key={name} type="button" onClick={() => m.preset(name)}>
                  <img
                    src={
                      !m.active.video && m.active.src.startsWith("/") ? m.active.src : photo("city")
                    }
                    style={{ filter: filter(a) }}
                    alt=""
                  />
                  {name}
                </button>
              ))}
            </div>
          )}
          {drawer === "Transitions" && (
            <div className="tl-form">
              <b>Into {m.active.name}</b>
              <Button onClick={() => m.setTransition("None")}>Cut</Button>
              <Button onClick={() => m.setTransition("Dissolve")}>Dissolve</Button>
              <Button disabled={!cuts} onClick={() => m.setTransition("Dissolve", true)}>
                Dissolve all {cuts}
              </Button>
              <Button disabled={!cuts} onClick={() => m.setTransition("None", true)}>
                Cut all {cuts}
              </Button>
              {["Fade", "Push", "Zoom"].map((name) => (
                <Button
                  key={name}
                  variant={m.active.transition === name ? "primary" : "outline"}
                  onClick={() => m.patch(m.active, { transition: name }, "Added transition")}
                >
                  {name}
                </Button>
              ))}
            </div>
          )}
          {["Captions", "Text"].includes(drawer) && (
            <>
              <div className="tl-form">
                {drawer === "Text" && (
                  <>
                    <Button onClick={() => m.run("Add title")}>Add title</Button>
                    {Object.entries({
                      Hook: "Stop scrolling",
                      "Plain title": "Your next site",
                      "Lower third": "Your name here",
                      "Title card": "LAUNCH DAY",
                    }).map(([name, text]) => (
                      <Button key={name} onClick={() => m.add(clip("T1", text, m.t, m.t + 2))}>
                        {name}
                      </Button>
                    ))}
                  </>
                )}
                <div className="tl-styles">
                  {["#ffffff", "#facc15", "#66ff99", "#ff8899"].map((color, i) => (
                    <button
                      type="button"
                      key={color}
                      aria-label={["White", "Marker", "Mint", "Coral"][i]}
                      aria-pressed={s.color === color}
                      style={{ color }}
                      onClick={() => m.update({ color }, "Caption style")}
                    >
                      Aa
                    </button>
                  ))}
                </div>
                <label className="tl-pair">
                  Size
                  <select
                    className="ws-input"
                    aria-label="Caption size"
                    value={s.size}
                    onChange={(e) => m.update({ size: e.target.value }, "Caption size")}
                  >
                    {["Small", "Medium", "Large"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label className="tl-pair">
                  Position
                  <input
                    type="range"
                    min={6}
                    max={94}
                    value={s.position}
                    onChange={(e) => m.update({ position: +e.target.value }, "Caption position")}
                  />
                </label>
              </div>
              <div className="ws-scroll">
                {m.titles.map((k, i) => (
                  <label className="tl-caption" key={k.id} data-current={m.caption === k}>
                    <button type="button" onClick={() => m.focus(k)}>
                      {k.start.toFixed(1)}s
                    </button>
                    <input
                      aria-label={"Caption " + (i + 1)}
                      value={k.name}
                      onFocus={() => m.clock.seek(k.start)}
                      onChange={(e) => m.patch(k, { name: e.target.value }, "Edited caption")}
                    />
                  </label>
                ))}
              </div>
              <div className="ws-toolbar">
                <Button onClick={() => m.run("Import SRT")}>Import SRT</Button>
                <Button onClick={() => m.run("Export SRT")}>Export SRT</Button>
              </div>
            </>
          )}
        </section>
      )}
    </>
  );
}
export function MovieEditor({ short }: { short: boolean }) {
  const m = useMovie(short);
  const { dialog, history: h } = m;
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        dialog ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.defaultPrevented ||
        (e.target as HTMLElement).closest("textarea,input,select,[contenteditable],[role=menu]")
      )
        return;
      const k = e.key.toLowerCase();
      const tool = ({ v: "Select", b: "Blade", h: "Hand" } as Record<string, string>)[k];
      if (tool) m.pick(tool);
      else if (k === "m") m.run("Add marker");
      else if (k === "s") m.run("Split clip");
      else if (k === "delete" || k === "backspace") m.run("Delete clip");
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [dialog, m]);
  const actions = {
    File: ["Import media", "Add studio tour", "Save project", "Export"],
    Edit: ["Undo", "Redo", "Duplicate clip", "Delete clip", "Add title", "Add marker"],
    Trim: ["Split clip", "Trim start to playhead", "Trim end to playhead"],
    View: [short ? "Library" : "AI chat", "Inspector", "Fit", "Loop playback"],
    Help: ["Keyboard shortcuts"],
  };
  const render = useRender(m.screen, m.clock, "workspace-film");
  const close = () => m.modal("");
  const menus = (
    <TimelineHeader
      title={short ? "Short form" : "Video"}
      icon={Clapperboard}
      undo={h.undo}
      redo={h.redo}
      run={m.run}
      menus={actions}
      actions={
        <>
          {!m.chat && !short && (
            <Tool icon={MessageSquare} label="AI chat" onClick={() => m.toggleChat(true)} />
          )}
          <Tool
            icon={PanelRight}
            label="Inspector"
            onClick={() => {
              m.inspect(!m.inspector);
              if (innerWidth < 900) {
                m.browse(false);
                m.toggleChat(false);
              }
            }}
          />
          <SaveButton onClick={() => m.run("Export")} />
        </>
      }
    />
  );
  const tracks = <Timeline m={m} />;
  return (
    <div className={"tl tl-movie ws-split " + (short ? "tl-short" : "tl-long")}>
      {m.chat && <Assistant m={m} />}
      <div className="tl-main ws-column">
        {menus}
        <div className="ws-split">
          <div className="tl-main ws-column">
            {short ? (
              <div className="ws-split">
                <Library m={m} />
                {m.inspector && <Properties m={m} />}
              </div>
            ) : (
              <Program m={m} />
            )}
            {tracks}
          </div>
          {short ? <Program m={m} /> : m.inspector && <Properties m={m} />}
        </div>
      </div>
      <input
        type="file"
        hidden
        ref={m.input}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void m.importFile(file);
          e.target.value = "";
        }}
      />
      <Modal open={!!dialog} title={dialog} onClose={close}>
        {dialog === "Export" && (
          <div className="tl-form">
            <Button
              variant="primary"
              onClick={() => {
                close();
                render.record();
              }}
            >
              Render silent WebM
            </Button>
            <Button onClick={() => png(m.screen.current, "frame")}>Export frame PNG</Button>
            <Button
              onClick={() =>
                download("film.json", JSON.stringify(m.s, null, 2), "application/json")
              }
            >
              Download edit list JSON
            </Button>
            <Button onClick={() => m.run("Export SRT")}>Export SRT</Button>
          </div>
        )}
        {dialog === "Monitor" && (
          <div className="tl-form">
            <Button
              onClick={() => {
                m.sourceMode(!m.monitorSource);
                close();
              }}
            >
              {m.monitorSource ? "Switch to program" : "Switch to source"}
            </Button>
            <label className="tl-pair">
              Preview quality
              <select
                className="ws-input"
                aria-label="Preview quality"
                value={m.quality}
                onChange={(e) => m.resolution(+e.target.value)}
              >
                {[1920, 1280, 640].map((q) => (
                  <option key={q} value={q}>
                    {q} px
                  </option>
                ))}
              </select>
            </label>
            <label className="tl-pair">
              Monitor volume
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={m.volume}
                onChange={(e) => m.monitor(+e.target.value)}
              />
            </label>
            <Button aria-pressed={m.muted} onClick={() => m.mute(!m.muted)}>
              {m.muted ? "Unmute monitoring" : "Mute monitoring"}
            </Button>
            <Button onClick={() => png(m.screen.current, "frame")}>Save frame</Button>
          </div>
        )}
        {dialog === "Go to timecode" && (
          <form
            className="tl-form"
            onSubmit={(e) => {
              e.preventDefault();
              const raw = String(new FormData(e.currentTarget).get("timecode"));
              const [hour, mn, s, f] = raw.split(":").map(Number);
              m.clock.seek(hour * 3600 + mn * 60 + s + f / fps);
              close();
            }}
          >
            HH:MM:SS:FF
            <label>
              Timecode
              <input
                type="text"
                name="timecode"
                className="ws-input"
                required
                pattern="[0-9]{2}:[0-5][0-9]:[0-5][0-9]:([01][0-9]|2[0-3])"
                defaultValue={timecode(m.t)}
              />
            </label>
            <div className="tl-pair">
              <Button onClick={close}>Cancel</Button>
              <Button variant="primary" type="submit">
                Apply
              </Button>
            </div>
          </form>
        )}
        {dialog === "Keyboard shortcuts" && (
          <p>
            Space to play or pause. Arrow keys step one frame. Drag a clip to move it. Select it and
            drag its edges to trim. Select Blade and click a clip to split. Use V, B and H for
            Select, Blade and Hand. S splits at the playhead, M toggles a marker, and Delete removes
            the selection.
          </p>
        )}
      </Modal>
      <RenderOverlay clock={m.clock} encoder={render} />
    </div>
  );
}
