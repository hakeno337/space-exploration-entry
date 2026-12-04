// Sound: tiny WebAudio synth, no files. Every effect is a short oscillator
// or noise burst so the game ships silent files and still sounds alive.
let ctx = null;
let muted = false;
let thrustNode = null;

export function ensureAudio() {
  if (ctx) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  } catch {
    ctx = null;
  }
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx || muted) return;
  try {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  } catch {
    // Audio is decoration; never break the game for it.
  }
}

export function playScanPing() { tone(880, 0.35, 'sine', 0.07, 1320); }
export function playDiscovery() { tone(523, 0.18, 'triangle', 0.09); setTimeout(() => tone(784, 0.3, 'triangle', 0.09), 90); }
export function playPickup() { tone(660, 0.12, 'square', 0.05, 990); }
export function playJump() { tone(180, 0.6, 'sawtooth', 0.06, 720); }
export function playLand() { tone(120, 0.25, 'sine', 0.1, 60); }
export function playClick() { tone(1200, 0.05, 'sine', 0.04); }
export function playError() { tone(160, 0.2, 'square', 0.06, 110); }
export function playCoin() { tone(988, 0.1, 'triangle', 0.07); setTimeout(() => tone(1319, 0.16, 'triangle', 0.07), 70); }

export function startThrustHum() {
  if (!ctx || muted || thrustNode) return;
  try {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(70, ctx.currentTime);
    g.gain.setValueAtTime(0.02, ctx.currentTime);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, ctx.currentTime);
    osc.connect(filter).connect(g).connect(ctx.destination);
    osc.start();
    thrustNode = { osc, g };
  } catch { /* ignore */ }
}

export function stopThrustHum() {
  if (!thrustNode) return;
  try {
    thrustNode.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
    thrustNode.osc.stop(ctx.currentTime + 0.2);
  } catch { /* ignore */ }
  thrustNode = null;
}

export function toggleMute() {
  muted = !muted;
  if (muted) stopThrustHum();
  return muted;
}
