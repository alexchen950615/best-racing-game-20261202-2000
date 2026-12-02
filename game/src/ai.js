// AI drivers: follow the racing line with a look-ahead point, lift for corners, make
// small mistakes, and rubber-band so the field stays close for the whole race.
import { PHYSICS } from './config.js';
import { sampleDistance } from './track.js';

/**
 * Drive one AI car for a step. `race` carries the track, the lap count and the
 * leader's distance so the rubber band can close the field up.
 */
export function aiDrive(car, track, race, dt) {
  const samples = track.samples;
  const n = samples.length;
  const skill = car.skill;
  // Look ahead further the faster we go.
  const look = Math.floor(10 + Math.abs(car.speed) * 0.045);
  const target = samples[(car.sample + look) % n];
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const targetAngle = Math.atan2(dy, dx);
  let diff = targetAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  // Corner ahead? Measure how much the line turns in the next stretch.
  const ahead = samples[(car.sample + Math.floor(26 + Math.abs(car.speed) * 0.05)) % n];
  const turn = Math.abs(((ahead.tx * samples[car.sample].tx + ahead.ty * samples[car.sample].ty)));
  const cornering = 1 - Math.min(1, Math.max(0, turn)); // 0 on a straight, ~1 in a hairpin
  const cornerSpeed = car.topSpeed * (1 - cornering * 0.52 * (1.15 - skill * 0.3));

  // Rubber band, relative to the player: a car far ahead of the player is reined in,
  // one far behind gets faster, so the field stays close for the whole race.
  const gapToPlayer = race.playerDistance - car.distance;
  const band = Math.max(-PHYSICS.maxRubber, Math.min(PHYSICS.maxRubber, gapToPlayer * PHYSICS.rubberBand / 100));
  const targetSpeed = Math.min(car.topSpeed * (0.92 + skill * 0.08) + band, car.topSpeed + PHYSICS.maxRubber);

  // Steering error: worse drivers wobble, better ones hold the line.
  const wobble = (1 - skill) * 0.35 * Math.sin(car.wobble * 2.1 + car.sample * 0.01);
  const steer = Math.max(-1, Math.min(1, diff * 2.4 + wobble));

  let throttle = 0;
  let brake = 0;
  if (car.speed < cornerSpeed && car.speed < targetSpeed) throttle = 1;
  else if (car.speed > cornerSpeed * 1.04) brake = 0.9;
  // A rare mistake: lift off for a beat on a corner entry.
  if (car.mistakeT > 0) {
    car.mistakeT -= dt;
    throttle = 0;
  } else if (cornering > 0.55 && Math.random() < dt * 0.12 * (1 - skill)) {
    car.mistakeT = 0.5;
  }
  // Drift through fast sweepers like a show-off.
  const drift = cornering > 0.25 && cornering < 0.6 && Math.abs(steer) > 0.5 && car.speed > 300;
  return { throttle, brake, steer, drift };
}

export function resetAiMistakes(car) {
  car.mistakeT = 0;
}
