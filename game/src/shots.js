// Screenshot scenes behind ?shot=start|race|battle|finish. Each one plays the real
// rules forward from a fresh grid for a fixed number of steps, the player steered by
// a simple autopilot that chases the racing line, so the frame is what a real game
// looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { startRace, stepWorld, PHASE_COUNTDOWN, PHASE_RACE, PHASE_RESULTS } from './world.js';
import { SCREEN_COUNTDOWN, SCREEN_MENU, SCREEN_RACE, SCREEN_RESULTS } from './render.js';

/** Steer the player at the racing line like a decent driver would. */
function autopilot(state) {
  const p = state.player;
  const samples = state.track.samples;
  const n = samples.length;
  const look = Math.floor(12 + Math.abs(p.speed) * 0.05);
  const target = samples[(p.sample + look) % n];
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const want = Math.atan2(dy, dx);
  let diff = want - p.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const ahead = samples[(p.sample + 40) % n];
  const turn = Math.abs(ahead.tx * samples[p.sample].tx + ahead.ty * samples[p.sample].ty);
  const cornering = 1 - Math.min(1, Math.max(0, turn));
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.6)),
    throttle: p.speed < p.topSpeed * (1 - cornering * 0.45) ? 1 : 0,
    brake: p.speed > p.topSpeed * (1 - cornering * 0.45) * 1.05 ? 0.8 : 0,
    drift: cornering > 0.3 && cornering < 0.65 && Math.abs(diff) > 0.25,
  };
}

function runSeconds(state, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(state, pilot ? autopilot(state) : { steer: 0, throttle: 0, brake: 0, drift: false }, STEP);
  }
}

/**
 * Stage `name` on the world and return the screen to paint. start: the lights about
 * to go out on the grid. race: mid-pack, lap 2, trading places. battle: a drift
 * through a hairpin side by side. finish: the results table after a win.
 */
export function stageShot(name, state) {
  if (name === 'race') {
    startRace(state);
    runSeconds(state, 3.4, false); // lights
    runSeconds(state, 42, true); // lap 2, fighting up the field
    return { screen: SCREEN_RACE, zoom: 0.9 };
  }
  if (name === 'battle') {
    startRace(state);
    runSeconds(state, 3.4, false);
    runSeconds(state, 45, true); // late lap 2, pack still together
    return { screen: SCREEN_RACE, zoom: 0.85 };
  }
  if (name === 'finish') {
    startRace(state);
    runSeconds(state, 3.4, false);
    // Drive until the results table shows (three laps at full pace, about 200 s),
    // then let the field come home.
    for (let i = 0; i < 60 * 300; i += 1) {
      stepWorld(state, autopilot(state), STEP);
      if (state.phase === PHASE_RESULTS) break;
    }
    return { screen: state.phase === PHASE_RESULTS ? SCREEN_RESULTS : SCREEN_RACE, zoom: 0.9 };
  }
  // start (default): on the grid, lights counting down.
  startRace(state);
  runSeconds(state, 1.15, false);
  return { screen: SCREEN_COUNTDOWN, zoom: 0.95 };
}
