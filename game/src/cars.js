// Car physics and the AI drivers for Cinder Circuit.
// Every car is the same model: a velocity vector that chases the heading,
// so steering at speed slides the tail out (drift) instead of turning on
// rails. Off the asphalt the grip drops and the grass drags the car down.
import { nearestOnTrack, sampleAt, tangentAt, distanceOfSample } from './track.js';

export const CAR_LENGTH = 30;
export const CAR_WIDTH = 16;

const ENGINE_ACCEL = 470;
const BRAKE_ACCEL = 780;
const REVERSE_MAX = 130;
const TURN_RATE = 2.9;
const ROAD_GRIP = 9.0;
const DRIFT_GRIP = 2.1;
const GRASS_GRIP = 4.5;
const ROAD_DRAG = 0.22;
const GRASS_DRAG = 1.15;

export function makeCar(def) {
  return {
    name: def.name,
    color: def.color,
    number: def.number,
    isPlayer: !!def.isPlayer,
    skill: def.skill ?? 1,
    x: def.x,
    y: def.y,
    angle: def.angle,
    vx: 0,
    vy: 0,
    steer: 0,
    drifting: false,
    offTrack: false,
    nearest: 0,
    lap: 1,
    lapDist: 0,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    totalMs: 0,
    finished: false,
    finishMs: 0,
    checkpoints: [false, false, false],
    wobble: def.wobble ?? 0,
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

// One fixed step. `input` is { throttle 0..1, brake 0..1, steer -1..1, drift }.
// Returns nothing; the car is mutated, and race.js reads car.drifting etc.
export function stepCar(car, input, track, dt) {
  const speed = Math.hypot(car.vx, car.vy);
  const fwdX = Math.cos(car.angle);
  const fwdY = Math.sin(car.angle);
  const fwdSpeed = car.vx * fwdX + car.vy * fwdY;

  const near = nearestOnTrack(track, car.x, car.y);
  car.nearest = near.index;
  car.offTrack = near.dist > track.halfWidth + 4;

  // Steering: sharper when slow, and sharper still while drifting.
  const steerAuthority = 0.4 + 0.6 * Math.min(1, speed / 260);
  const wantDrift = input.drift && speed > 270;
  const turn = TURN_RATE * steerAuthority * (wantDrift ? 1.55 : 1);
  car.angle += input.steer * turn * dt * (fwdSpeed >= -5 ? 1 : -1);
  car.steer = input.steer;

  // Engine and brakes, along the (new) heading.
  const nFwdX = Math.cos(car.angle);
  const nFwdY = Math.sin(car.angle);
  if (input.throttle > 0) {
    const top = car.offTrack ? 235 : 520 * car.skill;
    if (fwdSpeed < top) {
      car.vx += nFwdX * ENGINE_ACCEL * input.throttle * dt;
      car.vy += nFwdY * ENGINE_ACCEL * input.throttle * dt;
    }
  }
  if (input.brake > 0) {
    if (fwdSpeed > 12) {
      car.vx -= nFwdX * BRAKE_ACCEL * input.brake * dt;
      car.vy -= nFwdY * BRAKE_ACCEL * input.brake * dt;
    } else {
      // Standing still while braking reverses, slowly.
      car.vx -= nFwdX * ENGINE_ACCEL * 0.55 * input.brake * dt;
      car.vy -= nFwdY * ENGINE_ACCEL * 0.55 * input.brake * dt;
      const rev = -(car.vx * nFwdX + car.vy * nFwdY);
      if (rev > REVERSE_MAX) {
        const excess = rev - REVERSE_MAX;
        car.vx += nFwdX * excess;
        car.vy += nFwdY * excess;
      }
    }
  }

  // Grip: the velocity vector is pulled toward the heading. Low lateral
  // grip while drifting is what lets the tail hang out.
  const latX = car.vx - (car.vx * nFwdX + car.vy * nFwdY) * nFwdX;
  const latY = car.vy - (car.vx * nFwdX + car.vy * nFwdY) * nFwdY;
  const grip = car.offTrack ? GRASS_GRIP : wantDrift ? DRIFT_GRIP : ROAD_GRIP;
  const keep = Math.exp(-grip * dt);
  car.vx = (car.vx * nFwdX + car.vy * nFwdY) * nFwdX + latX * keep;
  car.vy = (car.vx * nFwdX + car.vy * nFwdY) * nFwdY + latY * keep;

  // Drag: grass drags hard, road barely.
  const drag = Math.exp(-(car.offTrack ? GRASS_DRAG : ROAD_DRAG) * dt);
  car.vx *= drag;
  car.vy *= drag;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Keep the car inside the arena.
  car.x = Math.max(14, Math.min(1266, car.x));
  car.y = Math.max(14, Math.min(706, car.y));

  const latSpeed = Math.hypot(latX, latY);
  car.drifting = wantDrift || (latSpeed > 95 && speed > 300);
  return { speed: Math.hypot(car.vx, car.vy), drifting: car.drifting, offTrack: car.offTrack };
}

// The AI driver: aim at a point up the centreline, brake for the corners
// it can see coming. `raceTime` feeds a small deterministic wobble so the
// three AI cars do not drive like one car photocopied three times.
export function driveAi(car, track, raceTime, playerProgress) {
  const speed = Math.hypot(car.vx, car.vy);
  const lookAhead = Math.round(8 + Math.min(20, speed / 26));
  const target = sampleAt(track, car.nearest + lookAhead);
  const desired = Math.atan2(target[1] - car.y, target[0] - car.x);
  let steer = wrapAngle(desired - car.angle) * 2.4;
  steer += Math.sin(raceTime * 0.7 + car.wobble) * 0.06;
  steer = Math.max(-1, Math.min(1, steer));

  // How fast the corners ahead allow: the sharpest bend in the next stretch.
  let worst = 0;
  for (let k = 0; k < 42; k += 3) {
    const c = track.curvature[(car.nearest + k) % track.curvature.length];
    if (c > worst) worst = c;
  }
  let targetSpeed = 520 * car.skill - worst * 1650;
  targetSpeed = Math.max(165, Math.min(520 * car.skill, targetSpeed));

  // Rubber band, kept gentle: a runaway leader eases off, a straggler
  // finds a little extra, so the field stays close for a whole race.
  const progress = (car.lap - 1) * track.length + car.lapDist;
  const gap = playerProgress - progress;
  if (gap > 520) targetSpeed *= 1.02;
  else if (gap < -520) targetSpeed *= 0.97;

  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 55 ? 1 : 0;
  const drift = Math.abs(steer) > 0.85 && speed > 330 && worst > 0.09;
  return { throttle, brake, steer, drift };
}

// Progress along the race, in pixels of track travelled: lap plus distance.
export function raceProgress(car, track) {
  return (car.lap - 1) * track.length + car.lapDist;
}

export function progressAt(track, car) {
  return raceProgress(car, track);
}

export { distanceOfSample, tangentAt };
