// Procedural sound: everything is synthesized with WebAudio, no audio files.
// Engine hum follows speed, skids hiss, and the countdown, boost, scrape and
// finish each get their own little phrase.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let engineOsc = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      // Skid: looped filtered noise.
      const len = ctx.sampleRate * 0.5;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buffer;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1400;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function beep(freq, at, dur, type, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = type || 'square';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    const t0 = ctx.currentTime + at;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.16, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ctx || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq || 1200;
    const gain = ctx.createGain();
    gain.gain.value = vol || 0.2;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  return {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    get isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    /** Continuous engine + skid levels, called every frame from the race. */
    engine(speedRatio, drifting, offTrack) {
      if (!ctx || muted) return;
      if (engineOsc && engineGain) {
        engineOsc.frequency.value = 55 + speedRatio * 165 + (drifting ? 18 : 0);
        engineGain.gain.value = 0.028 + speedRatio * 0.05;
      }
      if (skidGain) {
        skidGain.gain.value = drifting || offTrack ? 0.05 : 0;
      }
    },
    engineOff() {
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
    },
    countTick(final) {
      beep(final ? 880 : 440, 0, 0.16, 'square', 0.18);
    },
    go() {
      beep(880, 0, 0.1, 'square', 0.2);
      beep(1318, 0.09, 0.28, 'square', 0.2);
    },
    boost() {
      if (!ctx || muted) return;
      noiseBurst(0.35, 0.16, 3200);
      beep(220, 0, 0.3, 'sawtooth', 0.08);
    },
    scrape() {
      noiseBurst(0.12, 0.14, 2600);
    },
    lap() {
      beep(660, 0, 0.1, 'sine', 0.2);
      beep(880, 0.1, 0.16, 'sine', 0.2);
    },
    overtake() {
      beep(988, 0, 0.09, 'triangle', 0.14);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.13, 0.24, 'triangle', 0.2));
    },
    click() {
      beep(700, 0, 0.05, 'square', 0.1);
    },
  };
}
