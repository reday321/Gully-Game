// All sounds are made in the browser, so there are no audio files to load.
let ctx, out, noise, crowd, muted = localStorage.getItem('pc-mute') === '1';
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
}
function hiss(freq, q, vol, loop, type = 'bandpass') {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; s.loop = !!loop; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
  s.connect(f).connect(g).connect(out); s.start(0, Math.random());
  if (!loop) s.stop(ctx.currentTime + 2);
  return g;
}
const burst = (freq, q, vol, len, type) => { if (ctx) hiss(freq, q, vol, false, type).gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + len); };
function tone(freq, vol, len, type = 'sine', delay = 0, slide = 1) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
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
  dhol() { for (const [d, f] of [[0, 90], [0.18, 160], [0.27, 160], [0.45, 90], [0.63, 170], [0.72, 90]]) { tone(f, 0.7, 0.2, 'sine', d, 0.6); } },
};
