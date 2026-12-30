// Original synthesized sound: granite clicks, broom swishes and the low
// rumble of a stone on pebbled ice. No audio files, no network — every
// sound is shaped live with WebAudio oscillators and filtered noise.

let ctx = null;
let rumbleGain = null;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  // Continuous ice rumble, gain driven by the fastest stone each frame.
  const buffer = noiseBuffer(2);
  const src = ctx.createBufferSource();
  src.buffer = buffer; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 240;
  rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
  src.connect(filter).connect(rumbleGain).connect(ctx.destination);
  src.start();
  return ctx;
}

function noiseBuffer(seconds) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function burst({ freq, type = 'bandpass', gain = 0.2, decay = 0.12, q = 1 }) {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.3);
  const filter = ctx.createBiquadFilter();
  filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t); src.stop(t + decay + 0.05);
}

function tone({ freq, end, type = 'sine', gain = 0.12, decay = 0.25 }) {
  if (!ensure()) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (end) osc.frequency.exponentialRampToValueAtTime(end, t + decay);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + decay + 0.05);
}

export const sound = {
  unlock() { ensure(); },
  release() { burst({ freq: 900, gain: 0.10, decay: 0.18 }); },
  /** Granite on granite: pitch and volume follow the impact. */
  collide(impact) {
    const strength = Math.min(1, impact / 320);
    if (strength < 0.04) return;
    burst({ freq: 2600 + strength * 1400, gain: 0.05 + strength * 0.30, decay: 0.07 + strength * 0.08, q: 6 });
    tone({ freq: 1180 + strength * 500, gain: 0.03 + strength * 0.10, decay: 0.16 });
  },
  sweepTick() { burst({ freq: 3400, gain: 0.045, decay: 0.09, q: 0.7 }); },
  score() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone({ freq: f, gain: 0.10, decay: 0.35 }), i * 110)); },
  concede() { tone({ freq: 392, end: 262, gain: 0.10, decay: 0.5 }); },
  /** Feed the ice rumble from the fastest moving stone (0..560 px/s). */
  rumble(speed) {
    if (!ctx || !rumbleGain) return;
    const target = Math.min(0.16, speed / 560 * 0.16);
    rumbleGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  },
};
