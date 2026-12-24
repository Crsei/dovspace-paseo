import { useStableEvent } from "@/hooks/use-stable-event";
import { useId, useLayoutEffect, useMemo, useRef } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Check,
  ChevronRight,
  CircleDashed,
  ExternalLink,
  FileCheck2,
  LineChart,
  ListFilter,
  Pause,
  Play,
  RotateCcw,
  Search,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import type { Catalog, Scene } from "./catalog";
import { slideSeconds, type Application, type View } from "./desktop";

const labels: Record<string, string> = {
  done: "已完成",
  in_progress: "进行中",
  review: "待审阅",
  draft: "草稿",
  blocked: "受阻",
  proposed: "提议中",
  accepted: "已采纳",
  planned: "计划中",
  cancelled: "已取消",
  todo: "待开始",
  backlog: "待排期",
  pass: "通过记录",
  fail: "失败记录",
  inconclusive: "未定论",
  none: "无关联记录",
};
function receiptClass(result: string) {
  if (result === "pass") return "ds-ok";
  return result === "fail" ? "ds-danger" : "ds-warn";
}
const sceneLabels = { display: "已发布成果", change: "产品变更", task: "项目任务" };
function label(value: string) {
  return labels[value] ?? value;
}
export function number(value: number) {
  return String(value).padStart(2, "0");
}
interface ContentProps {
  app: Application;
  catalog: Catalog;
  onOpen: (path: string) => void;
  update: (patch: Partial<Omit<View, "follow">>) => void;
}
function Source({
  scene,
  onOpen,
  story = false,
}: {
  scene: Scene;
  onOpen: ContentProps["onOpen"];
  story?: boolean;
}) {
  const openSource = useStableEvent(() => onOpen(story ? scene.storyPath : scene.path));
  return (
    <div className="ds-source">
      <span>
        {scene.taskId ?? "产品变更"}
        {scene.version !== null ? ` · v${scene.version}` : ""}
        {scene.date && ` · ${scene.date.slice(0, 10)}`}
      </span>
      <button type="button" onClick={openSource} data-testid="open-source">
        {story ? "打开故事板" : "查看来源"}
        <ArrowUpRight />
      </button>
    </div>
  );
}
function Evidence({ scene, onOpen }: { scene: Scene; onOpen: ContentProps["onOpen"] }) {
  const openReceipt = useStableEvent(() => onOpen(scene.path));
  if (!scene.evidence.length)
    return (
      <div className="ds-empty">
        <CircleDashed />
        <strong>没有关联的验收记录</strong>
        <span>任务状态和成果发布不能代替验收。</span>
      </div>
    );
  return (
    <div className="ds-receipts">
      <p className="ds-muted">这些记录关联到任务，是否适用于当前版本需核对下方范围。</p>
      {scene.evidence.map(({ id, data }) => (
        <article key={id}>
          <small>
            <span className={`ds-dot ${receiptClass(data.result)}`} />
            {label(data.result)} · {data.observedAt.slice(0, 10)}
          </small>
          <h3>{data.method}</h3>
          <p>{data.scope}</p>
          <button type="button" onClick={openReceipt}>
            <FileCheck2 />
            {data.artifactVersionRefs.length} 个产物版本 · 去工作台核对
            <ExternalLink />
          </button>
        </article>
      ))}
    </div>
  );
}
function Points({
  scene,
  view,
  update,
}: {
  scene: Scene;
  view: View;
  update: ContentProps["update"];
}) {
  const points = scene.points.length
    ? scene.points
    : scene.entries.map((entry) => ({
        label: entry.request,
        detail: entry.change,
        time: entry.day,
      }));
  const togglePoint = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) => {
    const i = Number(e.currentTarget.value);
    update({ point: view.point === i ? -1 : i });
  });
  if (!points.length)
    return <div className="ds-empty">此成果没有可展开的结构化内容，请查看来源。</div>;
  return (
    <div className="ds-points">
      {points.map((p, index) => {
        const active = index === view.point;
        return (
          <div
            className="ds-point"
            data-selected={active}
            key={`${p.time ?? ""}:${p.label}:${p.detail}`}
          >
            <button
              type="button"
              aria-expanded={active}
              value={index}
              onClick={togglePoint}
              data-testid="scene-point"
            >
              <span className="ds-index">{number(index + 1)}</span>
              <span>{p.label}</span>
              {p.time && <small>{p.time}</small>}
              {active ? <ArrowDownRight /> : <ChevronRight />}
            </button>
            {active && p.detail && <p>{p.detail}</p>}
          </div>
        );
      })}
    </div>
  );
}
function Workbench({ catalog, app, update, onOpen, scene }: ContentProps & { scene: Scene }) {
  const view = app.view;
  const matched = useMemo(() => {
    const term = view.query.trim().toLocaleLowerCase();
    if (!term) return catalog.scoped ? catalog.scenes.filter((s) => s.matches) : catalog.scenes;
    return catalog.scenes.filter((s) =>
      `${s.taskId ?? ""} ${s.title} ${s.description}`.toLocaleLowerCase().includes(term),
    );
  }, [catalog, view.query]);
  const results = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const rail = results.current;
    const selected = rail?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (!rail || !selected) return;
    if (
      selected.offsetLeft < rail.scrollLeft ||
      selected.offsetLeft + selected.offsetWidth > rail.scrollLeft + rail.clientWidth
    )
      rail.scrollLeft = selected.offsetLeft;
  }, [scene.id, matched]);
  const search = useStableEvent((e: React.ChangeEvent<HTMLInputElement>) =>
    update({ query: e.target.value }),
  );
  const clearSearch = useStableEvent(() => update({ query: "" }));
  const chooseScene = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    update({ scene: e.currentTarget.value, section: "summary" }),
  );
  const summary = useStableEvent(() => update({ section: "summary", point: 0 }));
  const details = useStableEvent(() => update({ section: "details" }));
  const evidence = useStableEvent(() => update({ section: "evidence" }));
  return (
    <div className="ds-pane ds-workbench">
      <div className="ds-scope">
        <label>
          <Search />
          <input
            value={view.query}
            onChange={search}
            aria-label="搜索成果"
            placeholder="搜索成果或任务号"
          />
          {view.query && (
            <button type="button" title="清除搜索" onClick={clearSearch}>
              <X />
            </button>
          )}
        </label>
        <span>{matched.length} 项</span>
      </div>
      <div className="ds-results" role="group" aria-label="项目成果" ref={results}>
        {matched.map((s) => (
          <button
            type="button"
            key={s.id}
            title={s.title}
            aria-pressed={scene.id === s.id}
            data-testid="workbench-item"
            value={s.id}
            onClick={chooseScene}
          >
            <span className="ds-item-title">{s.title}</span>
            <span className="ds-item-meta">
              {s.taskId ?? "产品变更"}
              {s.version !== null ? ` · v${s.version}` : ""}
            </span>
          </button>
        ))}
        {!matched.length && <p>未找到匹配的成果</p>}
      </div>
      <div className="ds-reading" key={scene.id}>
        <div className="ds-meta">
          <span>{sceneLabels[scene.type]}</span>
          <span className="ds-pip" />
          <span>{label(scene.status)}</span>
        </div>
        <h1>{scene.title}</h1>
        <p>{scene.description || "此项没有文字摘要。"}</p>
        <div className="ds-tabs" role="group" aria-label="成果视图">
          <button type="button" aria-pressed={view.section === "summary"} onClick={summary}>
            成果解读
          </button>
          <button type="button" aria-pressed={view.section === "details"} onClick={details}>
            演进记录 <small>{scene.entries.length}</small>
          </button>
          <button type="button" aria-pressed={view.section === "evidence"} onClick={evidence}>
            任务证据 <small>{scene.evidence.length}</small>
          </button>
        </div>
        {view.section === "summary" && <Points scene={scene} view={view} update={update} />}
        {view.section === "evidence" && <Evidence scene={scene} onOpen={onOpen} />}
        {view.section === "details" &&
          (scene.entries.length ? (
            <div className="ds-timeline">
              {scene.entries.map((e) => (
                <article key={`${e.day}:${e.request}`}>
                  <small>{e.day}</small>
                  <h3>{e.request}</h3>
                  <p>{e.change}</p>
                  {e.source && <small>{e.source}</small>}
                </article>
              ))}
            </div>
          ) : (
            <div className="ds-empty">此成果没有附带演进记录。</div>
          ))}
      </div>
      <Source scene={scene} onOpen={onOpen} />
    </div>
  );
}

/** Original contour landscape. Its sun follows the current chapter, not a second timer. */
function Landscape({ fraction }: { fraction: number }) {
  const id = useId();
  return (
    <>
      <svg
        className="ds-landscape"
        viewBox="0 0 560 202"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="var(--ds-paper)" />
            <stop offset="1" stopColor="var(--ds-mist)" />
          </linearGradient>
        </defs>
        <path d="M0 0H560V202H0Z" fill={`url(#${id})`} />
        <path
          d="M0 145 Q69 162 148 141 T285 144 C348 152 389 101 463 123 Q505 129 560 78 V202H0Z"
          fill="var(--ds-far)"
        />
        <path
          d="M0 107 C84 92 153 164 225 147 S324 144 381 161 Q436 165 560 117 V202H0Z"
          fill="var(--ds-mid)"
        />
        <path
          d="M0 185 C92 131 152 207 260 174 S360 173 434 147 Q507 114 560 112 V202H0Z"
          fill="var(--ds-near)"
        />
        {Array.from({ length: 14 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${157 + i * 4} C96 ${129 + i * 4} 213 ${214 + i * 1.4} 302 ${170 + i * 4} S475 ${154 + i * 6} 560 ${107 + i * 4}`}
            fill="none"
            stroke="var(--ds-paper)"
            opacity=".36"
            strokeWidth=".8"
          />
        ))}
      </svg>
      <span className="ds-sun" aria-hidden="true" style={sunPosition(fraction)} />
    </>
  );
}
function sunPosition(fraction: number) {
  return { left: `${77 + fraction * 10}%`, top: `${35 - Math.sin(fraction * Math.PI) * 9}%` };
}
function Story({ catalog, app, scene, update, onOpen }: ContentProps & { scene: Scene }) {
  const { order } = catalog;
  const titles = useMemo(() => new Map(catalog.scenes.map((s) => [s.id, s.title])), [catalog]);
  const view = app.view;
  const index = order.indexOf(scene.id);
  const last = index === order.length - 1;
  const ended = last && view.seconds === slideSeconds;
  const startLabel = ended ? "从头播放" : "播放故事";
  const StartIcon = ended ? RotateCcw : Play;
  const entries = scene.entries;
  const selected = entries[view.point] ?? entries[0];
  function go(i: number) {
    update({ scene: order[i], playing: false, point: 0 });
  }
  const selectEntry = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    update({ point: Number(e.currentTarget.value) }),
  );
  const previous = useStableEvent(() => go(index - 1));
  const togglePlay = useStableEvent(() =>
    update(ended || index < 0 ? { playing: true, scene: order[0] } : { playing: !view.playing }),
  );
  const next = useStableEvent(() => go(index + 1));
  const seek = useStableEvent((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.currentTarget.valueAsNumber;
    const i = Math.min(Math.floor(value / slideSeconds), order.length - 1);
    update({
      scene: order[i],
      seconds: value - i * slideSeconds,
      playing: view.playing && value < order.length * slideSeconds,
    });
  });
  const chooseChapter = useStableEvent((e: React.ChangeEvent<HTMLSelectElement>) =>
    update({ scene: e.target.value, playing: false }),
  );
  return (
    <div className="ds-pane ds-story">
      <div className="ds-stage-scroll" key={scene.id}>
        <div className="ds-poster">
          <Landscape fraction={Math.max(index, 0) / Math.max(order.length - 1, 1)} />
          <div className="ds-poster-text">
            <small>
              {scene.type === "change" ? "变更提案" : "项目故事"} <span>/</span>{" "}
              {index < 0 ? "临时选看" : `${number(index + 1)} — ${number(order.length)}`}
            </small>
            <h1>{scene.title}</h1>
          </div>
        </div>
        <div className="ds-caption">
          {entries.length > 1 && (
            <div className="ds-steps">
              {entries.map((e, i) => (
                <button
                  type="button"
                  key={`${e.day}:${e.request}`}
                  aria-pressed={i === view.point}
                  value={i}
                  onClick={selectEntry}
                >
                  {number(i + 1)} · {e.day.slice(5).replace("-", ".")}
                </button>
              ))}
            </div>
          )}
          {selected ? (
            <>
              <small>{selected.day} · 原始诉求</small>
              <h2>{selected.request}</h2>
              <p>{selected.change}</p>
            </>
          ) : (
            <>
              <h2>{scene.description || scene.title}</h2>
              {scene.points.length > 0 && <Points scene={scene} view={view} update={update} />}
            </>
          )}
        </div>
      </div>
      <div className="ds-controls">
        <div className="ds-player">
          <button
            type="button"
            aria-label="上一章"
            disabled={index <= 0}
            onClick={previous}
            data-testid="player-back"
          >
            <SkipBack />
          </button>
          <button
            type="button"
            data-testid="player-play"
            className="ds-play"
            aria-label={view.playing ? "暂停播放" : startLabel}
            onClick={togglePlay}
          >
            {view.playing ? <Pause /> : <StartIcon />}
          </button>
          <button
            type="button"
            aria-label="下一章"
            disabled={last}
            onClick={next}
            data-testid="player-step"
          >
            <SkipForward />
          </button>
          <input
            aria-label="故事进度"
            data-testid="player-seek"
            type="range"
            min={0}
            max={order.length * slideSeconds}
            step={1}
            value={index < 0 ? 0 : index * slideSeconds + view.seconds}
            onChange={seek}
          />
          <small data-testid="player-time">
            {number(index + 1)} / {number(order.length)}
          </small>
        </div>
        <div className="ds-chapters">
          <ListFilter />
          <select aria-label="选择故事章节" value={scene.id} onChange={chooseChapter}>
            {index < 0 && <option value={scene.id}>临时选看 · {scene.title}</option>}
            {order.map((id, i) => (
              <option key={id} value={id}>
                {number(i + 1)}　{titles.get(id)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Source story scene={scene} onOpen={onOpen} />
    </div>
  );
}
function statuses(task: Scene, series: View["series"]): string[] {
  if (series === "status") return [task.status];
  return task.evidence.length ? [...new Set(task.evidence.map((e) => e.data.result))] : ["none"];
}
function Chart({ app, catalog, update, onOpen }: ContentProps) {
  const { view } = app;
  const groups = useMemo(() => {
    const rows = new Map<string, Scene[]>();
    for (const task of catalog.tasks) {
      for (const key of statuses(task, view.series)) {
        const tasks = rows.get(key) ?? [];
        tasks.push(task);
        rows.set(key, tasks);
      }
    }
    return [...rows].sort((a, b) => b[1].length - a[1].length);
  }, [catalog, view.series]);
  const max = groups[0]?.[1].length ?? 1;
  function barStyle(count: number) {
    return { height: `${(count * 80) / max}%` };
  }
  const filter = groups.find(([key]) => view.group === key);
  const tasks = filter?.[1] ?? catalog.tasks;
  const selectedTask = tasks.find((s) => s.id === view.scene);
  const changeSeries = useStableEvent((e: React.ChangeEvent<HTMLSelectElement>) =>
    update({ series: e.target.value === "status" ? "status" : "evidence", group: "" }),
  );
  const showBars = useStableEvent(() => update({ chart: "bars" }));
  const showLine = useStableEvent(() => update({ chart: "line" }));
  const toggleGroup = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    update({ group: view.group === e.currentTarget.value ? "" : e.currentTarget.value }),
  );
  const clearGroup = useStableEvent(() => update({ group: "" }));
  const selectTask = useStableEvent((e: React.MouseEvent<HTMLButtonElement>) =>
    update({ scene: e.currentTarget.value }),
  );
  return (
    <div className="ds-pane ds-chart">
      <div className="ds-scope">
        <select aria-label="统计口径" value={view.series} onChange={changeSeries}>
          <option value="status">任务状态</option>
          <option value="evidence">关联证据</option>
        </select>
        <button
          type="button"
          aria-label="柱状图"
          aria-pressed={view.chart === "bars"}
          onClick={showBars}
        >
          <BarChart3 />
        </button>
        <button
          type="button"
          aria-label="折线图"
          aria-pressed={view.chart === "line"}
          onClick={showLine}
        >
          <LineChart />
        </button>
      </div>
      <div className="ds-stage-scroll">
        <h2>
          {catalog.tasks.length < catalog.totalTasks ? "已加载任务" : "项目任务"} ·{" "}
          {catalog.tasks.length} 项
        </h2>
        <p className="ds-muted">
          {view.series === "status"
            ? "点击图表，查看对应的项目任务。"
            : "同一任务可能包含不同结论的记录，记录不等于当前验收。"}
        </p>
        <div className="ds-plot" data-testid="chart-view">
          {view.chart === "line" && (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline
                points={groups
                  .map(
                    ([, rows], i) =>
                      `${((i + 0.5) * 100) / groups.length},${100 - (rows.length * 80) / max}`,
                  )
                  .join(" ")}
                stroke="currentColor"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                fill="none"
              />
            </svg>
          )}
          {groups.map(([key, rows]) => (
            <button
              type="button"
              key={key}
              aria-pressed={view.group === key}
              data-testid="chart-group"
              value={key}
              onClick={toggleGroup}
            >
              <span
                style={barStyle(rows.length)}
                className={view.chart === "line" ? "ds-line" : "ds-bar"}
              >
                <b>{rows.length}</b>
              </span>
              <small>{label(key)}</small>
            </button>
          ))}
        </div>
        <div className="ds-filter">
          <strong>
            {filter ? label(filter[0]) : "全部任务"} · {tasks.length}
          </strong>
          {filter && (
            <button type="button" onClick={clearGroup}>
              清除筛选
              <X />
            </button>
          )}
        </div>
        {tasks.map((s) => (
          <button
            type="button"
            className="ds-task"
            key={s.id}
            aria-pressed={view.scene === s.id}
            value={s.id}
            onClick={selectTask}
          >
            <small>{s.taskId}</small>
            <span>{s.title}</span>
            {view.scene === s.id ? <Check /> : <ChevronRight />}
          </button>
        ))}
      </div>
      {selectedTask && <Source scene={selectedTask} onOpen={onOpen} />}
    </div>
  );
}
export function Content(props: ContentProps) {
  const { app, catalog, update } = props;
  const scene = catalog.scenes.find((s) => s.id === app.view.scene);
  const reset = useStableEvent(() => update({ scene: catalog.first }));
  if (app.kind === "chart") return <Chart {...props} />;
  if (!scene)
    return (
      <div className="ds-empty">
        {catalog.scenes.length ? (
          <>
            原成果不再可用
            <button type="button" onClick={reset}>
              选择当前成果
            </button>
          </>
        ) : (
          "项目尚无可展示内容"
        )}
      </div>
    );
  if (app.kind === "story") return <Story {...props} scene={scene} />;
  return <Workbench {...props} scene={scene} />;
}
