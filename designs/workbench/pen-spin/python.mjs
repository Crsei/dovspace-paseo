import { poses } from "./policy.mjs";

// Export the decoded table, not a copy of the compressed source. The resulting
// file can be edited as numbers and passed to the author's unmodified eval.py.
export function pythonPolicy(mode, programs) {
  const values = poses(programs[Number(mode === "thick")]).map(
    (row) =>
      "    (" + row.map((angle) => String(Math.round(angle / 0.014)).padStart(4)).join(", ") + "),",
  );
  return `"""Dex5-S free spin. Pass play(eye) to the Unitree task evaluator.
Decoded from Jiayi Weng's ${mode === "thick" ? "365b-thick.py" : "365b.py"}.
https://github.com/Trinkle23897/beating-neural-nets/tree/bbf62bc062c414a93d293769867ca0a9adfae2ae/unitree
Python 3.12, numpy 2.2.6, mujoco 3.15.0. Simulation only.
"""

# Eight hand poses in actuator order. Each unit is 0.014 radians.
POSES = (
${values.join("\n")}
)
TICK_OFFSET = ${mode === "early" ? -2 : 0}  # 20 ms per tick


def play(eye):
    """Read the palm-frame measurement just once at the start of a drop."""
    heading = complex(eye[3], eye[4])
    phase = 18.299 - 139.94 * eye[2] - 15278875 * (heading ** 0.000001).imag
    cycle = []
    for tick in range(48):
        index = int(((phase + TICK_OFFSET + tick) % 48) // 6)
        cycle.append([value * 0.014 for value in POSES[index]])
    return [], cycle
`;
}
