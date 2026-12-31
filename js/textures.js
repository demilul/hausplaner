// Drawn surfaces: floors, tiles, wood. Everything is made in the browser, there are no image files
import * as THREE from 'three';

const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};

function toTexture(c, repeatX, repeatY, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const shade = (hex, k) => {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return `#${c.getHexString()}`;
};

function grain(g, x, y, w, h, r, n, alpha) {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  for (let i = 0; i < n; i++) {
    const gx = x + r() * w,
      amp = 1 + r() * 4,
      ph = r() * 6;
    g.strokeStyle = `rgba(${r() > 0.35 ? '60,34,14' : '255,240,215'},${alpha * (0.3 + r())})`;
    g.lineWidth = 0.6 + r() * 1.6;
    g.beginPath();
    for (let t = 0; t <= 12; t++) g.lineTo(gx + Math.sin(ph + t * 0.55) * amp, y + (h * t) / 12);
    g.stroke();
  }
  g.restore();
}

function planks(base) {
  // 8 planks of 17.5 cm = 1.40 m wide, 2.80 m long
  const [c, g] = canvas(1024, 2048),
    r = rng(77),
    pw = 128;
  for (let i = 0; i < 8; i++) {
    let y = -r() * 1200;
    while (y < 2048) {
      const h = 1000 + r() * 500;
      g.fillStyle = shade(base, 0.84 + r() * 0.3);
      g.fillRect(i * pw, y, pw, h);
      grain(g, i * pw, y, pw, h, r, 34, 0.09);
      g.fillStyle = 'rgba(35,20,10,.5)';
      g.fillRect(i * pw, y, pw, 2);
      y += h;
    }
    g.fillStyle = 'rgba(35,20,10,.45)';
    g.fillRect(i * pw, 0, 2, 2048);
  }
  return [c, 1.4, 2.8];
}

function carpet() {
  const [c, g] = canvas(512, 512),
    r = rng(5),
    d = g.createImageData(512, 512);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 128 + r() * 44;
    d.data.set([v, v + 1, v + 4, 255], i);
  }
  g.putImageData(d, 0, 0);
  return [c, 0.6, 0.6];
}

function tiles() {
  const [c, g] = canvas(1024, 1024),
    r = rng(9);
  for (let i = 0; i < 4; i++) {
    const x = (i % 2) * 512,
      y = (i >> 1) * 512,
      v = 196 + r() * 12;
    g.fillStyle = `rgb(${v},${v - 2},${v - 7})`;
    g.fillRect(x, y, 512, 512);
    for (let k = 0; k < 500; k++) {
      g.fillStyle = `rgba(90,85,75,${r() * 0.05})`;
      g.fillRect(x + r() * 512, y + r() * 512, 2 + r() * 14, 2 + r() * 6);
    }
    g.strokeStyle = '#a19d94';
    g.lineWidth = 5;
    g.strokeRect(x, y, 512, 512);
  }
  return [c, 1.2, 1.2];
}

// Stoneware with a cloudy concrete look: tile image of nx × nz tiles with light or dark joints
function concrete(base, joint, fw, fh, nx, ny, scatter, seed) {
  const W = 1024,
    H = Math.round((W * (ny * fh)) / (nx * fw)),
    [c, g] = canvas(W, H),
    r = rng(seed),
    a = W / nx,
    b = H / ny;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      g.save();
      g.beginPath();
      g.rect(i * a, j * b, a, b);
      g.clip();
      g.fillStyle = shade(base, 1 - scatter / 2 + r() * scatter);
      g.fillRect(i * a, j * b, a, b);
      for (let k = 0; k < 26; k++) {
        const x = (i + r()) * a,
          y = (j + r()) * b,
          q = a * (0.1 + r() * 0.35),
          l = g.createRadialGradient(x, y, 0, x, y, q),
          bright = r() > 0.5 ? '255,250,240' : '0,0,0';
        l.addColorStop(0, `rgba(${bright},${0.012 + r() * 0.03})`);
        l.addColorStop(1, `rgba(${bright},0)`);
        g.fillStyle = l;
        g.fillRect(x - q, y - q, 2 * q, 2 * q);
      }
      g.restore();
      g.strokeStyle = joint;
      g.lineWidth = Math.max(2, (0.004 / (nx * fw)) * W);
      g.strokeRect(i * a, j * b, a, b);
    }
  return [c, nx * fw, ny * fh];
}
// Wood-look tiles 20 × 120 cm, each row offset, lengthwise in y
function woodTiles(base) {
  const [c, g] = canvas(1024, 1229),
    r = rng(41),
    pw = 1024 / 5,
    len = 1229; // 1 × 1.2 m
  for (let i = 0; i < 5; i++) {
    const o = [0, 0.38, 0.72, 0.2, 0.55][i] * len;
    for (const y of [o - len, o]) {
      g.fillStyle = shade(base, [0.98, 1.1, 0.9, 1.04, 0.94][i]);
      g.fillRect(i * pw, y, pw, len);
      grain(g, i * pw, y, pw, len, r, 60, 0.075);
      g.fillStyle = 'rgba(205,190,170,.75)';
      g.fillRect(i * pw, y - 2, pw, 4);
    }
    g.fillStyle = 'rgba(205,190,170,.75)';
    g.fillRect(i * pw - 2, 0, 4, 1229);
  }
  return [c, 1, 1.2];
}
// Slim glazed tiles in half bond
function slimTile(base) {
  const [c, g] = canvas(1024, 512),
    r = rng(23),
    n = 8,
    b = 512 / n,
    a = 1024 / 2; // 0.48 × 0.48 m
  g.fillStyle = '#b9bcb2';
  g.fillRect(0, 0, 1024, 512);
  for (let j = 0; j < n; j++)
    for (let i = -1; i < 2; i++) {
      const x = i * a + (j % 2) * (a / 2),
        l = g.createLinearGradient(0, j * b, 0, (j + 1) * b),
        k = 0.78 + r() * 0.44;
      l.addColorStop(0, shade(base, k * 1.25));
      l.addColorStop(0.5, shade(base, k));
      l.addColorStop(1, shade(base, k * 0.8));
      g.fillStyle = l;
      g.fillRect(x + 5, j * b + 3, a - 10, b - 6);
    }
  return [c, 0.48, 0.48];
}
const TILES = {
  'tile-dark': () => concrete('#4a494a', '#8f8c86', 0.6, 0.6, 2, 2, 0.16, 9),
  'tile-gray': () => concrete('#8b867f', '#b4afa6', 0.3, 0.6, 4, 2, 0.08, 15),
  'tile-light': () => concrete('#8f9190', '#a9aaa6', 0.6, 0.6, 2, 2, 0.1, 27),
  'tile-slim': () => slimTile('#3c554b'),
  'tile-wood': () => woodTiles('#8a6c52'),
};
const pictures = new Map(); // drawn once, then only cloned
const tileUnit = (id) => {
  if (!pictures.has(id)) pictures.set(id, TILES[id]());
  return pictures.get(id);
};
// Wall tiles; the face has UV in meters
export function wallTile(id) {
  const [c, sx, sy] = tileUnit(TILES[id] ? id : 'tile-light');
  return new THREE.MeshStandardMaterial({
    map: toTexture(c, 1 / sx, 1 / sy),
    roughness: id === 'tile-slim' ? 0.16 : 0.5,
  });
}

const OAK = { oak: '#c0905c', 'oak-light': '#d6bd97', walnut: '#7c5439' };

export function floorTexture(id, W, L) {
  if (id === 'open') return new THREE.MeshStandardMaterial({ color: '#c3c2bd', roughness: 0.95 });
  if (id === 'pavers') {
    const [c] = tiles();
    return new THREE.MeshStandardMaterial({ map: toTexture(c, W / 0.8, L / 0.8), color: '#c9c8c4', roughness: 0.95 });
  }
  if (TILES[id]) {
    const [c, sx, sy] = tileUnit(id);
    return new THREE.MeshStandardMaterial({ map: toTexture(c, W / sx, L / sy), roughness: 0.5 });
  }
  const [c, sx, sy] = id === 'carpet' ? carpet() : id === 'tile' ? tiles() : planks(OAK[id] || OAK.oak);
  return new THREE.MeshStandardMaterial({
    map: toTexture(c, W / sx, L / sy),
    roughness: id === 'carpet' ? 1 : id === 'tile' ? 0.35 : 0.62,
  });
}

// Light granite for window sills; the face has UV in meters
let stoneC;
export function granite() {
  if (!stoneC) {
    const [c, g] = canvas(512, 256),
      r = rng(63);
    g.fillStyle = '#b9b7b2';
    g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 5200; i++) {
      g.fillStyle = ['rgba(70,70,74,.5)', 'rgba(245,243,238,.6)', 'rgba(140,128,116,.5)'][Math.floor(r() * 3)];
      g.fillRect(r() * 512, r() * 256, 1 + r() * 3, 1 + r() * 3);
    }
    stoneC = c;
  }
  return new THREE.MeshStandardMaterial({ map: toTexture(stoneC, 1 / 0.4, 1 / 0.2), roughness: 0.3 });
}

let wood;
let woodUp;
// up = vertical grain, for example for cabinet sides and doors
export function woodMap(up = false) {
  if (!wood) {
    const [c, g] = canvas(512, 512),
      r = rng(31);
    g.fillStyle = '#ececec';
    g.fillRect(0, 0, 512, 512);
    g.translate(512, 0);
    g.rotate(Math.PI / 2);
    grain(g, 0, 0, 512, 512, r, 130, 0.1);
    wood = toTexture(c, 1, 1);
    wood.userData = { shared: true };
    woodUp = wood.clone();
    woodUp.center.set(0.5, 0.5);
    woodUp.rotation = Math.PI / 2;
    woodUp.userData = { shared: true };
  }
  if (up) return woodUp;
  return wood;
}

let blob;
export function shadowBlob() {
  if (!blob) {
    const [c, g] = canvas(128, 128);
    g.shadowColor = 'rgba(20,14,10,.8)';
    g.shadowBlur = 20;
    g.shadowOffsetX = 500;
    g.fillRect(24 - 500, 24, 80, 80);
    blob = new THREE.CanvasTexture(c);
  }
  return blob;
}
