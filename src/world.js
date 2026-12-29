// Draws the para: buildings, shops, wires, rickshaws, the rooftop crowd, and the sky at any hour.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { streetOf, setStreet, HALF, FLOOR, STUMPS_Z, BOWL_Z, RAIL, PARAPET } from './street.js';
import { rng } from './rng.js';
import { Person } from './people.js';
import { tree, leafMesh } from './trees.js';
import { kash } from './kash.js';

let r = rng(9); // started again for each street, so a street always looks the same
const FONT = '"Baloo Da 2"';

// Collects coloured shapes and turns them into one mesh, which keeps phones fast.
export class Pile {
  constructor() { this.list = []; }
  add(g, color, x = 0, y = 0, z = 0, ry = 0) {
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    if (g.index) g = g.toNonIndexed();
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.list.push(g);
  }
  box(color, x, y, z, w, h, d, ry) { this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, ry); }
  rod(color, x, y, z, rad, h, seg = 10, axis) {
    const g = new THREE.CylinderGeometry(rad, rad, h, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    this.add(g, color, x, y, z);
  }
  // Cloth hanging from its top edge. sway says how far each point may blow in the wind.
  hang(g, color, x, y, z) {
    g.computeBoundingBox();
    const top = g.boundingBox.max.y + y, long = g.boundingBox.max.y - g.boundingBox.min.y; // read now: moving the shape moves its box
    this.add(g, color, x, y, z);
    const last = this.list[this.list.length - 1], p = last.attributes.position, a = new Float32Array(p.count);
    for (let i = 0; i < a.length; i++) a[i] = (Math.max(0, top - p.getY(i)) / long) ** 1.5;
    last.setAttribute('sway', new THREE.BufferAttribute(a, 1));
  }
  mesh(material) {
    const m = new THREE.Mesh(mergeGeometries(this.list), material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

const wind = { value: 0 };
const clothMaterial = () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  m.onBeforeCompile = shader => {
    shader.uniforms.wind = wind;
    shader.vertexShader = 'attribute float sway;\nuniform float wind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float gust = 0.65 + 0.35 * sin(wind * 0.6 + position.z * 0.15);
      transformed.z += sway * gust * (0.06 + 0.13 * sin(wind * 3.1 + position.x * 1.7 + position.z * 1.1));
      transformed.x += sway * gust * 0.05 * sin(wind * 2.3 + position.z * 2.3 + position.y * 3.0);`);
  };
  return m;
};

const grime = () => canvas(512, 512, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) { // rain streaks from the roof
    const x = r() * w, len = r.range(40, 260), a = r.range(0.03, 0.13);
    const k = g.createLinearGradient(0, 0, 0, len);
    k.addColorStop(0, `rgba(60,50,40,${a})`); k.addColorStop(1, 'rgba(60,50,40,0)');
    g.fillStyle = k; g.fillRect(x, 0, r.range(3, 22), len);
  }
  const d = g.createLinearGradient(0, h, 0, h * 0.72);
  d.addColorStop(0, 'rgba(70,50,35,.5)'); d.addColorStop(1, 'rgba(70,50,35,0)');
  g.fillStyle = d; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { // small chips of lost plaster
    g.fillStyle = `rgba(${r() < 0.6 ? '150,120,95' : '255,250,235'},${r.range(0.04, 0.12)})`;
    g.beginPath(); g.ellipse(r() * w, r() * h, r.range(1.5, 8), r.range(1.5, 5), r() * 3, 0, 7); g.fill();
  }
});

const road = () => canvas(1024, 1024, (g, w, h) => {
  g.fillStyle = '#b39c82'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(60,52,45,.13)' : 'rgba(255,248,230,.12)'; g.fillRect(r() * w, r() * h, 2.5, 2.5); }
  for (let i = 0; i < 22; i++) { const x = r() * w, y = r() * h, R = r.range(40, 170), c = r() < 0.5 ? '78,62,48' : '222,196,158', k = g.createRadialGradient(x, y, 0, x, y, R); k.addColorStop(0, `rgba(${c},${r.range(0.1, 0.26)})`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
  g.strokeStyle = 'rgba(50,42,38,.45)';
  for (let i = 0; i < 11; i++) { let x = r() * w, y = r() * h; g.lineWidth = r.range(1, 2.6); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 12; j++) g.lineTo(x += r.range(-26, 26), y += r.range(-6, 34)); g.stroke(); }
}, [1.2, 7]);
// Things lying flat on the road: a patch of newer tar, and a cast-iron manhole cover.
const tar = () => canvas(256, 256, (g, w) => {
  g.fillStyle = 'rgba(74,66,60,.62)'; g.beginPath();
  for (let i = 0; i <= 22; i++) { const a = i / 22 * Math.PI * 2, d = w * (0.4 + 0.06 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7)); g.lineTo(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d); }
  g.fill();
  for (let i = 0; i < 1500; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * w * 0.36; g.fillStyle = r() < 0.5 ? 'rgba(30,26,24,.35)' : 'rgba(205,180,150,.3)'; g.fillRect(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d, 2, 2); }
});
const manhole = () => canvas(256, 256, (g, w) => {
  const ring = (d, c) => { g.fillStyle = c; g.beginPath(); g.arc(w / 2, w / 2, d, 0, 7); g.fill(); };
  ring(126, '#8c7a66'); ring(112, '#2f2c2b'); ring(104, '#5c5652');
  g.save(); g.clip(); g.fillStyle = '#403b39';
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) if ((x + y) % 2) g.fillRect(20 + x * 24, 20 + y * 24, 20, 20);
  g.restore(); ring(26, '#5c5652'); ring(9, '#26221f');
});

// The field: cropped autumn grass, and the strip in the middle worn bare by bowlers and batters.
const grass = (repeat = 36) => canvas(1024, 1024, (g, w, h) => {
  g.fillStyle = '#93a058'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * h, R = r.range(60, 210), c = r.pick(['176,160,96', '112,136,62', '190,170,118']), k = g.createRadialGradient(x, y, 0, x, y, R); k.addColorStop(0, `rgba(${c},.34)`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
  g.lineWidth = 2;
  for (let i = 0; i < 15000; i++) { const x = r() * w, y = r() * h; g.strokeStyle = r.pick(['rgba(74,98,38,.35)', 'rgba(182,184,104,.35)', 'rgba(120,140,62,.4)', 'rgba(205,190,130,.3)']); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r.range(-4, 4), y - r.range(4, 12)); g.stroke(); }
}, [repeat, repeat]);
// Brick paving for the walk beside the lake.
const paving = () => canvas(256, 512, (g, w, h) => {
  g.fillStyle = '#8a6a58'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 16; y++) for (let x = -1; x < 4; x++) { g.fillStyle = r.pick(['#b5705a', '#a9634f', '#c07f66', '#b87a68']); g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28); }
}, [1, 18]);
const pitch = () => canvas(256, 1024, (g, w, h) => {
  for (let i = 0; i < 900; i++) { // many soft dabs, fewer towards the edges
    const x = w / 2 + (r() + r() - 1) * w * 0.42, y = h / 2 + (r() - 0.5) * h * 0.86, R = r.range(14, 40), k = g.createRadialGradient(x, y, 0, x, y, R), c = r.pick(['201,173,132', '188,158,116', '212,188,150']);
    k.addColorStop(0, `rgba(${c},.4)`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; g.fillRect(x - R, y - R, 2 * R, 2 * R);
  }
});

const ART = ['#e6194b', '#ffd400', '#00a86b', '#1b75d0', '#ff7a00', '#ff4fa3'];
// A panel in the style of Dhaka rickshaw paintings: flowers, a peacock-blue frame and a sun.
export const rickshawArt = () => canvas(256, 256, (g, w, h) => {
  g.fillStyle = '#0a4fa0'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffd400'; g.fillRect(12, 12, w - 24, h - 24);
  g.fillStyle = '#7fd6ea'; g.fillRect(20, 20, w - 40, 120);
  g.fillStyle = '#ff7a00'; g.beginPath(); g.arc(128, 112, 38, 0, 7); g.fill();
  g.fillStyle = '#00a86b'; g.fillRect(20, 126, w - 40, 110);
  g.fillStyle = '#1b75d0'; g.beginPath(); g.moveTo(20, 175); g.quadraticCurveTo(128, 140, 236, 175); g.lineTo(236, 205); g.quadraticCurveTo(128, 170, 20, 205); g.fill();
  g.fillStyle = '#5a2d0c'; g.beginPath(); g.moveTo(86, 168); g.quadraticCurveTo(128, 196, 172, 166); g.lineTo(158, 182); g.lineTo(100, 183); g.fill();
  g.fillStyle = '#e6194b'; g.beginPath(); g.moveTo(130, 116); g.lineTo(130, 166); g.lineTo(166, 162); g.fill();
  for (const [x, y] of [[46, 214], [98, 222], [158, 222], [210, 214], [44, 46], [212, 46]]) {
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#ff4fa3' : '#e6194b'; g.beginPath(); g.arc(x + Math.cos(i * 1.05) * 11, y + Math.sin(i * 1.05) * 11, 8, 0, 7); g.fill(); }
    g.fillStyle = '#ffd400'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
  }
});

function sign(text, w, h, bg, fg) {
  const map = canvas(1024, Math.round(1024 * h / w), (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(14, 14, W - 28, H - 28);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let s = H * 0.66;
    do { g.font = `700 ${s}px ${FONT}`; s -= 4; } while (g.measureText(text).width > W * 0.88);
    g.fillText(text, W / 2, H * 0.56);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
}

const ADS = ['টু-লেট', 'ফ্ল্যাট ভাড়া হবে', 'ভর্তি চলছে', 'পোস্টার লাগানো নিষেধ', 'গ্যারেজ খালি রাখুন', 'আজ বন্ধ', 'মোবাইল লোড হয়'];
const paint = {};
const notice = (text, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), paint[text] ??= new THREE.MeshStandardMaterial({ roughness: 0.9, transparent: true, map: canvas(512, 160, (g, W, H) => {
  g.fillStyle = ['#fff6df', '#ffe06a', '#ffffff'][text.length % 3]; g.textAlign = 'center'; g.textBaseline = 'middle';
  let s = 104;
  do { g.font = `700 ${s}px ${FONT}`; s -= 4; } while (g.measureText(text).width > W * 0.92);
  g.fillText(text, W / 2, H * 0.55);
}) }));

export function rickshaw(pile, scene, art, x, z) {
  const hood = r.pick(ART);
  const wheel = (wx, wy, wz) => {
    pile.add(new THREE.TorusGeometry(0.33, 0.028, 8, 24), '#222', wx, wy, wz, Math.PI / 2);
    for (let i = 0; i < 6; i++) { const g = new THREE.BoxGeometry(0.01, 0.62, 0.012); g.rotateX(i * Math.PI / 6); pile.add(g, '#c9ced2', wx, wy, wz); }
  };
  wheel(x - 0.45, 0.35, z - 0.55); wheel(x + 0.45, 0.35, z - 0.55); wheel(x, 0.35, z + 0.95);
  pile.box('#c2183c', x, 0.55, z - 0.5, 0.8, 0.12, 0.75);
  pile.box('#1b75d0', x, 0.78, z - 0.42, 0.74, 0.12, 0.5);
  pile.box('#ffd400', x, 1.02, z - 0.72, 0.76, 0.42, 0.08);
  for (const [a, y, o] of [[0.1, 1.38, -0.5], [0.5, 1.33, -0.68], [1.0, 1.12, -0.82]]) {
    const g = new THREE.BoxGeometry(0.86, 0.04, 0.42); g.rotateX(-a); pile.add(g, hood, x, y + 0.1, z + o + 0.1);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) pile.box(ART[i % 6], x + s * 0.44, 1.16 - i * 0.03, z - 0.75 + i * 0.12, 0.02, 0.5 - i * 0.06, 0.1);
  const bar = (len, y, zz, ang) => { const g = new THREE.CylinderGeometry(0.02, 0.02, len, 8); g.rotateX(ang); pile.add(g, '#2b2b2b', x, y, zz); };
  bar(1.1, 0.5, z + 0.35, Math.PI / 2); bar(0.75, 0.68, z + 0.85, -0.3); bar(0.5, 0.68, z + 0.2, 0.1);
  pile.box('#3b2417', x, 0.95, z + 0.2, 0.16, 0.07, 0.26);
  pile.rod('#c9ced2', x, 1.02, z + 0.74, 0.016, 0.52, 8, 'x');
  const p = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.45), art);
  p.position.set(x, 0.62, z - 0.89); p.rotation.y = Math.PI;
  scene.add(p);
  const q = p.clone(); q.rotation.y = 0; q.position.set(x, 1.02, z - 0.67); scene.add(q);
}

export function cng(pile, x, z) {
  const G = '#0f7a3d';
  pile.box(G, x, 0.62, z, 1.2, 0.62, 2.2);
  pile.box(G, x, 1.62, z - 0.15, 1.2, 0.1, 1.8);
  pile.box('#1c2a2a', x, 1.25, z + 0.78, 1.05, 0.62, 0.04);
  pile.box(G, x, 1.25, z - 1.02, 1.2, 0.72, 0.06);
  for (const s of [-1, 1]) for (const o of [-0.9, 0, 0.8]) pile.box(G, x + s * 0.57, 1.25, z + o, 0.05, 0.75, 0.05);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) pile.box('#c9ced2', x + s * 0.58, 1.25, z - 0.8 + i * 0.12, 0.02, 0.7, 0.02);
  pile.box('#f4c430', x, 0.45, z + 1.11, 0.9, 0.12, 0.02);
  for (const [a, b] of [[-0.5, -0.7], [0.5, -0.7], [0, 0.95]]) pile.rod('#1d1d1d', x + a, 0.24, z + b, 0.24, 0.13, 18, 'x');
}

// The hour and the weather. sun is [colour, strength, where it shines from], lamps is how bright the
// street lamps are, and lit is the share of windows with a light on.
const SKIES = {
  day: { sky: ['#2f86c9', '#86c3e0', '#f3e6c8'], cloud: '255,255,255,.13', fog: ['#cfe3ea', 45, 170], floor: '#a08a70', hemi: ['#dcefff', '#a98f72', 0.9], sun: ['#ffe9c2', 3.6, [13, 26, 22]], chalk: '#fbf7ea', exposure: 0.95, lamps: 0, lit: 0 },
  dawn: { sky: ['#86aac4', '#dcdcd2', '#ffe3c8'], cloud: '255,255,255,.12', glow: '255,198,146', fog: ['#dde2dd', 16, 105], floor: '#8f9a7a', env: 0.4, hemi: ['#eef3f2', '#8f9a70', 1.1], sun: ['#ffe0b8', 2.3, [17, 17, 4]], chalk: '#ffffff', exposure: 0.95, lamps: 0, lit: 0 },
  autumn: { sky: ['#1b67bd', '#62aee6', '#e3f1f6'], cloud: '255,255,255,.1', heaps: true, fog: ['#d3e6ef', 60, 240], floor: '#94a062', hemi: ['#dcefff', '#98a064', 0.95], sun: ['#fff3da', 3.7, [13, 26, 22]], chalk: '#ffffff', exposure: 0.95, lamps: 0, lit: 0 },
  evening: { sky: ['#40549f', '#f0a064', '#ffd58a'], cloud: '255,176,128,.16', glow: '255,120,40', floor: '#8a6650', fog: ['#eab78c', 40, 160], env: 0.32, hemi: ['#ffdcc0', '#8a6650', 0.85], sun: ['#ffa562', 2.9, [-15, 20, -47]], chalk: '#f3dcc0', exposure: 0.98, lamps: 0.45, lit: 0.3 },
  rain: { sky: ['#4f5c68', '#84919b', '#b4bcc1'], cloud: '60,70,80,.16', floor: '#6d6a66', fog: ['#a2adb3', 22, 120], hemi: ['#d3dde4', '#7d766e', 1.15], sun: ['#e3eaee', 0.9, [13, 26, 22]], chalk: '#d9dcd6', exposure: 0.92, lamps: 0, lit: 0.2, rain: true },
  night: { sky: ['#040714', '#0d1533', '#252d58'], cloud: '120,135,190,.05', moon: true, floor: '#15131a', fog: ['#11172f', 40, 150], hemi: ['#7384c4', '#2c2622', 0.62], sun: ['#a9bcff', 0.85, [-10, 26, -14]], chalk: '#a9abc0', exposure: 1.02, lamps: 1, lit: 0.6 },
};
// The sky is a sphere seen from inside. The far end of the street is three quarters of the way across the picture.
const skyMap = (p, r) => canvas(1024, 512, (g, w, h) => {
  const k = g.createLinearGradient(0, 0, 0, h * 0.52);
  k.addColorStop(0, p.sky[0]); k.addColorStop(0.6, p.sky[1]); k.addColorStop(1, p.sky[2]);
  g.fillStyle = k; g.fillRect(0, 0, w, h);
  g.fillStyle = p.floor; g.fillRect(0, h * 0.53, w, h); // the ground, which also lights things from below
  if (p.glow) { // the sun going down at the end of the street
    const x = w * 0.75, y = h * 0.5, sun = g.createRadialGradient(x, y, 0, x, y, w * 0.3);
    sun.addColorStop(0, `rgba(${p.glow},.95)`); sun.addColorStop(0.25, `rgba(${p.glow},.45)`); sun.addColorStop(1, `rgba(${p.glow},0)`);
    g.fillStyle = sun; g.fillRect(0, 0, w, h * 0.52);
  }
  if (p.moon) {
    const x = w * 0.772, y = h * 0.4, halo = g.createRadialGradient(x, y, 0, x, y, 70);
    halo.addColorStop(0, 'rgba(190,205,255,.5)'); halo.addColorStop(1, 'rgba(190,205,255,0)');
    g.fillStyle = halo; g.fillRect(x - 70, y - 70, 140, 140);
    g.fillStyle = '#f4f1dc'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill();
    g.fillStyle = 'rgba(150,150,140,.35)'; for (const [a, b, c] of [[-3, -2, 3], [4, 3, 2.2], [1, -5, 1.6]]) { g.beginPath(); g.arc(x + a, y + b, c, 0, 7); g.fill(); }
  }
  if (p.heaps) for (let i = 0; i < 13; i++) { // the big white clouds of autumn, flat underneath
    const x = (i + r()) / 13 * w, y = r.range(0.27, 0.43) * h, big = r.range(0.6, 1.3);
    for (let j = 0; j < 26; j++) { const a = r.range(-1, 1), R = r.range(8, 17) * big * (1.15 - Math.abs(a)); g.fillStyle = 'rgba(255,255,255,.42)'; g.beginPath(); g.ellipse(x + a * 46 * big, y - R * r.range(0.3, 1.1), R * 1.3, R, 0, 0, 7); g.fill(); }
  }
  for (let i = 0; i < 24; i++) { const x = r() * w, y = r.range(0.2, 0.43) * h; for (let j = 0; j < 14; j++) { g.fillStyle = `rgba(${p.cloud})`; g.beginPath(); g.ellipse(x + r.range(-42, 42), y + r.range(-7, 5), r.range(10, 28), r.range(5, 12), 0, 0, 7); g.fill(); } }
});

const POLES = [4, -11, -26, -41], WET = new THREE.Color('#9aa69c');

export function car(pile, x, z, color) {
  pile.box(color, x, 0.56, z, 1.56, 0.5, 3.44);
  pile.box('#1b2a33', x, 1.02, z - 0.15, 1.36, 0.46, 1.9);
  pile.box(color, x, 1.28, z - 0.15, 1.4, 0.07, 1.75);
  for (const s of [-1, 1]) for (const o of [-1.08, 0.78]) pile.box(color, x + s * 0.68, 1.02, z + o, 0.06, 0.48, 0.1);
  for (const s of [-1, 1]) { pile.box('#fff3c4', x + s * 0.55, 0.62, z + 1.72, 0.3, 0.14, 0.04); pile.box('#c2183c', x + s * 0.55, 0.62, z - 1.72, 0.3, 0.14, 0.04); }
  for (const s of [-1, 1]) for (const o of [-1.05, 1.1]) { pile.rod('#1d1d1d', x + s * 0.7, 0.3, z + o, 0.3, 0.2, 18, 'x'); pile.rod('#c9ced2', x + s * 0.7, 0.3, z + o, 0.15, 0.215, 12, 'x'); }
}
function cart(pile, root, x, z) { // fuchka cart under an umbrella
  pile.box('#d3173a', x, 0.72, z, 0.95, 0.5, 1.6); pile.box('#ffd23c', x, 0.99, z, 1.05, 0.05, 1.7);
  for (let i = 0; i < 24; i++) pile.add(new THREE.SphereGeometry(0.075, 8, 6), i % 3 ? '#d99a3d' : '#e8b458', x - 0.25 + (i % 4) * 0.15, 1.08 + (i % 5 === 0 ? 0.1 : 0), z - 0.55 + Math.floor(i / 4) * 0.15);
  for (const s of [-1, 1]) for (const o of [-0.5, 0.5]) pile.rod('#222', x + s * 0.42, 0.28, z + o, 0.28, 0.06, 18, 'x');
  pile.rod('#c9ced2', x, 1.45, z + 0.5, 0.02, 1, 6);
  for (let i = 0; i < 8; i++) pile.add(new THREE.ConeGeometry(0.95, 0.35, 3, 1, false, i * Math.PI / 4, Math.PI / 4), i % 2 ? '#ffffff' : '#00a86b', x, 1.98, z + 0.3);
  const m = sign('ফুচকা', 1.2, 0.36, '#ffd23c', '#7a1022'); m.position.set(x - Math.sign(x) * 0.49, 0.72, z); m.rotation.y = -Math.sign(x) * Math.PI / 2; root.add(m);
}
const KRISHNACHURA = ['#e8341c', '#f2541f', '#d9241a', '#ff6a2b'];

// How each para looks, and what stands behind it. In view(), back is for things far away, which cast no shadow, and
// lights is only seen when the street lamps are on. lay() puts a flat surface on the ground. view() returns a function
// that moves something every frame. If the ball can hit that thing, the function's rider tells where it is.
const LOOKS = {
  // Mirpur: crowded and colourful, with the metro line and the stadium lights behind it.
  mirpur: { frame: '#f1ead9', washing: 0.75, rods: true, grime: true, neon: ['#ff3d6e', '#38e0ff', '#ffe14d', '#6dff8a', '#c77dff'], wires: 7, across: 3, road: '#ffffff', flags: ['#00754a', '#e11d38', '#ffd400'], petals: [...KRISHNACHURA, '#b8902f'], cup: 2.4, end: { y: 10, z: -54.9, wide: 9.5 },
    view({ root, pile, walls, back, lights }) {
      walls.box('#e2b48a', 0, 5, -57.5, 26, 10, 6);
      for (let i = -2; i <= 2; i++) for (let f = 0; f < 2; f++) pile.box('#35505c', i * 2.1, 5 + f * 2.7, -54.5, 1.1, 1.4, 0.1);
      for (const [x, z] of [[-9.5, -2], [9.5, -14], [-10, -44]]) tree(pile, x, z, { flowers: KRISHNACHURA });
      const Z = RAIL.z, floor = RAIL.y1; // the metro line, right over the street
      pile.box('#b9b7b0', 0, (RAIL.y0 + floor) / 2, Z, 170, floor - RAIL.y0, 4.4);
      for (const e of [-2.12, 2.12]) pile.box('#d8d6cd', 0, floor + 0.12, Z + e, 170, 0.26, 0.16);
      for (const e of [-0.6, 0.6]) pile.box('#6d6a66', 0, floor + 0.04, Z + e, 170, 0.08, 0.08);
      for (let x = 13.5; x <= 80; x += 16) for (const s of [-1, 1]) { pile.rod('#a5a39c', s * x, RAIL.y0 / 2, Z, 0.9, RAIL.y0, 14); pile.box('#a5a39c', s * x, RAIL.y0 - 0.35, Z, 1.8, 0.7, 4); }
      for (const x of [-13, 12]) { // stadium floodlights
        back.rod('#8f979d', x, 17, -98, 0.45, 34, 10);
        back.box('#5c666d', x, 35, -98, 8, 5, 0.5);
        for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { back.box('#e9edf0', x - 3 + i * 1.5, 33.5 + j * 1.5, -97.7, 1.1, 1.1, 0.2); lights.box('#fffbe6', x - 3 + i * 1.5, 33.5 + j * 1.5, -97.5, 1.15, 1.15, 0.2); }
      }
      const t = new Pile(), inside = new Pile(), y = floor + 1.45;
      for (let i = 0; i < 6; i++) {
        t.box('#eef2f3', i * 9.2, y, 0, 8.9, 2.5, 2.7); t.box('#00754a', i * 9.2, y - 0.85, 0, 8.95, 0.45, 2.76); t.box('#e11d38', i * 9.2, y - 0.5, 0, 8.95, 0.13, 2.76);
        for (let k = 0; k < 5; k++) { t.box('#24404d', i * 9.2 - 3.4 + k * 1.7, y + 0.35, 0, 1.2, 0.95, 2.78); inside.box('#ffeec2', i * 9.2 - 3.4 + k * 1.7, y + 0.35, 0, 1.12, 0.87, 2.82); }
      }
      const train = t.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }));
      const seats = inside.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); // lit up after dark
      seats.castShadow = seats.receiveShadow = false; train.add(seats);
      train.position.set(-90, 0, Z); root.add(train);
      const move = dt => { train.position.x += dt * RAIL.speed; if (train.position.x > 50) train.position.x = -125; };
      move.rider = { get: () => ({ kind: 'train', x: train.position.x, z: Z, vx: RAIL.speed, vz: 0 }), set: (m, t) => { train.position.x = m.x + m.vx * t; } };
      move.dress = p => { seats.visible = p.lamps > 0; };
      return move;
    } },
  // Old Dhaka: a rooftop among rooftops, with minarets, a pink palace and kites over the city.
  puran: { road: '#ffffff', petals: ['#f5a21b', '#f07b12', '#ffc83a', '#b8902f'], cup: 3.3, cupZ: -42.3, deep: -11,
    view({ root, pile, walls, back, lights, cloth, damp, lay, edge, far, buildings }) {
      const pink = '#dd7f93', cream = '#fbe9dc', low = -11, near = 10, BRICK = ['#b5583f', '#d0925a', '#9f4a3b', '#c9775a', '#d8ae78', '#a9604a', '#bf8450'];
      lay(new THREE.MeshStandardMaterial({ map: road(), color: '#e8cfb6', roughness: 1 }), 0, 0, (near + far) / 2, 2 * edge, near - far);
      walls.box('#9f4a3b', 0, low / 2 - 0.03, (near + far) / 2, 2 * edge, -low, near - far); // the house we are standing on
      const parapet = (x, z, w, d) => { pile.box('#c08a68', x, PARAPET / 2, z, w, PARAPET, d); pile.box(cream, x, PARAPET + 0.04, z, w + 0.08, 0.08, d + 0.08); };
      parapet(0, far - 0.1, 2 * edge + 0.3, 0.18);
      for (const s of [-1, 1]) {
        const homes = buildings.filter(b => b.side === s);
        homes.forEach((b, i) => {
          const w = b.z0 - b.z1, mid = (b.z0 + b.z1) / 2, X = d => s * (edge + d), color = BRICK[(i * 2 + (s > 0 ? 3 : 0)) % 7];
          walls.box(color, X(5), (b.h + low) / 2, mid, 10, b.h - low, w);
          pile.box(cream, X(0.05), b.h, mid, 0.34, 0.12, w + 0.1); pile.box(cream, X(0.01), 2.55, mid, 0.1, 0.09, w);
          for (let z = b.z0 - 0.6; z > b.z1; z -= 1.9) pile.box(cream, X(0.01), 1.28, z, 0.08, 2.5, 0.16); // plaster pilasters on the wall
          pile.rod('#6b7f86', X(-0.09), 1.7, b.z1 + 1.3, 0.05, 3.4, 8);
          const ad = notice(r.pick(ADS), 2.2, 0.66); ad.position.set(X(-0.02), 1.5, mid - 0.4); ad.rotation.y = -s * Math.PI / 2; root.add(ad);
          pile.box('#a86a4c', X(7), b.h + 1.1, b.z1 + 1.6, 2.4, 2.2, 2.4); pile.box('#17566b', X(5.77), b.h + 0.95, b.z1 + 1.6, 0.06, 1.8, 0.9); // the hut over the stairs
          pile.rod('#1d1f22', X(5.5), b.h + 0.75, b.z0 - 2, 0.62, 1.4, 18);
          for (const e of [b.z0 - 0.4, b.z1 + 0.4]) for (let k = 0; k < 4; k++) pile.rod('#8b4a2b', X(0.5 + (k % 2) * 0.2), b.h + 0.45, e + (k > 1 ? 0.2 : 0), 0.015, 0.9, 5);
          const a = mid - 1.9, z = mid + 1.9; // washing on a line
          for (const e of [a, z]) pile.rod('#c49a5a', X(2.6), b.h + 1, e, 0.03, 2, 6);
          pile.rod('#1b1a1c', X(2.6), b.h + 1.94, mid, 0.008, 3.8, 5, 'z');
          for (let k = 0; k < 5; k++) { const long = r.range(0.7, 1.2); cloth.hang(new THREE.BoxGeometry(0.02, long, 0.55, 1, 5, 2), r.pick([...ART, '#f7f1e2', '#9ad0ec']), X(2.6), b.h + 1.94 - long / 2, a + 0.45 + k * 0.72); }
          const over = homes[i + 1]; // a low wall along the lane to the next house
          if (over) parapet(X(0.07), (b.z1 + over.z0) / 2, 0.14, b.z1 - over.z0);
        });
      }
      const house = (x, z, w, d, top) => { // one of the roofs all round
        back.box(r.pick([...BRICK, '#e2c9a6', '#d9a9a0', '#c9c2b0']), x, (top + low) / 2, z, w, top - low, d);
        back.box(cream, x, top + 0.1, z + d / 2, w, 0.5, 0.2); back.box(cream, x, top + 0.1, z - d / 2, w, 0.5, 0.2);
        if (r() < 0.6) back.rod('#1d1f22', x + r.range(-2, 2), top + 0.8, z + r.range(-2, 2), 0.6, 1.4, 12);
        if (r() < 0.45) back.box(r.pick(BRICK), x + r.range(-2, 2), top + 1.1, z + r.range(-2, 1), 2.4, 2.2, 2.4);
        for (let k = -1; k <= 1; k++) { const on = r() < 0.55; back.box('#4a2c26', x + k * 2.3, top - 1.7, z + d / 2 + 0.03, 1, 1.4, 0.06); if (on) lights.box(r.pick(['#ffc46b', '#ffe0a3', '#ffb060']), x + k * 2.3, top - 1.7, z + d / 2 + 0.08, 0.9, 1.3, 0.06); }
      };
      for (let z = -46; z > -112; z -= 9.6) for (let x = -67; x <= 67; x += 9.6) house(x + r.range(-0.4, 0.4), z, r.range(7.4, 9), r.range(7, 8.2), Math.abs(x) < 5 && z === -46 ? 0 : r.range(-4.2, z < -80 ? 1.8 : 0.7));
      for (let z = 6; z > -42; z -= 9.6) for (const s of [-1, 1]) for (let k = 0; k < 5; k++) house(s * (23.5 + k * 9.6), z, 8.4, 8, r.range(-1, 4.8));
      for (const x of [-3.7, 3.7]) pile.rod('#c49a5a', x, 2.1, -42.4, 0.07, 4.4, 8); // posts for the cup banner, on the roof opposite

      back.box(pink, 0, -2.5, -70, 27, 17, 7); // the palace
      for (const y of [2, 5.9]) back.box(cream, 0, y, -66.4, 27, 0.3, 0.3);
      for (let i = -5; i <= 5; i++) { back.box('#5b2a3a', i * 2.2, 3.9, -66.45, 1.1, 1.8, 0.1); back.rod('#5b2a3a', i * 2.2, 4.8, -66.45, 0.55, 0.1, 18, 'z'); lights.box('#ffc46b', i * 2.2, 3.9, -66.38, 1, 1.7, 0.06); }
      back.rod(pink, 0, 7.2, -70, 2.9, 2.6, 24); back.rod(cream, 0, 8.5, -70, 3.1, 0.25, 24);
      back.add(new THREE.SphereGeometry(2.9, 24, 16).scale(1, 1.15, 1), pink, 0, 8.9, -70); back.rod('#f4c430', 0, 12.9, -70, 0.08, 1.6, 8);
      for (const [x, h, z] of [[-19, 24, -84], [21, 28, -88], [-44, 20, -70], [47, 22, -64]]) { // minarets
        back.rod('#f3efe2', x, (h + low) / 2, z, 1.1, h - low, 16); back.rod('#d8cfb8', x, h * 0.78, z, 1.7, 0.5, 16);
        back.add(new THREE.SphereGeometry(1.5, 18, 12).scale(1, 1.25, 1), '#1d8a5b', x, h + 0.4, z); lights.rod('#8dffb0', x, h * 0.8, z, 1.75, 0.2, 16);
      }
      const kites = ART.concat(ART).map(color => {
        const k = new THREE.Group(), flat = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.9, emissive: color, emissiveIntensity: 0.25 }));
        const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 1.7), flat.material);
        flat.rotation.z = Math.PI / 4; tail.position.y = -1.5; k.add(flat, tail);
        k.at = { x: r.range(-18, 18), y: r.range(9, 21), z: r.range(-66, -30), p: r() * 6.28 };
        root.add(k);
        return k;
      });
      let t = 0;
      return dt => { t += dt; for (const { at, position, rotation } of kites) { position.set(at.x + Math.sin(t * 0.5 + at.p) * 1.8, at.y + Math.sin(t * 0.8 + at.p * 2) * 0.9, at.z); rotation.z = Math.sin(t * 1.3 + at.p) * 0.35; } };
    } },
  // Dhanmondi: the bank of the lake in the mist. Trees and a brick walk on the left, open water on the right.
  dhanmondi: { sky: { day: 'dawn', menu: 'dawn' }, road: '#ffffff', petals: ['#b58be0', '#e0408a', '#7d9a3c', '#b8902f'], cup: 4.4, cupZ: -51.7,
    view({ root, pile, back, lights, cloth, lay, edge, far }) {
      const L = -62, R = edge + 0.2, Z0 = 20, Z1 = -52, mid = (Z0 + Z1) / 2, long = Z0 - Z1;
      lay(new THREE.MeshStandardMaterial({ map: grass(7), roughness: 1 }), (L + R) / 2, 0, mid, R - L, long);
      lay(new THREE.MeshStandardMaterial({ map: pitch(), roughness: 1, transparent: true, depthWrite: false }), 0, 0.006, -8, 4.4, 25);
      lay(new THREE.MeshStandardMaterial({ map: paving(), roughness: 0.95 }), -edge + 1.25, 0.004, mid, 2, long);
      const water = new THREE.MeshStandardMaterial({ color: '#4f8f9c', roughness: 0.14, metalness: 0.3, envMapIntensity: 1.6 });
      const lake = (x, z, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), water); m.rotation.x = -Math.PI / 2; m.position.set(x, -0.34, z); m.receiveShadow = true; root.add(m); };
      lake(R + 100, mid + 10, 200, long + 20); lake(40, Z1 - 60, 320, 120);
      pile.box('#b9a98a', R + 0.12, -0.16, mid, 0.34, 0.44, long); pile.box('#b9a98a', (L + R) / 2, -0.16, Z1 - 0.1, R - L, 0.44, 0.34); // the bank
      for (let z = 6; z > -52; z -= 4) { pile.rod('#f3eee0', R + 0.12, 0.3, z, 0.07, 0.5, 10); pile.rod('#d3173a', R + 0.12, 0.44, z, 0.075, 0.1, 10); }
      for (let i = 0; i < 16; i++) for (let k = 0; k < 3; k++) { // water lilies by the bank
        const x = R + 1 + r.range(0, 3), z = 2 - i * 3.3 + r.range(-0.7, 0.7);
        pile.add(new THREE.CircleGeometry(r.range(0.16, 0.3), 9, 0.3, 5.7).rotateX(-Math.PI / 2), r.pick(['#4f8a43', '#5f9a4c', '#3f7a3a']), x, -0.325, z, r() * 6);
        if (!k) pile.add(new THREE.ConeGeometry(0.09, 0.14, 7), r.pick(['#ff8fc0', '#ffffff', '#e0408a']), x, -0.26, z);
      }
      for (let i = 0; i < 21; i++) tree(pile, -edge - 1.2 + r.range(-0.2, 0.2), 6 - i * 2.8, { flowers: i % 4 === 1 ? ['#e0408a', '#f06aa8'] : null, wide: 1.9, top: 1.5, clumps: 90, size: 0.85 }); // bushes
      [2, -7, -15, -24, -33, -42].forEach((z, i) => tree(pile, -edge - 2.6 - (i % 2) * 1.4, z, { flowers: i === 1 ? KRISHNACHURA : i === 3 ? ['#b58be0', '#9a6fd0', '#c9a6ee'] : null, wide: 4.4, clumps: 330, size: 1.25 }));
      for (const [x, z, h, color] of [[-24, -4, 13, '#f3eee0'], [-26, -20, 17, '#e4e9dc'], [-24, -37, 12, '#f0e2cb'], [-34, -52, 20, '#d9e4e2']]) { // white houses behind the trees
        back.box(color, x, h / 2, z, 9, h, 11);
        for (let y = 2.4; y < h - 1; y += 3) for (let k = -1; k <= 1; k++) { back.box('#5d8b9c', x + 4.52, y, z + k * 3.2, 0.08, 1.5, 1.9); if (r() < 0.5) lights.box('#ffd98f', x + 4.6, y, z + k * 3.2, 0.06, 1.4, 1.8); }
      }
      back.box('#5f8f4a', 20, 0.1, -121, 300, 1.4, 8); back.box('#5f8f4a', 88, 0.1, -40, 8, 1.4, 180); // the far banks
      for (let i = 0; i < 15; i++) tree(back, -46 + i * 8.5 + r.range(-2, 2), -121 + r.range(-2, 2), { flowers: i % 5 === 2 ? KRISHNACHURA : null, wide: 5.2, top: r.range(6, 9), clumps: 70, size: 3 });
      for (let i = 0; i < 9; i++) tree(back, 88, 8 - i * 12 + r.range(-2, 2), { flowers: i % 4 === 2 ? KRISHNACHURA : null, wide: 5.2, top: r.range(6, 9), clumps: 70, size: 3 });
      for (let i = 0; i < 24; i++) { // footbridge over the water
        const x = -13 + i * 2, y = 0.8 + 3.4 * (1 - ((x - 10) / 24) ** 2);
        back.box('#c9563c', x, y, -84, 2.1, 0.3, 2.4); back.box('#f3eee0', x, y + 1.1, -82.9, 2.1, 0.1, 0.1); back.rod('#f3eee0', x, y + 0.6, -82.9, 0.06, 1, 6);
        if (i % 4 === 0) back.rod('#a8452f', x, y / 2 - 0.2, -84, 0.3, y, 8);
        lights.box(i % 2 ? '#ffe08a' : '#ffb347', x, y + 1.35, -82.9, 0.28, 0.28, 0.28);
      }
      for (let x = -8; x <= 8; x += 4) { // flags along the boundary line
        pile.rod('#c49a5a', x, 0.5, far, 0.03, 1, 6);
        cloth.hang(new THREE.BoxGeometry(0.5, 0.32, 0.012, 4, 3, 1), r.pick(['#1b4f9c', '#ffffff', '#6fb7d8']), x + 0.27, 0.82, far);
      }
      for (const x of [-3.7, 3.7]) pile.rod('#8a6a4a', x, 2.8, -51.8, 0.09, 5.6, 10); // posts for the cup banner
      const makeBoat = (hull, roof) => {
        const b = new Pile();
        b.box(hull, 0, 0.12, 0, 1.3, 0.4, 3.2);
        for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(1.1, 0.34, 0.9); g.rotateX(-s * 0.35); b.add(g, hull, 0, 0.26, s * 1.85); } // raised bow and stern
        b.box('#a8703c', 0, 0.33, 0, 1.1, 0.04, 3);
        for (const x of [-0.5, 0.5]) for (const z of [-0.8, 0.8]) b.rod('#5b4232', x, 0.95, z, 0.035, 1.3, 6);
        for (let i = 0; i < 5; i++) b.box(i % 2 ? '#ffd400' : roof, 0, 1.62, -0.8 + i * 0.4, 1.5, 0.06, 0.4);
        const m = b.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
        m.position.y = -0.25; root.add(m);
        return m;
      };
      const boat = makeBoat('#7b4a24', '#e6194b'), other = makeBoat('#2c6b7a', '#ffffff');
      other.rotation.y = Math.PI / 2;
      let t = 0, way = -1;
      boat.position.set(14, -0.25, -16);
      const move = dt => {
        t += dt;
        boat.position.z += way * 1.2 * dt;
        if (boat.position.z < -34) way = 1; else if (boat.position.z > -10) way = -1;
        boat.position.y = -0.25 + Math.sin(t * 1.4) * 0.04; boat.rotation.z = Math.sin(t * 1.1) * 0.03;
        other.position.set(30 + Math.sin(t * 0.07) * 12, -0.25, -66);
      };
      move.rider = { get: () => ({ kind: 'boat', x: boat.position.x, z: boat.position.z, vx: 0, vz: way * 1.2 }), set: (m, s) => { boat.position.z = m.z + m.vz * s; } };
      return move;
    } },
  // Uttara: the open field at Diabari in autumn. White kash all round, towers far off, and planes coming in low.
  uttara: { sky: { day: 'autumn', menu: 'autumn' }, road: '#ffffff', flags: ['#ff8a00', '#ffffff', '#00754a'], petals: ['#ffffff', '#f3ead6', '#c9b26a'], cup: 4.6,
    view({ root, pile, back, lights, cloth, damp, lay, edge, far }) {
      lay(new THREE.MeshStandardMaterial({ map: grass(), roughness: 1 }), 0, 0, -60, 400, 400);
      lay(new THREE.MeshStandardMaterial({ map: pitch(), roughness: 1, transparent: true, depthWrite: false }), 0, 0.006, -8, 4.4, 25);

      const spots = [], grow = (x, z, d) => spots.push({ x: x + r.range(-0.3, 0.3), z: z + r.range(-0.3, 0.3), size: r.range(0.82, 1.1) + d * 0.02, turn: r() * 3 });
      for (let d = 0.9; d < 34; d += 0.7 + d * 0.09) { // thick at the edge of the field, thinner behind it
        const gap = 0.85 + d * 0.07;
        for (const s of [-1, 1]) for (let z = 13; z > -78; z -= gap) grow(s * (edge + d), z, d);
        if (d < 26) for (let x = -edge; x <= edge; x += gap) grow(x, -50.5 - d, d);
        if (d < 12) for (let x = -edge; x <= edge; x += gap) grow(x, 14 + d, d);
      }
      const field = kash(spots, wind);
      root.add(field); damp.push(field.material);

      for (let x = -26; x <= 26; x += 4) { // flags along the boundary line, on tall poles where the kash would hide them
        const h = Math.abs(x) > edge ? 3.1 : 1;
        pile.rod('#c49a5a', x, h / 2, far, 0.03, h, 6);
        cloth.hang(new THREE.BoxGeometry(0.5, 0.32, 0.012, 4, 3, 1), r.pick(['#ff8a00', '#e11d38', '#ffd400']), x + 0.27, h - 0.18, far);
      }
      for (const x of [-3.7, 3.7]) pile.rod('#c49a5a', x, 2.9, -54.5, 0.09, 5.8, 8); // posts for the cup banner

      for (const [x, z, w, h, color] of [[-62, -128, 13, 34, '#cfd6da'], [-43, -138, 11, 42, '#8fa6b5'], [-25, -130, 12, 28, '#e6e4dc'], [-8, -142, 10, 38, '#a9b9c4'], [10, -134, 13, 31, '#d9dcd8'], [28, -140, 11, 44, '#9db0bd'], [46, -128, 12, 30, '#e6e4dc'], [64, -134, 13, 38, '#cfd6da'], [-78, -92, 12, 30, '#a9b9c4'], [80, -98, 12, 34, '#d9dcd8'], [-84, -48, 12, 26, '#e6e4dc'], [86, -52, 12, 29, '#8fa6b5']]) {
        back.box(color, x, h / 2, z, w, h, w);
        back.box('#5b666e', x + 1, h + 0.8, z, w * 0.4, 1.6, w * 0.4);
        for (let y = 2.6; y < h - 1; y += 3) {
          back.box('#4c7f9b', x, y, z, w + 0.12, 1.6, w * 0.86); back.box('#4c7f9b', x, y, z, w * 0.86, 1.6, w + 0.12);
          for (let k = -2; k <= 2; k++) { // some of the flats have a light on
            if (r() < 0.4) lights.box(r.pick(['#ffd98f', '#ffe9bf', '#cfe4ff']), x + k * w * 0.16, y, z + w / 2 + 0.1, w * 0.12, 1.3, 0.06);
            if (r() < 0.4) lights.box(r.pick(['#ffd98f', '#ffe9bf', '#cfe4ff']), x - Math.sign(x) * (w / 2 + 0.1), y, z + k * w * 0.16, 0.06, 1.3, w * 0.12);
          }
        }
      }
      for (let i = 0; i < 13; i++) tree(back, -72 + i * 12 + r.range(-3, 3), -108 + r.range(-4, 4), { wide: 5, top: r.range(4, 6), clumps: 70, size: 2.4 });
      for (const [x, z] of [[-25, -22], [27, -46], [-31, -60]]) tree(back, x, z, { wide: 3.6, top: 6.5, clumps: 260 });

      const a = new Pile();
      a.rod('#f4f6f7', 0, 0, 0, 1.1, 13, 14, 'x'); a.add(new THREE.SphereGeometry(1.1, 14, 10).scale(1.8, 1, 1), '#f4f6f7', 6.5, 0, 0);
      a.box('#d5dbe0', -0.4, -0.3, 0, 2.4, 0.2, 14); a.box('#ff8a00', -6, 1.9, 0, 1.7, 2.8, 0.2); a.box('#d5dbe0', -6, 0.4, 0, 1.3, 0.15, 5);
      for (const z of [-3.2, 3.2]) a.rod('#6a757d', 0.3, -0.9, z, 0.5, 1.8, 10, 'x');
      const plane = a.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, fog: false }));
      plane.castShadow = false; plane.position.set(-50, 33, -88); plane.rotation.z = -0.06; root.add(plane);
      return dt => { plane.position.x += dt * 14; plane.position.y -= dt * 0.6; if (plane.position.x > 150) plane.position.set(-150, 39, -88); };
    } },
};

// One para's street: houses, shops, wires, neighbours and the rooftop crowd, all under one root.
function buildStreet(id, { art, grimy, clean }) {
  r = rng(id === 'mirpur' ? 9 : id.length * 101);
  const { buildings, windows, obstacles, edge, far, kind, open } = streetOf(id), look = LOOKS[id], damp = []; // damp: materials that darken in the rain
  const under = z => id === 'mirpur' && Math.abs(z - RAIL.z) < 3.4; // where the metro line leaves no room
  const root = new THREE.Group(), pile = new Pile(), walls = new Pile(), back = new Pile(), lights = new Pile(), cloth = new Pile();
  if (!open) for (const s of [-1, 1]) pile.box('#8c8378', s * (HALF - 0.16), 0.03, -20, 0.32, 0.08, 72); // drains

  const lay = (mat, x, y, z, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; root.add(m); damp.push(mat); };

  if (!open) for (const b of buildings) {
    const s = b.side, w = b.z0 - b.z1, mid = (b.z0 + b.z1) / 2, X = d => s * (HALF - d); // d metres out from the wall
    walls.box(b.color, s * (HALF + 3), b.h / 2, mid, 6, b.h, w - 0.04);
    const trimC = new THREE.Color(b.color).multiplyScalar(0.62).getStyle();
    for (let f = 1; f <= b.floors; f++) pile.box(trimC, X(0.05), f * FLOOR, mid, 0.14, 0.16, w - 0.04);
    pile.box(trimC, X(0.06), b.h, mid, 0.24, 0.12, w);
    for (const e of [b.z0 - 0.12, b.z1 + 0.12]) pile.box(trimC, X(0.02), b.h / 2, e, 0.1, b.h, 0.2);
    for (const q of b.windows) {
      pile.box(look.frame, X(0.02), q.y + q.h / 2 + 0.05, q.z, 0.1, 0.1, q.w + 0.2);
      pile.box(look.frame, X(0.05), q.y - q.h / 2 - 0.05, q.z, 0.2, 0.1, q.w + 0.24);
      for (const e of [-1, 1]) pile.box(look.frame, X(0.02), q.y, q.z + e * (q.w / 2 + 0.05), 0.1, q.h, 0.1);
      if (look.arches) { // a round fanlight on top and painted shutters at the sides
        pile.rod(look.arches, X(-0.01), q.y + q.h / 2, q.z, q.w / 2 + 0.08, 0.07, 20, 'x');
        for (const e of [-1, 1]) pile.box(look.arches, X(0.05), q.y, q.z + e * (q.w / 2 + 0.29), 0.06, q.h, 0.36);
      } else pile.box(trimC, X(0.18), q.y + q.h / 2 + 0.2, q.z, 0.5, 0.07, q.w + 0.4);
    }
    for (const q of b.balconies) {
      pile.box('#5a4434', X(-0.02), q.y + 1.1, q.z, 0.1, 2, 0.9);
      pile.box(trimC, X(q.d / 2), q.y + 0.02, q.z, q.d, 0.12, q.w);
      pile.box('#23424a', X(q.d), q.y + q.h, q.z, 0.05, 0.05, q.w);
      for (let i = 0; i <= 12; i++) pile.box('#23424a', X(q.d), q.y + q.h / 2, q.z - q.w / 2 + q.w * i / 12, 0.025, q.h, 0.025);
      for (const e of [-1, 1]) pile.box('#23424a', X(q.d / 2), q.y + q.h, q.z + e * q.w / 2, q.d, 0.05, 0.04);
      if (look.plants) for (let i = 0; i < 7; i++) { // pots and creepers along the rail
        const g = new THREE.IcosahedronGeometry(r.range(0.12, 0.24), 0); g.rotateX(r() * 3);
        pile.add(g, r() < 0.35 ? r.pick(['#e0408a', '#f06aa8', '#ffffff']) : r.pick(['#3f7d35', '#5a9a48', '#2f6b2e']), X(q.d + 0.04), q.y + q.h - r.range(0, 0.35), q.z + (i / 6 - 0.5) * (q.w - 0.2));
      } else if (r() < look.washing) for (let i = 0; i < 3; i++) { const long = r.range(0.5, 0.75); cloth.hang(new THREE.BoxGeometry(0.02, long, 0.42, 1, 5, 2), r.pick([...ART, '#f7f1e2']), X(q.d + 0.09), q.y + q.h - long / 2, q.z + (i - 1) * 0.55); } // washing
    }
    const metal = r.pick(['#7d9099', '#3f7299', '#3f8062', '#a5603c', '#b08a3c', '#6b7f86']), rib = new THREE.Color(metal).multiplyScalar(0.72).getStyle(); // each shop has its own paint
    for (const q of b.shutters) {
      if (!q.open && r() < 0.5) { // hand-painted notices
        const ad = notice(r.pick(ADS), q.w - 0.4, 0.62); ad.position.set(X(0.075), 1.4, q.z); ad.rotation.y = -s * Math.PI / 2; root.add(ad);
      }
      pile.box(q.open ? '#2b211c' : metal, X(-0.02), 1.15, q.z, 0.1, 2.3, q.w);
      if (!q.open) for (let i = 0; i < 11; i++) pile.box(rib, X(0.04), 0.15 + i * 0.2, q.z, 0.03, 0.03, q.w);
      else for (let row = 0; row < 3; row++) {
        pile.box('#8a6239', X(0.08), 0.75 + row * 0.55, q.z, 0.16, 0.04, q.w - 0.1);
        for (let i = 0; i < 7; i++) pile.box(r.pick(ART), X(0.09), 0.9 + row * 0.55, q.z - q.w / 2 + 0.25 + i * (q.w - 0.4) / 7, 0.12, r.range(0.16, 0.32), 0.17);
      }
    }
    for (const q of b.doors) { pile.box('#17566b', X(0), 1.1, q.z, 0.12, 2.2, 1.3); pile.box('#f4c430', X(0.07), 1.1, q.z, 0.02, 1.8, 0.05); }
    if (b.sign) {
      const m = sign(b.sign, Math.min(w - 1, 5.4), 0.72, r.pick(['#0b6b4f', '#b3122f', '#173f8a', '#f4c430', '#7a1f6b']), '#fff8e0');
      if (m.material.map) m.position.set(X(0.16), 2.72, mid);
      m.rotation.y = -s * Math.PI / 2;
      root.add(m);
      if (look.neon) { // a tube of coloured light round the board, on after dark
        const c = r.pick(look.neon), L = Math.min(w - 1, 5.4) + 0.12;
        for (const y of [2.33, 3.11]) lights.box(c, X(0.19), y, mid, 0.05, 0.05, L);
        for (const e of [-1, 1]) lights.box(c, X(0.19), 2.72, mid + e * L / 2, 0.05, 0.82, 0.05);
      }
    }
    // Roof: water tank, bare rods left for the next floor
    const tank = mid + r.range(-2, 2);
    if (!under(tank)) pile.rod('#1d1f22', s * (HALF + 1.6), b.h + 0.75, tank, 0.6, 1.3, 18);
    if (look.rods) for (const e of [b.z0 - 0.4, b.z1 + 0.4]) if (!under(e)) for (let i = 0; i < 4; i++) pile.rod('#8b4a2b', s * (HALF + 0.3 + (i % 2) * 0.2), b.h + 0.45, e + (i > 1 ? 0.2 : 0), 0.015, 0.9, 5);
  }

  // Petals and leaves blown along the gutters, a few out on the road
  for (let i = 0; i < 260; i++) {
    const g = new THREE.CircleGeometry(r.range(0.022, 0.05), 5); g.scale(1, 0.6, 1); g.rotateX(-Math.PI / 2);
    const x = r() < 0.75 ? (r() < 0.5 ? -1 : 1) * (edge - 0.4 - r() ** 2 * 2.2) : r.range(-edge, edge);
    pile.add(g, r.pick(look.petals), x, 0.014, r.range(kind === 'roof' ? far + 0.5 : -50, 6), r() * 6);
  }

  // The end of the street and everything beyond it
  const move = look.view({ root, pile, walls, back, lights, cloth, damp, lay, edge, far, buildings });
  const cup = sign('পাড়া কাপ', 7, 2, '#c2183c', '#ffd94a');
  cup.position.set(0, look.cup, look.cupZ ?? -54.35);
  root.add(cup);

  // Poles and the famous tangle of wires
  const wire = new THREE.LineBasicMaterial({ color: '#1b1a1c' }), pts = [];
  if (!open) for (const s of [-1, 1]) for (const z of POLES) {
    pile.rod('#8a8578', s * (HALF - 0.12), 3.9, z, 0.09, 7.8);
    pile.box('#5c5247', s * (HALF - 0.3), 7.1, z, 1, 0.09, 0.09);
    pile.box('#5c5247', s * (HALF - 0.62), 6.2, z, 1, 0.06, 0.06); // street lamp
    pile.box('#34373b', s * (HALF - 1.12), 6.17, z, 0.42, 0.1, 0.24);
  }
  const cable = (a, b, sag) => { for (let i = 0; i < 14; i++) for (const k of [i / 14, (i + 1) / 14]) pts.push(new THREE.Vector3().lerpVectors(a, b, k).setY(a.y + (b.y - a.y) * k - sag * 4 * k * (1 - k))); };
  if (open) for (const z of POLES.filter(z => z > far)) { // bamboo poles with a string of bulbs across the field
    const x = edge - 0.3;
    for (const s of [-1, 1]) pile.rod('#c49a5a', s * x, 3.6, z, 0.06, 7.2, 8);
    cable(new THREE.Vector3(-x, 7, z), new THREE.Vector3(x, 7, z), 0.9);
    for (let i = 1; i < 20; i++) { const k = i / 20; lights.box('#ffe7a8', (2 * k - 1) * x, 6.92 - 3.6 * k * (1 - k), z, 0.14, 0.16, 0.14); }
  } else for (const s of [-1, 1]) for (let i = 0; i < POLES.length - 1; i++) for (let j = 0; j < look.wires; j++) cable(new THREE.Vector3(s * (HALF - 0.2 - j * 0.09), 7.1 - (j % 3) * 0.2, POLES[i]), new THREE.Vector3(s * (HALF - 0.2 - j * 0.09), 7.1 - (j % 3) * 0.2, POLES[i + 1]), r.range(0.3, 1));
  if (!open) for (const z of POLES.slice(1)) for (let j = 0; j < look.across; j++) cable(new THREE.Vector3(-HALF + 0.2, 7.1 - j * 0.2, z), new THREE.Vector3(HALF - 0.2, 7 - j * 0.15, z + r.range(-4, 4)), r.range(0.3, 0.9));
  root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), wire));

  // Strings of paper flags
  if (!open) for (const z of [-7, -21, -31, -39]) for (let i = 0; i < 24; i++) {
    const k = (i + 0.5) / 24, g = new THREE.CylinderGeometry(0.17, 0.001, 0.32, 3, 1); g.scale(1, 1, 0.08);
    cloth.hang(g, look.flags[i % look.flags.length], (k - 0.5) * 2 * HALF, 6.3 - 3.2 * k * (1 - k), z);
  }

  for (const o of obstacles) {
    if (o.kind === 'bench' || o.kind === 'stall') { // the bench by the tea stall, which is also there without a stall
      const x = o.x + 0.1, z = o.kind === 'stall' ? o.z + 2.2 : o.z;
      pile.box('#8a5a2e', x, 0.42, z, 0.35, 0.06, 1.5); for (const c of [-0.6, 0.6]) pile.box('#6b4320', x, 0.2, z + c, 0.3, 0.4, 0.06);
    }
    if (o.kind === 'tank') { // a water tank on a brick base
      pile.box('#a8604a', o.x, 0.2, o.z, 1.25, 0.4, 1.25); pile.rod('#1d1f22', o.x, 1, o.z, 0.6, 1.2, 20); pile.rod('#1d1f22', o.x, 1.64, o.z, 0.26, 0.12, 14);
      for (const y of [0.7, 1, 1.3]) pile.rod('#2c2f33', o.x, y, o.z, 0.62, 0.05, 20);
      pile.rod('#8fa6b5', o.x + 0.66, 0.5, o.z, 0.03, 1, 6);
    }
    if (o.kind === 'loft') { // pigeon loft: a painted box with rows of holes, up on legs
      for (const a of [-0.5, 0.5]) for (const c of [-0.62, 0.62]) pile.box('#6b4320', o.x + a, 0.3, o.z + c, 0.08, 0.6, 0.08);
      pile.box('#2c7a68', o.x, 1.15, o.z, 1.15, 1.1, 1.45); pile.box('#e6194b', o.x, 1.78, o.z, 1.35, 0.1, 1.65);
      const face = -Math.sign(o.x);
      for (let row = 0; row < 3; row++) for (let k = 0; k < 4; k++) pile.box('#161a1a', o.x + face * 0.575, 0.82 + row * 0.34, o.z - 0.5 + k * 0.33, 0.03, 0.2, 0.2);
      for (let row = 0; row < 3; row++) pile.box('#ffd400', o.x + face * 0.64, 0.7 + row * 0.34, o.z, 0.14, 0.03, 1.4);
    }
    if (o.kind === 'rickshaw') rickshaw(pile, root, art, o.x, o.z);
    if (o.kind === 'cng') cng(pile, o.x, o.z);
    if (o.kind === 'car') car(pile, o.x, o.z, r.pick(['#c9ced2', '#7c1f2b', '#22405f', '#f1f1ee']));
    if (o.kind === 'cart') cart(pile, root, o.x, o.z);
    if (o.kind === 'stall') { // tea stall
      const { x, z } = o;
      pile.box('#7b4a24', x, 0.5, z, 1.3, 1, 2.1); pile.box('#a86a35', x, 1.03, z, 1.5, 0.07, 2.3);
      for (const a of [-0.7, 0.7]) for (const c of [-1.05, 1.05]) pile.rod('#c49a5a', x + a, 1.15, z + c, 0.035, 2.3, 6);
      for (let i = 0; i < 6; i++) pile.box(i % 2 ? '#e11d38' : '#ffd94a', x, 2.32, z - 1 + i * 0.4, 1.75, 0.05, 0.4);
      pile.add(new THREE.SphereGeometry(0.17, 14, 10), '#b9bec2', x + 0.2, 1.24, z - 0.5); pile.rod('#b9bec2', x + 0.42, 1.28, z - 0.5, 0.025, 0.22, 6, 'x');
      for (let i = 0; i < 6; i++) pile.rod('#c46a2b', x + 0.5, 1.12, z + 0.05 + i * 0.13, 0.035, 0.1, 8);
      for (let i = 0; i < 3; i++) pile.rod(['#e6194b', '#ffd400', '#ff7a00'][i], x - 0.3, 1.2, z + i * 0.35, 0.1, 0.28, 12);
      for (let i = 0; i < 9; i++) { const g = new THREE.CapsuleGeometry(0.03, 0.13, 4, 6); g.rotateZ(0.5); pile.add(g, '#f5cf2e', x + 0.68 + (i % 3) * 0.05, 2 - Math.floor(i / 3) * 0.12, z + 0.95 + (i % 2) * 0.07); }
      const m = sign('গরম চা', 1.9, 0.42, '#00754a', '#ffe66b'); m.position.set(x + 0.9, 2.12, z); m.rotation.y = Math.PI / 2; root.add(m);
    }
  }

  root.add(pile.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
  if (walls.list.length) root.add(walls.mesh(look.grime || kind === 'roof' ? grimy : clean));
  root.add(cloth.mesh(clothMaterial()));
  const distant = back.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  distant.castShadow = distant.receiveShadow = false;
  const lit = lights.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  lit.castShadow = lit.receiveShadow = false;
  root.add(distant, lit);
  for (const p of [pile, back]) if (p.leaves) root.add(leafMesh(p.leaves, p === pile));

  // Glass that can break
  const glass = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.1, metalness: 0.55, envMapIntensity: 2 }), windows.length);
  const M = new THREE.Matrix4(), panesOf = ['#5d8b9c', '#79a9b6', '#4b7284', '#90b5ba', '#6a97a0'].map(c => new THREE.Color(c)), broken = new THREE.Color('#0d1214');
  windows.forEach((w, i) => glass.setMatrixAt(i, M.makeScale(1, w.h, w.w).setPosition(w.side * (HALF - 0.01), w.y, w.z)));
  // Lamps on indoors: a bright pane over the glass of each window that has a light on.
  const glow = new THREE.InstancedMesh(new THREE.BoxGeometry(0.075, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), windows.length);
  const WARM = ['#ffcf75', '#ffe0a3', '#ffbd5c', '#ffd98f', '#bfe0ff'].map(c => new THREE.Color(c));
  windows.forEach((_, i) => glow.setColorAt(i, WARM[i * 7 % WARM.length]));
  const smashed = new Set();
  let now = SKIES.day;
  const panes = () => {
    if (!windows.length) return;
    windows.forEach((w, i) => {
      glass.setColorAt(i, smashed.has(i) ? broken : panesOf[i * 13 % 5]);
      const on = !smashed.has(i) && (i * 37 % 100) / 100 < now.lit;
      glow.setMatrixAt(i, M.makeScale(on ? 1 : 0, on ? w.h : 0, on ? w.w : 0).setPosition(w.side * (HALF - 0.01), w.y, w.z));
    });
    glass.instanceColor.needsUpdate = glow.instanceMatrix.needsUpdate = true;
  };
  const mend = () => { smashed.clear(); panes(); };
  mend();
  if (windows.length) root.add(glass, glow);

  // Neighbours. The places are for a street; on a wider ground they stand further out.
  const crowd = [];
  const neighbour = (o, x, z, turn, how, y = 0) => { const p = new Person(o).at(x + Math.sign(x) * (edge - HALF), z, turn); p.root.position.y = y; p.does = how; root.add(p.root); crowd.push(p); return p; };
  neighbour({ shirt: '#f4efe2', lungi: '#2a5ca8', trim: '#e6194b', skin: '#7a4a30', hair: '#cfc9c0', beard: true, glasses: true, style: 4, belly: 0.025 }, -4.4, -14.9, Math.PI / 2, 'sit');
  neighbour({ shirt: '#ff7a00', lungi: '#7a1f6b', skin: '#8d5a3c', moustache: true, build: 1.1, belly: 0.04 }, -4.4, -14.2, Math.PI / 2 + 0.3, 'sit');
  neighbour({ shirt: '#9ad0ec', trousers: '#3a3a44', skin: '#9c6644', style: 2, glasses: true }, -5, -20.2, Math.PI / 2, 'idle');
  neighbour({ shirt: '#d8c36a', lungi: '#0b6b4f', skin: '#74452c', cap: '#f7f4ea', beard: true, size: 0.97 }, 4.7, -22, -Math.PI / 2, 'idle');
  neighbour({ shirt: '#e6194b', trousers: '#29406b', skin: '#8d5a3c', style: 1, build: 0.94 }, 4.9, -8, -Math.PI / 2, 'idle');
  let aunty = null;
  if (kind === 'roof') aunty = neighbour({ shirt: '#ffd400', sari: '#c2185b', trim: '#ffd400', skin: '#9c6644', size: 0.94, build: 0.96 }, 6.2, -11, -Math.PI / 2, 'idle', 3.4);
  const decks = open ? [] : buildings.flatMap(b => b.balconies.map(q => ({ ...q, side: b.side }))).filter(q => q.z < -3 && q.z > -36).slice(0, 6);
  decks.forEach((q, i) => {
    const p = neighbour(i % 2 ? { shirt: r.pick(ART), trousers: '#444444', skin: '#8d5a3c', style: i % 4, size: 0.86 + i * 0.03 } : { shirt: '#ffd400', sari: r.pick(['#c2185b', '#00754a', '#7a1f6b']), trim: '#ffd400', skin: '#9c6644', size: 0.94, build: 0.93 + i * 0.03 }, q.side * (HALF - 0.3), q.z, -q.side * Math.PI / 2, 'idle', q.y + 0.08);
    if (!aunty && i % 2 === 0) aunty = p;
  });

  // The rooftop crowd. Each part is drawn for everybody at once, so a full para costs only four draws.
  const rr = rng(23), fans = [];
  const roofs = buildings.filter(b => b.z0 < 8 && b.z1 > -52);
  if (!open || kind === 'roof') for (const b of roofs) for (let i = 2 + Math.floor(rr() * 4) + (open ? 4 : 0); i > 0; i--) {
    const z = rr.range(b.z1 + 0.9, Math.min(3, b.z0 - 0.9)), x = b.side * (edge + rr.range(0.25, 0.85));
    if (!under(z)) fans.push({ x, y: b.h + 0.06, z, turn: -b.side * Math.PI / 2 });
  }
  if (kind === 'roof') { // some more on the roof across the lane
    for (let i = 0; i < 9; i++) fans.push({ x: i - 4 + rr.range(-0.2, 0.2), y: 0, z: -43.2 - rr() * 1.4, turn: 0 });
  } else if (open) { // no roofs here, so they stand behind the line and beside the batter
    for (let i = 0; i < 26; i++) fans.push({ x: (i / 12.5 - 1) * (edge - 1.5) + rr.range(-0.3, 0.3), y: 0, z: rr.range(-49.4, -47.4), turn: 0 });
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) fans.push({ x: s * (edge - rr.range(0.3, 1.1)), y: 0, z: 6 - i * 1.1 + rr.range(-0.2, 0.2), turn: -s * Math.PI / 2 });
  } else for (let i = 0; i < 14; i++) fans.push({ x: (i / 6.5 - 1) * look.end.wide + rr.range(-0.3, 0.3), y: look.end.y, z: look.end.z, turn: 0 });
  for (const f of fans) Object.assign(f, { size: rr() < 0.25 ? rr.range(0.62, 0.75) : rr.range(0.9, 1.05), phase: rr() * 6.28, keen: rr.range(0.6, 1), turn: f.turn + rr.range(-0.4, 0.4) });
  const part = (g, colors) => {
    const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.85 }), fans.length * (colors ? 1 : 2));
    const c = new THREE.Color();
    for (let i = 0; i < m.count; i++) m.setColorAt(i, c.set(colors ? rr.pick(colors) : '#000'));
    m.frustumCulled = false;
    root.add(m);
    return m;
  };
  const SHIRTS = [...ART, '#f4efe2', '#9ad0ec', '#d8c36a', '#f7f4ea', '#2f6b2e', '#7a1f6b'];
  const bodies = part(new THREE.CapsuleGeometry(0.17, 0.32, 4, 10).scale(1.12, 1, 0.72).translate(0, 1.16, 0), SHIRTS);
  const heads = part(new THREE.SphereGeometry(0.118, 12, 10).scale(0.92, 1.15, 1).translate(0, 1.6, 0), ['#8d5a3c', '#7a4a30', '#a06a48', '#6d422b', '#94603f']);
  const legs = part(mergeGeometries([-1, 1].map(s => new THREE.CylinderGeometry(0.075, 0.06, 0.9, 8).translate(s * 0.09, 0.45, 0)).concat(new THREE.SphereGeometry(0.125, 12, 6, 0, 6.3, 0, 1.5).translate(0, 1.615, -0.01))), ['#2b3350', '#3a3a44', '#26463c', '#4a4038', '#1d1714']);
  const arms = part(new THREE.CylinderGeometry(0.048, 0.04, 0.56, 8).translate(0, -0.28, 0));
  // Some have an umbrella for the rain, and some hold up a phone torch when the power is cut.
  const extra = (g, mat, list, place) => {
    const m = new THREE.InstancedMesh(g, mat, list.length), o = new THREE.Object3D();
    list.forEach((f, i) => { place(o, f); o.rotation.y = f.turn; o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, new THREE.Color(ART[i * 5 % 6])); });
    m.frustumCulled = false; m.visible = false; root.add(m);
    return m;
  };
  const shades = extra(new THREE.ConeGeometry(0.56, 0.24, 8), new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), fans.filter(f => f.keen > 0.74), (o, f) => { o.position.set(f.x, f.y + 2.02 * f.size, f.z); o.rotation.set(0.12, 0, 0); });
  const torches = extra(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), fans.filter((_, i) => i % 2), (o, f) => o.position.set(f.x + Math.sin(f.turn) * 0.3, f.y + 1.42 * f.size, f.z + Math.cos(f.turn) * 0.3));
  for (let i = 0; i < torches.count; i++) torches.setColorAt(i, new THREE.Color('#f4f8ff'));
  fans.forEach((_, i) => { const c = new THREE.Color(); bodies.getColorAt(i, c); arms.setColorAt(i * 2, c); arms.setColorAt(i * 2 + 1, c); });
  const body = new THREE.Object3D(), arm = new THREE.Object3D();
  body.add(arm);
  let fanT = 0, still = false;
  const stand = (dt, cheer) => {
    if (!cheer && still) return;
    still = !cheer;
    fanT += dt;
    fans.forEach((f, i) => {
      const k = cheer ? Math.abs(Math.sin(fanT * 9 * f.keen + f.phase)) : 0;
      body.position.set(f.x, f.y + k * 0.24 * f.keen, f.z);
      body.rotation.y = f.turn;
      body.scale.setScalar(f.size);
      body.updateMatrix();
      for (const m of [bodies, heads, legs]) m.setMatrixAt(i, body.matrix);
      for (const s of [-1, 1]) {
        arm.position.set(s * 0.22, 1.4, 0);
        arm.rotation.set(cheer ? -2.75 + k * 0.3 : -0.08, 0, s * (cheer ? 0.28 : 0.1));
        arm.updateMatrix();
        arms.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), M.multiplyMatrices(body.matrix, arm.matrix));
      }
    });
    for (const m of [bodies, heads, legs, arms]) m.instanceMatrix.needsUpdate = true;
  };
  stand(0, false);

  return {
    root, aunty, mend, open, edge, far, kind, road: look.road, deep: look.deep ?? -0.6, rider: move.rider,
    torch(on) { torches.visible = on; },
    smash(w) { smashed.add(windows.indexOf(w)); panes(); },
    fix(w) { smashed.delete(windows.indexOf(w)); panes(); },
    dress(p) { now = p; lit.visible = p.lamps > 0; shades.visible = !!p.rain; move.dress?.(p); for (const m of damp) { m.color.copy(m.userData.dry ??= m.color.clone()); if (p.rain) m.color.multiply(WET); } panes(); }, // for the hour: which lights are on
    update(dt, cheer) {
      for (const p of crowd) if (p.does === 'sit') p.sit(dt); else if (cheer) p.cheer(dt); else p.idle(dt);
      stand(dt, cheer);
      move(dt);
    },
  };
}

export function buildWorld(scene) {
  const shared = {
    art: new THREE.MeshStandardMaterial({ map: rickshawArt(), roughness: 0.55 }),
    grimy: new THREE.MeshStandardMaterial({ map: grime(), roughness: 0.95, vertexColors: true }),
    clean: new THREE.MeshStandardMaterial({ roughness: 0.75, vertexColors: true }),
  };

  // Sky
  scene.fog = new THREE.Fog('#cfe3ea', 45, 170);
  const skies = { day: skyMap(SKIES.day, r) };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, map: skies.day }));
  scene.add(sky);
  const hemi = new THREE.HemisphereLight('#dcefff', '#a98f72', 1.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffe9c2', 3);
  sun.position.set(13, 26, 8);
  sun.target.position.set(0, 0, -14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -30, near: 1, far: 110 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // The paved street and its lamps, hidden when the match is on an open field
  const paved = new THREE.Group();
  scene.add(paved);
  // Road, drains and chalk lines
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 72), new THREE.MeshStandardMaterial({ map: road(), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.z = -20; ground.receiveShadow = true;
  paved.add(ground);
  const chalk = new THREE.MeshBasicMaterial({ color: '#fbf7ea', transparent: true, opacity: 0.85 });
  const line = (x, z, w, d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), chalk); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); scene.add(m); return m; };
  line(0, -0.75, 2.8, 0.05); line(-1.15, 0, 0.05, 1.5); line(1.15, 0, 0.05, 1.5); line(0, BOWL_Z + 0.9, 2.8, 0.05);
  const boundary = line(0, -42, HALF * 2, 0.14);
  const flat = (map, x, z, w, d, turn, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), map); m.rotation.set(-Math.PI / 2, 0, turn); m.position.set(x, y, z); m.receiveShadow = true; paved.add(m); };
  const tarMat = new THREE.MeshStandardMaterial({ map: tar(), transparent: true, roughness: 0.95, depthWrite: false }), lid = new THREE.MeshStandardMaterial({ map: manhole(), transparent: true, roughness: 0.6, metalness: 0.2 });
  for (const [x, z, w, d, a] of [[-2.9, -5.5, 2.6, 3.4, 0.4], [3.2, -11, 2.2, 4, -0.2], [-1.4, -21, 3.2, 2.4, 1], [2.4, -29, 2.6, 3.6, 0.3]]) flat(tarMat, x, z, w, d, a, 0.006);
  for (const [x, z] of [[2.7, -4.6], [-2.3, -13], [1.4, -25]]) flat(lid, x, z, 0.85, 0.85, x, 0.009);
  // Land beyond the houses, seen from the roofs
  const land = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: '#8d8b78', roughness: 1 }));
  land.rotation.x = -Math.PI / 2; land.position.y = -0.6;
  scene.add(land);

  // Street lamps. Every street has its poles in the same places.
  const bulbs = [-1, 1].flatMap(s => POLES.map(z => new THREE.BoxGeometry(0.32, 0.05, 0.16).translate(s * (HALF - 1.12), 6.1, z)));
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#8f8a80', toneMapped: false });
  paved.add(new THREE.Mesh(mergeGeometries(bulbs), bulbMat));
  const haloMat = new THREE.SpriteMaterial({ map: canvas(128, 128, (g, w) => { const k = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); k.addColorStop(0, 'rgba(255,226,160,.9)'); k.addColorStop(0.3, 'rgba(255,200,110,.3)'); k.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = k; g.fillRect(0, 0, w, w); }), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const halos = [-1, 1].flatMap(s => POLES.map(z => { const m = new THREE.Sprite(haloMat); m.position.set(s * (HALF - 1.12), 6.05, z); m.scale.setScalar(2.6); m.visible = false; paved.add(m); return m; }));
  // One light over the middle of the street stands in for the pair of lamps on either side.
  const lamps = POLES.map(z => { const l = new THREE.PointLight('#ffd49a', 0, 30, 1.6); l.position.set(0, 5.9, z); l.visible = false; scene.add(l); return l; });

  // Stumps: bamboo at the batting end, a brick stack for the bowler
  const stumps = [-0.12, 0, 0.12].map(x => {
    const g = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.74, 10).translate(0, 0.37, 0), new THREE.MeshStandardMaterial({ color: '#dcb15f', roughness: 0.6 }));
    m.castShadow = true; g.add(m); g.position.set(x, 0, STUMPS_Z); scene.add(g);
    return g;
  });
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.14), new THREE.MeshStandardMaterial({ color: i % 2 ? '#a8432b' : '#bb5236' })); m.position.set(-0.75, 0.06 + i * 0.125, BOWL_Z + 0.4); m.castShadow = true; scene.add(m); }

  // Stars and rain
  const rr = rng(24);
  const dome = [];
  for (let i = 0; i < 420; i++) { const a = rr() * 6.283, e = Math.asin(rr.range(0.06, 1)); dome.push(Math.cos(a) * Math.cos(e) * 280, Math.sin(e) * 280, Math.sin(a) * Math.cos(e) * 280); }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(dome, 3)), new THREE.PointsMaterial({ color: '#e9efff', size: 1.7, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.9 }));
  stars.visible = false;
  const drops = Array.from({ length: 800 }, () => ({ x: rr.range(-8, 8), y: rr.range(0, 16), z: rr.range(-50, 9), v: rr.range(15, 21) }));
  const fall = new THREE.BufferAttribute(new Float32Array(drops.length * 6), 3);
  const rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', fall), new THREE.LineBasicMaterial({ color: '#e6eef4', transparent: true, opacity: 0.55 }));
  rain.frustumCulled = false; rain.visible = false;
  scene.add(stars, rain);
  const pour = dt => {
    const wide = here.open ? 2.2 : 1;
    drops.forEach((d, i) => {
      d.y -= d.v * dt;
      if (d.y < 0) { d.y += 16; d.x = rr.range(-8, 8); d.z = rr.range(-50, 9); }
      fall.setXYZ(i * 2, d.x * wide, d.y, d.z);
      fall.setXYZ(i * 2 + 1, d.x * wide + 0.05, d.y + 0.55, d.z);
    });
    fall.needsUpdate = true;
  };

  // Each street is built the first time it is needed, then kept.
  const streets = {};
  let hour = SKIES.day, here = null, place = '';
  const prepare = id => {
    if (!streets[id]) { streets[id] = buildStreet(id, shared); streets[id].root.visible = false; scene.add(streets[id].root); }
    return streets[id];
  };
  const dress = () => { // the parts of the hour that depend on the street
    here.dress(hour);
    paved.visible = !here.open;
    boundary.scale.x = here.edge / HALF;
    boundary.position.z = here.far + (here.kind === 'roof' ? 0.25 : 0);
    land.position.y = here.deep;
    ground.material.color.set(here.road).multiply(new THREE.Color(hour.rain ? '#8f969c' : '#ffffff'));
  };

  const shine = on => { // the street lamps, up to the strength this hour calls for
    const k = on ? hour.lamps : 0;
    bulbMat.color.set(k ? '#fff0c0' : '#8f8a80');
    haloMat.opacity = k;
    halos.forEach(h => h.visible = k > 0);
    lamps.forEach(l => { l.intensity = 70 * k; });
  };

  return {
    stumps, sun, prepare,
    // Load shedding: with the power off every electric light goes out, and phone torches come on in the crowd.
    power(on) { shine(on); here.dress(on ? hour : { ...hour, lamps: 0, lit: 0 }); here.torch(!on); },
    // The train or the boat the ball could hit, or null. ride() puts it where it was t seconds after m.
    rider() { return here.rider?.get() ?? null; },
    ride(m, t) { here.rider?.set(m, t); },
    get aunty() { return here.aunty; },
    mend() { here.mend(); },
    smash(w) { here.smash(w); },
    fix(w) { here.fix(w); },
    // Move to a para's street. The physics moves with it.
    setPlace(id) {
      setStreet(id);
      place = id;
      const next = prepare(id);
      if (next === here) return;
      if (here) here.root.visible = false;
      here = next;
      here.root.visible = true;
      dress();
    },
    // Which sky to use here. A para can have its own light for an hour, or for behind the menus.
    skyFor(name) { return LOOKS[place].sky?.[name] ?? (name === 'menu' ? 'evening' : name); },
    // Change the hour and the weather. Gives back the settings, which hold the camera exposure to use.
    setSky(name) {
      const p = hour = SKIES[name] || SKIES.day;
      sky.material.map = skies[name] ??= skyMap(p, rng(77));
      scene.fog.color.set(p.fog[0]); scene.fog.near = p.fog[1]; scene.fog.far = p.fog[2];
      hemi.color.set(p.hemi[0]); hemi.groundColor.set(p.hemi[1]); hemi.intensity = p.hemi[2];
      sun.color.set(p.sun[0]); sun.intensity = p.sun[1];
      sun.position.set(p.sun[2][0], p.sun[2][1], p.sun[2][2] - 14);
      chalk.color.set(p.chalk);
      lamps.forEach(l => { l.visible = p.lamps > 0; });
      shine(true); here.torch(false);
      stars.visible = !!p.moon;
      rain.visible = !!p.rain;
      ground.material.roughness = p.rain ? 0.38 : 1; // a wet road shines
      dress();
      p.map = sky.material.map;
      return p;
    },
    update(dt, cheer) {
      here.update(dt, cheer);
      wind.value += dt * (rain.visible ? 1.7 : 1);
      if (rain.visible) pour(dt);
    },
  };
}
