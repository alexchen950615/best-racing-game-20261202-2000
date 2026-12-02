// Everything on screen: the world through a follow camera, the HUD (position, lap,
// speed, times, minimap), the menus and the results. The interface stays off the
// road: HUD panels hug the edges and the minimap sits in a corner.
import { CARS, LAPS, PALETTE, PHYSICS, RACERS, TRACKS, VIEW } from './config.js';
import { drawCar, speedKmh } from './car.js';
import { drawTrack } from './track.js';
import { formatTime, PHASE_COUNTDOWN, PHASE_MENU, PHASE_RACE, PHASE_RESULTS } from './world.js';

export const SCREEN_MENU = 'menu';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_RESULTS = 'results';
export const SCREEN_PAUSED = 'paused';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.scale(dpr, dpr);
  let buttons = [];

  function clearButtons() {
    buttons = [];
  }
  function button(x, y, w, h, id) {
    buttons.push({ x, y, w, h, id });
  }
  function hitButton(mouse) {
    if (!mouse.clicked) return null;
    for (const b of buttons) {
      if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) return b.id;
    }
    return null;
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  function text(str, x, y, size, color, align, weight) {
    ctx.fillStyle = color || PALETTE.hud;
    ctx.font = `${weight || 700} ${size}px "Arial Black", Arial, sans-serif`;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function drawMinimap(state) {
    const track = state.track;
    const w = 218;
    const h = 132;
    const x = VIEW.width - w - 16;
    const y = 16;
    panel(x, y, w, h);
    // Fit the track bounds into the box.
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const s of track.samples) {
      if (s.x < x0) x0 = s.x;
      if (s.y < y0) y0 = s.y;
      if (s.x > x1) x1 = s.x;
      if (s.y > y1) y1 = s.y;
    }
    const scale = Math.min((w - 24) / (x1 - x0), (h - 24) / (y1 - y0));
    const ox = x + 12 + ((w - 24) - (x1 - x0) * scale) / 2 - x0 * scale;
    const oy = y + 12 + ((h - 24) - (y1 - y0) * scale) / 2 - y0 * scale;
    ctx.beginPath();
    ctx.moveTo(track.samples[0].x * scale + ox, track.samples[0].y * scale + oy);
    for (let i = 1; i < track.samples.length; i += 1) ctx.lineTo(track.samples[i].x * scale + ox, track.samples[i].y * scale + oy);
    ctx.closePath();
    ctx.strokeStyle = '#5a6270';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#e8ecf2';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of state.cars) {
      ctx.fillStyle = car.isPlayer ? '#ffd32a' : car.color;
      ctx.beginPath();
      ctx.arc(car.x * scale + ox, car.y * scale + oy, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#7a5b00';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawHud(state) {
    const p = state.player;
    // Position — big, top-left.
    panel(16, 16, 132, 92);
    text(`P${p.position}`, 30, 74, 44, p.position === 1 ? PALETTE.gold : PALETTE.hud, 'left', 900);
    text(`/ ${RACERS}`, 96, 74, 22, PALETTE.hudDim);
    text(p.position === 1 ? 'LEADER' : `GAP ${Math.round(p.gapAhead)}m`, 30, 96, 13, PALETTE.hudDim);
    // Lap — top-centre.
    panel(VIEW.width / 2 - 110, 16, 220, 64);
    text(`LAP ${Math.min(p.lap, LAPS)} / ${LAPS}`, VIEW.width / 2, 46, 26, PALETTE.hud, 'center');
    text(formatTime(state.raceTime), VIEW.width / 2, 68, 15, PALETTE.hudDim, 'center');
    // Speed — bottom-right, big.
    panel(VIEW.width - 196, VIEW.height - 104, 180, 88);
    text(String(speedKmh(p)), VIEW.width - 106, VIEW.height - 44, 46, p.onBoost ? '#00d2ff' : PALETTE.hud, 'center', 900);
    text(p.onBoost ? 'BOOST km/h' : 'km/h', VIEW.width - 106, VIEW.height - 26, 13, PALETTE.hudDim, 'center');
    // Speed bar under the number.
    const ratio = Math.abs(p.speed) / (p.topSpeed + PHYSICS.boostPad);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(VIEW.width - 180, VIEW.height - 22, 148, 6);
    ctx.fillStyle = p.onBoost ? '#00d2ff' : PALETTE.gold;
    ctx.fillRect(VIEW.width - 180, VIEW.height - 22, 148 * Math.min(1, ratio), 6);
    // Best lap + last lap — bottom-left.
    panel(16, VIEW.height - 104, 250, 88);
    text('BEST LAP', 30, VIEW.height - 74, 12, PALETTE.hudDim);
    text(formatTime(p.bestLap), 30, VIEW.height - 50, 20, PALETTE.hud);
    text('LAST LAP', 150, VIEW.height - 74, 12, PALETTE.hudDim);
    text(formatTime(p.lapTimes.length ? p.lapTimes[p.lapTimes.length - 1] : null), 150, VIEW.height - 50, 20, PALETTE.hud);
    // Positions tower — right edge, under the minimap.
    const lx = VIEW.width - 234;
    const ly = 164;
    panel(lx, ly, 218, 30 + RACERS * 26);
    text('STANDINGS', lx + 12, ly + 20, 12, PALETTE.hudDim);
    const sorted = [...state.cars].sort((a, b) => a.position - b.position);
    sorted.forEach((car, i) => {
      const y = ly + 46 + i * 26;
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(lx + 20, y - 5, 6, 0, Math.PI * 2);
      ctx.fill();
      text(`P${i + 1}`, lx + 36, y, 14, car.isPlayer ? PALETTE.gold : PALETTE.hud);
      text(car.name, lx + 76, y, 14, car.isPlayer ? PALETTE.gold : PALETTE.hud);
      if (car.isPlayer) text('YOU', lx + 206, y, 12, PALETTE.gold, 'right');
    });
    // Off-track / drift hints.
    if (p.offTrack && Math.abs(p.speed) > 60) {
      text('OFF TRACK — SLOWING', VIEW.width / 2, VIEW.height - 130, 18, '#ff6b81', 'center');
    }
    if (p.drift > 0.6) {
      text('DRIFT!', VIEW.width / 2, VIEW.height - 156, 18, '#00d2ff', 'center');
    }
    if (state.message) {
      text(state.message, VIEW.width / 2, 120, 18, PALETTE.hud, 'center');
    }
    drawMinimap(state);
  }

  function drawCountdown(state) {
    const t = state.countdownT;
    const n = Math.ceil(t);
    // Start lights: three red lamps that go out, then green GO.
    const cx = VIEW.width / 2;
    const cy = 190;
    panel(cx - 150, cy - 58, 300, 116);
    for (let i = 0; i < 3; i += 1) {
      const lit = t > 0 && n <= 3 - i;
      ctx.fillStyle = lit ? '#ff4757' : '#3a0d12';
      ctx.beginPath();
      ctx.arc(cx - 90 + i * 90, cy, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (t <= 0.25) {
      text('GO!', cx, cy + 120, 64, PALETTE.green, 'center', 900);
    } else if (n <= 3) {
      text(String(n), cx, cy + 120, 64, PALETTE.hud, 'center', 900);
    }
    text('Hold W / ↑ to launch — don\'t jump the lights', cx, cy + 158, 15, PALETTE.hudDim, 'center');
  }

  function drawMenu(state) {
    const track = TRACKS[state.trackIndex];
    const car = CARS[state.carIndex];
    // Backdrop: the selected track, slowly panned, with the grid parked on it.
    ctx.save();
    const cx = state.track.samples[0].x;
    const cy = state.track.samples[0].y;
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(0.42, 0.42);
    ctx.translate(-cx, -cy - 60);
    drawTrack(ctx, state.track, { x: cx, y: cy, w: 3200, h: 2000 });
    for (const c of state.cars) drawCar(ctx, c, state.time);
    ctx.restore();

    ctx.fillStyle = 'rgba(4, 8, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('APEX DRIFT GP', VIEW.width / 2, 96, 64, '#ffffff', 'center', 900);
    text('Six cars. Three laps. One winner.', VIEW.width / 2, 132, 18, PALETTE.hudDim, 'center');
    // Track picker.
    panel(90, 170, 500, 200);
    text('TRACK', 116, 202, 14, PALETTE.hudDim);
    text(track.name, 116, 246, 34, '#ffffff');
    text(track.tag, 116, 276, 15, PALETTE.hudDim);
    text(`Difficulty ${'★'.repeat(track.difficulty)}${'☆'.repeat(3 - track.difficulty)}`, 116, 306, 15, track.accent);
    text(`Length ${Math.round(state.track.length)}m · ${LAPS} laps`, 116, 334, 14, PALETTE.hudDim);
    drawArrowButton(520, 240, 'track-prev', '<');
    drawArrowButton(540, 240, 'track-next', '>');
    // Car picker.
    panel(690, 170, 500, 200);
    text('CAR', 716, 202, 14, PALETTE.hudDim);
    text(car.name, 716, 246, 34, car.color);
    text(car.tag, 716, 276, 15, PALETTE.hudDim);
    text(`Top ${Math.round(car.topSpeed * 0.55)} km/h · Accel ${Math.round(car.accel / 5)} · Grip ${car.grip.toFixed(1)}`, 716, 306, 15, PALETTE.hudDim);
    text(`Steering ${car.steer.toFixed(1)} · Brakes ${Math.round(car.brake / 7)}`, 716, 334, 14, PALETTE.hudDim);
    drawArrowButton(1120, 240, 'car-prev', '<');
    drawArrowButton(1140, 240, 'car-next', '>');
    // The field.
    panel(90, 390, 1100, 120);
    text('THE FIELD', 116, 420, 14, PALETTE.hudDim);
    const names = ['YOU (' + car.name + ')', ...state.cars.slice(0, 5).map((c) => c.name)];
    const colors = [car.color, ...state.cars.slice(0, 5).map((c) => c.color)];
    names.forEach((name, i) => {
      const x = 116 + i * 178;
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      ctx.arc(x + 8, 458, 7, 0, Math.PI * 2);
      ctx.fill();
      text(name, x + 24, 464, 15, i === 0 ? PALETTE.gold : PALETTE.hud);
      text(`P${i + 1} grid`, x + 24, 486, 12, PALETTE.hudDim);
    });
    // Start button.
    ctx.fillStyle = '#2ed573';
    roundRect(ctx, VIEW.width / 2 - 160, 540, 320, 64, 12);
    ctx.fill();
    text('START RACE', VIEW.width / 2, 582, 28, '#062b14', 'center', 900);
    button(VIEW.width / 2 - 160, 540, 320, 64, 'start');
    text('Arrows / WASD drive · Space drift · P pause · M mute · R restart', VIEW.width / 2, 640, 15, PALETTE.hudDim, 'center');
    text('Boost pads glow cyan · stay on the asphalt · brake early, drift the hairpins', VIEW.width / 2, 666, 14, PALETTE.hudDim, 'center');
    if (state.bestLapEver !== null) {
      text(`Your best lap ever: ${formatTime(state.bestLapEver)}`, VIEW.width / 2, 692, 14, PALETTE.gold, 'center');
    }
  }

  function drawArrowButton(x, y, id, label) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.strokeStyle = PALETTE.panelEdge;
    roundRect(ctx, x, y, 34, 44, 8);
    ctx.fill();
    ctx.stroke();
    text(label, x + 17, y + 31, 20, PALETTE.hud, 'center');
    button(x, y, 34, 44, id);
  }

  function drawResults(state) {
    const r = state.results;
    ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const won = r.playerPosition === 1;
    text(won ? 'YOU WIN!' : `P${r.playerPosition} — RACE OVER`, VIEW.width / 2, 92, 52, won ? PALETTE.gold : PALETTE.hud, 'center', 900);
    text(`${r.trackName} · ${r.carName} · ${LAPS} laps`, VIEW.width / 2, 126, 16, PALETTE.hudDim, 'center');
    // Podium table.
    panel(VIEW.width / 2 - 330, 150, 660, 330);
    text('FINAL STANDINGS', VIEW.width / 2, 182, 14, PALETTE.hudDim, 'center');
    r.order.forEach((car, i) => {
      const y = 214 + i * 40;
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(VIEW.width / 2 - 300, y - 5, 7, 0, Math.PI * 2);
      ctx.fill();
      text(`P${i + 1}`, VIEW.width / 2 - 278, y, 17, car.isPlayer ? PALETTE.gold : PALETTE.hud);
      text(car.name, VIEW.width / 2 - 220, y, 17, car.isPlayer ? PALETTE.gold : PALETTE.hud);
      text(car.finishTime ? formatTime(car.finishTime) : 'DNF', VIEW.width / 2 + 110, y, 17, PALETTE.hud);
      if (car.bestLap) text(formatTime(car.bestLap), VIEW.width / 2 + 305, y, 13, PALETTE.hudDim, 'right');
    });
    // Player stats.
    panel(VIEW.width / 2 - 330, 496, 660, 84);
    text('YOUR RACE', VIEW.width / 2 - 306, 526, 13, PALETTE.hudDim);
    text(`Time  ${formatTime(r.playerTime)}`, VIEW.width / 2 - 306, 556, 19, PALETTE.hud);
    text(`Best lap  ${formatTime(r.playerBest)}`, VIEW.width / 2 + 60, 556, 19, PALETTE.hud);
    // Buttons.
    ctx.fillStyle = '#2ed573';
    roundRect(ctx, VIEW.width / 2 - 330, 600, 320, 56, 10);
    ctx.fill();
    text('RACE AGAIN', VIEW.width / 2 - 170, 636, 22, '#062b14', 'center', 900);
    button(VIEW.width / 2 - 330, 600, 320, 56, 'again');
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRect(ctx, VIEW.width / 2 + 10, 600, 320, 56, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    text('CHANGE TRACK / CAR', VIEW.width / 2 + 170, 636, 20, PALETTE.hud, 'center', 900);
    button(VIEW.width / 2 + 10, 600, 320, 56, 'menu');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 8, 18, 0.66)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PAUSED', VIEW.width / 2, 320, 56, PALETTE.hud, 'center', 900);
    text('P / Esc resume · R restart · M mute', VIEW.width / 2, 364, 18, PALETTE.hudDim, 'center');
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const a = Math.max(0, p.life / p.max);
      ctx.fillStyle = `rgba(${p.color},${(a * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const f of state.floats) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      text(f.text, f.x, f.y, 20, f.color, 'center', 900);
      ctx.globalAlpha = 1;
    }
  }

  function drawWorld(state) {
    const cam = state.camera;
    ctx.save();
    ctx.translate(VIEW.width / 2, VIEW.height / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    drawTrack(ctx, state.track, { x: cam.x, y: cam.y, w: VIEW.width / cam.zoom, h: VIEW.height / cam.zoom });
    // Cars sorted so the player draws last (on top).
    const ordered = [...state.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of ordered) drawCar(ctx, car, state.time);
    drawParticles(state);
    ctx.restore();
  }

  return {
    /** Paint the current screen. `screen` is one of the SCREEN_* constants. */
    draw(state, screen, paused) {
      clearButtons();
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      if (screen === SCREEN_MENU) {
        drawMenu(state);
      } else if (screen === SCREEN_RESULTS) {
        drawWorld(state);
        drawResults(state);
      } else {
        drawWorld(state);
        if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
        if (screen === SCREEN_RACE) drawHud(state);
        if (paused) drawPaused();
      }
    },
    hitButton,
    get buttons() {
      return buttons;
    },
  };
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
