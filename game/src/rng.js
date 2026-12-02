// Deterministic random numbers for Cinder Circuit.
// One small seeded generator (mulberry32) plus the helpers the track,
// the drivers and the staged screenshots use. Nothing in the game reads
// Math.random, so a race with ?seed=N always plays the same way.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng, lo, hi) {
  return lo + (hi - lo) * rng();
}

export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
