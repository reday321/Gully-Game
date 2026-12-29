// All sounds are made in the browser, so there are no audio files to load.
let ctx, out, band, noise, crowd, wet, muted = localStorage.getItem('pc-mute') === '1';
export const isMuted = () => muted;
export function mute(v) { muted = v; localStorage.setItem('pc-mute', v ? '1' : '0'); if (out) out.gain.value = v ? 0 : 0.8; }

export function unlock() { // browsers only allow sound after a tap
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  ctx = new AudioContext();
  out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  crowd = hiss(700, 0.6, 0, true); // street murmur
  crowd.gain.setTargetAtTime(0.025, ctx.currentTime, 1);
  wet = hiss(5200, 0.4, 0, true, 'highpass'); // rain, silent until it is raining
  band = ctx.createGain(); band.gain.value = 0; band.connect(out);
  weather(sky);
  setInterval(play, 90);
}
function hiss(freq, q, vol, loop, type = 'bandpass') {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; s.loop = !!loop; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
  s.connect(f).connect(g).connect(out); s.start(0, Math.random());
  if (!loop) s.stop(ctx.currentTime + 2);
  return g;
}
const burst = (freq, q, vol, len, type) => { if (ctx) hiss(freq, q, vol, false, type).gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + len); };
function tone(freq, vol, len, type = 'sine', delay = 0, slide = 1, to = out, at = ctx?.currentTime) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = at + delay;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(to); o.start(t); o.stop(t + len);
}

/* ---------- music: a dhol and a bamboo flute, written here note by note ---------- */
let tunes = localStorage.getItem('pc-music') !== '0', mood = 'menu', sky = 'day', step = 0, due = 0;
export const hasMusic = () => tunes;
export function music(on) { tunes = on; localStorage.setItem('pc-music', on ? '1' : '0'); }
// 'menu' is relaxed with the flute leading, 'match' sits quietly under the game, 'tense' is the last over.
export function setMood(m) { mood = m; }
export function weather(name) {
  sky = name;
  if (ctx) wet.gain.setTargetAtTime(name === 'rain' ? 0.11 : 0, ctx.currentTime, 0.8);
}
const SCALE = [392, 440, 494, 587, 659, 784, 880, 988]; // Bhupali, the five notes of many Bangla folk tunes
const TUNE = [3, 4, 5, 4, 3, 2, 3, -1, 5, 6, 7, 6, 5, 4, 5, -1, 3, 3, 4, 5, 6, 5, 4, 3, 2, 1, 2, 3, 2, 1, 0, -1];
const DHOL = 'D.tD.Dt.D.tDtDtt'; // D is the deep side of the drum, t the sharp side
function play() {
  if (!ctx || ctx.state !== 'running') return;
  const beat = { menu: 0.19, match: 0.17, tense: 0.135 }[mood];
  band.gain.setTargetAtTime(tunes ? (mood === 'match' ? 0.5 : 0.9) : 0, ctx.currentTime, 0.4);
  if (due < ctx.currentTime) due = ctx.currentTime + 0.05; // after a pause, start again from now
  for (; due < ctx.currentTime + 0.3; due += beat, step++) {
    const hit = DHOL[step % 16], bar = Math.floor(step / 16);
    if (hit === 'D') { tone(96, 0.5, 0.2, 'sine', 0, 0.55, band, due); tone(190, 0.12, 0.06, 'triangle', 0, 0.6, band, due); }
    if (hit === 't' && (mood !== 'match' || bar % 2)) tone(310, 0.16, 0.07, 'triangle', 0, 0.7, band, due);
    if (step % 8 === 0) tone(196, 0.07, 0.5, 'sawtooth', 0, 1, band, due); // ektara drone
    const note = TUNE[Math.floor(step / 2) % TUNE.length];
    if (step % 2 === 0 && note >= 0 && (mood !== 'match' || bar % 4 < 2)) {
      tone(SCALE[note], 0.085, beat * 1.9, 'sine', 0, 1, band, due);
      tone(SCALE[note] * 2, 0.018, beat * 1.5, 'sine', 0, 1, band, due);
    }
    if (sky === 'night' && step % 24 === 5) for (const d of [0, 0.07, 0.14]) tone(4300, 0.02, 0.04, 'sine', d, 1, out, due); // crickets
    if (sky === 'evening' && step % 22 === 7) for (const d of [0, 0.09, 0.2]) tone(2500 + (step * 37 % 700), 0.022, 0.07, 'sine', d, 1.25, out, due); // birds going home
    if (sky === 'rain' && step % 150 === 90) { hiss(120, 0.5, 0.5, false, 'lowpass').gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.9); tone(52, 0.3, 1.8, 'sine', 0.1, 0.6); } // thunder
    if (sky === 'day' && step % 170 === 60) for (const d of [0, 0.13]) tone(2100, 0.03, 0.25, 'sine', d, 1, out, due); // a rickshaw bell somewhere
  }
}
export const sfx = {
  bat(q) { const v = { perfect: 1, good: 0.7, poor: 0.35 }[q]; burst(1500, 1.2, v * 1.6, 0.09); tone(q === 'poor' ? 230 : 420, v * 0.7, 0.13, 'triangle', 0, 0.5); },
  bounce() { tone(150, 0.25, 0.08, 'sine', 0, 0.5); },
  wall() { burst(500, 1, 0.5, 0.09); },
  stumps() { for (const d of [0, 0.04, 0.09]) tone(700 + d * 3000, 0.35, 0.1, 'square', d, 0.6); },
  glass() { burst(5000, 0.7, 1, 0.5, 'highpass'); for (let i = 0; i < 12; i++) tone(1800 + Math.random() * 4500, 0.12, 0.2, 'sine', Math.random() * 0.5); },
  tick() { tone(880, 0.12, 0.05, 'square'); },
  bell() { for (const d of [0, 0.14, 0.28]) { tone(2300, 0.14, 0.3, 'sine', d); tone(3450, 0.07, 0.25, 'sine', d); } },
  cheer(size = 1) { if (!ctx) return; const t = ctx.currentTime; crowd.gain.cancelScheduledValues(t); crowd.gain.setTargetAtTime(0.55 * size, t, 0.12); crowd.gain.setTargetAtTime(0.025, t + 1.3 * size + 0.4, 0.6); },
  groan() { tone(230, 0.2, 0.8, 'sawtooth', 0, 0.55); tone(175, 0.2, 0.9, 'sawtooth', 0.05, 0.55); },
  rustle() { for (const d of [0, 110, 240]) setTimeout(() => burst(3200, 0.6, 0.35, 0.22), d); },
  leaves() { burst(2400, 0.5, 0.4, 0.3); },
  splash() { burst(700, 0.5, 1, 0.5); burst(2600, 0.6, 0.5, 0.35); tone(240, 0.3, 0.3, 'sine', 0.05, 0.4); },
  thud() { tone(130, 0.6, 0.18, 'sine', 0, 0.5); burst(400, 1, 0.5, 0.12); },
  clang() { for (const [f, v] of [[610, 0.4], [1130, 0.25], [1790, 0.15]]) tone(f, v, 0.9, 'triangle', 0, 0.98); burst(1200, 1, 0.7, 0.12); },
  train() { burst(170, 0.7, 0.5, 1.9, 'lowpass'); for (let i = 0; i < 6; i++) tone(70, 0.12, 0.12, 'triangle', i * 0.3, 0.7); },
  whistle() { for (let i = 0; i < 13; i++) tone(2650 + (i % 2) * 260, 0.12, 0.06, 'sine', i * 0.04); },
  horn(kind) { if (kind === 'rickshaw') return sfx.bell(); for (const d of [0, 0.28]) { tone(kind === 'bike' ? 520 : 390, 0.12, 0.2, 'square', d); tone(kind === 'bike' ? 655 : 490, 0.1, 0.2, 'square', d); } },
  engine(kind) { if (kind === 'rickshaw') return; for (let i = 0; i < 16; i++) tone(kind === 'car' ? 62 : 95, 0.14, 0.24, 'sawtooth', i * 0.2, 0.85); },
  bark() { for (const d of [0, 0.22]) { tone(420, 0.35, 0.12, 'sawtooth', d, 0.5); setTimeout(() => burst(900, 1, 0.4, 0.1), d * 1000); } },
  mother() { tone(520, 0.2, 0.32, 'triangle', 0, 1.28); tone(690, 0.22, 0.95, 'triangle', 0.36, 0.72); }, // a call from the balcony, the last note held
  power(on) { if (on) tone(110, 0.3, 0.5, 'triangle', 0, 2.2); else { tone(240, 0.3, 0.7, 'triangle', 0, 0.2); burst(3000, 2, 0.3, 0.1); } },
  swish() { burst(900, 0.5, 0.5, 0.35); },
  fanfare() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { tone(f, 0.22, i > 4 ? 0.7 : 0.2, 'triangle', i * 0.14); tone(f / 2, 0.1, 0.2, 'square', i * 0.14); }); },
  dhol() { for (const [d, f] of [[0, 90], [0.18, 160], [0.27, 160], [0.45, 90], [0.63, 170], [0.72, 90]]) { tone(f, 0.7, 0.2, 'sine', d, 0.6); } },
};
