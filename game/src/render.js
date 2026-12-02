// Painting Cinder Circuit: the grass, the asphalt, the kerbs, the
// checkered start line, the skid marks, the smoke and the four cars.
// Everything is drawn on one canvas, from the race state alone.
import { VIEW_W, VIEW_H } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './cars.js';

function traceCentreline(ctx, track) {
  ctx.beginPath();
  ctx.moveTo(track.points[0][0], track.points[0][1]);
  for (let i = 1; i < track.points.length; i += 1) {
    ctx.lineTo(track.points[i][0], track.points[i][1]);
  }
  ctx.closePath();
}

function drawGrass(ctx, track) {
  ctx.fillStyle = '#4a9a52';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Mowing stripes, kept subtle so the road stays the loudest thing.
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let x = -VIEW_H; x < VIEW_W + VIEW_H; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x + 48 - VIEW_H, VIEW_H);
    ctx.lineTo(x - VIEW_H, VIEW_H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Infield: a touch darker, so the loop reads as a loop.
  ctx.save();
  traceCentreline(ctx, track);
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  ctx.fill();
  ctx.restore();
  // Trees.
  for (const t of track.trees) {
    ctx.fillStyle = '#2c6e35';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f8f46';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.2, t.y - t.r * 0.2, t.r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grandstand beside the start straight.
  ctx.fillStyle = '#8a6d4b';
  ctx.fillRect(560, 636, 220, 34);
  ctx.fillStyle = '#a8875f';
  ctx.fillRect(560, 636, 220, 10);
  ctx.fillStyle = '#f5efe0';
  for (let i = 0; i < 9; i += 1) {
    ctx.fillRect(568 + i * 24, 642, 12, 22);
  }
}

function drawTrack(ctx, track) {
  // White edge, then asphalt, then a dashed centre line.
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceCentreline(ctx, track);
  ctx.strokeStyle = '#f2f2ea';
  ctx.lineWidth = track.halfWidth * 2 + 8;
  ctx.stroke();
  traceCentreline(ctx, track);
  ctx.strokeStyle = '#3d4148';
  ctx.lineWidth = track.halfWidth * 2;
  ctx.stroke();
  traceCentreline(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.30)';
  ctx.lineWidth = 2;
  ctx.setLineDash([18, 24]);
  ctx.stroke();
  ctx.restore();

  // Kerbs on the sharp corners: red and white blocks on the outside edge.
  ctx.save();
  for (let i = 0; i < track.points.length; i += 1) {
    if (track.curvature[i] < 0.055) continue;
    const p = track.points[i];
    const q = track.points[(i + 1) % track.points.length];
    const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const nx = Math.cos(ang + Math.PI / 2);
    const ny = Math.sin(ang + Math.PI / 2);
    const side = kerbSide(track, i);
    const cx = p[0] + nx * track.halfWidth * side;
    const cy = p[1] + ny * track.halfWidth * side;
    ctx.fillStyle = Math.floor(i / 3) % 2 === 0 ? '#d23b2e' : '#f2f2ea';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillRect(-4, -5, 8, 10);
    ctx.restore();
  }
  ctx.restore();

  drawStartLine(ctx, track);
}

// Which side of the centreline the kerb sits on: the outside of the bend,
// found by comparing the turn direction over the next few samples.
function kerbSide(track, i) {
  const a = track.points[(i - 6 + track.points.length) % track.points.length];
  const b = track.points[i];
  const c = track.points[(i + 6) % track.points.length];
  const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  return cross > 0 ? 1 : -1;
}

function drawStartLine(ctx, track) {
  const p = track.points[0];
  const q = track.points[1];
  const ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const half = track.halfWidth;
  const cell = 11.5;
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(ang);
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.fillRect(-7 + r * 7, -half + c * cell, 7, cell);
    }
  }
  ctx.restore();
}

function drawSkidsAndSmoke(ctx, race) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const m of race.skidMarks) {
    ctx.strokeStyle = `rgba(20,20,20,${m.a.toFixed(3)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
  for (const s of race.smoke) {
    ctx.fillStyle = `rgba(230,230,230,${s.a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH, 5);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Nose stripe and cockpit.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(CAR_LENGTH / 2 - 9, -CAR_WIDTH / 2 + 3, 4, CAR_WIDTH - 6);
  ctx.fillStyle = '#20242c';
  ctx.beginPath();
  ctx.roundRect(-3, -6, 11, 12, 3);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, 4, CAR_WIDTH + 2);
  // Headlights.
  ctx.fillStyle = '#fff6c8';
  ctx.fillRect(CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 + 2, 2, 3);
  ctx.fillRect(CAR_LENGTH / 2 - 1, CAR_WIDTH / 2 - 5, 2, 3);
  ctx.restore();

  // Number plate above the car, and a marker over the player's car.
  ctx.save();
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.arc(car.x, car.y - 20, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(car.number), car.x, car.y - 20);
  if (car.isPlayer) {
    ctx.fillStyle = '#ffb020';
    ctx.beginPath();
    ctx.moveTo(car.x, car.y - 34);
    ctx.lineTo(car.x - 6, car.y - 42);
    ctx.lineTo(car.x + 6, car.y - 42);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawRace(ctx, race) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawGrass(ctx, race.track);
  drawTrack(ctx, race.track);
  drawSkidsAndSmoke(ctx, race);
  const order = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of order) drawCar(ctx, car);
}
