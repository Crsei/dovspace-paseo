// Position units are millimetres in the local coordinates of a 150 × 104 mm PCB.
// Repository labels are editorial associations, not a hardware bill of materials.
export const parts = [
  // project, label, name, project slug, caption, x, y, top, lift, exploded height, box width, length
  [
    "KiCad",
    "Power input",
    "接线端子",
    "KiCad/kicad-source-mirror",
    "Lay out the power bus",
    -57,
    -44,
    9,
    23,
    28,
    25,
    10,
  ],
  [
    "FreeCAD",
    "Cooling",
    "散热器",
    "FreeCAD/FreeCAD",
    "Model the fan shroud",
    34,
    -28,
    16,
    20,
    43,
    25,
    25,
  ],
  [
    "ODrive",
    "Motor driver",
    "电机驱动",
    "odriverobotics/ODrive",
    "Control motor torque",
    -35,
    -30,
    2,
    20,
    25,
    14,
    13,
  ],
  [
    "PlatformIO",
    "USB-C",
    "USB-C 接口",
    "platformio/platformio-core",
    "Flash a test image",
    -72,
    17,
    3.3,
    19,
    14,
    11,
    7,
  ],
  [
    "Zephyr",
    "Main controller",
    "主控制器",
    "zephyrproject-rtos/zephyr",
    "Schedule the control loop",
    -55,
    7,
    2.7,
    19,
    24,
    21,
    21,
  ],
  [
    "ESP-IDF",
    "Wi-Fi radio",
    "无线模块",
    "espressif/esp-idf",
    "Manage wireless links",
    60,
    -6,
    4,
    23,
    26,
    19,
    25,
  ],
  [
    "micro-ROS",
    "Flash memory",
    "闪存",
    "micro-ROS/micro_ros_setup",
    "Load the ROS client",
    -57,
    -17,
    2,
    25,
    26,
    12,
    8,
  ],
  [
    "ros2_control",
    "Motor ports",
    "电机接口",
    "ros-controls/ros2_control",
    "Connect joint interfaces",
    44,
    41,
    7,
    16,
    16,
    29,
    10,
  ],
  [
    "librealsense",
    "Depth camera",
    "双目深度模组",
    "realsenseai/librealsense",
    "Capture depth frames",
    -7,
    -44,
    6,
    24,
    30,
    50,
    10,
  ],
  ["OpenCV", "Camera", "相机", "opencv/opencv", "Process live images", 57, -34, 10, 19, 28, 14, 14],
  [
    "Ultralytics YOLO",
    "Vision NPU",
    "视觉加速器",
    "ultralytics/ultralytics",
    "Find objects on device",
    30,
    2.5,
    3,
    23,
    24,
    18,
    18,
  ],
  [
    "Open3D",
    "Depth sensor",
    "测距芯片",
    "isl-org/Open3D",
    "Build a point cloud",
    -18,
    26,
    2.7,
    17,
    14,
    12,
    8,
  ],
  [
    "ROS 2",
    "I/O header",
    "扩展针排",
    "ros2/ros2",
    "Transport sensor data",
    -5,
    44,
    9,
    15,
    18,
    48,
    5.5,
  ],
  [
    "Nav2",
    "GPS antenna",
    "导航天线",
    "ros-navigation/navigation2",
    "Plan a path",
    -61,
    31,
    3.9,
    17,
    16,
    15,
    15,
  ],
  [
    "MoveIt 2",
    "Servo driver",
    "舵机驱动",
    "moveit/moveit2",
    "Plan arm trajectories",
    51,
    12,
    2.4,
    23,
    25,
    14,
    8,
  ],
  [
    "PX4",
    "Motion sensor",
    "惯性单元",
    "PX4/PX4-Autopilot",
    "Estimate orientation",
    3.5,
    28,
    2.6,
    21,
    25,
    11,
    10,
  ],
  [
    "MuJoCo",
    "Memory A",
    "内存 A",
    "google-deepmind/mujoco",
    "Simulate contacts",
    -29,
    -5,
    2.5,
    22,
    27,
    10,
    20,
  ],
  [
    "Isaac Lab",
    "Memory B",
    "内存 B",
    "isaac-sim/IsaacLab",
    "Run training environments",
    -29,
    17.5,
    2.5,
    22,
    19,
    10,
    20,
  ],
  [
    "Genesis",
    "Storage",
    "固态存储",
    "Genesis-Embodied-AI/Genesis",
    "Store rollout data",
    46.5,
    26,
    5,
    19,
    17,
    39,
    13,
  ],
  [
    "LeRobot",
    "Opus 5.6 core",
    "计算核心",
    "huggingface/lerobot",
    "Train from demonstrations",
    -4,
    1,
    4.2,
    21,
    24,
    36,
    36,
  ],
].map(([repo, part, label, slug, job, x, y, z, lift, burst, w, h], i) => ({
  id: i + 1,
  stage: Math.floor(i / 4),
  repo,
  part,
  label,
  slug,
  job,
  x,
  y,
  z,
  lift,
  burst,
  w,
  h,
}));

// Per-chapter framing: wide orbit, hero component, macro orbit and callout positions.
export const stages = [
  [
    "Build",
    "装配",
    2,
    -19,
    46,
    -28,
    40,
    2.56,
    [200, 500, 323, 87],
    "route controller",
    "place 4 layers",
    "connect USB and power",
    "verify outlines",
  ],
  [
    "Boot",
    "启动",
    5,
    -16,
    47,
    19,
    42,
    3.22,
    [222, 554, 104, 446],
    "start controller",
    "launch scheduler",
    "link wireless module",
    "check motor outputs",
  ],
  [
    "See",
    "感知",
    10,
    -19,
    45,
    -28,
    36,
    2.66,
    [299, 550, 425, 160],
    "start perception",
    "open camera streams",
    "locate objects",
    "fuse depth frames",
  ],
  [
    "Move",
    "运动",
    13,
    -25,
    46,
    -33,
    29,
    2.38,
    [299, 129, 537, 421],
    "enable motion",
    "load waypoint path",
    "solve arm joints",
    "sample IMU",
  ],
  [
    "Learn",
    "学习",
    20,
    -19,
    46,
    -16,
    34,
    2.77,
    [135, 254, 544, 369],
    "fit policy",
    "roll out simulation",
    "update weights",
    "record training run",
  ],
  [
    "Full board",
    "整板",
    0,
    -24,
    34,
    -19,
    46,
    1,
    [],
    "verify system",
    "20 modules linked",
    "run assembly check",
    "queue next cycle",
  ],
].map(([name, cn, hero, yaw, tilt, az, el, zoom, labels, ...commands]) => ({
  name,
  cn,
  hero,
  yaw,
  tilt,
  az,
  el,
  zoom,
  labels,
  commands,
}));

export const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
export function ease(value, start, end) {
  const x = clamp((value - start) / (end - start));
  return x * x * (3 - 2 * x);
}
export const mix = (a, b, f) => a + (b - a) * f;
const degree = Math.PI / 180;
export const zero = () => Array.from({ length: 21 }, () => [0, 0, 0]);
export const code = (i) => ("0" + i).slice(-2);

function camera(yaw, tilt, zoom, x = 0, y = 0, z = 0, px = 336, py = 206) {
  return { yaw, tilt, zoom, x, y, z, px, py };
}
function blend(a, b, u) {
  return Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], u)]));
}

function heroView(stage, p) {
  const { hero, az, el, zoom } = stages[stage];
  const f = parts[hero - 1];
  const height = f.z + f.lift + [2, 0, 0, -3, 2][stage];
  const y = [119, 164, 134, 171, 161][stage];
  return camera(
    az + Math.sin(p * 1.32 + stage) * 2.2,
    el,
    zoom,
    f.x,
    f.y,
    height,
    [332, 300, 360, 332, 332][stage],
    y,
  );
}

// The first 16 seconds have five 3.2 s chapters. Each movement straddles a
// cut, so a chapter's opening pose also completes the previous dolly out.
export function timeline(time) {
  const t = clamp(time, 0, 20);
  const n = Math.min(5, Math.floor(t / 3.2 + 1e-7));
  const local = Math.max(0, t - n * 3.2);
  const stage = stages[n];
  const p = local;
  const finish = ease(t, 19.35, 19.92);
  const count = Math.min(20, 4 * n + Math.floor((p + 0.71) / 0.8));
  const id = n === 5 ? 0 : clamp(Math.max(n * 4 + 1, count), 1, 20);
  const motion = zero();
  let view = camera(-19, 46, 1);
  let explode = 0,
    labels = 0,
    macro = 0;
  if (n < 5) {
    const enter = ease(p, n ? -0.09 : 0.05, 0.47);
    const wide = camera(stage.yaw - 1.65 * p, stage.tilt, 1, 0, 0, 0, 337, 206 + 20 * enter);
    macro = ease(p, 1.68, 2.39);
    labels = 1 - ease(p, 1.57, 1.81);
    view = blend(wide, heroView(n, p), macro);
    if (n) {
      view = blend(heroView(n - 1, p + 3.2), view, ease(local, -0.13, 0.48));
    }
    for (const f of parts)
      if (f.stage === n) {
        motion[f.id][2] =
          ease(local, 0.08 + ((f.id - 1) % 4) * 0.065, 0.67 + ((f.id - 1) % 4) * 0.07) * f.lift;
      }
  }
  if (n > 0 && p < 0.53) {
    const separate = ease(p, 0.42, -0.17);
    for (const f of parts) if (f.stage === n - 1) motion[f.id][2] = separate * f.lift;
  }
  if (n < 5 && p > 3) {
    const next = stages[n + 1];
    const target =
      n === 4
        ? camera(-24, 34, 0.838, 0, 0, 0, 336, 266)
        : camera(next.yaw, next.tilt, 1, 0, 0, 0, 337, 207.4);
    view = blend(view, target, ease(p, 3.07, n === 4 ? 3.88 : 3.68));
    const f = ease(p, 3.62, 3.03);
    for (const item of parts) if (item.stage === n) motion[item.id][2] *= f;
  }
  if (n === 5) {
    explode = ease(p, 0.2, 1.01) * (1 - ease(p, 2.84, 3.47));
    for (const f of parts) motion[f.id][2] += f.burst * explode;
    const wide = camera(-24 + 4.3 * p, 34, 0.838, 0, 0, 0, 336, 266);
    view = blend(heroView(4, p + 3.2), wide, ease(p, -0.13, 0.68));
    view = blend(view, camera(-19, 46, 1), ease(p, 2.82, 3.98));
  }
  return {
    time: t,
    n,
    p,
    id,
    stage,
    macro,
    labels,
    view,
    motion,
    explode,
    progress: n === 5 ? p / 4 : p / 3.2,
    count: Math.round(count * (1 - finish)),
    reset: finish,
  };
}

export function project(view) {
  const angle = view.yaw * degree,
    el = view.tilt * degree;
  const c = Math.cos(angle),
    s = Math.sin(angle),
    a = Math.cos(el),
    b = Math.sin(el);
  const transform = ([x, y, z]) => {
    x -= view.x;
    y -= view.y;
    z -= view.z;
    const u = x * c - y * s,
      v = x * s + y * c;
    const depth = v * a + z * b;
    const factor = (3.005 * view.zoom) / (1 - depth / 370);
    return [view.px + u * factor, view.py + (v * b - z * a) * factor, depth, factor];
  };
  return { transform, rotation: [c, s, a, b] };
}
