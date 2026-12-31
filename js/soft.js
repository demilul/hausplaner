// Throw pillows for the sofa: soft shape and simple fabric patterns
import * as THREE from 'three';
import { mat } from './parts.js';

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
const cache = new Map();
const tex = (key, draw) => {
  if (!cache.has(key)) {
    const [c, g] = canvas(512, 512);
    draw(g);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    cache.set(key, t);
  }
  return cache.get(key).clone();
};
// Own patterns: fields { fabric: 'stripes' }, { fabric: 'waves' }, { fabric: 'bobbles' } or { fabric: 'velvet' }, otherwise plain fabric in color c
const DRAW = {
  stripes(g) {
    const cols = ['#f1ead9', '#d7a24a', '#f1ead9', '#4f6f77', '#f1ead9', '#b9573f'],
      w = 512 / 18;
    for (let i = 0; i < 18; i++) {
      g.fillStyle = cols[i % cols.length];
      g.fillRect(i * w, 0, w + 1, 512);
    }
  },
  waves(g) {
    const cols = ['#f3e9dc', '#6f8f86', '#f3e9dc', '#d98c5f'];
    for (let i = -2; i < 18; i++) {
      g.strokeStyle = cols[(i + 4) % cols.length];
      g.lineWidth = 33;
      g.beginPath();
      for (let x = -10; x <= 522; x += 8) g.lineTo(x, i * 32 + Math.sin((x / 512) * Math.PI * 6) * 11);
      g.stroke();
    }
  },
};
const bumps = () =>
  tex('bobbles', (g) => {
    g.fillStyle = '#6a6a6a';
    g.fillRect(0, 0, 512, 512);
    const s = 512 / 14;
    for (let i = 0; i < 14; i++)
      for (let j = 0; j < 14; j++) {
        const x = (i + 0.5) * s,
          y = (j + 0.5) * s,
          k = g.createRadialGradient(x, y - 4, 2, x, y, s * 0.62);
        k.addColorStop(0, '#fff');
        k.addColorStop(0.7, '#d2d2d2');
        k.addColorStop(1, '#6a6a6a');
        g.fillStyle = k;
        g.fillRect(i * s, j * s, s, s);
      }
  });

// Plump pillow with pinched sides and pointed corners; center at the origin, face in x/y
function shape(w, h, t) {
  const n = 28,
    pos = [],
    uv = [],
    idx = [];
  for (const s of [1, -1]) {
    const o = pos.length / 3;
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const u = (i / n) * 2 - 1,
          v = (j / n) * 2 - 1,
          a = 1 - u ** 4,
          b = 1 - v ** 4;
        pos.push(
          (u * w * (1 - 0.055 * (1 - v * v))) / 2,
          (v * h * (1 - 0.055 * (1 - u * u))) / 2,
          s * (t / 2) * Math.sqrt(Math.max(0, a * b)) * (0.62 + 0.38 * (1 - u * u) * (1 - v * v)),
        );
        uv.push(i / n, j / n);
      }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const p = o + j * (n + 1) + i,
          q = p + n + 1;
        idx.push(...(s > 0 ? [p, p + 1, q + 1, p, q + 1, q] : [p, q + 1, p + 1, p, q, q + 1]));
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const num = (v, lo, hi, f) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : f);
// it.cushions: { x, z, y } = center in cm from the sofa (seen from the front, y above the seat), r = rotation, backrestTilt = lean, roll = tilt
export function cushions(g, seat, list) {
  for (const k of (Array.isArray(list) ? list : []).slice(0, 12)) {
    const w = num(k.w, 20, 90, 50) / 100,
      h = num(k.h, 20, 90, 50) / 100,
      c = /^#[0-9a-f]{6}$/i.test(k.c) ? k.c : '#cf5f2a',
      rad = (a) => (num(a, -180, 180, 0) * Math.PI) / 180;
    const m = mat(DRAW[k.fabric] ? '#ffffff' : c, { roughness: k.fabric === 'velvet' ? 0.55 : 0.95 });
    if (DRAW[k.fabric]) m.map = tex(k.fabric, DRAW[k.fabric]);
    if (k.fabric === 'bobbles') {
      m.map = bumps();
      m.bumpMap = m.map;
      m.bumpScale = 3;
    }
    const e = new THREE.Mesh(shape(w, h, 0.17), m),
      p = new THREE.Group();
    e.castShadow = e.receiveShadow = true;
    e.rotation.z = rad(k.roll);
    p.rotation.set(-rad(k.backrestTilt), rad(k.r), 0, 'YXZ');
    p.add(e);
    p.position.set(num(k.x, -200, 200, 0) / 100, seat + num(k.y, 0, 80, h * 48) / 100, num(k.z, -150, 150, 0) / 100);
    g.add(p);
  }
}
