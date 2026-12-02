// Boot and game loop for Cinder Circuit. Reads ?seed=N and ?shot=, wires
// the keyboard, runs the race on a fixed 60 Hz step, paints the canvas and
// keeps the HUD in step. The debug handle window.__race is how the
// playtest drives the game without a human at the keyboard.
import { makeRace, stepRace, startRace, resetRace, stageShot, playerCar, playerPosition, formatTime, TOTAL_LAPS, STEP } from './race.js';
import { driveAi, raceProgress } from './cars.js';
import { pointAtDistance, tangentAt } from './track.js';
import { drawRace } from './render.js';
import { makeSynth } from './audio.js';

const canvas = document.getElementById('track');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shot = params.get('shot') || '';

const race = makeRace(seed);
const synth = makeSynth();

const hud = {
  lap: document.getElementById('hud-lap'),
  time: document.getElementById('hud-time'),
  best: document.getElementById('hud-best'),
  speed: document.getElementById('hud-speed'),
  pos: document.getElementById('hud-pos'),
  banner: document.getElementById('banner'),
  title: document.getElementById('title-screen'),
  finish: document.getElementById('finish-screen'),
  results: document.getElementById('results-body'),
  finishTitle: document.getElementById('finish-title'),
  hint: document.getElementById('hint'),
};

if (shot) {
  stageShot(race, shot);
  document.body.classList.add('staged');
} else {
  race.screen = 'title';
}

// A staged scene (?shot=) is a still: the race was already run forward to
// its frame before the first paint, and the loop must not advance it with
// wall-clock time, or two captures of the same seed would differ.
const frozen = !!shot;

const keys = new Set();
let paused = false;

function readInput() {
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    drift: keys.has('Space'),
  };
}

function showBanner(text, sub) {
  hud.banner.textContent = text;
  hud.banner.style.display = 'block';
  if (sub) hud.banner.dataset.sub = sub;
  else delete hud.banner.dataset.sub;
}

function hideBanner() {
  hud.banner.style.display = 'none';
}

function showFinish() {
  const player = playerCar(race);
  const pos = playerPosition(race);
  hud.finishTitle.textContent = pos === 1 ? 'YOU WIN THE RACE' : `FINISHED — ${ordinal(pos)} PLACE`;
  const rows = race.results.map((r) => {
    return `<tr class="${r.name === 'You' ? 'you' : ''}"><td>${r.pos}</td><td><span class="swatch" style="background:${r.color}"></span>${r.name} #${r.number}</td><td>${r.totalText}</td><td>${formatTime(r.bestLapMs)}</td><td>${r.gapText}</td></tr>`;
  }).join('');
  hud.results.innerHTML = rows;
  hud.finish.style.display = 'flex';
  synth.fanfare();
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function updateHud() {
  const player = playerCar(race);
  const speedKmh = Math.round(Math.hypot(player.vx, player.vy) * 0.62);
  hud.lap.textContent = race.screen === 'title' ? 'LAP –/3' : `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`;
  hud.time.textContent = formatTime(race.timeMs);
  hud.best.textContent = formatTime(player.bestLapMs);
  hud.speed.textContent = `${speedKmh}`;
  hud.pos.textContent = ordinal(playerPosition(race));
}

function syncScreens() {
  hud.title.style.display = race.screen === 'title' ? 'flex' : 'none';
  if (race.screen !== 'finished') hud.finish.style.display = 'none';
  if (race.screen === 'countdown') {
    const shown = race.countdownShown;
    showBanner(shown > 0 ? String(shown) : 'GO!');
  } else if (race.screen === 'title') {
    hideBanner();
  } else if (race.screen === 'racing') {
    hideBanner();
  }
}

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  synth.ensure();
  if (event.repeat) return;
  keys.add(event.code);
  if (event.code === 'Enter') {
    if (race.screen === 'title') startRace(race);
    else if (race.screen === 'finished') {
      resetRace(race);
      startRace(race);
    }
  }
  if (event.code === 'KeyR') {
    resetRace(race);
    if (race.screen !== 'title') startRace(race);
  }
  if (event.code === 'KeyP' && race.screen === 'racing') {
    paused = !paused;
    showBanner(paused ? 'PAUSED' : '');
    if (!paused) hideBanner();
  }
  if (event.code === 'KeyM') {
    race.muted = !race.muted;
    synth.setMuted(race.muted);
  }
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.code);
});

let last = performance.now();
let acc = 0;
let lastScreen = race.screen;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused && !frozen) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      const events = stepRace(race, readInput(), STEP);
      if (events & 1) synth.countdownBeep(race.countdownShown === 0);
      if (events & 2) synth.countdownBeep(true);
      if (events & 4) synth.lapBeep();
    }
  }
  const player = playerCar(race);
  synth.setEngine(Math.min(1, Math.hypot(player.vx, player.vy) / 520), player.drifting, race.screen === 'racing');
  drawRace(ctx, race);
  updateHud();
  if (race.screen !== lastScreen) {
    if (race.screen === 'finished') showFinish();
    syncScreens();
    lastScreen = race.screen;
  }
  if (race.screen === 'countdown') {
    const shown = race.countdownShown;
    showBanner(shown > 0 ? String(shown) : 'GO!');
  }
  requestAnimationFrame(frame);
}

syncScreens();
updateHud();
// A staged finish (?shot=finish) reaches the finished screen before the
// first frame, so no screen change ever fires showFinish: do it here.
if (race.screen === 'finished') showFinish();
requestAnimationFrame(frame);

// Debug handle for the playtest: state, screens and a fixed-step driver.
// `fresh` builds a race the page loop never touches, so the playtest can
// simulate whole races in-page without the animation frame interfering.
window.__race = {
  race,
  screen: () => race.screen,
  fresh: (s) => makeRace(s),
  autopilot: (r, car) => driveAi(car, r.track, r.timeMs / 1000, raceProgress(car, r.track)),
  // Put the player's car at `dist` pixels along the track, facing forward:
  // the playtest uses it to stage the finish-line crossing.
  teleport: (dist) => {
    const player = playerCar(race);
    const [x, y] = pointAtDistance(race.track, dist);
    const idx = Math.floor((dist / race.track.length) * race.track.points.length);
    player.x = x;
    player.y = y;
    player.angle = tangentAt(race.track, idx);
    player.vx = 0;
    player.vy = 0;
    player.nearest = idx;
    return window.__race.state();
  },
  stepRace: (r, input, steps) => {
    for (let i = 0; i < (steps || 1); i += 1) stepRace(r, input, STEP);
    return r;
  },
  state: () => {
    const player = playerCar(race);
    return {
      screen: race.screen,
      lap: player.lap,
      lapDist: Math.round(player.lapDist),
      timeMs: Math.round(race.timeMs),
      bestLapMs: player.bestLapMs,
      x: Math.round(player.x),
      y: Math.round(player.y),
      speed: Math.round(Math.hypot(player.vx, player.vy)),
      pos: playerPosition(race),
      finished: player.finished,
    };
  },
  step: (input, steps) => {
    for (let i = 0; i < (steps || 1); i += 1) stepRace(race, input, STEP);
    return window.__race.state();
  },
  start: () => startRace(race),
  cars: () => race.cars.map((c) => ({ name: c.name, lap: c.lap, lapDist: Math.round(c.lapDist), finished: c.finished })),
};
