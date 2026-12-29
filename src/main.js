import * as THREE from 'three';
import '@fontsource/baloo-da-2/500.css';
import '@fontsource/baloo-da-2/600.css';
import '@fontsource/baloo-da-2/700.css';
import '@fontsource/baloo-da-2/800.css';
import './style.css';
import { Innings } from './match.js';
import { delivery, shot, timing, foresee, Play, HIT_Z, STEP, SWING_TIME, G } from './physics.js';
import { BOWL_Z, STUMPS_Z, EDGE, FAR, KIND, OPEN, FIELD } from './street.js';
import { TEAMS, GROUP, homeOf, groundOf, fits, team, newLeague, results, table, stage, target } from './league.js';
import { sfx, unlock, mute, isMuted, music, hasMusic, setMood, weather } from './sound.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const query = new URLSearchParams(location.search);
const AUTO = query.has('auto');                         // plays by itself, for testing
const HOLD = query.has('hold');                         // with auto: bat by itself, but leave the menus to a person
const SPEED = clamp(+query.get('speed') || 1, 1, 20);   // runs faster, for testing

const SKIN = ['#8d5a3c', '#7a4a30', '#a06a48', '#6d422b', '#94603f'];
const HOURS = { day: ['Afternoon', 'বিকেল'], evening: ['Sunset', 'গোধূলি'], rain: ['Rain', 'বৃষ্টি'], night: ['Under the lamps', 'রাত, বাতির আলোয়'] };
const DAY = { dhanmondi: ['Misty dawn', 'কুয়াশার ভোর'], uttara: ['Autumn noon', 'শরতের দুপুর'] }; // what 'day' looks like on these grounds
const hourOf = (sky, id) => T(...(sky === 'day' && DAY[id] || HOURS[sky]));
// What each hour does to the game, and the colours of its button.
const MODES = {
  day: { a: '#ffe2a0', b: '#1d1714', tip: ['Good light and a dry ground. Nothing gets in the way.', 'পরিষ্কার আলো, শুকনো মাঠ। কোনো ঝামেলা নেই।'] },
  evening: { a: '#d9622b', b: '#fff6df', tip: ['A mother calls one batter home. He needs a four or a six within 2 balls to stay.', 'মা একজনকে বাসায় ডাকবে। ২ বলের মধ্যে চার বা ছক্কা মারলে থাকতে পারবে।'] },
  rain: { a: '#54697a', b: '#ffffff', tip: ['The ball skids on low and fast, ground shots stop short, and catches slip out.', 'বল নিচু হয়ে পিছলে আসে, মাটির শট থেমে যায়, ক্যাচও ফসকায়।'] },
  night: { a: '#141b3a', b: '#ffd98f', tip: ['The power goes out for 3 balls. In the dark they drop more catches.', 'লোডশেডিং হবে, ৩ বল অন্ধকারে। তখন ক্যাচ বেশি পড়ে।'] },
};
const OUTS = ['caught', 'window', 'water', 'street'];
const save = Object.assign({ wins: 0, best: 0, taught: false, cups: 0, games: 0, league: null, lang: 'bn' }, JSON.parse(localStorage.getItem('pc-save') || '{}'));
if (!fits(save.league)) save.league = null; // saved before there were five paras
const keep = () => localStorage.setItem('pc-save', JSON.stringify(save));

// Everything on screen is in one language at a time. T picks the words, N writes the numbers.
const T = (en, bn) => save.lang === 'en' ? en : bn;
const N = n => save.lang === 'en' ? String(n) : String(n).replace(/[0-9]/g, d => '০১২৩৪৫৬৭৮৯'[d]);
const nameOf = t => T(t.name, t.bn), menOf = t => T(t.men, t.bnMen);
const BALL = { fast: 'ফাস্ট বল', medium: 'মিডিয়াম পেস', slow: 'স্লোয়ার', off: 'অফ স্পিন', leg: 'লেগ স্পিন' };

// Bangla text is drawn onto signs and shirts, so the font has to be ready first.
await Promise.all([700, 800].map(w => document.fonts.load(`${w} 40px "Baloo Da 2"`, 'পাড়া Para 7'))).catch(() => {});
const { buildWorld } = await import('./world.js');
const { Person, Batter, Umpire } = await import('./people.js');
const { buildLife } = await import('./life.js');

const gl = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
gl.shadowMap.enabled = true;
gl.shadowMap.type = THREE.PCFShadowMap;
gl.toneMapping = THREE.NeutralToneMapping;
gl.toneMappingExposure = 0.95;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
const world = buildWorld(scene), life = buildLife(scene);
const go = id => { world.setPlace(id); life.enter(); };
go(homeOf(team(save.team) || TEAMS[0]));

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
// A dark shell seen only round the edge, so that the ball and the dots stand out against pale walls and road.
const INK = new THREE.MeshBasicMaterial({ color: '#1d1714', side: THREE.BackSide });
const edge = (m, k) => { const o = new THREE.Mesh(m.geometry, INK); o.scale.setScalar(k); m.add(o); };
edge(ball, 1.2);
scene.add(ball);
const spot = new THREE.Mesh(new THREE.CircleGeometry(0.14, 20), new THREE.MeshBasicMaterial({ color: '#ffd23c', transparent: true, opacity: 0.8 }));
spot.rotation.x = -Math.PI / 2;
scene.add(spot);
const dots = Array.from({ length: 13 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.036 + i * 0.005, 12, 9), new THREE.MeshBasicMaterial({ color: '#2fc4ff', toneMapped: false })); edge(m, 1.25); scene.add(m); return m; });
const trail = Array.from({ length: 16 }, (_, i) => { const m = new THREE.Mesh(ball.geometry, new THREE.MeshBasicMaterial({ color: '#ffb21a', transparent: true, depthWrite: false, toneMapped: false })); m.visible = false; scene.add(m); return m; });
let bits = [];
function confetti() {
  for (let i = 0; i < 110; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.14), new THREE.MeshBasicMaterial({ color: ['#e6194b', '#ffd400', '#00a86b', '#1b75d0', '#ff7a00', '#ffffff'][i % 6], side: THREE.DoubleSide }));
    m.position.set((Math.random() - 0.5) * 9, 3 + Math.random() * 5, 1 - Math.random() * 10);
    scene.add(m);
    bits.push({ m, v: V((Math.random() - 0.5) * 1.6, -0.6, (Math.random() - 0.5) * 1.6), life: 7, float: 0.1 });
  }
}
const puff = (() => {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 64;
  const k = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  k.addColorStop(0, 'rgba(255,255,255,.9)'); k.addColorStop(0.5, 'rgba(255,255,255,.35)'); k.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = k; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
let wet = false;
function dust(at, water = wet) { // a puff where the ball lands, or a small splash in the rain
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, color: water ? '#dfe9ee' : '#c9a981', transparent: true, depthWrite: false, opacity: 0.55 })), a = i * 0.7 + Math.random();
    m.position.set(at.x, 0.06, at.z);
    m.scale.setScalar(0.12);
    scene.add(m);
    bits.push({ m, v: V(Math.cos(a) * (0.3 + Math.random() * 0.6), 0.35 + Math.random() * 0.7, Math.sin(a) * (0.3 + Math.random() * 0.6)), life: 0.7, float: 0.06, puff: true });
  }
}
function splash(at) { const p = { x: at.x, y: 0.1, z: at.z }; for (let i = 0; i < 3; i++) dust(p, true); shatter(p, '#d8eef4', 22, 0.2); }
function fluff(at) { // kash seeds drifting off where the ball went in
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.11), new THREE.MeshBasicMaterial({ color: i % 3 ? '#ffffff' : '#f1e9d8', side: THREE.DoubleSide }));
    m.position.set(at.x + (Math.random() - 0.5) * 0.9, 1 + Math.random() * 1.2, at.z + (Math.random() - 0.5) * 0.9);
    scene.add(m);
    bits.push({ m, v: V((Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4), life: 2.6, float: 0.07 });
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
  $('mute').setAttribute('aria-label', off ? T('Turn sound on', 'শব্দ চালু করুন') : T('Turn sound off', 'শব্দ বন্ধ করুন'));
  $('mute').innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/>${off ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M15.5 9a4.5 4.5 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"/>'}</svg>`;
};
$('mute').onclick = e => { unlock(); mute(!isMuted()); showMute(); e.currentTarget.blur(); };
showMute();
const showTune = () => {
  const on = hasMusic();
  $('tune').setAttribute('aria-label', on ? T('Turn music off', 'গান বন্ধ করুন') : T('Turn music on', 'গান চালু করুন'));
  $('tune').innerHTML = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5" fill="currentColor"/><circle cx="16.5" cy="15.5" r="2.5" fill="currentColor"/>${on ? '' : '<path d="M4 4l16 16"/>'}</svg>`;
};
$('tune').onclick = e => { unlock(); music(!hasMusic()); showTune(); e.currentTarget.blur(); };
showTune();
$('pause').onclick = e => { e.currentTarget.blur(); togglePause(); };
function togglePause() {
  paused = !paused;
  if (!paused) { $('screen').hidden = true; return; }
  screen(`<div class="panel"><h2>${T('Paused', 'বিরতি')}</h2><p>${T('The para can wait.', 'পাড়া অপেক্ষা করবে।')}${now.league ? T(' Leaving now gives up this league match.', ' এখন বেরিয়ে গেলে লীগের এই ম্যাচ হার ধরা হবে।') : ''}</p><div class="row"><button class="btn" data-act="go">${T('Keep playing', 'খেলা চালান')}</button><button class="btn alt" data-act="leave">${T('Leave match', 'ম্যাচ ছাড়ুন')}</button></div></div>`)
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
const LINES_BN = {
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
  water: ['বল পানিতে! মাছেরা এখন ক্রিকেট খেলবে।', 'ঝপাং! বলটা গেল লেকে।'],
  street: ['বল গেল নিচের গলিতে! এখন সিঁড়ি ভেঙে আনতে হবে।', 'ছাদ পেরিয়ে বল রাস্তায়! রিকশাওয়ালা মামা, বলটা ধরেন!'],
  train: ['চলন্ত ট্রেনে বল! এই বল এখন মতিঝিল যাবে!', 'মেট্রোর গায়ে লাগলো! পুরো আট রান!'],
  boat: ['বল নৌকায়! মাঝি ভাই, বলটা ফেরত দেন!', 'নৌকার ওপর গিয়ে পড়লো! আট রান!'],
  rail: ['বল উঠে গেল মেট্রো লাইনের ওপর! ছক্কা!'],
  dark: ['কারেন্ট গেছে! মোবাইলের আলো জ্বালাও সবাই!', 'লোডশেডিং! তবু খেলা থামবে না।'],
  light: ['কারেন্ট আসছে! এ-এ-এ!'],
  dog: ['কুকুর বল নিয়ে দৌড় দিয়েছে! ধর ধর!', 'আরে, লালু বল নিয়ে গেল!'],
  kite: ['ভো-কাট্টা! ঘুড়িটা ধর!', 'কাটা ঘুড়ি নামছে! খেলা রেখে সবাই দৌড়!'],
  stay: ['আচ্ছা, এত ভালো খেললে থাক আরেকটু!', 'কী মারলি রে বাবা! ঠিক আছে, খেলা শেষ করে আয়।'],
  car: ['দাঁড়াও দাঁড়াও! গাড়ি আসছে, সবাই সরো!', 'খেলা বন্ধ! আগে গাড়িটা যাক।'],
  dadu: ['এই বয়সে আমিও এক হাতে ছক্কা মারতাম!', 'আস্তে খেলো বাবারা, আমি আগে পার হই।', 'আমাদের সময় বল ছিল কাপড়ের, তবু জিততাম!'],
  sigFour: ['চার! মাটি কামড়ে।', 'চার রান, লিখে রাখো!'],
  sigSix: ['ছক্কা! সাবাশ!', 'এই না হলে আমার পাড়ার ছেলে!'],
  sigOut: ['আউট! কোনো কথা হবে না।', 'আউট বাবা, ব্যাট রাখো।'],
  yes: ['আচ্ছা যাও, শেষবারের মতো আরেকটা সুযোগ দিলাম।', 'মুখটা দেখে মায়া হলো। খেলো আরেকবার!'],
  no: ['আউট মানে আউট! আমার চা ঠান্ডা হচ্ছে।', 'কোনো আরেকবার নেই! পরের জন আসো।'],
  on_street: ['মাথার ওপর মেট্রো! চলন্ত ট্রেনে বল লাগাতে পারলে ৮ রান।'],
  on_roof: ['ছাদে খেলা! পাশের ছাদে পড়লে ছক্কা, কিন্তু সোজা ছাদের বাইরে গেলে আউট।'],
  on_lake: ['ডান পাশে লেক! পানিতে পড়লে আউট, নৌকায় ফেলতে পারলে ৮ রান।'],
  on_kash: ['কাশবনে খেলা! বল ওখানে হারালে দৌড়ে রান নিন, সোজা দাগ পেরোলেই চার-ছক্কা।'],
  kash: ['বল ঢুকে গেল কাশবনে! খোঁজ, খোঁজ!', 'কাশফুলের ভেতর বল! এই ফাঁকে দৌড়াও!', 'ফিল্ডার কাশবনে, বল কোথায় কেউ জানে না!'],
  last: ['শেষ ওভার! পুরো পাড়া দাঁড়িয়ে গেছে।', 'আর ছয় বল। এখনই সময়!'],
  won: ['জিতে গেছে! পাড়ায় আজ মিষ্টি বিতরণ হবে!', 'কী খেলাটাই না খেললো ছেলেরা!'],
  lost: ['আজ হলো না। কাল আবার দেখা হবে।', 'মন খারাপ কোরো না, পরের ম্যাচ আছে।'],
  cup: ['কাপ এখন আমাদের পাড়ায়! ঢোল বাজাও!', 'চ্যাম্পিয়ন! আজ রাতে পাড়ায় বিরিয়ানি!'],
};
const LINES_EN = {
  start: ['Here we go! The whole para is out on the street.', 'The tea stall is empty, everyone is watching!', 'This one feels like a close match.'],
  six: ['Oh my word, that has gone into the sky!', 'What a hit! Straight over for six!', 'They will need a rickshaw to fetch that one!', 'Right off the middle of the bat!'],
  roof: ['It is on the roof! Who is going up to get it?', 'It has landed by the water tank!', 'The crowd on the roof tried to catch it!'],
  four: ['Along the ground for four! Nobody moved.', 'Lovely shot, straight through the gap for four.', 'Racing away to the line, no one will stop that.'],
  runs: ['A cheeky run!', 'Good running, the score ticks along.', 'Pushed into the gap and off they go.'],
  dot: ['Straight to the fielder. No run.', 'A dot ball. The pressure is building.'],
  miss: ['Bat and ball never met!', 'Only fresh air.', 'Past the bat and through.'],
  bowled: ['The bamboo stumps are flying!', 'Right at the base of the stumps. Gone!', 'Not much to be done about that one.'],
  caught: ['Safe hands! That is taken.', 'Went for the big one and picked out the fielder!', 'Straight down his throat!'],
  drop: ['Through the hands! The batter gets another life.', 'Oh no, that was an easy one!'],
  window: ['Disaster! There goes the window!', 'Khala is coming... everybody run!', 'Who is paying for that glass?'],
  water: ['In the water! The fish have a ball now.', 'Splash! That one is in the lake.'],
  street: ['Down into the lane! Somebody has to take the stairs.', 'Over the edge of the roof! Mama, catch that ball!'],
  train: ['It hit the moving train! That ball is off to Motijheel!', 'Off the side of the metro! Eight runs!'],
  boat: ['It has landed in the boat! Can we have our ball back?', 'Straight onto the boat! Eight runs!'],
  rail: ['It is up on the metro line! Six!'],
  dark: ['The power is out! Phone torches on, everybody!', 'Load shedding! The game goes on.'],
  light: ['The power is back!'],
  dog: ['The dog has run off with the ball! After him!', 'Hey, Lalu has got the ball!'],
  kite: ['A cut kite! Catch it!', 'Here comes a kite! Forget the cricket, run!'],
  stay: ['All right, play like that and you can stay a little longer!', 'What a shot! Fine, finish the match first.'],
  car: ['Stop, stop! Car coming, everybody move!', 'Hold the game! Let that one through first.'],
  dadu: ['At your age I hit sixes with one hand!', 'Gently, boys, let me get across first.', 'Our ball was made of rags, and we still won!'],
  sigFour: ['Four! Along the ground.', 'Four runs, write it down!'],
  sigSix: ['Six! Well played!', 'Now that is a boy from my para!'],
  sigOut: ['Out! Not a word.', 'Out, son. Put the bat down.'],
  yes: ['Oh, go on then. One last chance.', 'That face! All right, play it again.'],
  no: ['Out means out! My tea is getting cold.', 'No more chances! Next batter.'],
  on_street: ['The metro runs overhead! Hit a moving train for 8 runs.'],
  on_roof: ['A rooftop game! The roofs beside you are six, but straight over the edge is out.'],
  on_lake: ['The lake is on the right! In the water is out, on the boat is 8 runs.'],
  on_kash: ['Playing in the kash! Lose the ball in there and run. Only the straight line gives four or six.'],
  kash: ['It is lost in the kash! Search, search!', 'Into the white grass! Keep running!', 'The fielder is in there, and nobody can see the ball!'],
  last: ['Last over! The whole para is on its feet.', 'Six balls left. Now or never!'],
  won: ['They have done it! Sweets for the whole para!', 'What a game they played!'],
  lost: ['Not today. See you again tomorrow.', 'Chin up, there is always the next match.'],
  cup: ['The cup is coming to our para! Bring out the dhol!', 'Champions! Biryani for everyone tonight!'],
};
let said = '', talkTimer = 0;
const VOICES = { talk: ['Commentary', 'ধারাভাষ্য'], chacha: ['Chacha', 'চাচা'], mum: ['Mother', 'মা'], dadu: ['Dadu', 'দাদু'] };
function talk(text, time, who = 'talk') {
  $('talk').innerHTML = `<b>${T(...VOICES[who])}</b>${text}`;
  $('talk').hidden = false;
  talkTimer = time;
}
function say(kind, time = 3.2, who) {
  const all = T(LINES_EN, LINES_BN)[kind], list = all.length > 1 ? all.filter(l => l !== said) : all;
  said = list[Math.floor(Math.random() * list.length)];
  talk(said, time, who);
}
const WORDS = { ball: 'বল', run: 'রান', win: 'জয়', cup: 'কাপ' };
const many = (n, w) => T(`${n} ${w}${n === 1 ? '' : 's'}`, `${N(n)} ${WORDS[w]}`);
function hud(m) {
  const b = m.bat[m.striker];
  $('hud').hidden = false;
  const face = Math.sign(chacha.mood), feeling = [T('Chacha is cross', 'চাচার মেজাজ খারাপ'), T('Chacha is calm', 'চাচা শান্ত'), T('Chacha is pleased', 'চাচা খুশি')][face + 1];
  $('hud').innerHTML = `<svg class="mood" viewBox="0 0 24 24" role="img" aria-label="${feeling}"><circle cx="12" cy="12" r="11" fill="${['#ff6a5c', '#fff6df', '#ffd23c'][face + 1]}"/><circle cx="8" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/><path d="${['M7 17q5-5 10 0M5 6l5 2M19 6l-5 2', 'M7.5 16h9', 'M7 14.5q5 5.5 10 0'][face + 1]}" fill="none" stroke="#1d1714" stroke-width="1.8" stroke-linecap="round"/></svg><div class="tag">${now.title}</div><div class="score">${N(`${m.runs}/${m.out}`)}<small>${b.name} ${N(`${b.runs} (${b.balls})`)}</small></div>
    <div class="need">${T(`Need ${m.need} from ${many(m.ballsLeft, 'ball')}`, `${many(m.ballsLeft, 'ball')}ে চাই ${many(m.need, 'run')}`)}</div>
    <div class="balls">${Array.from({ length: 12 }, (_, i) => `<i class="n${m.log[i] ?? ''}${i === m.balls ? ' due' : ''}">${N(m.log[i] ?? '')}</i>`).join('')}</div>${now.mum ? `<div class="mum">${T(`${m.bat[now.mum.who].name}: ${many(now.mum.until - m.balls, 'ball')}, then home`, `${m.bat[now.mum.who].name}: আর ${many(now.mum.until - m.balls, 'ball')}, তারপর বাসা`)}</div>` : ''}`;
}

/* ---------- the match being played: who bowls, and under what sky ---------- */
// plan is what happens between the balls, mum is the batter being called home, lightsAt is the ball the power returns at.
let now = { title: '', rival: TEAMS[1], league: false, innings: null, plan: [], pleaded: false, mum: null, lightsAt: 0 };
let live = false, dark = false; // a ball is being played; the power is out
const pmrem = new THREE.PMREMGenerator(gl), envs = {};
function setSky(name) {
  name = world.skyFor(name);
  const p = world.setSky(name);
  scene.environment = envs[name] ??= pmrem.fromEquirectangular(p.map).texture; // glass, metal and shade take their colour from the sky
  scene.environmentIntensity = p.env ?? 0.45;
  gl.toneMappingExposure = p.exposure;
  weather(name);
  wet = name === 'rain';
  life.hour(name, p);
  chacha.umbrella.visible = wet;
  dark = false; ball.material.emissiveIntensity = 1;
}
function power(on) {
  dark = !on;
  world.power(on); sfx.power(on);
  ball.material.emissiveIntensity = on ? 1 : 3.5; // the ball still has to be seen
}

/* ---------- people on the pitch ---------- */
const chacha = new Umpire();
scene.add(chacha.at(-1.8, BOWL_Z - 1.4, 0).root); // behind the bowler's stumps
const temper = by => { chacha.mood = clamp(chacha.mood + by, -2, 2); };
let cast = null;
function setCast(mine, theirs) {
  if (cast) [...cast.men, cast.bat, cast.partner].forEach(p => { scene.remove(p.root); p.dispose(); });
  const kit = (t, i) => ({ shirt: t.a, trim: t.b, number: N(i * 3 + 4), name: menOf(t)[i], skin: SKIN[(i + t.name.length) % 5], style: (i + t.id.length) % 4, moustache: i === 1, build: [1, 1.09, 0.94, 1.12, 0.97][i], size: [1, 0.98, 1.03, 1.01, 0.95][i], belly: i === 3 ? 0.025 : 0 });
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
  life.clear();
  ball.visible = false;
  spot.visible = false;
  trail.forEach(t => t.visible = false);
  world.stumps.forEach(s => { s.rotation.set(0, 0, 0); s.position.y = 0; });
}
const rest = dt => { others(dt, 'idle'); cast.bat.bating(dt, false); cast.partner.carry(dt, 'idle'); };
const others = (dt, how, skip = -1) => { cast.men.forEach((p, i) => { if (i !== skip) p[how](dt); }); };

/* ---------- camera ---------- */
const eye = V(-2.5, 1.7, 3), look = V(0.6, 1.3, -8), eyeTo = eye.clone(), lookTo = look.clone();
let shake = 0, camSpeed = 4;
const view = (e, l, speed = 4, cut) => { eyeTo.copy(e); lookTo.copy(l); camSpeed = speed; if (cut) { eye.copy(e); look.copy(l); } };
const battingView = cut => view(V(0.55, 2.35, 4.4), V(0.05, 0.95, -9), 4, cut);
const menuView = cut => view(camera.aspect < 0.8 ? V(-0.9, 1.8, 4.6) : V(-2.6, 1.8, 4.7), camera.aspect < 0.8 ? V(-0.5, 2.6, -8) : V(-2.6, 1.7, -8), 3, cut);

/* ---------- one ball ---------- */
async function playBall(m) {
  const seed = Math.floor(Math.random() * 1e9), d = delivery(seed, { ...now.rival, wet }), bowler = cast.men[0];
  places();
  cast.bat.wear(N(m.striker * 3 + 4), m.bat[m.striker].name); // the shirts of the two who are in
  cast.partner.wear(N(m.partner * 3 + 4), m.bat[m.partner].name);
  battingView();
  aiming = true;
  info(save.taught ? T(`<b>${d.name}</b> coming up`, `আসছে <b>${BALL[d.type]}</b>`) : T('Hold and <b>drag to aim</b>, then <b>let go</b> when the red ring meets the white one', 'চেপে ধরে <b>টেনে নিশানা</b> করুন, লাল রিং সাদা রিংয়ে মিললে <b>ছেড়ে দিন</b>'));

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
  const past = [];
  try {
    await until(dt => {
      t += dt;
      if (AUTO && t >= planned) onSwing();
      const p = d.pos(t);
      ringAt = { x: hitAt.x, y: hitAt.y, scale: Math.max(0.5, 1 + 3 * (d.ideal - t)) };
      $('ring').hidden = error !== null;
      ball.position.set(p.x, p.y, p.z);
      if (t < 0.12) ball.position.lerp(from, 1 - t / 0.12);
      follow(past, 0.28);
      if (!bounced && t > d.tBounce) { bounced = true; sfx.bounce(); dust(pitch); }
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
  } finally { onSwing = null; aiming = false; $('ring').hidden = true; trail.forEach(m => m.visible = false); }
  spot.visible = false;
  info('');
  const words = { perfect: T('Perfect timing', 'নিখুঁত টাইমিং'), good: T('Good timing', 'ভালো টাইমিং'), poor: error < 0 ? T('Too early', 'একটু আগে') : T('Too late', 'একটু দেরিতে') };

  if (!contact) {
    const why = error === null ? T('No shot', 'ব্যাট চালানো হয়নি') : error < 0 ? T('Swung too early', 'আগেই ব্যাট চলেছে') : T('Swung too late', 'ব্যাট চলেছে দেরিতে');
    if (bowled) {
      sfx.stumps(); sfx.groan(); shake = 0.12;
      const fall = world.stumps.map((_, i) => [0.9 + Math.random() * 0.7, (i - 1) * 0.5]);
      const v = V(0.5, 1.5, 3);
      call(T('Bowled!', 'বোল্ড!'), why);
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
    call(T('Missed', 'মিস'), why, true, 1);
    if (error !== null) say('miss', 2);
    await until(dt => { t += dt; others(dt, 'ready'); cast.bat.bating(dt, false); cast.partner.carry(dt, 'idle'); return t > d.tStumps + 1.1; });
    return { runs: 0, missed: true };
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
    if (o && OUTS.includes(o.kind)) { man.face(0, 0, 0.1); man.cheer(dt); return; }
    if (play.seeking && play.held < 0 && i === play.chaser) { man.face(p.x + Math.sin(play.t * 4) * 1.5, p.z + Math.cos(play.t * 3) * 1.5, dt * 5); man.ready(dt); return; } // looking all round
    if (play.held === i) { man.face(0, 0, 0.2); man.hold(dt); return; }
    man.face(p.x, p.z, Math.min(1, dt * 10));
    if (f.running) man.run(dt, 5.4);
    else if (i === play.chaser && p.y > 1.3 && Math.hypot(p.x - f.x, p.z - f.z) < 5) { man.ready(dt); man.reach(man.armL, V(0.08, 1.75, 0.35)); man.reach(man.armR, V(-0.08, 1.75, 0.35)); }
    else man.ready(dt);
  });
}
// The trail behind the ball. strength is how bold it is: fainter while the ball is on its way to the bat.
function follow(past, strength = 0.5) {
  past.unshift(ball.position.clone()); past.length = Math.min(past.length, 16);
  trail.forEach((m, i) => {
    m.visible = !!past[i];
    if (!past[i]) return;
    m.position.copy(past[i]);
    m.scale.setScalar(ballSize(past[i]) * (1 - i / 18));
    m.material.opacity = strength * (1 - i / 16);
  });
}
const ballSize = at => clamp(eye.distanceTo(at) / 10, 1, 2.2); // drawn larger when far away, so it can be followed

async function hitBall(hit, seed, word) {
  const start = { x: ball.position.x, y: ball.position.y, z: ball.position.z };
  const how = { skill: (now.rival.field || 1) * (dark ? 0.72 : 1), wet, rider: world.rider() };
  const known = foresee(start, hit.vel, seed, how), play = new Play(start, hit.vel, seed, how);
  const again = ['six', 'bonus', ...OUTS].includes(known.kind); // worth a replay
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
    world.ride(how.rider, play.t); // the train and the boat keep time with the play
    ball.position.set(p.x, p.y, p.z);
    follow(past);
    if (play.held >= 0) trail.forEach(m => m.visible = false);
    for (; seen < play.events.length; seen++) {
      const e = play.events[seen];
      if (e.kind === 'bounce') { sfx.bounce(); if (e.at.y < 0.3) dust(e.at); }
      if (e.kind === 'wall') sfx.wall();
      if (e.kind === 'leaves') sfx.leaves();
      if (e.kind === 'splash') { sfx.splash(); splash(e.at); }
      if (e.kind === 'clang') { sfx.clang(); shake = 0.12; }
      if (e.kind === 'thud') sfx.thud();
      if (e.kind === 'kash') { sfx.rustle(); fluff(e.at); call(T('Lost in the kash!', 'কাশবনে বল!'), T('Run while they look for it', 'খুঁজতে খুঁজতে দৌড়ে নিন'), true, 1.6); say('kash'); }
      if (e.kind === 'drop') { call(T('Dropped!', 'ক্যাচ মিস!'), '', true, 1); say('drop'); }
      if (e.kind === 'glass') { sfx.glass(); world.smash(e.window); shatter(e.at, '#9fe0f2', 34, -Math.sign(e.at.x)); shake = 0.1; }
    }

    const o = play.outcome;
    if (o && !told) { told = true; info(''); announce(o); }
    if (o) after += dt;

    fielders(play, dt);

    // Batters: they run exactly as many as the play is worth
    const a = cast.bat, b = cast.partner, happy = o && ['four', 'six', 'bonus'].includes(o.kind);
    const legs = clamp((play.t - 0.35) / 1.55, 0, runs), A = -0.7, B = BOWL_Z + 1.1;
    if (runs && legs > 0 && legs < runs) {
      const leg = Math.floor(legs), k = legs - leg, there = leg % 2 ? 1 - k : k, way = leg % 2 ? 1 : -1;
      a.at(-1.25, A + (B - A) * there, way < 0 ? Math.PI : 0); a.carry(dt, 'run');
      b.at(1.3, B + (A - B) * there, way < 0 ? 0 : Math.PI); b.carry(dt, 'run');
    } else if (legs >= runs && runs) { a.carry(dt, 'idle'); b.carry(dt, 'idle'); }
    else if (o && OUTS.includes(o.kind)) { a.carry(dt, 'sad'); b.carry(dt, 'idle'); }
    else if (happy && after > 0.3) { a.carry(dt, 'cheer'); b.carry(dt, 'cheer'); }
    else { a.bating(dt, false); b.carry(dt, 'idle'); }

    const far = Math.hypot(p.x, p.z);
    const reach = OPEN ? 5 : 2.4; // how far the camera follows to the side
    view(V(clamp(p.x * 0.3, -reach, reach), 2.5 + Math.min(3, p.y * 0.25), 4.4 - Math.min(15, far * 0.36)), V(p.x, Math.max(0.8, p.y), Math.min(p.z, -5)), 5);
    if (o?.kind === 'window' && world.aunty && after > 0.7) {
      const q = world.aunty.root.position, s = Math.sign(q.x);
      view(V(q.x - s * 3.6, q.y + 1.3, q.z + 1.6), V(q.x, q.y + 1.15, q.z), 6);
    }
    return o && after > (o.kind === 'window' ? 2.8 : o.kind === 'runs' ? 0.9 : again ? 1.5 : 2.1) && legs >= runs;
  });
  info('');
  const o = play.outcome;
  if (again) await replay(start, hit.vel, seed, how, o);
  if (['four', 'six', 'bonus'].includes(o.kind)) return { runs: o.runs, boundary: true };
  if (o.kind === 'runs') return { runs: o.runs };
  return { runs: 0, wicket: o.kind };
}

// The big moments again: slowly, and from beside the place where the ball ends up. A tap skips it.
async function replay(start, vel, seed, how, o) {
  const scout = new Play(start, vel, seed, how);
  while (!scout.outcome) scout.step();
  const end = scout.pos, T = scout.t, side = Math.sign(end.x) || 1, play = new Play(start, vel, seed, how);
  let from = V(-side * 3.4, 1.9, end.z - 4.5); // a six over the line comes straight at the camera
  if (o.roof) from = V(-side * 4.4, end.y + 1.6, end.z - 6);
  if (o.kind === 'window') from = V(-side * 4.3, o.window.y + 0.3, o.window.z - 3.2);
  if (o.kind === 'caught') { const f = scout.men[o.by]; from = V(clamp(f.x + (f.x > 0 ? -4 : 4), 0.8 - EDGE, EDGE - 0.8), 1.4, f.z - 1.4); }
  if (o.on === 'train') from = V(-side * 3.2, 3, end.z + 11);
  if (o.on === 'boat') from = V(end.x - 6, 2.6, end.z + 4.5);
  if (o.kind === 'water') from = V(Math.min(end.x - 4, EDGE - 1), 1.7, end.z + 4);
  if (o.kind === 'street') from = Math.abs(end.x) > EDGE ? V(side * (EDGE - 2.6), 2, end.z + 3.5) : V(end.x * 0.5, 2.2, FAR + 6);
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
      world.ride(how.rider, play.t);
      ball.position.set(play.pos.x, play.pos.y, play.pos.z);
      follow(past);
      for (; seen < play.events.length; seen++) {
        const e = play.events[seen];
        if (e.kind === 'glass') { sfx.glass(); world.smash(e.window); shatter(e.at, '#9fe0f2', 34, -Math.sign(e.at.x)); }
        if (e.kind === 'splash') { sfx.splash(); splash(e.at); }
        if (e.kind === 'clang' || e.kind === 'thud') sfx[e.kind]();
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
  if (o.kind === 'six') { call(T('Six!', 'ছক্কা!'), o.rail ? T('On the metro line', 'মেট্রো লাইনের ওপর') : o.roof ? (KIND === 'lake' ? T('Over the trees', 'গাছের ওপারে') : T('On the roof', 'বল ছাদে')) : T('Over the line', 'সোজা দাগের বাইরে')); say(o.rail ? 'rail' : o.roof && KIND !== 'lake' ? 'roof' : 'six'); sfx.cheer(1.3); sfx.dhol(); cheering = 2.4; }
  if (o.kind === 'four') { call(T('Four!', 'চার!'), T('Along the ground', 'মাটি ঘেঁষে')); say('four'); sfx.cheer(1); cheering = 2; }
  if (o.kind === 'bonus') { call(T('Eight!', 'আট রান!'), o.on === 'train' ? T('Off a moving train', 'চলন্ত ট্রেনে লেগেছে') : T('Into the boat', 'সোজা নৌকায়')); say(o.on); sfx.cheer(1.7); sfx.dhol(); cheering = 3; }
  if (o.kind === 'water') { call(T('In the lake!', 'বল পানিতে!'), T('Out', 'আউট')); say('water'); sfx.groan(); }
  if (o.kind === 'street') { call(T('Off the roof!', 'ছাদের বাইরে!'), T('Out', 'আউট')); say('street'); sfx.groan(); }
  if (o.kind === 'caught') { call(T('Caught!', 'ক্যাচ আউট!')); say('caught'); sfx.groan(); }
  if (o.kind === 'window') { call(T('Broken window!', 'জানালা ভাঙছে!'), T('Out! Khala is keeping the ball.', 'আউট! বল খালার কাছে।'), false, 2.6); say('window'); setTimeout(sfx.groan, 350); }
  if (o.kind === 'runs') { call(o.runs ? many(o.runs, 'run') : T('No run', 'রান নেই'), o.lost ? T('The ball was in the kash', 'বল ছিল কাশবনে') : '', true, 1); if (!o.lost) say(o.runs ? 'runs' : 'dot', 2); }
}

/* ---------- between two balls ---------- */
// One short scene. step(dt, t) draws it, and a tap ends it early.
async function beat(seconds, step) {
  let t = 0, skip = false;
  onSwing = () => { if (t > 0.3) skip = true; };
  try { await until(dt => { t += dt; step(dt, t); return skip || t >= seconds; }); } finally { onSwing = null; chacha.busy = false; }
}
const onChacha = (kind, cut) => { const p = chacha.root.position; view(V(p.x + 0.75, 1.65, p.z + 3.4), V(p.x, kind === 'six' ? 1.6 : 1.42, p.z), 8, cut); };
async function signal(kind, words, time = 1.6) {
  places();
  say(words, time + 0.6, 'chacha');
  await beat(time, (dt, t) => { chacha.busy = true; chacha.signal(dt, kind, t); rest(dt); onChacha(kind, t === dt); });
}
// Once a match a batter who is out may beg for one more ball. Chacha's mood decides.
async function plea() {
  if (now.pleaded || AUTO) return false;
  const box = $('plea');
  box.innerHTML = `<button class="btn">${T('Chacha, one more!', 'চাচা, আরেকবার!')}</button>`;
  box.hidden = false;
  let asked = false, left = 3, t = 1;
  box.firstChild.onclick = () => { unlock(); sfx.tick(); asked = true; };
  onSwing = () => { left = 0; };
  try { await until(dt => { chacha.busy = true; chacha.signal(dt, 'out', t += dt); rest(dt); return asked || (left -= dt) <= 0; }); } finally { box.hidden = true; onSwing = null; chacha.busy = false; }
  if (!asked) return false;
  now.pleaded = true;
  const yes = chacha.mood > 0 || (chacha.mood === 0 && Math.random() < 0.5);
  await signal(yes ? 'yes' : 'no', yes ? 'yes' : 'no', 2.1);
  temper(-1); // he does not like being asked
  return yes;
}

// Something comes through and everybody has to make way.
async function traffic(kind) {
  places();
  const v = life.traffic(kind), LANE = 1.9, from = 9 - v.speed * 4.7, folk = [...cast.men, cast.partner];
  const to = folk.map(({ root: { position: { x } } }) => Math.abs(x - LANE) < 1.6 ? (x < LANE ? 0.1 : LANE + 1.75) : x);
  let horn = false;
  say('car', 3.2, 'chacha'); sfx.whistle(); sfx.engine(kind);
  await beat(4.8, (dt, t) => {
    const z = from + v.speed * t;
    life.drive(v, LANE, z, dt);
    if (!horn && t > 1.4) { horn = true; sfx.horn(kind); }
    folk.forEach((p, i) => {
      const d = to[i] - p.root.position.x, how = Math.abs(d) > 0.03 ? 'run' : 'idle';
      p.root.position.x += Math.sign(d) * Math.min(Math.abs(d), dt * 2.6);
      if (p === cast.partner) p.carry(dt, how); else p[how](dt, 3);
    });
    cast.bat.bating(dt, false);
    chacha.busy = true; chacha.signal(dt, 'stop', t);
    if (t < 1.2) onChacha('stop', t === dt); else view(V(-2.6, 1.7, 3.6), V(1.3, 1, Math.min(z, -2)), 5, t - dt < 1.2);
  });
}
async function dog() {
  places();
  const path = [[0.2, -9], [2.7, -15], [0.9, -20], [2.3, -6], [2.6, 8]], hunt = [cast.men[1], cast.men[2]], d = life.dog, p = d.root.position, pace = 7.6;
  p.set(0.4 - EDGE, 0, -4); d.root.visible = true;
  ball.position.set(0.2, 0.06, -9); ball.visible = true;
  let leg = 0;
  say('dog', 3.6); sfx.bark();
  await beat(6 + EDGE * 0.06, (dt, t) => {
    if (leg < path.length) {
      const dx = path[leg][0] - p.x, dz = path[leg][1] - p.z, far = Math.hypot(dx, dz), step = Math.min(far, pace * dt);
      if (far > 0.01) { d.root.rotation.y = Math.atan2(dx, dz); p.x += dx / far * step; p.z += dz / far * step; }
      if (far <= pace * dt) { leg++; if (leg === 1 || leg === 4) sfx.bark(); }
    }
    d.run(dt, pace);
    if (leg) ball.position.copy(d.mouth());
    cast.men.forEach(m => {
      if (!leg || !hunt.includes(m)) { m.idle(dt); return; }
      const q = m.root.position, far = Math.hypot(p.x - q.x, p.z - q.z);
      m.face(p.x, p.z, Math.min(1, dt * 8)); m.run(dt, 5.5);
      if (far > 1.6) { q.x += (p.x - q.x) / far * 5.4 * dt; q.z += (p.z - q.z) / far * 5.4 * dt; }
    });
    cast.bat.bating(dt, false); cast.partner.carry(dt, 'idle');
    view(V(-1.9, 2.1, 3.6), V(p.x, 0.7, Math.min(p.z, -3)), 5, t === dt);
  });
  places();
  call(T('Another ball', 'আরেকটা বল'), T('Lalu keeps the old one', 'আগেরটা লালুর'), true, 1.2);
}
async function dadu() {
  places();
  say('dadu', 5, 'dadu');
  await beat(5.6, (dt, t) => { const x = -2.9 + t * 1.05; rest(dt); life.stroll(x, -5.4, Math.PI / 2, dt); view(V(0.5, 1.75, -0.9), V(x * 0.8, 1.2, -5.4), 5, t === dt); });
}
async function kite() {
  places();
  const k = life.kite; k.visible = true;
  say('kite', 4); sfx.cheer(0.8);
  await beat(5.4, (dt, t) => {
    const s = Math.sin(t * 2.2), at = k.position.set(-3.4 + t * 0.7 + s * 1.2, Math.max(2.15, 11 - t * 2.1), -17 + t * 1.9);
    k.rotation.set(-0.25, s * 0.4, Math.cos(t * 2.2) * 0.55);
    cast.men.forEach((m, i) => { // the whole fielding side forgets the cricket
      const q = m.root.position, a = i * 1.257, dx = at.x + Math.cos(a) * 0.9 - q.x, dz = at.z + Math.sin(a) * 0.9 - q.z, far = Math.hypot(dx, dz);
      m.face(at.x, at.z, Math.min(1, dt * 8));
      if (far > 0.25) { const step = Math.min(far, 4.6 * dt); q.x += dx / far * step; q.z += dz / far * step; m.run(dt, 4.6); } else m.cheer(dt);
    });
    cast.bat.bating(dt, false); cast.partner.carry(dt, 'idle');
    view(V(-0.5, 2, 3.4), V(at.x, Math.max(1.4, at.y - 0.6), at.z), 5, t === dt);
  });
}
// Evening: the striker is wanted at home, unless he can win his mother over.
async function mother(m) {
  const who = m.striker, name = m.bat[who].name;
  if (!m.canRetire(who)) return;
  now.mum = { who, until: m.balls + 2 };
  places(); hud(m); sfx.mother();
  talk(T(`${name}! It is getting dark, come home!`, `${name}! সন্ধ্যা হয়ে গেছে, বাসায় আয়!`), 3.4, 'mum');
  call(T(`${name} is wanted at home`, `${name}কে মা ডাকছে`), T('A four or a six in the next 2 balls lets him stay', '২ বলের মধ্যে চার বা ছক্কা মারলে থাকতে পারবে'), true, 3);
  await beat(3.2, (dt, t) => {
    rest(dt);
    if (!world.aunty) return battingView(t === dt);
    const q = world.aunty.root.position, s = Math.sign(q.x);
    view(V(q.x - s * 3.4, q.y + 1.3, q.z + 1.8), V(q.x, q.y + 1.15, q.z), 6, t === dt);
  });
}
// After each ball: does the batter being called stay, go, or is he out already?
async function curfew(m, was, boundary) {
  const { who, until: last } = now.mum;
  if (m.bat[who].how) now.mum = null;
  else if (boundary && was === who) { now.mum = null; say('stay', 3.2, 'mum'); call(T('He can stay!', 'থাকতে পারবে!'), '', true, 1.2); }
  else if (m.balls >= last) {
    now.mum = null;
    if (m.canRetire(who)) {
      m.retire(who);
      sfx.mother();
      call(T(`${m.bat[who].name} goes home`, `${m.bat[who].name} বাসায় গেল`), T(`${m.bat[m.next - 1].name} is in`, `নামছে ${m.bat[m.next - 1].name}`), true, 1.5);
      hud(m);
      return wait(1.3);
    }
  }
  hud(m);
}
// Night: the power goes, and on a street a vehicle comes through the dark.
async function blackout(m) {
  power(false);
  now.lightsAt = m.balls + 3;
  call(T('Power cut!', 'কারেন্ট গেছে!'), T('3 balls in the dark', '৩ বল অন্ধকারে'), true, 1.6);
  say('dark'); sfx.groan();
  await wait(1.5);
  if (KIND === 'street') await traffic(pickOf(['car', 'cng', 'bike']));
}
const pickOf = list => list[Math.floor(Math.random() * list.length)];
const SCENES = { dog, dadu, kite, mother, blackout, car: () => traffic('car'), cng: () => traffic('cng'), bike: () => traffic('bike'), rickshaw: () => traffic('rickshaw') };
const PASSING = { street: ['car', 'cng', 'rickshaw', 'bike', 'dog', 'dadu'], roof: ['kite', 'kite', 'dadu'], lake: ['bike', 'dog', 'dadu'], kash: ['bike', 'dog', 'dadu', 'kite'] };
// At most one scene in each over. after is how many balls have been bowled by then.
function planScenes(sky) {
  const plan = [0, 6].map(over => ({ after: over + 1 + Math.floor(Math.random() * 3), kind: Math.random() < 0.8 ? pickOf(PASSING[KIND]) : '' }));
  if (sky === 'evening') pickOf(plan).kind = 'mother';
  if (sky === 'night') pickOf(plan).kind = 'blackout';
  return plan.filter(p => p.kind);
}

/* ---------- match and menus ---------- */
// One chase. sky is the hour and weather, title goes on the scoreboard, league says leaving costs the match.
async function match(mine, theirs, { target, sky, title, ground = homeOf(mine), league = false }) {
  const m = new Innings(menOf(mine), target);
  chacha.mood = 0;
  if (!save.taught && !AUTO) await screen(HOW());
  cast.mode = '';
  go(ground); // before the first ball, because the physics uses this ground too
  now = { title, rival: theirs, league, innings: m, plan: planScenes(sky), pleaded: false, mum: null, lightsAt: 0 };
  setCast(mine, theirs);
  setSky(sky);
  setMood('match');
  world.mend();
  battingView();
  hud(m);
  $('pause').hidden = false;
  call(T(`Target ${target}`, `টার্গেট ${N(target)}`), T(`${theirs.name} made ${target - 1}. You have 12 balls.`, `${theirs.bn} করেছে ${N(target - 1)}। আপনার হাতে ১২ বল।`), true, 2.4);
  say(`on_${KIND}`, 5);
  sfx.bell();
  await until((s => dt => { rest(dt); return (s -= dt) <= 0; })(2.3));
  while (m.state === 'play') {
    if (dark && m.balls >= now.lightsAt) { power(true); call(T('The power is back!', 'কারেন্ট আসছে!'), '', true, 1); say('light', 2); sfx.cheer(0.8); cheering = 1.4; await wait(0.9); }
    const was = m.striker;
    live = true;
    const result = await playBall(m);
    live = false;
    if (result.wicket) {
      if (result.wicket === 'window') temper(-2);
      await signal('out', 'sigOut', 2);
      if (await plea()) { hud(m); battingView(true); call(T('Play it again', 'আবার খেলুন'), T('That ball does not count', 'ওই বলটা ধরা হলো না'), true, 1.3); await wait(0.8); continue; }
    }
    if (result.boundary) temper(1);
    if (result.missed) temper(-1);
    m.add(result);
    hud(m);
    if (result.boundary) await signal(result.runs === 4 ? 'four' : 'six', result.runs === 4 ? 'sigFour' : 'sigSix');
    battingView(true);
    if (now.mum) await curfew(m, was, result.boundary);
    if (m.state === 'play') {
      if (result.wicket) call(T(`${m.bat[m.striker].name} is in`, `নামছে ${m.bat[m.striker].name}`), T(`${m.bat[was].name} out for ${m.bat[was].runs}`, `${m.bat[was].name} আউট, ${N(m.bat[was].runs)} রান`), true, 1.1);
      else if (m.balls === 6) { call(T('Last over', 'শেষ ওভার'), T(`Need ${m.need} from 6 balls`, `৬ বলে চাই ${N(m.need)} রান`), true, 1.3); say('last'); setMood('tense'); }
      await wait(0.6);
      const next = now.plan.find(p => !p.done && p.after <= m.balls);
      if (next) { next.done = true; await SCENES[next.kind](m); places(); battingView(true); }
    }
  }
  if (dark) power(true);
  $('pause').hidden = $('hud').hidden = true;
  setMood('menu');
  save.games++;
  return m;
}

const GROUNDS = {
  mirpur: ['The metro runs over the street. Hitting a moving train is 8.', 'রাস্তার ওপর মেট্রো। চলন্ত ট্রেনে বল লাগলে ৮।'],
  puran: ['On a rooftop. The roofs at the sides are 6, the front wall is 4, and over the edge is out.', 'ছাদে খেলা। পাশের ছাদে পড়লে ৬, সামনের দেয়ালে লাগলে ৪, ছাদের বাইরে গেলে আউট।'],
  dhanmondi: ['Beside the lake. In the water is out, on the boat is 8.', 'লেকের পাড়ে। পানিতে পড়লে আউট, নৌকায় পড়লে ৮।'],
  uttara: ['An open field. Run while they look for a ball lost in the kash. Only the far line gives 4 or 6.', 'খোলা মাঠ। কাশবনে বল হারালে দৌড়ে রান নিন। শুধু সামনের দাগে ৪ বা ৬।'],
};
const HOW = () => `<div class="panel"><h2>${T('How to play', 'কীভাবে খেলবেন')}</h2><div class="steps">${T([
  ['Aim', 'Hold and drag. Left or right turns the shot, up lifts it. The blue dots show the path.'],
  ['Swing', 'The red ring shrinks. Let go when it meets the white ring.'],
  ['Score', 'A roof or the far chalk line in the air is 6. Along the ground to the line is 4.'],
  ['Stay in', 'Bowled, caught or a broken window is out. Four wickets and it is over.'],
], [
  ['নিশানা', 'চেপে ধরে টানুন। ডানে-বাঁয়ে টানলে শট ঘোরে, ওপরে টানলে বল উঠবে। নীল ফোঁটায় বলের পথ দেখা যায়।'],
  ['ব্যাট চালান', 'লাল রিং ছোট হতে থাকে। সাদা রিংয়ের সমান হলেই ছেড়ে দিন।'],
  ['রান', 'উড়ে ছাদে বা দূরের চকের দাগ পেরোলে ৬। মাটি ঘেঁষে দাগ পেরোলে ৪।'],
  ['টিকে থাকুন', 'বোল্ড, ক্যাচ বা জানালা ভাঙলে আউট। চার উইকেট গেলে খেলা শেষ।'],
]).map(([head, text], i) => `<section><h3>${N(i + 1)}. ${head}</h3>${text}</section>`).join('')}</div>
  <ul class="grounds">${TEAMS.filter(t => !t.ground).map(t => `<li>${dot(t)}<b>${nameOf(t)}</b> ${T(...GROUNDS[t.id])}</li>`).join('')}</ul>
  <p>${T('Chacha is the umpire. Fours and sixes please him; misses and broken windows do not. Once a match, when you are out, you can ask him for one more ball. His face on the scoreboard shows his mood. A tap skips his signals, the replays and whoever passes between the balls.', 'আম্পায়ার চাচা। চার-ছক্কায় তিনি খুশি, মিস করলে বা জানালা ভাঙলে মেজাজ খারাপ। আউট হলে ম্যাচে একবার বলতে পারবেন “চাচা, আরেকবার!” স্কোরবোর্ডের মুখটা দেখে বুঝবেন মন কেমন। চাচার সিগন্যাল, রিপ্লে আর দুই বলের মাঝের ঘটনা ট্যাপ করলে বাদ যায়।')}
  ${T('On a keyboard:', 'কিবোর্ডে:')} <kbd>←</kbd> <kbd>→</kbd> ${T('turn', 'দিক')}, <kbd>↑</kbd> <kbd>↓</kbd> ${T('lift', 'উচ্চতা')}, <kbd>Space</kbd> ${T('swing', 'ব্যাট')}${T('.', '।')}</p>
  <div class="row"><button class="btn" data-act="ok">${T('Got it', 'বুঝেছি')}</button></div></div>`;

// next is what the main button says: league matches lead back to the table.
async function result(m, mine, theirs, next) {
  const won = m.state === 'won', tie = m.state === 'tie';
  if (won) { save.wins++; sfx.cheer(1.6); sfx.dhol(); } else if (!tie) sfx.groan();
  save.best = Math.max(save.best, m.runs); keep();
  cheering = won ? 5 : 0;
  if (!tie) say(won ? 'won' : 'lost', 5);
  places(); menuView();
  cast.mode = won ? 'won' : 'idle';
  const text = won ? T(`${mine.name} win with ${many(m.ballsLeft, 'ball')} left.`, `${many(m.ballsLeft, 'ball')} হাতে রেখে ${mine.bn} জিতেছে।`) : tie ? T('Both teams made the same score.', 'দুই দলের রান সমান।') : T(`${theirs.name} win by ${many(m.target - 1 - m.runs, 'run')}.`, `${theirs.bn} ${many(m.target - 1 - m.runs, 'run')}ে জিতেছে।`);
  const HOWOUT = { bowled: T('bowled', 'বোল্ড'), caught: T('caught', 'ক্যাচ'), window: T('broke a window', 'জানালা ভেঙেছে'), water: T('in the lake', 'পানিতে'), street: T('off the roof', 'ছাদের বাইরে'), home: T('called home', 'মা ডেকেছে') };
  const act = await screen(`<div class="panel"><h2>${won ? T('You win!', 'জিতে গেছি!') : tie ? T('It is a tie', 'ম্যাচ টাই') : T(`${theirs.name} win`, `${theirs.bn} জিতেছে`)}</h2><p>${text} ${T(`You made ${m.runs}/${m.out}, chasing ${m.target}.`, `আপনার রান ${N(`${m.runs}/${m.out}`)}, টার্গেট ছিল ${N(m.target)}।`)}</p>
    <table><tr><th>${T('Batting', 'ব্যাটিং')}</th><th>${T('R', 'রান')}</th><th>${T('B', 'বল')}</th><th>${T('4s', '৪')}</th><th>${T('6s', '৬')}</th></tr>${m.bat.map((b, i) => `<tr><td>${b.name}<small>${b.how ? HOWOUT[b.how] : i < m.next ? T('not out', 'অপরাজিত') : T('did not bat', 'নামেনি')}</small></td><td><b>${N(b.runs)}</b></td><td>${N(b.balls)}</td><td>${N(b.fours)}</td><td>${N(b.sixes)}</td></tr>`).join('')}</table>
    <div class="row"><button class="btn" data-act="again">${next || (won ? T('Next match', 'পরের ম্যাচ') : T('Try again', 'আবার খেলুন'))}</button>${next ? '' : `<button class="btn alt" data-act="menu">${T('Menu', 'মেনু')}</button>`}</div></div>`);
  cast.mode = 'idle';
  return act;
}

// Show a para's own street and shirts behind the menu.
function visit(t) {
  go(homeOf(t));
  setCast(t, TEAMS.find(o => o !== t));
  setSky('menu');
}
async function pickPara(why, where = T('You play on your own ground.', 'খেলা হবে নিজের পাড়ায়।')) {
  const picked = screen(`<div class="panel pick"><h2>${T('Pick your para', 'পাড়া বেছে নিন')}</h2><p>${why} ${where}</p><div class="teams" style="display:flex;flex-wrap:wrap">${TEAMS.map(t => `<button data-act="${t.id}" style="flex:1 1 max(30%,130px);--a:${t.a};--b:${t.b}">${nameOf(t)}<small>${T(t.trait, t.bnTrait)}</small></button>`).join('')}</div></div>`);
  let seen = save.team;
  for (const b of $('screen').querySelectorAll('[data-act]')) {
    b.onpointerenter = b.onfocus = () => { if (seen !== b.dataset.act) visit(team(seen = b.dataset.act)); };
  }
  // Build the other streets while the menu is open, so that looking from one to the next is quick.
  TEAMS.forEach((t, i) => setTimeout(() => world.prepare(homeOf(t)), 250 * (i + 1)));
  const id = await picked;
  save.team = id; keep();
  visit(team(id));
  return team(id);
}

// The hour of the match. The one that suits this ground best comes first.
async function pickMode(mine) {
  if (AUTO) return Object.keys(HOURS)[save.games % 4];
  const own = { mirpur: 'night', puran: 'evening' }[homeOf(mine)] || 'day', order = [own, ...Object.keys(MODES).filter(k => k !== own)];
  lobby(); setSky(own);
  const picked = screen(`<div class="panel pick"><h2>${T('When do you play?', 'কখন খেলবেন?')}</h2><p>${T(`${mine.name} is at its best in the first one.`, `${mine.bn} সবচেয়ে জমে প্রথমটায়।`)}</p><div class="teams modes">${order.map(k => `<button data-act="${k}" style="--a:${MODES[k].a};--b:${MODES[k].b}">${hourOf(k, homeOf(mine))}<small>${T(...MODES[k].tip)}</small></button>`).join('')}</div></div>`);
  let seen = own;
  for (const b of $('screen').querySelectorAll('[data-act]')) b.onpointerenter = b.onfocus = () => { if (seen !== b.dataset.act) setSky(seen = b.dataset.act); };
  return picked;
}
async function quick() {
  const mine = await pickPara(T('Who are you batting for?', 'কোন পাড়ার হয়ে ব্যাট করবেন?')), rivals = TEAMS.filter(t => t !== mine);
  for (;;) {
    const theirs = rivals[save.wins % rivals.length], sky = await pickMode(mine);
    const m = await match(mine, theirs, { target: 14 + Math.min(6, save.wins) + Math.floor(Math.random() * 6), sky, title: T(`Quick match · ${theirs.name}`, `এক ম্যাচ · ${theirs.bn}`) });
    if (await result(m, mine, theirs) !== 'again') return;
  }
}

/* ---------- the Para League ---------- */
const SKY_OF = ['day', 'evening', 'rain', 'day', 'night']; // four group matches, then the final at night
const place = n => T(['1st', '2nd', '3rd', '4th', '5th'], ['প্রথম', 'দ্বিতীয়', 'তৃতীয়', 'চতুর্থ', 'পঞ্চম'])[n - 1];
const CUP = `<svg class="cup" viewBox="0 0 64 64" aria-hidden="true"><path d="M18 8h28v14a14 14 0 0 1-28 0z" fill="#ffd23c" stroke="#1d1714" stroke-width="3"/><path d="M18 12H8c0 9 4 14 11 15M46 12h10c0 9-4 14-11 15" fill="none" stroke="#1d1714" stroke-width="3"/><path d="M28 36h8v9h-8z" fill="#ffd23c" stroke="#1d1714" stroke-width="3"/><path d="M19 45h26v10H19z" fill="#d3173a" stroke="#1d1714" stroke-width="3"/></svg>`;
const dot = t => `<i class="dot" style="background:${t.a};border-color:${t.b}"></i>`;
function standings(l) {
  const games = results(l), side = (id, runs, best) => `<span class="${best ? 'won' : ''}">${dot(team(id))}${nameOf(team(id))} ${N(runs)}</span>`;
  return `<table class="lg"><tr>${T(['Para', 'P', 'W', 'L', 'T', '+/−', 'Pts'], ['পাড়া', 'ম্যাচ', 'জয়', 'হার', 'টাই', '+/−', 'পয়েন্ট']).map(h => `<th>${h}</th>`).join('')}</tr>${table(l).map((r, i) => {
    const t = team(r.id), d = r.runs - r.against;
    return `<tr class="${r.id === l.me ? 'me' : ''}${i < 2 ? ' top' : ''}"><td>${dot(t)}${nameOf(t)}</td>${[r.played, r.won, r.lost, r.tied, (d > 0 ? '+' : '') + d].map(v => `<td>${N(v)}</td>`).join('')}<td><b>${N(r.points)}</b></td></tr>`;
  }).join('')}</table>${games.length ? `<ul class="games">${games.map(g => `<li><small>${T('Round', 'রাউন্ড')} ${N(g.round + 1)}</small>${side(g.a, g.as, g.as > g.bs)}${side(g.b, g.bs, g.bs > g.as)}</li>`).join('')}</ul>` : ''}`;
}

async function league() {
  for (;;) {
    lobby();
    let l = save.league, s = l && stage(l);
    if (!l || s.kind === 'over' || s.kind === 'out') {
      const mine = await pickPara(T('Four group matches, home and away in turn, then the top two paras play the final.', 'চারটি গ্রুপ ম্যাচ, একবার নিজের মাঠে, একবার প্রতিপক্ষের মাঠে। তারপর সেরা দুই পাড়ার ফাইনাল।'), T('Who are you batting for?', 'কোন পাড়ার হয়ে খেলবেন?'));
      l = save.league = newLeague(mine.id, Math.floor(Math.random() * 1e9)); keep();
      s = stage(l);
    }
    const mine = team(l.me), theirs = team(s.rival), final = s.kind === 'final', sky = SKY_OF[l.mine.length], goal = target(l, save.cups), ground = groundOf(l);
    const act = await screen(`<div class="panel"><h2>${final ? T('The final!', 'ফাইনাল!') : T('Para League', 'পাড়া লীগ')}</h2>
      <p>${final ? T(`${mine.name} finished ${place(s.place)}. Beat ${theirs.name} and the Para Cup is yours.`, `${mine.bn} গ্রুপে ${place(s.place)}। ${theirs.bn}কে হারালেই পাড়া কাপ আপনার।`) : T(`Match ${s.round + 1} of ${GROUP}. The top two paras go to the final.`, `${N(GROUP)} ম্যাচের ${N(s.round + 1)} নম্বর। সেরা দুই পাড়া ফাইনালে যাবে।`)}</p>
      <div class="next" style="--a:${theirs.a};--b:${theirs.b}"><small>${final ? T('Final', 'ফাইনাল') : T('Next match', 'পরের ম্যাচ')} · ${hourOf(sky, ground)} · ${T('at', 'মাঠ:')} ${nameOf(team(ground))}</small><b>${nameOf(theirs)}</b><p><b>${T(`${theirs.trait}.`, `${theirs.bnTrait}।`)}</b> ${T(theirs.tip, theirs.bnTip)}</p>${sky === 'day' ? '' : `<p>${T(...MODES[sky].tip)}</p>`}</div>
      ${standings(l)}
      <div class="row"><button class="btn" data-act="play">${T('Play match', 'ম্যাচ খেলুন')}</button><button class="btn alt" data-act="menu">${T('Menu', 'মেনু')}</button><button class="btn alt" data-act="new">${T('Start over', 'নতুন করে শুরু')}</button></div></div>`);
    if (act === 'menu') return;
    if (act === 'new') {
      if (await screen(`<div class="panel"><h2>${T('Start a new league?', 'নতুন লীগ শুরু করবেন?')}</h2><p>${T('This league and its table will be lost.', 'এই লীগ আর পয়েন্ট টেবিল মুছে যাবে।')}</p><div class="row"><button class="btn alt" data-act="no">${T('Keep this league', 'এই লীগই চলুক')}</button><button class="btn" data-act="yes">${T('Start over', 'নতুন করে শুরু')}</button></div></div>`) === 'yes') { save.league = null; keep(); }
      continue;
    }
    let m;
    try {
      m = await match(mine, theirs, { target: goal, sky, ground, title: `${final ? T('Final', 'ফাইনাল') : `${T('League', 'লীগ')} ${N(`${s.round + 1}/${GROUP}`)}`} · ${nameOf(theirs)}`, league: true });
    } catch (e) { // walking away from a league match is a defeat
      if (e instanceof Quit) { l.mine.push({ runs: Math.min(now.innings.runs, goal - 2), target: goal }); keep(); }
      throw e;
    }
    l.mine.push({ runs: m.runs, target: goal });
    const end = stage(l);
    if (end.kind === 'over' && end.champion === l.me) save.cups++;
    keep();
    await result(m, mine, theirs, end.kind === 'final' ? T('On to the final', 'ফাইনালে চলুন') : end.kind === 'group' ? T('League table', 'পয়েন্ট টেবিল') : T('See how it ended', 'লীগের ফল দেখুন'));
    if (end.kind === 'group' || end.kind === 'final') continue;

    // The league is over, one way or another.
    lobby();
    const champ = end.champion === l.me;
    if (champ) { cast.mode = 'won'; cheering = 7; confetti(); sfx.fanfare(); sfx.cheer(2); setTimeout(sfx.dhol, 1100); say('cup', 6); }
    const level = end.level ? T(' on league position, after the scores finished level', ' (রান সমান ছিল, গ্রুপে এগিয়ে থাকায়)') : '', finals = (end.finalists || []).map(id => nameOf(team(id)));
    const head = champ ? `${CUP}<h2>${T('Champions!', 'চ্যাম্পিয়ন!')}</h2><p>${T(`${mine.name} beat ${theirs.name} in the final${level}. Cups won: ${save.cups}.`, `ফাইনালে ${theirs.bn}কে হারিয়ে পাড়া কাপ ${mine.bn}-এর${level}। মোট কাপ: ${N(save.cups)}।`)}</p>`
      : end.kind === 'over' ? `<h2>${T('Runners-up', 'রানার্স আপ')}</h2><p>${T(`${theirs.name} take the Para Cup${level}. So close.`, `পাড়া কাপ জিতেছে ${theirs.bn}${level}। একটুর জন্য হলো না।`)}</p>`
      : `<h2>${T('Out in the group stage', 'গ্রুপ থেকেই বিদায়')}</h2><p>${T(`${mine.name} finished ${place(end.place)}. ${finals.join(' and ')} play the final.`, `${mine.bn} হয়েছে ${place(end.place)}। ফাইনাল খেলবে ${finals.join(' আর ')}।`)}</p>`;
    if (await screen(`<div class="panel">${head}${standings(l)}<div class="row"><button class="btn" data-act="new">${T('New league', 'নতুন লীগ')}</button><button class="btn alt" data-act="menu">${T('Menu', 'মেনু')}</button></div></div>`) === 'menu') return;
  }
}

// Everybody back to their places behind a menu.
function lobby() {
  $('hud').hidden = $('pause').hidden = true;
  info(''); $('call').className = '';
  places(); menuView(); cast.mode = 'idle';
  setSky('menu');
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
      document.documentElement.lang = save.lang;
      $('replay').innerHTML = `${T('Replay', 'রিপ্লে')}<small>${T('tap to skip', 'ট্যাপ করলে বাদ')}</small>`;
      $('pause').setAttribute('aria-label', T('Pause', 'বিরতি'));
      showMute(); showTune();
      const record = [save.wins && T(`${many(save.wins, 'win')}, best score ${save.best}`, `${many(save.wins, 'win')}, সেরা রান ${N(save.best)}`), save.cups && many(save.cups, 'cup')].filter(Boolean).join(' · ') || T('Two overs, one street', 'দুই ওভার, এক রাস্তা');
      const act = await screen(`<div><h1>${T('Para<span>Cricket</span>', 'পাড়া<span>ক্রিকেট</span>')}</h1><div class="sub">${record}</div><div class="row"><button class="btn" data-act="league">${on ? T('Continue league', 'লীগ চালিয়ে যান') : T('Para League', 'পাড়া লীগ')}</button><button class="btn alt" data-act="quick">${T('Quick match', 'এক ম্যাচ')}</button><button class="btn alt" data-act="how">${T('How to play', 'কীভাবে খেলবেন')}</button><button class="btn alt" data-act="lang" lang="${T('bn', 'en')}">${T('বাংলা', 'English')}</button></div></div>`);
      if (act === 'lang') { save.lang = T('bn', 'en'); keep(); visit(team(save.team) || TEAMS[0]); }
      if (act === 'how') await screen(HOW());
      if (act === 'league') await league();
      if (act === 'quick') await quick();
    } catch (e) {
      if (!(e instanceof Quit)) throw e;
      onSwing = null; aiming = live = chacha.busy = false; $('ring').hidden = $('plea').hidden = $('replay').hidden = true; slow = 1;
    }
  }
}

/* ---------- every frame ---------- */
const P = V(0, 0, 0);
let railAt = 0;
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
  if (!chacha.busy) {
    const p = chacha.root.position, at = ball.visible ? ball.position : null;
    if (live && at && Math.hypot(at.x - p.x, at.y - 1, at.z - p.z) < 1.6) chacha.duck(dt); else chacha.watch(dt, at);
  }
  world.update(dt, cheering > 0);
  life.update(dt, live);
  const passing = world.rider();
  if (passing?.kind === 'train') { if (!cast.mode && railAt < -62 && passing.x >= -62) sfx.train(); railAt = passing.x; }
  bits = bits.filter(b => {
    b.v.y -= G * dt * (b.float ?? 1); b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 9;
    if (b.m.position.y < 0.03) { b.m.position.y = 0.03; b.v.set(0, 0, 0); }
    if (b.puff) { b.m.scale.addScalar(dt * 0.75); b.m.material.opacity = Math.max(0, b.life / 0.7) * 0.55; }
    if ((b.life -= dt) > 0) return true;
    scene.remove(b.m); if (!b.puff) b.m.geometry.dispose(); b.m.material.dispose();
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
    if (m.position.y < 0.05 || Math.abs(m.position.x) > EDGE) m.visible = false;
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
  ball.scale.setScalar(ballSize(ball.position));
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
