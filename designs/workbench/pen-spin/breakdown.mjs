import { el } from "./dom.mjs";
import { labels } from "./policy.mjs";
import { rate } from "./records.mjs";

const metrics = {
  z: { name: "落笔高度", unit: "cm", values: [35, 45, 55, 65], get: (r) => r.center[2] * 100 },
  yaw: { name: "偏航角", unit: "°", values: [-180, -90, 0, 90, 180], get: (r) => r.initialYaw },
  pitch: { name: "俯仰角", unit: "°", values: [-10, -5, 0, 5, 10], get: (r) => r.initialPitch },
  x: {
    name: "X 偏移",
    unit: "mm",
    values: [-15, -5, 5, 15],
    get: (r) => (r.center[0] + 0.1) * 1000,
  },
  y: { name: "Y 偏移", unit: "mm", values: [-15, -5, 5, 15], get: (r) => r.center[1] * 1000 },
};
function bin(metric, r) {
  const value = metric.get(r);
  const bucket = metric.values.findIndex((limit, i) => i > 0 && value < limit);
  return (bucket < 0 ? metric.values.length - 1 : bucket) - 1;
}
export function bands(records, mode, key) {
  const metric = metrics[key];
  const groups = metric.values.slice(1).map((hi, i) => ({
    lo: metric.values[i],
    hi,
    total: 0,
    failed: 0,
    label: `${metric.values[i]} 至 ${hi} ${metric.unit}`,
  }));
  for (const item of records) {
    if (item.mode !== mode) continue;
    const group = groups[bin(metric, item)];
    group.total++;
    if (!item.passed) group.failed++;
  }
  return groups;
}

// Denominators always refer to a whole strategy, not to the subset of
// failures currently visible in the list.
export function breakdown(batch, previous) {
  const root = el("breakdown");
  const reading = el("bands");
  const dataset = el("strategy");
  const axis = el("variable");
  let selected = null;
  function setup() {
    dataset.innerHTML = batch.modes
      .map((m) => `<option value="${m}">${labels[m]}</option>`)
      .join("");
    axis.innerHTML = Object.entries(metrics)
      .map(([k, metric]) => `<option value="${k}">${metric.name}</option>`)
      .join("");
  }
  function draw() {
    const groups = bands(batch.records, dataset.value, axis.value);
    reading.innerHTML = groups
      .map((group, i) => {
        const total = group.total;
        const label = rate(group.failed, total);
        return `<button data-bin="${i}" aria-pressed="${selected === i}" ${group.failed ? "" : "disabled"}>
        <span>${group.label}</span><span class="bar"><i style="width:${total ? label : "0%"}"></i></span>
        <span>${group.failed} / ${total}</span><b>${label}</b></button>`;
      })
      .join("");
    el("clearBin").hidden = selected == null;
  }
  function choose(index) {
    selected = selected === index ? null : index;
  }
  function include(r) {
    return (
      selected == null || (r.mode === dataset.value && bin(metrics[axis.value], r) === selected)
    );
  }
  setup();
  if (previous) {
    root.open = previous.open;
    axis.value = previous.metric;
    dataset.value = previous.mode;
    selected = previous.selected;
  }
  function snapshot() {
    return { open: root.open, metric: axis.value, mode: dataset.value, selected };
  }
  return {
    axis,
    dataset,
    choose,
    include,
    draw,
    snapshot,
    clear() {
      selected = null;
    },
  };
}
