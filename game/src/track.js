// Track geometry: a closed Catmull-Rom loop sampled into dense points, each with a
// tangent and a cumulative distance, so cars can ask "where am I on the track" and
// "how far along am I" cheaply. Boost pads sit at fixed distances along the loop.
import { PHYSICS } from './config.js';

const SAMPLE_STEP = 8; // world units between samples
// World scale: the control points are authored small and blown up so a lap takes
// ~20 s at full pace instead of ~9 s — a race should last about a minute.
const WORLD_SCALE = 1.8;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points.map(([x, y]) => [x * WORLD_SCALE, y * WORLD_SCALE]);
  const n = pts.length;
  const samples = [];
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / steps);
      const prev = samples[samples.length - 1];
      if (prev) total += Math.hypot(x - prev.x, y - prev.y);
      samples.push({ x, y, dist: total, tx: 0, ty: 0 });
    }
  }
  // Tangents from neighbours, then a closed loop of cumulative distances.
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len;
    samples[i].ty = dy / len;
  }
  const length = total + Math.hypot(samples[0].x - samples[samples.length - 1].x, samples[0].y - samples[samples.length - 1].y);

  // Two boost pads: one just after the start straight, one on the far side.
  const pads = [
    { at: length * 0.16, len: PHYSICS.boostPadLength },
    { at: length * 0.62, len: PHYSICS.boostPadLength },
  ];
  // Decor: deterministic trees and grandstands placed off the racing line.
  const decor = [];
  for (let i = 0; i < samples.length; i += 14) {
    const s = samples[i];
    const side = i % 28 === 0 ? 1 : -1;
    const off = def.width / 2 + 90 + ((i * 37) % 160);
    const nx = -s.ty * side * off;
    const ny = s.tx * side * off;
    decor.push({
      x: s.x + nx, y: s.y + ny,
      kind: i % 42 === 0 ? 'stand' : 'tree',
      r: i % 42 === 0 ? 46 : 16 + ((i * 13) % 14),
      seed: i,
    });
  }
  return { def, samples, length, pads, decor, width: def.width };
}

/** Nearest sample to (x, y), searching a window around a hint index (cars move on). */
export function nearestSample(track, x, y, hint) {
  const { samples } = track;
  const count = samples.length;
  let best = hint | 0;
  let bestD2 = Infinity;
  const window = 60;
  for (let k = -window; k <= window; k += 1) {
    const i = (best + k + count * 2) % count;
    const s = samples[i];
    const dx = s.x - x;
    const dy = s.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return { index: best, dist2: bestD2 };
}

/** Signed lateral offset from the centre-line at a sample (positive = left of travel). */
export function lateralOffset(track, sampleIndex, x, y) {
  const s = track.samples[sampleIndex];
  return (x - s.x) * -s.ty + (y - s.y) * s.tx;
}

/** Is the point on a boost pad? Returns the pad or null. */
export function boostPadAt(track, distance) {
  const d = ((distance % track.length) + track.length) % track.length;
  for (const pad of track.pads) {
    if (d >= pad.at && d <= pad.at + pad.len) return pad;
  }
  return null;
}

/** Distance along the track of a sample index. */
export function sampleDistance(track, index) {
  return track.samples[((index % track.samples.length) + track.samples.length) % track.samples.length].dist;
}

/** Start pose: on the grid, just behind the finish line, facing along the track. */
export function gridPose(track, slot, slots) {
  const s0 = track.samples[0];
  const back = 46 + Math.floor(slot / 2) * 64;
  const side = slot % 2 === 0 ? -1 : 1;
  const lateral = side * (track.width / 4);
  // Walk back along the centre-line from the start.
  let idx = 0;
  let walked = 0;
  while (walked < back) {
    idx = (idx - 1 + track.samples.length) % track.samples.length;
    walked += 8;
  }
  const s = track.samples[idx];
  return {
    x: s.x - s.ty * lateral,
    y: s.y + s.tx * lateral,
    angle: Math.atan2(s.ty, s.tx),
    sample: idx,
  };
}

/** Draw the whole track: grass, asphalt ribbon, kerbs, start line, pads, decor. */
export function drawTrack(ctx, track, cam) {
  const { def, samples } = track;
  const grad = ctx.createLinearGradient(0, cam.y - cam.h / 2, 0, cam.y + cam.h / 2);
  grad.addColorStop(0, def.sky[0]);
  grad.addColorStop(1, def.sky[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(cam.x - cam.w / 2 - 40, cam.y - cam.h / 2 - 40, cam.w + 80, cam.h + 80);

  // Grass checker mowing stripes, drawn as big soft bands so the camera sees them.
  ctx.save();
  ctx.beginPath();
  const bounds = trackBounds(track);
  ctx.rect(bounds.x0 - 400, bounds.y0 - 400, bounds.x1 - bounds.x0 + 800, bounds.y1 - bounds.y0 + 800);
  ctx.clip();
  ctx.fillStyle = def.grass;
  ctx.fillRect(bounds.x0 - 400, bounds.y0 - 400, bounds.x1 - bounds.x0 + 800, bounds.y1 - bounds.y0 + 800);
  ctx.fillStyle = def.grassAlt;
  for (let gy = Math.floor((bounds.y0 - 400) / 260) * 260; gy < bounds.y1 + 400; gy += 520) {
    ctx.fillRect(bounds.x0 - 400, gy, bounds.x1 - bounds.x0 + 800, 260);
  }

  // Decor behind the asphalt.
  for (const d of track.decor) {
    if (d.kind === 'tree') {
      ctx.fillStyle = '#0f3520';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2f7a44';
      ctx.beginPath();
      ctx.arc(d.x - 3, d.y - 3, d.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#101826';
      ctx.fillRect(d.x - d.r, d.y - d.r * 0.55, d.r * 2, d.r * 1.1);
      ctx.fillStyle = '#e8e8e8';
      for (let k = 0; k < 5; k += 1) ctx.fillRect(d.x - d.r + 8 + k * 16, d.y - d.r * 0.55 + 6, 8, 5);
      ctx.fillStyle = def.accent;
      ctx.fillRect(d.x - d.r, d.y - d.r * 0.55, d.r * 2, 5);
    }
  }

  // Asphalt ribbon: stroke the centre-line polyline with a wide round line.
  tracePath(ctx, samples);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = def.asphalt;
  ctx.lineWidth = track.width;
  ctx.stroke();
  // Edge lines.
  tracePath(ctx, samples);
  ctx.strokeStyle = def.edge;
  ctx.lineWidth = track.width;
  ctx.setLineDash([26, 30]);
  ctx.lineDashOffset = 0;
  ctx.stroke();
  ctx.setLineDash([]);
  tracePath(ctx, samples);
  ctx.strokeStyle = def.asphalt;
  ctx.lineWidth = track.width - 14;
  ctx.stroke();
  // Centre dashes.
  tracePath(ctx, samples);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 44]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Kerbs on the tightest bends: red/white blocks along the outer edge.
  drawKerbs(ctx, track);

  // Boost pads: chevrons across the road.
  for (const pad of track.pads) {
    const i0 = sampleIndexAt(track, pad.at);
    const i1 = sampleIndexAt(track, pad.at + pad.len);
    for (let i = i0; i <= i1; i += 3) {
      const s = samples[i % samples.length];
      const nx = -s.ty;
      const ny = s.tx;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillStyle = (i % 6 < 3) ? '#00d2ff' : '#ffffff';
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(-6, -track.width / 2 + 8);
      ctx.lineTo(10, 0);
      ctx.lineTo(-6, track.width / 2 - 8);
      ctx.lineTo(-14, track.width / 2 - 8);
      ctx.lineTo(2, 0);
      ctx.lineTo(-14, -track.width / 2 + 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Start/finish line: checkered band across the road at sample 0.
  const s0 = samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(Math.atan2(s0.ty, s0.tx));
  const cell = 11;
  for (let r = -4; r < 4; r += 1) {
    for (let c = -1; c < 2; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#111111';
      ctx.fillRect(c * cell * 2 - cell, r * cell, cell * 2, cell);
    }
  }
  ctx.restore();
  ctx.restore();
}

function trackBounds(track) {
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
  return { x0, y0, x1, y1 };
}

function tracePath(ctx, samples) {
  ctx.beginPath();
  ctx.moveTo(samples[0].x, samples[0].y);
  for (let i = 1; i < samples.length; i += 1) ctx.lineTo(samples[i].x, samples[i].y);
  ctx.closePath();
}

function sampleIndexAt(track, distance) {
  const d = ((distance % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.samples[mid].dist < d) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Red/white kerb blocks where the track bends hardest. */
function drawKerbs(ctx, track) {
  const { samples } = track;
  const n = samples.length;
  for (let i = 0; i < n; i += 2) {
    const a = samples[(i - 6 + n) % n];
    const b = samples[(i + 6) % n];
    const turn = (b.tx - a.tx) * a.ty - (b.ty - a.ty) * a.tx;
    if (Math.abs(turn) < 0.16) continue;
    const s = samples[i];
    const side = turn > 0 ? 1 : -1;
    const nx = -s.ty * side;
    const ny = s.tx * side;
    const ox = s.x + nx * (track.width / 2 - 6);
    const oy = s.y + ny * (track.width / 2 - 6);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? track.def.kerbA : track.def.kerbB;
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }
}
