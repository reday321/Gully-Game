// Everything that lives on the ground besides the players: people walking by, traffic, Dadu, a dog, birds, a cut kite.
import * as THREE from 'three';
import { Person, umbrella } from './people.js';
import { Pile, car, cng, rickshaw, rickshawArt } from './world.js';
import { EDGE, KIND, OBSTACLES } from './street.js';
import { rng } from './rng.js';

const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });

function motorbike(pile) {
  for (const z of [-0.62, 0.62]) { pile.add(new THREE.TorusGeometry(0.27, 0.055, 8, 22), '#1d1d1d', 0, 0.32, z, Math.PI / 2); pile.rod('#c9ced2', 0, 0.32, z, 0.1, 0.1, 10, 'x'); }
  pile.box('#5c666d', 0, 0.45, 0, 0.26, 0.3, 0.5);
  pile.box('#d3173a', 0, 0.76, 0.2, 0.28, 0.22, 0.5); pile.box('#1d1714', 0, 0.82, -0.38, 0.26, 0.1, 0.7); pile.box('#d3173a', 0, 0.7, -0.72, 0.2, 0.14, 0.24);
  for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(0.025, 0.025, 0.75, 8); g.rotateX(-0.35); pile.add(g, '#c9ced2', s * 0.09, 0.66, 0.52); }
  pile.rod('#c9ced2', 0, 1.05, 0.4, 0.018, 0.66, 8, 'x'); pile.box('#fff3c4', 0, 0.9, 0.58, 0.18, 0.18, 0.06);
  pile.rod('#8a9299', 0.17, 0.3, -0.5, 0.045, 0.8, 8, 'z');
}
// speed is metres a second. lamps are where the headlights sit.
const TRAFFIC = {
  car: { speed: 9, lamps: [[-0.55, 0.62, 1.78], [0.55, 0.62, 1.78]] },
  cng: { speed: 8, lamps: [[0, 0.72, 1.16]] },
  bike: { speed: 10.5, lamps: [[0, 0.9, 0.64]] },
  rickshaw: { speed: 6, lamps: [] },
};

class Dog {
  constructor() {
    const c = '#b9813f', dark = '#7a4e22', body = new Pile(), ball = (r, color, x, y, z, sx = 1, sy = 1, sz = 1) => body.add(new THREE.SphereGeometry(r, 12, 9).scale(sx, sy, sz), color, x, y, z);
    body.add(new THREE.CapsuleGeometry(0.115, 0.36, 4, 10).rotateX(Math.PI / 2), c, 0, 0.42, 0);
    ball(0.1, c, 0, 0.5, 0.26, 0.9, 1.2, 1); ball(0.095, c, 0, 0.6, 0.36); ball(0.05, '#e6cfa6', 0, 0.565, 0.45, 0.9, 0.8, 1.5); ball(0.018, '#17110f', 0, 0.58, 0.52);
    for (const s of [-1, 1]) { body.add(new THREE.ConeGeometry(0.035, 0.09, 5), dark, s * 0.055, 0.71, 0.33); ball(0.012, '#17110f', s * 0.045, 0.63, 0.44); }
    const tail = new THREE.CylinderGeometry(0.014, 0.024, 0.28, 6); tail.rotateX(-0.7); body.add(tail, dark, 0, 0.58, -0.36);
    this.root = new THREE.Group();
    this.root.add(body.mesh(painted));
    this.legs = [[-0.07, 0.22], [0.07, 0.22], [-0.07, -0.22], [0.07, -0.22]].map(([x, z]) => {
      const p = new Pile(); p.rod(c, 0, -0.17, 0, 0.027, 0.36, 7); p.box('#e6cfa6', 0, -0.35, 0.015, 0.055, 0.04, 0.08);
      const m = p.mesh(painted); m.position.set(x, 0.37, z); this.root.add(m); return m;
    });
    this.t = 0;
  }
  run(dt, speed) {
    this.t += dt * (4 + speed * 1.9);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.t + (i > 1 ? 2.2 : 0) + (i % 2) * 0.5) * Math.min(0.8, speed * 0.13); });
    this.root.position.y = Math.abs(Math.sin(this.t)) * 0.05;
  }
  mouth() { return this.root.localToWorld(new THREE.Vector3(0, 0.53, 0.52)); }
}

// A flock drawn in two calls, circling with flapping wings.
class Birds {
  constructor(scene, n = 18) {
    const make = (g, count) => { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), count); m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
    this.bodies = make(new THREE.SphereGeometry(0.1, 8, 6).scale(0.7, 0.7, 1.9), n);
    this.wings = make(new THREE.PlaneGeometry(0.34, 0.17).rotateX(-Math.PI / 2).translate(0.2, 0, 0), n * 2);
    const r = rng(40);
    this.list = Array.from({ length: n }, () => ({ a: r() * 0.9, out: r.range(0.75, 1.2), up: r.range(-1, 1), beat: r.range(9, 13), phase: r() * 6 }));
    this.o = new THREE.Object3D(); this.w = new THREE.Object3D(); this.o.add(this.w); this.M = new THREE.Matrix4();
    this.t = 0;
  }
  // where: { x, y, z, radius, color, speed }, or null for no birds
  set(where) {
    this.where = where;
    this.bodies.visible = this.wings.visible = !!where;
    if (where) for (const m of [this.bodies, this.wings]) m.material.color.set(where.color);
  }
  update(dt) {
    const c = this.where, { o, w } = this;
    if (!c) return;
    this.t += dt;
    this.list.forEach((b, i) => {
      const a = b.a + this.t * c.speed, R = c.radius * b.out;
      o.position.set(c.x + Math.cos(a) * R, c.y + b.up * 1.3 + Math.sin(this.t * 0.7 + b.phase) * 0.6, c.z + Math.sin(a) * R);
      o.rotation.set(0, -a, 0.25); o.updateMatrix();
      this.bodies.setMatrixAt(i, o.matrix);
      for (const s of [0, 1]) {
        w.scale.x = s ? -1 : 1; w.rotation.z = (s ? -1 : 1) * Math.sin(this.t * b.beat + b.phase) * 0.8; w.updateMatrix();
        this.wings.setMatrixAt(i * 2 + s, this.M.multiplyMatrices(o.matrix, w.matrix));
      }
    });
    this.bodies.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
  }
}

// Where the neighbours sit and stand, as [side, z, room]. People walking by go round them.
const SEATS = [[-1, -14.6, 1.8], [-1, -20.2, 1], [1, -22, 1], [1, -8, 1]];

export function buildLife(scene) {
  const hide = root => { root.visible = false; scene.add(root); return root; };
  const walkers = [
    [{ shirt: '#1b75d0', trousers: '#3a3a44', skin: '#8d5a3c', style: 2, feet: 'sandal' }, -1, -6, 1, 1.25, '#1b75d0'],
    [{ shirt: '#ffd400', sari: '#00754a', trim: '#ffd400', skin: '#9c6644', size: 0.94, build: 0.95 }, 1, -30, -1, 1.05, '#e6194b'],
    [{ shirt: '#f4efe2', lungi: '#7a1f6b', skin: '#74452c', cap: '#f7f4ea', beard: true }, -1, -38, 1, 1.15, '#23262b'],
  ].map(([look, side, z, way, speed, shade]) => {
    const p = new Person(look), u = umbrella(shade);
    hide(p.root); p.root.add(u);
    return { p, u, side, z, way, speed, x: 0 };
  });

  // Dadu, with his stick
  const dadu = new Person({ shirt: '#f7f4ea', lungi: '#8a8f98', trim: '#c9b98a', skin: '#7a4a30', hair: '#e6e1d8', beard: true, glasses: true, style: 4, size: 0.95 });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.86, 7).translate(0, 0.43, 0), new THREE.MeshStandardMaterial({ color: '#6b4320', roughness: 0.7 }));
  stick.castShadow = true; dadu.root.add(stick); hide(dadu.root);

  const dog = new Dog(); hide(dog.root);
  const birds = new Birds(scene);

  const kite = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshStandardMaterial({ color: '#e6194b', emissive: '#e6194b', emissiveIntensity: 0.3, side: THREE.DoubleSide, roughness: 0.9 })), tail = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 1.3), paper.material);
  paper.rotation.z = Math.PI / 4; tail.position.y = -1.3; kite.add(paper, tail); hide(kite);

  // Traffic. Each vehicle is made the first time it comes by. One pair of headlights serves them all.
  const made = {}, art = new THREE.MeshStandardMaterial({ map: rickshawArt(), roughness: 0.55 });
  const beam = new THREE.SpotLight('#fff0c8', 0, 45, 0.5, 0.6, 1.1);
  beam.visible = false; scene.add(beam, beam.target);
  const flare = (() => {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128;
    const k = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    k.addColorStop(0, 'rgba(255,250,230,1)'); k.addColorStop(0.15, 'rgba(255,240,200,.75)'); k.addColorStop(0.45, 'rgba(255,220,150,.18)'); k.addColorStop(1, 'rgba(255,210,130,0)');
    g.fillStyle = k; g.fillRect(0, 0, 128, 128);
    return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  })();
  const build = kind => {
    const root = new THREE.Group(), pile = new Pile(), riders = [];
    const seat = (look, x, y, z, how) => { const p = new Person(look); p.root.position.set(x, y, z); p.does = how; root.add(p.root); riders.push(p); };
    if (kind === 'car') car(pile, 0, 0, '#22405f');
    if (kind === 'cng') cng(pile, 0, 0);
    if (kind === 'bike') { motorbike(pile); seat({ shirt: '#ff7a00', trousers: '#29406b', skin: '#8d5a3c', style: 1 }, 0, -0.04, -0.32, 'ride'); }
    if (kind === 'rickshaw') {
      rickshaw(pile, root, art, 0, 0);
      seat({ shirt: '#d8c36a', lungi: '#2a5ca8', skin: '#6d422b', moustache: true }, 0, 0.08, 0.12, 'ride');
      seat({ shirt: '#ffd400', sari: '#c2185b', trim: '#ffd400', skin: '#9c6644', size: 0.94 }, 0, 0.4, -0.42, 'sit');
    }
    root.add(pile.mesh(painted));
    const glare = TRAFFIC[kind].lamps.map(([x, y, z]) => { const s = new THREE.Sprite(flare); s.position.set(x, y, z); s.scale.setScalar(1.5); root.add(s); return s; });
    return Object.assign({ root: hide(root), riders, glare }, TRAFFIC[kind]);
  };

  let dark = false, wet = false;
  const place = w => {
    const near = OBSTACLES.some(o => !o.y && Math.sign(o.x) === w.side && Math.abs(o.z - w.z) < o.sz / 2 + 1.5) || SEATS.some(([s, z, room]) => s === w.side && Math.abs(z - w.z) < room + 0.8);
    return w.side * (EDGE - (near ? 2.05 : 0.95));
  };
  return {
    dadu, dog, kite,
    // Call after the ground has changed.
    enter() {
      this.clear();
      for (const w of walkers) { w.p.root.visible = KIND !== 'roof' && !(KIND === 'lake' && w.side > 0); w.x = place(w); w.p.at(w.x, w.z, w.way > 0 ? 0 : Math.PI); }
    },
    // The hour and the weather, as the match knows them.
    hour(name, p) {
      dark = p.lamps > 0; wet = name === 'rain';
      beam.visible = dark; beam.intensity = 0;
      for (const w of walkers) w.u.visible = wet;
      birds.set(wet || name === 'night' ? null : KIND === 'roof' ? { x: 1, y: 8.5, z: -24, radius: 8, speed: 0.55, color: name === 'evening' ? '#59566a' : '#c3c9d4' } : name === 'evening' ? { x: 4, y: 17, z: -46, radius: 17, speed: 0.3, color: '#26242e' } : null);
    },
    // Put away whatever came by between two balls.
    clear() { for (const m of [dadu.root, dog.root, kite, ...Object.values(made).map(v => v.root)]) m.visible = false; beam.intensity = 0; },
    traffic(kind) { const v = made[kind] ??= build(kind); v.root.visible = true; for (const g of v.glare) g.visible = dark; return v; },
    drive(v, x, z, dt) {
      v.root.position.set(x, 0, z);
      for (const p of v.riders) p[p.does](dt);
      if (!dark || !v.lamps.length) return;
      beam.intensity = 160;
      beam.position.set(x, 0.8, z + v.lamps[0][2]); beam.target.position.set(x * 0.6, 0.1, z + 14);
    },
    stroll(x, z, turn, dt) { // Dadu crossing the ground
      dadu.root.visible = true;
      dadu.at(x, z, turn); dadu.walk(dt, 0.95, 0.32);
      const step = Math.sin(dadu.t * 0.5);
      stick.position.set(-0.27, Math.max(0, step) * 0.06, 0.34 + step * 0.12);
      dadu.reach(dadu.armR, new THREE.Vector3(stick.position.x, stick.position.y + 0.86, stick.position.z));
    },
    // live: a ball is being played, so everybody stops to watch.
    update(dt, live) {
      birds.update(dt);
      for (const w of walkers) {
        if (!w.p.root.visible) continue;
        if (live) { w.p.face(0, -8, Math.min(1, dt * 4)); w.p.idle(dt); } else {
          w.z += w.way * w.speed * dt;
          if (w.z > 11) w.way = -1; else if (w.z < -46) w.way = 1;
          const x = place(w); w.x += Math.sign(x - w.x) * Math.min(Math.abs(x - w.x), dt * 0.9);
          w.p.root.position.set(w.x, 0, w.z); w.p.face(w.x + (x - w.x) * 0.6, w.z + w.way, Math.min(1, dt * 5));
          w.p.walk(dt, w.speed);
        }
        if (w.u.visible) w.p.reach(w.p.armL, new THREE.Vector3(0.3, 1.2, 0.22));
      }
    },
  };
}
