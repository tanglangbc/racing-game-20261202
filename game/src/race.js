// The race itself: screens, countdown, laps, timing, positions and the
// staged scenes the screenshots are taken from. Three laps, four cars,
// the player against three AI drivers on Cinder Circuit.
import { buildTrack, distanceOfSample, tangentAt } from './track.js';
import { makeCar, stepCar, driveAi, raceProgress } from './cars.js';
import { makeRng, range } from './rng.js';

export const TOTAL_LAPS = 3;
export const STEP = 1 / 60;

const DRIVERS = [
  { name: 'You', color: '#ffb020', number: 7, isPlayer: true, skill: 1.0, wobble: 0 },
  { name: 'Iris', color: '#2ec4b6', number: 12, isPlayer: false, skill: 0.95, wobble: 1.7 },
  { name: 'Rook', color: '#e4577a', number: 23, isPlayer: false, skill: 0.93, wobble: 3.9 },
  { name: 'Pip', color: '#5b8def', number: 41, isPlayer: false, skill: 0.91, wobble: 5.4 },
];

function gridSlot(track, slot) {
  // Grid slots sit on the bottom straight, just behind the start line,
  // two abreast, facing along the track. Slot 0 (the player) takes the
  // inside line into the first hairpin, as pole position should.
  const back = 26 + Math.floor(slot / 2) * 46;
  const side = slot % 2 === 0 ? 22 : -22;
  const d = track.length - back;
  const idx = Math.floor((d / track.length) * track.points.length);
  const angle = tangentAt(track, idx);
  const px = Math.cos(angle + Math.PI / 2) * side;
  const py = Math.sin(angle + Math.PI / 2) * side;
  const [x, y] = [track.points[idx][0] + px, track.points[idx][1] + py];
  return { x, y, angle };
}

export function makeRace(seed) {
  const track = buildTrack(seed);
  const race = {
    seed,
    track,
    screen: 'title',
    cars: [],
    timeMs: 0,
    countdownMs: 0,
    countdownShown: 3,
    skidMarks: [],
    smoke: [],
    results: null,
    muted: false,
    events: 0,
  };
  DRIVERS.forEach((def, i) => {
    const slot = gridSlot(track, i);
    const car = makeCar({ ...def, x: slot.x, y: slot.y, angle: slot.angle });
    car.nearest = Math.floor(((track.length - (26 + Math.floor(i / 2) * 46)) / track.length) * track.points.length);
    race.cars.push(car);
  });
  // The seed nudges each AI driver's wobble phase, so two seeds race
  // differently even though the track and the cars are the same.
  const rng = makeRng(seed * 31 + 7);
  for (const car of race.cars) {
    if (!car.isPlayer) car.wobble += range(rng, -1.2, 1.2);
  }
  return race;
}

export function playerCar(race) {
  return race.cars[0];
}

// Laps: a car must pass the quarter, half and three-quarter marks in order,
// then cross the start line, for the lap to count. Distance is measured by
// the nearest centreline sample, with per-step jumps clamped so cutting
// across the infield cannot teleport a car forward.
function stepLap(car, track, dt, race) {
  // lapDist is advanced in stepRace from the sample movement; here we only
  // check the quarter marks and the line.
  const frac = car.lapDist / track.length;
  if (!car.checkpoints[0] && frac > 0.25) car.checkpoints[0] = true;
  if (!car.checkpoints[1] && frac > 0.5) car.checkpoints[1] = true;
  if (!car.checkpoints[2] && frac > 0.75) car.checkpoints[2] = true;
  if (car.lapDist >= track.length) {
    if (car.checkpoints[0] && car.checkpoints[1] && car.checkpoints[2]) {
      const lapMs = race.timeMs - car.lapStart;
      car.lastLapMs = lapMs;
      if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      car.lap += 1;
      car.lapStart = race.timeMs;
      car.lapDist -= track.length;
      car.checkpoints = [false, false, false];
      if (car.lap > TOTAL_LAPS && !car.finished) {
        car.finished = true;
        car.finishMs = race.timeMs;
      }
      return true;
    }
    car.lapDist = track.length - 1;
  }
  return false;
}

function advanceLapDistance(car, track, prevIndex, dt) {
  const n = track.points.length;
  let delta = car.nearest - prevIndex;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  // A car cannot gain more than ~14 samples in one step at top speed.
  if (delta > 14) delta = 14;
  if (delta < -14) delta = -14;
  const stepLen = track.length / n;
  car.lapDist += delta * stepLen;
  if (car.lapDist < 0) car.lapDist = 0;
}

function collideCars(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 30;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const av = a.vx * nx + a.vy * ny;
        const bv = b.vx * nx + b.vy * ny;
        const swap = (av + bv) / 2;
        a.vx += (swap - av) * nx * 0.6;
        a.vy += (swap - av) * ny * 0.6;
        b.vx += (swap - bv) * nx * 0.6;
        b.vy += (swap - bv) * ny * 0.6;
      }
    }
  }
}

function leaveSkids(race, car, dt) {
  if (!car.drifting) return;
  const bx = car.x - Math.cos(car.angle) * 12;
  const by = car.y - Math.sin(car.angle) * 12;
  const px = Math.cos(car.angle + Math.PI / 2);
  const py = Math.sin(car.angle + Math.PI / 2);
  race.skidMarks.push({
    x1: bx + px * 6, y1: by + py * 6,
    x2: bx + px * 6 - car.vx * dt, y2: by + py * 6 - car.vy * dt,
    a: 0.5,
  });
  race.skidMarks.push({
    x1: bx - px * 6, y1: by - py * 6,
    x2: bx - px * 6 - car.vx * dt, y2: by - py * 6 - car.vy * dt,
    a: 0.5,
  });
  if (race.skidMarks.length > 500) race.skidMarks.splice(0, race.skidMarks.length - 500);
  race.smoke.push({ x: bx, y: by, r: 5, a: 0.35, life: 0.7 });
  if (race.smoke.length > 120) race.smoke.shift();
}

function fadeMarks(race, dt) {
  for (const m of race.skidMarks) m.a -= dt * 0.045;
  race.skidMarks = race.skidMarks.filter((m) => m.a > 0.03);
  for (const s of race.smoke) {
    s.life -= dt;
    s.r += dt * 26;
    s.a = Math.max(0, s.life / 0.7) * 0.3;
  }
  race.smoke = race.smoke.filter((s) => s.life > 0);
}

// One fixed step of the race. `input` is the player's { throttle, brake,
// steer, drift }; the AI cars drive themselves. Returns an event bitmask:
// 1 = countdown tick, 2 = go, 4 = lap completed, 8 = player finished.
export function stepRace(race, input, dt) {
  let events = 0;
  if (race.screen === 'countdown') {
    race.countdownMs -= dt * 1000;
    const shown = Math.ceil(race.countdownMs / 800);
    if (shown !== race.countdownShown && shown >= 0) {
      race.countdownShown = shown;
      events |= 1;
    }
    if (race.countdownMs <= 0) {
      race.screen = 'racing';
      events |= 2;
    }
    return events;
  }
  if (race.screen !== 'racing') return events;

  race.timeMs += dt * 1000;
  const player = playerCar(race);
  const playerProgress = raceProgress(player, race.track);

  for (const car of race.cars) {
    const prevIndex = car.nearest;
    const drive = car.isPlayer ? input : driveAi(car, race.track, race.timeMs / 1000, playerProgress);
    stepCar(car, drive, race.track, dt);
    advanceLapDistance(car, race.track, prevIndex, dt);
    leaveSkids(race, car, dt);
    if (stepLap(car, race.track, dt, race)) {
      events |= 4;
      if (car.isPlayer && car.finished) events |= 8;
    }
  }
  collideCars(race.cars);
  fadeMarks(race, dt);

  if (player.finished && race.screen === 'racing') {
    race.screen = 'finished';
    race.results = buildResults(race);
  }
  return events;
}

export function positions(race) {
  const order = [...race.cars].sort((a, b) => {
    const pa = raceProgress(a, race.track);
    const pb = raceProgress(b, race.track);
    if (a.finished && b.finished) return a.finishMs - b.finishMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return pb - pa;
  });
  return order;
}

export function playerPosition(race) {
  return positions(race).indexOf(playerCar(race)) + 1;
}

function buildResults(race) {
  const order = positions(race);
  const leader = order[0];
  const leaderMs = leader.finished ? leader.finishMs : race.timeMs;
  return order.map((car, i) => {
    const lapsDone = car.finished ? TOTAL_LAPS : car.lap - 1;
    const lapsBehind = TOTAL_LAPS - lapsDone;
    const gapMs = (car.finished ? car.finishMs : race.timeMs) - leaderMs;
    return {
      pos: i + 1,
      name: car.name,
      color: car.color,
      number: car.number,
      totalMs: car.finished ? car.finishMs : race.timeMs,
      totalText: car.finished ? formatTime(car.finishMs) : `LAP ${car.lap}/${TOTAL_LAPS}`,
      bestLapMs: car.bestLapMs,
      finished: car.finished,
      gapMs,
      gapText: i === 0 ? '—' : car.finished ? `+${(gapMs / 1000).toFixed(3)}` : `+${lapsBehind} LAP${lapsBehind > 1 ? 'S' : ''}`,
    };
  });
}

export function startRace(race) {
  if (race.screen !== 'title') return;
  race.screen = 'countdown';
  race.countdownMs = 2400;
  race.countdownShown = 3;
}

export function resetRace(race) {
  const fresh = makeRace(race.seed);
  fresh.muted = race.muted;
  Object.keys(fresh).forEach((k) => {
    race[k] = fresh[k];
  });
}

export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const mm = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(mm).padStart(3, '0')}`;
}

// --- Staged scenes for the screenshots. Each one runs the race forward
// with a deterministic autopilot, in fixed steps, before the first frame,
// so the shot is the same on every capture for the same seed. ---
function simulate(race, steps, drivePlayer) {
  for (let i = 0; i < steps; i += 1) {
    const player = playerCar(race);
    const input = drivePlayer
      ? driveAi(player, race.track, race.timeMs / 1000, raceProgress(player, race.track))
      : { throttle: 0, brake: 0, steer: 0, drift: false };
    stepRace(race, input, STEP);
    if (race.screen === 'finished') break;
  }
}

export function stageShot(race, shot) {
  if (shot === 'start') {
    race.screen = 'title';
    return;
  }
  if (shot === 'race') {
    race.screen = 'racing';
    race.timeMs = 0;
    for (const car of race.cars) {
      car.lapStart = 0;
      car.lapDist = 0;
      car.lap = 1;
    }
    // Drive until the player is well into lap 2, cars spread around the lap.
    let guard = 0;
    while (guard < 60 * 75) {
      guard += 1;
      simulate(race, 1, true);
      const player = playerCar(race);
      if (player.lap === 2 && player.lapDist > race.track.length * 0.35) break;
    }
    return;
  }
  if (shot === 'finish') {
    race.screen = 'racing';
    race.timeMs = 0;
    for (const car of race.cars) {
      car.lapStart = 0;
      car.lapDist = 0;
      car.lap = 1;
    }
    let guard = 0;
    while (guard < 60 * 240) {
      guard += 1;
      simulate(race, 1, true);
      if (race.screen === 'finished') break;
    }
    if (race.screen !== 'finished') {
      // Autopilot too slow to finish in the guard: settle for lap 3.
      const player = playerCar(race);
      player.lap = 3;
    }
    return;
  }
  race.screen = 'title';
}

export { distanceOfSample };
