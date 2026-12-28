import * as THREE from 'three';
import '@fontsource/baloo-da-2/500.css';
import '@fontsource/baloo-da-2/600.css';
import '@fontsource/baloo-da-2/700.css';
import '@fontsource/baloo-da-2/800.css';
import './style.css';
import { Innings } from './match.js';
import { delivery, shot, timing, foresee, Play, FIELD, HIT_Z, STEP, SWING_TIME, G } from './physics.js';
import { BOWL_Z, STUMPS_Z, HALF } from './street.js';
import { sfx, unlock, mute, isMuted } from './sound.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const query = new URLSearchParams(location.search);
const AUTO = query.has('auto');                         // plays by itself, for testing
const SPEED = clamp(+query.get('speed') || 1, 1, 20);   // runs faster, for testing

const TEAMS = [
  { id: 'mirpur', name: 'Mirpur', bn: 'মিরপুর', a: '#00754a', b: '#ffd23c', men: ['Rafi', 'Shuvo', 'Tanim', 'Nayeem', 'Babu'] },
  { id: 'puran', name: 'Old Dhaka', bn: 'পুরান ঢাকা', a: '#d3173a', b: '#fff6df', men: ['Sohel', 'Jubayer', 'Montu', 'Raju', 'Hira'] },
  { id: 'dhanmondi', name: 'Dhanmondi', bn: 'ধানমন্ডি', a: '#1b4f9c', b: '#ffffff', men: ['Arif', 'Zayan', 'Sakib', 'Fahim', 'Tuhin'] },
  { id: 'uttara', name: 'Uttara', bn: 'উত্তরা', a: '#ff8a00', b: '#1d1714', men: ['Imran', 'Polash', 'Rony', 'Maruf', 'Sajid'] },
];
const SKIN = ['#8d5a3c', '#7a4a30', '#a06a48', '#6d422b', '#94603f'];
const save = Object.assign({ wins: 0, best: 0, taught: false }, JSON.parse(localStorage.getItem('pc-save') || '{}'));
const keep = () => localStorage.setItem('pc-save', JSON.stringify(save));

// Bangla text is drawn onto signs and shirts, so the font has to be ready first.
await Promise.all([700, 800].map(w => document.fonts.load(`${w} 40px "Baloo Da 2"`, 'পাড়া Para 7'))).catch(() => {});
const { buildWorld } = await import('./world.js');
const { Person, Batter } = await import('./people.js');

const gl = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
gl.shadowMap.enabled = true;
gl.shadowMap.type = THREE.PCFShadowMap;
gl.toneMapping = THREE.ACESFilmicToneMapping;
gl.toneMappingExposure = 0.95;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
const world = buildWorld(scene);

let ratio = Math.min(devicePixelRatio, 1.75);
function resize() {
  gl.setPixelRatio(ratio);
  gl.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 0.8 ? 66 : 50;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 18, 14), new THREE.MeshStandardMaterial({ color: '#d9ee3a', roughness: 0.6, emissive: '#6d7a10' })); // taped tennis ball
ball.castShadow = true;
scene.add(ball);
const spot = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20), new THREE.MeshBasicMaterial({ color: '#ffd23c', transparent: true, opacity: 0.8 }));
spot.rotation.x = -Math.PI / 2;
scene.add(spot);
const dots = Array.from({ length: 13 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.055 + i * 0.006, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95 - i * 0.05 })); scene.add(m); return m; });
const trail = Array.from({ length: 16 }, (_, i) => { const m = new THREE.Mesh(ball.geometry, new THREE.MeshBasicMaterial({ color: '#fff7c2', transparent: true, opacity: 0.4 * (1 - i / 16) })); m.scale.setScalar(1 - i / 18); m.visible = false; scene.add(m); return m; });
let bits = [];
function shatter(at, color, n, push) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.04 + Math.random() * 0.09), new THREE.MeshStandardMaterial({ color, roughness: 0.2 }));
    m.position.set(at.x, at.y + (Math.random() - 0.5) * 0.8, at.z + (Math.random() - 0.5) * 0.8);
    scene.add(m);
    bits.push({ m, v: V(push * (1 + Math.random() * 3), Math.random() * 3, (Math.random() - 0.5) * 3), life: 1.8 });
  }
}

/* ---------- time: the game script waits on these ---------- */
class Quit extends Error {}
let tasks = [], paused = false, slow = 1, cheering = 0;
const until = fn => new Promise((ok, no) => tasks.push({ fn, ok, no }));
const wait = s => until(dt => (s -= dt) <= 0);
const quit = () => { const old = tasks; tasks = []; old.forEach(t => t.no(new Quit())); };

/* ---------- controls ---------- */
const aim = { x: 0, loft: 0.3 }, keys = new Set();
let drag = null, onSwing = null, aiming = false, frameAt = 0;
$('c').addEventListener('pointerdown', e => { unlock(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ax: aim.x, al: aim.loft }; $('c').setPointerCapture(e.pointerId); });
$('c').addEventListener('pointermove', e => {
  if (drag?.id !== e.pointerId) return;
  aim.x = clamp(drag.ax + (e.clientX - drag.x) / clamp(innerWidth * 0.3, 110, 300), -1, 1);
  aim.loft = clamp(drag.al - (e.clientY - drag.y) / clamp(innerHeight * 0.32, 110, 260), 0, 1);
});
$('c').addEventListener('pointerup', e => { if (drag?.id === e.pointerId) { drag = null; if (!paused) onSwing?.(); } });
$('c').addEventListener('pointercancel', () => drag = null);
addEventListener('keydown', e => {
  if (e.key.startsWith('Arrow') && aiming) { keys.add(e.key); e.preventDefault(); }
  if (e.code === 'Space' && onSwing && !e.repeat && !paused) { e.preventDefault(); unlock(); onSwing(); }
  if (e.key === 'Escape' && !$('pause').hidden) togglePause();
});
addEventListener('keyup', e => keys.delete(e.key));
addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden && !$('pause').hidden && !paused) togglePause(); });
const showMute = () => {
  const off = isMuted();
  $('mute').setAttribute('aria-label', off ? 'Turn sound on' : 'Turn sound off');
  $('mute').innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/>${off ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4.5 4.5 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"/>'}</svg>`;
};
$('mute').onclick = e => { unlock(); mute(!isMuted()); showMute(); e.currentTarget.blur(); };
showMute();
$('pause').onclick = e => { e.currentTarget.blur(); togglePause(); };
function togglePause() {
  paused = !paused;
  if (!paused) { $('screen').hidden = true; return; }
  screen(`<div class="panel"><h2>Paused</h2><p>The para can wait.</p><div class="row"><button class="btn" data-act="go">Keep playing</button><button class="btn alt" data-act="leave">Leave match</button></div></div>`)
    .then(act => { paused = false; if (act === 'leave') quit(); });
}

/* ---------- screens ---------- */
function screen(html) {
  const s = $('screen');
  s.innerHTML = html; s.hidden = false; s.scrollTop = 0;
  return new Promise(ok => s.onclick = e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    unlock(); sfx.tick(); s.hidden = true; ok(b.dataset.act);
  });
}
let callTimer = 0;
function call(big, small = '', soft = false, time = 1.7) {
  const c = $('call');
  c.className = soft ? 'soft' : '';
  c.innerHTML = `${big}<small>${small}</small>`;
  void c.offsetWidth;
  c.classList.add('on');
  callTimer = time;
}
const info = html => { $('info').innerHTML = html; $('info').hidden = !html; };
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function hud(m) {
  const b = m.bat[m.striker];
  $('hud').hidden = false;
  $('hud').innerHTML = `<div class="score">${m.runs}/${m.out}<small>${b.name} ${b.runs} (${b.balls})</small></div>
    <div class="need">Need ${m.need} from ${many(m.ballsLeft, 'ball')}</div>
    <div class="balls">${Array.from({ length: 12 }, (_, i) => `<i class="n${m.log[i] ?? ''}">${m.log[i] ?? ''}</i>`).join('')}</div>`;
}

/* ---------- people on the pitch ---------- */
let cast = null;
function setCast(mine, theirs) {
  if (cast) [...cast.men, cast.bat, cast.partner].forEach(p => scene.remove(p.root));
  const kit = (t, i) => ({ shirt: t.a, trim: t.b, number: i * 3 + 4, skin: SKIN[(i + t.name.length) % 5] });
  const men = FIELD.map((_, i) => new Person({ ...kit(theirs, i), trousers: ['#2b3350', '#4a4038', '#26463c'][i % 3], cap: i % 2 ? theirs.a : undefined, beard: i === 3 }));
  const bat = new Batter({ ...kit(mine, 0), trousers: '#efe9da', cap: mine.a });
  const partner = new Batter({ ...kit(mine, 1), trousers: '#efe9da', cap: mine.a });
  [...men, bat, partner].forEach(p => scene.add(p.root));
  cast = { men, bat, partner, mode: 'idle' };
  places();
}
const CREASE = { x: -0.74, z: -0.2 };
function places() {
  cast.men.forEach((p, i) => p.at(FIELD[i].x, FIELD[i].z, 0));
  cast.men[0].at(0.75, -23.5, 0);
  cast.bat.at(CREASE.x, CREASE.z, Math.PI / 2);
  cast.bat.swing = -1; cast.bat.lift = 0;
  cast.partner.at(2.1, BOWL_Z + 0.8, 0);
  ball.visible = false;
  spot.visible = false;
  trail.forEach(t => t.visible = false);
  world.stumps.forEach(s => { s.rotation.set(0, 0, 0); s.position.y = 0; });
}
const others = (dt, how, skip = -1) => { cast.men.forEach((p, i) => { if (i !== skip) p[how](dt); }); };

/* ---------- camera ---------- */
const eye = V(-2.5, 1.7, 3), look = V(0.6, 1.3, -8), eyeTo = eye.clone(), lookTo = look.clone();
let shake = 0, camSpeed = 4;
const view = (e, l, speed = 4, cut) => { eyeTo.copy(e); lookTo.copy(l); camSpeed = speed; if (cut) { eye.copy(e); look.copy(l); } };
const battingView = cut => view(V(0.55, 2.35, 4.4), V(0.05, 0.95, -9), 4, cut);
const menuView = cut => view(camera.aspect < 0.8 ? V(-0.9, 1.8, 4.6) : V(-2.7, 1.75, 2.7), camera.aspect < 0.8 ? V(-0.5, 2.6, -8) : V(-0.3, 1.5, -8), 3, cut);

/* ---------- one ball ---------- */
async function playBall(m) {
  const seed = Math.floor(Math.random() * 1e9), d = delivery(seed), bowler = cast.men[0];
  places();
  battingView();
  aiming = true;
  info(save.taught ? `<b>${d.name}</b> coming up` : 'Hold and <b>drag to aim</b>, then <b>let go</b> when the red ring meets the white one');

  // Run-up
  let t = 0;
  const RUNUP = 1.6;
  ball.visible = true;
  await until(dt => {
    t += dt;
    const k = Math.min(1, t / RUNUP);
    bowler.at(0.75, -23.5 + 7.3 * k, 0);
    bowler.run(dt, 4.5);
    if (t > RUNUP - 0.4) { // arm over
      const a = (t - RUNUP + 0.4) / 0.4;
      bowler.armR.a.rotation.set(1.2 + a * 2.1, 0, -0.08);
      bowler.armR.b.rotation.set(0, 0, 0);
      bowler.armL.a.rotation.set(-2.4 * (1 - a), 0, 0.2);
    }
    bowler.root.updateMatrixWorld(true);
    bowler.handR.getWorldPosition(ball.position);
    others(dt, 'ready', 0);
    cast.bat.bating(dt, k > 0.7);
    cast.partner.carry(dt, 'idle');
    return t >= RUNUP;
  });

  // The ball comes down the street
  t = 0;
  let error = null, contact = null;
  const planned = AUTO ? d.ideal + (Math.random() - 0.5) * +(query.get('error') ?? 0.16) : 0;
  if (AUTO) { aim.x = +(query.get('aim') ?? Math.random() * 2 - 1); aim.loft = +(query.get('loft') ?? Math.random()); }
  const from = ball.position.clone();
  onSwing = () => {
    const now = t + (AUTO ? 0 : Math.min(0.04, (performance.now() - frameAt) / 1000));
    if (error !== null || now < d.ideal - 0.45) return; // letting go long before the ball is only aiming
    error = now - d.ideal;
    aiming = false;
  };
  const pitch = d.pos(d.tBounce), hitAt = d.pos(d.tHit);
  ringAt = null;
  spot.position.set(pitch.x, 0.02, pitch.z);
  spot.visible = true;
  let bounced = false, bowled = false;
  try {
    await until(dt => {
      t += dt;
      if (AUTO && t >= planned) onSwing();
      const p = d.pos(t);
      ringAt = { x: hitAt.x, y: hitAt.y, scale: Math.max(0.5, 1 + 3 * (d.ideal - t)) };
      $('ring').hidden = error !== null;
      ball.position.set(p.x, p.y, p.z);
      if (t < 0.12) ball.position.lerp(from, 1 - t / 0.12);
      if (!bounced && t > d.tBounce) { bounced = true; sfx.bounce(); }
      // follow-through
      bowler.at(0.75 + t * 0.12, -16.2 + Math.min(1.6, t * 2.2), 0);
      if (t < 0.7) { bowler.run(dt, 2); bowler.armR.a.rotation.set(-2.9 + Math.min(1, t * 3) * 2.4, 0, 0.3); } else bowler.ready(dt);
      others(dt, 'ready', 0);
      cast.partner.carry(dt, 'idle');

      const q = error === null ? null : timing(error, aim.loft);
      if (error !== null && cast.bat.swing < 0 && (q === 'miss' || t >= d.tHit - SWING_TIME)) cast.bat.swing = q === 'miss' ? 0 : clamp(SWING_TIME - (d.tHit - t), 0, SWING_TIME);
      cast.bat.bating(dt, true);
      if (q && q !== 'miss' && t >= d.tHit && p.z < STUMPS_Z) { contact = shot(aim.x, aim.loft, error, seed); return true; }
      if (t >= d.tStumps && d.hitsStumps) return bowled = true;
      return p.z > 3.2;
    });
  } finally { onSwing = null; aiming = false; $('ring').hidden = true; }
  spot.visible = false;
  info('');
  const words = { perfect: 'Perfect timing', good: 'Good timing', poor: error < 0 ? 'Too early' : 'Too late' };

  if (!contact) {
    const why = error === null ? 'No shot' : error < 0 ? 'Swung too early' : 'Swung too late';
    if (bowled) {
      sfx.stumps(); sfx.groan(); shake = 0.12;
      const fall = world.stumps.map((_, i) => [0.9 + Math.random() * 0.7, (i - 1) * 0.5]);
      const v = V(0.5, 1.5, 3);
      call('বোল্ড!', `Bowled. ${why}.`);
      cheerFielders();
      let k = 0;
      await until(dt => {
        k += dt;
        world.stumps.forEach((s, i) => { s.rotation.x = Math.min(1.45, k * 5) * fall[i][0] / 1.6; s.rotation.z = Math.min(1, k * 4) * fall[i][1]; });
        v.y -= G * dt; ball.position.addScaledVector(v, dt); ball.position.y = Math.max(0.06, ball.position.y);
        cast.bat.carry(dt, 'sad'); others(dt, 'cheer'); cast.partner.carry(dt, 'idle');
        return k > 2;
      });
      return { runs: 0, wicket: 'bowled' };
    }
    call('Missed', why, true, 1);
    await until(dt => { t += dt; others(dt, 'ready'); cast.bat.bating(dt, false); cast.partner.carry(dt, 'idle'); return t > d.tStumps + 1.1; });
    return { runs: 0 };
  }
  save.taught = true; keep();
  return hitBall(contact, seed, words[contact.quality]);
}
function cheerFielders() { cheering = 2; sfx.cheer(0.6); }

async function hitBall(hit, seed, word) {
  const start = { x: ball.position.x, y: ball.position.y, z: ball.position.z };
  const known = foresee(start, hit.vel, seed), play = new Play(start, hit.vel, seed);
  const runs = known.kind === 'runs' ? known.runs : 0;
  sfx.bat(hit.quality);
  shake = hit.quality === 'perfect' ? 0.1 : 0.03;
  if (hit.quality === 'perfect') { slow = 0.3; setTimeout(() => slow = 1, 220); }
  info(word);
  let acc = 0, seen = 0, told = false, after = 0;
  const past = [];
  await until(dt => {
    acc += dt;
    while (acc >= STEP) { play.step(); acc -= STEP; }
    const p = play.pos;
    ball.position.set(p.x, p.y, p.z);
    past.unshift(ball.position.clone()); past.length = Math.min(past.length, 16);
    trail.forEach((m, i) => { m.visible = !!past[i] && play.held < 0; if (past[i]) m.position.copy(past[i]); });
    for (; seen < play.events.length; seen++) {
      const e = play.events[seen];
      if (e.kind === 'bounce') sfx.bounce();
      if (e.kind === 'wall') sfx.wall();
      if (e.kind === 'drop') call('Dropped!', '', true, 1);
      if (e.kind === 'glass') { sfx.glass(); world.smash(e.window); shatter(e.at, '#9fe0f2', 34, -Math.sign(e.at.x)); shake = 0.1; }
    }

    const o = play.outcome;
    if (o && !told) { told = true; info(''); announce(o); }
    if (o) after += dt;

    // Fielders
    play.men.forEach((f, i) => {
      const man = cast.men[i];
      man.root.position.set(f.x, 0, f.z);
      if (o && ['caught', 'window'].includes(o.kind)) { man.face(0, 0, 0.1); man.cheer(dt); return; }
      if (play.held === i) { man.face(0, 0, 0.2); man.hold(dt); return; }
      man.face(p.x, p.z, Math.min(1, dt * 10));
      if (f.running) man.run(dt, 5.4);
      else if (i === play.chaser && p.y > 1.3 && Math.hypot(p.x - f.x, p.z - f.z) < 5) { man.ready(dt); man.reach(man.armL, V(0.08, 1.75, 0.35)); man.reach(man.armR, V(-0.08, 1.75, 0.35)); }
      else man.ready(dt);
    });

    // Batters: they run exactly as many as the play is worth
    const a = cast.bat, b = cast.partner, happy = o && (o.kind === 'four' || o.kind === 'six');
    const legs = clamp((play.t - 0.35) / 1.55, 0, runs), A = -0.7, B = BOWL_Z + 1.1;
    if (runs && legs > 0 && legs < runs) {
      const leg = Math.floor(legs), k = legs - leg, there = leg % 2 ? 1 - k : k, way = leg % 2 ? 1 : -1;
      a.at(-1.25, A + (B - A) * there, way < 0 ? Math.PI : 0); a.carry(dt, 'run');
      b.at(1.3, B + (A - B) * there, way < 0 ? 0 : Math.PI); b.carry(dt, 'run');
    } else if (legs >= runs && runs) { a.carry(dt, 'idle'); b.carry(dt, 'idle'); }
    else if (o && ['caught', 'window'].includes(o.kind)) { a.carry(dt, 'sad'); b.carry(dt, 'idle'); }
    else if (happy && after > 0.3) { a.carry(dt, 'cheer'); b.carry(dt, 'cheer'); }
    else { a.bating(dt, false); b.carry(dt, 'idle'); }

    const far = Math.hypot(p.x, p.z);
    view(V(clamp(p.x * 0.3, -2.4, 2.4), 2.5 + Math.min(3, p.y * 0.25), 4.4 - Math.min(15, far * 0.36)), V(p.x, Math.max(0.8, p.y), Math.min(p.z, -5)), 5);
    if (o?.kind === 'window' && world.aunty && after > 0.7) {
      const q = world.aunty.root.position, s = Math.sign(q.x);
      view(V(q.x - s * 3.6, q.y + 1.3, q.z + 1.6), V(q.x, q.y + 1.15, q.z), 6);
    }
    return o && after > (o.kind === 'window' ? 2.8 : o.kind === 'runs' ? 0.9 : 2.1) && legs >= runs;
  });
  info('');
  const o = play.outcome;
  if (o.kind === 'four' || o.kind === 'six') return { runs: o.runs, boundary: true };
  if (o.kind === 'runs') return { runs: o.runs };
  return { runs: 0, wicket: o.kind };
}

function announce(o) {
  if (o.kind === 'six') { call('ছক্কা!', o.roof ? 'Six! On the roof.' : 'Six! Over the line.'); sfx.cheer(1.3); sfx.dhol(); cheering = 2.4; }
  if (o.kind === 'four') { call('চার!', 'Four along the ground.'); sfx.cheer(1); cheering = 2; }
  if (o.kind === 'caught') { call('ক্যাচ আউট!', 'Caught.'); sfx.groan(); }
  if (o.kind === 'window') { call('জানালা ভাঙছে!', 'Out! Khala is keeping the ball.', false, 2.6); setTimeout(sfx.groan, 350); }
  if (o.kind === 'runs') call(o.runs ? many(o.runs, 'run') : 'No run', '', true, 1);
}

/* ---------- match and menus ---------- */
async function match(mine, theirs) {
  const target = 14 + Math.min(6, save.wins) + Math.floor(Math.random() * 6);
  const m = new Innings(mine.men, target);
  setCast(mine, theirs);
  world.mend();
  battingView();
  hud(m);
  $('pause').hidden = false;
  call(`Target ${target}`, `${theirs.name} made ${target - 1}. You have 12 balls.`, true, 2.4);
  sfx.bell();
  await until((s => dt => { others(dt, 'idle'); cast.bat.bating(dt, false); cast.partner.carry(dt, 'idle'); return (s -= dt) <= 0; })(2.3));
  while (m.state === 'play') {
    const was = m.striker, result = await playBall(m);
    m.add(result);
    hud(m);
    if (m.state === 'play') {
      if (result.wicket) call(`${m.bat[m.striker].name} is in`, `${m.bat[was].name} out for ${m.bat[was].runs}`, true, 1.1);
      else if (m.balls === 6) call('Last over', `Need ${m.need} from 6 balls`, true, 1.3);
      await wait(0.6);
    }
  }
  $('pause').hidden = $('hud').hidden = true;
  return m;
}

const HOW = `<div class="panel"><h2>How to play</h2><div class="steps">
  <section><h3>1. Aim</h3>Hold and drag. Left or right turns the shot, up lifts it. The white dots show the path.</section>
  <section><h3>2. Swing</h3>The red ring shrinks. Let go when it meets the white ring.</section>
  <section><h3>3. Score</h3>A roof or the far chalk line in the air is 6. Along the ground to the line is 4.</section>
  <section><h3>4. Stay in</h3>Bowled, caught or a broken window is out. Four wickets and it is over.</section></div>
  <p>Lofted shots need better timing than ground shots. On a keyboard: <kbd>←</kbd> <kbd>→</kbd> turn, <kbd>↑</kbd> <kbd>↓</kbd> lift, <kbd>Space</kbd> swing.</p>
  <div class="row"><button class="btn" data-act="ok">Got it</button></div></div>`;

async function result(m, mine, theirs) {
  const won = m.state === 'won', tie = m.state === 'tie';
  if (won) { save.wins++; sfx.cheer(1.6); sfx.dhol(); } else if (!tie) sfx.groan();
  save.best = Math.max(save.best, m.runs); keep();
  cheering = won ? 5 : 0;
  places(); menuView();
  cast.mode = won ? 'won' : 'idle';
  const text = won ? `${mine.name} win with ${many(m.ballsLeft, 'ball')} left.` : tie ? 'Both teams made the same score.' : `${theirs.name} win by ${many(m.target - 1 - m.runs, 'run')}.`;
  const act = await screen(`<div class="panel"><h2>${won ? 'জিতে গেছি! You win' : tie ? 'It is a tie' : `${theirs.name} win`}</h2><p>${text} You made ${m.runs}/${m.out}, chasing ${m.target}.</p>
    <table><tr><th>Batting</th><th>R</th><th>B</th><th>4s</th><th>6s</th></tr>${m.bat.map((b, i) => `<tr><td>${b.name}<small>${b.how ? (b.how === 'window' ? 'broke a window' : b.how) : i < m.next ? 'not out' : 'did not bat'}</small></td><td><b>${b.runs}</b></td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td></tr>`).join('')}</table>
    <div class="row"><button class="btn" data-act="again">${won ? 'Next match' : 'Try again'}</button><button class="btn alt" data-act="menu">Menu</button></div></div>`);
  cast.mode = '';
  return act;
}

async function main() {
  let mine = TEAMS.find(t => t.id === save.team) || TEAMS[0], again = false;
  setCast(mine, TEAMS.find(t => t !== mine));
  menuView(true);
  requestAnimationFrame(frame);
  for (;;) {
    if (!again) {
      $('hud').hidden = $('pause').hidden = true;
      info(''); $('call').className = '';
      places(); menuView(); cast.mode = 'idle';
      if (AUTO) $('screen').hidden = true;
      else {
        const act = await screen(`<div><h1>পাড়া<span>ক্রিকেট</span></h1><div class="sub">Para Cricket${save.wins ? ` · ${many(save.wins, 'win')}, best score ${save.best}` : ' · two overs, one street'}</div><div class="row"><button class="btn" data-act="play">Play</button><button class="btn alt" data-act="how">How to play</button></div></div>`);
        if (act === 'how') { await screen(HOW); continue; }
        const id = await screen(`<div class="panel"><h2>Pick your para</h2><p>Who are you batting for?</p><div class="teams">${TEAMS.map(t => `<button data-act="${t.id}" style="--a:${t.a};--b:${t.b}">${t.bn}<small>${t.name}</small></button>`).join('')}</div></div>`);
        mine = TEAMS.find(t => t.id === id);
        save.team = id; keep();
        if (!save.taught) await screen(HOW);
      }
      cast.mode = '';
    }
    const rivals = TEAMS.filter(t => t !== mine), theirs = rivals[save.wins % rivals.length];
    try {
      const m = await match(mine, theirs);
      again = await result(m, mine, theirs) === 'again';
    } catch (e) {
      if (!(e instanceof Quit)) throw e;
      again = false;
      onSwing = null; aiming = false; $('ring').hidden = true; slow = 1;
    }
  }
}

/* ---------- every frame ---------- */
const P = V(0, 0, 0);
function update(dt) {
  if (cheering > 0) cheering -= dt;
  if (callTimer > 0 && (callTimer -= dt) <= 0) $('call').classList.remove('on');
  if (aiming) {
    if (keys.has('ArrowLeft')) aim.x = clamp(aim.x - dt * 1.7, -1, 1);
    if (keys.has('ArrowRight')) aim.x = clamp(aim.x + dt * 1.7, -1, 1);
    if (keys.has('ArrowUp')) aim.loft = clamp(aim.loft + dt * 1.4, 0, 1);
    if (keys.has('ArrowDown')) aim.loft = clamp(aim.loft - dt * 1.4, 0, 1);
  }
  if (cast.mode) {
    others(dt, cast.mode === 'won' ? 'sad' : 'idle');
    if (cast.mode === 'won') cast.bat.carry(dt, 'cheer'); else cast.bat.bating(dt, false);
    cast.partner.carry(dt, cast.mode === 'won' ? 'cheer' : 'idle');
  }
  world.update(dt, cheering > 0);
  bits = bits.filter(b => {
    b.v.y -= G * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 9;
    if (b.m.position.y < 0.03) { b.m.position.y = 0.03; b.v.set(0, 0, 0); }
    if ((b.life -= dt) > 0) return true;
    scene.remove(b.m); b.m.geometry.dispose(); b.m.material.dispose();
    return false;
  });
  for (const t of [...tasks]) {
    if (!tasks.includes(t)) continue;
    let done;
    try { done = t.fn(dt); } catch (e) { tasks = tasks.filter(x => x !== t); t.no(e); continue; }
    if (done) { tasks = tasks.filter(x => x !== t); t.ok(); }
  }
  const k = 1 - Math.exp(-dt * camSpeed);
  eye.lerp(eyeTo, k); look.lerp(lookTo, k);
}
function drawAim() {
  const s = aiming && shot(aim.x, aim.loft, 0, 5);
  dots.forEach((m, i) => {
    m.visible = !!s;
    if (!s) return;
    const t = 0.05 + i * 0.05;
    m.position.set(0.1 + s.vel.x * t, 0.5 + s.vel.y * t - 0.5 * G * t * t, HIT_Z + s.vel.z * t);
    if (m.position.y < 0.05 || Math.abs(m.position.x) > HALF) m.visible = false;
  });
}
let last = performance.now(), slowFrames = 0;
let ringAt = null;
function frame(now) {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000, dt = Math.min(0.05, real);
  last = now; frameAt = performance.now();
  if (!paused) for (let i = 0; i < SPEED; i++) update(dt * slow);
  // Lower the resolution if this device cannot keep up.
  slowFrames = clamp(slowFrames + (real > 0.028 ? 1 : -1), 0, 90);
  if (slowFrames >= 90 && ratio > 0.8 && !document.hidden) { ratio = Math.max(0.8, ratio * 0.8); slowFrames = 0; resize(); }
  drawAim();
  camera.position.copy(eye);
  if (shake > 0.002 && !matchMedia('(prefers-reduced-motion: reduce)').matches) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; }
  shake *= 0.88;
  camera.lookAt(look);
  ball.scale.setScalar(clamp(eye.distanceTo(ball.position) / 6, 1, 3)); // stays easy to see when far away
  camera.updateMatrixWorld();
  if (!$('ring').hidden && ringAt) {
    P.set(ringAt.x, ringAt.y, HIT_Z).project(camera);
    $('ring').style.transform = `translate(${(P.x + 1) / 2 * innerWidth}px,${(1 - P.y) / 2 * innerHeight}px)`;
    const size = 58 * ringAt.scale, b = $('ring').lastElementChild.style;
    b.width = b.height = `${size}px`; b.left = b.top = `${-size / 2}px`;
    $('ring').classList.toggle('now', Math.abs(ringAt.scale - 1) < 0.14);
  }
  gl.render(scene, camera);
}
main();
