// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: menu, countdown, race and results, plus
// a pause overlay. ?seed=N fixes the decor pattern. ?shot=start|race|battle|finish
// (with &seed=N and &track=0|1|2) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, CARS, LAPS, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  backToMenu, createWorld, selectCar, selectTrack, startRace, stepWorld,
  EVENT_BOOST, EVENT_COUNT, EVENT_FINISH, EVENT_GO, EVENT_LAP, EVENT_OVERTAKE,
  EVENT_SCRAPE, PHASE_COUNTDOWN, PHASE_MENU, PHASE_RACE, PHASE_RESULTS,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_MENU, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const trackParam = Number.parseInt(params.get('track') ?? '', 10);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
if (Number.isInteger(trackParam) && trackParam >= 0 && trackParam < TRACKS.length) {
  selectTrack(world, trackParam);
}
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

let screen = SCREEN_MENU;
let paused = false;
let last = performance.now();

function readBest() {
  try {
    const v = Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '') || 0;
    return v > 0 ? v : null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  if (value === null || value === undefined) return;
  try {
    const prev = readBest();
    if (prev === null || value < prev) window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function announce(text) {
  status.textContent = text;
}

function drainEvents() {
  for (const e of world.raceEvents) {
    if (e.type === EVENT_COUNT) audio.countTick(e.n === 1);
    else if (e.type === EVENT_GO) audio.go();
    else if (e.type === EVENT_LAP) { audio.lap(); announce(`Lap ${e.lap} of ${LAPS}, ${e.time.toFixed(1)} seconds`); }
    else if (e.type === EVENT_FINISH) { audio.finish(); announce('Race over'); }
    else if (e.type === EVENT_OVERTAKE) audio.overtake();
    else if (e.type === EVENT_SCRAPE) audio.scrape();
    else if (e.type === EVENT_BOOST) audio.boost();
  }
  world.raceEvents = [];
}

function runShot(name) {
  const scene = stageShot(name, world);
  if (scene.zoom) world.camera.zoom = scene.zoom;
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, false);
    painted += 1;
    if (painted >= 2) {
      window.__shotReady = true;
    } else {
      requestAnimationFrame(paint);
    }
  }
  requestAnimationFrame(paint);
}

function menuStep() {
  const move = input.menuMove();
  const mouse = input.mouse;
  const clicked = renderer.hitButton(mouse);
  if (move.dx !== 0 || clicked === 'track-prev' || clicked === 'track-next') {
    const dir = clicked === 'track-prev' ? -1 : clicked === 'track-next' ? 1 : move.dx;
    selectTrack(world, world.trackIndex + dir);
    audio.click();
  }
  if (move.dy !== 0 || clicked === 'car-prev' || clicked === 'car-next') {
    const dir = clicked === 'car-prev' ? -1 : clicked === 'car-next' ? 1 : move.dy;
    selectCar(world, world.carIndex + dir);
    audio.click();
  }
  if (input.action(ACTION_CONFIRM) || clicked === 'start') {
    audio.unlock();
    audio.click();
    startRace(world);
    screen = SCREEN_COUNTDOWN;
    announce('Race starting. Hold up to launch.');
  }
  if (input.keyPressed('Digit1')) selectTrack(world, 0);
  if (input.keyPressed('Digit2')) selectTrack(world, 1);
  if (input.keyPressed('Digit3')) selectTrack(world, 2);
}

function resultsStep() {
  const clicked = renderer.hitButton(input.mouse);
  if (input.action(ACTION_CONFIRM) || clicked === 'again') {
    audio.click();
    startRace(world);
    screen = SCREEN_COUNTDOWN;
  } else if (clicked === 'menu' || input.keyPressed('Escape')) {
    audio.click();
    backToMenu(world);
    screen = SCREEN_MENU;
  }
}

function raceInput() {
  // Once per frame, never per sub-step: edge-triggered keys must not re-fire.
  if (input.action(ACTION_PAUSE)) {
    paused = !paused;
    audio.click();
    if (paused) audio.engineOff();
  }
  if (paused) {
    if (input.action(ACTION_RESTART)) {
      paused = false;
      startRace(world);
      screen = SCREEN_COUNTDOWN;
    }
    return false;
  }
  if (input.action(ACTION_RESTART)) {
    startRace(world);
    screen = SCREEN_COUNTDOWN;
    return false;
  }
  return true;
}

function raceSim(dt) {
  const drive = input.drive();
  stepWorld(world, drive, dt);
  const p = world.player;
  audio.engine(Math.min(1, Math.abs(p.speed) / (p.topSpeed + 260)), p.drift > 0.5, p.offTrack);
  drainEvents();
  if (world.phase === PHASE_RESULTS) {
    screen = SCREEN_RESULTS;
    audio.engineOff();
    saveBest(world.results.playerBest);
    world.bestLapEver = readBest();
    announce(`Race over. You finished P${world.results.playerPosition}.`);
  } else if (world.phase === PHASE_COUNTDOWN) {
    screen = SCREEN_COUNTDOWN;
  } else if (world.phase === PHASE_RACE) {
    screen = SCREEN_RACE;
  }
}

function frame(now) {
  const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;
  if (input.action(ACTION_MUTE)) {
    audio.toggleMute();
  }
  if (screen === SCREEN_MENU) {
    menuStep();
    // Idle world: let the camera sit over the grid; particles still age.
    stepWorld(world, { steer: 0, throttle: 0, brake: 0, drift: false }, 0);
  } else if (screen === SCREEN_RESULTS) {
    resultsStep();
  } else {
    if (raceInput()) {
      let remaining = elapsed;
      while (remaining > 0) {
        const dt = Math.min(STEP, remaining);
        raceSim(dt);
        remaining -= dt;
        if (screen !== SCREEN_COUNTDOWN && screen !== SCREEN_RACE) break;
      }
    }
  }
  renderer.draw(world, screen, paused);
  input.endFrame();
  requestAnimationFrame(frame);
}

if (shot) {
  runShot(shot);
} else {
  world.bestLapEver = readBest();
  requestAnimationFrame(frame);
}
