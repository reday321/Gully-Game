import * as THREE from 'three';
import '@fontsource/baloo-da-2/500.css';
import '@fontsource/baloo-da-2/600.css';
import '@fontsource/baloo-da-2/700.css';
import '@fontsource/baloo-da-2/800.css';
import './style.css';
import { Innings } from './match.js';
import { delivery, shot, timing, foresee, Play, FIELD, HIT_Z, STEP, SWING_TIME, G } from './physics.js';
import { BOWL_Z, STUMPS_Z, HALF } from './street.js';
import { TEAMS, GROUP, team, newLeague, results, table, stage, target } from './league.js';
import { sfx, unlock, mute, isMuted, music, hasMusic, setMood, weather } from './sound.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const query = new URLSearchParams(location.search);
const AUTO = query.has('auto');                         // plays by itself, for testing
const HOLD = query.has('hold');                         // with auto: bat by itself, but leave the menus to a person
const SPEED = clamp(+query.get('speed') || 1, 1, 20);   // runs faster, for testing

const SKIN = ['#8d5a3c', '#7a4a30', '#a06a48', '#6d422b', '#94603f'];
const HOURS = { day: 'বিকেল · Afternoon', evening: 'গোধূলি · Sunset', rain: 'বৃষ্টি · Rain', night: 'রাত · Under the lamps' };
const save = Object.assign({ wins: 0, best: 0, taught: false, cups: 0, games: 0, league: null }, JSON.parse(localStorage.getItem('pc-save') || '{}'));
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
world.setPlace((team(save.team) || TEAMS[0]).id);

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
function confetti() {
  for (let i = 0; i < 110; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.14), new THREE.MeshBasicMaterial({ color: ['#e6194b', '#ffd400', '#00a86b', '#1b75d0', '#ff7a00', '#ffffff'][i % 6], side: THREE.DoubleSide }));
    m.position.set((Math.random() - 0.5) * 9, 3 + Math.random() * 5, 1 - Math.random() * 10);
    scene.add(m);
    bits.push({ m, v: V((Math.random() - 0.5) * 1.6, -0.6, (Math.random() - 0.5) * 1.6), life: 7, float: 0.1 });
  }
}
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
const showTune = () => {
  const on = hasMusic();
  $('tune').setAttribute('aria-label', on ? 'Turn music off' : 'Turn music on');
  $('tune').innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5" fill="currentColor"/><circle cx="16.5" cy="15.5" r="2.5" fill="currentColor"/>${on ? '' : '<path d="M4 4l16 16"/>'}</svg>`;
};
$('tune').onclick = e => { unlock(); music(!hasMusic()); showTune(); e.currentTarget.blur(); };
showTune();
$('pause').onclick = e => { e.currentTarget.blur(); togglePause(); };
function togglePause() {
  paused = !paused;
  if (!paused) { $('screen').hidden = true; return; }
  screen(`<div class="panel"><h2>Paused</h2><p>The para can wait.${now.league ? ' Leaving now gives up this league match.' : ''}</p><div class="row"><button class="btn" data-act="go">Keep playing</button><button class="btn alt" data-act="leave">Leave match</button></div></div>`)
    .then(act => { paused = false; if (act === 'leave') quit(); });
}

/* ---------- screens ---------- */
let shown = 0;
function screen(html) {
  const s = $('screen'), mine = ++shown;
  s.innerHTML = html; s.hidden = false; s.scrollTop = 0;
  return new Promise(ok => {
    s.onclick = e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      unlock(); sfx.tick(); s.hidden = true; ok(b.dataset.act);
    };
    if (AUTO && !HOLD) setTimeout(() => { // nobody is playing, so press the first button
      if (shown !== mine || s.hidden) return;
      s.hidden = true;
      ok((query.has('quick') && s.querySelector('[data-act=quick]') || s.querySelector('[data-act]')).dataset.act);
    }, 1200 / SPEED);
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

// Commentary from the tea stall. One line for each thing that can happen, never the same line twice running.
const LINES = {
  start: ['খেলা শুরু! পুরো পাড়া আজ রাস্তায়।', 'চায়ের দোকান ফাঁকা, সবাই খেলা দেখছে!', 'আজকের ম্যাচ জমবে মনে হচ্ছে।'],
  six: ['ওরে বাবা! বল তো আকাশে উঠে গেল!', 'কী মারটাই না মারলো! সোজা ছক্কা!', 'এই বল খুঁজতে এখন রিকশা লাগবে!', 'ব্যাটে-বলে একদম খাপে খাপ!'],
  roof: ['বল গেল ছাদে! এখন কে আনবে?', 'ছাদের পানির ট্যাংকির পাশে পড়লো বল!', 'ছাদে যারা ছিল, তারাই ক্যাচ ধরার চেষ্টা করলো!'],
  four: ['মাটি কামড়ে চার! ফিল্ডার শুধু তাকিয়ে রইলো।', 'দারুণ শট! গলি ফাঁকা করে চার।', 'বল ছুটলো দাগের দিকে, কেউ ধরতে পারলো না।'],
  runs: ['দৌড়ে রান চুরি!', 'ভালো দৌড়, স্কোর এগোচ্ছে।', 'ফাঁকা জায়গায় ঠেলে রান নিয়ে নিলো।'],
  dot: ['সোজা ফিল্ডারের হাতে। রান নেই।', 'ডট বল। চাপ বাড়ছে।'],
  miss: ['ব্যাট আর বলের দেখাই হলো না!', 'হাওয়ায় ব্যাট ঘুরলো শুধু।', 'বল চলে গেল, ব্যাট ছুঁতেই পারলো না।'],
  bowled: ['বাঁশের স্টাম্প উড়ে গেল!', 'একদম স্টাম্পের গোড়ায়! আউট।', 'এই বলে কিছু করার ছিল না।'],
  caught: ['হাতে জমে গেল! ক্যাচ মিস হয়নি।', 'উঁচু করে মারতে গিয়ে ধরা!', 'সোজা ফিল্ডারের তালুতে!'],
  drop: ['হাত ফসকে গেল! জীবন পেল ব্যাটার।', 'আরে! এত সহজ ক্যাচ ফেলে দিলো!'],
  window: ['সর্বনাশ! খালার জানালা শেষ!', 'খালা আসছেন... সবাই পালা!', 'কাচের দাম কে দেবে এখন?'],
  last: ['শেষ ওভার! পুরো পাড়া দাঁড়িয়ে গেছে।', 'আর ছয় বল। এখনই সময়!'],
  won: ['জিতে গেছে! পাড়ায় আজ মিষ্টি বিতরণ হবে!', 'কী খেলাটাই না খেললো ছেলেরা!'],
  lost: ['আজ হলো না। কাল আবার দেখা হবে।', 'মন খারাপ কোরো না, পরের ম্যাচ আছে।'],
  cup: ['কাপ এখন আমাদের পাড়ায়! ঢোল বাজাও!', 'চ্যাম্পিয়ন! আজ রাতে পাড়ায় বিরিয়ানি!'],
};
let said = '', talkTimer = 0;
function say(kind, time = 3.2) {
  const list = LINES[kind].filter(l => l !== said);
  said = list[Math.floor(Math.random() * list.length)];
  $('talk').innerHTML = `<b>ধারাভাষ্য</b>${said}`;
  $('talk').hidden = false;
  talkTimer = time;
}
const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function hud(m) {
  const b = m.bat[m.striker];
  $('hud').hidden = false;
  $('hud').innerHTML = `<div class="tag">${now.title}</div><div class="score">${m.runs}/${m.out}<small>${b.name} ${b.runs} (${b.balls})</small></div>
    <div class="need">Need ${m.need} from ${many(m.ballsLeft, 'ball')}</div>
    <div class="balls">${Array.from({ length: 12 }, (_, i) => `<i class="n${m.log[i] ?? ''}">${m.log[i] ?? ''}</i>`).join('')}</div>`;
}

/* ---------- the match being played: who bowls, and under what sky ---------- */
let now = { title: '', rival: TEAMS[1], league: false, innings: null };
function setSky(name) {
  gl.toneMappingExposure = world.setSky(name).exposure;
  weather(name);
}

/* ---------- people on the pitch ---------- */
let cast = null;
function setCast(mine, theirs) {
  if (cast) [...cast.men, cast.bat, cast.partner].forEach(p => { scene.remove(p.root); p.dispose(); });
  const kit = (t, i) => ({ shirt: t.a, trim: t.b, number: i * 3 + 4, name: t.men[i], skin: SKIN[(i + t.name.length) % 5], style: (i + t.id.length) % 4, moustache: i === 1, build: [1, 1.09, 0.94, 1.12, 0.97][i], size: [1, 0.98, 1.03, 1.01, 0.95][i], belly: i === 3 ? 0.025 : 0 });
  // Whatever they had on at home: shorts or rolled-up trousers, sandals or bare feet.
  const below = i => ({ trousers: ['#2b3350', '#4a4038', '#26463c', '#3f5f86', '#1f2226'][i % 5], shorts: i % 2 === 0, feet: i % 3 === 1 ? 'sandal' : 'bare' });
  const men = FIELD.map((_, i) => new Person({ ...kit(theirs, i), ...below(i), cap: i === 3 ? theirs.a : undefined, beard: i === 3 }));
  const bat = new Batter({ ...kit(mine, 0), ...below(4) });
  const partner = new Batter({ ...kit(mine, 1), ...below(3) });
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
  const seed = Math.floor(Math.random() * 1e9), d = delivery(seed, now.rival), bowler = cast.men[0];
  places();
  cast.bat.wear(m.striker * 3 + 4, m.bat[m.striker].name); // the shirts of the two who are in
  cast.partner.wear(m.partner * 3 + 4, m.bat[m.partner].name);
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
      say('bowled');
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
    if (error !== null) say('miss', 2);
    await until(dt => { t += dt; others(dt, 'ready'); cast.bat.bating(dt, false); cast.partner.carry(dt, 'idle'); return t > d.tStumps + 1.1; });
    return { runs: 0 };
  }
  save.taught = true; keep();
  return hitBall(contact, seed, words[contact.quality]);
}
function cheerFielders() { cheering = 2; sfx.cheer(0.6); }

// Pose the fielding side from where the play has put them.
function fielders(play, dt) {
  const p = play.pos, o = play.outcome;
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
}
function follow(past) {
  past.unshift(ball.position.clone()); past.length = Math.min(past.length, 16);
  trail.forEach((m, i) => { m.visible = !!past[i]; if (past[i]) m.position.copy(past[i]); });
}

async function hitBall(hit, seed, word) {
  const start = { x: ball.position.x, y: ball.position.y, z: ball.position.z }, skill = now.rival.field || 1;
  const known = foresee(start, hit.vel, seed, skill), play = new Play(start, hit.vel, seed, skill);
  const again = ['six', 'caught', 'window'].includes(known.kind); // worth a replay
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
    follow(past);
    if (play.held >= 0) trail.forEach(m => m.visible = false);
    for (; seen < play.events.length; seen++) {
      const e = play.events[seen];
      if (e.kind === 'bounce') sfx.bounce();
      if (e.kind === 'wall') sfx.wall();
      if (e.kind === 'drop') { call('Dropped!', '', true, 1); say('drop'); }
      if (e.kind === 'glass') { sfx.glass(); world.smash(e.window); shatter(e.at, '#9fe0f2', 34, -Math.sign(e.at.x)); shake = 0.1; }
    }

    const o = play.outcome;
    if (o && !told) { told = true; info(''); announce(o); }
    if (o) after += dt;

    fielders(play, dt);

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
    return o && after > (o.kind === 'window' ? 2.8 : o.kind === 'runs' ? 0.9 : again ? 1.5 : 2.1) && legs >= runs;
  });
  info('');
  const o = play.outcome;
  if (again) await replay(start, hit.vel, seed, skill, o);
  if (o.kind === 'four' || o.kind === 'six') return { runs: o.runs, boundary: true };
  if (o.kind === 'runs') return { runs: o.runs };
  return { runs: 0, wicket: o.kind };
}

// The big moments again: slowly, and from beside the place where the ball ends up. A tap skips it.
async function replay(start, vel, seed, skill, o) {
  const scout = new Play(start, vel, seed, skill);
  while (!scout.outcome) scout.step();
  const end = scout.pos, T = scout.t, side = Math.sign(end.x) || 1, play = new Play(start, vel, seed, skill);
  let from = V(-side * 3.4, 1.9, end.z - 4.5); // a six over the line comes straight at the camera
  if (o.roof) from = V(-side * 4.4, end.y + 1.6, end.z - 6);
  if (o.kind === 'window') from = V(-side * 4.3, o.window.y + 0.3, o.window.z - 3.2);
  if (o.kind === 'caught') { const f = scout.men[o.by]; from = V(clamp(f.x + (f.x > 0 ? -4 : 4), -4.7, 4.7), 1.4, f.z - 1.4); }
  if (o.kind === 'window') world.fix(o.window);
  cast.bat.at(CREASE.x, CREASE.z, Math.PI / 2);
  cast.bat.swing = SWING_TIME;
  camera.zoom = 1.45; camera.updateProjectionMatrix();
  $('replay').hidden = false;
  sfx.swish();
  let acc = 0, seen = 0, after = 0, age = 0, skip = false;
  const past = [];
  onSwing = () => { if (age > 0.35) skip = true; };
  try {
    await until(dt => {
      const rate = play.t > T - 0.5 ? 0.3 : 1.3; // quick through the flight, slow for the ending
      acc += dt * rate;
      while (acc >= STEP) { play.step(); acc -= STEP; }
      ball.position.set(play.pos.x, play.pos.y, play.pos.z);
      follow(past);
      for (; seen < play.events.length; seen++) {
        const e = play.events[seen];
        if (e.kind === 'glass') { sfx.glass(); world.smash(e.window); shatter(e.at, '#9fe0f2', 34, -Math.sign(e.at.x)); }
      }
      fielders(play, dt * rate);
      cast.bat.bating(dt * rate, true);
      cast.partner.carry(dt, 'idle');
      view(from, ball.position, 14, !age);
      age += dt;
      if (play.outcome) after += dt;
      return skip || after > 1;
    });
  } finally {
    onSwing = null;
    $('replay').hidden = true;
    camera.zoom = 1; camera.updateProjectionMatrix();
    if (o.kind === 'window') world.smash(o.window);
    trail.forEach(m => m.visible = false);
  }
}

function announce(o) {
  if (o.kind === 'six') { call('ছক্কা!', o.roof ? 'Six! On the roof.' : 'Six! Over the line.'); say(o.roof ? 'roof' : 'six'); sfx.cheer(1.3); sfx.dhol(); cheering = 2.4; }
  if (o.kind === 'four') { call('চার!', 'Four along the ground.'); say('four'); sfx.cheer(1); cheering = 2; }
  if (o.kind === 'caught') { call('ক্যাচ আউট!', 'Caught.'); say('caught'); sfx.groan(); }
  if (o.kind === 'window') { call('জানালা ভাঙছে!', 'Out! Khala is keeping the ball.', false, 2.6); say('window'); setTimeout(sfx.groan, 350); }
  if (o.kind === 'runs') { call(o.runs ? many(o.runs, 'run') : 'No run', '', true, 1); say(o.runs ? 'runs' : 'dot', 2); }
}

/* ---------- match and menus ---------- */
// One chase. sky is the hour and weather, title goes on the scoreboard, league says leaving costs the match.
async function match(mine, theirs, { target, sky, title, league = false }) {
  const m = new Innings(mine.men, target);
  now = { title, rival: theirs, league, innings: m };
  if (!save.taught && !AUTO) await screen(HOW);
  cast.mode = '';
  world.setPlace(mine.id); // before the first ball, because the physics uses this street too
  setCast(mine, theirs);
  setSky(sky);
  setMood('match');
  world.mend();
  battingView();
  hud(m);
  $('pause').hidden = false;
  call(`Target ${target}`, `${theirs.name} made ${target - 1}. You have 12 balls.`, true, 2.4);
  say('start');
  sfx.bell();
  await until((s => dt => { others(dt, 'idle'); cast.bat.bating(dt, false); cast.partner.carry(dt, 'idle'); return (s -= dt) <= 0; })(2.3));
  while (m.state === 'play') {
    const was = m.striker, result = await playBall(m);
    m.add(result);
    hud(m);
    if (m.state === 'play') {
      if (result.wicket) call(`${m.bat[m.striker].name} is in`, `${m.bat[was].name} out for ${m.bat[was].runs}`, true, 1.1);
      else if (m.balls === 6) { call('Last over', `Need ${m.need} from 6 balls`, true, 1.3); say('last'); setMood('tense'); }
      await wait(0.6);
    }
  }
  $('pause').hidden = $('hud').hidden = true;
  setMood('menu');
  save.games++;
  return m;
}

const HOW = `<div class="panel"><h2>How to play</h2><div class="steps">
  <section><h3>1. Aim</h3>Hold and drag. Left or right turns the shot, up lifts it. The white dots show the path.</section>
  <section><h3>2. Swing</h3>The red ring shrinks. Let go when it meets the white ring.</section>
  <section><h3>3. Score</h3>A roof or the far chalk line in the air is 6. Along the ground to the line is 4.</section>
  <section><h3>4. Stay in</h3>Bowled, caught or a broken window is out. Four wickets and it is over.</section></div>
  <p>In the Para League you play the other three paras, and the top two meet in the final under the lamps. Lofted shots need better timing than ground shots. On a keyboard: <kbd>←</kbd> <kbd>→</kbd> turn, <kbd>↑</kbd> <kbd>↓</kbd> lift, <kbd>Space</kbd> swing.</p>
  <div class="row"><button class="btn" data-act="ok">Got it</button></div></div>`;

// next is what the main button says: league matches lead back to the table.
async function result(m, mine, theirs, next) {
  const won = m.state === 'won', tie = m.state === 'tie';
  if (won) { save.wins++; sfx.cheer(1.6); sfx.dhol(); } else if (!tie) sfx.groan();
  save.best = Math.max(save.best, m.runs); keep();
  cheering = won ? 5 : 0;
  if (!tie) say(won ? 'won' : 'lost', 5);
  places(); menuView();
  cast.mode = won ? 'won' : 'idle';
  const text = won ? `${mine.name} win with ${many(m.ballsLeft, 'ball')} left.` : tie ? 'Both teams made the same score.' : `${theirs.name} win by ${many(m.target - 1 - m.runs, 'run')}.`;
  const act = await screen(`<div class="panel"><h2>${won ? 'জিতে গেছি! You win' : tie ? 'It is a tie' : `${theirs.name} win`}</h2><p>${text} You made ${m.runs}/${m.out}, chasing ${m.target}.</p>
    <table><tr><th>Batting</th><th>R</th><th>B</th><th>4s</th><th>6s</th></tr>${m.bat.map((b, i) => `<tr><td>${b.name}<small>${b.how ? (b.how === 'window' ? 'broke a window' : b.how) : i < m.next ? 'not out' : 'did not bat'}</small></td><td><b>${b.runs}</b></td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td></tr>`).join('')}</table>
    <div class="row"><button class="btn" data-act="again">${next || (won ? 'Next match' : 'Try again')}</button>${next ? '' : '<button class="btn alt" data-act="menu">Menu</button>'}</div></div>`);
  cast.mode = 'idle';
  return act;
}

// Show a para's own street and shirts behind the menu.
function visit(t) {
  world.setPlace(t.id);
  setCast(t, TEAMS.find(o => o !== t));
}
async function pickPara(why) {
  const picked = screen(`<div class="panel pick"><h2>Pick your para</h2><p>${why} You play on your own street.</p><div class="teams">${TEAMS.map(t => `<button data-act="${t.id}" style="--a:${t.a};--b:${t.b}">${t.bn}<small>${t.name} · ${t.trait}</small></button>`).join('')}</div></div>`);
  let seen = save.team;
  for (const b of $('screen').querySelectorAll('[data-act]')) {
    b.onpointerenter = b.onfocus = () => { if (seen !== b.dataset.act) visit(team(seen = b.dataset.act)); };
  }
  // Build the other streets while the menu is open, so that looking from one to the next is quick.
  TEAMS.forEach((t, i) => setTimeout(() => world.prepare(t.id), 250 * (i + 1)));
  const id = await picked;
  save.team = id; keep();
  visit(team(id));
  return team(id);
}

async function quick() {
  const mine = await pickPara('Who are you batting for?'), rivals = TEAMS.filter(t => t !== mine);
  for (;;) {
    const theirs = rivals[save.wins % rivals.length];
    const m = await match(mine, theirs, { target: 14 + Math.min(6, save.wins) + Math.floor(Math.random() * 6), sky: Object.keys(HOURS)[save.games % 4], title: `Quick match · ${theirs.name}` });
    if (await result(m, mine, theirs) !== 'again') return;
  }
}

/* ---------- the Para League ---------- */
const SKY_OF = ['day', 'evening', 'rain', 'night']; // three group matches, then the final at night
const PLACE = ['1st', '2nd', '3rd', '4th'];
const CUP = `<svg class="cup" viewBox="0 0 64 64" aria-hidden="true"><path d="M18 8h28v14a14 14 0 0 1-28 0z" fill="#ffd23c" stroke="#1d1714" stroke-width="3"/><path d="M18 12H8c0 9 4 14 11 15M46 12h10c0 9-4 14-11 15" fill="none" stroke="#1d1714" stroke-width="3"/><path d="M28 36h8v9h-8z" fill="#ffd23c" stroke="#1d1714" stroke-width="3"/><path d="M19 45h26v10H19z" fill="#d3173a" stroke="#1d1714" stroke-width="3"/></svg>`;
const dot = t => `<i class="dot" style="background:${t.a};border-color:${t.b}"></i>`;
function standings(l) {
  const games = results(l), side = (id, runs, best) => `<span class="${best ? 'won' : ''}">${dot(team(id))}${team(id).name} ${runs}</span>`;
  return `<table class="lg"><tr><th>Para</th><th>P</th><th>W</th><th>L</th><th>T</th><th>+/−</th><th>Pts</th></tr>${table(l).map((r, i) => {
    const t = team(r.id), d = r.runs - r.against;
    return `<tr class="${r.id === l.me ? 'me' : ''}${i < 2 ? ' top' : ''}"><td>${dot(t)}${t.bn}<small>${t.name}</small></td><td>${r.played}</td><td>${r.won}</td><td>${r.lost}</td><td>${r.tied}</td><td>${d > 0 ? '+' : ''}${d}</td><td><b>${r.points}</b></td></tr>`;
  }).join('')}</table>${games.length ? `<ul class="games">${games.map(g => `<li><small>Round ${g.round + 1}</small>${side(g.a, g.as, g.as > g.bs)}${side(g.b, g.bs, g.bs > g.as)}</li>`).join('')}</ul>` : ''}`;
}

async function league() {
  for (;;) {
    lobby();
    let l = save.league, s = l && stage(l);
    if (!l || s.kind === 'over' || s.kind === 'out') {
      const mine = await pickPara('Three group matches, then the top two paras play the final. Who are you batting for?');
      l = save.league = newLeague(mine.id, Math.floor(Math.random() * 1e9)); keep();
      s = stage(l);
    }
    const mine = team(l.me), theirs = team(s.rival), final = s.kind === 'final', sky = SKY_OF[l.mine.length], goal = target(l, save.cups);
    const act = await screen(`<div class="panel"><h2>${final ? 'ফাইনাল! The final' : 'পাড়া লীগ'}</h2>
      <p>${final ? `${mine.name} finished ${PLACE[s.place - 1]}. Beat ${theirs.name} and the Para Cup is yours.` : `Match ${s.round + 1} of ${GROUP}. The top two paras go to the final.`}</p>
      <div class="next" style="--a:${theirs.a};--b:${theirs.b}"><small>${final ? 'Final' : 'Next match'} · ${HOURS[sky]}</small><b>${theirs.bn} <span>${theirs.name}</span></b><p><b>${theirs.trait}.</b> ${theirs.tip}</p></div>
      ${standings(l)}
      <div class="row"><button class="btn" data-act="play">Play match</button><button class="btn alt" data-act="menu">Menu</button><button class="btn alt" data-act="new">Start over</button></div></div>`);
    if (act === 'menu') return;
    if (act === 'new') {
      if (await screen(`<div class="panel"><h2>Start a new league?</h2><p>This league and its table will be lost.</p><div class="row"><button class="btn alt" data-act="no">Keep this league</button><button class="btn" data-act="yes">Start over</button></div></div>`) === 'yes') { save.league = null; keep(); }
      continue;
    }
    let m;
    try {
      m = await match(mine, theirs, { target: goal, sky, title: final ? `Final · ${theirs.name}` : `League ${s.round + 1}/${GROUP} · ${theirs.name}`, league: true });
    } catch (e) { // walking away from a league match is a defeat
      if (e instanceof Quit) { l.mine.push({ runs: Math.min(now.innings.runs, goal - 2), target: goal }); keep(); }
      throw e;
    }
    l.mine.push({ runs: m.runs, target: goal });
    const end = stage(l);
    if (end.kind === 'over' && end.champion === l.me) save.cups++;
    keep();
    await result(m, mine, theirs, end.kind === 'final' ? 'On to the final' : end.kind === 'group' ? 'League table' : 'See how it ended');
    if (end.kind === 'group' || end.kind === 'final') continue;

    // The league is over, one way or another.
    lobby();
    const champ = end.champion === l.me;
    if (champ) { cast.mode = 'won'; cheering = 7; confetti(); sfx.fanfare(); sfx.cheer(2); setTimeout(sfx.dhol, 1100); say('cup', 6); }
    const head = champ ? `${CUP}<h2>চ্যাম্পিয়ন! Para Cup winners</h2><p>${mine.name} beat ${theirs.name} in the final${end.level ? ' on league position, after the scores finished level' : ''}. Cups won: ${save.cups}.</p>`
      : end.kind === 'over' ? `<h2>Runners-up</h2><p>${theirs.name} take the Para Cup${end.level ? ' on league position, after the scores finished level' : ''}. So close.</p>`
      : `<h2>Out in the group stage</h2><p>${mine.name} finished ${PLACE[end.place - 1]}. ${end.finalists.map(id => team(id).name).join(' and ')} play the final.</p>`;
    if (await screen(`<div class="panel">${head}${standings(l)}<div class="row"><button class="btn" data-act="new">New league</button><button class="btn alt" data-act="menu">Menu</button></div></div>`) === 'menu') return;
  }
}

// Everybody back to their places behind a menu.
function lobby() {
  $('hud').hidden = $('pause').hidden = true;
  info(''); $('call').className = '';
  places(); menuView(); cast.mode = 'idle';
  setMood('menu');
}

async function main() {
  const mine = team(save.team) || TEAMS[0];
  setCast(mine, TEAMS.find(t => t !== mine));
  menuView(true);
  requestAnimationFrame(frame);
  for (;;) {
    try {
      lobby();
      const l = save.league, on = l && ['group', 'final'].includes(stage(l).kind);
      const record = [save.wins && `${many(save.wins, 'win')}, best score ${save.best}`, save.cups && many(save.cups, 'cup')].filter(Boolean).join(' · ') || 'two overs, one street';
      const act = await screen(`<div><h1>পাড়া<span>ক্রিকেট</span></h1><div class="sub">Para Cricket · ${record}</div><div class="row"><button class="btn" data-act="league">${on ? 'Continue league' : 'Para League'}</button><button class="btn alt" data-act="quick">Quick match</button><button class="btn alt" data-act="how">How to play</button></div></div>`);
      if (act === 'how') await screen(HOW);
      if (act === 'league') await league();
      if (act === 'quick') await quick();
    } catch (e) {
      if (!(e instanceof Quit)) throw e;
      onSwing = null; aiming = false; $('ring').hidden = true; slow = 1;
    }
  }
}

/* ---------- every frame ---------- */
const P = V(0, 0, 0);
function update(dt) {
  if (cheering > 0) cheering -= dt;
  if (callTimer > 0 && (callTimer -= dt) <= 0) $('call').classList.remove('on');
  if (talkTimer > 0 && (talkTimer -= dt) <= 0) $('talk').hidden = true;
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
    b.v.y -= G * dt * (b.float ?? 1); b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 9;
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
