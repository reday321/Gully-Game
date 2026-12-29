// Kash, the tall white autumn grass. Each clump is two crossed cards, and all clumps are drawn at once.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './rng.js';

const TALL = 2.1, WIDE = 1.9;

function picture() {
  const r = rng(12), c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 512;
  g.fillStyle = 'rgba(240,236,220,.02)'; g.fillRect(0, 0, 512, 512); // keeps the edges pale instead of black when seen from far away
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) { // long thin leaves
    const x = 256 + r.range(-165, 165), tip = x + r.range(-110, 110), y = r.range(150, 330);
    g.strokeStyle = r.pick(['#8f9a4e', '#a9a45c', '#76863f', '#c0b06c']); g.lineWidth = r.range(3, 6);
    g.beginPath(); g.moveTo(x, 512); g.quadraticCurveTo(x, y + 60, tip, y); g.stroke();
  }
  for (let i = 0; i < 12; i++) { // stalks, each with a feathery plume
    const x = 256 + r.range(-150, 150), tx = Math.max(50, Math.min(462, x + r.range(-70, 70))), ty = r.range(22, 130), my = ty + 170;
    const at = t => [(1 - t) ** 2 * x + 2 * t * (1 - t) * x + t * t * tx, (1 - t) ** 2 * 512 + 2 * t * (1 - t) * my + t * t * ty];
    g.strokeStyle = '#b7a565'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, 512); g.quadraticCurveTo(x, my, tx, ty); g.stroke();
    for (let k = 0; k <= 60; k++) {
      const u = k / 60, [px, py] = at(0.56 + 0.44 * u), w = 5 + 25 * Math.sin(Math.PI * (0.12 + 0.8 * u));
      g.strokeStyle = r.pick(['#ffffff', '#fbf7ec', '#f1e9d8', '#e6dccb']); g.lineWidth = r.range(3, 6);
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(px, py); g.lineTo(px + s * w * r.range(0.5, 1), py - r.range(4, 20)); g.stroke(); }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// spots: { x, z, size, turn }. wind is the shared { value } that also moves the flags.
export function kash(spots, wind) {
  const card = turn => new THREE.PlaneGeometry(WIDE, TALL).translate(0, TALL / 2, 0).rotateY(turn);
  const g = mergeGeometries([card(0), card(Math.PI / 2)]), n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); // lit from above like the field, not as flat cards
  const mat = new THREE.MeshStandardMaterial({ map: picture(), roughness: 1, alphaTest: 0.3, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => {
    s.uniforms.wind = wind;
    s.vertexShader = 'uniform float wind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 spot = instanceMatrix[3].xyz;
      float bend = pow(position.y / ${TALL.toFixed(1)}, 2.0);
      vec3 push = vec3(0.17 * sin(wind * 1.1 + spot.x * 0.25 + spot.z * 0.18) + 0.05 * sin(wind * 2.9 + spot.x * 1.7), 0.0, 0.07 * sin(wind * 1.7 + spot.z * 0.6)) * bend;
      transformed += push * mat3(instanceMatrix) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz); // the same way for every clump, however it is turned`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  const m = new THREE.InstancedMesh(g, mat, spots.length), o = new THREE.Object3D(), c = new THREE.Color(), r = rng(31);
  spots.forEach(({ x, z, size, turn }, i) => {
    o.position.set(x, 0, z); o.rotation.y = turn; o.scale.setScalar(size); o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, c.set(r.pick(['#ffffff', '#fff8ea', '#f5ecd9', '#f2e6df'])));
  });
  m.frustumCulled = false;
  return m;
}
