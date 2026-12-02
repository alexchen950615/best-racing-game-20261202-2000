// Race state: the grid, the countdown, laps, positions, timing, particles and the
// events the renderer and the audio turn into something you can see and hear.
import { AI_DRIVERS, CARS, LAPS, PHYSICS, RACERS, TRACKS } from './config.js';
import { buildTrack, gridPose } from './track.js';
import { createCar, placeOnGrid, speedKmh, stepCar } from './car.js';
import { aiDrive, resetAiMistakes } from './ai.js';

export const PHASE_MENU = 'menu';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_RESULTS = 'results';

export const EVENT_LAP = 'lap';
export const EVENT_FINISH = 'finish';
export const EVENT_OVERTAKE = 'overtake';
export const EVENT_SCRAPE = 'scrape';
export const EVENT_BOOST = 'boost';
export const EVENT_COUNT = 'count';
export const EVENT_GO = 'go';

export function createWorld(random) {
  const state = {
    random,
    phase: PHASE_MENU,
    trackIndex: 0,
    carIndex: 0,
    track: buildTrack(TRACKS[0]),
    cars: [],
    player: null,
    time: 0,
    raceTime: 0,
    countdownT: 0,
    countShown: -1,
    leaderDistance: 0,
    particles: [],
    floats: [],
    camera: { x: 0, y: 0, zoom: 1 },
    results: null,
    bestLapEver: null,
    raceEvents: [],
    menuSelection: { track: 0, car: 0, focus: 'track' },
    message: null,
    messageT: 0,
  };
  setupGrid(state);
  return state;
}

function setupGrid(state) {
  const track = state.track;
  const carDef = CARS[state.carIndex];
  const cars = [];
  const player = createCar({
    name: 'YOU', color: carDef.color, dark: carDef.dark, shape: carDef.shape,
    isPlayer: true, topSpeed: carDef.topSpeed, accel: carDef.accel,
    grip: carDef.grip, brake: carDef.brake, steer: carDef.steer,
  });
  cars.push(player);
  for (let i = 0; i < AI_DRIVERS.length; i += 1) {
    const d = AI_DRIVERS[i];
    const base = CARS[i % CARS.length];
    const car = createCar({
      name: d.name, color: d.color, dark: d.dark, shape: d.shape,
      topSpeed: base.topSpeed, accel: base.accel, grip: base.grip,
      brake: base.brake, steer: base.steer, skill: d.skill,
    });
    resetAiMistakes(car);
    cars.push(car);
  }
  // Player starts last — fighting through the field is the fun.
  const order = [...cars.slice(1), player];
  order.forEach((car, slot) => placeOnGrid(car, gridPose(track, slot, RACERS)));
  state.cars = order;
  state.player = player;
  state.leaderDistance = 0;
  state.particles = [];
  state.floats = [];
  state.results = null;
  state.raceTime = 0;
  state.countdownT = 0;
  state.countShown = -1;
  state.raceEvents = [];
}

export function selectTrack(state, index) {
  state.trackIndex = ((index % TRACKS.length) + TRACKS.length) % TRACKS.length;
  state.track = buildTrack(TRACKS[state.trackIndex]);
  state.menuSelection.track = state.trackIndex;
  setupGrid(state);
}

export function selectCar(state, index) {
  state.carIndex = ((index % CARS.length) + CARS.length) % CARS.length;
  state.menuSelection.car = state.carIndex;
  setupGrid(state);
}

export function startRace(state) {
  setupGrid(state);
  state.phase = PHASE_COUNTDOWN;
  state.countdownT = PHYSICS.countdown;
  state.countShown = -1;
  state.raceTime = 0;
  state.message = null;
}

export function backToMenu(state) {
  state.phase = PHASE_MENU;
  setupGrid(state);
  state.camera.zoom = 1;
}

function addFloat(state, x, y, text, color) {
  state.floats.push({ x, y, text, color, life: 1.2 });
}

function addParticles(state, events) {
  for (const e of events) {
    if (e.type === 'smoke') {
      state.particles.push({ x: e.x, y: e.y, vx: (state.random.next() - 0.5) * 30, vy: (state.random.next() - 0.5) * 30, life: 0.7, max: 0.7, size: 14, color: '200,200,210', kind: 'smoke' });
    } else if (e.type === 'dust') {
      state.particles.push({ x: e.x, y: e.y, vx: (state.random.next() - 0.5) * 50, vy: (state.random.next() - 0.5) * 50, life: 0.5, max: 0.5, size: 9, color: '170,140,90', kind: 'dust' });
    } else if (e.type === 'spark') {
      for (let i = 0; i < 5; i += 1) {
        state.particles.push({ x: e.x, y: e.y, vx: (state.random.next() - 0.5) * 260, vy: (state.random.next() - 0.5) * 260, life: 0.35, max: 0.35, size: 3, color: '255,210,60', kind: 'spark' });
      }
    }
  }
}

function updatePositions(state) {
  const sorted = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    // distance is already cumulative along the track, so it orders laps correctly.
    return b.distance - a.distance;
  });
  sorted.forEach((car, i) => {
    const prev = car.position;
    car.position = i + 1;
    if (car.isPlayer && i + 1 < prev) {
      state.raceEvents.push({ type: EVENT_OVERTAKE, at: state.raceTime });
      addFloat(state, car.x, car.y - 44, `P${i + 1}!`, '#ffd32a');
    }
  });
  const leader = sorted[0];
  state.leaderDistance = leader.distance;
  // Gap to the car ahead of the player.
  const player = state.player;
  const ahead = sorted.find((c) => c.position === player.position - 1);
  if (ahead) {
    player.gapAhead = Math.max(0, ahead.distance - player.distance);
  } else {
    player.gapAhead = 0;
  }
}

function checkLaps(state, dt) {
  const track = state.track;
  for (const car of state.cars) {
    if (car.finished) continue;
    const lapLine = car.lap * track.length;
    if (car.distance >= lapLine - 30) {
      // Crossed the line: close the lap. (lap increments at once, so this fires once.)
      const lapTime = state.raceTime - car.lapStart;
      if (car.lap > 0 && lapTime > 5) {
        car.lapTimes.push(lapTime);
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        if (car.isPlayer) {
          state.raceEvents.push({ type: EVENT_LAP, lap: car.lap + 1, time: lapTime });
          addFloat(state, car.x, car.y - 44, `LAP ${car.lap + 1} · ${formatTime(lapTime)}`, '#2ed573');
          if (car.bestLap === lapTime) addFloat(state, car.x, car.y - 70, 'BEST LAP', '#ffd32a');
        }
      }
      car.lapStart = state.raceTime;
      car.lap += 1;
      if (car.lap > LAPS) {
        car.finished = true;
        car.finishTime = state.raceTime;
        if (car.isPlayer) {
          state.raceEvents.push({ type: EVENT_FINISH, time: state.raceTime });
        }
      }
    }
  }
}

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

/** Advance the world one fixed step. `drive` is the player's input for this step. */
export function stepWorld(state, drive, dt) {
  state.time += dt;
  // Particles and floats always age.
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floats) {
    f.y -= 26 * dt;
    f.life -= dt;
  }
  state.floats = state.floats.filter((f) => f.life > 0);
  if (state.messageT > 0) state.messageT -= dt;

  if (state.phase === PHASE_COUNTDOWN) {
    state.countdownT -= dt;
    // Keep the camera on the grid while the lights count down.
    state.camera.x = state.player.x;
    state.camera.y = state.player.y;
    state.camera.zoom += (0.95 - state.camera.zoom) * Math.min(1, dt * 2);
    const shown = Math.ceil(state.countdownT);
    if (shown !== state.countShown && shown > 0) {
      state.countShown = shown;
      state.raceEvents.push({ type: EVENT_COUNT, n: shown });
    }
    if (state.countdownT <= 0) {
      state.phase = PHASE_RACE;
      state.raceEvents.push({ type: EVENT_GO });
    }
    return;
  }
  if (state.phase !== PHASE_RACE) return;

  state.raceTime += dt;
  const race = { leaderDistance: state.leaderDistance, playerDistance: state.player.distance, track: state.track };
  for (const car of state.cars) {
    if (car.finished) {
      // Finished cars cruise slowly to a stop off the racing line.
      car.speed *= 1 - 0.8 * dt;
      car.x += Math.cos(car.angle) * car.speed * dt;
      car.y += Math.sin(car.angle) * car.speed * dt;
      continue;
    }
    let events;
    if (car.isPlayer) {
      events = stepCar(car, drive, state.track, dt, state.time);
      if (car.onBoost && !car.wasBoost) state.raceEvents.push({ type: EVENT_BOOST });
      car.wasBoost = car.onBoost;
    } else {
      const ai = aiDrive(car, state.track, race, dt);
      events = stepCar(car, ai, state.track, dt, state.time);
    }
    for (const e of events) {
      if (e.type === 'scrape' && car.isPlayer) state.raceEvents.push({ type: EVENT_SCRAPE });
    }
    addParticles(state, events);
  }
  checkLaps(state, dt);
  updatePositions(state);

  // Camera follows the player, zoomed out a touch on the straights.
  const p = state.player;
  const targetZoom = 0.95 - Math.min(0.16, Math.abs(p.speed) / 6000);
  state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 2);
  state.camera.x = p.x;
  state.camera.y = p.y;

  if (state.player.finished) {
    // Let the field trickle in, then show the results.
    const allDone = state.cars.every((c) => c.finished);
    const wait = state.cars.filter((c) => !c.finished).length;
    if (allDone || state.raceTime - (state.player.finishTime ?? 0) > 9) {
      finishRace(state);
    } else if (wait > 0 && state.raceTime - (state.player.finishTime ?? 0) > 4 && !state.message) {
      state.message = 'Waiting for the field to finish…';
      state.messageT = 4;
    }
  }
}

function finishRace(state) {
  const prog = (c) => c.distance;
  const sorted = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return prog(b) - prog(a);
  });
  const player = state.player;
  const best = player.bestLap;
  if (best !== null && (state.bestLapEver === null || best < state.bestLapEver)) state.bestLapEver = best;
  state.results = {
    order: sorted,
    playerPosition: player.position,
    playerTime: player.finishTime,
    playerBest: best,
    trackName: TRACKS[state.trackIndex].name,
    carName: CARS[state.carIndex].name,
  };
  state.phase = PHASE_RESULTS;
  state.raceEvents.push({ type: EVENT_FINISH, time: player.finishTime });
}

export function playerSpeedKmh(state) {
  return speedKmh(state.player);
}
