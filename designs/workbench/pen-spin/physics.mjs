import { drop, observe, play, HZ, STEPS, STRIDE, classify } from "./policy.mjs";

// One engine per worker. Only the two immutable MJBs are accepted. MjData
// is reset for each experiment, including every actuator and external force.
export function simulator(mj, scene, delta, parameters) {
  if (mj.mj_versionString() !== "3.15.0") throw Error("MuJoCo 版本不一致");
  let m, d, diameter;
  const { friction, zig, programs } = parameters;
  // static and dynamic come from NumPy float32 arrays, so the difference
  // in eval.py is rounded before its product with float64 joint velocities.
  const difference = Float32Array.from(friction.static, (n, i) => n - friction.dynamic[i]);

  function free() {
    d?.delete();
    m?.delete();
    d = m = diameter = undefined;
  }

  function select(mm) {
    if (mm === diameter) return;
    free();
    const bytes = scene.slice();
    if (mm === 17.6) for (let i = 0; i < bytes.length; i++) bytes[i] ^= delta[i];
    const vfs = new mj.MjVFS();
    try {
      vfs.addBuffer("hand.mjb", bytes);
      m = mj.MjModel.from_binary_path("hand.mjb", vfs);
    } finally {
      vfs.delete();
    }
    // In MuJoCo 3.15 the opt and warning properties are borrowed references.
    // The contact snapshot and vector.get() elements are owned copies.
    const opt = m.opt;
    if (
      m.nq !== 29 ||
      m.nu !== 44 ||
      m.ngeom !== 49 ||
      opt.timestep !== 1 / HZ ||
      Math.abs(m.geom_size[144] * 2000 - mm) > 1e-5
    )
      throw Error("场景与运行参数不一致");
    d = new mj.MjData(m);
    diameter = mm;
  }

  function* run(options) {
    const { seed, mode, mm } = options;
    select(mm);
    const sample = drop(seed, zig, options);
    const loss = m.dof_frictionloss;
    loss.set(friction.static);
    mj.mj_resetData(m, d);
    const q = d.qpos,
      vel = d.qvel,
      ctrl = d.ctrl;
    q.fill(0, 0, 22);
    q.set(sample.center, 22);
    q.set(sample.rotation, 25);
    mj.mj_forward(m, d);
    const eye = observe(sample, d.xpos.subarray(3, 6), d.xmat.subarray(9, 18));
    const { phase, cycle, table } = play(eye, programs, mode);
    const body = m.geom_bodyid;
    const force = d.xfrc_applied;
    const warnings = d.warning;
    const meta = {
      ...options,
      center: sample.center,
      rotation: sample.rotation,
      initialYaw: sample.yaw,
      initialPitch: sample.pitch,
      eye,
      phase,
      cycle,
    };
    const radius = m.geom_size[144],
      half = m.geom_size[145];
    const result = {
      ...meta,
      first: null,
      firstMask: 0,
      last: null,
      lastMask: 0,
      threshold: null,
      floor: null,
      turns: 0,
      warning: 0,
      contactSteps: 0,
    };
    const frames = new Float32Array((STEPS + 1) * STRIDE);
    function advance(step) {
      const tick = (step - 1) >> 2;
      if (((step - 1) & 3) === 0) {
        const pose = table[cycle[tick % 48]];
        for (let joint = 0; joint < 22; joint++) ctrl[2 * joint] = pose[joint];
      }
      for (let joint = 0; joint < 22; joint++) {
        const s = vel[joint] / friction.speed;
        loss[joint] = friction.dynamic[joint] + difference[joint] * Math.exp(-s * s);
      }
      // Optional test impulse on the pen's centre of mass, world +Y for
      // 10 ms at t=2 s. All original presets leave the force at zero.
      if (options.push && (step === 401 || step === 403))
        force[24 * 6 + 1] = step === 401 ? options.push : 0;
      mj.mj_step(m, d);
    }
    let oldX,
      oldY,
      total = 0;
    let start = 0;
    let end = 0;
    // qpos is logged at full 200 Hz. Scoring is double precision, before
    // any downcast. The pen is a free joint and never receives a pose target.
    for (let step = 0; step <= STEPS; step++) {
      if (step) advance(step);
      const w = q[25],
        x = q[26],
        y = q[27],
        z = q[28];
      const ax = 1 - 2 * (y * y + z * z),
        ay = 2 * (x * y + w * z),
        az = 2 * (x * z - w * y);
      const bottom = q[24] - radius * Math.sqrt(Math.max(0, 1 - az * az)) - half * Math.abs(az);
      let mask = 0;
      if (result.floor == null) {
        mask = contactMask(d, body, step, result);
        if (bottom <= 0) result.floor = step;
        else if (step) {
          total += oldX * ay - oldY * ax;
          result.turns = Math.abs(total) / (2 * Math.PI);
          if (result.threshold == null && result.turns >= 10) result.threshold = step;
        }
      }
      oldX = ax;
      oldY = ay;
      const off = step * STRIDE;
      frames.set(q, off);
      frames[off + 29] = result.turns;
      frames[off + 30] = bottom;
      frames[off + 31] = mask;
      end = step;
      if (step === 96 || (step % 300 === 0 && step > 0) || step === STEPS) {
        result.warning = readWarnings(warnings);
        if (result.warning || !Number.isFinite(bottom + total + q[22] + q[23])) {
          result.warning ||= 1;
          result.turns = 0;
          break;
        }
        yield {
          start,
          end,
          meta: start === 0 ? meta : undefined,
          frames: frames.subarray(start * STRIDE, (step + 1) * STRIDE),
          floor: result.floor,
        };
        start = step + 1;
      }
    }
    result.reason = classify(result);
    result.passed = result.reason === "passed";
    result.end = end;
    return { result, frames };
  }
  return { run, free };
}

function contactMask(d, body, step, result) {
  let mask = 0;
  if (step && d.ncon) {
    const contacts = d.contact;
    for (let i = 0, n = contacts.size(); i < n; i++) {
      const c = contacts.get(i);
      const a = c.geom1,
        b = c.geom2;
      if ((a === 48 || b === 48) && a > 0 && b > 0 && c.dist <= 0)
        mask |= 1 << body[a === 48 ? b : a];
      c.delete();
    }
    contacts.delete();
  }
  if (mask) {
    if (result.first == null) {
      result.first = step;
      result.firstMask = mask;
    }
    result.last = step;
    result.lastMask = mask;
    result.contactSteps++;
  }
  return mask;
}

function readWarnings(warnings) {
  let count = 0;
  // MuJoCo accumulates warning counters until mj_resetData.
  for (let k = 0; k < warnings.size(); k++) {
    const stats = warnings.get(k);
    count += stats.number;
    stats.delete();
  }

  return count;
}
