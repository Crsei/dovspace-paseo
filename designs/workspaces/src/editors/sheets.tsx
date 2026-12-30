import { Fragment, useEffect, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { Tool, Button, notify } from "../ui";
import { useBook, type Model } from "./sheets-model";
import {
  ref,
  point,
  col,
  range,
  formatValue,
  clamp,
  seq,
  type Sheet,
  type Chart,
  type CellStyle,
} from "./sheets-engine";
import { BookHeader, Ribbon, Tabs, Formula, Sidebar, Dialogs } from "./sheets-tools";
import "./sheets.css";

interface TableProps {
  m: Model;
  sheet: Sheet;
  index: number;
}
function safeRange(source: string) {
  try {
    return range(source);
  } catch {
    return [];
  }
}
function ChartView({
  m,
  sheet,
  index,
  chart,
  number,
}: TableProps & { chart: Chart; number: number }) {
  const { width, height, kind, labels, other, title, subtitle } = chart;
  const src =
    m.canvas && kind === "row" && other
      ? (m.page.tables.find((t) => t.name === other) ?? sheet)
      : sheet;
  const read = (addr: string) => Number(m.solve(src, addr)) || 0;
  const data = safeRange(chart.range)
    .slice(0, 40)
    .map((a) => ({ v: read(a), a }));
  const names = labels
    ? safeRange(labels).map((a) => String(m.solve(src, a)))
    : data.map((d) => d.a);
  const pair = kind === "pair",
    horizontal = pair || kind === "row",
    combo = kind === "combo";
  const second = other && (pair || combo) ? safeRange(other).map(read) : [];
  const plotWidth = width - (m.canvas ? 0 : 40);
  const plotHeight = height - (m.canvas ? 24 : subtitle ? 84 : 46);
  const left = horizontal ? (m.canvas ? 116 : 98) : combo ? 32 : 55;
  const top = pair ? 28 : 12;
  const w = plotWidth - left - (combo ? 32 : 14),
    h = plotHeight - top - 26;
  const step = horizontal ? h / data.length : w / data.length;
  const high = Math.max(...data.map(({ v }) => Math.abs(v)), ...second, 1);
  let unit = 10 ** Math.floor(Math.log10(high));
  if (m.canvas) unit = 10000;
  if (m.simple && high > 600000) unit = 300000;
  const max = Math.ceil(high / unit) * unit;
  const ticks = combo ? 5 : m.simple ? 3 : 4;
  const pos = (value: number) => h + top - (value / max) * h;
  const stamp = (n: number) =>
    (m.canvas ? "$" : "") +
    (n >= 1000 ? Number((n / 1000).toFixed(1)) + (m.simple ? "k" : "K") : Number(n.toFixed(1)));
  const remove = () =>
    m.update((_, pg) => {
      pg.tables[index].charts.splice(number, 1);
    });
  const circular = kind === "pie" || kind === "doughnut";
  const line = kind === "line" || kind === "area" || kind === "scatter";
  const path = data
    .map(({ v }, i) => [left + (i + 0.5) * step, pos(Math.abs(v))].join(","))
    .join(" ");
  const sum = data.reduce((a, d) => a + Math.abs(d.v), 0) || 1;
  const radius = Math.min(plotWidth, plotHeight) * 0.29;
  function slices() {
    let offset = 0;
    return data.map(({ a, v }, i) => {
      const length = (Math.abs(v) / sum) * 100;
      const angle = offset;
      offset += length;
      const donut = kind === "doughnut";
      return (
        <circle
          key={a}
          r={donut ? radius : radius * 0.72}
          cx={plotWidth / 2}
          cy={plotHeight / 2}
          pathLength={100}
          strokeDasharray={length + " " + (100 - length)}
          strokeDashoffset={-angle}
          fill="none"
          strokeWidth={donut ? radius * 0.64 : radius * 1.45}
          stroke={"hsl(" + (i * 64 + 152) + " 56% 47%)"}
        >
          <title>{names[i] + " · " + v.toLocaleString()}</title>
        </circle>
      );
    });
  }
  function drag(e: MouseEvent) {
    if (m.canvas || e.button !== 0 || (e.target as Element).closest("button")) return;
    const el = e.currentTarget as HTMLElement;
    let l = chart.left,
      t = chart.top;
    const onMove = (ev: globalThis.MouseEvent) => {
      l = Math.max(0, chart.left + ((ev.clientX - e.clientX) * 100) / m.zoom);
      t = Math.max(0, chart.top + ((ev.clientY - e.clientY) * 100) / m.zoom);
      el.style.left = l + "px";
      el.style.top = t + "px";
    };
    function done() {
      window.removeEventListener("mousemove", onMove);
      if (l !== chart.left || t !== chart.top)
        m.update((_, pg) => {
          Object.assign(pg.tables[index].charts[number], { left: l, top: t });
        });
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", done, { once: true });
  }
  return (
    <article
      className={"sh-chart " + kind}
      style={{ width, height, left: chart.left, top: chart.top }}
      onMouseDown={drag}
    >
      <div>
        <b>{title}</b>
        {subtitle && <span>{subtitle}</span>}
        <Tool label="Remove chart" icon={X} onClick={remove} />
      </div>
      <svg
        role="img"
        aria-label={title}
        width={plotWidth}
        height={plotHeight}
        viewBox={"0 0 " + plotWidth + " " + plotHeight}
      >
        {circular ? (
          slices()
        ) : (
          <>
            {line && kind !== "scatter" && (
              <polyline
                points={
                  kind === "area"
                    ? [left + "," + (top + h), path, left + w + "," + (top + h)].join(" ")
                    : path
                }
                stroke="#217751"
                strokeWidth="2"
                fill={kind === "area" ? "#21775144" : "none"}
              />
            )}
            {pair && (
              <g>
                <rect x={width - 127} y={7} rx={2} width={8} height={8} fill="#2879dd" />
                <text x={width - 114} y={15}>
                  Budget
                </text>
                <rect x={width - 61} y={7} rx={2} width={8} height={8} fill="#18af7a" />
                <text x={width - 48} y={15}>
                  Actual
                </text>
              </g>
            )}
            {seq(ticks + 1).map((t) => {
              const n = (t * max) / ticks,
                ix = left + (t * w) / ticks,
                iy = pos(n);
              if (horizontal && !m.canvas) return null;
              return horizontal ? (
                <g key={"line-" + n}>
                  <path d={"M" + ix + " " + top + "v" + h} stroke="var(--border)" />
                  <text x={ix} y={top + h + 18} textAnchor="middle">
                    {stamp(n)}
                  </text>
                </g>
              ) : (
                <g key={"line-" + n}>
                  <path d={"M" + left + " " + iy + "h" + w} stroke="var(--border)" />
                  <text x={left - 7} y={iy + 4} textAnchor="end">
                    {stamp(n)}
                  </text>
                </g>
              );
            })}
            {data.map(({ v, a }, i) => {
              const name = names[i] ?? a,
                center = (i + 0.5) * step;
              if (horizontal) {
                const y = top + center;
                const color = m.canvas
                  ? "#2879dd"
                  : [
                      "#22734e",
                      "#80ac8c",
                      "#85bba1",
                      "#c2d9ca",
                      "#dbe7cb",
                      "#9ea77a",
                      "#d7b468",
                      "#a2c5ae",
                    ][i % 8];
                return (
                  <g key={a}>
                    <title>{name + " · " + v.toLocaleString()}</title>
                    <text x={left - 12} y={y + 3} textAnchor="end">
                      {name}
                    </text>
                    <rect
                      x={left}
                      y={y - step * (pair ? 0.44 : 0.24)}
                      width={(Math.abs(v) / max) * w}
                      height={step * (pair ? 0.38 : 0.48)}
                      rx={3}
                      fill={color}
                    />
                    {pair && (
                      <rect
                        x={left}
                        y={y + step * 0.04}
                        width={(Math.abs(second[i] ?? 0) / max) * w}
                        height={step * 0.38}
                        rx={3}
                        fill="#18af7a"
                      />
                    )}
                  </g>
                );
              }
              const x = left + center;
              const fill = combo ? "#196b24" : i === data.length - 1 ? "#217751" : "#b5cdbb";
              return (
                <g key={a}>
                  <title>{name + " · " + v.toLocaleString()}</title>
                  {line ? (
                    <circle cx={x} cy={pos(Math.abs(v))} r={4} fill="#217751" />
                  ) : (
                    <rect
                      x={x - step * 0.29}
                      y={pos(Math.abs(v))}
                      width={step * 0.58}
                      height={(Math.abs(v) * h) / max}
                      fill={fill}
                      rx={2}
                    />
                  )}
                  {!combo && (
                    <text textAnchor="middle" x={x} y={pos(Math.abs(v)) - 6}>
                      {stamp(v)}
                    </text>
                  )}
                  {(!combo || i % 2 === 0) && (
                    <text x={x} y={top + h + 18} textAnchor="middle">
                      {name}
                    </text>
                  )}
                </g>
              );
            })}
            {combo && (
              <g>
                {[-0.1, 0, 0.1, 0.2, 0.3].map((v) => (
                  <text key={v} x={left + w + 5} y={top + (h * (0.3 - v)) / 0.4 + 4}>
                    {v}
                  </text>
                ))}
                <polyline
                  points={second
                    .map((v, i) => [left + (i + 0.5) * step, top + (h * (0.3 - v)) / 0.4].join(","))
                    .join(" ")}
                  fill="none"
                  stroke="#fa7b32"
                  strokeWidth={2}
                />
                {second.map((v, i) => (
                  <circle
                    key={"margin-" + data[i]?.a}
                    cx={left + (i + 0.5) * step}
                    cy={top + (h * (0.3 - v)) / 0.4}
                    r={3}
                    fill="#fa7b32"
                    stroke="white"
                  />
                ))}
              </g>
            )}
          </>
        )}
      </svg>
    </article>
  );
}
function cssFor(style: CellStyle, numeric: boolean): CSSProperties {
  const decoration = [style.underline && "underline", style.strike && "line-through"]
    .filter(Boolean)
    .join(" ");
  const edge = (k: string) =>
    style.border === "all" || style.border?.includes(k) ? "1px solid var(--fg)" : undefined;
  return {
    textDecoration: decoration || undefined,
    fontWeight: style.bold ? 600 : undefined,
    fontFamily: style.font,
    fontSize: style.size,
    fontStyle: style.italic ? "italic" : undefined,
    color: style.color,
    backgroundColor: style.fill,
    textAlign: style.align || (numeric ? "right" : "left"),
    verticalAlign: style.vertical,
    paddingLeft: style.indent ? style.indent + 6 : undefined,
    whiteSpace: style.wrap ? "normal" : "nowrap",
    borderTop: edge("top"),
    borderBottom: edge("bottom"),
    borderLeft: edge("left"),
    borderRight: edge("right"),
  };
}
function Grid({ m, sheet, index }: TableProps) {
  const activeTable = index === m.s;
  const { left, right, top, bottom } = m.bounds;
  const { canvas, bench } = m;
  const axis = canvas ? 24 : bench ? 34 : 57;
  const width = sheet.cols.reduce((s, n) => s + n, 0) + axis;
  const headers = !sheet.hideHeaders && (!canvas || activeTable);
  const rowMatch = (r: number) =>
    sheet.cols.some((_, c) =>
      String(m.solve(sheet, ref(c, r)))
        .toLowerCase()
        .includes(m.filter.toLowerCase()),
    );
  const rows = seq(sheet.rows.length).filter((r) => !m.filter || rowMatch(r));
  function fillHandle(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    const host = event.currentTarget.closest("table")!;
    let destination: [number, number] | undefined;
    function drag(ev: globalThis.MouseEvent) {
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest("td");
      if (!over || !host.contains(over) || !over.dataset.cell) return;
      const [x, y] = point(over.dataset.cell);
      destination = Math.abs(y - bottom) >= Math.abs(x - right) ? [right, y] : [x, bottom];
      for (const cell of host.querySelectorAll("td")) {
        const [c, r] = point(cell.dataset.cell!);
        cell.classList.toggle(
          "sh-filling",
          c >= Math.min(left, destination[0]) &&
            c <= Math.max(right, destination[0]) &&
            r >= Math.min(top, destination[1]) &&
            r <= Math.max(bottom, destination[1]),
        );
      }
    }
    function drop() {
      window.removeEventListener("mousemove", drag);
      host.querySelectorAll(".sh-filling").forEach((cell) => cell.classList.remove("sh-filling"));
      if (destination) m.fillTo(...destination);
    }
    window.addEventListener("mousemove", drag);
    window.addEventListener("mouseup", drop, { once: true });
  }
  function moveTable(event: MouseEvent) {
    if (!canvas || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const table = event.currentTarget.closest(".sh-report-line") as HTMLDivElement;
    const startX = sheet.x || 0,
      startY = sheet.y || 0;
    let x = startX,
      y = startY;
    const move = (ev: globalThis.MouseEvent) => {
      x = Math.max(-24, startX + ((ev.clientX - event.clientX) * 100) / m.zoom);
      y = Math.max(-120 - index * 300, startY + ((ev.clientY - event.clientY) * 100) / m.zoom);
      table.style.translate = x + "px " + y + "px";
    };
    function drop() {
      window.removeEventListener("mousemove", move);
      if (Math.abs(x - startX) + Math.abs(y - startY) > 2) {
        m.update((_, pg) => {
          Object.assign(pg.tables[index], { x, y });
        });
        m.pickPanel("Table");
      }
    }
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", drop, { once: true });
  }
  function cellsFor(r: number) {
    const cells: ReactNode[] = [];
    for (let c = 0; c < sheet.cols.length; c++) {
      const address = ref(c, r),
        value = m.solve(sheet, address),
        style = sheet.styles[address] || {};
      const selected = activeTable && c >= left && c <= right && r >= top && r <= bottom;
      const current = activeTable && address === m.active;
      const span = sheet.merges[address] || 1;
      const fmt = cssFor(style, typeof value === "number");
      if (style.condition && typeof value === "number")
        fmt.color = value < 0 ? "#dc2626" : "#059669";
      if (bench && sheet.name === "Revenue" && r >= 4 && r <= 15 && typeof value === "number") {
        if (c === 2)
          fmt.backgroundImage =
            "linear-gradient(to right,#6ab744 " + clamp(value / 5000) + "%,transparent 0%)";
        if (c === 8 && !style.fill) {
          fmt.backgroundColor = "hsl(" + clamp(value * 490 + 10, 0, 135) + " 69% 70%)";
          fmt.color = "#151515";
        }
      }
      if (canvas && sheet.theme) {
        const header = r < (sheet.heads ?? 1),
          footer = r >= sheet.rows.length - (sheet.foot || 0);
        if (header || footer || c < (sheet.sides ?? 1)) fmt.fontWeight = 600;
        if (sheet.theme === "Band" && header) {
          fmt.backgroundColor = "#2361ca";
          fmt.color = "white";
        }
        if (sheet.theme === "Statement" && (header || footer))
          fmt.borderBottom = "2px solid var(--fg)";
        if (sheet.banded && r % 2 && !header) fmt.backgroundColor = "var(--hover)";
      }
      if (c < (sheet.freezeCols || 0) || r < (sheet.freezeRows || 0)) {
        fmt.position = "sticky";
        if (c < (sheet.freezeCols || 0))
          fmt.left = axis + sheet.cols.slice(0, c).reduce((sum, n) => sum + n, 0);
        if (r < (sheet.freezeRows || 0))
          fmt.top = (m.simple ? 34 : 22) + sheet.rows.slice(0, r).reduce((sum, n) => sum + n, 0);
        fmt.backgroundColor ||= "var(--bg)";
        fmt.zIndex = c < (sheet.freezeCols || 0) && r < (sheet.freezeRows || 0) ? 4 : 3;
      }
      const text = m.showFormula ? sheet.cells[address] : formatValue(value, style);
      const classes = [
        current ? "sh-current" : "",
        bench && sheet.name === "Revenue" && ["A1", "A2"].includes(address) ? "sh-overflow" : "",
        !canvas && activeTable && c === right && r === bottom && !m.editing ? "sh-corner" : "",
        selected ? "sh-selected" : "",
        style.comment ? "sh-comment" : "",
        String(value).startsWith("#") ? "sh-error" : "",
      ].join(" ");
      const coord = c;
      cells.push(
        <td
          key={address}
          data-cell={address}
          aria-label={address}
          aria-selected={selected}
          colSpan={span}
          className={classes}
          style={fmt}
          title={style.comment || text}
          onMouseDown={(e) => {
            if (e.button !== 0 || (m.editing === "cell" && current)) return;
            e.preventDefault();
            m.commit();
            m.dragging.current = true;
            m.choose(index, [coord, r], e.shiftKey);
          }}
          onMouseEnter={(e) => {
            if (activeTable && e.buttons === 1 && m.dragging.current) m.setEnd([coord, r]);
          }}
          onDoubleClick={() => m.begin("cell", sheet.cells[address] || "")}
          onContextMenu={(e) => {
            e.preventDefault();
            if (!selected) m.choose(index, [coord, r]);
            m.present("Cell actions");
          }}
          onTouchEnd={(e) => {
            if (!(e.target as Element).closest("input")) {
              if (current) m.begin("cell");
              else m.choose(index, [coord, r]);
            }
          }}
        >
          {!canvas && activeTable && c === right && r === bottom && !m.editing && (
            <span title="Drag to fill" onMouseDown={fillHandle} className="sh-fill-handle" />
          )}
          {current && m.editing === "cell" ? (
            <input
              autoFocus
              aria-label={"Editing " + address}
              value={m.draft}
              onChange={(e) => m.type(e.target.value)}
              onBlur={m.commit}
              onKeyDown={m.editKeys}
            />
          ) : (
            text
          )}
        </td>,
      );
      c += span - 1;
    }
    return cells;
  }
  function resize(e: MouseEvent, axisName: "cols" | "rows", position: number) {
    e.stopPropagation();
    e.preventDefault();
    const horizontal = axisName === "cols";
    const original = sheet[axisName][position];
    const owner = e.currentTarget.closest("th")!;
    const el = horizontal
      ? owner.closest("table")!.querySelectorAll("col")[position + 1]
      : owner.closest("tr")!;
    let size = original;
    function drag(ev: globalThis.MouseEvent) {
      const change = horizontal ? ev.clientX - e.clientX : ev.clientY - e.clientY;
      size = clamp(
        original + Math.round((change * 100) / m.zoom),
        horizontal ? 24 : 16,
        horizontal ? 640 : 240,
      );
      if (horizontal) el.style.width = size + "px";
      else el.style.height = size + "px";
    }
    function stop() {
      window.removeEventListener("mousemove", drag);
      if (size !== original) m.resize(axisName, position, size, index);
    }
    window.addEventListener("mousemove", drag);
    window.addEventListener("mouseup", stop, { once: true });
  }
  return (
    <div
      className={"sh-grid-wrap" + (sheet.grid ? " gridlines" : "") + (activeTable ? " active" : "")}
      style={{ width }}
    >
      <table data-table={index} role="grid" aria-label={sheet.name} style={{ width }}>
        <colgroup>
          <col style={{ width: axis }} />
          {sheet.cols.map((w, c) => (
            <col key={col(c)} style={{ width: w }} />
          ))}
        </colgroup>
        <thead className={headers ? "" : "sh-invisible"}>
          <tr>
            <th>
              <button
                type="button"
                aria-label="Select all"
                onMouseDown={moveTable}
                onClick={() => {
                  m.select([0, 0], [sheet.cols.length - 1, sheet.rows.length - 1], index);
                  m.focus();
                }}
              >
                {canvas ? "⠿" : "◢"}
              </button>
            </th>
            {sheet.cols.map((_, c) => (
              <th className={activeTable && c >= left && c <= right ? "selected" : ""} key={col(c)}>
                <button
                  type="button"
                  aria-label={"Select column " + col(c)}
                  onClick={() => {
                    m.select([c, 0], [c, sheet.rows.length - 1], index);
                    m.focus();
                  }}
                >
                  {col(c)}
                </button>
                <span onMouseDown={(e) => resize(e, "cols", c)} className="sh-col-handle" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={"row-" + String(r + 1)}
              className={m.freeze && r === 0 ? "sh-frozen" : ""}
              style={{ height: sheet.rows[r] }}
            >
              <th
                className={[
                  headers ? "" : "sh-invisible",
                  activeTable && r >= top && r <= bottom ? "selected" : "",
                ].join(" ")}
              >
                <button
                  type="button"
                  aria-label={"Select row " + (r + 1)}
                  onClick={() => {
                    m.select([0, r], [sheet.cols.length - 1, r], index);
                    m.focus();
                  }}
                >
                  {r + 1}
                </button>
                <span className="sh-row-handle" onMouseDown={(e) => resize(e, "rows", r)} />
              </th>
              {cellsFor(r)}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>No matching rows</p>}
      {canvas && activeTable && (
        <>
          <Tool
            className="sh-add-row"
            label="Add a row"
            icon={Plus}
            onClick={() => m.structure("row", 1, true)}
          />
          <Tool
            className="sh-add-col"
            label="Add a column"
            icon={Plus}
            onClick={() => m.structure("column", 1, true)}
          />
        </>
      )}
      {!canvas && !m.filter && (
        <div className="sh-floating" style={{ left: axis, top: bench ? 22 : 34 }}>
          {sheet.charts.map((chart, i) => (
            <ChartView
              key={chart.title + chart.range + chart.left + chart.top}
              m={m}
              sheet={sheet}
              index={index}
              chart={chart}
              number={i}
            />
          ))}
        </div>
      )}
    </div>
  );
}
function SheetBody({ m }: { m: Model }) {
  const { canvas, page } = m;
  const className = canvas ? "sh-canvas-page" : "sh-standard-page";
  return (
    <div
      className="sh-viewport ws-scroll"
      ref={m.gridRef}
      tabIndex={0}
      aria-label="Worksheet"
      onKeyDown={m.keys}
      onPaste={(e) => {
        if (m.editing || (e.target as HTMLElement).closest("input,textarea")) return;
        e.preventDefault();
        try {
          m.insertData(e.clipboardData.getData("text/plain"));
        } catch {
          notify("Clipboard data could not be read");
        }
      }}
    >
      <div className={className} key={page.name} style={{ zoom: m.zoom / 100 }}>
        {canvas && (
          <>
            <input
              aria-label="Report title"
              className="sh-report-title"
              key={"title-" + page.title}
              defaultValue={page.title ?? page.name}
              onBlur={(e) => {
                const title = e.target.value;
                if (title !== page.title)
                  m.update((_, pg) => {
                    pg.title = title;
                  });
              }}
            />
            <input
              aria-label="Report introduction"
              className="sh-intro"
              key={"intro-" + page.intro}
              defaultValue={page.intro}
              placeholder="Report introduction"
              onBlur={(e) => {
                const intro = e.target.value;
                if (intro !== page.intro)
                  m.update((_, pg) => {
                    pg.intro = intro;
                  });
              }}
            />
          </>
        )}
        {page.tables.map((sheet, i) => (
          <Fragment key={sheet.name}>
            <div
              className="sh-report-line"
              style={
                canvas
                  ? {
                      translate: (sheet.x || 0) + "px " + (sheet.y || 0) + "px",
                      zIndex: sheet.level ?? 1,
                    }
                  : undefined
              }
            >
              <div>
                {sheet.heading && <h3>{sheet.heading}</h3>}
                <Grid m={m} sheet={sheet} index={i} />
              </div>
              {canvas &&
                sheet.charts.map((chart, j) => (
                  <ChartView
                    key={chart.title + chart.range + chart.left}
                    m={m}
                    sheet={sheet}
                    index={i}
                    chart={chart}
                    number={j}
                  />
                ))}
            </div>
          </Fragment>
        ))}
        {canvas && page.description && (
          <textarea
            aria-label="Report notes"
            key={"description-" + page.description}
            defaultValue={page.description}
            onBlur={(e) => {
              const description = e.target.value;
              if (description !== page.description)
                m.update((_, pg) => {
                  pg.description = description;
                });
            }}
          />
        )}
      </div>
    </div>
  );
}
export default function Sheets({ slug }: { slug: string }) {
  const m = useBook(slug);
  useEffect(() => {
    const dragging = m.dragging;
    const stop = () => {
      dragging.current = false;
    };
    window.addEventListener("mouseup", stop);
    return () => window.removeEventListener("mouseup", stop);
  }, [m.dragging]);
  return (
    <div
      className={
        "sh-app ws-column " + (m.canvas ? "sh-canvas" : m.bench ? "sh-bench" : "sh-simple")
      }
    >
      <BookHeader m={m} />
      {m.canvas ? <Tabs m={m} /> : <Ribbon m={m} />}
      {m.filter && (
        <div className="ws-toolbar">
          Filtered by “{m.filter}”<Button onClick={() => m.filterBy("")}>Clear filter</Button>
        </div>
      )}
      {m.brush && (
        <div className="ws-toolbar">
          Select a cell to apply this format.
          <Button onClick={() => m.command("Format Painter")}>Cancel</Button>
        </div>
      )}
      <div className="ws-split sh-workarea">
        <div className="ws-column sh-content">
          {!m.canvas && !m.hiddenFormula && <Formula m={m} />}
          <SheetBody m={m} />
        </div>
        <Sidebar m={m} />
      </div>
      {m.canvas ? <Formula m={m} /> : <Tabs m={m} />}
      <Dialogs m={m} />
    </div>
  );
}
