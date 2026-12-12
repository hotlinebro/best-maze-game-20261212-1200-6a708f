// Synthesized sound: footsteps, pickups, traps and the exit fanfare.
// No audio files — every tone is an oscillator, so the game stays offline.
let ctx = null;

export function ensureAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

export const sounds = {
  step() { tone(140 + Math.random() * 40, 0.07, 'triangle', 0.05); },
  bump() { tone(90, 0.09, 'square', 0.05, 0, 60); },
  gem() { tone(1320, 0.14, 'sine', 0.12); tone(1760, 0.2, 'sine', 0.1, 0.07); },
  key() { tone(880, 0.12, 'triangle', 0.14); tone(1175, 0.12, 'triangle', 0.14, 0.1); tone(1568, 0.24, 'triangle', 0.14, 0.2); },
  trap() { tone(320, 0.28, 'sawtooth', 0.12, 0, 70); },
  portal() { tone(420, 0.4, 'sine', 0.12, 0, 1420); },
  hammer() { tone(120, 0.16, 'square', 0.16, 0, 55); tone(700, 0.1, 'triangle', 0.07, 0.03); },
  compass() { tone(1046, 0.18, 'sine', 0.1); tone(1046, 0.18, 'sine', 0.07, 0.22); },
  locked() { tone(220, 0.16, 'square', 0.09); tone(185, 0.22, 'square', 0.09, 0.14); },
  chalk() { tone(2400, 0.05, 'sine', 0.04); },
  win() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.34, 'triangle', 0.15, i * 0.13));
    tone(1568, 0.6, 'sine', 0.12, 0.68);
  },
};
