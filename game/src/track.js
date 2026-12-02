// The circuit: a closed loop of control points smoothed into a sampled
// centreline, with curvature, checkpoints and the helpers the cars use to
// stay on the road. The track is one fixed shape (Cinder Circuit): a long
// bottom straight, a left hairpin, a top sweeper, a right-hand kink and a
// fast downhill run back to the start line.
import { makeRng, range } from './rng.js';

export const TRACK_HALF_WIDTH = 46;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Control points of the loop, in canvas pixels, in driving order.
const CONTROL = [
  [300, 566], [196, 540], [168, 380], [196, 216],
  [300, 138], [500, 118], [690, 150], [880, 116],
  [1052, 168], [1116, 330], [1080, 500], [920, 566],
  [700, 592], [480, 584],
];

const SAMPLES_PER_SEGMENT = 24;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const n = CONTROL.length;
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  return points;
}

function wrapIndex(track, i) {
  const n = track.points.length;
  return ((i % n) + n) % n;
}

export function buildTrack(seed) {
  const points = buildCentreline();
  const n = points.length;
  const cum = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i += 1) {
    const a = points[i - 1];
    const b = points[i % n];
    cum[i] = cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[n];

  // Curvature at each sample: the turn angle over the next few samples.
  // The AI reads it to decide how fast a corner can be taken.
  const curvature = new Array(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    const a = points[wrapIndex({ points }, i - 4)];
    const b = points[i];
    const c = points[wrapIndex({ points }, i + 4)];
    const v1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const v2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let d = v2 - v1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curvature[i] = Math.abs(d);
  }

  // Decorations: trees kept well clear of the asphalt, placed by the seed.
  const rng = makeRng(seed * 7919 + 13);
  const trees = [];
  let guard = 0;
  while (trees.length < 46 && guard < 600) {
    guard += 1;
    const x = range(rng, 30, VIEW_W - 30);
    const y = range(rng, 30, VIEW_H - 30);
    let clear = true;
    for (let i = 0; i < n; i += 8) {
      if (Math.hypot(points[i][0] - x, points[i][1] - y) < TRACK_HALF_WIDTH + 42) {
        clear = false;
        break;
      }
    }
    if (clear) trees.push({ x, y, r: range(rng, 9, 16) });
  }

  return { points, cum, length, curvature, trees, halfWidth: TRACK_HALF_WIDTH };
}

export function sampleAt(track, i) {
  return track.points[wrapIndex(track, i)];
}

export function tangentAt(track, i) {
  const a = sampleAt(track, i - 2);
  const b = sampleAt(track, i + 2);
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

export function pointAtDistance(track, d) {
  const total = track.length;
  let dist = ((d % total) + total) % total;
  let lo = 0;
  let hi = track.points.length;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] <= dist) lo = mid;
    else hi = mid;
  }
  const a = track.points[lo];
  const b = track.points[(lo + 1) % track.points.length];
  const seg = track.cum[lo + 1] - track.cum[lo] || 1;
  const t = (dist - track.cum[lo]) / seg;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export function nearestOnTrack(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.points.length; i += 1) {
    const p = track.points[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD), point: track.points[best] };
}

// How far along the track the sample sits, in pixels from the start line.
export function distanceOfSample(track, i) {
  return track.cum[wrapIndex(track, i)];
}
