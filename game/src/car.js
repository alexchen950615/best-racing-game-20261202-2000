// Car physics and drawing. One car is a point with a heading and a speed; steering,
// grip and drift are arcade-tuned, not simulated. Cars are drawn as top-down
// silhouettes — each shape reads differently at a glance.
import { PHYSICS } from './config.js';
import { boostPadAt, lateralOffset, nearestSample, sampleDistance } from './track.js';

export const CAR_HALF_LENGTH = 21;
export const CAR_HALF_WIDTH = 11;

export function createCar(opts) {
  return {
    name: opts.name,
    color: opts.color,
    dark: opts.dark,
    shape: opts.shape,
    isPlayer: !!opts.isPlayer,
    topSpeed: opts.topSpeed,
    accel: opts.accel,
    grip: opts.grip,
    brake: opts.brake,
    steer: opts.steer,
    skill: opts.skill ?? 1,
    x: 0, y: 0, angle: 0,
    speed: 0,
    drift: 0, // 0..1, how sideways the car is travelling
    offTrack: false,
    onBoost: false,
    scraping: false,
    smoke: 0,
    sample: 0,
    distance: 0, // total distance travelled along the track
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    position: 1,
    gapAhead: 0,
    wobble: 0,
  };
}

export function placeOnGrid(car, pose) {
  car.x = pose.x;
  car.y = pose.y;
  car.angle = pose.angle;
  car.speed = 0;
  car.sample = pose.sample;
  car.distance = sampleDistanceFromPose(pose);
  car.lap = 1;
  car.lapStart = 0;
  car.lapTimes = [];
  car.bestLap = null;
  car.finished = false;
  car.finishTime = null;
}

function sampleDistanceFromPose(pose) {
  // Grid slots sit just behind the line: their distance is just under a full lap,
  // so crossing the line the first time starts lap 1 instead of finishing it.
  return -60;
}

/**
 * Advance one car a fixed step. `drive` is { throttle 0..1, brake 0..1, steer -1..1,
 * drift bool }. Returns events the world turns into sound and particles.
 */
export function stepCar(car, drive, track, dt, time) {
  const events = [];
  const grip = car.grip * (drive.drift && car.speed > 140 ? PHYSICS.driftGrip : 1);
  const maxSpeed = car.topSpeed * (car.onBoost ? 1 : 1) + (car.onBoost ? PHYSICS.boostPad : 0);

  // Steering: sharper at low speed, and it needs speed to turn at all.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 220);
  const steerRate = car.steer * speedFactor * (car.speed < 0 ? -1 : 1);
  car.angle += drive.steer * steerRate * dt * (drive.drift ? 1.55 : 1);

  // Longitudinal: throttle, brake, reverse, drag.
  if (drive.throttle > 0) car.speed += car.accel * drive.throttle * dt;
  if (drive.brake > 0) {
    if (car.speed > 20) car.speed -= car.brake * drive.brake * dt;
    else car.speed -= car.accel * 0.55 * drive.brake * dt; // reverse
  }
  car.speed -= car.speed * 0.22 * dt; // rolling drag
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - 900 * dt);
  if (car.speed < -140) car.speed = -140;

  // Drift: the car's heading and its velocity split apart.
  const targetDrift = drive.drift && Math.abs(car.speed) > 160 && Math.abs(drive.steer) > 0.3 ? 1 : 0;
  car.drift += (targetDrift - car.drift) * Math.min(1, dt * 6);
  if (car.drift > 0.5 && Math.abs(car.speed) > 160) {
    car.speed *= 1 + (PHYSICS.driftBoost - 1) * dt * 0.6;
    car.smoke = 1;
    if (Math.random() < 0.35) events.push({ type: 'smoke', x: car.x, y: car.y });
  }

  const vx = Math.cos(car.angle) * car.speed;
  const vy = Math.sin(car.angle) * car.speed;
  // Lateral slide while drifting: velocity lags behind the heading.
  const slide = car.drift * 0.55;
  const mx = vx * (1 - slide) + -Math.sin(car.angle) * car.speed * slide * Math.sign(drive.steer || 1) * 0.4;
  const my = vy * (1 - slide) + Math.cos(car.angle) * car.speed * slide * Math.sign(drive.steer || 1) * 0.4;
  car.x += mx * dt;
  car.y += my * dt;

  // Where on the track are we?
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const lat = lateralOffset(track, car.sample, car.x, car.y);
  const halfRoad = track.width / 2 - 6;
  car.offTrack = Math.abs(lat) > halfRoad;
  if (car.offTrack) {
    car.speed *= 1 - PHYSICS.offTrackDrag * dt;
    if (Math.abs(car.speed) > 120 && Math.random() < 0.3) events.push({ type: 'dust', x: car.x, y: car.y });
  }
  // Wall: push back inside and scrape speed off, with sparks.
  if (Math.abs(lat) > halfRoad + CAR_HALF_WIDTH) {
    const s = track.samples[car.sample];
    const push = Math.abs(lat) - (halfRoad + CAR_HALF_WIDTH) + 2;
    const dir = lat > 0 ? -1 : 1;
    car.x += -s.ty * dir * push;
    car.y += s.tx * dir * push;
    if (Math.abs(car.speed) > 90) {
      car.speed *= PHYSICS.wallBounce;
      car.scraping = true;
      events.push({ type: 'spark', x: car.x, y: car.y });
      events.push({ type: 'scrape' });
    } else {
      car.scraping = false;
    }
  } else {
    car.scraping = false;
  }

  // Progress along the track, from the sample's cumulative distance.
  const s = track.samples[car.sample];
  const raw = s.dist;
  let delta = raw - ((car.distance % track.length) + track.length) % track.length;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  if (Math.abs(delta) < 400) car.distance += delta;

  car.onBoost = !!boostPadAt(track, car.distance);
  if (car.onBoost) car.speed = Math.min(car.speed + 320 * dt, car.topSpeed + PHYSICS.boostPad);
  car.smoke = Math.max(0, car.smoke - dt * 3);
  car.wobble = time;
  return events;
}

/** Speed in km/h for the HUD (world units/s * 0.55, tuned to feel right). */
export function speedKmh(car) {
  return Math.max(0, Math.round(Math.abs(car.speed) * 0.55));
}

/** Draw one car as a top-down silhouette with a number plate and a direction nose. */
export function drawCar(ctx, car, time) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body by shape.
  ctx.fillStyle = car.dark;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  if (car.shape === 'f1') {
    // Long nose, wide rear wing.
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(12, -6);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-20, -13);
    ctx.lineTo(-24, -8);
    ctx.lineTo(-24, 8);
    ctx.lineTo(-20, 13);
    ctx.lineTo(-8, 9);
    ctx.lineTo(12, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = car.color;
    ctx.fillRect(-26, -14, 5, 28); // rear wing
    ctx.fillRect(-2, -8, 14, 16); // cockpit surround
  } else if (car.shape === 'rally') {
    // Boxy hatchback with a roof rack line.
    roundRect(ctx, -22, -11, 44, 22, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = car.color;
    roundRect(ctx, -8, -9, 18, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#101418';
    ctx.fillRect(-4, -7, 10, 14);
  } else {
    // GT coupe: long bonnet, tapered tail.
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(14, -8);
    ctx.lineTo(-6, -10);
    ctx.lineTo(-20, -8);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-20, 8);
    ctx.lineTo(-6, 10);
    ctx.lineTo(14, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(10, -7);
    ctx.lineTo(-4, -8);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-4, 8);
    ctx.lineTo(10, 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#101418';
    ctx.fillRect(0, -6, 8, 12);
  }
  // Windshield + headlights.
  ctx.fillStyle = 'rgba(180,220,255,0.85)';
  ctx.fillRect(12, -6, 4, 12);
  ctx.fillStyle = '#fff8c0';
  ctx.beginPath();
  ctx.arc(23, -6, 2.2, 0, Math.PI * 2);
  ctx.arc(23, 6, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Player marker: a gold chevron above the car.
  if (car.isPlayer) {
    ctx.rotate(-car.angle);
    const bob = Math.sin(time * 5) * 2;
    ctx.fillStyle = '#ffd32a';
    ctx.strokeStyle = '#7a5b00';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -30 + bob);
    ctx.lineTo(-7, -40 + bob);
    ctx.lineTo(7, -40 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
