// Potted plants: the foliage is fitted to the given size at the end, c is the color of the pot.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const green = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, side: THREE.DoubleSide, ...o });
function add(g, geo, m, x = 0, y = 0, z = 0) {
  const k = new THREE.Mesh(geo, m);
  k.position.set(x, y, z);
  k.castShadow = k.receiveShadow = true;
  g.add(k);
  return k;
}

function pot(g, r, h, c) {
  const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 });
  add(g, new THREE.CylinderGeometry(r, r * 0.76, h, 36), m, 0, h / 2);
  const rim = add(g, new THREE.TorusGeometry(r * 0.97, r * 0.05, 10, 36), m, 0, h);
  rim.rotation.x = Math.PI / 2;
  add(
    g,
    new THREE.CylinderGeometry(r * 0.93, r * 0.93, 0.004, 32),
    new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 1 }),
    0,
    h + 0.001,
  );
}

const oval = (t) => Math.sin(Math.PI * Math.pow(t, 0.8)) ** 0.8;
const heart = (t) => Math.sqrt(Math.max(0, Math.sin(Math.PI * (0.1 + t * 0.9)))) * (1.05 - t * 0.45);
const fiddle = (t) => Math.sqrt(Math.max(0, Math.sin(Math.PI * (0.06 + t * 0.94)))) * (0.62 + 0.5 * t);
const lance = (t) => Math.min(1, 0.55 + t * 1.6) * Math.min(1, (1 - t) * 3.2) ** 0.7;
// Split leaf: narrow notches almost to the midrib
const split = (t, u) => heart(t) * (t > 0.2 && t < 0.93 && (t * 7.3) % 1 < 0.2 ? 0.34 + 0.1 * Math.abs(u) : 1);

// The leaf grows upward (+y) and leans forward along its length (+z)
function leaf(len, wid, bend, shape, rows = 10) {
  const g = new THREE.PlaneGeometry(1, 1, 6, rows),
    p = g.attributes.position,
    b = Math.abs(bend) < 0.01 ? 0.01 : bend;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2,
      t = p.getY(i) + 0.5;
    p.setXYZ(
      i,
      (u * shape(t, u) * wid) / 2,
      (len * Math.sin(b * t)) / b,
      (len * (1 - Math.cos(b * t))) / b - Math.abs(u) * wid * 0.09,
    );
  }
  g.computeVertexNormals();
  return g;
}
function sprout(g, geo, m, x, y, z, turn, tilt) {
  const k = add(g, geo, m, x, y, z);
  k.rotation.order = 'YXZ';
  k.rotation.set(tilt, turn, 0);
  return k;
}
function stem(g, m, a, mid, b, r) {
  add(
    g,
    new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...mid), new THREE.Vector3(...b)),
      12,
      r,
      7,
    ),
    m,
  );
}

let bands;
function snakeMap() {
  if (!bands) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 512;
    const g = c.getContext('2d'),
      k = rnd(8);
    g.fillStyle = '#5d8560';
    g.fillRect(0, 0, 64, 512);
    for (let y = 0; y < 512; y += 9 + k() * 9) {
      g.fillStyle = `rgba(28,58,38,${0.35 + k() * 0.4})`;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 64; x += 8) g.lineTo(x, y + (k() - 0.5) * 7);
      g.lineTo(64, y + 5);
      g.lineTo(0, y + 5);
      g.fill();
    }
    g.fillStyle = '#d9cf7a';
    g.fillRect(0, 0, 7, 512);
    g.fillRect(57, 0, 7, 512);
    bands = new THREE.CanvasTexture(c);
    bands.colorSpace = THREE.SRGBColorSpace;
  }
  return bands;
}

const TYPES = {
  succulent: {
    r: 0.44,
    ph: 0.55,
    grow(f) {
      const m = ['#86a98f', '#769b84', '#9dbb9a'].map((c) => green(c, { roughness: 0.65 }));
      for (let ring = 0; ring < 4; ring++)
        for (let i = 0; i < 9 - ring; i++) {
          const s = 1 - ring * 0.2,
            k = sprout(
              f,
              leaf(0.05 * s, 0.026 * s, 0.7, oval, 6),
              m[(i + ring) % 3],
              0,
              0.002 + ring * 0.006,
              0,
              (i / (9 - ring)) * TAU + ring * 0.4,
              1.15 - ring * 0.3,
            );
          k.scale.z = 1.6;
        }
    },
  },
  pothos: {
    r: 0.3,
    ph: 0.5,
    grow(f, k) {
      const m = ['#5f9a47', '#78ad55', '#4c863e'].map((c) => green(c)),
        st = green('#7aa04f');
      for (let i = 0; i < 34; i++) {
        const a = i * 2.4 + k() * 0.4,
          hang = i % 3 === 0,
          q = 0.05 + k() * 0.06,
          y = hang ? -0.02 - k() * 0.07 : 0.03 + k() * 0.09,
          x = Math.sin(a) * q,
          z = Math.cos(a) * q;
        stem(f, st, [x * 0.2, 0, z * 0.2], [x * 0.7, Math.max(y, 0) + 0.05, z * 0.7], [x, y, z], 0.0016);
        sprout(
          f,
          leaf(0.055 + k() * 0.02, 0.045 + k() * 0.012, 0.6, heart),
          m[i % 3],
          x,
          y,
          z,
          a,
          hang ? 2.3 : 1 + k() * 0.7,
        );
      }
    },
  },
  // Long shoots fall forward over the edge of the shelf
  trail: {
    r: 0.24,
    ph: 0.6,
    grow(f, k) {
      const m = ['#5f9a47', '#7fb35a', '#4c863e'].map((c) => green(c)),
        st = green('#7aa04f');
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4,
          q = 0.05 + k() * 0.07;
        sprout(
          f,
          leaf(0.06, 0.048, 0.6, heart),
          m[i % 3],
          Math.sin(a) * q * 0.7,
          0.025 + k() * 0.035,
          Math.cos(a) * q * 0.7,
          a,
          1 + k() * 0.6,
        );
      }
      for (let i = 0; i < 7; i++) {
        const x = -0.13 + (i / 6) * 0.26,
          len = 0.3 + k() * 0.42,
          z = 0.136 + k() * 0.012,
          sway = (k() - 0.5) * 0.08;
        const c = new THREE.CatmullRomCurve3(
          [
            [x * 0.3, 0, 0.02],
            [x * 0.8, 0.035, 0.1],
            [x, -0.03, z],
            [x + sway, -len * 0.55, z + 0.006],
            [x + sway * 0.5, -len, z],
          ].map((p) => new THREE.Vector3(...p)),
        );
        add(f, new THREE.TubeGeometry(c, 28, 0.0017, 6), st);
        for (let t = 0.22, n = i; t < 1; t += 0.045 / len, n++) {
          const p = c.getPoint(t);
          sprout(
            f,
            leaf(0.05 + k() * 0.015, 0.042, 0.5, heart),
            m[n % 3],
            p.x,
            p.y,
            p.z,
            (n % 2 ? 1 : -1) * (0.5 + k() * 0.5),
            2.2 + k() * 0.4,
          );
        }
      }
    },
  },
  fern: {
    r: 0.26,
    ph: 0.42,
    grow(f, k) {
      const m = ['#4f8f3f', '#62a34b', '#3f7a35'].map((c) => green(c)),
        frond = (t) => Math.sin(Math.PI * t ** 0.62) * (0.42 + 0.58 * Math.abs(Math.sin(t * 58)));
      for (let i = 0; i < 38; i++) {
        const a = i * 2.4 + k() * 0.4,
          up = i / 37;
        sprout(
          f,
          leaf(0.24 + k() * 0.07, 0.062, 1.5 + k() * 0.5, frond, 74),
          m[i % 3],
          Math.sin(a) * 0.012,
          0,
          Math.cos(a) * 0.012,
          a,
          0.75 - up * 0.65,
        );
      }
    },
  },
  snake: {
    r: 0.42,
    ph: 0.28,
    grow(f, k) {
      const m = green('#ffffff', { map: snakeMap(), roughness: 0.45 });
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4,
          q = 0.012 + (i / 15) * 0.05,
          len = 0.5 - (i / 15) * 0.2 + k() * 0.05;
        sprout(
          f,
          leaf(len, 0.05, 0.1 + k() * 0.15, lance, 14),
          m,
          Math.sin(a) * q,
          0,
          Math.cos(a) * q,
          a + (k() - 0.5) * 0.8,
          0.05 + (i / 15) * 0.2,
        );
      }
    },
  },
  monstera: {
    r: 0.2,
    ph: 0.29,
    grow(f, k) {
      const m = ['#2f6a3a', '#3c7a42', '#28592f'].map((c) => green(c, { roughness: 0.38 })),
        st = green('#5b8348');
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4,
          up = i / 14,
          q = 0.27 - up * 0.14 + k() * 0.04,
          y = 0.16 + up * 0.42 + k() * 0.05,
          x = Math.sin(a) * q,
          z = Math.cos(a) * q,
          s = 0.24 + k() * 0.07;
        stem(f, st, [x * 0.12, 0, z * 0.12], [x * 0.35, y * 0.9, z * 0.35], [x, y, z], 0.0055);
        sprout(f, leaf(s, s * 0.95, 0.8, split, 44), m[i % 3], x, y, z, a, 0.95 + (1 - up) * 0.5);
      }
    },
  },
  fig: {
    r: 0.27,
    ph: 0.18,
    grow(f, k) {
      const m = ['#3f7440', '#4c8449', '#356538'].map((c) => green(c, { roughness: 0.4 })),
        bark = new THREE.MeshStandardMaterial({ color: '#6d5642', roughness: 0.95 });
      stem(f, bark, [0, 0, 0], [0.03, 0.5, 0.01], [0, 1.18, 0], 0.013);
      stem(f, bark, [0.012, 0.42, 0], [0.12, 0.6, 0.05], [0.13, 0.92, 0.07], 0.008);
      for (let i = 0; i < 40; i++) {
        const side = i % 4 === 3,
          t = i / 39,
          a = i * 2.4 + k() * 0.3,
          y = side ? 0.55 + t * 0.4 : 0.38 + t * 0.8,
          s = 0.19 + k() * 0.06;
        sprout(
          f,
          leaf(s, s * 0.68, 0.55, fiddle, 12),
          m[i % 3],
          side ? 0.12 : 0,
          y,
          side ? 0.06 : 0,
          a,
          1.25 - t * 0.85,
        );
      }
    },
  },
};

export function buildPlant(g, type, w, d, h, c) {
  const T = TYPES[type],
    ph = h * T.ph,
    f = new THREE.Group();
  pot(g, Math.min(w, d) * T.r, ph, c);
  T.grow(f, rnd(97));
  const b = new THREE.Box3().setFromObject(f),
    sx = w / 2 / Math.max(b.max.x, -b.min.x),
    sz = d / 2 / Math.max(b.max.z, -b.min.z);
  f.scale.set(sx, (h - ph) / b.max.y, sz);
  f.position.y = ph;
  g.add(f);
}
