// Pictures on the wall: simple motifs of our own, drawn in the browser. Names are in catalog.js (MOTIFS)
import * as THREE from 'three';

const cache = new Map(),
  W = 400,
  H = 500;
const circle = (g, c, x, y, r) => {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};
const hills = (g, c, y, hub, n, p) => {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) g.lineTo(x, y + Math.sin((x / W) * Math.PI * n + p) * hub);
  g.lineTo(W, H);
  g.fill();
};
const DRAW = {
  hills(g) {
    g.fillStyle = '#f1e3cd';
    g.fillRect(0, 0, W, H);
    circle(g, '#e2a04f', 275, 140, 52);
    hills(g, '#a9bcb4', 270, 34, 1.7, 0.4);
    hills(g, '#6f8f8a', 335, 30, 2.1, 2);
    hills(g, '#3f5e62', 405, 24, 1.6, 4);
  },
  shapes(g) {
    g.fillStyle = '#efe9df';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#c9694a';
    g.fillRect(60, 70, 130, 200);
    g.fillStyle = '#2f4858';
    g.beginPath();
    g.moveTo(190, 270);
    g.arc(190, 270, 130, -Math.PI / 2, Math.PI / 2);
    g.fill();
    circle(g, '#d9b05b', 125, 345, 65);
    g.fillStyle = '#9fb2a3';
    g.fillRect(215, 90, 110, 26);
  },
  leaves(g) {
    g.fillStyle = '#f4f1e9';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = '#4c6b52';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(200, 460);
    g.quadraticCurveTo(185, 250, 215, 60);
    g.stroke();
    for (let i = 0; i < 7; i++)
      for (const s of [-1, 1]) {
        const y = 400 - i * 50,
          l = 120 - i * 11;
        g.fillStyle = i % 2 ? '#6b8f71' : '#4c6b52';
        g.beginPath();
        g.moveTo(200, y);
        g.quadraticCurveTo(200 + s * l * 0.5, y - 70, 200 + s * l, y - 62);
        g.quadraticCurveTo(200 + s * l * 0.7, y - 5, 200, y);
        g.fill();
      }
  },
  sun(g) {
    g.fillStyle = '#274060';
    g.fillRect(0, 0, W, H);
    for (const [r, c] of [
      [150, '#f0c987'],
      [118, '#e9a15b'],
      [84, '#d9713f'],
    ])
      circle(g, c, 200, 235, r);
    g.fillStyle = '#274060';
    for (let i = 0; i < 6; i++) g.fillRect(0, 250 + i * 24, W, 5 + i * 2.4);
  },
  stripes(g) {
    g.fillStyle = '#f3eee4';
    g.fillRect(0, 0, W, H);
    ['#33435c', '#7f9a98', '#d8a45c', '#b9573f', '#e7d6bd'].forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(200, 480, 180 - i * 32, 400 - i * 68, 0, Math.PI, 0);
      g.fill();
    });
  },
};
export function type(id) {
  if (!Object.hasOwn(DRAW, id)) return null;
  if (!cache.has(id)) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    DRAW[id](c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    cache.set(id, t);
  }
  return cache.get(id);
}
