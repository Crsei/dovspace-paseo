// Scalar, non-negative 32-bit seed path of NumPy 2.2.6's SeedSequence,
// PCG64, and double precision Ziggurat normal sampler. This lets a seed
// denote the same physical drop in eval.py and an offline web worker.
function seedState(seed) {
  const mix = (a) => (a ^ (a >>> 16)) >>> 0;
  let factor = 0x43b0d7e5;
  function spread(value, multiplier) {
    value ^= factor;
    factor = Math.imul(factor, multiplier);
    return mix(Math.imul(value, factor));
  }
  const pool = [seed, 0, 0, 0].map((n) => spread(n, 0x931e8875));
  for (let src = 0; src < 4; src++) {
    for (let dest = 0; dest < 4; dest++) {
      if (src === dest) continue;
      const derived = spread(pool[src], 0x931e8875);
      pool[dest] = mix(Math.imul(pool[dest], 0xca01f9dd) - Math.imul(derived, 0x4973f715));
    }
  }
  factor = 0x8b51f9dd;
  const uint32 = (i) => BigInt(spread(pool[i % 4], 0x58f38ded));
  const uint64 = (i) => uint32(i) | (uint32(i + 1) << 32n);
  return [(uint64(0) << 64n) | uint64(2), (uint64(4) << 64n) | uint64(6)];
}

export function stream(seed, { ki, wi, fi }) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new RangeError("无效的随机种子");
  const [initial, sequence] = seedState(seed);
  const increment = sequence * 2n + 1n;
  let state = initial + increment;
  function advance() {
    state = BigInt.asUintN(128, state * 0x2360ed051fc65da44385df649fccf645n + increment);
  }
  advance();
  function next() {
    advance();
    const bits = BigInt.asUintN(64, state ^ (state >> 64n));
    const count = state >> 122n;
    return BigInt.asUintN(64, (bits >> count) | (bits << (64n - count)));
  }
  const unit = () => Number(next() >> 11n) / 9007199254740992;
  function normal() {
    for (;;) {
      const word = next();
      const bin = Number(word & 255n);
      const mantissa = Number((word >> 9n) & 0xfffffffffffffn);
      const x = (word & 256n ? -1 : 1) * mantissa * wi[bin];
      if (mantissa < ki[bin]) return x;
      if (bin === 0) {
        const r = 3.6541528853610088;
        for (;;) {
          const tail = -Math.log1p(-unit()) / r;
          if (-2 * Math.log1p(-unit()) > tail * tail) return (mantissa & 256 ? -1 : 1) * (r + tail);
        }
      }
      if ((fi[bin - 1] - fi[bin]) * unit() + fi[bin] < Math.exp(-x * x * 0.5)) return x;
    }
  }
  return { uniform: (min, max) => min + unit() * (max - min), normal };
}
